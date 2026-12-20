<script lang="ts">
  import CardFace from "$lib/components/CardFace.svelte";
  import { announcer } from "$lib/a11y/announcer.svelte";
  import { motion } from "$lib/a11y/motion.svelte";
  import { detail } from "$lib/stores/detail.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";

  let dialog = $state<HTMLDialogElement | null>(null);
  let barHeight = $state(0);
  let chromeHeight = $state(0);
  let fading = $state(false);
  /** "Noch ein Pack" closes this dialog first, then asks for the new accession. */
  let requestPackOnClose = false;

  const model = $derived(detail.view);
  const open = $derived(detail.isOpen);
  const hasCards = $derived(detail.cards.length > 1);
  const chrome = $derived(
    `calc(${barHeight + chromeHeight}px + 2 * var(--elsa-spacing-3))`,
  );

  /** ADR-0010 §3: the dialog itself takes focus, so its name is read first. */
  $effect(() => {
    const node = dialog;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      // The live regions must live inside the topmost dialog while it is open
      // (ADR-0010 §1), or a modal makes them inert to assistive technology.
      announcer.follow(node);
      node.focus();
    } else if (!open && node.open) {
      node.close();
    }
  });

  $effect(() => {
    const node = dialog;
    if (!node) return;
    const handleClose = () => {
      // Return the regions before the store restores focus; the close event is
      // the last moment the dialog is still the layer that owns them.
      announcer.release(node);
      detail.closed();
      if (requestPackOnClose) {
        requestPackOnClose = false;
        window.dispatchEvent(
          new CustomEvent("pack:open-request", { detail: { source: "lightbox" } }),
        );
      }
    };
    node.addEventListener("close", handleClose);
    return () => node.removeEventListener("close", handleClose);
  });

  function anotherPack(): void {
    requestPackOnClose = true;
    if (dialog?.open) dialog.close();
  }

  /**
   * A step swaps the card's model in place (no `{#key}`), so no node is
   * destroyed and focus cannot fall to `<body>`. The slot restarts a short
   * opacity fade; under reduced motion the swap is instant.
   */
  $effect(() => {
    const id = detail.model?.id;
    if (id === undefined) return;
    if (motion.reduce) return;
    fading = false;
    const frame = requestAnimationFrame(() => {
      fading = true;
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<dialog
  class="card-dialog"
  bind:this={dialog}
  aria-labelledby="card-dialog-title"
  data-card-id={detail.model?.id}
  tabindex="-1"
  style:--dialog-chrome={chrome}
  onclick={(event) => {
    // Backdrop dismissal (interaction-patterns "Card lightbox — dismiss"):
    // only a click whose target is the dialog itself, never its content.
    if (event.target === dialog) dialog?.close();
  }}
>
  {#if model}
    <p id="card-dialog-title" class="sr-only">{detail.ariaLabel()}</p>

    <div class="card-dialog__bar" bind:clientHeight={barHeight}>
      <button
        type="button"
        class="card-dialog__close"
        aria-label={i18n.t("nav.close.card")}
        onclick={() => dialog?.close()}
      >
        ✕
      </button>
    </div>

    <div class="card-dialog__stage">
      {#if hasCards}
        <button
          type="button"
          class="card-dialog__chevron"
          aria-label={i18n.t("nav.card.prev")}
          onclick={() => detail.step(-1)}
        >
          ‹
        </button>
      {/if}

      <div class="card-dialog__slot" class:card-dialog__slot--enter={fading}>
        <span class="card-dialog__halo" aria-hidden="true"></span>
        <div class="card-dialog__card">
          <CardFace
            model={model}
            face={detail.face}
            flippable
            tiltStep={detail.tiltSteps}
            onflip={() => detail.flip()}
            onnavigate={(delta) => detail.step(delta)}
          />
        </div>
        <span class="card-dialog__ground-shadow" aria-hidden="true"></span>
      </div>

      {#if hasCards}
        <button
          type="button"
          class="card-dialog__chevron"
          aria-label={i18n.t("nav.card.next")}
          onclick={() => detail.step(1)}
        >
          ›
        </button>
      {/if}
    </div>

    <div class="card-dialog__chrome" bind:clientHeight={chromeHeight}>
      <div class="card-dialog__actions">
        <button
          type="button"
          id="open-another"
          class="card-dialog__action card-dialog__action--primary"
          onclick={anotherPack}
        >
          {i18n.t("pack.btn.another")}
        </button>
        {#if detail.download}
          <a
            class="card-dialog__action"
            href={detail.download.url}
            download={detail.download.filename}
          >
            {i18n.t("card.btn.save")}
          </a>
        {/if}
        <button
          type="button"
          class="card-dialog__action"
          disabled={detail.sharing}
          onclick={() => detail.share()}
        >
          {i18n.t("card.btn.share")}
        </button>
      </div>
      <!-- The visible status keeps no live semantics; #live-status speaks (ADR-0010 §2). -->
      <p id="share-status" class="card-dialog__status">{detail.status}</p>
      <p id="card-hint" class="card-dialog__hint">{i18n.t("card.flip.hint")}</p>
    </div>
  {/if}
</dialog>

<style>
  .card-dialog {
    display: grid;
    /* Panda's preflight zeroes `margin`, which otherwise leaves the modal at
       the top-left instead of the UA's `dialog:modal { margin: auto }`. */
    margin: auto;
    width: min(
      100%,
      calc(var(--elsa-sizes-card-max) + 2 * var(--elsa-sizes-target) + 2 * var(--elsa-spacing-3))
    );
    max-width: calc(
      var(--elsa-sizes-card-max) + 2 * var(--elsa-sizes-target) + 2 * var(--elsa-spacing-3)
    );
    max-height: 100svh;
    overflow: hidden;
    padding: var(--elsa-spacing-3);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-lg);
    background: var(--elsa-colors-bg-raised);
    color: var(--elsa-colors-ink);
  }

  .card-dialog::backdrop {
    background: var(--elsa-colors-scrim);
    backdrop-filter: blur(var(--elsa-blurs-veil));
  }

  .card-dialog__bar {
    display: flex;
    justify-content: flex-end;
    padding-bottom: var(--elsa-spacing-2);
  }

  .card-dialog__close {
    display: grid;
    place-items: center;
    min-width: var(--elsa-sizes-target);
    min-height: var(--elsa-sizes-target);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-lg);
  }

  .card-dialog__close:hover {
    background: var(--elsa-colors-surface-light);
  }

  .card-dialog__stage {
    display: grid;
    grid-template-columns: var(--elsa-sizes-target) minmax(0, 1fr) var(--elsa-sizes-target);
    align-items: center;
    gap: var(--elsa-spacing-2);
    min-height: 0;
  }

  .card-dialog__chevron {
    display: grid;
    place-items: center;
    width: var(--elsa-sizes-target);
    height: var(--elsa-sizes-target);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-lg);
  }

  .card-dialog__chevron:hover {
    background: var(--elsa-colors-surface-light);
  }

  /*
   * L1: the slot owns the fit, the chrome is measured. `--dialog-chrome` is the
   * two `bind:clientHeight` readings plus the dialog's own padding, so the card
   * is exactly as tall as the room left for it. No magic constant.
   */
  .card-dialog__slot {
    position: relative;
    isolation: isolate;
    justify-self: center;
    width: min(340px, 38vw, calc((100svh - var(--dialog-chrome)) * 0.70));
  }

  /*
   * Round 1 dressing (card-detail §5.3 C, §5.5): the halo is the light source
   * behind the plate and the ground shadow anchors it to the room. Both are
   * decorative, token-only and carry no motion (so reduced motion is static).
   */
  .card-dialog__halo,
  .card-dialog__ground-shadow {
    position: absolute;
    z-index: 0;
    pointer-events: none;
  }

  .card-dialog__halo {
    inset: calc(-1 * var(--elsa-spacing-5));
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-gradients-halo);
    filter: blur(var(--elsa-blurs-halo));
    opacity: var(--elsa-card-halo-opacity);
  }

  .card-dialog__ground-shadow {
    right: var(--elsa-spacing-6);
    bottom: calc(-1 * var(--elsa-spacing-4));
    left: var(--elsa-spacing-6);
    height: var(--elsa-spacing-5);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-gradients-ground-shadow);
    filter: blur(var(--elsa-spacing-3));
    opacity: var(--elsa-card-ground-opacity);
  }

  .card-dialog__card {
    position: relative;
    z-index: 1;
  }

  .card-dialog__slot--enter {
    animation: card-slot-in var(--elsa-dur-fade) var(--elsa-ease-out);
  }

  @keyframes card-slot-in {
    from {
      opacity: 0;
    }
  }

  .card-dialog__chrome {
    display: grid;
    gap: var(--elsa-spacing-2);
    padding-top: var(--elsa-spacing-3);
  }

  .card-dialog__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--elsa-spacing-2);
  }

  .card-dialog__action {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--elsa-sizes-target);
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-2) var(--elsa-spacing-4);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-md);
    text-decoration: none;
  }

  .card-dialog__action:hover {
    background: var(--elsa-colors-surface-light);
  }

  .card-dialog__action--primary {
    border-color: transparent;
    background: var(--elsa-gradients-foil-pearl);
    color: var(--elsa-colors-bg);
    font-weight: var(--elsa-font-weights-semibold);
  }

  .card-dialog__action--primary:hover {
    background: var(--elsa-colors-accent-bright);
  }

  .card-dialog__action:disabled {
    border-style: dashed;
    color: var(--elsa-colors-muted);
  }

  .card-dialog__status,
  .card-dialog__hint {
    margin: 0;
    color: var(--elsa-colors-muted);
    font-size: var(--elsa-font-sizes-sm);
    text-align: center;
  }

  /* Reserve the tallest status so a share result never shifts the room. */
  .card-dialog__status {
    min-height: var(--elsa-spacing-8);
  }

  @media (max-width: 1120px) {
    .card-dialog__slot {
      width: min(340px, 100%, calc((100svh - var(--dialog-chrome)) * 0.70));
    }
  }

  @media (max-height: 380px) {
    .card-dialog__hint {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .card-dialog__slot--enter {
      animation: none;
    }

    .card-dialog__halo,
    .card-dialog__ground-shadow {
      animation: none;
      transition: none;
    }
  }
</style>
