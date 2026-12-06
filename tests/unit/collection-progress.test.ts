/**
 * Collection progress (#16, GDD R-A/R-C/R-D/R-F, binder §5/§6).
 *
 * Progress is derived from manifest membership and the seen-set, never stored.
 * `sets.v1` records completion events only, and `advance()` is the one reducer
 * that turns cards + collected + stored state into next state + events.
 */
import { expect, it } from "vitest";
import {
  ROOM_ORDER,
  advance,
  completionsPending,
  frameUnlocked,
  manifestStamp,
  milestonesToFire,
  overallProgress,
  roomOf,
  roomProgress,
  type RoomMember,
} from "$lib/domain/collection-progress";
import { EMPTY_FLAGS, EMPTY_SETS } from "$lib/domain/collection-state";

const NOW = "2026-12-06T10:00:00.000Z";
const cards = [
  { id: "a", set: "nap-wing" },
  { id: "b", set: "nap-wing" },
  { id: "c" },
  { id: "d", set: "garden-annex" },
  { id: "e", set: "not-a-room" },
];

/** `check:ts` fails if `chase` is missing from the member type (GDD R-G). */
const chaseCard = { id: "chase", set: "portrait-room", chase: true } satisfies RoomMember;

it("carries the editorial set and chase fields on a member entry", () => {
  expect(chaseCard.chase).toBe(true);
  expect(roomOf(chaseCard.set)).toBe("portrait-room");
  expect(roomProgress([chaseCard], new Set(["chase"]))[0]?.complete).toBe(true);
});

it("keeps the canonical room order and the shelf last", () => {
  expect(ROOM_ORDER).toEqual([
    "nap-wing",
    "garden-annex",
    "departure-hall",
    "ball-room",
    "portrait-room",
    "guard-room",
    "new-acquisitions",
  ]);
  expect(roomOf(undefined)).toBe("new-acquisitions");
  expect(roomOf("not-a-room")).toBe("new-acquisitions");
  expect(roomOf("ball-room")).toBe("ball-room");
});

it("groups cards, omits empty rooms and counts only manifest members", () => {
  const rooms = roomProgress(cards, new Set(["a", "e", "ghost"]));
  expect(rooms.map((room) => room.id)).toEqual(["nap-wing", "garden-annex", "new-acquisitions"]);
  expect(rooms[0]).toMatchObject({ collected: 1, total: 2, ratio: 0.5, complete: false });
  expect(rooms[2]?.members).toEqual(["c", "e"]);
  expect(rooms.every((room) => room.total > 0)).toBe(true);
  expect(overallProgress(cards, new Set(["a", "e", "ghost"]))).toEqual({
    collected: 2,
    total: 5,
    ratio: 0.4,
  });
});

it("fires the missed thresholds in order and then stops", () => {
  expect(milestonesToFire({ collected: 0, total: 4, ratio: 0 }, [])).toEqual([]);
  expect(milestonesToFire({ collected: 1, total: 4, ratio: 0.25 }, [])).toEqual(["25"]);
  expect(milestonesToFire({ collected: 2, total: 4, ratio: 0.5 }, [])).toEqual(["25", "50"]);
  expect(milestonesToFire({ collected: 2, total: 4, ratio: 0.5 }, ["25"])).toEqual(["50"]);
  expect(milestonesToFire({ collected: 2, total: 4, ratio: 0.5 }, ["25", "50"])).toEqual([]);
  expect(milestonesToFire({ collected: 4, total: 4, ratio: 1 }, [])).toEqual(["25", "50", "75"]);
  expect(milestonesToFire({ collected: 0, total: 0, ratio: 0 }, [])).toEqual([]);
});

it("stamps the manifest by membership, not by order or copy", () => {
  const reordered = [cards[1], cards[0], cards[2], cards[3], cards[4]] as RoomMember[];
  expect(manifestStamp(reordered)).toBe(manifestStamp(cards));
  expect(manifestStamp([...cards, { id: "f" }])).not.toBe(manifestStamp(cards));
  expect(manifestStamp([{ id: "a", set: "ball-room" }, ...cards.slice(1)])).not.toBe(
    manifestStamp(cards),
  );
});

it("records a completion once, then keeps the same state on a second pass", () => {
  const four = [
    { id: "a", set: "nap-wing" },
    { id: "b", set: "nap-wing" },
    { id: "c" },
    { id: "d" },
  ];
  const seen = new Set(["a", "b"]);
  const first = advance({ cards: four, seen, sets: EMPTY_SETS, flags: EMPTY_FLAGS, now: NOW });
  expect(first.completed).toEqual(["nap-wing"]);
  expect(first.milestones).toEqual(["25", "50"]);
  expect(first.sets["nap-wing"]).toEqual({
    completedAt: NOW,
    memberCount: 2,
    manifestStamp: manifestStamp(four),
  });
  const second = advance({
    cards: four,
    seen,
    sets: first.sets,
    flags: first.flags,
    now: NOW,
  });
  expect(second.sets).toBe(first.sets);
  expect(second.flags).toBe(first.flags);
  expect(second.completed).toEqual([]);
  expect(second.milestones).toEqual([]);
});

it("keeps the frame after the stamp moves and re-completes once", () => {
  const two = [
    { id: "a", set: "nap-wing" },
    { id: "b", set: "nap-wing" },
  ];
  const stale = {
    "nap-wing": { completedAt: NOW, memberCount: 1, manifestStamp: "old" },
  };
  expect(frameUnlocked("nap-wing", stale)).toBe(true);
  const open = advance({
    cards: two,
    seen: new Set(["a"]),
    sets: stale,
    flags: EMPTY_FLAGS,
    now: NOW,
  });
  expect(open.completed).toEqual([]);
  expect(open.sets).toBe(stale);
  const again = advance({
    cards: two,
    seen: new Set(["a", "b"]),
    sets: stale,
    flags: EMPTY_FLAGS,
    now: NOW,
  });
  expect(again.completed).toEqual(["nap-wing"]);
  expect(again.sets["nap-wing"]?.manifestStamp).toBe(manifestStamp(two));
});

it("the shelf completes and announces but earns no frame", () => {
  const shelf = {
    "new-acquisitions": { completedAt: NOW, memberCount: 1, manifestStamp: "s" },
  };
  expect(frameUnlocked("new-acquisitions", shelf)).toBe(false);
  const one = [{ id: "c" }];
  const out = advance({
    cards: one,
    seen: new Set(["c"]),
    sets: EMPTY_SETS,
    flags: EMPTY_FLAGS,
    now: NOW,
  });
  expect(out.completed).toEqual(["new-acquisitions"]);
});

it("lists pending completions in canonical order", () => {
  const rooms = roomProgress(cards, new Set(["a", "b", "c", "d", "e"]));
  expect(completionsPending(rooms, EMPTY_SETS).map((room) => room.id)).toEqual([
    "nap-wing",
    "garden-annex",
    "new-acquisitions",
  ]);
});

it("keeps a still-complete room silent when only the global stamp moves", () => {
  const three = [
    { id: "a", set: "nap-wing" },
    { id: "b", set: "nap-wing" },
    { id: "c", set: "guard-room" },
  ];
  const completedAt = "2026-01-01T00:00:00.000Z";
  const sets = {
    "nap-wing": { completedAt, memberCount: 2, manifestStamp: "old" },
  };
  const flags = { ...EMPTY_FLAGS, milestones: ["25", "50"] as const };
  const out = advance({
    cards: three,
    seen: new Set(["a", "b"]),
    sets,
    flags,
    now: NOW,
  });

  expect(out.completed).toEqual([]);
  expect(out.sets).toBe(sets);
  expect(out.sets["nap-wing"]?.completedAt).toBe(completedAt);
  expect(out.flags).toBe(flags);
});

it("re-completes a room that gained a member, then stays silent", () => {
  const two = [
    { id: "a", set: "nap-wing" },
    { id: "b", set: "nap-wing" },
  ];
  const sets = {
    "nap-wing": { completedAt: "2026-01-01T00:00:00.000Z", memberCount: 1, manifestStamp: "old" },
  };
  const flags = { ...EMPTY_FLAGS, milestones: ["25", "50", "75"] as const };
  const first = advance({ cards: two, seen: new Set(["a", "b"]), sets, flags, now: NOW });

  expect(first.completed).toEqual(["nap-wing"]);
  expect(first.sets["nap-wing"]).toEqual({
    completedAt: NOW,
    memberCount: 2,
    manifestStamp: manifestStamp(two),
  });

  const second = advance({
    cards: two,
    seen: new Set(["a", "b"]),
    sets: first.sets,
    flags: first.flags,
    now: NOW,
  });
  expect(second.completed).toEqual([]);
  expect(second.sets).toBe(first.sets);
});

it("re-completes once after a reset cycle starts from empty sets", () => {
  const one = [{ id: "c", set: "guard-room" }];
  const flags = { ...EMPTY_FLAGS, milestones: ["25", "50", "75"] as const };
  const first = advance({
    cards: one,
    seen: new Set(["c"]),
    sets: EMPTY_SETS,
    flags,
    now: NOW,
  });
  expect(first.completed).toEqual(["guard-room"]);

  const second = advance({
    cards: one,
    seen: new Set(["c"]),
    sets: first.sets,
    flags: first.flags,
    now: NOW,
  });
  expect(second.completed).toEqual([]);
});
