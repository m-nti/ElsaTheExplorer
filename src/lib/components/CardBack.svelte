<script lang="ts">
  interface Props {
    /** The printed edition line; the face may omit it on older cards. */
    edition?: string;
  }

  let { edition = "" }: Props = $props();
</script>

<!--
  The card's reverse. Decoration only (R10): the exhibit's accessible name
  announces the face, so this surface is `aria-hidden` and carries no state.
-->
<div class="card-back" aria-hidden="true">
  <span class="card-back__edition">{edition}</span>
  <span class="card-back__brand">Elsa the Explorer</span>
  <span class="card-back__rosette">✦</span>
</div>

<style>
  .card-back {
    display: grid;
    place-items: center;
    gap: var(--elsa-card-space-2);
    width: 100%;
    height: 100%;
    padding: var(--elsa-card-space-3);
    border-radius: inherit;
    background: var(--elsa-gradients-plate-header);
    color: var(--elsa-colors-print-line);
    text-align: center;
  }

  .card-back__edition {
    font-size: var(--elsa-card-text-sm);
    letter-spacing: var(--elsa-letter-spacings-eyebrow);
    text-transform: uppercase;
  }

  .card-back__brand {
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-print);
    font-size: var(--elsa-card-text-xl);
    letter-spacing: var(--elsa-letter-spacings-display);
  }

  .card-back__rosette {
    color: var(--elsa-colors-metal);
    font-size: var(--elsa-card-text-xl);
  }
</style>
