<script lang="ts">
  import { focusToObjectPosition } from "$lib/domain/card-photo";
  import type { CataloguePhoto } from "$lib/domain/manifest";
  import { i18n } from "$lib/stores/i18n.svelte";
  import type { CataloguePhase } from "$lib/stores/catalogue.svelte";

  interface Props {
    readonly phase: CataloguePhase;
    readonly cover: CataloguePhoto | null;
    readonly disabled: boolean;
    readonly onopen: (opener: HTMLElement) => void;
  }

  let { phase, cover, disabled, onopen }: Props = $props();

  const PLACEHOLDER = "/img/photo-unavailable.webp";
  const PLACEHOLDER_WIDTH = 540;
  const PLACEHOLDER_HEIGHT = 720;

  /** A failed tile falls back to the crest, never to a broken-image box. */
  let failedSrc = $state<string | null>(null);

  const rawSrc = $derived<string | null>(
    phase === "ready"
      ? (cover?.tile ?? null)
      : phase === "loading"
        ? PLACEHOLDER
        : null,
  );
  const imageSrc = $derived(rawSrc !== null && rawSrc !== failedSrc ? rawSrc : null);
  const imageWidth = $derived(
    cover !== null && rawSrc === cover.tile ? cover.width : PLACEHOLDER_WIDTH,
  );
  const imageHeight = $derived(
    cover !== null && rawSrc === cover.tile ? cover.height : PLACEHOLDER_HEIGHT,
  );
  const position = $derived(focusToObjectPosition(cover?.focus));
  const label = $derived(
    `${i18n.t("stage.seal.aria")} — ${i18n.t("app.title")}, ${i18n.t("stage.seal.edition")}`,
  );
</script>

<button
  class="seal"
  type="button"
  aria-label={label}
  {disabled}
  onclick={(event) => onopen(event.currentTarget)}
>
  <span class="seal__art" aria-hidden="true">
    <span class="seal__window">
      {#if imageSrc !== null}
        <img
          class="seal__photo"
          data-seal-cover
          src={imageSrc}
          alt=""
          width={imageWidth}
          height={imageHeight}
          loading="eager"
          fetchpriority={phase === "ready" ? "high" : undefined}
          decoding="async"
          style:object-position={position}
          onerror={() => {
            failedSrc = rawSrc;
          }}
        />
      {:else}
        <span class="seal__crest">
          <svg class="seal__crest-mark" viewBox="0 0 64 64" focusable="false">
            <circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" stroke-width="2"></circle>
            <circle cx="32" cy="23" r="6" fill="currentColor"></circle>
            <circle cx="20" cy="30" r="5" fill="currentColor"></circle>
            <circle cx="44" cy="30" r="5" fill="currentColor"></circle>
            <path
              d="M32 37c-7 0-12 5-12 11 0 3 2 5 5 5h14c3 0 5-2 5-5 0-6-5-11-12-11z"
              fill="currentColor"
            ></path>
          </svg>
        </span>
      {/if}
    </span>
    <span class="seal__wordmark">{i18n.t("app.title")}</span>
    <span class="seal__edition">{i18n.t("stage.seal.edition")}</span>
    <span class="seal__tear"></span>
  </span>
</button>

<style>
  /*
   * The accession crate. The seal is the page's largest target and the only
   * object allowed to glow; the photo teaser reuses the CardFace's crop anchor
   * so the cover and the cards choose the same part of Elsa's face.
   */
  .seal {
    --seal-aspect: 1;

    display: block;
    width: 100%;
    max-width: var(--elsa-sizes-card-max);
    aspect-ratio: var(--seal-aspect);
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .seal__art {
    position: relative;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto auto;
    gap: var(--elsa-spacing-3);
    height: 100%;
    padding: var(--elsa-spacing-4);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-metal-dark);
    border-radius: var(--elsa-radii-lg);
    background: var(--elsa-gradients-foil-pearl);
    box-shadow: var(--elsa-card-shadow);
    transition:
      transform var(--elsa-dur-fade) var(--elsa-ease-out),
      box-shadow var(--elsa-dur-fade) var(--elsa-ease-out);
  }

  .seal:hover:not(:disabled) .seal__art {
    transform: translateY(calc(var(--elsa-spacing-1) * -1));
    box-shadow: 0 0 var(--elsa-spacing-5) var(--elsa-colors-accent);
  }

  .seal__window {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    min-height: 0;
    border-radius: var(--elsa-radii-md);
    background: var(--elsa-colors-surface);
    box-shadow: inset 0 0 0 var(--elsa-border-widths-hairline) var(--elsa-colors-line-strong);
  }

  .seal__photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .seal__crest {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--elsa-colors-metal);
  }

  .seal__crest-mark {
    width: var(--elsa-spacing-8);
    height: var(--elsa-spacing-8);
  }

  .seal__wordmark,
  .seal__edition {
    display: block;
    text-align: center;
  }

  .seal__wordmark {
    color: var(--elsa-colors-bg);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-xl);
    font-weight: var(--elsa-font-weights-regular);
    letter-spacing: var(--elsa-letter-spacings-display-tight);
    line-height: var(--elsa-line-heights-display);
  }

  .seal__edition {
    color: var(--elsa-colors-bg);
    font-family: var(--elsa-fonts-label);
    font-size: var(--elsa-font-sizes-sm);
    font-weight: var(--elsa-font-weights-semibold);
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
    text-transform: uppercase;
  }

  .seal__tear {
    position: absolute;
    inset-inline: var(--elsa-spacing-4);
    top: var(--elsa-spacing-2);
    border-top: var(--elsa-border-widths-hairline) dashed var(--elsa-colors-bg);
  }

  .seal:disabled {
    cursor: not-allowed;
  }

  .seal:disabled .seal__art {
    border-color: var(--elsa-colors-line);
    background: var(--elsa-colors-surface);
    box-shadow: none;
  }

  .seal:disabled .seal__wordmark,
  .seal:disabled .seal__edition {
    color: var(--elsa-colors-muted);
  }

  .seal:disabled .seal__tear {
    border-color: var(--elsa-colors-line-strong);
  }

  @media (prefers-reduced-motion: reduce) {
    .seal__art {
      transition: none;
    }

    .seal:hover:not(:disabled) .seal__art {
      transform: none;
      box-shadow: 0 0 var(--elsa-spacing-5) var(--elsa-colors-accent);
    }
  }
</style>
