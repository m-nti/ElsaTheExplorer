/**
 * Manifest fetch chain (#14, test-plan E-ERR-01–05 / §6.5).
 *
 * The stage must never wait on one source: `photos.php?list=1` is tried with a
 * 3 s ceiling, then `photos.json` with 4 s, then the Error state. Every failure
 * path is a value, never a throw, and an abort must not leave the store in
 * `loading`.
 */
import { describe, expect, it } from "vitest";
import { loadCatalogue, type CatalogueFetch } from "$lib/io/catalogue";
import { ManifestError } from "$lib/domain/catalogue";

const VALID = {
  generated: "2026-12-01T00:00:00.000Z",
  source: "photos",
  photos: [
    {
      id: "fx-01",
      name: "Blickkontakt",
      alt: "Elsa schaut",
      width: 540,
      height: 720,
      images: { tile: { webp: "/photos/thumbs/fx-01.webp" } },
    },
  ],
} as const;

function response(body: unknown, ok = true): { ok: boolean; json(): Promise<unknown> } {
  return { ok, json: async () => body };
}

function fakeFetch(
  handler: (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>,
): CatalogueFetch & { readonly calls: string[] } {
  const calls: string[] = [];
  const fetchImpl = ((url: string) => {
    calls.push(url);
    return handler(url);
  }) as CatalogueFetch & { readonly calls: string[] };
  Object.defineProperty(fetchImpl, "calls", { value: calls });
  return fetchImpl;
}

describe("loadCatalogue", () => {
  it("uses photos.php when it answers with JSON", async () => {
    const fetchImpl = fakeFetch(async () => response(VALID));

    const result = await loadCatalogue({ fetchImpl });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.catalogue.photos).toHaveLength(1);
    expect(fetchImpl.calls).toEqual(["/photos.php?list=1"]);
  });

  it("falls through to photos.json on a server error", async () => {
    const fetchImpl = fakeFetch(async (url) =>
      url.startsWith("/photos.php") ? response("down", false) : response(VALID),
    );

    const result = await loadCatalogue({ fetchImpl });

    expect(result.ok).toBe(true);
    expect(fetchImpl.calls).toEqual(["/photos.php?list=1", "/photos.json"]);
  });

  it("falls through on a connection failure and on non-JSON", async () => {
    const throwing = fakeFetch(async (url) => {
      if (url.startsWith("/photos.php")) throw new Error("offline");
      return response(VALID);
    });
    expect((await loadCatalogue({ fetchImpl: throwing })).ok).toBe(true);

    const badJson = fakeFetch(async (url) => {
      if (url.startsWith("/photos.php")) {
        return {
          ok: true,
          json: async () => {
            throw new SyntaxError("not json");
          },
        };
      }
      return response(VALID);
    });
    expect((await loadCatalogue({ fetchImpl: badJson })).ok).toBe(true);
  });

  it("reports network when both sources fail", async () => {
    const fetchImpl = fakeFetch(async () => response("down", false));

    const result = await loadCatalogue({ fetchImpl });

    expect(result).toEqual({ ok: false, reason: "network" });
  });

  it("reports invalid when both bodies are not manifests", async () => {
    const fetchImpl = fakeFetch(async () => response({ nope: true }));

    const result = await loadCatalogue({ fetchImpl });

    expect(result).toEqual({ ok: false, reason: "invalid" });
  });

  it("keeps a valid empty manifest as an empty catalogue, not an error", async () => {
    const empty = { ...VALID, photos: [] };
    const fetchImpl = fakeFetch(async () => response(empty));

    const result = await loadCatalogue({ fetchImpl });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.catalogue.photos).toEqual([]);
  });

  it("aborts a never-resolving source and moves on", async () => {
    const fetchImpl = fakeFetch(async (url) => {
      if (url.startsWith("/photos.php")) return new Promise(() => {});
      return response(VALID);
    });

    const started = Date.now();
    const result = await loadCatalogue({ fetchImpl, phpTimeoutMs: 5, jsonTimeoutMs: 5 });

    expect(result.ok).toBe(true);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("does not surface ManifestError to the caller", async () => {
    const fetchImpl = fakeFetch(async () => response({ generated: "x" }));

    await expect(loadCatalogue({ fetchImpl })).resolves.toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(new ManifestError("x")).toBeInstanceOf(Error);
  });
});
