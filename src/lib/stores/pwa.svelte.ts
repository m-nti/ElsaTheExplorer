/**
 * The PWA surface state (ADR-0009 §7/§8): offline badge, waiting build, install
 * offer. Decisions live in `install.ts` and `register.ts`; this store only turns
 * browser events into the three states `PwaStatus.svelte` renders.
 */
import { announcer } from "$lib/a11y/announcer.svelte";
import { isStandaloneDisplay } from "$lib/a11y/motion.svelte";
import { bootPwa, confirmUpdate } from "$lib/pwa/boot";
import {
  InstallStore,
  shouldOfferInstall,
  shouldOfferIosSheet,
} from "$lib/pwa/install";
import { dismissedBuild, dismissBuild } from "$lib/pwa/register";
import { i18n } from "$lib/stores/i18n.svelte";

export interface OfflineState {
  readonly kind: "warm" | "stale";
  readonly generatedAt: string;
  readonly ageHours: number;
}

export type InstallKind = "prompt" | "ios" | null;

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export class PwaStore {
  offline = $state<OfflineState | null>(null);
  updateBuild = $state<string | null>(null);
  installKind = $state<InstallKind>(null);

  #booted = false;
  #prompt: BeforeInstallPromptEvent | null = null;
  #install: InstallStore | null = null;
  #standalone = false;
  #ios = false;

  boot(): void {
    if (this.#booted || typeof window === "undefined") return;
    this.#booted = true;

    this.#install = new InstallStore({
      storage: window.localStorage,
      session: window.sessionStorage,
    });
    this.#standalone =
      isStandaloneDisplay() ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    this.#ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

    this.#install.visit();
    this.#refreshInstall();

    // QA seam, like `?slice=1` and `?binder=fixture`: seed the offline badge for
    // the accessibility and offline-copy suites before the manifest loader runs.
    const seeded = /[?&]pwa=([^&]*)/.exec(window.location.search)?.[1] ?? null;
    if (seeded === "offline" || seeded === "offline-stale") {
      this.noteManifest({
        source: "snapshot",
        generatedAt: "2026-12-06T10:00:00.000Z",
        ageHours: seeded === "offline-stale" ? 30 : 2,
      });
    }

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      this.#prompt = event as BeforeInstallPromptEvent;
      this.#refreshInstall();
    });
    window.addEventListener("appinstalled", () => {
      this.#prompt = null;
      this.installKind = null;
    });

    bootPwa(window, (buildHash) => this.#offerUpdate(buildHash));
  }

  /** The manifest loader's two writers (wired in the offline-copy slice). */
  noteManifest(input: { source: "network" | "snapshot"; generatedAt: string; ageHours: number }): void {
    if (input.source === "network") {
      this.offline = null;
      return;
    }
    this.offline = {
      kind: input.ageHours > 24 ? "stale" : "warm",
      generatedAt: input.generatedAt,
      ageHours: input.ageHours,
    };
  }

  noteOffline(): void {
    // Shell-cold has its own copy in the offline-copy slice; there is no
    // snapshot to date, so no badge is shown here.
    if (this.offline === null) this.offline = null;
  }

  async install(): Promise<void> {
    const prompt = this.#prompt;
    if (prompt === null) return;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    this.#prompt = null;
    if (choice.outcome === "dismissed") this.#install?.dismiss();
    this.installKind = null;
  }

  dismissInstall(): void {
    this.#install?.dismiss();
    this.#prompt = null;
    this.installKind = null;
  }

  acknowledgeIos(): void {
    this.#install?.markIosShown();
    // The sheet is at most once ever: acknowledging it retires the row too.
    this.#refreshInstall();
  }

  dismissUpdate(): void {
    const build = this.updateBuild;
    if (build === null) return;
    dismissBuild(window.localStorage, build);
    this.updateBuild = null;
  }

  async reloadUpdate(): Promise<void> {
    const registration = await window.navigator.serviceWorker.getRegistration();
    if (registration === undefined || registration.waiting === null) return;
    confirmUpdate(registration, { session: window.sessionStorage });
  }

  #offerUpdate(buildHash: string): void {
    if (dismissedBuild(window.localStorage) === buildHash) return;
    if (this.updateBuild === buildHash) return;
    this.updateBuild = buildHash;
    announcer.say(i18n.t("update.ready"));
  }

  #refreshInstall(): void {
    const install = this.#install;
    if (install === null) return;
    const facts = install.facts({
      standalone: this.#standalone,
      hasPrompt: this.#prompt !== null,
      ios: this.#ios,
    });
    if (this.#ios) {
      // iOS has no prompt event: the row exists only to open the once-only sheet.
      this.installKind = shouldOfferIosSheet(facts) ? "ios" : null;
      return;
    }
    this.installKind = shouldOfferInstall(facts) ? "prompt" : null;
  }
}

export const pwa = new PwaStore();
