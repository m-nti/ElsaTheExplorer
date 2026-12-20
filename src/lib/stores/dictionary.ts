/**
 * Typed DE/EN dictionary — data, not state.
 *
 * Kept apart from `i18n.svelte.ts` so the dictionary is importable by node
 * tests (no runes compilation) and so the copy-drift gates compare data to the
 * copy deck, not a mounted store. `i18n.svelte.ts` re-exports this surface, so
 * call sites keep importing from the store.
 *
 * DE is the master; EN must satisfy the same `Dictionary`. The deck
 * (`design/copy/copy-deck.md`) is the source of record for every value.
 */

export const LOCALES = ["de", "en"] as const;

export type Locale = (typeof LOCALES)[number];

export type MessageKey =
  | "app.title"
  | "app.tagline"
  | "meta.title"
  | "stage.eyebrow"
  | "stage.h1"
  | "stage.h1.line1"
  | "stage.h1.line2"
  | "stage.lede"
  | "stage.cta"
  | "stage.cta.empty"
  | "stage.seal.aria"
  | "stage.seal.edition"
  | "stage.hint"
  | "progress.overall"
  | "progress.note"
  | "zuwachs.line"
  | "zuwachs.line.one"
  | "state.loading.stage"
  | "state.loading.grid"
  | "state.empty.count"
  | "state.empty.owner"
  | "card.serial"
  | "card.image.alt"
  | "card.stats.label"
  | "card.stat.eyeContact"
  | "card.stat.calm"
  | "card.stat.travel"
  | "card.credit"
  | "card.rarity.common"
  | "card.rarity.rare"
  | "card.rarity.holo"
  | "card.aria.open"
  | "card.aria.position"
  | "card.mood"
  | "card.flip.hint"
  | "card.flip.back"
  | "card.flip.front"
  | "card.btn.save"
  | "card.btn.share"
  | "card.share.title"
  | "card.share.text"
  | "card.share.shared"
  | "card.share.copied"
  | "card.share.error"
  | "nav.card.prev"
  | "nav.card.next"
  | "catalogue.title"
  | "catalogue.lede"
  | "catalogue.lede.rooms"
  | "nav.view.group"
  | "nav.view.all"
  | "nav.view.rooms"
  | "view.announce.rooms"
  | "view.announce.all"
  | "grid.aria"
  | "grid.aria.rooms"
  | "tile.badge.location"
  | "tile.badge.new"
  | "set.name.nap-wing"
  | "set.name.garden-annex"
  | "set.name.departure-hall"
  | "set.name.ball-room"
  | "set.name.portrait-room"
  | "set.name.guard-room"
  | "set.name.new-acquisitions"
  | "set.chip.nap-wing"
  | "set.chip.garden-annex"
  | "set.chip.departure-hall"
  | "set.chip.ball-room"
  | "set.chip.portrait-room"
  | "set.chip.guard-room"
  | "milestone.25.label"
  | "milestone.50.label"
  | "milestone.75.label"
  | "outfit.25"
  | "outfit.50"
  | "outfit.75"
  | "set.progress.line"
  | "set.row.aria"
  | "set.complete.announce"
  | "set.complete.note"
  | "catalogue.milestone"
  | "card.set.chip"
  | "nav.catalogue"
  | "nav.close.card"
  | "nav.close.pack"
  | "nav.wordmark.aria"
  | "nav.skip"
  | "nav.lang.group"
  | "nav.lang.de"
  | "nav.lang.de.aria"
  | "nav.lang.en"
  | "nav.lang.en.aria"
  | "nav.sound.on"
  | "nav.sound.off"
  | "nav.sound.aria"
  | "tile.aria.open"
  | "tile.aria.open.unseen"
  | "tile.state.collected"
  | "tile.state.unseen"
  | "state.offline"
  | "state.error.catalogue"
  | "reset.trigger"
  | "reset.title"
  | "reset.body"
  | "reset.confirm"
  | "reset.cancel"
  | "reset.unavailable"
  | "live.lang.switch"
  | "live.pack.open"
  | "live.reset.done"
  | "state.offline.nocache"
  | "state.offline.badge"
  | "state.offline.date"
  | "state.offline.age"
  | "state.online.restored"
  | "update.ready"
  | "update.reload"
  | "update.dismiss"
  | "install.cta"
  | "install.dismiss"
  | "install.ios.title"
  | "install.ios.body"
  | "install.ios.close"
  | "reset.cache.cta"
  | "reset.cache.body"
  | "reset.cache.done"
  | "pack.dialog.title"
  | "pack.eyebrow"
  | "pack.hint"
  | "pack.btn.another"
  | "pack.list.aria"
  | "pack.card.aria"
  | "pack.card.action"
  | "pack.count"
  | "pack.card.revealed"
  | "pack.skipped"
  | "pack.summary"
  | "pack.summary.one";

export type Dictionary = Readonly<Record<MessageKey, string>>;

const DE: Dictionary = {
  "app.title": "Elsa the Explorer",
  "app.tagline": "Das Leben einer Hündin, die weiß, dass sie wichtig ist.",
  "meta.title": "Elsa the Explorer — Das Kartenwerk",
  "stage.eyebrow": "Sammlung I",
  "stage.h1": "Was steckt in der Sammlung?",
  "stage.h1.line1": "Was steckt",
  "stage.h1.line2": "in der Sammlung?",
  "stage.lede":
    "Vier Karten pro Pack, mindestens eine glänzt. Jede kommt einmal dran, bevor eine wiederkommt — Ordnung muss sein.",
  "stage.cta": "Pack öffnen",
  "stage.cta.empty": "Noch keine Karten",
  "stage.seal.aria": "Ein Pack Elsa-Karten öffnen",
  "stage.seal.edition": "1. Auflage",
  "stage.hint": "Drück `P`, um ein Pack zu öffnen.",
  "progress.overall": "Du hast {n} von {total} gesammelt.",
  "progress.note": "Jede Karte kommt dran, bevor eine wieder auftaucht.",
  "zuwachs.line": "{n} neue Schmuckstücke sind da!",
  "zuwachs.line.one": "1 neues Schmuckstück ist da!",
  "state.loading.stage": "Karten werden gesucht",
  "state.loading.grid": "Karten werden geladen.",
  "state.empty.count": "Leer, aber bereit",
  "state.empty.owner":
    "Noch keine Karten. Leg Elsa-Fotos in den Ordner photos und führe dann npm run photos aus.",
  "card.serial": "ELSA · {number}",
  "card.image.alt": "{name}",
  "card.stats.label": "Fantasiewerte · mit voller Überzeugung",
  "card.stat.eyeContact": "Blickkontakt",
  "card.stat.calm": "Ruhe",
  "card.stat.travel": "Reiselust",
  "card.credit": "Elsa the Explorer · 1. Auflage",
  "card.rarity.common": "Häufig",
  "card.rarity.rare": "Selten",
  "card.rarity.holo": "Holo-Pracht",
  "card.aria.open": "{n}. {name}. {rarity}.",
  "card.aria.position": "{n} von {total}.",
  "card.mood": "Laune: {mood}",
  "card.flip.hint": "Karte antippen zum Umdrehen · ← → zur nächsten",
  "card.flip.back": "Rückseite der Karte.",
  "card.flip.front": "Vorderseite der Karte.",
  "card.btn.save": "Foto speichern",
  "card.btn.share": "Teilen",
  "card.share.title": "«{name}» — eine Elsa-Karte",
  "card.share.text": "Aus Elsas Archiv: «{name}».",
  "card.share.shared": "Unterwegs.",
  "card.share.copied": "Link kopiert.",
  "card.share.error":
    "Kopieren ging nicht. Der Link steht oben in der Adresszeile — dort bekommst du ihn.",
  "nav.card.prev": "Vorherige Karte",
  "nav.card.next": "Nächste Karte",
  "catalogue.title": "Die Sammlung",
  "catalogue.lede": "Jedes Schmuckstück, das es gibt — öffne eines für die ganze Geschichte.",
  "catalogue.lede.rooms": "Die Sammlung nach Räumen. Jeder Raum wächst für sich, in Ruhe.",
  "nav.view.group": "Ansicht",
  "nav.view.all": "Alle Karten",
  "nav.view.rooms": "Nach Räumen",
  "view.announce.rooms": "Nach Räumen sortiert.",
  "view.announce.all": "Alle Karten.",
  "grid.aria": "Alle Karten von Elsa",
  "grid.aria.rooms": "Die Sammlung nach Räumen",
  "tile.badge.location": "In der Sammlung",
  "tile.badge.new": "NEU",
  "set.name.nap-wing": "Der Ruhesaal · The Nap Wing",
  "set.name.garden-annex": "Außenstelle Garten · The Garden Annex",
  "set.name.departure-hall": "Der Abfahrtsaal · The Departure Hall",
  "set.name.ball-room": "Der Ballsaal · The Ball Room",
  "set.name.portrait-room": "Der Porträtsaal · The Portrait Room",
  "set.name.guard-room": "Der Wachsaal · The Guard Room",
  "set.name.new-acquisitions": "Neuzugänge · New Acquisitions",
  "set.chip.nap-wing": "Ruhesaal",
  "set.chip.garden-annex": "Außenstelle Garten",
  "set.chip.departure-hall": "Abfahrtsaal",
  "set.chip.ball-room": "Ballsaal",
  "set.chip.portrait-room": "Porträtsaal",
  "set.chip.guard-room": "Wachsaal",
  "milestone.25.label": "Türschild vergoldet",
  "milestone.50.label": "Leselampe angezündet",
  "milestone.75.label": "Samtband gespannt",
  "outfit.25": "das Türschild ist vergoldet",
  "outfit.50": "die Leselampe ist angezündet",
  "outfit.75": "das Samtband ist gespannt",
  "set.progress.line": "{n} von {total} gesammelt",
  "set.row.aria": "{set}: {n} von {total} gesammelt",
  "set.complete.announce": "{set} ist komplett. Alle da.",
  "set.complete.note": "Der Rahmen leuchtet, als hätte er gewartet!",
  "catalogue.milestone": "Sammlung: {pct} Prozent geschafft — {outfit}.",
  "card.set.chip": "aus: {set}",
  "nav.catalogue": "Zur Sammlung",
  "nav.close.card": "Diese Karte schließen",
  "nav.close.pack": "Pack schließen",
  "nav.wordmark.aria": "Elsa the Explorer — zum Eingang",
  "nav.skip": "Direkt zum Pack",
  "nav.lang.group": "Sprache",
  "nav.lang.de": "DE",
  "nav.lang.de.aria": "Deutsch",
  "nav.lang.en": "EN",
  "nav.lang.en.aria": "Englisch",
  "nav.sound.on": "Ton an",
  "nav.sound.off": "Ton aus",
  "nav.sound.aria": "Ton",
  "tile.aria.open": "Karte {number} öffnen: {name}, gesammelt",
  "tile.aria.open.unseen": "Karte {number} öffnen: {name}, noch nicht gesammelt",
  "tile.state.collected": "gesammelt",
  "tile.state.unseen": "noch nicht gesammelt",
  "state.offline": "Die Sammlung ist gerade offline. Die zuletzt gesammelten Karten bleiben lesbar.",
  "state.error.catalogue": "Die Sammlung kommt gleich wieder.",
  "reset.trigger": "Von vorn",
  "reset.title": "Von vorn?",
  "reset.body":
    "Das löscht die Sammlung, die Räume samt Fortschritt, die Meilensteine, Elsas Ehrenmensch, die Sonderausstellung und die Kartenrücken. Ton und Sprache kehren auf Standard zurück.",
  "reset.confirm": "Alles löschen",
  "reset.cancel": "Abbrechen",
  "reset.unavailable": "Dieses Gerät kann gerade nichts speichern. Von vorn bleibt gesperrt.",
  "live.lang.switch": "Auf Deutsch umgestellt.",
  "live.pack.open": "Das Pack geht auf.",
  "live.reset.done": "Von vorn. Alle Karten können wieder kommen.",
  "state.offline.nocache":
    "Noch nichts gespeichert. Eine Verbindung und ein Besuch, dann bleibt die Sammlung auf dem Gerät.",
  "state.offline.badge": "Offline",
  "state.offline.date": "Sammlung vom {date}.",
  "state.offline.age": "Sammlung vom {date}, {hours} Stunden alt.",
  "state.online.restored": "Wieder verbunden. Die Sammlung ist aktuell.",
  "update.ready": "Neue Fassung bereit.",
  "update.reload": "Neu laden",
  "update.dismiss": "Später",
  "install.cta": "Auf dem Gerät ablegen",
  "install.dismiss": "Nicht jetzt",
  "install.ios.title": "Auf dem Gerät ablegen",
  "install.ios.body": "Teilen, dann Zum Home-Bildschirm.",
  "install.ios.close": "Verstanden",
  "reset.cache.cta": "Gespeicherte Sammlung entfernen",
  "reset.cache.body":
    "Das entfernt die gespeicherte Sammlung von diesem Gerät. Die App bleibt installiert.",
  "reset.cache.done": "Gespeicherte Sammlung entfernt.",
  "pack.dialog.title": "Dein Neuzugang",
  "pack.eyebrow": "1. Auflage · vier frische Karten",
  "pack.hint": "Tippe eine Karte an.",
  "pack.btn.another": "Noch ein Pack",
  "pack.list.aria": "Die Karten aus diesem Pack",
  "pack.card.aria": "Karte {n} öffnen: {name}, {rarity}",
  "pack.card.action": "Karte {n} öffnen",
  "pack.count": "{i} von {n}",
  "pack.card.revealed": "Karte {i} von {n}: {name}. {rarity}.",
  "pack.skipped": "{k} von {n} Karten gesammelt.",
  "pack.summary": "{n} Karten: {names}.",
  "pack.summary.one": "Eine Karte: {names}.",
};

const EN: Dictionary = {
  "app.title": "Elsa the Explorer",
  "app.tagline": "The life of a dog who knows she is important.",
  "meta.title": "Elsa the Explorer — The Card Library",
  "stage.eyebrow": "Collection I",
  "stage.h1": "What's in the collection?",
  "stage.h1.line1": "What's in",
  "stage.h1.line2": "the collection?",
  "stage.lede":
    "Four cards per pack, at least one shines. Every card comes up before any repeats — as is only proper.",
  "stage.cta": "Open a pack",
  "stage.cta.empty": "No cards yet",
  "stage.seal.aria": "Open a pack of Elsa cards",
  "stage.seal.edition": "1st edition",
  "stage.hint": "Press `P` to open a pack.",
  "progress.overall": "You have collected {n} of {total}.",
  "progress.note": "Every card gets a turn before any come back around.",
  "zuwachs.line": "{n} new treasures have arrived!",
  "zuwachs.line.one": "1 new treasure has arrived!",
  "state.loading.stage": "Finding the cards",
  "state.loading.grid": "Loading cards.",
  "state.empty.count": "Empty, but ready",
  "state.empty.owner":
    "No cards yet. Put Elsa's photos in the photos folder, then run npm run photos.",
  "card.serial": "ELSA · {number}",
  "card.image.alt": "{name}",
  "card.stats.label": "Imaginary stats · held with conviction",
  "card.stat.eyeContact": "Eye contact",
  "card.stat.calm": "Calm",
  "card.stat.travel": "Wanderlust",
  "card.credit": "Elsa the Explorer · 1st edition",
  "card.rarity.common": "Common",
  "card.rarity.rare": "Rare",
  "card.rarity.holo": "Holo glory",
  "card.aria.open": "No. {n}. {name}. {rarity}.",
  "card.aria.position": "{n} of {total}.",
  "card.mood": "Mood: {mood}",
  "card.flip.hint": "Tap the card to flip · ← → for the next",
  "card.flip.back": "Card back.",
  "card.flip.front": "Card front.",
  "card.btn.save": "Save this photo",
  "card.btn.share": "Share",
  "card.share.title": "«{name}» — an Elsa card",
  "card.share.text": "From Elsa's archive: «{name}».",
  "card.share.shared": "On its way.",
  "card.share.copied": "Link copied.",
  "card.share.error":
    "Copying did not work. The link is up in the address bar — you can get it there.",
  "nav.card.prev": "Previous card",
  "nav.card.next": "Next card",
  "catalogue.title": "The Collection",
  "catalogue.lede": "Every treasure there is — open one for the whole story.",
  "catalogue.lede.rooms":
    "The collection by room. Every room grows on its own, in its own time.",
  "nav.view.group": "View",
  "nav.view.all": "All cards",
  "nav.view.rooms": "By room",
  "view.announce.rooms": "Grouped by room.",
  "view.announce.all": "All cards.",
  "grid.aria": "All cards of Elsa",
  "grid.aria.rooms": "The collection by room",
  "tile.badge.location": "In the collection",
  "tile.badge.new": "NEW",
  "set.name.nap-wing": "The Nap Wing · Der Ruhesaal",
  "set.name.garden-annex": "The Garden Annex · Außenstelle Garten",
  "set.name.departure-hall": "The Departure Hall · Der Abfahrtsaal",
  "set.name.ball-room": "The Ball Room · Der Ballsaal",
  "set.name.portrait-room": "The Portrait Room · Der Porträtsaal",
  "set.name.guard-room": "The Guard Room · Der Wachsaal",
  "set.name.new-acquisitions": "New Acquisitions · Neuzugänge",
  "set.chip.nap-wing": "Nap Wing",
  "set.chip.garden-annex": "Garden Annex",
  "set.chip.departure-hall": "Departure Hall",
  "set.chip.ball-room": "Ball Room",
  "set.chip.portrait-room": "Portrait Room",
  "set.chip.guard-room": "Guard Room",
  "milestone.25.label": "Door sign gilded",
  "milestone.50.label": "Reading lamp lit",
  "milestone.75.label": "Velvet rope strung",
  "outfit.25": "the door sign is gilded",
  "outfit.50": "the reading lamp is lit",
  "outfit.75": "the velvet rope is strung",
  "set.progress.line": "{n} of {total} collected",
  "set.row.aria": "{set}: {n} of {total} collected",
  "set.complete.announce": "{set} is complete. All present.",
  "set.complete.note": "The frame is glowing, as if it had been waiting!",
  "catalogue.milestone": "Collection: {pct} per cent done — {outfit}.",
  "card.set.chip": "from: {set}",
  "nav.catalogue": "To the collection",
  "nav.close.card": "Close this card",
  "nav.close.pack": "Close pack",
  "nav.wordmark.aria": "Elsa the Explorer — to the entrance",
  "nav.skip": "Skip to the pack",
  "nav.lang.group": "Language",
  "nav.lang.de": "DE",
  "nav.lang.de.aria": "German",
  "nav.lang.en": "EN",
  "nav.lang.en.aria": "English",
  "nav.sound.on": "Sound on",
  "nav.sound.off": "Sound off",
  "nav.sound.aria": "Sound",
  "tile.aria.open": "Open card {number}: {name}, collected",
  "tile.aria.open.unseen": "Open card {number}: {name}, not yet collected",
  "tile.state.collected": "collected",
  "tile.state.unseen": "not yet collected",
  "state.offline": "The collection is offline. The cards you have collected remain readable.",
  "state.error.catalogue": "The collection will be back shortly.",
  "reset.trigger": "Start over",
  "reset.title": "Start over?",
  "reset.body":
    "This clears the Collection, room progress, the milestones, Elsa's Honorary Human, the special exhibition and the card backs. Sound and language go back to default.",
  "reset.confirm": "Delete everything",
  "reset.cancel": "Cancel",
  "reset.unavailable": "This device cannot save right now. Starting over stays locked.",
  "live.lang.switch": "Switched to English.",
  "live.pack.open": "Opening the pack.",
  "live.reset.done": "Starting over. Every card can come up again.",
  "state.offline.nocache":
    "Nothing saved yet. One connection and one visit, then the Collection stays on the device.",
  "state.offline.badge": "Offline",
  "state.offline.date": "Collection from {date}.",
  "state.offline.age": "Collection from {date}, {hours} hours old.",
  "state.online.restored": "Back online. The Collection is current.",
  "update.ready": "A new version is ready.",
  "update.reload": "Reload",
  "update.dismiss": "Later",
  "install.cta": "Keep it on this device",
  "install.dismiss": "Not now",
  "install.ios.title": "Keep it on this device",
  "install.ios.body": "Share, then Add to Home Screen.",
  "install.ios.close": "Got it",
  "reset.cache.cta": "Remove the saved Collection",
  "reset.cache.body":
    "This removes the saved Collection from this device. The app stays installed.",
  "reset.cache.done": "Saved Collection removed.",
  "pack.dialog.title": "Your new arrival",
  "pack.eyebrow": "1st edition · four fresh cards",
  "pack.hint": "Tap a card.",
  "pack.btn.another": "Another pack",
  "pack.list.aria": "The cards in this pack",
  "pack.card.aria": "Open card {n}: {name}, {rarity}",
  "pack.card.action": "Open card {n}",
  "pack.count": "{i} of {n}",
  "pack.card.revealed": "Card {i} of {n}: {name}. {rarity}.",
  "pack.skipped": "{k} of {n} cards collected.",
  "pack.summary": "{n} cards: {names}.",
  "pack.summary.one": "One card: {names}.",
};

export const DICTIONARIES: Readonly<Record<Locale, Dictionary>> = { de: DE, en: EN };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Placeholder substitution for a single string. Named placeholders only; an
 * unknown placeholder is left raw rather than replaced with "undefined", so a
 * missing variable is visible in development and harmless in production.
 */
export function formatMessage(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}
