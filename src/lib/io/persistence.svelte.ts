/**
 * Persistence adapter — the only module that touches `Storage` (architecture
 * layer rule: no component, store or domain module imports `localStorage`).
 *
 * Scope for #27 is the reset half of ADR-0003: the namespace sweep and the
 * availability probe. `read` / `write` / `migrate` arrive with the persistence
 * phase; they are deliberately absent rather than dead code.
 *
 * Wipe semantics (ADR-0003 §5): enumerate every key carrying the `lucky-elsa.`
 * prefix — legacy and unknown keys included — then remove them. An allowlist
 * would leave a stale build's leftovers behind on a shared device, which is the
 * exact state a reset exists to remove.
 */

export const STORAGE_PREFIX = "lucky-elsa.";

/** The three state concerns this phase owns, keyed by their v2 envelope name. */
export type StorageKey = "lang" | "sound" | "seen";

export const STORAGE_KEYS = {
  lang: "lucky-elsa.lang.v2",
  sound: "lucky-elsa.sound.v2",
  seen: "lucky-elsa.seen.v2",
} as const satisfies Record<StorageKey, string>;

export const LEGACY_STORAGE_KEYS = {
  lang: "lucky-elsa.lang.v1",
  sound: "lucky-elsa.sound.v1",
  seen: "lucky-elsa.seen.v1",
} as const satisfies Record<StorageKey, string>;

/**
 * The collection-event concerns introduced after the v1→v2 migration. Their
 * `.v1` suffix is the version, so the payload is self-describing and bare
 * (ADR-0003 §1) — no `{v,data}` envelope.
 */
export type EventKey = "sets" | "flags";

export const EVENT_STORAGE_KEYS = {
  sets: "lucky-elsa.sets.v1",
  flags: "lucky-elsa.flags.v1",
} as const satisfies Record<EventKey, string>;

const ENVELOPE_VERSION = 2;
const STATE_KEYS = ["lang", "sound", "seen"] as const;

/** Exported for B5's boot read; the parser rejects any non-string element. */
export function parseSeenIds(raw: unknown): readonly string[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.every((entry) => typeof entry === "string") ? raw : null;
}

/** `{ v: 2, data }` — the one envelope shape ADR-0003 ratifies. */
function envelope(data: unknown): string {
  return JSON.stringify({ v: ENVELOPE_VERSION, data });
}

/** The four `Storage` members this module needs; a fake satisfies it in tests. */
export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** An inaccessible `localStorage` (privacy mode, sandbox) throws on the getter. */
function resolveDefaultStorage(): StorageLike | null {
  // `typeof window` first: Node 26 exposes a `localStorage` global that warns
  // on touch unless `--localstorage-file` is set, and no unit test should trip it.
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage as StorageLike;
  } catch {
    return null;
  }
}

export class PersistenceStore {
  #backend: StorageLike | null | undefined;
  #available: boolean | undefined;

  /** `undefined` resolves the page's `localStorage` lazily; `null` is "none". */
  constructor(backend?: StorageLike | null) {
    if (backend !== undefined) this.#backend = backend;
  }

  /**
   * Whether a write can land. Probed once per session: a private-mode browser
   * reports `true` for `localStorage` and throws on the first write, so the only
   * honest test is a set/remove pair. A later failure must not flip a session
   * that already demonstrated working storage.
   */
  get available(): boolean {
    this.#available ??= this.#probe();
    return this.#available;
  }

  /**
   * Read a v2 envelope and hand its data to the caller's parser. Malformed JSON,
   * wrong types, a higher version and storage exceptions all return `null`:
   * the caller proceeds with defaults, never with a guess (ADR-0003 §3).
   */
  read<T>(key: StorageKey, parse: (raw: unknown) => T | null): T | null {
    const raw = this.#raw(key);
    if (raw === null) return null;
    const parsed = this.#parseEnvelope(raw);
    if (parsed === null || parsed.v !== ENVELOPE_VERSION) return null;
    return parse(parsed.data);
  }

  /**
   * Read a registered `.v1` event key. The payload is bare and self-describing,
   * so this never unwraps an envelope: malformed JSON, a throwing parser and
   * storage exceptions all yield `null`.
   */
  readEvent<T>(key: EventKey, parse: (raw: unknown) => T | null): T | null {
    const backend = this.#storage();
    if (backend === null) return null;

    let raw: string | null;
    try {
      raw = backend.getItem(EVENT_STORAGE_KEYS[key]);
    } catch {
      return null;
    }
    if (raw === null) return null;

    let decoded: unknown;
    try {
      decoded = JSON.parse(raw);
    } catch {
      return null;
    }

    try {
      return parse(decoded);
    } catch {
      return null;
    }
  }

  /**
   * Read the registered `flags.v1` payload. Kept for B3's Zuwachs read, which
   * tolerates a legacy wrapped payload; new B5 reads use `readEvent`.
   */
  readFlags<T>(parse: (raw: unknown) => T | null): T | null {
    return this.readEvent("flags", (decoded) => {
      const payload =
        typeof decoded === "object" && decoded !== null && !Array.isArray(decoded) && "data" in decoded
          ? (decoded as { readonly data: unknown }).data
          : decoded;
      return parse(payload);
    });
  }

  /**
   * Write a bare `.v1` event payload. No envelope and no version guard: the key
   * suffix is the version (ADR-0003 §1).
   */
  writeEvent(key: EventKey, value: unknown): boolean {
    const backend = this.#storage();
    if (backend === null) {
      this.#available = false;
      return false;
    }

    const raw = JSON.stringify(value);
    if (raw === undefined) return false;

    try {
      backend.setItem(EVENT_STORAGE_KEYS[key], raw);
      return true;
    } catch {
      this.#available = false;
      return false;
    }
  }

  /**
   * Write a v2 envelope. A higher envelope version already on disk is never
   * overwritten (forward safety across two tabs on different builds).
   */
  write(key: StorageKey, value: unknown): void {
    const version = this.#versionOf(key);
    if (version !== null && version > ENVELOPE_VERSION) return;
    this.#writeRaw(key, envelope(value));
  }

  /**
   * One boot pass: v1 bare values become v2 envelopes, and the v1 key is
   * deleted only after the v2 write succeeded. An existing v2 always wins.
   */
  migrate(): void {
    for (const key of STATE_KEYS) {
      const version = this.#versionOf(key);
      if (version !== null && version > ENVELOPE_VERSION) continue;
      if (version === ENVELOPE_VERSION) {
        this.#removeLegacy(key);
        continue;
      }

      const legacy = this.#readLegacy(key);
      if (legacy === undefined) continue;
      if (this.#writeRaw(key, envelope(legacy))) this.#removeLegacy(key);
    }
  }

  /**
   * Drop seen ids that are no longer in the manifest (the owner removed a
   * photo). Returns how many ids were removed; ids never resurrect.
   */
  pruneSeen(manifestIds: Iterable<string>): number {
    const seen = this.read("seen", parseSeenIds);
    if (seen === null) return 0;

    // A plain Set: this module owns no reactive state (persistence.svelte.ts).
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const present = new Set(manifestIds);
    const kept = seen.filter((id) => present.has(id));
    const removed = seen.length - kept.length;
    if (removed > 0) this.write("seen", kept);
    return removed;
  }

  /**
   * Remove every `lucky-elsa.*` key. Returns how many removals succeeded.
   * Never throws: a refusing key must not stop the rest of the reset, and the
   * app must keep running with storage unavailable (ADR-0003 §3).
   */
  wipe(): number {
    const backend = this.#storage();
    if (backend === null) return 0;

    const keys: string[] = [];
    try {
      for (let index = 0; index < backend.length; index += 1) {
        const key = backend.key(index);
        if (key !== null && key.startsWith(STORAGE_PREFIX)) keys.push(key);
      }
    } catch {
      return 0;
    }

    // Collected first: `removeItem` shifts `key(index)`, so iterating while
    // removing skips every other entry.
    let removed = 0;
    for (const key of keys) {
      try {
        backend.removeItem(key);
        removed += 1;
      } catch {
        // One hostile key is not a reason to leave the collection in place.
      }
    }
    return removed;
  }

  #raw(key: StorageKey): string | null {
    const backend = this.#storage();
    if (backend === null) return null;
    try {
      return backend.getItem(STORAGE_KEYS[key]);
    } catch {
      return null;
    }
  }

  #rawLegacy(key: StorageKey): string | null {
    const backend = this.#storage();
    if (backend === null) return null;
    try {
      return backend.getItem(LEGACY_STORAGE_KEYS[key]);
    } catch {
      return null;
    }
  }

  #parseEnvelope(raw: string): { readonly v: number; readonly data: unknown } | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null) return null;
      const record = parsed as { readonly v?: unknown; readonly data?: unknown };
      if (typeof record.v !== "number" || !Number.isInteger(record.v)) return null;
      return { v: record.v, data: record.data };
    } catch {
      return null;
    }
  }

  #versionOf(key: StorageKey): number | null {
    const raw = this.#raw(key);
    if (raw === null) return null;
    return this.#parseEnvelope(raw)?.v ?? null;
  }

  #writeRaw(key: StorageKey, raw: string): boolean {
    const backend = this.#storage();
    if (backend === null) {
      this.#available = false;
      return false;
    }
    try {
      backend.setItem(STORAGE_KEYS[key], raw);
      return true;
    } catch {
      this.#available = false;
      return false;
    }
  }

  #readLegacy(key: StorageKey): unknown {
    const raw = this.#rawLegacy(key);
    if (raw === null) return undefined;

    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return undefined;
    }

    switch (key) {
      case "lang":
        return value === "de" || value === "en" ? value : undefined;
      case "sound":
        return typeof value === "boolean" ? value : undefined;
      case "seen": {
        if (!Array.isArray(value)) return undefined;
        // A plain Set for dedupe only; no component reads this collection.
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const ids = new Set<string>();
        for (const entry of value) {
          if (typeof entry === "string" && entry.length > 0) ids.add(entry);
        }
        return [...ids];
      }
    }
  }

  #removeLegacy(key: StorageKey): void {
    const backend = this.#storage();
    if (backend === null) return;
    try {
      backend.removeItem(LEGACY_STORAGE_KEYS[key]);
    } catch {
      // A refusing key is not a reason to abort the rest of the migration.
    }
  }

  #storage(): StorageLike | null {
    if (this.#backend === undefined) this.#backend = resolveDefaultStorage();
    return this.#backend;
  }

  #probe(): boolean {
    const backend = this.#storage();
    if (backend === null) return false;
    const probe = `${STORAGE_PREFIX}probe.v1`;
    try {
      backend.setItem(probe, "1");
      backend.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }
}

export const persistence = new PersistenceStore();
