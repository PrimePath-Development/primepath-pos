# Decisions

Changes to `plan.md` and choices the plan leaves open, newest first. Each entry gives the reason.

## 2026-12-23: Phase 0 setup

**Phases 0 to 7 run directly on Windows, in `C:\dev\pos`.**
The owner changed the plan. The earlier version did all development in WSL2. The plan now says Phases 0 and 1 need only Node.js, pnpm, Git and a browser. WSL2 is set up in Phase 8, for the server and Docker. Claude Code's `/sandbox` doesn't run directly on Windows, so every command goes through Manual permission mode instead.

**TypeScript 6.0, not 7.1.**
TypeScript 7.1.2 is the newest release. typescript-eslint 8.77, the linter for TypeScript, supports only versions below 6.1. `package.json` pins `~6.0.3`. Move to 7 when typescript-eslint supports it.

**Node.js 26 is the target and 24 is the minimum.**
`.nvmrc` and CI use 26, the current LTS. `engines` allows 24 and later, because Node 24 is still a supported LTS and this laptop has it until the owner switches.

**Packages are named `@pos/...` for now.**
The product name isn't chosen yet (plan.md, "Tasks for the team"). Rename the packages when it is.

**Packages have no build step.**
Each package exports its TypeScript source. Vite, Vitest and Node.js all read it directly. `erasableSyntaxOnly` allows only types that can be stripped, so Node.js can run the files with no compiler. Imports between files end in `.ts`.

**The core's isolation is checked by `pnpm typecheck` and `pnpm lint`.**
`packages/core` is checked with no browser and no Node.js type definitions, so any use of `window`, `fetch`, `localStorage`, `indexedDB` or a Node.js module fails the typecheck. A lint rule allows only imports of the core's own files. A temporary file that broke both rules failed both checks.

**Phase work goes on a branch.**
Each phase is built on a branch named `phase-N` and merged into `main` after the owner approves it (plan.md, "How to work through this plan").
