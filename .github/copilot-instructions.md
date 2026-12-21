# Copilot instructions

Follow [`AGENTS.md`](../AGENTS.md) at the repo root. It is the single source of truth for commands, architecture,
security invariants and the Definition of Done. The live plan and handoff log are in [`docs/PLAN.md`](../docs/PLAN.md).

Key reminders:
- Keep `src/lib/repository.ts` (demo) and `src/lib/supabase-repo.ts` (production) in feature parity.
- DB changes = `supabase/migrations/000N_*.sql` + `supabase/rollbacks/000N_*.down.sql`.
- Free tier shows 20 applicants, and contacts are stripped server-side. Never add secrets to code or docs.
