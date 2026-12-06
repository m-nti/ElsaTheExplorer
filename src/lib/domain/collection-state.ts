/**
 * Collection event shapes — the two `.v1` keys B5 owns (#16).
 *
 * `sets.v1` stores completion snapshots only and `flags.v1` stores milestones,
 * the previous manifest stamp, the capstone record and the master-index bit.
 * Both are self-describing bare payloads (ADR-0003 §1), read field by field so
 * a malformed or future field degrades to its default instead of poisoning the
 * rest of the collection.
 */

export const MILESTONE_IDS = ["25", "50", "75"] as const;

export type MilestoneId = (typeof MILESTONE_IDS)[number];

export interface DiplomaRecord {
  readonly completedAt: string;
  readonly cards: number;
  readonly lap: number;
  readonly ownerLine: string;
}

export interface FlagsV1 {
  readonly milestones: readonly MilestoneId[];
  readonly lastManifestStamp: string;
  readonly diploma: DiplomaRecord | null;
  readonly masterIndex: boolean;
}

export const EMPTY_FLAGS: FlagsV1 = Object.freeze({
  milestones: Object.freeze([]) as readonly MilestoneId[],
  lastManifestStamp: "",
  diploma: null,
  masterIndex: false,
});

export interface CompletionSnapshot {
  readonly completedAt: string;
  readonly memberCount: number;
  readonly manifestStamp: string;
}

export type SetsV1 = Readonly<Record<string, CompletionSnapshot>>;

export const EMPTY_SETS: SetsV1 = Object.freeze({});

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMilestones(raw: unknown): readonly MilestoneId[] {
  if (!Array.isArray(raw)) return EMPTY_FLAGS.milestones;

  const present = new Set<string>(raw.filter((entry): entry is string => typeof entry === "string"));
  const milestones = MILESTONE_IDS.filter((id) => present.has(id));
  return Object.freeze(milestones);
}

function parseDiploma(raw: unknown): DiplomaRecord | null {
  if (!isRecord(raw)) return null;

  const { completedAt, cards, lap, ownerLine } = raw;
  if (
    typeof completedAt !== "string" ||
    typeof cards !== "number" ||
    typeof lap !== "number" ||
    typeof ownerLine !== "string"
  ) {
    return null;
  }

  return Object.freeze({ completedAt, cards, lap, ownerLine });
}

function parseSnapshot(raw: unknown): CompletionSnapshot | null {
  if (!isRecord(raw)) return null;

  const { completedAt, memberCount, manifestStamp } = raw;
  if (
    typeof completedAt !== "string" ||
    typeof memberCount !== "number" ||
    typeof manifestStamp !== "string"
  ) {
    return null;
  }

  return Object.freeze({ completedAt, memberCount, manifestStamp });
}

/** Normalise a `flags.v1` payload; a non-object is corruption, not defaults. */
export function parseFlags(raw: unknown): FlagsV1 | null {
  if (!isRecord(raw)) return null;

  return Object.freeze({
    milestones: parseMilestones(raw.milestones),
    lastManifestStamp: typeof raw.lastManifestStamp === "string" ? raw.lastManifestStamp : "",
    diploma: parseDiploma(raw.diploma),
    masterIndex: typeof raw.masterIndex === "boolean" ? raw.masterIndex : false,
  });
}

/** Keep well-formed snapshots; a non-object is corruption, an empty map is valid. */
export function parseSets(raw: unknown): SetsV1 | null {
  if (!isRecord(raw)) return null;

  const sets: Record<string, CompletionSnapshot> = {};
  for (const [roomId, value] of Object.entries(raw)) {
    const snapshot = parseSnapshot(value);
    if (snapshot !== null) sets[roomId] = snapshot;
  }
  return Object.freeze(sets);
}

/** Append newly crossed milestones in canonical order; never a duplicate. */
export function withMilestones(flags: FlagsV1, fired: readonly MilestoneId[]): FlagsV1 {
  const merged = MILESTONE_IDS.filter(
    (id) => flags.milestones.includes(id) || fired.includes(id),
  );

  const unchanged =
    merged.length === flags.milestones.length &&
    merged.every((id, index) => id === flags.milestones[index]);
  if (unchanged) return flags;

  return Object.freeze({ ...flags, milestones: Object.freeze(merged) });
}

/** Record one room completion; the input map is never mutated. */
export function withCompletion(
  sets: SetsV1,
  roomId: string,
  snapshot: CompletionSnapshot,
): SetsV1 {
  const current = sets[roomId];
  if (
    current !== undefined &&
    current.completedAt === snapshot.completedAt &&
    current.memberCount === snapshot.memberCount &&
    current.manifestStamp === snapshot.manifestStamp
  ) {
    return sets;
  }

  return Object.freeze({ ...sets, [roomId]: Object.freeze({ ...snapshot }) });
}
