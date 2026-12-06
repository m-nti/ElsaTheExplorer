<script lang="ts">
  import CatalogueLine from "$lib/components/CatalogueLine.svelte";
  import PackSeal from "$lib/components/PackSeal.svelte";
  import type { CataloguePhoto } from "$lib/domain/manifest";
  import { ctaKey, hintParts } from "$lib/domain/entrance";
  import { i18n } from "$lib/stores/i18n.svelte";
  import type { CataloguePhase } from "$lib/stores/catalogue.svelte";

  interface Props {
    readonly phase: CataloguePhase;
    readonly seen: number;
    readonly total: number;
    readonly newCount: number;
    readonly cover: CataloguePhoto | null;
    readonly onopen: (opener: HTMLElement) => void;
    readonly onseal: (opener: HTMLElement) => void;
    readonly onbrowse: (event: MouseEvent) => void;
  }

  let { phase, seen, total, newCount, cover, onopen, onseal, onbrowse }: Props = $props();

  const disabled = $derived(phase !== "ready" || total === 0);
  const ctaLabel = $derived(i18n.t(ctaKey(phase)));
  const hint = $derived(hintParts(i18n.t("stage.hint")));
</script>

<section class="hall" id="stage" tabindex="-1" aria-labelledby="hall-title">
  <div class="hall__copy">
    <p class="hall__eyebrow">{i18n.t("stage.eyebrow")}</p>
    <h1 class="hall__title" id="hall-title" aria-label={i18n.t("stage.h1")}>
      <span class="hall__title-line">{i18n.t("stage.h1.line1")}</span>
      <span class="hall__title-line">{i18n.t("stage.h1.line2")}</span>
    </h1>
    <p class="hall__lede">{i18n.t("stage.lede")}</p>

    <div class="hall__actions">
      <button
        class="hall__cta"
        id="open-pack"
        data-focus-id="open-pack"
        type="button"
        {disabled}
        onclick={(event) => onopen(event.currentTarget)}
      >
        {ctaLabel}
      </button>
      <a class="hall__link" href="#katalog" onclick={onbrowse}>{i18n.t("nav.catalogue")}</a>
    </div>

    <CatalogueLine {phase} {seen} {total} {newCount} />

    <p class="hall__hint">
      {hint.before}{#if hint.key !== ""}<kbd class="hall__kbd">{hint.key}</kbd>{/if}{hint.after}
    </p>
  </div>

  <div class="hall__crate">
    <PackSeal {phase} {cover} {disabled} onopen={onseal} />
  </div>
</section>

<style>
  /*
   * Entrance hall: copy column first, crate second. Desktop splits them; mobile
   * stacks them and keeps the seal as the visual anchor below the invitation.
   */
  .hall {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 0.72fr);
    align-items: center;
    gap: var(--elsa-spacing-7);
    width: 100%;
    max-width: var(--elsa-sizes-content);
  }

  .hall__copy {
    display: grid;
    gap: var(--elsa-spacing-4);
    min-width: 0;
  }

  .hall__eyebrow {
    color: var(--elsa-colors-metal);
    font-family: var(--elsa-fonts-label);
    font-size: var(--elsa-font-sizes-sm);
    font-weight: var(--elsa-font-weights-semibold);
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
    text-transform: uppercase;
  }

  .hall__title {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-display-stage);
    font-weight: var(--elsa-font-weights-regular);
    letter-spacing: var(--elsa-letter-spacings-display-tight);
    line-height: var(--elsa-line-heights-display);
  }

  .hall__title-line {
    display: block;
  }

  .hall__lede {
    max-width: var(--elsa-sizes-card-max);
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    line-height: var(--elsa-line-heights-ui);
  }

  .hall__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--elsa-spacing-3);
  }

  .hall__cta {
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-2) var(--elsa-spacing-5);
    border: var(--elsa-border-widths-hairline) solid transparent;
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-gradients-foil-pearl);
    color: var(--elsa-colors-bg);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    font-weight: var(--elsa-font-weights-semibold);
    cursor: pointer;
  }

  .hall__cta:hover:not(:disabled) {
    background: var(--elsa-colors-accent-bright);
  }

  .hall__cta:disabled {
    border-color: var(--elsa-colors-line);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-muted);
    cursor: not-allowed;
  }

  .hall__link {
    display: inline-flex;
    align-items: center;
    min-height: var(--elsa-sizes-target);
    padding-inline: var(--elsa-spacing-2);
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    text-decoration-color: var(--elsa-colors-line-strong);
  }

  .hall__link:hover {
    color: var(--elsa-colors-ink);
  }

  .hall__hint {
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-sm);
    line-height: var(--elsa-line-heights-ui);
  }

  .hall__kbd {
    display: inline-block;
    padding: 0 var(--elsa-spacing-1);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-plate);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-label);
    font-size: var(--elsa-font-sizes-sm);
  }

  .hall__crate {
    display: grid;
    place-items: start center;
    min-width: 0;
  }

  @media (max-width: 760px) {
    .hall {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--elsa-spacing-6);
    }
  }
</style>
