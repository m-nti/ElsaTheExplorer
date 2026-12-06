import { expect, it } from "vitest";
import {
  packCardAction,
  packCardLabel,
  revealAnnouncement,
  skipAnnouncement,
  summaryAnnouncement,
} from "$lib/domain/pack-copy";
import { cardStars } from "$lib/domain/card-stars";
import type { CardFaceModel } from "$lib/domain/card";
import { DICTIONARIES, type MessageKey } from "$lib/stores/dictionary";

const model: CardFaceModel = {
  id: "elsa-01",
  number: "No. 01",
  name: "Blickkontakt-Expertin",
  mood: "Aufmerksam",
  rarity: "holo",
  rarityLabel: "Holo-Pracht",
  stars: cardStars("holo"),
  edition: "Erste Auflage · Serie I",
  keyword: "Blickkontakt",
  story: "…",
  printLine: "Fantasiewerte · nur zum Spaß",
  stats: [{ label: "Blick", value: "98" }],
  serial: "ELSA · 0001 / 0004",
  credit: "Foto: Hausarchiv",
  photo: { src: "/img/photo-unavailable.webp", alt: "Elsa.", width: 540, height: 720 },
};

/** Keys this ticket adds, one message per row of copy-deck §4. */
const PACK_KEYS: readonly MessageKey[] = [
  "nav.close.pack",
  "stage.cta",
  "pack.dialog.title",
  "pack.eyebrow",
  "pack.hint",
  "pack.btn.another",
  "pack.list.aria",
  "pack.card.aria",
  "pack.card.action",
  "pack.count",
  "pack.card.revealed",
  "pack.skipped",
  "pack.summary",
  "pack.summary.one",
  "live.pack.open",
];

it("formats the card label, reveal line, skip line and summary", () => {
  expect(packCardAction(0, 4, "de")).toBe("Karte 1 öffnen");
  expect(packCardLabel(0, 4, model, "de")).toBe(
    "Karte 1 öffnen: Blickkontakt-Expertin, Holo-Pracht",
  );
  expect(revealAnnouncement(0, 4, model, "de")).toBe(
    "Karte 1 von 4: Blickkontakt-Expertin. Holo-Pracht.",
  );
  expect(skipAnnouncement(2, 4, "de")).toBe("2 von 4 Karten gesammelt.");
  expect(summaryAnnouncement(["A", "B"], "de")).toBe("2 Karten: A, B.");
  expect(summaryAnnouncement(["A"], "de")).toBe("Eine Karte: A.");
});

it("keeps every pack line free of the exclamation mark in both locales", () => {
  for (const locale of ["de", "en"] as const) {
    const lines = [
      DICTIONARIES[locale]["live.pack.open"],
      packCardLabel(0, 4, model, locale),
      revealAnnouncement(0, 4, model, locale),
      skipAnnouncement(2, 4, locale),
      summaryAnnouncement(["A", "B"], locale),
    ];
    for (const line of lines) expect(line).not.toContain("!");
  }
});

it("ships every pack key in both dictionaries", () => {
  for (const key of PACK_KEYS) {
    expect(DICTIONARIES.de[key]).toBeTruthy();
    expect(DICTIONARIES.en[key]).toBeTruthy();
  }
});
