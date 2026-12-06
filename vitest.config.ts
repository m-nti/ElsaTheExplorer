import { fileURLToPath, URL } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // Rune modules (`*.svelte.ts`) are compiled by the same plugin the app uses,
  // so a node unit test can boot a store instead of only its data module.
  plugins: [svelte()],
  resolve: {
    alias: {
      $lib: here("./src/lib"),
      "@tokens": here("./design/tokens/tokens.ts"),
      "@tokens/": here("./design/tokens/"),
      "styled-system": here("./styled-system"),
    },
  },
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
          // `ci-gates` and the other spawn-driven cases block the worker in spawnSync, so
          // Vitest's 5 s default cannot preempt them under full-suite oversubscription
          // (#111 M1). Same hang-guard value as the canon project below; the git-fixture
          // suites still pass their own explicit, longer budget.
          testTimeout: 30_000,
        },
      },
      {
        test: {
          name: "canon",
          include: ["tests/canon/**/*.test.mjs"],
          environment: "node",
          // Every case spawns the gate over a fixture corpus: under a second on Linux CI,
          // 8-9 s on Windows, past Vitest's 5 s default. A hang guard, not an assertion —
          // without it `npm run verify` cannot be green on the owner's machine.
          testTimeout: 30_000,
        },
      },
    ],
    reporters: ["default"],
    sequence: { shuffle: true },
    coverage: {
      provider: "v8",
      include: ["src/lib/domain/**", "src/lib/stores/**", "design/tokens/**"],
      // Ratchet floor measured on #23, merged tree (main @ 5c2a431). The v2
      // domain targets are 90/90/95/90 in docs/test-plan.md §5. Raise, never lower.
      thresholds: {
        lines: 80,
        functions: 73,
        branches: 67,
        statements: 78,
      },
    },
  },
});
