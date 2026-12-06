/**
 * The web app manifest — written by `vite-plugin-pwa` to
 * `dist/manifest.webmanifest` (ADR-0009 §1/§3).
 *
 * Colours come from the one palette token, so the dark parlour never flashes a
 * white splash at launch and the contrast gate covers the install surface.
 * `src/sw/` must never import this file: it would bundle the token module into
 * the 25 KiB worker.
 */
import { palette } from "@tokens";

export interface ManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: "image/png";
  readonly purpose?: "any" | "maskable";
}

export const MANIFEST_ICONS: readonly ManifestIcon[] = [
  { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

/** An HTML `<link rel="apple-touch-icon">` in `index.html`, not a manifest icon. */
export const APPLE_TOUCH_ICON = "/icons/apple-touch-icon-180.png";

export const MANIFEST = {
  id: "/",
  name: "Elsa the Explorer",
  short_name: "Elsa",
  description:
    "Ein Kartenarchiv für eine sehr wichtige Hündin: Pack öffnen, vier Karten lesen, die Sammlung füllen.",
  start_url: "/",
  scope: "/",
  display: "standalone",
  lang: "de",
  dir: "ltr",
  background_color: palette.bg,
  theme_color: palette.bg,
  icons: MANIFEST_ICONS,
  launch_handler: { client_mode: "navigate-existing" },
} as const;
