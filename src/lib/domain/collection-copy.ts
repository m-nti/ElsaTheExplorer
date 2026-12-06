/**
 * Collection copy formatters (#16) — every surface string comes from the deck.
 *
 * `roomName` / `roomChip` map a `RoomId` to its key so no call site builds a
 * key by hand. Announcement lines carry no `!`; the one visible exclamation is
 * `set.complete.note` and it is never routed through the live region.
 */
import type { MilestoneId } from "$lib/domain/collection-state";
import type { RoomId } from "$lib/domain/collection-progress";
import {
  DICTIONARIES,
  formatMessage,
  type Locale,
  type MessageKey,
} from "$lib/stores/dictionary";

const ROOM_NAME_KEYS = {
  "nap-wing": "set.name.nap-wing",
  "garden-annex": "set.name.garden-annex",
  "departure-hall": "set.name.departure-hall",
  "ball-room": "set.name.ball-room",
  "portrait-room": "set.name.portrait-room",
  "guard-room": "set.name.guard-room",
  "new-acquisitions": "set.name.new-acquisitions",
} as const satisfies Record<RoomId, MessageKey>;

const ROOM_CHIP_KEYS = {
  "nap-wing": "set.chip.nap-wing",
  "garden-annex": "set.chip.garden-annex",
  "departure-hall": "set.chip.departure-hall",
  "ball-room": "set.chip.ball-room",
  "portrait-room": "set.chip.portrait-room",
  "guard-room": "set.chip.guard-room",
} as const satisfies Record<Exclude<RoomId, "new-acquisitions">, MessageKey>;

const MILESTONE_LABEL_KEYS = {
  "25": "milestone.25.label",
  "50": "milestone.50.label",
  "75": "milestone.75.label",
} as const satisfies Record<MilestoneId, MessageKey>;

const MILESTONE_OUTFIT_KEYS = {
  "25": "outfit.25",
  "50": "outfit.50",
  "75": "outfit.75",
} as const satisfies Record<MilestoneId, MessageKey>;

function render(key: MessageKey, locale: Locale, values: Record<string, string> = {}): string {
  return formatMessage(DICTIONARIES[locale][key], values);
}

export function roomNameKey(room: RoomId): MessageKey {
  return ROOM_NAME_KEYS[room];
}

/**
 * The shelf has no chip by canon (GDD R1), so its key falls back to the display
 * name; call sites guard on `new-acquisitions` before rendering a chip.
 */
export function roomChipKey(room: RoomId): MessageKey {
  return room === "new-acquisitions" ? ROOM_NAME_KEYS[room] : ROOM_CHIP_KEYS[room];
}

export function roomName(room: RoomId, locale: Locale): string {
  return render(roomNameKey(room), locale);
}

export function roomChip(room: RoomId, locale: Locale): string {
  return render(roomChipKey(room), locale);
}

export function setProgressLine(collected: number, total: number, locale: Locale): string {
  return render("set.progress.line", locale, { n: String(collected), total: String(total) });
}

export function roomRowLabel(
  name: string,
  collected: number,
  total: number,
  locale: Locale,
): string {
  return render("set.row.aria", locale, {
    set: name,
    n: String(collected),
    total: String(total),
  });
}

export function setCompleteAnnouncement(name: string, locale: Locale): string {
  return render("set.complete.announce", locale, { set: name });
}

export function milestoneAnnouncement(pct: MilestoneId, locale: Locale): string {
  return render("catalogue.milestone", locale, {
    pct,
    outfit: render(MILESTONE_OUTFIT_KEYS[pct], locale),
  });
}

export function milestoneLabel(pct: MilestoneId, locale: Locale): string {
  return render(MILESTONE_LABEL_KEYS[pct], locale);
}

export function setChip(name: string, locale: Locale): string {
  return render("card.set.chip", locale, { set: name });
}

export function overallLine(collected: number, total: number, locale: Locale): string {
  return render("progress.overall", locale, {
    n: String(collected),
    total: String(total),
  });
}
