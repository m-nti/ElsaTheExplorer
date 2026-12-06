/**
 * Collection copy (#16) — the deck's strings and their formatters.
 *
 * Announcement lines carry no `!`; `set.complete.note` is the surface's one
 * visible exclamation (copy-deck §0.4.4, D26).
 */
import { expect, it } from "vitest";
import {
  milestoneAnnouncement,
  milestoneLabel,
  overallLine,
  roomChip,
  roomName,
  roomRowLabel,
  setChip,
  setCompleteAnnouncement,
  setProgressLine,
} from "$lib/domain/collection-copy";
import { ROOM_ORDER } from "$lib/domain/collection-progress";
import { DICTIONARIES, LOCALES } from "$lib/stores/dictionary";

it("formats the deck's progress lines", () => {
  expect(setProgressLine(7, 8, "de")).toBe("7 von 8 gesammelt");
  expect(setProgressLine(7, 8, "en")).toBe("7 of 8 collected");
  expect(overallLine(2, 4, "de")).toBe("Du hast 2 von 4 gesammelt.");
  expect(overallLine(2, 4, "en")).toBe("You have collected 2 of 4.");
  expect(roomRowLabel(roomName("nap-wing", "de"), 7, 8, "de")).toBe(
    "Der Ruhesaal · The Nap Wing: 7 von 8 gesammelt",
  );
});

it("names every room and chips six of them", () => {
  expect(roomName("departure-hall", "de")).toBe("Der Abfahrtsaal · The Departure Hall");
  expect(roomName("departure-hall", "en")).toBe("The Departure Hall · Der Abfahrtsaal");
  expect(roomName("new-acquisitions", "en")).toBe("New Acquisitions · Neuzugänge");
  expect(roomChip("nap-wing", "de")).toBe("Ruhesaal");
  for (const room of ROOM_ORDER) {
    for (const locale of LOCALES) expect(roomName(room, locale).length).toBeGreaterThan(0);
    if (room !== "new-acquisitions") {
      for (const locale of LOCALES) expect(roomChip(room, locale).length).toBeGreaterThan(0);
    }
  }
});

it("formats the set-complete and milestone lines with the deck's punctuation", () => {
  expect(setCompleteAnnouncement(roomName("nap-wing", "de"), "de")).toBe(
    "Der Ruhesaal · The Nap Wing ist komplett. Alle da.",
  );
  expect(milestoneAnnouncement("25", "de")).toBe(
    "Sammlung: 25 Prozent geschafft — das Türschild ist vergoldet.",
  );
  expect(milestoneAnnouncement("50", "en")).toBe(
    "Collection: 50 per cent done — the reading lamp is lit.",
  );
  expect(milestoneLabel("75", "de")).toBe("Samtband gespannt");
  expect(milestoneLabel("25", "en")).toBe("Door sign gilded");
  expect(setChip(roomChip("ball-room", "en"), "en")).toBe("from: Ball Room");
});

it("keeps every announced collection line free of the exclamation mark", () => {
  for (const locale of LOCALES) {
    const lines = [
      setCompleteAnnouncement(roomName("portrait-room", locale), locale),
      ...(["25", "50", "75"] as const).map((pct) => milestoneAnnouncement(pct, locale)),
      overallLine(1, 4, locale),
      setProgressLine(1, 4, locale),
      roomRowLabel(roomName("guard-room", locale), 1, 4, locale),
    ];
    for (const line of lines) expect(line).not.toContain("!");
  }
  expect(DICTIONARIES.de["set.complete.note"]).toContain("!");
});
