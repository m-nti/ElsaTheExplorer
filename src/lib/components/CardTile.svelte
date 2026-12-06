<script lang="ts">
  import type { CardFaceModel } from "$lib/domain/card";
  import { tileAlt, tileNumberLabel } from "$lib/domain/tile";
  import { focusToObjectPosition } from "$lib/domain/card-photo";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    model: CardFaceModel;
    collected: boolean;
    /** Called with the tile's own element so the opener can be restored on close. */
    onactivate: (id: string, origin: HTMLElement) => void;
    isNew?: boolean;
    chip?: string | null;
    frame?: "none" | "gilt" | "chase";
  }

  let {
    model,
    collected,
    onactivate,
    isNew = false,
    chip = null,
    frame = "none",
  }: Props = $props();

  /** Copy-deck `tile.aria.open*`: the name and the state are both spoken. */
  const state = $derived(
    i18n.t(collected ? "tile.state.collected" : "tile.state.unseen"),
  );
  /**
   * Visible labels are part of the accessible name (WCAG 2.5.3); they sit
   * before the state word so the deck's state-last grammar survives.
   */
  const extras = $derived(
    [chip ?? "", collected ? i18n.t("tile.badge.location") : "", isNew ? i18n.t("tile.badge.new") : ""]
      .filter((part) => part !== "")
      .join(", "),
  );
  const label = $derived.by(() => {
    const base = i18n.format(collected ? "tile.aria.open" : "tile.aria.open.unseen", {
      number: tileNumberLabel(model.number),
      name: model.name,
    });
    if (extras === "") return base;
    const suffix = `, ${state}`;
    return base.endsWith(suffix)
      ? `${base.slice(0, -suffix.length)}, ${extras}${suffix}`
      : `${base}, ${extras}`;
  });
  /** a11y-baseline M6: the photograph is described, not the fictional name alone. */
  const alt = $derived(
    tileAlt(model.photo, i18n.format("card.image.alt", { name: model.name })),
  );
</script>

<button
  type="button"
  class="tile"
  class:tile--unseen={!collected}
  class:tile--gilt={frame === "gilt"}
  class:tile--chase={frame === "chase"}
  data-tile
  data-focus-id={model.id}
  aria-label={label}
  onclick={(event) => onactivate(model.id, event.currentTarget)}
>
  <span class="tile__window">
    <img
      class="tile__photo"
      src={model.photo.src}
      {alt}
      width={model.photo.width}
      height={model.photo.height}
      style:object-position={focusToObjectPosition(model.photo.focus)}
      loading="lazy"
      decoding="async"
    />
  </span>
  <span class="tile__name">{model.name}</span>
  {#if chip !== null}
    <span class="tile__chip" title={chip}>{chip}</span>
  {/if}
  <span class="tile__meta">
    {#if collected}
      <span class="tile__badge">{i18n.t("tile.badge.location")}</span>
    {/if}
    {#if isNew}
      <span class="tile__new">{i18n.t("tile.badge.new")}</span>
    {/if}
    <span class="tile__state">{state}</span>
  </span>
</button>

<style>
  .tile {
    display: grid;
    gap: var(--elsa-spacing-1);
    width: 100%;
    padding: var(--elsa-spacing-2);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-md);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-body);
    text-align: left;
  }

  @media (prefers-reduced-motion: no-preference) {
    .tile {
      transition:
        border-color var(--elsa-dur-settle) var(--elsa-ease-out),
        box-shadow var(--elsa-dur-settle) var(--elsa-ease-out),
        background-color var(--elsa-dur-settle) var(--elsa-ease-out);
    }
  }

  .tile:hover {
    background: var(--elsa-colors-surface-light);
    border-color: var(--elsa-colors-line-strong);
  }

  .tile--unseen {
    border-style: dashed;
  }

  .tile--unseen .tile__photo {
    filter: grayscale(1);
  }

  .tile--gilt {
    border-color: var(--elsa-colors-metal);
    box-shadow: 0 0 0 var(--elsa-border-widths-hairline) var(--elsa-colors-metal);
  }

  .tile--chase {
    border-color: var(--elsa-colors-accent);
    background: var(--elsa-colors-surface-light);
  }

  .tile__window {
    display: block;
    overflow: hidden;
    width: 100%;
    aspect-ratio: var(--elsa-aspect-ratios-window);
    border-radius: var(--elsa-radii-sm);
    background: var(--elsa-colors-bg-raised);
  }

  .tile__photo {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .tile__name {
    overflow: hidden;
    font-size: var(--elsa-font-sizes-lg);
    font-weight: var(--elsa-font-weights-semibold);
    line-height: var(--elsa-line-heights-ui);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tile__state {
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-sm);
  }

  .tile__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--elsa-spacing-1);
  }

  .tile__badge,
  .tile__new {
    padding: 0 var(--elsa-spacing-1);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-metal-dark);
    border-radius: var(--elsa-radii-pill);
    font-size: var(--elsa-font-sizes-sm);
  }

  .tile__badge {
    color: var(--elsa-colors-metal);
  }

  .tile__new {
    border-color: var(--elsa-colors-accent);
    color: var(--elsa-colors-accent);
  }

  .tile__chip {
    overflow: hidden;
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
