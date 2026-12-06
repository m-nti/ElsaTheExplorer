import { expect, it } from "vitest";
import {
  cardSettled,
  dollyStarted,
  initialPackState,
  pullbackEnded,
  skipPack,
} from "$lib/domain/pack-reveal";

it("advances one card per settle and starts the pull-back after the fourth", () => {
  let state = initialPackState(4, false);
  expect(state).toEqual({ phase: "revealing", focus: 0, revealed: 0 });
  state = cardSettled(state, 4);
  expect(state.revealed).toBe(1);
  state = dollyStarted(state, 4);
  expect(state.focus).toBe(1);
  state = cardSettled(state, 4);
  state = dollyStarted(state, 4);
  state = cardSettled(state, 4);
  state = dollyStarted(state, 4);
  state = cardSettled(state, 4);
  expect(state).toEqual({ phase: "pulling-back", focus: 3, revealed: 4 });
  expect(pullbackEnded(state).phase).toBe("settled");
});

it("reduced motion is the settled frame at first paint", () => {
  expect(initialPackState(4, true)).toEqual({ phase: "settled", focus: 0, revealed: 4 });
});

it("a skip returns exactly the revealed prefix", () => {
  let state = initialPackState(4, false);
  state = cardSettled(state, 4);
  state = dollyStarted(state, 4);
  state = cardSettled(state, 4);
  const ids = ["a", "b", "c", "d"];
  const skipped = skipPack(state, ids);
  expect(skipped).toEqual({ ids: ["a", "b"], count: 2, skippedMidReveal: true });

  const duringPullback = skipPack({ phase: "pulling-back", focus: 3, revealed: 4 }, ids);
  expect(duringPullback.ids).toEqual(ids);
  expect(duringPullback.count).toBe(4);
  expect(duringPullback.skippedMidReveal).toBe(false);
});
