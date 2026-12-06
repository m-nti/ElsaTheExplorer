import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath, URL } from "node:url";
import pandacss from "@pandacss/vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { gzipSync } from "node:zlib";
import { MANIFEST } from "./src/lib/pwa/web-manifest";

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/**
 * The one build identity (ADR-0009 §3): the env override (fixture builds), then
 * `git rev-parse --short=12 HEAD` plus `-dirty`, then a content hash for a git-less
 * CI checkout. It names the precache cache and `<html data-version>`; nothing else
 * may invent a second identity.
 */
function buildHash(): string {
  const override = process.env.ELSA_BUILD_HASH;
  if (override !== undefined && override.length > 0) return override;

  try {
    const hash = execFileSync("git", ["rev-parse", "--short=12", "HEAD"], {
      encoding: "utf8",
    }).trim();
    const dirty = execFileSync("git", ["status", "--porcelain"], { encoding: "utf8" }).trim();
    if (hash.length > 0) return dirty.length > 0 ? `${hash}-dirty` : hash;
  } catch {
    // A tarball checkout has no git; the content hash below is the fallback.
  }

  const digest = createHash("sha256");
  for (const file of ["package-lock.json", "index.html", "panda.config.ts"]) {
    try {
      digest.update(readFileSync(resolve(here("./"), file)));
    } catch {
      // A missing input cannot contribute; the remaining files still identify the build.
    }
  }
  return digest.digest("hex").slice(0, 12);
}

const BUILD_HASH = buildHash();

/** Write `data-version` on `<html>` — the test seam, never a user-facing string. */
function buildIdentity(hash: string): Plugin {
  return {
    name: "elsa-build-identity",
    transformIndexHtml(html) {
      return html.replace(/<html\b/, `<html data-version="${hash}"`);
    },
  };
}

/** `reports/size.json` — the budget gate's input (one entry per emitted file). */
function sizeReport(hash: string): Plugin {
  let chunks: { file: string; gzip: number }[] = [];
  return {
    name: "elsa-size-report",
    apply: "build",
    generateBundle(_options, bundle) {
      chunks = Object.values(bundle)
        .map((output) => {
          const source = output.type === "chunk" ? output.code : output.source;
          const body = typeof source === "string" ? Buffer.from(source) : Buffer.from(source);
          return { file: output.fileName, gzip: gzipSync(body, { level: 9 }).length };
        })
        .sort((a, b) => a.file.localeCompare(b.file));
    },
    closeBundle() {
      // Fixture builds point this elsewhere so they cannot clobber the report
      // the budget gate reads beside the real `dist/`.
      const reportPath = process.env.ELSA_SIZE_REPORT
        ? resolve(process.env.ELSA_SIZE_REPORT)
        : resolve(here("./reports/size.json"));
      mkdirSync(dirname(reportPath), { recursive: true });
      writeFileSync(reportPath, `${JSON.stringify({ buildHash: hash, chunks }, null, 2)}\n`);
    },
  };
}

const PHOTO_MIME: Readonly<Record<string, string>> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
};

/**
 * Dev/preview only: `photos/` is runtime data at the webroot (the owner
 * FTP-drops files and `photos.php` serves them in production). It is
 * deliberately not in `public/`, so Vite would otherwise answer
 * `/photos/<file>` with index.html. This middleware serves the same bounded
 * photo paths for local QA, with the same containment rules as the PHP layer:
 * no dotfiles, no traversal, image extensions only.
 */
function photosDevServer(root: string): Plugin {
  const photosRoot = resolve(root, "photos");
  const handler = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    if (!pathname.startsWith("/photos/")) {
      next();
      return;
    }

    let relativePath: string;
    try {
      relativePath = decodeURIComponent(pathname.slice("/photos/".length));
    } catch {
      res.statusCode = 400;
      res.end("Bad request");
      return;
    }
    const segments = relativePath.split("/");
    if (
      relativePath.includes("\0") ||
      segments.some((segment) => segment === "" || segment.startsWith("."))
    ) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    const file = resolve(photosRoot, relativePath);
    const type = PHOTO_MIME[extname(file).toLowerCase()];
    if (!file.startsWith(`${photosRoot}${sep}`) || type === undefined) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    if (!existsSync(file) || !statSync(file).isFile()) {
      res.statusCode = 404;
      res.end("Not found");
      return;
    }

    res.setHeader("Content-Type", type);
    res.setHeader("Content-Length", String(statSync(file).size));
    res.setHeader("Cache-Control", "no-cache");
    createReadStream(file).pipe(res);
  };

  return {
    name: "elsa-photos-dev-server",
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  plugins: [
    pandacss(),
    svelte(),
    photosDevServer(here("./")),
    buildIdentity(BUILD_HASH),
    sizeReport(BUILD_HASH),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src/sw",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      manifest: MANIFEST as never,
      manifestFilename: "manifest.webmanifest",
      injectManifest: {
        globPatterns: [
          "index.html",
          "assets/*.{js,css}",
          "fonts/*.woff2",
          "icons/*",
          "favicon.svg",
          "manifest.webmanifest",
        ],
      },
      devOptions: { enabled: false },
    }),
  ],

  define: {
    __BUILD_HASH__: JSON.stringify(BUILD_HASH),
  },

  resolve: {
    alias: {
      $lib: here("./src/lib"),
      "@tokens": here("./design/tokens/tokens.ts"),
      "@tokens/": here("./design/tokens/"),
      "styled-system": here("./styled-system"),
    },
  },

  build: {
    target: "es2024",
    cssTarget: "chrome120",
    sourcemap: false,
    reportCompressedSize: true,
  },

  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },

  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
});
