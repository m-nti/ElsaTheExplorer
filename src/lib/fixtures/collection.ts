/**
 * The B1/B2 sample models, shared by the app and the pack theatre (#15).
 *
 * The manifest → CardView pipeline arrives with the catalogue phase; until
 * then these four models make the tile contract (alt, state word, focus
 * identity) and the pack reveal real and measurable. `COLLECTION_FIXTURE` is
 * the binder's order. `PACK_FIXTURE` is the same four models reordered so the
 * holo card lands last, per the 4-card reveal canon (`pack-opening.md` §1).
 */
import { cardStars } from "$lib/domain/card-stars";
import type { CardFaceModel } from "$lib/domain/card";

export const COLLECTION_FIXTURE: readonly CardFaceModel[] = Object.freeze([
  {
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
    printLine: "Fantasiewerte · nur zum Spaß",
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
  },
  {
    id: "elsa-02",
    number: "No. 02",
    name: "Deckenhöhlen-Späherin",
    mood: "Verschlafen",
    rarity: "rare",
    rarityLabel: "Selten",
    stars: cardStars("rare"),
    edition: "Erste Auflage · Serie I",
    keyword: "Deckenhöhle",
    story:
      "Von innen ist die Decke ein Zelt. Von außen ist sie eine Decke. Sie hat für beides Verständnis.",
    printLine: "Fantasiewerte · nur zum Spaß",
    stats: [
      { label: "Tiefe", value: "3" },
      { label: "Schlaf", value: "14 h" },
      { label: "Leckerli", value: "9" },
    ],
    serial: "ELSA · 0002 / 0004",
    credit: "Foto: Hausarchiv",
    photo: {
      src: "/img/photo-unavailable.webp",
      alt: "Elsa blickt unter einer Decke hervor.",
      width: 540,
      height: 720,
      focus: { x: 0.5, y: 0.42 },
    },
  },
  {
    id: "elsa-03",
    number: "No. 03",
    name: "Fensterbank-Strategin",
    mood: "Beobachtend",
    rarity: "common",
    rarityLabel: "Häufig",
    stars: cardStars("common"),
    edition: "Erste Auflage · Serie I",
    keyword: "Ausblick",
    story:
      "Sie prüft die Straße auf Vorgänge, die ihrer Aufsicht bedürfen. Es sind viele.",
    printLine: "Fantasiewerte · nur zum Spaß",
    stats: [
      { label: "Blick", value: "87" },
      { label: "Geduld", value: "11" },
      { label: "Leckerli", value: "17" },
    ],
    serial: "ELSA · 0003 / 0004",
    credit: "Foto: Hausarchiv",
    photo: {
      src: "/img/photo-unavailable.webp",
      alt: "Elsa sitzt auf der Fensterbank und schaut hinaus.",
      width: 540,
      height: 720,
      focus: { x: 0.5, y: 0.42 },
    },
  },
  {
    id: "elsa-04",
    number: "No. 04",
    name: "Abfahrtsaal-Kundschafterin",
    mood: "Reisefertig",
    rarity: "rare",
    rarityLabel: "Selten",
    stars: cardStars("rare"),
    edition: "Erste Auflage · Serie I",
    keyword: "Abfahrt",
    story:
      "Sie erkennt ein Ziel am Geräusch des Motors. Der Abfahrtsaal ist ihr liebster Raum.",
    printLine: "Fantasiewerte · nur zum Spaß",
    stats: [
      { label: "Fahrt", value: "42" },
      { label: "Nase", value: "10" },
      { label: "Leckerli", value: "21" },
    ],
    serial: "ELSA · 0004 / 0004",
    credit: "Foto: Hausarchiv",
    photo: {
      src: "/img/photo-unavailable.webp",
      alt: "Elsa sitzt im Auto und legt die Nase an die Scheibe.",
      width: 540,
      height: 720,
      focus: { x: 0.5, y: 0.42 },
    },
  },
]);

/** The reveal order: the holo card last, never first (pack-opening.md §1). */
export const PACK_FIXTURE: readonly CardFaceModel[] = Object.freeze([
  ...COLLECTION_FIXTURE.slice(1),
  ...COLLECTION_FIXTURE.slice(0, 1),
]);
