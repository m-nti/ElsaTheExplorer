<script lang="ts">
  import { audio } from "$lib/stores/audio.svelte";
  import { progressKey } from "$lib/domain/entrance";
  import { persistence } from "$lib/io/persistence.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";
  import type { CataloguePhase } from "$lib/stores/catalogue.svelte";
  import { switchLocaleTo } from "$lib/stores/locale";

  interface Props {
    readonly phase: CataloguePhase;
    readonly seen: number;
    readonly total: number;
  }

  let { phase, seen, total }: Props = $props();

  const count = $derived(
    phase === "ready"
      ? i18n.format("progress.overall", { n: String(seen), total: String(total) })
      : i18n.t(progressKey(phase)),
  );

  function toggleSound(): void {
    const muted = audio.toggle();
    persistence.write("sound", !muted);
  }
</script>

<header class="masthead">
  <div class="masthead__brand">
    <a class="masthead__wordmark" href="#stage" aria-label={i18n.t("nav.wordmark.aria")}>
      {i18n.t("app.title")}
    </a>
    <p class="masthead__tagline">{i18n.t("app.tagline")}</p>
  </div>

  <div class="masthead__tools">
    <span class="masthead__count" title={count}>{count}</span>

    <nav class="masthead__nav">
      <a class="masthead__link" href="#katalog">{i18n.t("nav.catalogue")}</a>
    </nav>

    <div class="masthead__group" role="group" aria-label={i18n.t("nav.lang.group")}>
      <button
        class="masthead__button"
        class:masthead__button--active={i18n.locale === "de"}
        type="button"
        lang="de"
        aria-label={`${i18n.t("nav.lang.de")} — ${i18n.t("nav.lang.de.aria")}`}
        aria-pressed={i18n.locale === "de"}
        onclick={() => switchLocaleTo("de")}
      >
        {i18n.t("nav.lang.de")}
      </button>
      <button
        class="masthead__button"
        class:masthead__button--active={i18n.locale === "en"}
        type="button"
        lang="en"
        aria-label={`${i18n.t("nav.lang.en")} — ${i18n.t("nav.lang.en.aria")}`}
        aria-pressed={i18n.locale === "en"}
        onclick={() => switchLocaleTo("en")}
      >
        {i18n.t("nav.lang.en")}
      </button>
    </div>

    <button
      class="masthead__button"
      type="button"
      aria-pressed={!audio.muted}
      onclick={toggleSound}
    >
      {audio.muted ? i18n.t("nav.sound.off") : i18n.t("nav.sound.on")}
    </button>
  </div>
</header>

<style>
  .masthead {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--elsa-spacing-3);
    width: 100%;
    max-width: var(--elsa-sizes-content);
  }

  .masthead__brand {
    display: grid;
    gap: var(--elsa-spacing-1);
    min-width: 0;
  }

  .masthead__wordmark {
    display: inline-flex;
    align-items: center;
    min-height: var(--elsa-sizes-target);
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-xl);
    letter-spacing: var(--elsa-letter-spacings-display-tight);
    line-height: var(--elsa-line-heights-display);
    text-decoration: none;
  }

  .masthead__tagline {
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-sm);
    line-height: var(--elsa-line-heights-ui);
  }

  .masthead__tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--elsa-spacing-3);
    min-width: 0;
  }

  .masthead__count {
    overflow: hidden;
    flex: 0 1 var(--elsa-sizes-card-max);
    min-width: 0;
    max-width: 100%;
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .masthead__nav {
    display: flex;
    align-items: center;
  }

  .masthead__link {
    display: inline-flex;
    align-items: center;
    min-height: var(--elsa-sizes-target);
    padding-inline: var(--elsa-spacing-2);
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    text-decoration-color: var(--elsa-colors-line-strong);
  }

  .masthead__link:hover {
    color: var(--elsa-colors-ink);
  }

  .masthead__group {
    display: flex;
    gap: var(--elsa-spacing-1);
  }

  .masthead__button {
    min-width: var(--elsa-sizes-target);
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-1) var(--elsa-spacing-2);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-pill);
    background: transparent;
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    cursor: pointer;
  }

  .masthead__button:hover {
    border-color: var(--elsa-colors-line-strong);
    color: var(--elsa-colors-ink);
  }

  .masthead__button--active {
    border-color: var(--elsa-colors-accent);
    background: var(--elsa-colors-surface-light);
    color: var(--elsa-colors-ink);
    font-weight: var(--elsa-font-weights-semibold);
  }
</style>
