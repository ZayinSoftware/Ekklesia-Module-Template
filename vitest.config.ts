import { defineConfig } from "vitest/config";

/**
 * This module's own test configuration.
 *
 * It names both `.test.ts` and `.test.tsx` explicitly, so a browser test that mounts real React is
 * never silently left out, and an empty run fails rather than passes.
 */
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    passWithNoTests: false,
    // Tests that build or mount a real UI artifact take well under a second alone, but on a shared CI
    // runner under load they have taken longer than Vitest's 5 s default and failed correct code. A
    // hang is still caught, a minute later.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
