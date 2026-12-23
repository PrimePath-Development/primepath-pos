import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Each folder under packages/ and apps/ is its own test project.
    projects: ['packages/*', 'apps/*'],
    // At most 4 workers on the development laptop (plan.md, "Limits for Claude Code").
    maxWorkers: 4,
  },
});
