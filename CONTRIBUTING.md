# Contribuindo com o Real Backup

Obrigado pelo interesse! Este projeto aceita issues e pull requests.

## Fluxo

1. Abra uma issue descrevendo o bug ou a feature antes de codar mudanças grandes.
2. Crie um branch a partir de `main`: `feat/nome-curto` ou `fix/nome-curto`.
3. Rode `bun install` e `bun dev` localmente.
4. Garanta que `bun lint` passa.
5. Abra o PR com descrição clara, screenshots/GIFs se for UI, e referência à issue.

## Convenções de commit

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat: …` — nova funcionalidade
- `fix: …` — correção de bug
- `docs: …` — só documentação
- `refactor: …`, `chore: …`, `test: …`, `perf: …`

## Migrations do banco

- **Nunca** edite arquivos existentes em `supabase/migrations/`.
- Crie um novo arquivo com timestamp (`YYYYMMDDHHMMSS_descricao.sql`).
- Para tabelas em `public`: inclua `GRANT` e `ENABLE ROW LEVEL SECURITY` + políticas na mesma migration.

## Estilo de código

- TypeScript estrito — sem `any` desnecessário.
- Componentes pequenos e focados.
- Use tokens semânticos do `src/styles.css` (não hardcode cores).
- Server logic em `createServerFn` (não use Edge Functions para lógica interna).

## Segurança

Encontrou uma falha? **Não abra issue pública**. Siga [`SECURITY.md`](SECURITY.md).