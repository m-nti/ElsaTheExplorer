/**
 * U-PWA-10: the manifest's identity and its two colours.
 *
 * `theme_color`/`background_color` are read from the palette token, never
 * retyped: a palette change must move the install splash with it. The apple
 * touch icon is an HTML `<link>`, not a manifest icon, so it is checked here as
 * a value and in `index.html` by the build test.
 */
import { describe, expect, it } from "vitest";
import { palette } from "@tokens";
import { APPLE_TOUCH_ICON, MANIFEST, MANIFEST_ICONS } from "$lib/pwa/web-manifest";

describe("web app manifest", () => {
  it("takes both colours from the one palette value, not a retyped literal", () => {
    expect(MANIFEST.theme_color).toBe(palette.bg);
    expect(MANIFEST.background_color).toBe(palette.bg);
    expect(palette.bg).toBe("#111017");
  });

  it("declares the install contract", () => {
    expect(MANIFEST).toMatchObject({
      name: "Elsa the Explorer",
      short_name: "Elsa",
      id: "/",
      start_url: "/",
      scope: "/",
      display: "standalone",
      lang: "de",
      dir: "ltr",
    });
    expect(MANIFEST.launch_handler).toEqual({ client_mode: "navigate-existing" });
    expect(MANIFEST).not.toHaveProperty("prefer_related_applications");
  });

  it("ships three manifest icons and a separate apple-touch link target", () => {
    expect(MANIFEST_ICONS.map((icon) => `${icon.sizes}:${icon.purpose ?? "any"}`)).toEqual([
      "192x192:any",
      "512x512:any",
      "512x512:maskable",
    ]);
    expect(MANIFEST_ICONS).toHaveLength(3);
    expect(APPLE_TOUCH_ICON).toBe("/icons/apple-touch-icon-180.png");
    expect(MANIFEST.icons).toBe(MANIFEST_ICONS);
  });

  it("every icon is a local PNG at the scope root", () => {
    for (const icon of MANIFEST_ICONS) {
      expect(icon.src).toMatch(/^\/icons\/[a-z0-9-]+\.png$/);
      expect(icon.type).toBe("image/png");
    }
  });
});
