<script lang="ts">
  import CardTile from "$lib/components/CardTile.svelte";
  import {
    roomChip,
    roomName,
    roomRowLabel,
    setChip,
    setProgressLine,
  } from "$lib/domain/collection-copy";
  import {
    roomOf,
    type BinderCard,
    type RoomProgress,
  } from "$lib/domain/collection-progress";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    readonly room: RoomProgress;
    readonly cards: readonly BinderCard[];
    readonly seen: ReadonlySet<string>;
    readonly newIds: ReadonlySet<string>;
    readonly framed: boolean;
    readonly onopen: (id: string, origin: HTMLElement) => void;
  }

  let { room, cards, seen, newIds, framed, onopen }: Props = $props();

  const titleId = $derived(`shelf-${room.id}`);
  const name = $derived(roomName(room.id, i18n.locale));
  const progress = $derived(setProgressLine(room.collected, room.total, i18n.locale));
  const rowLabel = $derived(roomRowLabel(name, room.collected, room.total, i18n.locale));
  const members = $derived.by(() => {
    const ids = new Set(room.members);
    return cards.filter((card) => ids.has(card.id));
  });

  function chipFor(value: string | null | undefined): string | null {
    const roomId = roomOf(value);
    if (roomId === "new-acquisitions") return null;
    return setChip(roomChip(roomId, i18n.locale), i18n.locale);
  }
</script>

<section class="shelf" aria-labelledby={titleId}>
  <div class="shelf__head">
    <h3 class="shelf__name" id={titleId} title={name}>{name}</h3>
    <p class="shelf__progress">{progress}</p>
    <div class="shelf__bar" aria-hidden="true">
      <span class="shelf__bar-fill" style:width={`${room.ratio * 100}%`}></span>
    </div>
  </div>

  {#if framed}
    <p class="shelf__note">{i18n.t("set.complete.note")}</p>
  {/if}

  <ul class="shelf__tiles" aria-label={rowLabel}>
    {#each members as card (card.id)}
      <li class="shelf__item">
        <CardTile
          model={card}
          collected={seen.has(card.id)}
          isNew={newIds.has(card.id)}
          chip={chipFor(card.set)}
          frame={framed ? "gilt" : card.chase ? "chase" : "none"}
          onactivate={onopen}
        />
      </li>
    {/each}
  </ul>
</section>

<style>
  .shelf {
    display: grid;
    gap: var(--elsa-spacing-3);
    padding: var(--elsa-spacing-4);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-md);
    background: var(--elsa-colors-surface);
  }

  .shelf__head {
    display: grid;
    gap: var(--elsa-spacing-1);
  }

  .shelf__name {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-lg);
    font-weight: var(--elsa-font-weights-regular);
  }

  .shelf__progress {
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-sm);
  }

  .shelf__bar {
    overflow: hidden;
    height: var(--elsa-spacing-1);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-bg-raised);
  }

  .shelf__bar-fill {
    display: block;
    height: 100%;
    background: var(--elsa-colors-accent);
  }

  .shelf__note {
    color: var(--elsa-colors-metal);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-sm);
  }

  .shelf__tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--elsa-sizes-card-min), 1fr));
    gap: var(--elsa-spacing-3);
  }

  .shelf__item {
    display: block;
    min-width: 0;
  }
</style>
