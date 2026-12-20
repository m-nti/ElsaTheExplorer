/**
 * Mechanical no-original and no-storage gates over the reading room's source
 * (#17, E-ORG-01/02/05).
 *
 * The media suite proves the shipped journey; this gate proves the code cannot
 * regress by carrying an original `photos/<file>` literal, a `?view=` alias, or
 * a storage write into a card component or the detail store.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Literals that address the archive's originals rather than a derivative. */
const ORIGINAL = /["'`](?:\/)?photos\/(?!(?:derived|thumbs|converted|\.cache)\/)[^"'`\s]+\.(?:jpe?g|png|webp|heic)["'`]/i;
const VIEW_ALIAS = /[?&]view=/i;
const STORAGE = /\b(?:localStorage|sessionStorage)\b|\bpersistence\b/;

/** Every violation the gate can see in one file's text. */
export function sourceViolations(source: string, checkStorage: boolean): string[] {
  const found: string[] = [];
  if (ORIGINAL.test(source)) found.push("original photo path");
  if (VIEW_ALIAS.test(source)) found.push("?view= alias");
  if (checkStorage && STORAGE.test(source)) found.push("storage reference");
  return found;
}

const SHIPPED_SURFACES = [
  "src/App.svelte",
  "src/lib/components/CardFace.svelte",
  "src/lib/components/CardBack.svelte",
  "src/lib/components/CardDialog.svelte",
  "src/lib/stores/detail.svelte.ts",
] as const;

function read(path: string): string {
  return readFileSync(path, "utf8");
}

describe("the no-original gate has teeth", () => {
  it("catches a bare original, a view alias and a storage write", () => {
    expect(sourceViolations('const src = "/photos/elsa-01.jpg";', false)).toEqual([
      "original photo path",
    ]);
    expect(sourceViolations('const url = "/photos.php?view=elsa-01.jpg";', false)).toEqual([
      "?view= alias",
    ]);
    expect(sourceViolations("const seen = localStorage.getItem('x');", true)).toEqual([
      "storage reference",
    ]);
  });

  it("allows the fixed ladder and a bounded derivative path", () => {
    expect(sourceViolations('const src = "/img/photo-unavailable.webp";', false)).toEqual([]);
    expect(
      sourceViolations('const src = "/photos/derived/detail/elsa-01.webp";', false),
    ).toEqual([]);
    expect(
      sourceViolations('const src = "photos.php?image=elsa-01.jpg&size=detail";', false),
    ).toEqual([]);
  });
});

describe("the shipped reading room", () => {
  it("never addresses an original or the ?view= alias", () => {
    for (const path of SHIPPED_SURFACES) {
      expect(sourceViolations(read(path), false), path).toEqual([]);
    }
  });

  it("never writes storage from the dialog's own code", () => {
    for (const path of SHIPPED_SURFACES.filter((entry) => !entry.endsWith("App.svelte"))) {
      expect(sourceViolations(read(path), true), path).toEqual([]);
    }
  });
});
