<script lang="ts">
  /**
   * The PWA surfaces (ADR-0009 Â§7/Â§8): three reserved rows and one iOS sheet.
   *
   * Nothing is rendered conditionally into a row that did not exist: every row
   * is mounted empty at first paint, so an offer appearing on visit 2 cannot
   * shift the page. The sheet opens only from a gesture on the install row and
   * returns focus to it on close.
   */
  import type { InstallKind, OfflineState } from "$lib/stores/pwa.svelte";
  import { i18n } from "$lib/stores/i18n.svelte";

  interface Props {
    offline: OfflineState | null;
    updateBuild: string | null;
    installKind: InstallKind;
    onReload(): void;
    onDismissUpdate(): void;
    onInstall(): void;
    onDismissInstall(): void;
    onIosAcknowledge(): void;
  }

  let {
    offline,
    updateBuild,
    installKind,
    onReload,
    onDismissUpdate,
    onInstall,
    onDismissInstall,
    onIosAcknowledge,
  }: Props = $props();

  let sheet = $state<HTMLDialogElement | null>(null);
  let installRow = $state<HTMLParagraphElement | null>(null);

  const dateFormat = $derived(i18n.locale === "de" ? "de-DE" : "en-GB");

  function formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(dateFormat, { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function activateInstall(): void {
    if (installKind === "ios") {
      sheet?.showModal();
      return;
    }
    onInstall();
  }

  function closeSheet(): void {
    sheet?.close();
    onIosAcknowledge();
    // Acknowledging retires the row, so the opener unmounts; return focus to
    // the always-mounted reserved row instead of a removed control.
    installRow?.focus();
  }

  function handleCancel(event: Event): void {
    event.preventDefault();
    closeSheet();
  }
</script>

<div class="pwa">
  <p class="pwa__row" data-pwa-row="badge">
    {#if offline}
      <span class="pwa__badge">{i18n.t("state.offline.badge")}</span>
      <span class="pwa__note">
        {#if offline.kind === "stale"}
          {i18n.format("state.offline.age", {
            date: formatDate(offline.generatedAt),
            hours: String(Math.max(0, Math.round(offline.ageHours))),
          })}
        {:else}
          {i18n.format("state.offline.date", { date: formatDate(offline.generatedAt) })}
        {/if}
      </span>
    {/if}
  </p>

  <p class="pwa__row" data-pwa-row="update">
    {#if updateBuild}
      <span class="pwa__note">{i18n.t("update.ready")}</span>
      <button class="pwa__action" type="button" onclick={onReload}>
        {i18n.t("update.reload")}
      </button>
      <button class="pwa__action" type="button" onclick={onDismissUpdate}>
        {i18n.t("update.dismiss")}
      </button>
    {/if}
  </p>

  <p class="pwa__row" data-pwa-row="install" tabindex="-1" bind:this={installRow}>
    {#if installKind}
      <button class="pwa__action" type="button" onclick={activateInstall}>
        {installKind === "ios" ? i18n.t("install.ios.title") : i18n.t("install.cta")}
      </button>
      <button class="pwa__action" type="button" onclick={onDismissInstall}>
        {i18n.t("install.dismiss")}
      </button>
    {/if}
  </p>
</div>

<dialog
  class="pwa__sheet"
  bind:this={sheet}
  aria-labelledby="pwa-ios-title"
  oncancel={handleCancel}
>
  <h2 id="pwa-ios-title">{i18n.t("install.ios.title")}</h2>
  <p>{i18n.t("install.ios.body")}</p>
  <button class="pwa__action" type="button" onclick={closeSheet}>
    {i18n.t("install.ios.close")}
  </button>
</dialog>

<style>
  .pwa {
    display: grid;
    width: 100%;
    color: var(--elsa-colors-muted);
    font-family: var(--elsa-fonts-body);
    font-size: var(--elsa-font-sizes-md);
  }

  .pwa__row {
    display: flex;
    align-items: center;
    gap: var(--elsa-spacing-3);
    min-height: var(--elsa-sizes-target);
    margin: 0;
    flex-wrap: wrap;
  }

  .pwa__badge {
    color: var(--elsa-colors-ink);
    font-weight: var(--elsa-font-weights-semibold);
  }

  .pwa__note {
    color: var(--elsa-colors-muted);
  }

  .pwa__action {
    display: inline-flex;
    align-items: center;
    min-height: var(--elsa-sizes-target);
    padding: var(--elsa-spacing-1) var(--elsa-spacing-3);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-muted);
    border-radius: var(--elsa-radii-pill);
    background: transparent;
    color: var(--elsa-colors-ink);
    font: inherit;
    cursor: pointer;
  }

  .pwa__sheet {
    padding: var(--elsa-spacing-5);
    border: var(--elsa-border-widths-hairline) solid var(--elsa-colors-muted);
    border-radius: var(--elsa-radii-lg);
    background: var(--elsa-colors-surface);
    color: var(--elsa-colors-ink);
    font-family: var(--elsa-fonts-body);
  }
</style>
