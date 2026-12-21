# CLAUDE.md

This repo's agent instructions live in one shared file so that every tool sees the same rules.

@AGENTS.md
@docs/PLAN.md
@docs/SERVICES_AND_ENV.md

Claude-specific notes:
- Before finishing, run `pnpm check` (plus worker tests if `worker/` changed) and append a row to the Handoff Log in `docs/PLAN.md`.
- Never read, print or commit `.env.local`.
