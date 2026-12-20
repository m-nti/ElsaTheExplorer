import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "legacy/**",
      "node_modules/**",
      ".svelte-check/**",
      "dist/**",
      "styled-system/**",
      "coverage/**",
      "release/**",
      "reports/**",
      "playwright-report/**",
      "test-results/**",
      "qa-shots/**",
      "photos/**",
      // canon fixtures are scanner inputs, not source: they carry the banned copy
      // and the deliberately unreadable shapes the gate has to catch (#49).
      "tests/canon/fixtures/**",
      // The two-build PWA fixtures are generated output (git-ignored), served as
      // real built apps; linting a minified bundle proves nothing.
      "tests/fixtures/builds/**",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...svelte.configs.recommended,

  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        extraFileExtensions: [".svelte"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", caughtErrors: "none" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
    },
  },

  {
    files: ["**/*.svelte", "**/*.svelte.ts"],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    files: ["*.config.{js,ts}", "scripts/**/*.mjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
      "no-console": "off",
    },
  },

  // Determinism (#24): a fixed sleep is how an e2e suite becomes flaky. Wait on
  // a condition the page reaches. The keyboard pass additionally bans pointer
  // helpers so a later edit cannot quietly make it a mixed-input test.
  {
    files: ["tests/e2e/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='waitForTimeout']",
          message: "No fixed sleeps in tests/e2e: wait on a condition (docs/test-plan.md §2.2).",
        },
      ],
    },
  },
  {
    files: ["tests/e2e/keyboard.spec.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='waitForTimeout']",
          message: "No fixed sleeps in tests/e2e: wait on a condition (docs/test-plan.md §2.2).",
        },
        {
          selector: "CallExpression[callee.property.name='click']",
          message: "keyboard.spec.ts is keyboard-only: use focus()/keyboard.press().",
        },
        {
          selector: "CallExpression[callee.property.name='dblclick']",
          message: "keyboard.spec.ts is keyboard-only: use focus()/keyboard.press().",
        },
        {
          selector: "CallExpression[callee.property.name='tap']",
          message: "keyboard.spec.ts is keyboard-only: use focus()/keyboard.press().",
        },
        {
          selector: "CallExpression[callee.property.name='hover']",
          message: "keyboard.spec.ts is keyboard-only: use focus()/keyboard.press().",
        },
        {
          selector: "CallExpression[callee.property.name='dragTo']",
          message: "keyboard.spec.ts is keyboard-only: use focus()/keyboard.press().",
        },
      ],
    },
  },
);
