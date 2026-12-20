import { describe, expect, it } from "vitest";
import {
  shareMessageKey,
  sharePayload,
  shareUrl,
  shareWith,
} from "$lib/domain/card-share";
import { elsaOne as model } from "./support/card-model";

const payload = sharePayload(model, "https://archive.test/?lang=de#ausstellung/1", "en");

describe("share URL and payload (copy-deck §5)", () => {
  it("carries the photo and the sender's language, and keeps the fragment", () => {
    expect(payload.url).toBe("https://archive.test/?lang=en&photo=elsa-01#ausstellung/1");
    expect(payload.title).toBe("«Blickkontakt-Expertin» — an Elsa card");
    expect(payload.text).toBe("From Elsa's archive: «Blickkontakt-Expertin».");
  });

  it("never touches the fragment when building the URL", () => {
    expect(shareUrl("https://archive.test/path#hash", "elsa-02", "de")).toBe(
      "https://archive.test/path?photo=elsa-02&lang=de#hash",
    );
  });

  it("an AbortError is cancelled, not failed", async () => {
    const outcome = await shareWith(payload, {
      share: () => Promise.reject(Object.assign(new Error("x"), { name: "AbortError" })),
    });
    expect(outcome).toBe("cancelled");
    expect(shareMessageKey(outcome)).toBeNull();
  });

  it("maps each outcome to its deck key", () => {
    expect(shareMessageKey("shared")).toBe("card.share.shared");
    expect(shareMessageKey("copied")).toBe("card.share.copied");
    expect(shareMessageKey("failed")).toBe("card.share.error");
  });
});

describe("the fallback ladder", () => {
  it("falls through share → clipboard → legacy, and fails only when all fail", async () => {
    expect(
      await shareWith(payload, {
        share: () => Promise.reject(new Error("no")),
        clipboard: { writeText: async () => {} },
      }),
    ).toBe("copied");
    expect(
      await shareWith(payload, {
        share: undefined,
        clipboard: {
          writeText: async () => {
            throw new Error("no");
          },
        },
        legacyCopy: () => true,
      }),
    ).toBe("copied");
    expect(
      await shareWith(payload, {
        share: undefined,
        clipboard: {
          writeText: async () => {
            throw new Error("no");
          },
        },
        legacyCopy: () => false,
      }),
    ).toBe("failed");
  });

  it("copies the URL, not the sheet text", async () => {
    let copied = "";
    const outcome = await shareWith(payload, {
      share: undefined,
      clipboard: {
        writeText: async (value) => {
          copied = value;
        },
      },
    });
    expect(outcome).toBe("copied");
    expect(copied).toBe(payload.url);
  });

  it("reports shared when the native sheet resolves", async () => {
    expect(
      await shareWith(payload, { share: async () => {}, clipboard: undefined }),
    ).toBe("shared");
  });
});
