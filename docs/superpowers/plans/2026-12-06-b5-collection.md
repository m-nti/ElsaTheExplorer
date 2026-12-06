# Collection Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship #16 — Die Sammlung becomes an archive of seven rooms: canonical room rows with derived per-room progress, collection-level milestones at 25/50/75 %, a permanent gilt frame per completed room, empty rooms omitted, and a collection grid whose tile states, keyboard model and reset behaviour are all proven.

**Architecture:** Three pure domain modules carry every rule — `collection-state.ts` (the `sets.v1` / `flags.v1` shapes, defensive parsers, and the two write transitions), `collection-progress.ts` (room grouping, the manifest stamp, per-room and overall ratios, milestone crossing, and the `advance()` reducer that turns "cards + collected + stored state" into "next stored state + events"), and `collection-copy.ts` (the deck's strings). `binder.svelte.ts` is the only stateful module: it adopts stored snapshots, calls `advance()`, persists only what changed, and speaks through the one announcer. `BinderShelf.svelte` and `ShelfRow.svelte` render it; `CardTile.svelte` gains the room tile states. Nothing in the tree reads or writes `Storage` outside `io/persistence.svelte.ts`.

**Tech Stack:** Svelte 5.59.1 runes, Vite 8.3.8, TypeScript 7.0.2 (strict), Panda CSS 2.6.0 typed tokens, Vitest 5.1.1, Playwright 1.65.1, Node 26.

**Spec:** `design/ux/binder.md` §3/§5.1/§5.3/§6/§7/§12/§14, `design/gdd/collection-meta.md` R-A/R-B/R-C/R-D/R-E/R-F/R-J and Formulas/Edge Cases (E1, E4, E7, E8), `design/ux/interaction-patterns.md` Set Progress Line / Progress Bar / View Toggle / Collection Grid Tile / Catalogue Grid Roving Arrows / Reset with Confirmation, `design/copy/copy-deck.md` §6.2/§6.3/§6.5/§8/§9, `docs/adr/ADR-0003-state-persistence.md` §1–§5, `docs/adr/ADR-0010-accessibility-runtime.md` §1–§5, `docs/test-plan.md` §5.4/§5.6/§6.9, and the merged B2 plan `docs/superpowers/plans/2026-11-22-b2-cardface.md`.

**Crew and skills:** Studio owner `ui-programmer`; cross-check `cs-accessibility-engineer` (focus order, announcements, reduced motion) with `cs-code-auditor` on the PR. Skills applied: `writing-plans` (task shape), `ux-design` (spec reading), `design-system` (tokens, scoped-CSS discipline), `a11y-audit` (contrast, focus, announcement rules), `test-driven-development` (every task starts with a failing test), `consistency-check` (set names, copy-deck values, the `sets.v1` payload conflict), `verification-before-completion` (final gates). Rejected for this ticket: the manifest loader and the stage shell (#14), the pack theatre (#15), CardDetail and share (#17), the capstone and the Master Index plaque (#18 — Phase 3), per-wing frame colours (needs the art token pass), PWA, audio synthesis (the `chime` cue already exists as a port).

## Global Constraints

- **Canon:** the surface is **Die Sammlung / The Collection**; the progress verb is **gesammelt / collected**; at most one `!` per surface and never in aria, live-region, error or destructive copy. `set.complete.note` carries this surface's one visible `!`; `set.complete.announce`, `catalogue.milestone` and every `live.*` line carry none (`copy-deck` §0.4.4, D26).
- **No water:** the archive holds no water-themed cards, copy or jokes (`AGENTS.md` water ruling, owner canon 2026-11-22). The sixth room is `departure-hall`.
- **Pack size:** a pack is exactly **four** cards. B5 never draws and never changes the draw; the binder fixture is four cards so one pack's worth exercises every state.
- **Rooms (canonical order, never reorder):** `nap-wing` Der Ruhesaal · The Nap Wing, `garden-annex` Außenstelle Garten · The Garden Annex, `departure-hall` Der Abfahrtsaal · The Departure Hall, `ball-room` Der Ballsaal · The Ball Room, `portrait-room` Der Porträtsaal · The Portrait Room, `guard-room` Der Wachsaal · The Guard Room, `new-acquisitions` Neuzugänge · New Acquisitions. A missing or unknown `set` lands on `new-acquisitions`. The shelf counts toward the capstone and **earns no frame**.
- **Progress is derived, never stored (R-C):** `total` comes from manifest membership, `collected` from `seen ∩ members`. `sets.v1` stores completion events only: `{ completedAt, memberCount, manifestStamp }`. No counts, no milestone acks, no frame flags in `sets.v1`.
- **Milestones (R-F):** overall-collection only, thresholds **25 / 50 / 75 %**, fired once per reset cycle, in threshold order even after a jump; outfits are the gilded door sign, the reading lamp lit and the velvet rope strung — each with its text label, never colour alone. No per-set milestone events and no per-set milestone storage.
- **Frames (R-D, E1):** a completed room's tiles gain the gilt frame and a one-line note; the frame persists across a manifest change even though the room re-opens; it clears only with reset. One gilt variant — per-wing colour roles wait for the art token pass.
- **Storage (ADR-0003 §1–§2):** only `lucky-elsa.{lang,sound,seen}.v2` and `lucky-elsa.{sets,flags}.v1` are touched. `sets.v1` / `flags.v1` are **self-describing bare payloads**, not `{v,data}` envelopes; GDD R-E's "every payload is wrapped" sentence is superseded for these two keys by ADR-0003 §1. `flags.v1` fields this ticket does not own — `lastManifestStamp`, `diploma`, `masterIndex` — are preserved on every write.
- **Empty rooms (E4):** a room with zero members is omitted, never rendered as "0 von 0"; the loose row is omitted too when it holds no cards.
- **Accessibility (tier Standard, WCAG 2.2 AA):** 4.5:1 text, 3:1 focus ring at 2 px offset, 44 px targets, every action keyboard-complete, one polite live region written only through `announcer.say`, `data-focus-id` is the focus identity, and reduced motion removes movement without removing information.
- **No new dependency, no `localStorage` outside `io/persistence.svelte.ts`, no component writes `sets.v1`/`flags.v1`.**
- **Every task ends with `npm run verify` green** and a commit naming `(#16)`.

## Review Focus

- **A milestone re-fires, or never fires after a jump** — a stored `["25"]` at 50 % must produce only `"50"`, and a second settle must write nothing and say nothing. Test: `tests/unit/collection-progress.test.ts` "fires the missed thresholds in order and then stops", `tests/unit/binder-store.test.ts` "settle is idempotent: no second write, no second announcement" (Tasks 3 and 5).
- **Room counts drift from storage** — a returning visitor with a stale seen id must see only the cards the manifest holds, never the raw seen-set size. Test: `tests/unit/collection-progress.test.ts` "groups cards, omits empty rooms and counts only manifest members" plus the E2E seeded with a ghost id (Tasks 3 and 11).
- **An empty room renders as "0 von 0"** — with four fixtures only four rows exist; the Garden Annex, the Ball Room and the Guard Room must be absent from the DOM. Test: `tests/e2e/binder.spec.ts` "renders only rooms that hold cards, in canonical order" (Tasks 6 and 11).
- **A frame is lost on the next manifest, or granted to the shelf** — a snapshot with an older stamp keeps the frame while the room re-opens, and `new-acquisitions` never earns one. Test: `tests/unit/collection-progress.test.ts` "keeps the frame after the stamp moves and re-completes once" and "the shelf completes and announces but earns no frame" (Task 3).
- **The grid becomes seven Tab stops and the arrows fight Tab** — `Tab` enters the grid once, arrows move inside it, `Home`/`End` jump, `Tab` leaves. Test: `tests/unit/grid-nav.test.ts` edge-stop table and `tests/e2e/binder.spec.ts` "Tab enters the grid once, arrows move inside it, Tab leaves" (Tasks 9 and 11).

---

### Task 0: Confirm the ground and record the three decisions

**Files:** none. Append to `.superpowers/sdd/b5-collection/progress.md` (git-ignored).

- [ ] **Step 1: Confirm the ticket and the base**

Run: `gh issue view 16 --repo m-nti/ElsaTheExplorer --json state,title --jq '.state + " " + .title'; git log -1 --oneline`
Expected: `OPEN [B5] Collection: rooms, milestones, frames` and the merged B2 `38e8f6f` in history. If #16 is closed, **stop** — the work is already filed elsewhere.

- [ ] **Step 2: Confirm #14 has no branch, so the loader is not consumable**

Run: `git ls-remote --heads origin | Select-String -Pattern "b3|entrance"`
Expected: no output. Decision: B5 ships against the four in-repo fixtures and exposes the seam in Task 6 (`binder.hydrate(cards, seen, stored)` on load, `binder.settle(cards, seen)` after any card is collected). Do not build a manifest loader and do not wait for #14.

- [ ] **Step 3: Record the other two decisions**

Record: (a) `sets.v1`/`flags.v1` are bare self-describing payloads per ADR-0003 §1 (not envelopes); (b) the milestone outfit has exactly one visible carrier — the collection head's milestone strip — and no per-row marker is built, because a marker repeated in seven row headers would duplicate the text carrier the a11y contract requires; the row-header marker in `binder.md` §5.3 is layout shorthand for that strip.

---

### Task 1: `sets.v1` and `flags.v1` read and write their own payload

**Files:**
- Modify: `src/lib/io/persistence.svelte.ts`
- Test: `tests/unit/persistence-events.test.ts`

**Interfaces:**
- Consumes: the existing `PersistenceStore`, `StorageLike`.
- Produces: `type EventKey = "sets" | "flags"`; `EVENT_STORAGE_KEYS` (`sets: "lucky-elsa.sets.v1"`, `flags: "lucky-elsa.flags.v1"`); `readEvent<T>(key: EventKey, parse: (raw: unknown) => T | null): T | null`; `writeEvent(key: EventKey, value: unknown): boolean`; and the existing private `parseSeenData` exported as `parseSeenIds(raw: unknown): readonly string[] | null`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/unit/persistence-events.test.ts — a local FakeStorage, the same four methods
// persistence.test.ts fakes (do not export it from there; it is a test double).
import { expect, it } from "vitest";
import { EVENT_STORAGE_KEYS, PersistenceStore, STORAGE_KEYS, parseSeenIds } from "$lib/io/persistence.svelte";

const FLAGS = { milestones: [], lastManifestStamp: "", diploma: null, masterIndex: false };

it("writes a bare payload, not an envelope, into the .v1 event key", () => {
  const backend = new FakeStorage();
  const store = new PersistenceStore(backend);
  expect(store.writeEvent("flags", FLAGS)).toBe(true);
  expect(backend.getItem("lucky-elsa.flags.v1")).toBe(JSON.stringify(FLAGS));
  expect(backend.getItem("lucky-elsa.flags.v2")).toBeNull();
});

it("does not unwrap an envelope written into an event key", () => {
  const backend = new FakeStorage();
  backend.seed({ "lucky-elsa.sets.v1": '{"v":2,"data":{}}' });
  const store = new PersistenceStore(backend);
  expect(store.readEvent("sets", (raw) => Object.keys(raw as object))).toEqual(["v", "data"]);
});

it("returns null for malformed JSON and for an unavailable backend", () => {
  const backend = new FakeStorage();
  backend.seed({ "lucky-elsa.sets.v1": "not json" });
  expect(new PersistenceStore(backend).readEvent("sets", (raw) => raw)).toBeNull();
  expect(new PersistenceStore(null).readEvent("sets", (raw) => raw)).toBeNull();
  expect(new PersistenceStore(null).writeEvent("sets", {})).toBe(false);
});

it("pins the ratified key names (U-PST-20)", () => {
  expect(STORAGE_KEYS).toEqual({
    lang: "lucky-elsa.lang.v2",
    sound: "lucky-elsa.sound.v2",
    seen: "lucky-elsa.seen.v2",
  });
  expect(EVENT_STORAGE_KEYS).toEqual({
    sets: "lucky-elsa.sets.v1",
    flags: "lucky-elsa.flags.v1",
  });
});

it("parseSeenIds drops non-strings and keeps a clean list", () => {
  expect(parseSeenIds(["a", 2, null, "b"])).toBeNull();
  expect(parseSeenIds(["a", "b"])).toEqual(["a", "b"]);
  expect(parseSeenIds("a")).toBeNull();
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/persistence-events.test.ts`
Expected: FAIL — `EVENT_STORAGE_KEYS`, `readEvent`, `writeEvent` and `parseSeenIds` are not exported.

- [ ] **Step 3: Implement the event-key pair in `src/lib/io/persistence.svelte.ts`**

Add the `EventKey` union, the `EVENT_STORAGE_KEYS` table beside `STORAGE_KEYS`, and `readEvent`/`writeEvent` that resolve the key themselves (bare `JSON.stringify`, no envelope, no version guard — the key suffix is the version). Reuse the existing `#storage()` and set `#available = false` on a throwing write, exactly as `#writeRaw` does. Rename `parseSeenData` to `parseSeenIds` and export it; update `pruneSeen`'s call site.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/persistence-events.test.ts tests/unit/persistence.test.ts`
Expected: PASS both files — the existing wipe contract is unchanged.

- [ ] **Step 5: Commit**

```bash
git add src/lib/io/persistence.svelte.ts tests/unit/persistence-events.test.ts
git commit -m "feat(collection): sets.v1 and flags.v1 event keys (#16)"
```

---

### Task 2: Snapshots, flags and their defensive parsers

**Files:**
- Create: `src/lib/domain/collection-state.ts`
- Test: `tests/unit/collection-state.test.ts`

**Interfaces:**
- Produces: `MILESTONE_IDS` (`["25","50","75"]`), `type MilestoneId`; `interface DiplomaRecord { completedAt: string; cards: number; lap: number; ownerLine: string }`; `interface FlagsV1 { milestones: readonly MilestoneId[]; lastManifestStamp: string; diploma: DiplomaRecord | null; masterIndex: boolean }`; `EMPTY_FLAGS`; `interface CompletionSnapshot { completedAt: string; memberCount: number; manifestStamp: string }`; `type SetsV1 = Readonly<Record<string, CompletionSnapshot>>`; `EMPTY_SETS`; `parseFlags(raw: unknown): FlagsV1 | null`; `parseSets(raw: unknown): SetsV1 | null`; `withMilestones(flags: FlagsV1, fired: readonly MilestoneId[]): FlagsV1`; `withCompletion(sets: SetsV1, roomId: string, snapshot: CompletionSnapshot): SetsV1`.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, it } from "vitest";
import { EMPTY_FLAGS, EMPTY_SETS, parseFlags, parseSets, withCompletion, withMilestones } from "$lib/domain/collection-state";

it("returns null for a payload that is not an object", () => {
  for (const raw of [null, 7, "x", [], undefined]) expect(parseFlags(raw)).toBeNull();
});

it("normalises a flags payload field by field", () => {
  expect(parseFlags({})).toEqual(EMPTY_FLAGS);
  expect(parseFlags({ milestones: ["25", "99", "25"], masterIndex: "yes" })).toEqual({
    milestones: ["25"], lastManifestStamp: "", diploma: null, masterIndex: false,
  });
  const diploma = { completedAt: "2026-12-06T10:00:00.000Z", cards: 8, lap: 2, ownerLine: "x" };
  expect(parseFlags({ diploma })).toMatchObject({ diploma });
  expect(parseFlags({ diploma: { completedAt: 4 } })).toMatchObject({ diploma: null });
});

it("keeps only well-formed snapshots", () => {
  const good = { completedAt: "2026-12-06T10:00:00.000Z", memberCount: 8, manifestStamp: "abc" };
  expect(parseSets({ "nap-wing": good })).toEqual({ "nap-wing": good });
  expect(parseSets({ "nap-wing": { completedAt: 1, memberCount: "8", manifestStamp: null } })).toEqual({});
  expect(parseSets([])).toBeNull();
});

it("returns the same object when a transition changes nothing", () => {
  expect(withMilestones(EMPTY_FLAGS, [])).toBe(EMPTY_FLAGS);
  expect(withCompletion(EMPTY_SETS, "nap-wing", { completedAt: "a", memberCount: 1, manifestStamp: "s" }))
    .not.toBe(EMPTY_SETS);
});

it("appends milestones in canonical order, never twice", () => {
  expect(withMilestones(EMPTY_FLAGS, ["50", "25"]).milestones).toEqual(["25", "50"]);
  const once = withMilestones(EMPTY_FLAGS, ["25"]);
  expect(withMilestones(once, ["25"])).toBe(once);
});

it("does not mutate the input snapshot map", () => {
  const before = parseSets({ "nap-wing": { completedAt: "a", memberCount: 1, manifestStamp: "s" } })!;
  withCompletion(before, "ball-room", { completedAt: "b", memberCount: 2, manifestStamp: "t" });
  expect(Object.keys(before)).toEqual(["nap-wing"]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/collection-state.test.ts`
Expected: FAIL — `src/lib/domain/collection-state.ts` does not exist.

- [ ] **Step 3: Implement the shapes and parsers**

Parse by field: `milestones` keeps known ids in `MILESTONE_IDS` order and deduped; `lastManifestStamp` is a string or `""`; `diploma` is `null` unless all four fields have their types; `masterIndex` is a boolean or `false`. Unknown fields are dropped on purpose — a new field is a new key version, not a tolerant read (ADR-0003 §1). Freeze `EMPTY_FLAGS` / `EMPTY_SETS`; both transitions return a new frozen object only when something changed.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/collection-state.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/collection-state.ts tests/unit/collection-state.test.ts
git commit -m "feat(collection): sets/flags shapes and parsers (#16)"
```

---

### Task 3: Rooms, progress, the stamp, milestones and the `advance()` reducer

**Files:**
- Create: `src/lib/domain/collection-progress.ts`
- Test: `tests/unit/collection-progress.test.ts`

**Interfaces:**
- Consumes: `MILESTONE_IDS`, `MilestoneId`, `SetsV1`, `FlagsV1`, `EMPTY_SETS`, `EMPTY_FLAGS`, `withMilestones`, `withCompletion` from `$lib/domain/collection-state`; `CardFaceModel` from `$lib/domain/card`.
- Produces: `ROOM_ORDER` (the seven slugs, canonical order), `type RoomId`, `FALLBACK_ROOM`; `ROOM_SPECS: Readonly<Record<RoomId, { earnsFrame: boolean }>>`; `roomOf(value: string | null | undefined): RoomId`; `interface RoomMember { id: string; set?: string | null }`; `type BinderCard = CardFaceModel & RoomMember`; `interface RoomProgress { id: RoomId; members: readonly string[]; collected: number; total: number; ratio: number; complete: boolean }`; `roomProgress(cards: readonly RoomMember[], seen: ReadonlySet<string>): readonly RoomProgress[]`; `interface OverallProgress { collected: number; total: number; ratio: number }`; `overallProgress(cards, seen): OverallProgress`; `manifestStamp(cards: readonly RoomMember[]): string`; `milestonesToFire(overall: OverallProgress, acked: readonly MilestoneId[]): readonly MilestoneId[]`; `frameUnlocked(room: string, sets: SetsV1): boolean`; `completionsPending(rooms, sets, stamp): readonly RoomProgress[]`; `interface AdvanceInput { cards; seen; sets; flags; now: string }`; `interface AdvanceResult { sets: SetsV1; flags: FlagsV1; completed: readonly RoomId[]; milestones: readonly MilestoneId[] }`; `advance(input: AdvanceInput): AdvanceResult`.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, it } from "vitest";
import {
  ROOM_ORDER, advance, completionsPending, frameUnlocked, manifestStamp, milestonesToFire,
  overallProgress, roomOf, roomProgress,
} from "$lib/domain/collection-progress";
import { EMPTY_FLAGS, EMPTY_SETS } from "$lib/domain/collection-state";

const NOW = "2026-12-06T10:00:00.000Z";
const cards = [
  { id: "a", set: "nap-wing" }, { id: "b", set: "nap-wing" }, { id: "c" },
  { id: "d", set: "garden-annex" }, { id: "e", set: "not-a-room" },
];

it("keeps the canonical room order and the shelf last", () => {
  expect(ROOM_ORDER).toEqual(["nap-wing","garden-annex","departure-hall","ball-room","portrait-room","guard-room","new-acquisitions"]);
  expect(roomOf(undefined)).toBe("new-acquisitions");
  expect(roomOf("not-a-room")).toBe("new-acquisitions");
  expect(roomOf("ball-room")).toBe("ball-room");
});

it("groups cards, omits empty rooms and counts only manifest members", () => {
  const rooms = roomProgress(cards, new Set(["a", "e", "ghost"]));
  expect(rooms.map((room) => room.id)).toEqual(["nap-wing", "garden-annex", "new-acquisitions"]);
  expect(rooms[0]).toMatchObject({ collected: 1, total: 2, ratio: 0.5, complete: false });
  expect(rooms[2].members).toEqual(["c", "e"]);
  expect(rooms.every((room) => room.total > 0)).toBe(true);
  expect(overallProgress(cards, new Set(["a", "e", "ghost"]))).toEqual({ collected: 2, total: 5, ratio: 0.4 });
});

it("fires the missed thresholds in order and then stops", () => {
  expect(milestonesToFire({ collected: 0, total: 4, ratio: 0 }, [])).toEqual([]);
  expect(milestonesToFire({ collected: 1, total: 4, ratio: 0.25 }, [])).toEqual(["25"]);
  expect(milestonesToFire({ collected: 2, total: 4, ratio: 0.5 }, [])).toEqual(["25", "50"]);
  expect(milestonesToFire({ collected: 2, total: 4, ratio: 0.5 }, ["25"])).toEqual(["50"]);
  expect(milestonesToFire({ collected: 2, total: 4, ratio: 0.5 }, ["25", "50"])).toEqual([]);
  expect(milestonesToFire({ collected: 4, total: 4, ratio: 1 }, [])).toEqual(["25", "50", "75"]);
  expect(milestonesToFire({ collected: 0, total: 0, ratio: 0 }, [])).toEqual([]);
});

it("stamps the manifest by membership, not by order or copy", () => {
  const reordered = [cards[1], cards[0], cards[2], cards[3], cards[4]];
  expect(manifestStamp(reordered)).toBe(manifestStamp(cards));
  expect(manifestStamp([...cards, { id: "f" }])).not.toBe(manifestStamp(cards));
  expect(manifestStamp([{ id: "a", set: "ball-room" }, ...cards.slice(1)])).not.toBe(manifestStamp(cards));
});

it("records a completion once, then keeps the same state on a second pass", () => {
  const four = [{ id: "a", set: "nap-wing" }, { id: "b", set: "nap-wing" }, { id: "c" }, { id: "d" }];
  const seen = new Set(["a", "b"]);
  const first = advance({ cards: four, seen, sets: EMPTY_SETS, flags: EMPTY_FLAGS, now: NOW });
  expect(first.completed).toEqual(["nap-wing"]);
  expect(first.milestones).toEqual(["25", "50"]);
  expect(first.sets["nap-wing"]).toEqual({ completedAt: NOW, memberCount: 2, manifestStamp: manifestStamp(four) });
  const second = advance({ cards: four, seen, sets: first.sets, flags: first.flags, now: NOW });
  expect(second.sets).toBe(first.sets);
  expect(second.flags).toBe(first.flags);
  expect(second.completed).toEqual([]);
  expect(second.milestones).toEqual([]);
});

it("keeps the frame after the stamp moves and re-completes once", () => {
  const two = [{ id: "a", set: "nap-wing" }, { id: "b", set: "nap-wing" }];
  const stale = { "nap-wing": { completedAt: NOW, memberCount: 1, manifestStamp: "old" } };
  expect(frameUnlocked("nap-wing", stale)).toBe(true);
  const open = advance({ cards: two, seen: new Set(["a"]), sets: stale, flags: EMPTY_FLAGS, now: NOW });
  expect(open.completed).toEqual([]);
  expect(open.sets).toBe(stale);
  const again = advance({ cards: two, seen: new Set(["a", "b"]), sets: stale, flags: EMPTY_FLAGS, now: NOW });
  expect(again.completed).toEqual(["nap-wing"]);
  expect(again.sets["nap-wing"].manifestStamp).toBe(manifestStamp(two));
});

it("the shelf completes and announces but earns no frame", () => {
  const shelf = { "new-acquisitions": { completedAt: NOW, memberCount: 1, manifestStamp: "s" } };
  expect(frameUnlocked("new-acquisitions", shelf)).toBe(false);
  const one = [{ id: "c" }];
  const out = advance({ cards: one, seen: new Set(["c"]), sets: EMPTY_SETS, flags: EMPTY_FLAGS, now: NOW });
  expect(out.completed).toEqual(["new-acquisitions"]);
});

it("lists pending completions in canonical order", () => {
  const rooms = roomProgress(cards, new Set(["a", "b", "c", "d", "e"]));
  expect(completionsPending(rooms, EMPTY_SETS, "s").map((room) => room.id))
    .toEqual(["nap-wing", "garden-annex", "new-acquisitions"]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/collection-progress.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the module**

`roomProgress` walks `ROOM_ORDER`, keeps `members` in input order, and drops rooms with `total === 0`. Thresholds compare integers (`collected * 100 >= total * pct`) so 1 of 4 is exactly 25 %. `manifestStamp` is a short hash (FNV-1a is enough) over the sorted `id:room` pairs; it is deliberately insensitive to input order and copy. `advance` runs completions first, then milestones, and returns the input references unchanged when neither changed.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/collection-progress.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/domain/collection-progress.ts tests/unit/collection-progress.test.ts
git commit -m "feat(collection): room grouping, stamps and the advance reducer (#16)"
```

---

### Task 4: The deck's collection strings and their formatters

**Files:**
- Modify: `src/lib/stores/dictionary.ts`
- Create: `src/lib/domain/collection-copy.ts`
- Test: `tests/unit/collection-copy.test.ts`

**Interfaces:**
- Consumes: `DICTIONARIES`, `formatMessage`, `type Locale`, `type MessageKey`, `MILESTONE_IDS`, `type MilestoneId`, `ROOM_ORDER`, `type RoomId`.
- Produces: `setProgressLine(collected: number, total: number, locale: Locale): string`; `roomRowLabel(name: string, collected: number, total: number, locale: Locale): string`; `setCompleteAnnouncement(name: string, locale: Locale): string`; `milestoneAnnouncement(pct: MilestoneId, locale: Locale): string`; `milestoneLabel(pct: MilestoneId, locale: Locale): string`; `setChip(name: string, locale: Locale): string`; `overallLine(collected: number, total: number, locale: Locale): string`; `roomName(room: RoomId, locale: Locale): string`; `roomChip(room: RoomId, locale: Locale): string`; `roomNameKey(room: RoomId): MessageKey`; `roomChipKey(room: RoomId): MessageKey`.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, it } from "vitest";
import {
  milestoneAnnouncement, milestoneLabel, overallLine, roomChip, roomName, roomRowLabel,
  setChip, setCompleteAnnouncement, setProgressLine,
} from "$lib/domain/collection-copy";
import { ROOM_ORDER } from "$lib/domain/collection-progress";
import { DICTIONARIES, LOCALES } from "$lib/stores/dictionary";

it("formats the deck's progress lines", () => {
  expect(setProgressLine(7, 8, "de")).toBe("7 von 8 gesammelt");
  expect(setProgressLine(7, 8, "en")).toBe("7 of 8 collected");
  expect(overallLine(2, 4, "de")).toBe("Du hast 2 von 4 gesammelt.");
  expect(overallLine(2, 4, "en")).toBe("You have collected 2 of 4.");
  expect(roomRowLabel(roomName("nap-wing", "de"), 7, 8, "de"))
    .toBe("Der Ruhesaal · The Nap Wing: 7 von 8 gesammelt");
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
  expect(setCompleteAnnouncement(roomName("nap-wing", "de"), "de"))
    .toBe("Der Ruhesaal · The Nap Wing ist komplett. Alle da.");
  expect(milestoneAnnouncement("25", "de"))
    .toBe("Sammlung: 25 Prozent geschafft — das Türschild ist vergoldet.");
  expect(milestoneAnnouncement("50", "en"))
    .toBe("Collection: 50 per cent done — the reading lamp is lit.");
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
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/collection-copy.test.ts`
Expected: FAIL — the module and the new keys are absent.

- [ ] **Step 3: Add the keys and implement the formatters**

Add to `MessageKey` and both dictionaries, values verbatim from the deck. If a key already exists when you start (`progress.overall` is the likely one from #14), keep its value and do not redefine it.

| Key | DE | EN |
| --- | --- | --- |
| `set.name.nap-wing` | Der Ruhesaal · The Nap Wing | The Nap Wing · Der Ruhesaal |
| `set.name.garden-annex` | Außenstelle Garten · The Garden Annex | The Garden Annex · Außenstelle Garten |
| `set.name.departure-hall` | Der Abfahrtsaal · The Departure Hall | The Departure Hall · Der Abfahrtsaal |
| `set.name.ball-room` | Der Ballsaal · The Ball Room | The Ball Room · Der Ballsaal |
| `set.name.portrait-room` | Der Porträtsaal · The Portrait Room | The Portrait Room · Der Porträtsaal |
| `set.name.guard-room` | Der Wachsaal · The Guard Room | The Guard Room · Der Wachsaal |
| `set.name.new-acquisitions` | Neuzugänge · New Acquisitions | New Acquisitions · Neuzugänge |
| `set.chip.nap-wing` | Ruhesaal | Nap Wing |
| `set.chip.garden-annex` | Außenstelle Garten | Garden Annex |
| `set.chip.departure-hall` | Abfahrtsaal | Departure Hall |
| `set.chip.ball-room` | Ballsaal | Ball Room |
| `set.chip.portrait-room` | Porträtsaal | Portrait Room |
| `set.chip.guard-room` | Wachsaal | Guard Room |
| `milestone.25.label` | Türschild vergoldet | Door sign gilded |
| `milestone.50.label` | Leselampe angezündet | Reading lamp lit |
| `milestone.75.label` | Samtband gespannt | Velvet rope strung |
| `outfit.25` | das Türschild ist vergoldet | the door sign is gilded |
| `outfit.50` | die Leselampe ist angezündet | the reading lamp is lit |
| `outfit.75` | das Samtband ist gespannt | the velvet rope is strung |

Add the remaining keys with the deck's values: `progress.overall` (`Du hast {n} von {total} gesammelt.` / `You have collected {n} of {total}.`), `catalogue.lede.rooms`, `nav.view.group`, `nav.view.all`, `nav.view.rooms`, `view.announce.rooms`, `view.announce.all`, `grid.aria`, `grid.aria.rooms`, `tile.badge.location`, `tile.badge.new`, `set.progress.line` (`{n} von {total} gesammelt` / `{n} of {total} collected`), `set.row.aria` (`{set}: {n} von {total} gesammelt` / `{set}: {n} of {total} collected`), `set.complete.announce` (`{set} ist komplett. Alle da.` / `{set} is complete. All present.`), `set.complete.note` (`Der Rahmen leuchtet, als hätte er gewartet!` / `The frame is glowing, as if it had been waiting!`), `catalogue.milestone` (`Sammlung: {pct} Prozent geschafft — {outfit}.` / `Collection: {pct} per cent done — {outfit}.`), `card.set.chip` (`aus: {set}` / `from: {set}`).

The formatters call `formatMessage` over `DICTIONARIES[locale]`; `roomName`/`roomChip` map a `RoomId` to its key so no call site builds a key by hand.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/collection-copy.test.ts tests/unit/i18n.test.ts tests/unit/copy-lint.test.ts`
Expected: PASS. `npm run canon` must also stay clean — no live string names the collection with the retired noun.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stores/dictionary.ts src/lib/domain/collection-copy.ts tests/unit/collection-copy.test.ts
git commit -m "feat(collection): room, milestone and frame copy (#16)"
```

---

### Task 5: The binder store — adopt, advance, persist only what changed

**Files:**
- Create: `src/lib/stores/binder.svelte.ts`
- Test: `tests/unit/binder-store.test.ts`

**Interfaces:**
- Consumes: `advance`, `frameUnlocked` and the types from `$lib/domain/collection-progress`; `parseFlags`, `parseSets`, `EMPTY_FLAGS`, `EMPTY_SETS` from `$lib/domain/collection-state`; `PersistenceStore` (type only, as a structural `Pick`); the copy formatters.
- Produces: `interface BinderDeps { storage: Pick<PersistenceStore, "readEvent" | "writeEvent">; announce(message: string): void; chime(): void }`; `type StoredProgress = { sets: SetsV1 | null; flags: FlagsV1 | null }`; `class BinderStore { get sets(): SetsV1; get flags(): FlagsV1; hydrate(cards: readonly RoomMember[], seen: ReadonlySet<string>, stored: StoredProgress): AdvanceResult; settle(cards: readonly RoomMember[], seen: ReadonlySet<string>): AdvanceResult; frameUnlocked(room: RoomId): boolean; reset(): void }`; `const binder = new BinderStore()` (defaults: the `persistence` singleton, `announcer.say`, `audio.play("chime")`).

- [ ] **Step 1: Write the failing test**

```ts
import { expect, it } from "vitest";
import { BinderStore } from "$lib/stores/binder.svelte";
import { PersistenceStore } from "$lib/io/persistence.svelte";
import { milestoneAnnouncement, roomName, setCompleteAnnouncement } from "$lib/domain/collection-copy";

/** The four `Storage` methods plus a write counter and a seed helper. */
class FakeStorage implements StorageLike {
  // …getItem / setItem / removeItem / key / length, and `writes` incremented on setItem
}

function makeStore() {
  const backend = new FakeStorage();
  const said: string[] = [];
  let chimes = 0;
  const store = new BinderStore({
    storage: new PersistenceStore(backend),
    announce: (message) => said.push(message),
    chime: () => { chimes += 1; },
  });
  return { backend, store, said, chimes: () => chimes };
}

const four = [
  { id: "a", set: "nap-wing" }, { id: "b", set: "nap-wing" },
  { id: "c" }, { id: "d", set: "portrait-room" },
];

it("hydrates, completes the room, announces the room then the milestones", () => {
  const { store, backend, said, chimes } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });

  expect(backend.getItem("lucky-elsa.sets.v1")).toContain("nap-wing");
  expect(JSON.parse(backend.getItem("lucky-elsa.flags.v1")!).milestones).toEqual(["25", "50"]);
  expect(said).toEqual([
    setCompleteAnnouncement(roomName("nap-wing", "de"), "de"),
    milestoneAnnouncement("25", "de"),
    milestoneAnnouncement("50", "de"),
  ]);
  expect(chimes()).toBe(1);
});

it("settle is idempotent: no second write, no second announcement", () => {
  const { store, backend, said } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });
  const writes = backend.writes;

  store.settle(four, new Set(["a", "b"]));

  expect(backend.writes).toBe(writes);
  expect(said).toHaveLength(3);
});

it("preserves the flags fields this ticket does not own", () => {
  const { store, backend } = makeStore();
  const diploma = { completedAt: "2026-01-01T00:00:00.000Z", cards: 4, lap: 1, ownerLine: "x" };
  store.hydrate(four, new Set(["a", "b"]), {
    sets: null,
    flags: { milestones: ["25"], lastManifestStamp: "abc", diploma, masterIndex: true },
  });

  const written = JSON.parse(backend.getItem("lucky-elsa.flags.v1")!);
  expect(written.milestones).toEqual(["25", "50"]);
  expect(written.lastManifestStamp).toBe("abc");
  expect(written.diploma).toEqual(diploma);
  expect(written.masterIndex).toBe(true);
});

it("reports a frame from the stored snapshots", () => {
  const { store } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });
  expect(store.frameUnlocked("nap-wing")).toBe(true);
  expect(store.frameUnlocked("new-acquisitions")).toBe(false);
});

it("reset clears memory and writes nothing (the wipe already ran)", () => {
  const { store, backend } = makeStore();
  store.hydrate(four, new Set(["a", "b"]), { sets: null, flags: null });
  const writes = backend.writes;

  store.reset();

  expect(store.sets).toEqual({});
  expect(store.flags.milestones).toEqual([]);
  expect(backend.writes).toBe(writes);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/binder-store.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the store**

`hydrate(cards, seen, stored)` adopts `stored.sets ?? EMPTY_SETS` and `stored.flags ?? EMPTY_FLAGS`, then calls `settle`. `settle` calls `advance` with `new Date().toISOString()`, writes `sets.v1` then `flags.v1` only when the reducer returned a new reference, announces each completed room in canonical order and then each milestone in threshold order (`roomName` from `collection-copy`, current locale only — the string is rendered at write time), and rings `chime()` once per completed room. State lives in `$state` fields behind getters.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/binder-store.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stores/binder.svelte.ts tests/unit/binder-store.test.ts
git commit -m "feat(collection): binder store with idempotent settle (#16)"
```

---

### Task 6: `BinderShelf` renders rooms — head, milestone strip, one row per non-empty room

**Files:**
- Create: `src/lib/components/BinderShelf.svelte`, `src/lib/components/ShelfRow.svelte`
- Modify: `src/App.svelte` (replace the `#katalog` section, move `ResetConfirmDialog` into the collection head, add `set`/`chase` to the fixtures, hydrate at boot, add `?binder=fixture`)
- Test: `tests/e2e/binder.spec.ts` (first two cases)

**Interfaces:**
- Consumes: `binder` (Task 5), `collection` (seen), `i18n`, `roomProgress`/`overallProgress`/`type BinderCard`/`ROOM_ORDER` (Task 3), `roomName`/`roomChip`/`setProgressLine`/`setCompleteAnnouncement`/`milestoneLabel`/`overallLine` (Task 4), `CardTile` (unchanged this task).
- Produces: `BinderShelf` props `{ cards: readonly BinderCard[]; seen: ReadonlySet<string>; newIds?: ReadonlySet<string>; onopen: (id: string, origin: HTMLElement) => void }`; `ShelfRow` props `{ room: RoomProgress; cards: readonly BinderCard[]; seen: ReadonlySet<string>; newIds: ReadonlySet<string>; framed: boolean; onopen }`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/e2e/binder.spec.ts
import { expect, test } from "@playwright/test";

test("renders only rooms that hold cards, in canonical order", async ({ page }) => {
  await page.goto("/?binder=fixture");
  const rows = page.locator("#katalog section.shelf");
  await expect(rows).toHaveCount(4);
  await expect(rows.locator("h3")).toHaveText([
    "Der Ruhesaal · The Nap Wing",
    "Der Abfahrtsaal · The Departure Hall",
    "Der Porträtsaal · The Portrait Room",
    "Neuzugänge · New Acquisitions",
  ]);
  await expect(page.locator("#katalog")).not.toContainText("The Garden Annex");
  await expect(page.locator("#katalog")).not.toContainText("0 von 0");
});

test("reads the overall count and each room count from the loaded cards", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator("#katalog .collection__count")).toHaveText("Du hast 0 von 4 gesammelt.");
  await expect(page.locator("#katalog section.shelf").first()).toContainText("0 von 1 gesammelt");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium`
Expected: FAIL — there is no `?binder=fixture` route and no `section.shelf`.

- [ ] **Step 3: Implement the components and the boot wiring**

`BinderShelf` keeps `id="katalog"` on its `<section>`, renders the head (title, view lede, `overallLine` inside `.collection__count`, one `.milestone` chip per earned `milestoneLabel` in `MILESTONE_IDS` order, and the reset control in a tools slot), then a `role="group"` container labelled with `grid.aria.rooms` holding one `ShelfRow` per `roomProgress(cards, seen)` entry. `ShelfRow` is a `<section class="shelf" aria-labelledby>` with an `<h3>` name (full pair in `title`), the `set.progress.line` count, a decorative `aria-hidden` bar, the `set.complete.note` when `framed`, and a `<ul aria-label={roomRowLabel(...)}>` of its member tiles in catalogue order.

In `App.svelte`: add `set`/`chase` to the fixtures (`elsa-01` → `portrait-room` + `chase: true`, `elsa-02` → `nap-wing`, `elsa-03` → no `set`, `elsa-04` → `departure-hall`, per D-02/D-07), type them `readonly BinderCard[]`, and replace `collection.setTotal(fixtures.length)` with:

```ts
const seenIds = persistence.read("seen", parseSeenIds) ?? [];
collection.hydrate(seenIds, fixtures.length);
binder.hydrate(fixtures, collection.seen, {
  sets: persistence.readEvent("sets", parseSets),
  flags: persistence.readEvent("flags", parseFlags),
});
```

Call `binder.settle(fixtures, collection.seen)` after every `collection.markSeen`. Add `const binderOnly = new URLSearchParams(window.location.search).get("binder") === "fixture"` and skip `<section class="stage">` when it is set (keep the dialog and the deep link). Move `<ResetConfirmDialog />` from `.stage-tools` into the collection head tools slot.

One consequence to record in the ledger: when a room completion and a milestone land in the same `settle`, the milestone is the region's final text (the announcer replaces, never queues). The frame, the note and the `{y} von {y}` count are the completion's visible carriers, so nothing is lost — and in a real catalogue a room completion rarely coincides with a threshold.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium; npx playwright test tests/e2e/binder-alt.spec.ts tests/e2e/focus-return.spec.ts --project=chromium`
Expected: PASS all three — `#katalog .tile` and its `aria-label` are unchanged, and `data-focus-id` still sits on each tile.

- [ ] **Step 5: Commit**

```bash
git add src/App.svelte src/lib/components/BinderShelf.svelte src/lib/components/ShelfRow.svelte tests/e2e/binder.spec.ts
git commit -m "feat(collection): room rows, overall count and boot hydration (#16)"
```

---

### Task 7: Tile states — collected, unseen, new, frame, chase, set chip

**Files:**
- Modify: `src/lib/components/CardTile.svelte`, `src/lib/components/ShelfRow.svelte` (pass the room state)
- Test: `tests/e2e/binder.spec.ts` (append)

**Interfaces:**
- Consumes: `setChip`/`roomChip` (Task 4), `roomOf` (Task 3), `i18n`.
- Produces: `CardTile` props `{ model; collected; onactivate; isNew?: boolean; chip?: string | null; frame?: "none" | "gilt" | "chase" }`; classes `.tile--unseen`, `.tile--gilt`, `.tile--chase`; spans `.tile__badge`, `.tile__new`, `.tile__chip`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/e2e/binder.spec.ts
import { expect, test, type Page } from "@playwright/test";

/** Writes the given keys, then reloads so boot hydration reads them. */
async function seed(page: Page, entries: Readonly<Record<string, string>>): Promise<void> {
  await page.goto("/?binder=fixture", { waitUntil: "domcontentloaded" });
  await page.evaluate((values) => {
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, entries);
  await page.reload({ waitUntil: "domcontentloaded" });
}

test("an uncollected tile is marked in text and in shape", async ({ page }) => {
  await page.goto("/?binder=fixture");
  const tile = page.locator('[data-focus-id="elsa-02"]');
  await expect(tile).toHaveClass(/tile--unseen/);
  await expect(tile.locator(".tile__state")).toHaveText("noch nicht gesammelt");
  await expect(tile.locator(".tile__badge")).toHaveCount(0);
});

test("a collected tile carries the location badge and the state word", async ({ page }) => {
  await seed(page, { "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-02"]}' });
  const tile = page.locator('[data-focus-id="elsa-02"]');
  await expect(tile).not.toHaveClass(/tile--unseen/);
  await expect(tile.locator(".tile__badge")).toHaveText("In der Sammlung");
  await expect(tile.locator(".tile__state")).toHaveText("gesammelt");
});

test("a completed room's tiles wear the gilt frame and the note", async ({ page }) => {
  await seed(page, { "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-02"]}' });
  const row = page.locator("section.shelf", { hasText: "Der Ruhesaal" });
  await expect(row.locator(".tile--gilt")).toHaveCount(1);
  await expect(row).toContainText("Der Rahmen leuchtet, als hätte er gewartet!");
});

test("the chase card wears the glint frame and room cards carry a chip", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator('[data-focus-id="elsa-01"]')).toHaveClass(/tile--chase/);
  await expect(page.locator('[data-focus-id="elsa-01"] .tile__chip')).toHaveText("aus: Porträtsaal");
  await expect(page.locator('[data-focus-id="elsa-03"] .tile__chip')).toHaveCount(0);
});

test("a new arrival carries the NEU marker", async ({ page }) => {
  await page.goto("/?binder=fixture&new=elsa-04");
  await expect(page.locator('[data-focus-id="elsa-04"] .tile__new')).toHaveText("NEU");
  await expect(page.locator('[data-focus-id="elsa-03"] .tile__new')).toHaveCount(0);
});
```

`seed` writes the fixture keys, then reloads so boot hydration reads them; every later `page.goto` in the file keeps the storage the same context already holds.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium -g "tile|frame|chip|NEU"`
Expected: FAIL — the props and classes do not exist.

- [ ] **Step 3: Implement the tile states**

`CardTile` keeps `.tile` and its `aria-label` exactly as they are. Add the three optional props, compose the class list (`tile--unseen` when `!collected`, `tile--gilt` / `tile--chase` from `frame`), and render the badge only when collected, the `NEU` chip only when `isNew`, the set chip only when `chip` is non-null. Scoped CSS: tokens only — unseen = dashed `--elsa-colors-line` border plus `filter: grayscale(1)` on the photo; gilt = `--elsa-colors-metal` rim; chase = `--elsa-colors-accent` rim with a static highlight. `ShelfRow` passes `frame={framed ? "gilt" : card.chase ? "chase" : "none"}` (gilt wins over chase in a completed room) and `chip={roomOf(card.set) === "new-acquisitions" ? null : setChip(roomChip(roomOf(card.set), i18n.locale), i18n.locale)}`. `BinderShelf` supplies `framed={binder.frameUnlocked(room.id)}`.

`App.svelte` also reads the `new` query (`?binder=fixture&new=elsa-04`) into a `ReadonlySet<string>` and passes it as `newIds` down to `BinderShelf` and `ShelfRow`; it is the stand-in for #14's arrival set, exactly as `?slice=1` stands in for the B2 matrix.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium; npm run stylelint; npm run gate:unused-css`
Expected: PASS; no raw colour in scoped CSS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/CardTile.svelte src/lib/components/ShelfRow.svelte tests/e2e/binder.spec.ts
git commit -m "feat(collection): collected, unseen, new, frame and chase tile states (#16)"
```

---

### Task 8: The view toggle and the flat view

**Files:**
- Modify: `src/lib/components/BinderShelf.svelte`, `src/lib/components/ShelfRow.svelte`
- Test: `tests/e2e/binder.spec.ts` (append)

**Interfaces:**
- Consumes: `nav.view.*`, `view.announce.*`, `catalogue.lede` / `catalogue.lede.rooms`, `grid.aria` (Task 4 keys), `announcer`.
- Produces: `BinderShelf` internal `let view = $state<"flat" | "rooms">("rooms")`; `.view-toggle` with two `aria-pressed` buttons; flat branch = one `<ul aria-label={grid.aria}>` of every card in catalogue order.

- [ ] **Step 1: Write the failing test**

```ts
test("the toggle swaps the view, announces once and keeps the focus on the pressed half", async ({ page }) => {
  await page.goto("/?binder=fixture");
  const all = page.getByRole("button", { name: "Alle Karten", exact: true });
  const rooms = page.getByRole("button", { name: "Nach Räumen", exact: true });
  await expect(rooms).toHaveAttribute("aria-pressed", "true");

  await all.click();

  await expect(all).toHaveAttribute("aria-pressed", "true");
  await expect(rooms).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#katalog section.shelf")).toHaveCount(0);
  await expect(page.locator("#katalog ul.collection__grid > li")).toHaveCount(4);
  await expect(all).toBeFocused();
  await expect(page.locator("#live-status")).toHaveText("Alle Karten.");
});

test("the rooms view is the default and its lede names the rooms", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator("#katalog .collection__lede"))
    .toHaveText("Die Sammlung nach Räumen. Jeder Raum wächst für sich, in Ruhe.");
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium -g "toggle|lede"`
Expected: FAIL — no toggle and no flat branch.

- [ ] **Step 3: Implement the toggle and the flat branch**

A `role="group"` labelled `nav.view.group` with two `type="button"` halves that set `view` and call `announcer.say(i18n.t(view === "rooms" ? "view.announce.rooms" : "view.announce.all"))` — only when the value actually changes. The lede swaps between `catalogue.lede` and `catalogue.lede.rooms`. The flat branch maps `cards` to `<li><CardTile …/></li>` with `frame` and `chip` computed as in Task 7.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/BinderShelf.svelte src/lib/components/ShelfRow.svelte tests/e2e/binder.spec.ts
git commit -m "feat(collection): room and flat views with the announced toggle (#16)"
```

---

### Task 9: One Tab stop, arrows inside — the roving grid

**Files:**
- Create: `src/lib/domain/grid-nav.ts`, `src/lib/a11y/roving-grid.ts`, `src/lib/a11y/keys.ts`
- Modify: `src/lib/components/BinderShelf.svelte` (`use:rovingGrid`), `src/App.svelte` (one window keydown)
- Test: `tests/unit/grid-nav.test.ts`, `tests/e2e/binder.spec.ts` (append)

**Interfaces:**
- Consumes: the DOM rects and the browser's own focus behaviour.
- Produces: `type GridKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End"`; `interface TileRect { left: number; top: number; width: number; height: number }`; `nextTileIndex(rects: readonly TileRect[], current: number, key: GridKey): number` (`-1` means "no move"); `resolveShortcut(input: { key: string; modifiers: boolean; typing: boolean; inGrid: boolean }): { kind: "grid"; key: GridKey } | null`; `rovingGrid(node: HTMLElement): { destroy(): void }`; `activeGrid(): { move(key: GridKey): void } | null`.

- [ ] **Step 1: Write the failing test**

```ts
import { expect, it } from "vitest";
import { nextTileIndex, type TileRect } from "$lib/domain/grid-nav";
import { resolveShortcut } from "$lib/a11y/keys";

// A 3 × 2 layout of 100 × 100 tiles with a 20 px gutter.
const rects: readonly TileRect[] = [0, 1, 2].flatMap((column) =>
  [0, 1].map((row) => ({ left: column * 120, top: row * 120, width: 100, height: 100 })),
);
// visual order: 0 1 2 / 3 4 5

it("moves by geometry and stops at the edge without wrapping", () => {
  expect(nextTileIndex(rects, 0, "ArrowRight")).toBe(1);
  expect(nextTileIndex(rects, 1, "ArrowLeft")).toBe(0);
  expect(nextTileIndex(rects, 0, "ArrowDown")).toBe(3);
  expect(nextTileIndex(rects, 3, "ArrowUp")).toBe(0);
  expect(nextTileIndex(rects, 2, "ArrowRight")).toBe(-1);
  expect(nextTileIndex(rects, 0, "ArrowLeft")).toBe(-1);
  expect(nextTileIndex(rects, 4, "ArrowDown")).toBe(-1);
  expect(nextTileIndex(rects, 0, "Home")).toBe(0);
  expect(nextTileIndex(rects, 4, "Home")).toBe(0);
  expect(nextTileIndex(rects, 1, "End")).toBe(5);
});

it("resolves grid keys only while the grid has focus and nothing is typed", () => {
  expect(resolveShortcut({ key: "ArrowRight", modifiers: false, typing: false, inGrid: true }))
    .toEqual({ kind: "grid", key: "ArrowRight" });
  expect(resolveShortcut({ key: "End", modifiers: false, typing: false, inGrid: true }))
    .toEqual({ kind: "grid", key: "End" });
  expect(resolveShortcut({ key: "ArrowRight", modifiers: true, typing: false, inGrid: true })).toBeNull();
  expect(resolveShortcut({ key: "ArrowRight", modifiers: false, typing: true, inGrid: true })).toBeNull();
  expect(resolveShortcut({ key: "ArrowRight", modifiers: false, typing: false, inGrid: false })).toBeNull();
  expect(resolveShortcut({ key: "Escape", modifiers: false, typing: false, inGrid: true })).toBeNull();
  for (const key of ["p", "r", "Enter", " "]) {
    expect(resolveShortcut({ key, modifiers: false, typing: false, inGrid: true })).toBeNull();
  }
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/grid-nav.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement the three modules and wire them**

`nextTileIndex` picks, for a direction, the tile whose centre lies beyond the current centre on that axis and which minimises the axis distance then the cross-axis distance; `Home`/`End` return the first/last index; an edge returns `-1`. `rovingGrid` sets `tabindex="-1"` on every `[data-tile]` in the node except the first (or the one carrying `data-focus-id` from the last move), listens `focusin` to move the `0`, registers itself for `activeGrid()`, and clears the registration on `destroy`. `App.svelte` adds `on:keydown` to the existing `<svelte:window>`: resolve, and when the action is a grid move call `preventDefault()` and `activeGrid()?.move(key)`. Apply `use:rovingGrid` to the element that wraps all tiles in both views.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/grid-nav.test.ts; npx playwright test tests/e2e/binder.spec.ts tests/e2e/focus-return.spec.ts --project=chromium`
Expected: PASS, including `focus-return.spec.ts` — `focus()` on a `tabindex="-1"` tile still works.

- [ ] **Step 5: Append the E2E case and commit**

```ts
test("Tab enters the grid once, arrows move inside it, Tab leaves", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await page.getByRole("button", { name: "Nach Räumen", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-focus-id="elsa-02"]')).toBeFocused(); // first room's only tile
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-focus-id="elsa-04"]')).toBeFocused(); // next room below
  await page.keyboard.press("End");
  await expect(page.locator('[data-focus-id="elsa-03"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Von vorn", exact: true })).toBeFocused();
});
```

```bash
git add src/lib/domain/grid-nav.ts src/lib/a11y/roving-grid.ts src/lib/a11y/keys.ts src/lib/components/BinderShelf.svelte src/App.svelte tests/unit/grid-nav.test.ts tests/e2e/binder.spec.ts
git commit -m "feat(collection): roving grid with one Tab stop (#16)"
```

---

### Task 10: Reset takes the rooms with it

**Files:**
- Modify: `src/lib/stores/reset.ts`, `src/lib/components/ResetConfirmDialog.svelte`
- Test: `tests/unit/reset.test.ts` (update), `tests/e2e/reset.spec.ts` (append)

**Interfaces:**
- Consumes: `binder.reset()`.
- Produces: `ResetPorts` gains `resetProgress(): void`, called after `resetCollection` and before `resetPreferences`; the order becomes `wipe → resetCollection → resetProgress → resetPreferences → translate → announce`.

- [ ] **Step 1: Update the failing test**

In `tests/unit/reset.test.ts`, add `resetProgress` to the fake ports and expect the order:

```ts
expect(calls).toEqual([
  "wipe", "resetCollection", "resetProgress", "resetPreferences",
  "translate:live.reset.done", "announce",
]);
```

Append to `tests/e2e/reset.spec.ts`:

```ts
test("E-RST-05/E-RST-11: reset clears room snapshots, milestones and the frames they unlocked", async ({ page }) => {
  await seed(page);
  await page.evaluate(() => {
    localStorage.setItem("lucky-elsa.seen.v2", '{"v":2,"data":["elsa-02"]}');
    localStorage.setItem("lucky-elsa.sets.v1", '{"nap-wing":{"completedAt":"2026-12-06T10:00:00.000Z","memberCount":1,"manifestStamp":"s"}}');
    localStorage.setItem("lucky-elsa.flags.v1", '{"milestones":["25"],"lastManifestStamp":"s","diploma":null,"masterIndex":false}');
  });
  await page.reload();
  await expect(page.locator(".tile--gilt")).toHaveCount(1);

  await trigger(page).click();
  await confirm(page).click();

  await expect(dialog(page)).toBeHidden();
  expect(await luckyKeys(page)).toEqual([]);
  await expect(page.locator(".tile--gilt")).toHaveCount(0);
  await expect(page.locator(".milestone")).toHaveCount(0);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/reset.test.ts`
Expected: FAIL — `resetProgress` is not in `ResetPorts`.

- [ ] **Step 3: Implement the port and wire the dialog**

`performReset` calls the ports in the order above. `ResetConfirmDialog` passes `resetProgress: () => binder.reset()`. The wipe already removed `sets.v1`/`flags.v1`; `reset()` clears only the in-memory copies, so it writes nothing.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/reset.test.ts; npx playwright test tests/e2e/reset.spec.ts --project=chromium`
Expected: PASS both — the existing reset cases still hold.

- [ ] **Step 5: Commit**

```bash
git add src/lib/stores/reset.ts src/lib/components/ResetConfirmDialog.svelte tests/unit/reset.test.ts tests/e2e/reset.spec.ts
git commit -m "feat(collection): reset clears room progress and frames (#16)"
```

---

### Task 11: The journey, the a11y sweep and the ticket's evidence

**Files:**
- Modify: `tests/e2e/binder.spec.ts` (append), `src/lib/components/CardTile.svelte`, `src/lib/components/BinderShelf.svelte` (the reduced-motion gap)
- Evidence: screenshots in `qa-shots/b5/` (git-ignored)

**Interfaces:**
- Consumes: everything above. Produces no new interface.

- [ ] **Step 1: Write the failing tests**

```ts
test("collecting a room's last card fires the completion once and survives a reload", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await page.keyboard.press("Escape");

  // The room completion and the 25 % milestone land in the same settle, so the
  // milestone is the region's last line; the frame and the count carry the room.
  await expect(page.locator("#live-status"))
    .toHaveText("Sammlung: 25 Prozent geschafft — das Türschild ist vergoldet.");
  const row = page.locator("section.shelf", { hasText: "Der Ruhesaal" });
  await expect(row.locator(".tile--gilt")).toHaveCount(1);
  await expect(row).toContainText("1 von 1 gesammelt");
  const written = await page.evaluate(() => localStorage.getItem("lucky-elsa.sets.v1"));
  expect(JSON.parse(written!)["nap-wing"].memberCount).toBe(1);

  await page.reload();
  await expect(page.locator(".tile--gilt")).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem("lucky-elsa.sets.v1"))).toBe(written);
});

test("a returning visitor's milestones are not re-announced on reload", async ({ page }) => {
  await seed(page, {
    "lucky-elsa.seen.v2": '{"v":2,"data":["elsa-01","elsa-02"]}',
    "lucky-elsa.flags.v1": '{"milestones":["25","50"],"lastManifestStamp":"s","diploma":null,"masterIndex":false}',
  });
  await page.reload();

  await expect(page.locator("#katalog .collection__count")).toHaveText("Du hast 2 von 4 gesammelt.");
  await expect(page.locator("#live-status")).toHaveText("");
  await expect(page.locator(".milestone")).toHaveText(["Türschild vergoldet", "Leselampe angezündet"]);
  const flags = await page.evaluate(() => localStorage.getItem("lucky-elsa.flags.v1"));
  expect(JSON.parse(flags!).milestones).toEqual(["25", "50"]);
});

test("reduced motion keeps every state and drops the transitions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?binder=fixture");
  await page.locator('[data-focus-id="elsa-02"]').click();
  await page.keyboard.press("Escape");
  const duration = await page.locator(".tile--gilt").evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration).toBe("0s");
  await expect(page.locator("#live-status"))
    .toHaveText("Sammlung: 25 Prozent geschafft — das Türschild ist vergoldet.");
});

test("no horizontal overflow at 320 and 1280 px", async ({ page }) => {
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/?binder=fixture");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("the rooms view exposes a structure a screen reader can walk", async ({ page }) => {
  await page.goto("/?binder=fixture");
  await expect(page.locator("#katalog")).toHaveAttribute("aria-labelledby", "collection-title");
  await expect(page.getByRole("group", { name: "Die Sammlung nach Räumen" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Ansicht" })).toBeVisible();

  const rows = page.locator("section.shelf");
  for (let index = 0; index < (await rows.count()); index += 1) {
    const row = rows.nth(index);
    const id = await row.locator("h3").getAttribute("id");
    await expect(row).toHaveAttribute("aria-labelledby", id!);
    await expect(row.locator("ul")).toHaveAttribute("aria-label", /^\S.*: \d+ von \d+ gesammelt$/);
    for (const tile of await row.locator("button.tile").all()) {
      await expect(tile).toHaveAttribute("aria-label", /^Karte \d+ öffnen: .+, (gesammelt|noch nicht gesammelt)$/);
    }
  }
});
```

The automated axe sweep is not available on this branch (`@axe-core/playwright` arrives with #124/#126); the structural case above is what proves the semantics until then, and the PR body says so.

- [ ] **Step 2: Run them to verify they fail where they should**

Run: `npx playwright test tests/e2e/binder.spec.ts --project=chromium`
Expected: the completion, milestone, overflow and structure cases PASS on the Task 10 tree; the reduced-motion case FAILS until the `transition` is wrapped in `@media (prefers-reduced-motion: no-preference)`.

- [ ] **Step 3: Fix the gap the tests found**

Wrap the frame/marker transitions in `@media (prefers-reduced-motion: no-preference)` in `CardTile.svelte` and `BinderShelf.svelte` so reduced mode computes `0s`, then re-run. The transition the frame unlock needs is `border-color var(--elsa-dur-settle) var(--elsa-ease-out)` plus the same for `box-shadow` on `.tile`; with those present the reduced-motion case fails until the media query is added, which is the point of the test.

- [ ] **Step 4: Capture the ticket's evidence**

Run: `npx playwright test tests/e2e/binder.spec.ts tests/e2e/reset.spec.ts --project=chromium --project=webkit`

Then capture the two states the ticket's definition of done names (start `npm run preview` first):

```powershell
New-Item -ItemType Directory -Force qa-shots/b5 | Out-Null
npx playwright screenshot "http://127.0.0.1:4173/?binder=fixture" qa-shots/b5/rooms-desktop.png --viewport-size="1280,900"
npx playwright screenshot "http://127.0.0.1:4173/?binder=fixture" qa-shots/b5/rooms-mobile.png --viewport-size="390,844"
```

Expected: both suites green; the screenshots show four rows and no `0 von 0` row. Attach them to the PR body.

- [ ] **Step 5: Run the whole gate and commit**

Run: `npm run verify`
Expected: every gate green (canon, contrast, parity, tables, paths, plan-status, lint, stylelint, unit, e2e as configured). Then:

```bash
git add tests/e2e/binder.spec.ts src/lib/components/CardTile.svelte src/lib/components/BinderShelf.svelte
git commit -m "test(collection): room journey, reduced motion and structure (#16)"
```

---

## Self-Review Notes

- **Spec coverage:** rooms and canonical order (T3/T6), per-room progress derived from the seen set (T3), empty rooms omitted (T3/T6), milestones at 25/50/75 with outfits and one-time firing (T3/T5), frame unlock, persistence across a manifest change and no shelf frame (T3/T5/T7), reset clearing room state (T10), the grid's tile states (T7), the view toggle (T8), the one-Tab-stop keyboard model (T9), the count line and announcements (T4/T6/T5). The capstone, the Master Index plaque and the second-lap stamp are Phase 3 and belong to #18/#17 — not built here.
- **B3 seam:** `binder.hydrate(cards, seen, stored)` after the catalogue resolves, plus the `cards`/`seen` props on `BinderShelf`. #14 replaces the fixture array and the `seen.v2` read with its manifest and pruned seen set; no other call changes.
- **B4 seam:** `binder.settle(cards, collection.seen)` after the reveal completes, or with the revealed subset on a skip. It is idempotent, so calling it after each `markSeen` is correct and cheap.
- **Type consistency:** `MilestoneId` is `"25" | "50" | "75"` everywhere; `RoomId` is the union of `ROOM_ORDER`; `SetsV1`/`FlagsV1` are the only storage shapes; `frameUnlocked` takes a plain `string` so a stale `sets.v1` key cannot be a type error.
