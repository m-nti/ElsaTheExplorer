/**
 * The PWA surfaces are quiet by construction: three always-mounted rows, no
 * entrance animation, and no dialog that opens itself (ADR-0009 §8; the
 * reduced-motion rule leaves no animation on row insertion).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SOURCE = readFileSync(
  new URL("../../src/lib/components/PwaStatus.svelte", import.meta.url),
  "utf8",
);

describe("PwaStatus surface", () => {
  it("mounts all three reserved rows", () => {
    for (const row of ["badge", "update", "install"]) {
      expect(SOURCE).toContain(`data-pwa-row="${row}"`);
    }
    expect(SOURCE.match(/data-pwa-row=/g)).toHaveLength(3);
  });

  it("declares no animation or transition on the rows", () => {
    const style = /<style>([\s\S]*)<\/style>/.exec(SOURCE)?.[1] ?? "";
    expect(style).not.toMatch(/\banimation\s*:/);
    expect(style).not.toMatch(/\btransition\s*:/);
  });

  it("opens the iOS sheet only from a handler, never at module scope", () => {
    expect(SOURCE).toContain("sheet?.showModal()");
    expect(SOURCE.match(/showModal\(/g)).toHaveLength(1);
  });

  it("gives every new control a target-sized hit area", () => {
    const style = /<style>([\s\S]*)<\/style>/.exec(SOURCE)?.[1] ?? "";
    expect(style).toMatch(/\.pwa__action\s*\{[\s\S]*min-height:\s*var\(--elsa-sizes-target\)/);
    expect(style).toMatch(/\.pwa__row\s*\{[\s\S]*min-height:\s*var\(--elsa-sizes-target\)/);
  });
});
