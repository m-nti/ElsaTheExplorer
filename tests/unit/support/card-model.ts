import { cardStars } from "$lib/domain/card-stars";
import type { CardFaceModel } from "$lib/domain/card";

/**
 * One shared `elsa-01` card model for the reading-room unit tests.
 *
 * Taken from the shipped fixture so the composed labels the tests pin are the
 * ones the product actually prints: the plate number keeps its `No.` prefix,
 * and the field story is the German copy.
 */
export const elsaOne: CardFaceModel = {
  id: "elsa-01",
  number: "No. 01",
  name: "Blickkontakt-Expertin",
  mood: "Aufmerksam",
  rarity: "holo",
  rarityLabel: "Holo-Pracht",
  stars: cardStars("holo"),
  edition: "Erste Auflage · Serie I",
  keyword: "Blickkontakt",
  story:
    "Sie sieht dich an, bis du dich einverstanden erklärst. Das Archiv nennt das Verfahren „Einverständnis durch Aufmerksamkeit“.",
  printLine: "Fantasiewerte · mit voller Überzeugung",
  stats: [
    { label: "Blick", value: "98" },
    { label: "Schlaf", value: "12 h" },
    { label: "Leckerli", value: "24" },
  ],
  serial: "ELSA · 0001 / 0004",
  credit: "Foto: Hausarchiv",
  photo: {
    src: "/img/photo-unavailable.webp",
    alt: "Elsa schläft zusammengerollt auf einer grünen Decke.",
    width: 540,
    height: 720,
    focus: { x: 0.5, y: 0.42 },
  },
};
