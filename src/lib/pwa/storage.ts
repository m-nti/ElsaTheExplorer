/**
 * First-party key/value persistence for the PWA surfaces — the one place a PWA
 * module touches `Storage`. The envelope is `{ v: 1, data }` (ADR-0009 §6/§8);
 * a malformed entry is ignored, never guessed at.
 *
 * A `KeyValueStore` is structurally the `StorageLike` in
 * `persistence.svelte.ts`, which is why no rune module is imported here.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface Envelope {
  readonly v: number;
  readonly data: unknown;
}

const ENVELOPE_VERSION = 1;

export function readEnvelope<T>(
  store: KeyValueStore,
  key: string,
  parse: (raw: unknown) => T | null,
): T | null {
  let raw: string | null;
  try {
    raw = store.getItem(key);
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
  if (typeof decoded !== "object" || decoded === null || Array.isArray(decoded)) return null;

  const envelope = decoded as Partial<Envelope>;
  if (envelope.v !== ENVELOPE_VERSION) return null;
  try {
    return parse(envelope.data);
  } catch {
    return null;
  }
}

export function writeEnvelope(store: KeyValueStore, key: string, data: unknown): boolean {
  try {
    store.setItem(key, JSON.stringify({ v: ENVELOPE_VERSION, data } satisfies Envelope));
    return true;
  } catch {
    return false;
  }
}
