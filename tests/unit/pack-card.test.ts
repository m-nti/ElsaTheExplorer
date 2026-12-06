import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

const face = readFileSync(new URL("../../src/lib/components/CardFace.svelte", import.meta.url), "utf8");
const card = readFileSync(new URL("../../src/lib/components/PackCard.svelte", import.meta.url), "utf8");

it("gives CardFace an element choice and PackCard a real button", () => {
  expect(face).toContain('nameAs?: "h2" | "span"');
  expect(face).toContain("<svelte:element this={nameAs}");
  expect(card).toContain("<button");
  expect(card).toContain('type="button"');
  expect(card).toContain("aria-labelledby=");
  expect(card).toContain("packCardAction(");
  expect(card).toContain("id={actionId}");
  expect(card).toContain('<CardFace {model} nameAs="span" compact />');
});

it("does not let the button box add width around the face", () => {
  for (const declaration of ["width: 100%", "padding: 0", "border: 0", "background: none"]) {
    expect(card).toContain(declaration);
  }
});
