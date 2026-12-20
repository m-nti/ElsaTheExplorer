/**
 * Share payload, deep-link URL and the three-layer fallback (copy-deck §5, #17).
 *
 * Order: the native sheet, then the async clipboard, then a legacy textarea
 * copy. A cancelled share (`AbortError`) is **not** a failure and announces
 * nothing; failure speaks once while the visible status line stays plain.
 *
 * The clipboard text is the URL — the sheet's title/text are for the sheet.
 * Every global is guarded so the node project can import this module.
 */
import type { CardFaceModel } from "./card";
import type { Locale } from "$lib/stores/dictionary";
import { DICTIONARIES, formatMessage } from "$lib/stores/dictionary";

export interface SharePayload {
  readonly title: string;
  readonly text: string;
  readonly url: string;
}

export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

export type ShareMessageKey = "card.share.shared" | "card.share.copied" | "card.share.error" | null;

export interface ShareDeps {
  readonly share?: ((data: SharePayload) => Promise<void>) | undefined;
  readonly clipboard?: { readonly writeText: (text: string) => Promise<void> } | undefined;
  readonly legacyCopy?: ((text: string) => boolean) | undefined;
}

function render(locale: Locale, key: "card.share.title" | "card.share.text", name: string): string {
  return formatMessage(DICTIONARIES[locale][key], { name });
}

/**
 * The shared link: this page's URL with `photo` and `lang` patched. The hash is
 * never rewritten — a deep link may carry the room anchor.
 */
export function shareUrl(href: string, id: string, locale: Locale): string {
  const url = new URL(href);
  url.searchParams.set("photo", id);
  url.searchParams.set("lang", locale);
  return url.toString();
}

export function sharePayload(model: CardFaceModel, href: string, locale: Locale): SharePayload {
  return {
    title: render(locale, "card.share.title", model.name),
    text: render(locale, "card.share.text", model.name),
    url: shareUrl(href, model.id, locale),
  };
}

export function shareMessageKey(outcome: ShareOutcome): ShareMessageKey {
  switch (outcome) {
    case "shared":
      return "card.share.shared";
    case "copied":
      return "card.share.copied";
    case "failed":
      return "card.share.error";
    case "cancelled":
      return null;
  }
}

function isAbort(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const name = (error as { name?: unknown }).name;
  const message = (error as { message?: unknown }).message;
  return (
    name === "AbortError" ||
    (typeof message === "string" && message.includes("AbortError"))
  );
}

/** The legacy path: a hidden textarea, selected and copied. Nothing until called. */
function legacyTextareaCopy(text: string): boolean {
  if (typeof document === "undefined") return false;
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  try {
    area.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

function defaultDeps(): ShareDeps {
  if (typeof navigator === "undefined") {
    return { legacyCopy: legacyTextareaCopy };
  }
  const nav = navigator as Navigator & {
    share?: (data: SharePayload) => Promise<void>;
    clipboard?: { writeText?: (text: string) => Promise<void> };
  };
  const writeText = nav.clipboard?.writeText;
  return {
    share: typeof nav.share === "function" ? (data) => nav.share!(data) : undefined,
    clipboard:
      nav.clipboard !== undefined && typeof writeText === "function"
        ? { writeText: (text) => writeText.call(nav.clipboard, text) }
        : undefined,
    legacyCopy: legacyTextareaCopy,
  };
}

/** Run the ladder; an explicit `undefined` dep disables that layer. */
export async function shareWith(payload: SharePayload, deps: ShareDeps = {}): Promise<ShareOutcome> {
  const resolved: ShareDeps = { ...defaultDeps(), ...deps };

  if (resolved.share !== undefined) {
    try {
      await resolved.share(payload);
      return "shared";
    } catch (error) {
      if (isAbort(error)) return "cancelled";
      // Any other sheet failure falls through to the clipboard.
    }
  }

  if (resolved.clipboard !== undefined) {
    try {
      await resolved.clipboard.writeText(payload.url);
      return "copied";
    } catch {
      // Fall through to the legacy path.
    }
  }

  if (resolved.legacyCopy !== undefined && resolved.legacyCopy(payload.url)) {
    return "copied";
  }

  return "failed";
}
