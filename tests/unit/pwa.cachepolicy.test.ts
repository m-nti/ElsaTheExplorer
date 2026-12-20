/**
 * U-PWA-01..05: the five admission gates, one reason code per rejection.
 *
 * A bare `false` cannot be diagnosed in a trace, and "reject" is a different
 * outcome from "serve but do not store": an over-ceiling body must still reach
 * the visitor.
 */
import { describe, expect, it } from "vitest";
import {
  cacheKey,
  isDerivativeUrl,
  normalizeCatalogueKey,
  pickStrategy,
  planEvictions,
  privacyRequestReason,
  privacyResponseReason,
  shouldCache,
  type RequestMeta,
  type ResponseMeta,
} from "$lib/pwa/cachePolicy";

const BASE = "https://elsa.test/photos.php?image=a.jpg&size=tile&format=jpeg&v=1";

const req: RequestMeta = { url: BASE, origin: "https://elsa.test", method: "GET" };
const ok: ResponseMeta = {
  status: 200,
  type: "basic",
  contentType: "image/jpeg",
  contentLength: 1_000,
  vary: null,
};

const withQuery = (query: string): RequestMeta => ({
  ...req,
  url: `https://elsa.test/photos.php?${query}`,
});

describe("derivative admission", () => {
  it.each([
    ["cross-origin", { ...req, origin: "https://cdn.example" }, ok, "cross-origin"],
    ["post", { ...req, method: "POST" }, ok, "not-get"],
    ["head", { ...req, method: "HEAD" }, ok, "not-get"],
    ["range flag", { ...req, range: true }, ok, "range"],
    ["range header", { ...req, headers: { Range: "bytes=0-1" } }, ok, "range"],
    ["404", req, { ...ok, status: 404 }, "not-200"],
    ["500", req, { ...ok, status: 500 }, "not-200"],
    ["206", req, { ...ok, status: 206 }, "partial"],
    ["opaque", req, { ...ok, type: "opaque" }, "opaque"],
    ["download", withQuery("download=x"), ok, "never-cached"],
    ["view", withQuery("view=x"), ok, "never-cached"],
    ["capabilities", withQuery("capabilities=1"), ok, "never-cached"],
    ["thumb alias", withQuery("thumb=x"), ok, "never-cached"],
    [
      "numeric size",
      withQuery("image=x&size=720&format=jpeg&v=1"),
      ok,
      "not-a-derivative",
    ],
    ["size=orig", withQuery("image=x&size=orig&format=jpeg&v=1"), ok, "not-a-derivative"],
    ["size=huge", withQuery("image=x&size=huge&format=jpeg&v=1"), ok, "not-a-derivative"],
    ["no version", withQuery("image=x&size=tile&format=jpeg"), ok, "not-a-derivative"],
    [
      "derived original",
      { ...req, url: "https://elsa.test/photos/derived/original/a.jpg" },
      ok,
      "not-a-derivative",
    ],
    [
      "derived download",
      { ...req, url: "https://elsa.test/photos/derived/download/a.webp" },
      ok,
      "not-a-derivative",
    ],
    [
      "derived unknown rung",
      { ...req, url: "https://elsa.test/photos/derived/huge/a.webp" },
      ok,
      "not-a-derivative",
    ],
    ["html body", req, { ...ok, contentType: "text/html" }, "not-image"],
    ["json body", req, { ...ok, contentType: "application/json" }, "not-image"],
    ["no content type", req, { ...ok, contentType: null }, "not-image"],
    ["credentials", { ...req, credentials: "include" }, ok, "credentials"],
    ["authorization", { ...req, headers: { authorization: "Bearer x" } }, ok, "authorization"],
    ["cookie", req, { ...ok, hasSetCookie: true }, "set-cookie"],
    ["no length", req, { ...ok, contentLength: null }, "no-length"],
    ["vary: *", req, { ...ok, vary: "*" }, "vary"],
    ["vary: Cookie", req, { ...ok, vary: "Cookie" }, "vary"],
    ["vary: Accept-Language", req, { ...ok, vary: "Accept-Language" }, "vary"],
    ["vary: two headers", req, { ...ok, vary: "Accept-Encoding, Accept-Language" }, "vary"],
  ])("%s is rejected with %s", (_name, request, response, reason) => {
    expect(shouldCache(request as RequestMeta, response as ResponseMeta, "jpeg")).toEqual({
      kind: "reject",
      reason,
    });
  });

  it("maps each rendition to its pool and admits exactly at its own ceiling", () => {
    const tileReq = { ...req, url: `${BASE.replace("size=tile", "size=tile")}` };
    const packReq = { ...req, url: `${BASE.replace("size=tile", "size=pack")}` };
    const detailReq = { ...req, url: `${BASE.replace("size=tile", "size=detail")}` };
    expect(
      shouldCache(tileReq, { ...ok, contentLength: null, measuredBytes: 63_192 }, "jpeg"),
    ).toEqual({ kind: "store", pool: "tile", bytes: 63_192 });
    expect(
      shouldCache(packReq, { ...ok, contentType: "image/webp", contentLength: null, measuredBytes: 88_192 }, "webp"),
    ).toEqual({ kind: "store", pool: "large", bytes: 88_192 });
    expect(
      shouldCache(detailReq, { ...ok, contentType: "image/webp", contentLength: null, measuredBytes: 158_192 }, "webp"),
    ).toEqual({ kind: "store", pool: "large", bytes: 158_192 });
  });

  it.each([
    ["/photos.php?image=a.jpg&size=tile&format=webp&v=1", "tile"],
    ["/photos/derived/tile/a.webp", "tile"],
    ["/photos.php?image=a.jpg&size=pack&format=jpeg&v=1", "large"],
    ["/photos.php?image=a.jpg&size=detail&format=jpeg&v=1", "large"],
    ["/photos/derived/pack/a.webp", "large"],
    ["/photos/derived/detail/a.webp", "large"],
    ["/photos/thumbs/a.jpg", "large"],
  ])("admits %s into the %s pool", (url, pool) => {
    expect(shouldCache({ ...req, url: `https://elsa.test${url}` }, ok, "jpeg")).toMatchObject({
      kind: "store",
      pool,
    });
  });

  it("serves an over-ceiling body without storing it", () => {
    expect(
      shouldCache(req, { ...ok, contentLength: null, measuredBytes: 63_193 }, "jpeg"),
    ).toEqual({ kind: "serve-only", reason: "too-large" });
  });

  it("measures the body when Content-Length is absent", () => {
    expect(
      shouldCache(req, { ...ok, contentLength: null, measuredBytes: 1_234 }, "jpeg"),
    ).toEqual({ kind: "store", pool: "tile", bytes: 1_234 });
  });

  it("accepts Vary absent or Accept-Encoding only, case-insensitively", () => {
    expect(shouldCache(req, { ...ok, vary: null }, "jpeg").kind).toBe("store");
    expect(shouldCache(req, { ...ok, vary: "accept-encoding" }, "jpeg").kind).toBe("store");
    expect(shouldCache(req, { ...ok, vary: "Accept-Encoding" }, "jpeg").kind).toBe("store");
  });

  it("recognises only the closed ladder and the two static derivative shapes", () => {
    for (const url of [
      "https://elsa.test/photos.php?image=a.jpg&size=tile&v=1",
      "https://elsa.test/photos.php?image=a.jpg&size=pack&v=1",
      "https://elsa.test/photos.php?image=a.jpg&size=detail&v=1",
      "https://elsa.test/photos/derived/tile/a.webp",
      "https://elsa.test/photos/thumbs/a.jpg",
    ]) {
      expect(isDerivativeUrl(url)).toBe(true);
    }
    for (const url of [
      "https://elsa.test/photos/derived/original/a.jpg",
      "https://elsa.test/photos/derived/download/a.webp",
      "https://elsa.test/photos.php?image=a.jpg&size=720&v=1",
      "https://elsa.test/photos/a.jpg",
      "https://elsa.test/photos.php?list=1",
    ]) {
      expect(isDerivativeUrl(url)).toBe(false);
    }
  });
});

describe("privacy gates shared with the catalogue handlers", () => {
  it("names the request-side and response-side privacy rejections", () => {
    expect(privacyRequestReason(req)).toBeNull();
    expect(privacyRequestReason({ ...req, credentials: "include" })).toBe("credentials");
    expect(privacyRequestReason({ ...req, headers: { Authorization: "Bearer x" } })).toBe(
      "authorization",
    );
    expect(privacyResponseReason(ok)).toBeNull();
    expect(privacyResponseReason({ ...ok, hasSetCookie: true })).toBe("set-cookie");
    expect(privacyResponseReason({ ...ok, vary: "*" })).toBe("vary");
    expect(privacyResponseReason({ ...ok, vary: "Cookie" })).toBe("vary");
    expect(privacyResponseReason({ ...ok, vary: "Accept-Language" })).toBe("vary");
    expect(privacyResponseReason({ ...ok, vary: "Accept-Encoding" })).toBeNull();
  });
});

describe("resource routing and the cache key", () => {
  it.each([
    ["/", "navigate", "/", { kind: "precache" }],
    ["/assets/index-abc123.js", undefined, undefined, { kind: "precache" }],
    ["/assets/index-abc123.css", undefined, undefined, { kind: "precache" }],
    ["/fonts/chivo-latin.woff2", undefined, undefined, { kind: "precache" }],
    ["/icons/icon-192.png", undefined, undefined, { kind: "precache" }],
    ["/manifest.webmanifest", undefined, undefined, { kind: "precache" }],
    [
      "/photos.php?image=a.jpg&size=tile&format=webp&v=1",
      undefined,
      undefined,
      { kind: "derivative" },
    ],
    ["/photos/thumbs/a.jpg", undefined, undefined, { kind: "derivative" }],
    ["/photos/derived/tile/a.webp", undefined, undefined, { kind: "derivative" }],
    [
      "/photos/derived/original/a.jpg",
      undefined,
      undefined,
      { kind: "pass-through", reason: "unlisted" },
    ],
    [
      "/photos/derived/download/a.webp",
      undefined,
      undefined,
      { kind: "pass-through", reason: "unlisted" },
    ],
    [
      "/photos.php?list=1&ts=9",
      undefined,
      true,
      { kind: "network-first", deadlineMs: 2500 },
    ],
    ["/photos.php?list=1", undefined, false, { kind: "pass-through", reason: "no-snapshot" }],
    ["/photos.json", undefined, undefined, { kind: "stale-while-revalidate" }],
    [
      "/photos.php?download=a.jpg",
      undefined,
      undefined,
      { kind: "not-intercepted", reason: "download" },
    ],
    [
      "/photos.php?view=a.jpg",
      undefined,
      undefined,
      { kind: "not-intercepted", reason: "view" },
    ],
    [
      "/photos.php?capabilities=1",
      undefined,
      undefined,
      { kind: "not-intercepted", reason: "capabilities" },
    ],
    [
      "/photos.php?thumb=a.jpg",
      undefined,
      undefined,
      { kind: "not-intercepted", reason: "thumb" },
    ],
    ["/api/other", undefined, undefined, { kind: "pass-through", reason: "unlisted" }],
  ])("%s routes to %o", (url, mode, hasSnapshot, expected) => {
    const origin = "https://elsa.test";
    expect(pickStrategy(`${origin}${url}`, mode, Boolean(hasSnapshot), origin)).toEqual(expected);
  });

  it("drops only the ignorable params from the snapshot key", () => {
    expect(normalizeCatalogueKey("/photos.php?list=1&ts=99&_=3")).toBe("/photos.php?list=1");
    expect(normalizeCatalogueKey("https://elsa.test/photos.php?list=1&ts=99")).toBe(
      "https://elsa.test/photos.php?list=1",
    );
  });

  it("keeps jpeg and webp bytes apart", () => {
    const jpeg = "/photos.php?image=a.jpg&size=detail&format=jpeg&v=1";
    const webp = "/photos.php?image=a.jpg&size=detail&format=webp&v=1";
    expect(cacheKey(jpeg)).toBe(jpeg);
    expect(cacheKey(webp)).toBe(webp);
    expect(cacheKey(jpeg)).not.toBe(cacheKey(webp));
  });

  it("keeps everything but the catalogue URL unchanged as a cache key", () => {
    expect(cacheKey("/photos/thumbs/a.jpg")).toBe("/photos/thumbs/a.jpg");
    expect(cacheKey("/photos.php?list=1&ts=2")).toBe("/photos.php?list=1");
  });
});

describe("LRU eviction planner", () => {
  const at = (url: string, lastAccess: number, bytes = 1_000, indexed = true) => ({
    url,
    pool: "tile" as const,
    bytes,
    lastAccess,
    indexed,
  });

  it("evicts strictly ascending lastAccess until both bounds hold", () => {
    const entries = [at("/a", 3), at("/b", 1), at("/c", 2), at("/new", 4)];
    expect(planEvictions(entries, { pool: "tile", entries: 3, bytes: 1e9 })).toEqual({
      evict: ["/b"],
      admit: true,
    });
  });

  it("admits an exact fit without eviction", () => {
    expect(planEvictions([at("/a", 1, 500)], { pool: "tile", entries: 1, bytes: 500 })).toEqual({
      evict: [],
      admit: true,
    });
  });

  it("evicts an entry the index does not know first", () => {
    const entries = [at("/indexed", 1), at("/ghost", 9, 1_000, false), at("/new", 10)];
    expect(planEvictions(entries, { pool: "tile", entries: 2, bytes: 1e9 }).evict).toEqual([
      "/ghost",
    ]);
  });

  it("never plans an eviction in the other pool, even when that entry is the oldest", () => {
    const entries = [
      { ...at("/large", 1), pool: "large" as const },
      at("/tile-a", 2),
      at("/tile-b", 3),
      at("/tile-new", 4),
    ];
    expect(planEvictions(entries, { pool: "tile", entries: 2, bytes: 1e9 })).toEqual({
      evict: ["/tile-a"],
      admit: true,
    });
  });

  it("holds the byte bound per pool too", () => {
    const entries = [
      { ...at("/large", 1, 900), pool: "large" as const },
      at("/tile-a", 2, 600),
      at("/tile-new", 3, 600),
    ];
    expect(planEvictions(entries, { pool: "tile", entries: 10, bytes: 1_000 }).evict).toEqual([
      "/tile-a",
    ]);
  });

  it("refuses to admit when the incoming entry alone exceeds the budget", () => {
    expect(planEvictions([at("/a", 1, 2_000)], { pool: "tile", entries: 0, bytes: 1_000 })).toEqual({
      evict: [],
      admit: false,
    });
  });

  it("evicts by bytes before count when both are over", () => {
    const entries = [at("/a", 1, 600), at("/b", 2, 600), at("/c", 3, 600), at("/d", 4, 600)];
    expect(planEvictions(entries, { pool: "tile", entries: 3, bytes: 1_700 })).toEqual({
      evict: ["/a", "/b"],
      admit: true,
    });
  });
});
