import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Vitest finds .test and .spec files with any ending, in every folder but these.
    exclude: ['**/node_modules/**', '**/dist/**', 'docs/**', 'hub/**', 'e2e/**', '.stryker-tmp/**'],
  },
});
