<script lang="ts">
  import { fillPercent, noteKey, progressKey, zuwachsKey } from "$lib/domain/entrance";
  import { i18n } from "$lib/stores/i18n.svelte";
  import type { CataloguePhase } from "$lib/stores/catalogue.svelte";

  interface Props {
    readonly phase: CataloguePhase;
    readonly seen: number;
    readonly total: number;
    readonly newCount: number;
  }

  let { phase, seen, total, newCount }: Props = $props();

  const labelKey = $derived(progressKey(phase));
  const label = $derived(
    phase === "ready"
      ? i18n.format("progress.overall", { n: String(seen), total: String(total) })
      : i18n.t(labelKey),
  );
  const note = $derived(noteKey(phase));
  const zuwachs = $derived(
    newCount > 0
      ? i18n.format(zuwachsKey(newCount), { n: String(newCount) })
      : null,
  );
  const fill = $derived(phase === "ready" ? fillPercent(seen, total) : "0%");
</script>

<div class="line">
  <!--
    Reserve the Zuwachs line in every phase, exactly like the note: the
    loading → ready swap introduces this line when unseen cards exist, and an
    unreserved line would push the hint and the seal down (CLS 0 at 390 x 844).
  -->
  <p
    class="line__zuwachs"
    class:line__zuwachs--hidden={zuwachs === null}
    aria-hidden={zuwachs === null ? "true" : undefined}
  >
    {zuwachs ?? "\u00a0"}
  </p>

  <p class="line__label" id="catalogue-label">{label}</p>

  {#if phase === "ready"}
    <div
      class="line__track"
      role="progressbar"
      aria-labelledby="catalogue-label"
      aria-valuemin="0"
      aria-valuemax={total}
      aria-valuenow={seen}
    >
      <span class="line__fill" style:--line-fill={fill}></span>
    </div>
  {:else}
    <div class="line__track" aria-hidden="true">
      <span class="line__fill" style:--line-fill="0%"></span>
    </div>
  {/if}

  <!--
    Reserve the note's line in every phase: the loading → ready copy swap must
    not push the hint and the seal down (CLS 0). The text is present but hidden
    and `aria-hidden` until the catalogue is ready.
  -->
  <p
    class="line__note"
    class:line__note--hidden={note === null}
    aria-hidden={note === null ? "true" : undefined}
  >
    {note !== null ? i18n.t(note) : i18n.t("progress.note")}
  </p>
</div>

<style>
  /*
   * The catalogue line is text-first: the numeric label always carries the
   * count, the track is its redundant shape, and the bar is the only animated
   * part (300 ms, the Progress Bar pattern; reduced motion jumps).
   */
  .line {
    display: grid;
    gap: var(--elsa-spacing-2);
    width: 100%;
  }

  .line__zuwachs {
    color: var(--elsa-colors-accent);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    font-weight: var(--elsa-font-weights-semibold);
    line-height: var(--elsa-line-heights-ui);
  }

  .line__zuwachs--hidden {
    visibility: hidden;
  }

  .line__label {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
    line-height: var(--elsa-line-heights-ui);
  }

  .line__track {
    overflow: hidden;
    width: 100%;
    height: var(--elsa-spacing-2);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-line);
  }

  .line__fill {
    display: block;
    width: var(--line-fill, 0%);
    height: 100%;
    border-radius: inherit;
    background: var(--elsa-colors-accent);
    transition: width var(--elsa-dur-cardin) var(--elsa-ease-out);
  }

  .line__note {
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-sm);
    line-height: var(--elsa-line-heights-ui);
  }

  .line__note--hidden {
    visibility: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    .line__fill {
      transition: none;
    }
  }
</style>
