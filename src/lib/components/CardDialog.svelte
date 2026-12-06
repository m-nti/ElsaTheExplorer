<script lang="ts">
  import CardFace from "$lib/components/CardFace.svelte";
  import { announcer } from "$lib/a11y/announcer.svelte";
  import { detail } from "$lib/stores/detail.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";

  let dialog = $state<HTMLDialogElement | null>(null);
  const model = $derived(detail.view);
  const open = $derived(detail.isOpen);
  const titleId = $derived(model ? `card-title-${model.id}` : undefined);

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
    };
    node.addEventListener("close", handleClose);
    return () => node.removeEventListener("close", handleClose);
  });
</script>

<dialog
  class="card-dialog"
  bind:this={dialog}
  aria-labelledby={titleId}
  data-card-id={detail.model?.id}
  tabindex="-1"
  onclick={(event) => {
    // Backdrop dismissal (interaction-patterns "Card lightbox — dismiss"):
    // only a click whose target is the dialog itself, never its content.
    if (event.target === dialog) dialog?.close();
  }}
>
  {#if model}
    <div class="card-dialog__bar">
      <button
        type="button"
        class="card-dialog__close"
        aria-label={i18n.t("nav.close.card")}
        onclick={() => dialog?.close()}
      >
        ✕
      </button>
    </div>
    <CardFace
      model={model}
      face={detail.face}
      flippable
      tiltStep={detail.tiltSteps}
      onflip={() => detail.flip()}
      onnavigate={(delta) => detail.step(delta)}
    />
  {/if}
</dialog>

<style>
  .card-dialog {
    width: min(100%, var(--elsa-sizes-card-max));
    max-width: var(--elsa-sizes-card-max);
    padding: var(--elsa-spacing-3);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line);
    border-radius: var(--elsa-radii-lg);
    background: var(--elsa-colors-bg-raised);
    color: var(--elsa-colors-ink);
  }

  .card-dialog::backdrop {
    background: var(--elsa-colors-bg);
  }

  .card-dialog__bar {
    display: flex;
    justify-content: flex-end;
    padding-bottom: var(--elsa-spacing-2);
  }

  .card-dialog__close {
    display: grid;
    place-items: center;
    min-width: var(--elsa-spacing-7);
    min-height: var(--elsa-spacing-7);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-line-strong);
    border-radius: var(--elsa-radii-pill);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-size: var(--elsa-font-sizes-lg);
  }

  .card-dialog__close:hover {
    background: var(--elsa-colors-surface-light);
  }
</style>
