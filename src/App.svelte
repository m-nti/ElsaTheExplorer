<script lang="ts">
  import { onMount } from "svelte";
  import BinderShelf from "$lib/components/BinderShelf.svelte";
  import CardDialog from "$lib/components/CardDialog.svelte";
  import EntranceHall from "$lib/components/EntranceHall.svelte";
  import Masthead from "$lib/components/Masthead.svelte";
  import PwaStatus from "$lib/components/PwaStatus.svelte";
  import PackTheatre from "$lib/components/PackTheatre.svelte";
  import CardFaceSlice from "$lib/components/CardFaceSlice.svelte";
  import type { BinderCard } from "$lib/domain/collection-progress";
  import { binderCardFromCatalogue } from "$lib/domain/collection-cards";
  import type { CardFaceModel } from "$lib/domain/card";
  import { cardStars } from "$lib/domain/card-stars";
  import { PACK_FIXTURE } from "$lib/fixtures/collection";
  import type { PackSkipResult } from "$lib/domain/pack-reveal";
  import { newArrivalCount } from "$lib/domain/manifest";
  import { zuwachsKey } from "$lib/domain/entrance";
  import {
    readDeepLinkLocale,
    readPhotoParam,
    resolveDeepLink,
  } from "$lib/a11y/deep-link";
  import { announcer } from "$lib/a11y/announcer.svelte";
  import { focusReturn } from "$lib/a11y/focus.svelte";
  import { resolveShortcut, type Scope } from "$lib/a11y/keys";
  import { motion } from "$lib/a11y/motion.svelte";
  import { activeGrid } from "$lib/a11y/roving-grid";
  import { persistence, parseSeenIds } from "$lib/io/persistence.svelte";
  import { parseFlags, parseSets } from "$lib/domain/collection-state";
  import { audio } from "$lib/stores/audio.svelte";
  import { binder } from "$lib/stores/binder.svelte";
  import { catalogue } from "$lib/stores/catalogue.svelte";
  import { collection } from "$lib/stores/collection.svelte";
  import { detail } from "$lib/stores/detail.svelte";
  import { pack } from "$lib/stores/pack.svelte";
  import { i18n, isLocale, type Locale } from "$lib/stores/i18n.svelte";
  import { applyLocale } from "$lib/stores/locale";
  import { pwa } from "$lib/stores/pwa.svelte";

  /**
   * Fixture cards for `?binder=fixture` and the B5 E2E surface. The real route
   * maps the resolved catalogue through `binderCardFromCatalogue`; the fixtures
   * are never the live catalogue (see `activeCards`).
   */
  const fixtures: readonly BinderCard[] = [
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
      renditions: {
        detail: { src: "/img/photo-unavailable-detail.webp", width: 1200, height: 900 },
        download: { url: "/img/photo-unavailable-download.webp", filename: "elsa-01.jpg" },
      },
      set: "portrait-room",
      chase: true,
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
      printLine: "Fantasiewerte · mit voller Überzeugung",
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
      renditions: {
        detail: { src: "/img/photo-unavailable-detail.webp", width: 1200, height: 900 },
        download: { url: "/img/photo-unavailable-download.webp", filename: "elsa-02.jpg" },
      },
      set: "nap-wing",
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
      printLine: "Fantasiewerte · mit voller Überzeugung",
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
      renditions: {
        detail: { src: "/img/photo-unavailable-detail.webp", width: 1200, height: 900 },
        download: { url: "/img/photo-unavailable-download.webp", filename: "elsa-03.jpg" },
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
      printLine: "Fantasiewerte · mit voller Überzeugung",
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
      renditions: {
        detail: { src: "/img/photo-unavailable-detail.webp", width: 1200, height: 900 },
        download: { url: "/img/photo-unavailable-download.webp", filename: "elsa-04.jpg" },
      },
      set: "departure-hall",
    },
  ];

  /**
   * Boot preferences are synchronous reads (localStorage is sync). URL `?lang=`
   * beats the stored choice and is then persisted, per the Language Toggle
   * pattern; no loader awaits before the shell renders.
   */
  function storedLocale(): Locale | null {
    return persistence.read("lang", (value) => (isLocale(value) ? value : null));
  }

  function storedSound(): boolean | null {
    return persistence.read("sound", (value) =>
      typeof value === "boolean" ? value : null,
    );
  }

  function storedSeen(): readonly string[] {
    return persistence.read("seen", parseSeenIds) ?? [];
  }

  function storedManifestStamp(): string | null {
    return (
      persistence.readEvent("flags", (value) => {
        if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
        const stamp = (value as { lastManifestStamp?: unknown }).lastManifestStamp;
        return typeof stamp === "string" ? { lastManifestStamp: stamp } : {};
      })?.lastManifestStamp ?? null
    );
  }

  const bootSearch = typeof window === "undefined" ? "" : window.location.search;
  persistence.migrate();
  const urlLocale = readDeepLinkLocale(bootSearch);
  const bootLocale = urlLocale ?? storedLocale() ?? "de";
  applyLocale(bootLocale, { persist: urlLocale !== null, updateUrl: false });

  const soundOn = storedSound();
  if (soundOn !== null) audio.setMuted(!soundOn);

  const previouslySeen = storedSeen();
  const lastManifestStamp = storedManifestStamp();

  /** The element that asked for the pack, captured at intent (ADR-0010 §3). */
  let pendingPackOpener: HTMLElement | null = null;
  /** A reading-room "Noch ein Pack" over an open pack restarts after its close. */
  let pendingPackRestart = false;

  /** Count only ids the current catalogue knows; stale storage is not progress. */
  const seenInCatalogue = $derived(
    catalogue.photos.filter((photo) => collection.has(photo.id)).length,
  );
  const stageTotal = $derived(catalogue.phase === "ready" ? catalogue.total : 0);
  const stageSeen = $derived(catalogue.phase === "ready" ? seenInCatalogue : 0);

  /**
   * `?slice=1` renders the B2 CardFace QA matrix instead of the product app.
   *
   * Why a query flag rather than a second entry point: the matrix must be built
   * by the same bundle the product ships (same CSS, same component, same
   * tokens), and a second HTML entry would let those drift. The import is
   * static on purpose — an async chunk left the printed-frame assertion racing
   * the import on WebKit, and the fixture is ~6 kB of copy that B3 deletes with
   * the flag. B3 replaces it with the manifest loader.
   */
  const slice = new URLSearchParams(window.location.search).get("slice") === "1";
  /** B4's deep link: the four-card fixture without the catalogue. */
  const packRoute = new URLSearchParams(window.location.search).get("pack") === "1";
  const binderOnly = new URLSearchParams(window.location.search).get("binder") === "fixture";
  /**
   * B6 QA route: narrow the shipped list to one card so E-BRW-02's hidden-chevron
   * branch is provable. This is not a product surface — #16 removes it when the
   * collection surface lands. It narrows the data; it does not swap the tree.
   */
  const solo = new URLSearchParams(window.location.search).get("solo") === "1";
  /** The fixture stand-in for #14's arrival set (`?new=elsa-04`, comma-separated). */
  const newIds: ReadonlySet<string> = new Set(
    (new URLSearchParams(window.location.search).get("new") ?? "").split(",").filter(Boolean),
  );

  /** The real catalogue is the binder's card source; fixtures are QA-only. */
  function mapCatalogueCards(): readonly BinderCard[] {
    return catalogue.photos.map((photo, index) =>
      binderCardFromCatalogue(photo, index, i18n.locale, catalogue.photos.length),
    );
  }
  const catalogueCards = $derived(mapCatalogueCards());
  /** The whole shipped list, optionally narrowed by the `?solo=1` QA route. */
  const activeCards = $derived(
    solo
      ? (binderOnly ? fixtures : catalogueCards).slice(0, 1)
      : binderOnly
        ? fixtures
        : catalogueCards,
  );

  function storedProgress() {
    return {
      sets: persistence.readEvent("sets", parseSets),
      flags: persistence.readEvent("flags", parseFlags),
    };
  }

  onMount(() => {
    // The QA matrix is not a collection: no total, no deep link, no dialog.
    if (slice) return;

    // Install listeners attach now; the worker registers on idle inside.
    pwa.boot();

    // B3 owns the trigger and fires `pack:open-request`; B4 owns the surface.
    // Registered on every product route so the reading room's "Noch ein Pack"
    // works from the binder and the pack fixture too.
    const handlePackRequest = (): void => requestPack();
    window.addEventListener("pack:open-request", handlePackRequest);
    const cleanup = (): void => window.removeEventListener("pack:open-request", handlePackRequest);

    // B4's fixture route opens the four-card pack and skips the catalogue.
    if (packRoute) {
      pack.request(PACK_FIXTURE, null);
      return cleanup;
    }

    // The fixture route is the binder's QA surface. The real route waits for the
    // catalogue (B3 seam): `startCatalogue` hydrates the same binder from the
    // resolved cards, so the hall and Die Sammlung never disagree.
    if (binderOnly) {
      collection.hydrate(previouslySeen, activeCards.length);
      binder.hydrate(activeCards, collection.seen, storedProgress());
      openDeepLink(activeCards);
      return cleanup;
    }

    void startCatalogue();
    return cleanup;
  });

  async function startCatalogue(): Promise<void> {
    await catalogue.load();

    if (catalogue.phase === "ready") {
      const ids = new Set(catalogue.photos.map((photo) => photo.id));
      const seen = new Set([...previouslySeen, ...collection.seen].filter((id) => ids.has(id)));
      const cards = activeCards;
      collection.hydrate(seen, cards.length);
      // The plan's B3 seam: hydrate after the catalogue resolves, then settle
      // once against the same cards the shelf renders.
      binder.hydrate(cards, collection.seen, storedProgress());
      catalogue.setArrivals(
        newArrivalCount(catalogue.photos, seen, lastManifestStamp, catalogue.generated),
      );
      announceReady();
      openDeepLink(cards);
      return;
    }

    collection.reset();
    binder.reset();
    announcer.say(
      catalogue.phase === "empty" ? i18n.t("stage.cta.empty") : i18n.t("state.error.catalogue"),
    );
  }

  function openDeepLink(cards: readonly BinderCard[]): void {
    const linked = resolveDeepLink(readPhotoParam(window.location.search), cards);
    if (!linked) return;
    // A deep link has no invoker: the ladder falls back to the CTA on close,
    // and the URL already carries `?photo=`, so no second push. Open (which
    // marks seen and announces) before settling so a completion line is heard
    // after the open line, never overwritten by it.
    const opened = detail.open(cards, linked.id, null, { url: "none" });
    if (!opened) return;
    binder.settle(cards, collection.seen);
  }

  /** One write, at most two sentences: count, then the arrivals line. */
  function announceReady(): void {
    const count = i18n.format("progress.overall", {
      n: String(seenInCatalogue),
      total: String(catalogue.total),
    });
    const arrivals =
      catalogue.newCount > 0
        ? i18n.format(zuwachsKey(catalogue.newCount), { n: String(catalogue.newCount) })
        : "";
    announcer.say(arrivals === "" ? count : `${count} ${arrivals}`);
  }

  type OpenSource = "seal" | "button" | "keyboard";

  function openPack(source: OpenSource, opener?: HTMLElement): void {
    if (catalogue.ctaDisabled) return;
    pendingPackOpener = opener ?? null;
    // The opening line is written by PackTheatre before `showModal()`
    // (ADR-0010 §1); this trigger only states the intent.
    window.dispatchEvent(new CustomEvent("pack:open-request", { detail: { source } }));
  }

  /** The opener is the control that asked, so close returns the visitor there. */
  function requestPack(): void {
    // "Noch ein Pack" from the reading room while its parent pack is still open:
    // close that pack through the one result path, then open the new run.
    if (pack.open) {
      pendingPackRestart = true;
      pack.finish();
      return;
    }
    const active = document.activeElement;
    const opener =
      pendingPackOpener ??
      (active instanceof HTMLElement && active !== document.body && active !== document.documentElement
        ? active
        : document.getElementById("open-pack"));
    pendingPackOpener = null;
    pack.request(PACK_FIXTURE, opener);
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;

    const target = event.target;
    const element = target instanceof HTMLElement ? target : null;
    const typing =
      element !== null &&
      (element.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName));
    const inGrid = element !== null && element.closest("[data-tile]") !== null;
    const onExhibit = element !== null && element.closest("[data-card-exhibit]") !== null;
    const modifiers = event.metaKey || event.ctrlKey || event.altKey;
    const scope: Scope = detail.isOpen ? "card" : inGrid ? "grid" : "page";

    const action = resolveShortcut({
      key: event.key,
      modifiers,
      scope,
      inGrid,
      typing,
      hasCards: detail.cards.length > 1,
      hasPhotos: activeCards.length > 0,
      opening: false,
      reduce: motion.reduce,
      onExhibit,
    });

    if (action !== null) {
      // Every non-null action owns the key: an arrow must never scroll the modal.
      event.preventDefault();
      if ("kind" in action) {
        activeGrid()?.move(action.key, action.reduce);
        return;
      }
      if (action.type === "flip") detail.flip();
      else if (action.type === "navigate") detail.step(action.delta);
      else detail.tilt(action.delta);
      return;
    }

    if (modifiers) return;

    // The card scope's ArrowUp/ArrowDown return null under reduced motion (the
    // tilt is disabled), but the dialog still owns those keys: never scroll the
    // room behind the scrim.
    if (detail.isOpen && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      return;
    }

    // The page scope has no resolver row yet (#15/#16); `P` keeps its shipped path.
    if (event.key.toLowerCase() !== "p") return;
    if (typing) return;
    if (detail.isOpen) return;
    if (document.querySelector("dialog[open]") !== null) return;
    if (catalogue.ctaDisabled) return;

    event.preventDefault();
    openPack("keyboard");
  }

  /** Skip link: focus the CTA when it can take focus, else the stage itself. */
  function focusPack(event: MouseEvent): void {
    event.preventDefault();
    const cta = document.getElementById("open-pack");
    if (cta instanceof HTMLButtonElement && !cta.disabled) {
      cta.focus();
      return;
    }
    document.getElementById("stage")?.focus();
  }

  function openCard(id: string, origin: HTMLElement): void {
    const isNew = !collection.has(id);
    // Announce the opened card first, then settle: a room completion or a
    // milestone is the last thing the visitor hears, not an overwritten line.
    // The store's own `markSeen` port is the one seen write.
    const opened = detail.open(activeCards, id, origin);
    if (!opened) return;
    if (isNew) catalogue.clearZuwachs();
    binder.settle(activeCards, collection.seen);
  }

  /** A settled pack card opens the reading room over the pack (card-detail §3). */
  function openPackCard(model: CardFaceModel, origin: HTMLElement): void {
    const useCatalogue = activeCards.some((card) => card.id === model.id);
    const cards: readonly CardFaceModel[] = useCatalogue ? activeCards : pack.cards;
    const isNew = !collection.has(model.id);
    const opened = detail.open(cards, model.id, origin);
    if (!opened) return;
    if (isNew) catalogue.clearZuwachs();
    binder.settle(cards, collection.seen);
  }

  /** The pack's close result is already in the collection; restore the opener. */
  function handlePackClosed(_result: PackSkipResult, reopening = false): void {
    pack.finish();
    if (pendingPackRestart) {
      pendingPackRestart = false;
      pack.request(PACK_FIXTURE, null);
      return;
    }
    // A footer "Noch ein Pack" reopens immediately; the reopened dialog owns
    // focus, so the old opener must not steal it.
    if (!reopening) queueMicrotask(() => focusReturn.restore("pack"));
  }

  function anotherPack(): void {
    pack.reopen();
  }

  function packToCollection(): void {
    // The restore scheduled by the close event runs first; the collection then
    // takes focus on the next microtask.
    queueMicrotask(() => queueMicrotask(enterCollection));
  }

  /** Back while a card is open is a route change: close and restore. */
  function handlePopState(): void {
    if (detail.isOpen && readPhotoParam(window.location.search) === null) {
      detail.closed();
    }
  }

  function enterCollection(event?: MouseEvent): void {
    // The hall link's anchor would move focus to the section; the reader path
    // puts it on the first card instead, and focus scrolls it into view. Before
    // the catalogue is ready there is no tile: fall back to the section itself,
    // which is focusable for exactly that case.
    event?.preventDefault();
    const firstTile = document.querySelector<HTMLElement>("#katalog [data-focus-id]");
    const target = firstTile ?? document.getElementById("katalog");
    target?.focus();
  }
</script>

<!--
  The two live regions (ADR-0010 §1): mounted once, empty at first paint, and
  relocated into the topmost open dialog by `announcer.follow` so a modal
  cannot make them inert. Their home is the reading room, immediately before
  `<main>`. `#live-status` is the only region with a writer; `#live-alert`
  ships empty on purpose.
-->
{#if slice}
  <CardFaceSlice />
{:else}
  <div class="reading-room">
    {#if !binderOnly}
      <a class="skip-link" href="#open-pack" onclick={focusPack}>{i18n.t("nav.skip")}</a>
    {/if}

    <Masthead phase={catalogue.phase} seen={stageSeen} total={stageTotal} />

    <div id="live-status" class="sr-only" role="status" aria-atomic="true"></div>
    <div id="live-alert" class="sr-only" role="alert" aria-atomic="true"></div>

    <main class="reading-room__main">
      {#if !binderOnly}
        <EntranceHall
          phase={catalogue.phase}
          seen={stageSeen}
          total={stageTotal}
          newCount={catalogue.newCount}
          cover={catalogue.cover}
          onopen={(opener) => openPack("button", opener)}
          onseal={(opener) => openPack("seal", opener)}
          onbrowse={enterCollection}
        />
      {/if}

      <BinderShelf
        cards={activeCards}
        seen={collection.seen}
        {newIds}
        loading={!binderOnly && catalogue.phase === "loading"}
        empty={catalogue.phase === "empty"}
        onopen={openCard}
      />

      <CardDialog />
      <PackTheatre
        cards={pack.cards}
        open={pack.open}
        run={pack.run}
        onactivate={openPackCard}
        onclose={handlePackClosed}
        onanother={anotherPack}
        oncollection={packToCollection}
      />
    </main>

    <PwaStatus
      offline={pwa.offline}
      updateBuild={pwa.updateBuild}
      installKind={pwa.installKind}
      onReload={() => void pwa.reloadUpdate()}
      onDismissUpdate={() => pwa.dismissUpdate()}
      onInstall={() => void pwa.install()}
      onDismissInstall={() => pwa.dismissInstall()}
      onIosAcknowledge={() => pwa.acknowledgeIos()}
    />
  </div>
{/if}

<svelte:window on:popstate={handlePopState} on:keydown={handleKeydown} />

<style>
  .reading-room {
    display: grid;
    align-content: start;
    justify-items: center;
    gap: var(--elsa-spacing-6);
    min-height: 100svh;
    padding: var(--elsa-spacing-6);
    background-color: var(--elsa-colors-bg);
  }

  .reading-room__main {
    display: grid;
    justify-items: center;
    gap: var(--elsa-spacing-8);
    width: 100%;
  }

  .skip-link {
    position: absolute;
    top: var(--elsa-spacing-2);
    left: var(--elsa-spacing-2);
    z-index: 10;
    display: inline-flex;
    align-items: center;
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-2) var(--elsa-spacing-4);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface-light);
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    transform: translateY(calc(-100% - var(--elsa-spacing-4)));
  }

  .skip-link:focus {
    transform: none;
  }
</style>
