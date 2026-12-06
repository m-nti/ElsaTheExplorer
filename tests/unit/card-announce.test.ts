import { describe, expect, it } from "vitest";
import {
  cardAriaLabel,
  flipLine,
  navigationLine,
  openLine,
  positionLine,
  rarityName,
} from "$lib/domain/card-announce";
import { elsaOne as model } from "./support/card-model";

describe("composed card labels (copy-deck §5)", () => {
  it("localises the rarity word independently of the chip data", () => {
    expect(rarityName("holo", "de")).toBe("Holo-Pracht");
    expect(rarityName("holo", "en")).toBe("Holo glory");
  });

  it("composes the DE and EN open lines from the key", () => {
    expect(openLine(model, "de")).toBe("01. Blickkontakt-Expertin. Holo-Pracht.");
    expect(openLine(model, "en")).toBe("No. 01. Blickkontakt-Expertin. Holo glory.");
  });

  it("announces position and name in one navigation line", () => {
    expect(navigationLine(model, { number: 2, total: 4 }, "de")).toBe(
      "2 von 4. 01. Blickkontakt-Expertin. Holo-Pracht.",
    );
  });

  it("formats the position line alone", () => {
    expect(positionLine({ number: 3, total: 4 }, "en")).toBe("3 of 4.");
  });

  it("puts the Fantasiewerte label before the values", () => {
    const label = cardAriaLabel(model, "de");
    expect(label.indexOf("Fantasiewerte")).toBeGreaterThan(-1);
    expect(label.indexOf("Fantasiewerte")).toBeLessThan(label.indexOf("Blick 98"));
    expect(label).not.toContain("!");
  });

  it("names each face", () => {
    expect(flipLine("back", "de")).toBe("Rückseite der Karte.");
    expect(flipLine("front", "en")).toBe("Card front.");
  });
});
