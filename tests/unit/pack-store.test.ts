import { expect, it } from "vitest";
import { pack } from "$lib/stores/pack.svelte";
import { focusReturn } from "$lib/a11y/focus.svelte";

it("opens with cards and captures the opener; restart bumps the run; finish closes", () => {
  const opener = { id: "open-pack" } as unknown as HTMLElement;
  pack.request([], opener);
  expect(pack.open).toBe(true);
  expect(focusReturn.peek("pack")).toBe(opener);
  const run = pack.run;
  pack.restart();
  expect(pack.run).toBe(run + 1);
  pack.finish();
  expect(pack.open).toBe(false);
  focusReturn.forget("pack");
});
