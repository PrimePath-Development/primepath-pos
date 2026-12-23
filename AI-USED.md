# AIs used

This project is built with help from AI tools. The owner directs the work, reviews every change, and makes every commit, so the git history names only the people responsible for it. AI tools are listed here instead of as commit authors or co-authors.

| Tool | Model | Used for | Since |
|---|---|---|---|
| Claude Code, by Anthropic | Claude Opus 5.5 | Writing code, tests and documentation from `plan.md`, tests first, for the owner to review | 23 December 2026 (Phase 0) |

## How AI is used here

- **A person is responsible for every change.** AI tools prepare changes on a `feature/...` branch. The owner reviews, commits and pushes them.
- **The same rules apply.** AI-written code follows [CONTRIBUTING.md](CONTRIBUTING.md): tests first, and `pnpm test`, `pnpm typecheck` and `pnpm lint` must pass.
- **No tax or legal decisions.** AI tools never choose a tax rate, a BIR report layout or a legal wording. Those come from the BIR rules and a CPA (plan.md, "How to work through this plan").
- **AI never runs inside the POS.** The tools above help write it. The app itself has no AI that saves a sale, changes a price or files a report (features.md, "Left out on purpose").

If an AI tool helps with your contribution, add a row to the table above in the same pull request, instead of adding the tool as a co-author.
