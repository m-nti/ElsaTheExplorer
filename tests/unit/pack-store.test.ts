import { expect, it } from "vitest";
import { pack } from "$lib/stores/pack.svelte";
import { focusReturn } from "$lib/a11y/focus.svelte";

it("opens with cards and captures the opener; finish closes; reopen starts a run", () => {
  const opener = { id: "open-pack" } as unknown as HTMLElement;
  pack.request([], opener);
  expect(pack.open).toBe(true);
  expect(focusReturn.peek("pack")).toBe(opener);
  const run = pack.run;
  pack.finish();
  expect(pack.open).toBe(false);
  pack.reopen();
  expect(pack.open).toBe(true);
  expect(pack.run).toBe(run + 1);
  // The footer chain keeps the original opener for the final close.
  expect(focusReturn.peek("pack")).toBe(opener);
  focusReturn.forget("pack");
});
