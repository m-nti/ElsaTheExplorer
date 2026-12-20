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

/** The waiting worker's own build hash; the page's is only a fallback. */
function waitingBuildHash(
  registration: ServiceWorkerRegistration,
  fallback: string,
): Promise<string> {
  const waiting = registration.waiting;
  if (waiting === null) return Promise.resolve(fallback);
  return new Promise<string>((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(fallback), 1_000);
    channel.port1.onmessage = (event: MessageEvent) => {
      clearTimeout(timer);
      const value = (event.data as { buildHash?: unknown } | null)?.buildHash;
      resolve(typeof value === "string" && value.length > 0 ? value : fallback);
    };
    waiting.postMessage({ type: "GET_VERSION" }, [channel.port2]);
  });
}

/**
 * Check at boot and on visibility, throttled to once per hour. The waiting
 * worker is announced through `onWaiting`; nothing is posted here.
 */
export function startUpdateLoop(registration: ServiceWorkerRegistration, deps: UpdateDeps): void {
  let lastCheckAt = 0;

  const announce = (): void => {
    if (registration.waiting === null) return;
    void waitingBuildHash(registration, deps.buildHash).then((buildHash) => {
      deps.onWaiting?.(buildHash);
    });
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
  // Only this document's own build may be marked: the controllerchange that
  // follows is observed by this document, and marking the waiting build would
  // let a later unconfirmed change replace the new document without a gesture.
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

interface IdleCapable {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
}

const bootedWindows = new WeakSet<Window>();

export function bootPwa(
  win: Window = window,
  onWaiting?: (buildHash: string) => void,
): void {
  if (!("serviceWorker" in win.navigator)) return;
  if (bootedWindows.has(win)) return;
  bootedWindows.add(win);

  onControllerChange(win, { session: win.sessionStorage });

  const start = (): void => {
    void win.navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((registration) => {
        startUpdateLoop(registration, {
          buildHash: pageBuildHash(),
          session: win.sessionStorage,
          now: () => Date.now(),
          ...(onWaiting === undefined ? {} : { onWaiting }),
        });
      })
      .catch(() => {
        // No worker support in this mode: the app stays online-only, silently.
      });
  };

  const deferred = win as unknown as IdleCapable & {
    requestAnimationFrame?: (callback: FrameRequestCallback) => number;
  };
  const scheduleIdle = (): void => {
    if (typeof deferred.requestIdleCallback === "function") {
      deferred.requestIdleCallback(start, { timeout: IDLE_FALLBACK_MS });
      return;
    }
    win.setTimeout(start, 0);
  };

  // The first idle callback can run before the page's LCP paint is committed.
  // Wait for the browser to deliver an LCP entry, then one paint frame, before
  // asking for idle; the 2 s fallback covers a hidden tab or no LCP support.
  let observer: PerformanceObserver | null = null;
  let fallback = 0;
  let scheduled = false;
  const afterPaint = (): void => {
    if (scheduled) return;
    scheduled = true;
    observer?.disconnect();
    if (fallback !== 0) win.clearTimeout(fallback);
    if (typeof deferred.requestAnimationFrame === "function") {
      deferred.requestAnimationFrame(() => scheduleIdle());
      return;
    }
    scheduleIdle();
  };

  const Observer = (win as unknown as { PerformanceObserver?: typeof PerformanceObserver })
    .PerformanceObserver;
  if (typeof Observer === "function") {
    try {
      const created = new Observer((list) => {
        if (list.getEntries().length > 0) afterPaint();
      });
      created.observe({ type: "largest-contentful-paint", buffered: true });
      observer = created;
    } catch {
      observer = null;
    }
  }
  fallback = win.setTimeout(afterPaint, IDLE_FALLBACK_MS);
}
