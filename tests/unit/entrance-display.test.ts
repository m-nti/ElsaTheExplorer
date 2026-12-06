/**
 * Entrance display derivations (#14).
 *
 * The four phases are a presentation contract: which dictionary key labels the
 * catalogue line, whether the CTA changes its label, whether a progressbar role
 * exists, and how the `P` hint splits around its `<kbd>`. Keeping this pure lets
 * the component stay a layout and the copy test stay a dictionary test.
 */
import { describe, expect, it } from "vitest";
import {
  ctaKey,
  fillPercent,
  hintParts,
  noteKey,
  progressKey,
  zuwachsKey,
} from "$lib/domain/entrance";

describe("phase keys", () => {
  it("maps every phase to its catalogue-line key", () => {
    expect(progressKey("loading")).toBe("state.loading.stage");
    expect(progressKey("ready")).toBe("progress.overall");
    expect(progressKey("empty")).toBe("state.empty.count");
    expect(progressKey("error")).toBe("state.error.catalogue");
  });

  it("changes the CTA label only in the empty state", () => {
    expect(ctaKey("loading")).toBe("stage.cta");
    expect(ctaKey("ready")).toBe("stage.cta");
    expect(ctaKey("error")).toBe("stage.cta");
    expect(ctaKey("empty")).toBe("stage.cta.empty");
  });

  it("shows the rule note only when the catalogue is ready", () => {
    expect(noteKey("ready")).toBe("progress.note");
    expect(noteKey("loading")).toBeNull();
    expect(noteKey("empty")).toBeNull();
    expect(noteKey("error")).toBeNull();
  });
});

describe("fillPercent", () => {
  it("keeps the fill honest at both ends and clamps bad totals", () => {
    expect(fillPercent(0, 24)).toBe("0%");
    expect(fillPercent(24, 24)).toBe("100%");
    expect(fillPercent(3, 24)).toBe("12.5%");
    expect(fillPercent(1, 3)).toBe("33.33%");
    expect(fillPercent(2, 0)).toBe("0%");
    expect(fillPercent(-2, 24)).toBe("0%");
    expect(fillPercent(30, 24)).toBe("100%");
  });
});

describe("zuwachsKey", () => {
  it("uses the singular only for one arrival", () => {
    expect(zuwachsKey(1)).toBe("zuwachs.line.one");
    expect(zuwachsKey(2)).toBe("zuwachs.line");
    expect(zuwachsKey(0)).toBe("zuwachs.line");
  });
});

describe("hintParts", () => {
  it("splits the backticked key out of the German hint", () => {
    expect(hintParts("Drück `P`, um ein Pack zu öffnen.")).toEqual({
      before: "Drück ",
      key: "P",
      after: ", um ein Pack zu öffnen.",
    });
  });

  it("splits the English hint the same way", () => {
    expect(hintParts("Press `P` to open a pack.")).toEqual({
      before: "Press ",
      key: "P",
      after: " to open a pack.",
    });
  });

  it("leaves a plain hint intact", () => {
    expect(hintParts("No shortcut.")).toEqual({
      before: "No shortcut.",
      key: "",
      after: "",
    });
  });
});
