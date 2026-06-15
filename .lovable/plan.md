# Documentação para repositório GitHub — Real Backup

Hoje o projeto não tem README nem qualquer documentação. Vou gerar um conjunto de arquivos prontos para um repositório público/privado no GitHub.

## Arquivos a criar

### Raiz do repositório
- **`README.md`** — documento principal, em português, com:
  - Descrição do app (backup E2E criptografado com S3 multi-região)
  - Badges (stack: TanStack Start, React 19, Vite, Tailwind v4, Supabase, AWS S3)
  - Funcionalidades (upload com compressão+AES-GCM, deduplicação por hash, lifecycle Glacier, multi-região, auto-unlock por dispositivo, quotas, retenção)
  - Stack técnico e arquitetura (alto nível, com diagrama ASCII cliente ↔ TanStack server fns ↔ Supabase + S3)
  - Pré-requisitos (Node/Bun, conta Lovable Cloud, conta AWS com IAM)
  - Setup local (clonar, `bun install`, variáveis de ambiente, `bun dev`)
  - Variáveis de ambiente (tabela com nome, escopo client/server, obrigatório, descrição)
  - Scripts disponíveis (`dev`, `build`, `start`, `lint`)
  - Modelo de segurança (E2E, PBKDF2+AES-GCM, verifier, chave nunca sai do dispositivo, IndexedDB para auto-unlock, RLS no banco, CORS S3 restrito)
  - Estrutura de pastas resumida
  - Deploy (Lovable + GitHub sync, opção self-host)
  - Licença e contribuição (links)

- **`LICENSE`** — MIT (padrão, ajustável depois se o usuário quiser outra).
- **`.env.example`** — todas as variáveis (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BACKUP_BUCKET_PREFIX`, `AWS_BACKUP_BUCKET` opcional, `APP_ALLOWED_ORIGINS`, `LOVABLE_API_KEY`) com placeholders e comentários — **sem valores reais**.
- **`CONTRIBUTING.md`** — fluxo de trabalho (branch, commits convencionais, PR, lint), como rodar localmente, política de migrations Supabase (apenas adicionar novos arquivos timestampados).
- **`SECURITY.md`** — como reportar vulnerabilidades, escopo (E2E, RLS, presigned URLs), o que não é considerado vulnerabilidade.
- **`CHANGELOG.md`** — esqueleto seguindo Keep a Changelog, com seção "Unreleased".

### Pasta `docs/`
- **`docs/architecture.md`** — fluxo detalhado: registro → derivação de chave → upload (gzip → AES-GCM → presigned PUT com `ContentLength` → `HeadObject` → registro no banco) → download → exclusão; tabelas do Supabase e papéis dos triggers.
- **`docs/security.md`** — modelo de ameaças, decisões (chave nunca no servidor, CORS S3 restrito por `APP_ALLOWED_ORIGINS`, quota verificada via `HeadObject`, RLS por `auth.uid()`), limites conhecidos (esquecer a senha = perda de dados).
- **`docs/aws-setup.md`** — passo a passo para criar usuário IAM, política mínima (`s3:CreateBucket`, `s3:PutBucketVersioning`, `s3:PutBucketCORS`, `s3:PutBucketLifecycleConfiguration`, `s3:ListBucket`, `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`, `s3:HeadObject`), regiões suportadas, dica de usar `AWS_BACKUP_BUCKET` para bucket único.
- **`docs/deployment.md`** — publicar via Lovable, conectar GitHub, opção self-host (Cloudflare Workers via TanStack Start), variáveis necessárias em cada ambiente.

### Atualizações em arquivos existentes
- **`.gitignore`** — verificar se já cobre `.env`, `node_modules`, `.tanstack`, `dist`, `.lovable`; complementar se faltar.

## O que NÃO será incluído
- Nenhum segredo real (chaves AWS, service role, JWTs) — só placeholders no `.env.example`.
- Sem referência a dashboards de Supabase nem IDs internos.
- Sem alteração de código de aplicação — só documentação.

## Pontos a confirmar
1. Idioma: **português** em todos os docs (consistente com a UI). Confirmar se prefere inglês ou bilíngue.
2. Licença: **MIT**. Confirmar ou indicar outra (Apache-2.0, proprietária, etc.).
3. Incluir badges shields.io no README (build, license, stack)? Padrão: sim.
