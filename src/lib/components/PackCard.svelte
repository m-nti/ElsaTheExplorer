<script lang="ts">
  import CardFace from "$lib/components/CardFace.svelte";
  import { packCardLabel } from "$lib/domain/pack-copy";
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
</script>

<!--
  A real `<button>` around the B2 face: the whole plate is the 44 px+ target,
  Enter/Space work natively, and the focus ring sits on the button, not the
  face. The button must not add a box: no width, padding or border of its own.
-->
<button
  type="button"
  class="pack-card"
  data-focus-id={model.id}
  {tabindex}
  aria-label={packCardLabel(index, count, model, i18n.locale)}
  onclick={(event) => onactivate(model, event.currentTarget)}
>
  <CardFace {model} nameAs="span" />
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

  .pack-card:focus-visible {
    border-radius: var(--elsa-radii-md);
    outline: var(--elsa-border-widths-focus) solid var(--elsa-colors-accent);
    outline-offset: var(--elsa-border-widths-focus);
  }
</style>
