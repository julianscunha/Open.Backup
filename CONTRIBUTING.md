# Contributing to Open Backup

Thanks for your interest! This project welcomes issues and pull requests.

## Workflow

1. Open an issue describing the bug or feature before making large changes.
2. Create a branch from `main`: `feat/short-name` or `fix/short-name`.
3. Run `bun install` and `bun dev` locally.
4. Ensure `bun lint` passes.
5. Open the PR with clear description, screenshots/GIFs if UI-related, and reference the issue.

## Commit conventions

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat: …` — new feature
- `fix: …` — bug fix
- `docs: …` — documentation only
- `refactor: …`, `chore: …`, `test: …`, `perf: …`

## Database migrations

- **Never** edit existing files in `supabase/migrations/`.
- Create a new file with timestamp (`YYYYMMDDHHMMSS_description.sql`).
- For tables in `public` schema: include `GRANT` and `ENABLE ROW LEVEL SECURITY` + policies in the same migration file.

## Code style

- Strict TypeScript — no unnecessary `any`.
- Small, focused components.
- Use semantic design tokens from `src/styles.css` (don't hardcode colors).
- Server logic belongs in `createServerFn` (don't use Edge Functions for internal logic).

## Security

Found a vulnerability? **Do not open a public issue**. Follow [`SECURITY.md`](SECURITY.md).