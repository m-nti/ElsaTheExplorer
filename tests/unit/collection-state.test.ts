/**
 * `sets.v1` / `flags.v1` shapes and defensive parsers (#16).
 *
 * Parsing is field-by-field on purpose: unknown fields are dropped, because a
 * new field is a new key version, not a tolerant read (ADR-0003 §1).
 */
import { expect, it } from "vitest";
import {
  EMPTY_FLAGS,
  EMPTY_SETS,
  parseFlags,
  parseSets,
  withCompletion,
  withMilestones,
} from "$lib/domain/collection-state";

it("returns null for a payload that is not an object", () => {
  for (const raw of [null, 7, "x", [], undefined]) expect(parseFlags(raw)).toBeNull();
});

it("normalises a flags payload field by field", () => {
  expect(parseFlags({})).toEqual(EMPTY_FLAGS);
  expect(parseFlags({ milestones: ["25", "99", "25"], masterIndex: "yes" })).toEqual({
    milestones: ["25"],
    lastManifestStamp: "",
    diploma: null,
    masterIndex: false,
  });
  const diploma = { completedAt: "2026-12-06T10:00:00.000Z", cards: 8, lap: 2, ownerLine: "x" };
  expect(parseFlags({ diploma })).toMatchObject({ diploma });
  expect(parseFlags({ diploma: { completedAt: 4 } })).toMatchObject({ diploma: null });
});

it("keeps only well-formed snapshots", () => {
  const good = { completedAt: "2026-12-06T10:00:00.000Z", memberCount: 8, manifestStamp: "abc" };
  expect(parseSets({ "nap-wing": good })).toEqual({ "nap-wing": good });
  expect(parseSets({ "nap-wing": { completedAt: 1, memberCount: "8", manifestStamp: null } })).toEqual({});
  expect(parseSets([])).toBeNull();
});

it("returns the same object when a transition changes nothing", () => {
  expect(withMilestones(EMPTY_FLAGS, [])).toBe(EMPTY_FLAGS);
  expect(withCompletion(EMPTY_SETS, "nap-wing", { completedAt: "a", memberCount: 1, manifestStamp: "s" }))
    .not.toBe(EMPTY_SETS);
});

it("appends milestones in canonical order, never twice", () => {
  expect(withMilestones(EMPTY_FLAGS, ["50", "25"]).milestones).toEqual(["25", "50"]);
  const once = withMilestones(EMPTY_FLAGS, ["25"]);
  expect(withMilestones(once, ["25"])).toBe(once);
});

it("does not mutate the input snapshot map", () => {
  const before = parseSets({ "nap-wing": { completedAt: "a", memberCount: 1, manifestStamp: "s" } })!;
  withCompletion(before, "ball-room", { completedAt: "b", memberCount: 2, manifestStamp: "t" });
  expect(Object.keys(before)).toEqual(["nap-wing"]);
});
