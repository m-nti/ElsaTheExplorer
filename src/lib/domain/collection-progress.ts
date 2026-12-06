/**
 * Derived collection progress and the one reducer (#16, GDD R-A/R-C/R-D/R-F).
 *
 * Nothing here stores a count: rooms are grouped from manifest membership and
 * counted against the seen-set at call time. `advance()` is pure — it returns
 * the next `sets.v1` / `flags.v1` payloads plus the events the store announces.
 */
import type { CardFaceModel } from "$lib/domain/card";
import {
  MILESTONE_IDS,
  withCompletion,
  withMilestones,
  type FlagsV1,
  type MilestoneId,
  type SetsV1,
} from "$lib/domain/collection-state";

export const ROOM_ORDER = [
  "nap-wing",
  "garden-annex",
  "departure-hall",
  "ball-room",
  "portrait-room",
  "guard-room",
  "new-acquisitions",
] as const;

export type RoomId = (typeof ROOM_ORDER)[number];

export const FALLBACK_ROOM: RoomId = "new-acquisitions";

/** The shelf counts toward the capstone and never earns a frame (GDD R-D). */
export const ROOM_SPECS: Readonly<Record<RoomId, { readonly earnsFrame: boolean }>> = {
  "nap-wing": { earnsFrame: true },
  "garden-annex": { earnsFrame: true },
  "departure-hall": { earnsFrame: true },
  "ball-room": { earnsFrame: true },
  "portrait-room": { earnsFrame: true },
  "guard-room": { earnsFrame: true },
  "new-acquisitions": { earnsFrame: false },
};

function isRoomId(value: string): value is RoomId {
  return (ROOM_ORDER as readonly string[]).includes(value);
}

/** An unknown or missing `set` lands on the loose shelf (GDD R-A). */
export function roomOf(value: string | null | undefined): RoomId {
  return typeof value === "string" && isRoomId(value) ? value : FALLBACK_ROOM;
}

/**
 * The editorial fields the manifest carries that `CardFaceModel` does not —
 * `set` and `chase` (GDD R-A/R-G). A binder call site needs no other type.
 */
export interface RoomMember {
  readonly id: string;
  readonly set?: string | null;
  readonly chase?: boolean;
}

export type BinderCard = CardFaceModel & RoomMember;

export interface RoomProgress {
  readonly id: RoomId;
  readonly members: readonly string[];
  readonly collected: number;
  readonly total: number;
  readonly ratio: number;
  readonly complete: boolean;
}

/** Rooms holding at least one card, in canonical order; empty rooms are omitted (E4). */
export function roomProgress(
  cards: readonly RoomMember[],
  seen: ReadonlySet<string>,
): readonly RoomProgress[] {
  const buckets = new Map<RoomId, string[]>();
  for (const card of cards) {
    const room = roomOf(card.set);
    const members = buckets.get(room);
    if (members === undefined) buckets.set(room, [card.id]);
    else members.push(card.id);
  }

  return ROOM_ORDER.filter((id) => buckets.has(id)).map((id) => {
    const members = buckets.get(id) ?? [];
    const total = members.length;
    const collected = members.reduce((count, member) => (seen.has(member) ? count + 1 : count), 0);
    return {
      id,
      members,
      collected,
      total,
      ratio: total === 0 ? 0 : collected / total,
      complete: total > 0 && collected === total,
    };
  });
}

export interface OverallProgress {
  readonly collected: number;
  readonly total: number;
  readonly ratio: number;
}

/** `seen ∩ manifest` over `manifest` — a stale seen id is never progress (R-C). */
export function overallProgress(
  cards: readonly RoomMember[],
  seen: ReadonlySet<string>,
): OverallProgress {
  const total = cards.length;
  const collected = cards.reduce((count, card) => (seen.has(card.id) ? count + 1 : count), 0);
  return { collected, total, ratio: total === 0 ? 0 : collected / total };
}

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** FNV-1a over sorted `id:room` pairs: order- and copy-insensitive. */
function fnv1a(input: string): string {
  let hash = FNV_OFFSET >>> 0;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function manifestStamp(cards: readonly RoomMember[]): string {
  const pairs = cards.map((card) => `${card.id}:${roomOf(card.set)}`).sort();
  return fnv1a(pairs.join("|"));
}

/** Every threshold reached and not yet acknowledged, in canonical order. */
export function milestonesToFire(
  overall: OverallProgress,
  acked: readonly MilestoneId[],
): readonly MilestoneId[] {
  if (overall.total <= 0) return [];
  return MILESTONE_IDS.filter((id) => {
    const pct = Number(id);
    return overall.collected * 100 >= overall.total * pct && !acked.includes(id);
  });
}

/**
 * A frame is a once-per-reset-cycle fact: any surviving snapshot keeps it, even
 * after a manifest change re-opens the room (E1). The shelf never earns one.
 */
export function frameUnlocked(room: string, sets: SetsV1): boolean {
  return isRoomId(room) && ROOM_SPECS[room].earnsFrame && sets[room] !== undefined;
}

/** Complete rooms whose snapshot is absent or predates a member they gained. */
export function completionsPending(
  rooms: readonly RoomProgress[],
  sets: SetsV1,
): readonly RoomProgress[] {
  return rooms.filter((room) => {
    if (!room.complete) return false;
    const snapshot = sets[room.id];
    if (snapshot === undefined) return true;
    // A newer global stamp alone is not a completion: an already-complete room
    // stays silent and keeps its completedAt (GDD E1). Only a room that gained
    // members since its snapshot has genuinely re-opened and re-completed.
    return room.total > snapshot.memberCount;
  });
}

export interface AdvanceInput {
  readonly cards: readonly RoomMember[];
  readonly seen: ReadonlySet<string>;
  readonly sets: SetsV1;
  readonly flags: FlagsV1;
  readonly now: string;
}

export interface AdvanceResult {
  readonly sets: SetsV1;
  readonly flags: FlagsV1;
  readonly completed: readonly RoomId[];
  readonly milestones: readonly MilestoneId[];
}

/**
 * Completions first, then milestones (the room's chime precedes the threshold).
 * Unchanged references are returned untouched so the store writes nothing.
 */
export function advance({ cards, seen, sets, flags, now }: AdvanceInput): AdvanceResult {
  const stamp = manifestStamp(cards);
  const rooms = roomProgress(cards, seen);
  const pending = completionsPending(rooms, sets);

  let nextSets = sets;
  for (const room of pending) {
    nextSets = withCompletion(nextSets, room.id, {
      completedAt: now,
      memberCount: room.total,
      manifestStamp: stamp,
    });
  }

  const fired = milestonesToFire(overallProgress(cards, seen), flags.milestones);
  const nextFlags = withMilestones(flags, fired);

  return {
    sets: nextSets,
    flags: nextFlags,
    completed: pending.map((room) => room.id),
    milestones: fired,
  };
}
