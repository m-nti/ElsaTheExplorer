<script lang="ts">
  import CardFace from "$lib/components/CardFace.svelte";
  import { packCardAction } from "$lib/domain/pack-copy";
  import type { CardFaceModel } from "$lib/domain/card";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    readonly model: CardFaceModel;
    readonly index: number;
    readonly count: number;
    /** Roving model: exactly one settled card is the tab stop. */
    readonly tabindex: 0 | -1;
    readonly onactivate: (model: CardFaceModel, origin: HTMLElement) => void;
  }

  let { model, index, count, tabindex, onactivate }: Props = $props();

  const actionId = $derived(`pack-action-${model.id}`);
  const faceId = $derived(`card-face-${model.id}`);
</script>

<!--
  A real `<button>` around the B2 face: the whole plate is the 44 px+ target,
  Enter/Space work natively, and the focus ring sits on the button, not the
  face. The button must not add a box: no width, padding or border of its own.

  The accessible name is the action plus the visible plate (`aria-labelledby`),
  so the label-in-name rule holds for every visible line — the old concise
  `aria-label` disagreed with the plate and failed WCAG 2.5.3.
-->
<button
  type="button"
  class="pack-card"
  data-focus-id={model.id}
  {tabindex}
  aria-labelledby={`${actionId} ${faceId}`}
  onclick={(event) => onactivate(model, event.currentTarget)}
>
  <span class="pack-card__action" id={actionId}>
    {packCardAction(index, count, i18n.locale)}
  </span>
  <CardFace {model} nameAs="span" compact />
</button>

<style>
  .pack-card {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: inherit;
    cursor: pointer;
  }

  .pack-card__action {
    position: absolute;
    width: var(--elsa-border-widths-hairline);
    height: var(--elsa-border-widths-hairline);
    padding: 0;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }

  .pack-card:focus-visible {
    border-radius: var(--elsa-radii-md);
    outline: var(--elsa-border-widths-focus) solid var(--elsa-colors-accent);
    outline-offset: var(--elsa-border-widths-focus);
  }
</style>
