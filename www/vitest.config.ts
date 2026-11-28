import { defineConfig } from "vitest/config";

/**
 * The site's own suite. It runs where the site lives — `bun run --filter
 * gridline-www test`, or `bun run test:www` from the repository root — and it is
 * executed by the required `checks` job in `.github/workflows/ci.yml`, so a
 * broken site invariant fails a pull request instead of shipping.
 *
 * Most tests here are data-invariant and source-content checks, so the default
 * environment is `node`. Component tests for the React island need a DOM; they
 * opt in per file with a `// @vitest-environment jsdom` docblock instead of
 * paying for a DOM in every other test.
 */
export default defineConfig({
  // The island is React 19 with the automatic JSX runtime (`react/jsx-runtime`),
  // so `.tsx` test files must not compile down to `React.createElement`.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
