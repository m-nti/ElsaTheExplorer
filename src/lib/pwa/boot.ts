/**
 * Page-side PWA boot (ADR-0009 §3/§6): attach the install listeners now,
 * register the worker after first paint, then run the quiet update loop.
 *
 * The registration is a lazy `import()`/idle callback so the initial JS budget
 * and LCP are untouched. A `controllerchange` reloads only when
 * `shouldReloadNow` says the visitor confirmed that build; the first visit's
 * `clients.claim()` therefore replaces nothing.
 */
import {
  SKIP_WAITING,
  markConfirmed,
  shouldOfferUpdate,
  shouldReloadNow,
  updateCheckDue,
} from "./register";

const IDLE_FALLBACK_MS = 2_000;

/** The one build identity: `<html data-version>`, written by the build. */
export function pageBuildHash(): string {
  const hash = document.documentElement.dataset.version ?? "";
  if (hash.trim() === "") {
    throw new Error("Elsa: <html data-version> is missing — the build identity is required");
  }
  return hash;
}

export interface UpdateDeps {
  readonly buildHash: string;
  readonly session: Storage;
  readonly now: () => number;
  readonly onWaiting?: (buildHash: string) => void;
}

/**
 * Check at boot and on visibility, throttled to once per hour. The waiting
 * worker is announced through `onWaiting`; nothing is posted here.
 */
export function startUpdateLoop(registration: ServiceWorkerRegistration, deps: UpdateDeps): void {
  let lastCheckAt = 0;

  const announce = (): void => {
    if (registration.waiting !== null && shouldOfferUpdate({ waiting: true, dismissedBuild: null }, deps.buildHash)) {
      deps.onWaiting?.(deps.buildHash);
    }
  };

  const check = (kind: "boot" | "visible"): void => {
    const now = deps.now();
    if (!updateCheckDue(kind, now, lastCheckAt)) return;
    lastCheckAt = now;
    void registration.update().catch(() => undefined);
  };

  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    if (installing === null) return;
    installing.addEventListener("statechange", () => {
      if (installing.state === "installed" && navigator.serviceWorker.controller !== null) announce();
    });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check("visible");
  });

  announce();
  check("boot");
}

/** Mark the build confirmed **before** the worker is allowed to activate. */
export function confirmUpdate(
  registration: ServiceWorkerRegistration,
  deps: { readonly session: Storage },
): void {
  markConfirmed(pageBuildHash(), deps.session);
  registration.waiting?.postMessage({ type: SKIP_WAITING });
}

/** The first-visit `clients.claim()` reports a change but reloads nothing. */
export function onControllerChange(
  win: Window,
  deps: { readonly session: Storage },
): void {
  win.navigator.serviceWorker?.addEventListener("controllerchange", () => {
    if (shouldReloadNow(pageBuildHash(), deps.session)) win.location.reload();
  });
}

interface DeferredWindow extends Window {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
}

export function bootPwa(win: Window = window): void {
  if (!("serviceWorker" in win.navigator)) return;

  onControllerChange(win, { session: win.sessionStorage });

  const start = (): void => {
    void win.navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        startUpdateLoop(registration, {
          buildHash: pageBuildHash(),
          session: win.sessionStorage,
          now: () => Date.now(),
        });
      })
      .catch(() => {
        // No worker support in this mode: the app stays online-only, silently.
      });
  };

  const deferred = win as DeferredWindow;
  if (typeof deferred.requestIdleCallback === "function") {
    deferred.requestIdleCallback(start, { timeout: IDLE_FALLBACK_MS });
    return;
  }
  win.setTimeout(start, 0);
}
