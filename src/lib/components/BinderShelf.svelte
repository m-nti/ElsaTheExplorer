<script lang="ts">
  import CardTile from "$lib/components/CardTile.svelte";
  import ResetConfirmDialog from "$lib/components/ResetConfirmDialog.svelte";
  import ShelfRow from "$lib/components/ShelfRow.svelte";
  import {
    milestoneLabel,
    overallLine,
    roomChip,
    setChip,
  } from "$lib/domain/collection-copy";
  import {
    overallProgress,
    roomOf,
    roomProgress,
    type BinderCard,
  } from "$lib/domain/collection-progress";
  import { MILESTONE_IDS } from "$lib/domain/collection-state";
  import { announcer } from "$lib/a11y/announcer.svelte";
  import { rovingGrid } from "$lib/a11y/roving-grid";
  import { binder } from "$lib/stores/binder.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    readonly cards: readonly BinderCard[];
    readonly seen: ReadonlySet<string>;
    readonly newIds: ReadonlySet<string>;
    readonly loading: boolean;
    readonly empty: boolean;
    readonly onopen: (id: string, origin: HTMLElement) => void;
  }

  let { cards, seen, newIds, loading, empty, onopen }: Props = $props();

  /** Flat is the default view (binder §5.1/§6); the choice is session-only. */
  let view = $state<"flat" | "rooms">("flat");

  const rooms = $derived(roomProgress(cards, seen));
  const overall = $derived(overallProgress(cards, seen));
  const count = $derived(
    loading
      ? i18n.t("state.loading.grid")
      : overallLine(overall.collected, overall.total, i18n.locale),
  );
  const lede = $derived(i18n.t(view === "rooms" ? "catalogue.lede.rooms" : "catalogue.lede"));
  const milestones = $derived(
    MILESTONE_IDS.filter((id) => binder.flags.milestones.includes(id)).map((id) => ({
      id,
      label: milestoneLabel(id, i18n.locale),
    })),
  );

  function setView(next: "flat" | "rooms"): void {
    if (view === next) return;
    view = next;
    announcer.say(
      i18n.t(next === "rooms" ? "view.announce.rooms" : "view.announce.all"),
    );
  }

  function chipFor(value: string | null | undefined): string | null {
    const roomId = roomOf(value);
    if (roomId === "new-acquisitions") return null;
    return setChip(roomChip(roomId, i18n.locale), i18n.locale);
  }
</script>

<section class="collection" id="katalog" tabindex="-1" aria-labelledby="collection-title">
  <div class="collection__head">
    <h2 class="collection__title" id="collection-title">{i18n.t("catalogue.title")}</h2>
    <p class="collection__lede">{lede}</p>
    <p class="collection__count">{count}</p>

    <div class="view-toggle" role="group" aria-label={i18n.t("nav.view.group")}>
      <button
        type="button"
        class="view-toggle__half"
        aria-pressed={view === "flat"}
        onclick={() => setView("flat")}
      >
        {i18n.t("nav.view.all")}
      </button>
      <button
        type="button"
        class="view-toggle__half"
        aria-pressed={view === "rooms"}
        onclick={() => setView("rooms")}
      >
        {i18n.t("nav.view.rooms")}
      </button>
    </div>

    {#if milestones.length > 0}
      <ul class="collection__milestones">
        {#each milestones as milestone (milestone.id)}
          <li class="milestone">{milestone.label}</li>
        {/each}
      </ul>
    {/if}

    {#if empty}
      <p class="collection__empty">{i18n.t("state.empty.owner")}</p>
    {/if}
  </div>

  {#if view === "flat"}
    <ul class="collection__grid" aria-label={i18n.t("grid.aria")} use:rovingGrid>
      {#each cards as card (card.id)}
        <li class="collection__item">
          <CardTile
            model={card}
            collected={seen.has(card.id)}
            isNew={newIds.has(card.id)}
            chip={chipFor(card.set)}
            frame={binder.frameUnlocked(roomOf(card.set))
              ? "gilt"
              : card.chase
                ? "chase"
                : "none"}
            onactivate={onopen}
          />
        </li>
      {/each}
    </ul>
  {:else}
    <div
      class="collection__rooms"
      role="group"
      aria-label={i18n.t("grid.aria.rooms")}
      use:rovingGrid
    >
      {#each rooms as room (room.id)}
        <ShelfRow
          {room}
          {cards}
          {seen}
          {newIds}
          framed={binder.frameUnlocked(room.id)}
          {onopen}
        />
      {/each}
    </div>
  {/if}

  <div class="collection__tools">
    <ResetConfirmDialog />
  </div>
</section>

<style>
  .collection {
    display: grid;
    gap: var(--elsa-spacing-4);
    width: 100%;
    max-width: var(--elsa-sizes-content);
  }

  .collection__head {
    display: grid;
    gap: var(--elsa-spacing-2);
  }

  .collection__title {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-xl);
    font-weight: var(--elsa-font-weights-regular);
    letter-spacing: var(--elsa-letter-spacings-display);
  }

  .collection__lede {
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-md);
    max-width: var(--elsa-sizes-content);
  }

  .collection__count {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
  }

  .collection__empty {
    max-width: var(--elsa-sizes-content);
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    line-height: var(--elsa-line-heights-ui);
  }

  .view-toggle {
    display: flex;
    flex-wrap: wrap;
    gap: var(--elsa-spacing-1);
  }

  .view-toggle__half {
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-1) var(--elsa-spacing-3);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-pill);
    background: transparent;
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    cursor: pointer;
  }

  .view-toggle__half:hover {
    border-color: var(--elsa-colors-line-strong);
    color: var(--elsa-colors-ink);
  }

  .view-toggle__half[aria-pressed="true"] {
    border-color: var(--elsa-colors-accent);
    background: var(--elsa-colors-surface-light);
    color: var(--elsa-colors-ink);
    font-weight: var(--elsa-font-weights-semibold);
  }

  .collection__milestones {
    display: flex;
    flex-wrap: wrap;
    gap: var(--elsa-spacing-2);
  }

  .milestone {
    padding: var(--elsa-spacing-1) var(--elsa-spacing-2);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-metal-dark);
    border-radius: var(--elsa-radii-pill);
    color: var(--elsa-colors-metal);
    font-family: var(--elsa-fonts-label);
    font-size: var(--elsa-font-sizes-sm);
  }

  @media (prefers-reduced-motion: no-preference) {
    .milestone {
      transition:
        border-color var(--elsa-dur-settle) var(--elsa-ease-out),
        color var(--elsa-dur-settle) var(--elsa-ease-out);
    }
  }

  .collection__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--elsa-sizes-card-min), 1fr));
    gap: var(--elsa-spacing-3);
  }

  .collection__item {
    display: block;
    min-width: 0;
  }

  .collection__rooms {
    display: grid;
    gap: var(--elsa-spacing-5);
  }

  .collection__tools {
    display: grid;
    justify-items: start;
    padding-block-start: var(--elsa-spacing-2);
  }
</style>
