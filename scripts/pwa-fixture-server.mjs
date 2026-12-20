#!/usr/bin/env node
/**
 * The two-build fixture origin for the `pwa` Playwright project
 * (docs/test-plan.md §3.2/§6.12).
 *
 * It serves a real built app, not a mock: build A and build B are produced by
 * the same `vite build` with different `ELSA_BUILD_HASH` values, so an update
 * is a real service-worker update on the same origin and scope. Builds are
 * git-ignored output, rebuilt on every server start so a stale worker can never
 * answer a green suite.
 *
 * Usage: node scripts/pwa-fixture-server.mjs [--port 4180] [--builds <dir>]
 */
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const VITE = join(ROOT, "node_modules/vite/bin/vite.js");

const args = process.argv.slice(2);
function flag(name) {
  const index = args.indexOf(name);
  return index === -1 ? null : (args[index + 1] ?? null);
}

const port = Number(flag("--port") ?? process.env.ELSA_PWA_PORT ?? 4180);
if (!Number.isInteger(port) || port < 0 || port > 65_535) {
  console.error(`pwa-fixture: --port must be an integer 0-65535, got ${flag("--port")}`);
  process.exit(1);
}
const buildsDir = resolve(flag("--builds") ?? join(ROOT, "tests/fixtures/builds"));

const BUILDS = { a: "fixture-a", b: "fixture-b", c: "fixture-c" };
const state = {
  current: "a",
  manifestStamp: "2026-12-06T10:00:00.000Z",
  served: 0,
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

/** A 1×1 JPEG: enough to be a real `image/jpeg` body for the cache policy. */
const TINY_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAA/AKX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AF//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AF//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/AF//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IV//2gAMAwEAAhEDEQA/AJ//2Q==",
  "base64",
);

function buildDir(name) {
  return join(buildsDir, name);
}

function ensureBuild(name) {
  const dir = buildDir(name);

  // Always rebuild: a stale fixture build would serve yesterday's worker and
  // make a green suite meaningless. A build is ~2 s and the directory is cached
  // by the filesystem for a re-read of the same source.
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  console.log(`pwa-fixture: building ${name} (${BUILDS[name]}) …`);
  const result = spawnSync(
    process.execPath,
    [VITE, "build", "--outDir", dir, "--emptyOutDir"],
    {
      cwd: ROOT,
      env: { ...process.env, ELSA_BUILD_HASH: BUILDS[name], ELSA_SIZE_REPORT: join(buildsDir, `${name}.size.json`) },
      stdio: "inherit",
    },
  );
  if (result.status !== 0 || !existsSync(join(dir, "sw.js"))) {
    console.error(`pwa-fixture: build ${name} failed`);
    process.exit(1);
  }
  return dir;
}

function manifestBody() {
  return JSON.stringify({
    generated: state.manifestStamp,
    source: "fixture",
    photos: [
      {
        id: "fx-01",
        name: { de: "Prüfhund", en: "Test dog" },
        alt: { de: "Elsa sitzt.", en: "Elsa sits." },
        width: 540,
        height: 720,
        thumb: "/photos/thumbs/fx-01.jpg",
        set: "portrait-room",
      },
      {
        id: "fx-02",
        name: { de: "Zweiter Hund", en: "Second dog" },
        alt: { de: "Elsa liegt.", en: "Elsa lies down." },
        width: 540,
        height: 720,
        thumb: "/photos/thumbs/fx-02.jpg",
        set: "nap-wing",
      },
    ],
  });
}

function sendJson(response, status, body) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json");
  response.setHeader("Cache-Control", "no-store");
  response.end(JSON.stringify(body));
}

function serveFile(response, dir, pathname) {
  const relative = decodeURIComponent(pathname).replace(/^\/+/, "");
  if (relative !== "" && relative.split("/").some((segment) => segment === ".." || segment === "")) {
    response.statusCode = 404;
    response.end("not found");
    return;
  }
  const file = resolve(dir, relative === "" ? "index.html" : relative);
  if (!file.startsWith(`${resolve(dir)}${sep}`) && file !== resolve(dir)) {
    response.statusCode = 404;
    response.end("not found");
    return;
  }
  const target = existsSync(file) && statSync(file).isFile() ? file : null;
  if (target === null) {
    // Single-page app: a navigation path that is not a file is the shell.
    if (extname(relative) === "") {
      serveFile(response, dir, "/index.html");
      return;
    }
    response.statusCode = 404;
    response.end("not found");
    return;
  }

  const type = MIME[extname(target).toLowerCase()] ?? "application/octet-stream";
  const body = readFileSync(target);
  response.statusCode = 200;
  response.setHeader("Content-Type", type);
  response.setHeader("Content-Length", String(body.length));
  if (target.endsWith("sw.js")) response.setHeader("Cache-Control", "no-cache");
  else if (target.includes(`${sep}assets${sep}`))
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  else response.setHeader("Cache-Control", "no-cache");
  response.end(body);
}

/** The privacy-probe response headers, shared by derivatives and both manifests. */
function probeHeaders(probe, base) {
  const headers = { ...base };
  if (probe === "set-cookie") {
    // `Set-Cookie` is a forbidden response header and invisible to a service
    // worker; an honest per-cookie response also varies on Cookie, which is
    // the gate the worker can and must enforce.
    headers["Set-Cookie"] = "elsa=1; Path=/";
    headers.Vary = "Cookie";
  } else if (probe === "vary-cookie") headers.Vary = "Cookie";
  else if (probe === "vary-star") headers.Vary = "*";
  else if (probe === "vary-language") headers.Vary = "Accept-Language";
  else if (probe === "vary-encoding") headers.Vary = "Accept-Encoding";
  return headers;
}

function serveImage(response, bytes) {
  const body = bytes ?? TINY_JPEG;
  response.statusCode = 200;
  response.setHeader("Content-Type", "image/jpeg");
  response.setHeader("Content-Length", String(body.length));
  response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  response.end(body);
}

const SHELL_PATH =
  /^\/(?:$|index\.html$|assets\/|fonts\/|icons\/|manifest\.webmanifest$|favicon\.svg$)/;

function route(request, response, url, dir) {
  const pathname = url.pathname;
  if (!pathname.startsWith("/__fixture/") && SHELL_PATH.test(pathname)) state.served += 1;

  if (pathname === "/__fixture/health") {
    response.statusCode = 200;
    response.setHeader("Content-Type", "text/plain");
    response.end("ok");
    return;
  }
  if (
    pathname === "/manifest.webmanifest" &&
    process.env.PWA_FIXTURE_MANIFEST === "broken"
  ) {
    // Seeded failure for E-PWA-11: a manifest the browser cannot fetch.
    response.statusCode = 404;
    response.end("not found");
    return;
  }
  if (pathname === "/__fixture/requests") {
    sendJson(response, 200, { count: state.served });
    return;
  }
  if (pathname === "/__fixture/requests/reset") {
    state.served = 0;
    sendJson(response, 200, { count: 0 });
    return;
  }
  if (pathname === "/__fixture/state") {
    sendJson(response, 200, { build: state.current });
    return;
  }
  if (pathname === "/__fixture/deploy-b" || pathname === "/__fixture/deploy-c") {
    const next = pathname.endsWith("-b") ? "b" : "c";
    ensureBuild(next);
    state.current = next;
    sendJson(response, 200, { build: next });
    return;
  }
  if (pathname === "/__fixture/deploy-a") {
    ensureBuild("a");
    state.current = "a";
    sendJson(response, 200, { build: "a" });
    return;
  }
  if (pathname === "/__fixture/manifest-stamp") {
    const value = url.searchParams.get("value");
    if (value === null || value.length === 0) {
      sendJson(response, 400, { error: "value is required" });
      return;
    }
    state.manifestStamp = value;
    sendJson(response, 200, { generated: state.manifestStamp });
    return;
  }
  if (pathname === "/__fixture/delay") {
    const ms = Number(url.searchParams.get("ms") ?? 0);
    const target = url.searchParams.get("path");
    if (!Number.isInteger(ms) || ms < 0 || ms > 30_000 || target === null || !target.startsWith("/")) {
      sendJson(response, 400, { error: "bad delay" });
      return;
    }
    setTimeout(() => {
      const inner = new URL(target, "http://fixture.local");
      route(request, response, inner, dir);
    }, ms);
    return;
  }
  if (pathname === "/photos.json") {
    const probe = url.searchParams.get("gate");
    const headers = probeHeaders(probe, {
      "Content-Type": "application/json",
      "Cache-Control": "no-cache",
    });
    response.writeHead(200, headers);
    response.end(manifestBody());
    return;
  }
  if (pathname === "/photos.php") {
    const probe = url.searchParams.get("gate");
    if (probe !== null) {
      const isManifest = url.searchParams.has("list");
      const headers = probeHeaders(probe, {
        "Content-Type": isManifest ? "application/json" : "image/jpeg",
        "Cache-Control": "no-store",
      });
      response.writeHead(200, headers);
      response.end(isManifest ? manifestBody() : TINY_JPEG);
      return;
    }
    if (url.searchParams.has("list")) {
      const delayMs = Number(url.searchParams.get("delay") ?? 0);
      const respond = () => {
        const body = manifestBody();
        response.statusCode = 200;
        response.setHeader("Content-Type", "application/json");
        response.setHeader("Cache-Control", "no-store");
        response.end(body);
      };
      if (Number.isInteger(delayMs) && delayMs > 0) setTimeout(respond, delayMs);
      else respond();
      return;
    }
    if (url.searchParams.get("size") === "detail" && url.searchParams.get("image") === "huge.jpg") {
      // 4 MiB at a *valid* derivative URL: only the size gate can stop it.
      const body = Buffer.alloc(4_194_304, 0x20);
      TINY_JPEG.copy(body, 0);
      serveImage(response, body);
      return;
    }
    if (url.searchParams.has("image") || url.searchParams.has("download") || url.searchParams.has("view")) {
      serveImage(response);
      return;
    }
    sendJson(response, 404, { error: "no route" });
    return;
  }
  if (pathname === "/photos/huge.jpg") {
    const body = Buffer.alloc(4_194_304, 0x20);
    TINY_JPEG.copy(body, 0);
    serveImage(response, body);
    return;
  }
  if (pathname.startsWith("/photos/")) {
    serveImage(response);
    return;
  }

  serveFile(response, dir, pathname);
}

export function startServer(options = {}) {
  ensureBuild("a");
  const dir = () => buildDir(state.current);
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://fixture.local");
    route(request, response, url, dir());
  });
  const listenPort = options.port ?? port;
  server.listen(listenPort, "127.0.0.1", () => {
    const actual = server.address();
    console.log(`pwa-fixture: listening on http://127.0.0.1:${actual.port}`);
  });

  // A second origin for the privacy row: same path shape, one gate (origin) wide.
  if (listenPort > 0) {
    const cross = createServer((request, response) => {
      const url = new URL(request.url ?? "/", "http://fixture.local");
      if (url.pathname === "/photos.php") {
        response.writeHead(200, {
          "Content-Type": "image/jpeg",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        });
        response.end(TINY_JPEG);
        return;
      }
      response.statusCode = 404;
      response.end("not found");
    });
    cross.listen(listenPort + 1, "127.0.0.1", () => {
      console.log(`pwa-fixture: cross-origin on http://127.0.0.1:${listenPort + 1}`);
    });
  }

  return server;
}

const isMain =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) startServer({ port });
