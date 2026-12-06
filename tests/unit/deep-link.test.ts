import { describe, expect, it } from "vitest";
import {
  readDeepLinkLocale,
  readPhotoParam,
  resolveDeepLink,
  withLangParam,
  withPhotoParam,
  withoutLangParam,
} from "$lib/a11y/deep-link";

const cards = [{ id: "a" }, { id: "b" }] as const;

describe("readPhotoParam", () => {
  it("reads the photo id", () => {
    expect(readPhotoParam("?photo=b")).toBe("b");
  });

  it("returns null for a missing or blank id", () => {
    expect(readPhotoParam("")).toBeNull();
    expect(readPhotoParam("?photo=")).toBeNull();
    expect(readPhotoParam("?photo=%20%20")).toBeNull();
  });
});

describe("withPhotoParam", () => {
  it("preserves unrelated params", () => {
    expect(withPhotoParam("?lang=en", "b")).toBe("?lang=en&photo=b");
  });

  it("removes the param without leaving a stray question mark", () => {
    expect(withPhotoParam("?photo=b", null)).toBe("");
    expect(withPhotoParam("?lang=en&photo=b", null)).toBe("?lang=en");
  });
});

describe("resolveDeepLink", () => {
  it("returns the card for a known id", () => {
    expect(resolveDeepLink("b", cards)).toEqual({ id: "b" });
  });

  it("returns null for an unknown id so no dialog opens", () => {
    expect(resolveDeepLink("missing", cards)).toBeNull();
    expect(resolveDeepLink(null, cards)).toBeNull();
  });
});

describe("language URL parameter", () => {
  it("reads a valid lang and ignores an unknown value", () => {
    expect(readDeepLinkLocale("?lang=en")).toBe("en");
    expect(readDeepLinkLocale("?lang=de")).toBe("de");
    expect(readDeepLinkLocale("?lang=fr")).toBeNull();
    expect(readDeepLinkLocale("")).toBeNull();
  });

  it("sets lang while preserving other params and removes the stray question mark", () => {
    expect(withLangParam("?photo=b", "en")).toBe("?photo=b&lang=en");
    expect(withLangParam("", "de")).toBe("?lang=de");
  });

  it("removes lang while preserving the other params", () => {
    expect(withoutLangParam("?photo=b&lang=en")).toBe("?photo=b");
    expect(withoutLangParam("?lang=en")).toBe("");
    expect(withoutLangParam("")).toBe("");
  });
});
