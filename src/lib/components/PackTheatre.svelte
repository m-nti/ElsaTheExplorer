<script lang="ts">
  import PackCard from "$lib/components/PackCard.svelte";
  import type { CardFaceModel } from "$lib/domain/card";
  import {
    initialPackState,
    skipPack,
    type PackSkipResult,
    type PackState,
  } from "$lib/domain/pack-reveal";
  import { motion } from "$lib/a11y/motion.svelte";
  import { announcer } from "$lib/a11y/announcer.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    readonly cards: readonly CardFaceModel[];
    readonly open: boolean;
    readonly run: number;
    readonly oncomplete?: () => void;
    readonly onclose: (result: PackSkipResult) => void;
    readonly onanother: () => void;
    readonly oncollection: () => void;
  }

  let {
    cards,
    open,
    run,
    oncomplete = () => undefined,
    onclose,
    onanother,
    oncollection,
  }: Props = $props();

  let dialog = $state<HTMLDialogElement | null>(null);
  let state = $state<PackState>({ phase: "revealing", focus: 0, revealed: 0 });

  const settled = $derived(state.phase === "settled");
  const counter = $derived(
    i18n.format("pack.count", {
      i: String(state.focus + 1),
      n: String(cards.length),
    }),
  );

  $effect(() => {
    const node = dialog;
    if (!node) return;
    if (open && !node.open) {
      state = initialPackState(cards.length, motion.reduce);
      // ADR-0010 §1: the opening line is written while the region is still
      // document-level and live — before `showModal()`, in the same task.
      announcer.say(i18n.t("live.pack.open"));
      node.showModal();
      node.focus();
      announcer.follow(node);
      // Read `run` so a restart resets the shell; the value is also the
      // session marker a reviewer can assert on.
      node.dataset.run = String(run);
    } else if (!open && node.open) {
      node.close();
    }
  });

  $effect(() => {
    const node = dialog;
    if (!node) return;
    const handleClose = (): void => {
      announcer.release();
      onclose(skipPack(state, cards.map((card) => card.id)));
    };
    node.addEventListener("close", handleClose);
    return () => node.removeEventListener("close", handleClose);
  });

  // Reduced motion is settled at first paint; the full-motion path lands here
  // through Task 10's fourth settle. The callback is what clears the app's
  // opening lock — never the dialog's own paint.
  $effect(() => {
    if (settled) oncomplete();
  });

  function close(): void {
    dialog?.close();
  }

  function handleBackdrop(event: MouseEvent): void {
    if (event.target !== dialog) return;
    // Until the last settle a stray click must never end the haul.
    if (!settled) return;
    close();
  }
</script>

<dialog
  class="pack-dialog"
  bind:this={dialog}
  aria-labelledby="pack-title"
  tabindex="-1"
  onclick={handleBackdrop}
>
  <header class="pack-dialog__head">
    <div class="pack-dialog__heading">
      <p class="pack-dialog__eyebrow">{i18n.t("pack.eyebrow")}</p>
      <h2 class="pack-dialog__title" id="pack-title">{i18n.t("pack.dialog.title")}</h2>
    </div>
    <button
      type="button"
      class="pack-dialog__close"
      aria-label={i18n.t("nav.close.pack")}
      onclick={close}
    >
      ✕
    </button>
  </header>

  <div
    class="pack-stage"
    data-phase={state.phase}
    data-focus={state.focus}
    data-revealed={state.revealed}
    inert={!settled}
  >
    <p class="pack-stage__count" aria-hidden="true">{counter}</p>
    <div class="pack-stage__world">
      <ol class="pack-stage__list" aria-label={i18n.t("pack.list.aria")}>
        {#each cards as model, index (model.id)}
          <li class="pack-stage__cell">
            <PackCard
              {model}
              {index}
              count={cards.length}
              tabindex={-1}
              onactivate={() => undefined}
            />
          </li>
        {/each}
      </ol>
    </div>
  </div>

  <p class="pack-dialog__hint" hidden={!settled}>{i18n.t("pack.hint")}</p>

  <footer class="pack-dialog__actions">
    <button
      type="button"
      class="pack-dialog__action pack-dialog__action--primary"
      disabled={!settled}
      onclick={onanother}
    >
      {i18n.t("pack.btn.another")}
    </button>
    <button
      type="button"
      class="pack-dialog__action"
      disabled={!settled}
      onclick={oncollection}
    >
      {i18n.t("nav.catalogue")}
    </button>
  </footer>
</dialog>

<style>
  .pack-dialog {
    width: min(100%, var(--elsa-sizes-content));
    max-height: calc(100svh - 36px);
    overflow: hidden;
    padding: var(--elsa-spacing-4);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-lg);
    background: var(--elsa-colors-bg-raised);
    color: var(--elsa-colors-ink);
  }

  .pack-dialog::backdrop {
    background: var(--elsa-colors-bg);
  }

  .pack-dialog__head {
    display: flex;
    align-items: start;
    justify-content: space-between;
    gap: var(--elsa-spacing-3);
  }

  .pack-dialog__heading {
    display: grid;
    gap: var(--elsa-spacing-1);
    min-width: 0;
  }

  .pack-dialog__eyebrow {
    overflow: hidden;
    color: var(--elsa-colors-metal);
    font-size: var(--elsa-font-sizes-sm);
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .pack-dialog__title {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-font-sizes-xl);
    font-weight: var(--elsa-font-weights-regular);
  }

  .pack-dialog__close {
    display: grid;
    flex: none;
    place-items: center;
    min-width: var(--elsa-sizes-target);
    min-height: var(--elsa-sizes-target);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-xl);
  }

  .pack-dialog__close:hover {
    background: var(--elsa-colors-surface-light);
  }

  .pack-stage {
    position: relative;
    overflow: hidden;
    height: clamp(300px, 56svh, 460px);
    margin-block: var(--elsa-spacing-3);
    contain: layout paint;
    min-width: 0;
  }

  .pack-stage__count {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 1;
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-sm);
    font-variant-numeric: tabular-nums;
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
  }

  .pack-stage__world {
    transform: translate3d(var(--cam-tx, 0), var(--cam-ty, 0), 0)
      scale(var(--cam-scale, 1));
    transform-origin: 0 0;
  }

  .pack-stage__list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--elsa-spacing-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pack-stage__cell {
    display: block;
    min-width: 0;
  }

  @media (min-width: 761px) {
    .pack-stage__list {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .pack-dialog__hint {
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-md);
  }

  .pack-dialog__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--elsa-spacing-2);
    padding-block-start: var(--elsa-spacing-2);
  }

  .pack-dialog__action {
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-2) var(--elsa-spacing-5);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-md);
  }

  .pack-dialog__action--primary {
    border-color: transparent;
    background: var(--elsa-gradients-foil-pearl);
    color: var(--elsa-colors-bg);
    font-weight: var(--elsa-font-weights-semibold);
  }

  .pack-dialog__action:disabled {
    border-color: var(--elsa-colors-line);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-muted);
  }
</style>
