# Real Backup

Backup pessoal de fotos, vídeos e arquivos com **criptografia ponta a ponta (E2E)** e armazenamento em **Amazon S3 multi-região**. O servidor nunca enxerga seus arquivos em claro — sua senha e a chave de criptografia jamais saem do seu dispositivo.

![Stack](https://img.shields.io/badge/stack-TanStack_Start_%2B_React_19-blue)
![Backend](https://img.shields.io/badge/backend-Supabase-3ECF8E)
![Storage](https://img.shields.io/badge/storage-AWS_S3-FF9900)
![License](https://img.shields.io/badge/license-MIT-green)

## Funcionalidades

- **E2E**: AES-GCM 256, chave derivada via PBKDF2 (SHA-256, 200k iterações) com sal único por usuário.
- **Upload otimizado**: compressão gzip opcional + criptografia + upload direto ao S3 via URL pré-assinada.
- **Deduplicação**: arquivos idênticos (mesmo hash) não são re-enviados.
- **Multi-região**: `us-east-1`, `us-west-2`, `sa-east-1`, `eu-west-1`, `eu-central-1`, `ap-southeast-1`.
- **Auto-tiering**: regra de ciclo de vida move objetos para **GLACIER** após 30 dias (custo mínimo de longo prazo).
- **Auto-unlock por dispositivo**: a chave derivada fica em IndexedDB local, então o app abre desbloqueado em visitas seguintes — sem reenviar para o servidor.
- **Quota e retenção**: limite por usuário verificado no servidor via `HeadObject` (não confia no cliente).
- **Visualização**: miniaturas de fotos e mini-reprodutor de vídeo direto no painel de arquivos.
- **PWA instalável**: app installable em Android/iOS, shell offline e fila de upload resiliente que retoma sozinha quando a rede volta.
- **Login com redirect**: deep links (`/files`, `/dashboard`, etc.) abertos pelo ícone do PWA voltam ao destino correto após login.

## Stack

- **Frontend**: React 19 + TanStack Start v1 + Vite 7 + Tailwind v4 + shadcn/ui
- **Backend**: TanStack `createServerFn` (sem Edge Functions) rodando em Cloudflare Workers
- **DB/Auth**: Supabase (Postgres + RLS, Auth)
- **Storage**: Amazon S3 (criptografado pelo cliente antes de subir)

## Arquitetura (alto nível)

```text
┌────────────┐   bytes claros nunca saem    ┌──────────────────┐
│  Navegador │ ─── gzip ─► AES-GCM ────────►│  S3 (presigned)  │
│  (chave em │                              └──────────────────┘
│  IndexedDB)│        metadata cifrada
│            │ ───────────────────────────► ┌──────────────────┐
│            │ ◄─── presigned URL ───────── │ TanStack server  │
└────────────┘                              │   functions      │
                                            │  (Workers + RLS) │
                                            └────────┬─────────┘
                                                     │
                                              ┌──────▼──────┐
                                              │  Supabase   │
                                              │ (Postgres)  │
                                              └─────────────┘
```

Detalhes: [`docs/architecture.md`](docs/architecture.md).

## Pré-requisitos

- Node 20+ ou Bun 1.1+
- Conta Supabase (ou Lovable Cloud) com as migrations aplicadas (`supabase/migrations/`)
- Conta AWS com usuário IAM e permissões S3 — ver [`docs/aws-setup.md`](docs/aws-setup.md)

## Setup local

```bash
git clone <seu-fork>
cd real-backup
bun install
cp .env.example .env   # preencher os valores
bun dev
```

App em `http://localhost:3000`.

## Variáveis de ambiente

| Nome                            | Escopo | Obrigatório | Descrição                                                |
| ------------------------------- | ------ | ----------- | -------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | client | sim         | URL do projeto Supabase                                  |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | client | sim         | Chave pública (anon) do Supabase                         |
| `VITE_SUPABASE_PROJECT_ID`      | client | sim         | ID do projeto Supabase                                   |
| `SUPABASE_URL`                  | server | sim         | Espelho server-side da URL                               |
| `SUPABASE_PUBLISHABLE_KEY`      | server | sim         | Espelho server-side da anon key                          |
| `SUPABASE_SERVICE_ROLE_KEY`     | server | sim         | Service role — **NUNCA expor ao cliente**                |
| `AWS_ACCESS_KEY_ID`             | server | sim         | Credencial IAM com permissão S3                          |
| `AWS_SECRET_ACCESS_KEY`         | server | sim         | Credencial IAM                                           |
| `AWS_BACKUP_BUCKET_PREFIX`      | server | sim         | Prefixo usado para criar buckets por região              |
| `AWS_BACKUP_BUCKET`             | server | não         | Se definido, usa este bucket único em qualquer região    |
| `APP_ALLOWED_ORIGINS`           | server | recomendado | Origens permitidas no CORS do S3 (separadas por vírgula) |
| `LOVABLE_API_KEY`               | server | opcional    | Necessário só se usar Lovable AI Gateway                 |

`.env.example` traz todos com placeholders.

## Scripts

| Comando      | O que faz                              |
| ------------ | -------------------------------------- |
| `bun dev`    | dev server (Vite + TanStack Start)     |
| `bun build`  | build de produção (Workers + client)   |
| `bun start`  | sobe o build localmente                |
| `bun lint`   | ESLint                                 |

## Modelo de segurança (resumo)

- Servidor armazena apenas `encryption_salt` (público) e `encryption_verifier` (cipher de teste). Nunca a senha ou a chave.
- AES-GCM 256 com IV aleatório por arquivo; nomes de arquivo também cifrados.
- URLs pré-assinadas têm `ContentLength` fixo — cliente não pode falsificar tamanho para burlar quota.
- CORS do bucket restrito por `APP_ALLOWED_ORIGINS` (sem `*`).
- RLS em todas as tabelas, escopada a `auth.uid()`.
- Auto-unlock guarda a chave **só no dispositivo** (IndexedDB), nunca no servidor.

Detalhes e modelo de ameaças: [`docs/security.md`](docs/security.md) e [`SECURITY.md`](SECURITY.md).

## Estrutura do projeto

```text
src/
├── routes/               # File-based routing (TanStack)
│   ├── __root.tsx
│   ├── index.tsx
│   ├── auth.tsx
│   └── _authenticated/   # subtree protegida por gate
├── components/           # UI (shadcn/ui)
├── lib/
│   ├── crypto.ts         # PBKDF2 + AES-GCM
│   ├── deviceKeyStore.ts # IndexedDB para auto-unlock
│   ├── aws.server.ts     # SDK S3 (server-only)
│   └── s3.functions.ts   # createServerFn (presign, register, etc.)
├── integrations/supabase # clientes auto-gerados
└── styles.css            # design tokens (Tailwind v4)
supabase/migrations/      # schema versionado
docs/                     # documentação detalhada
```

## Deploy

- **Lovable**: publique direto pelo botão *Publish*. A sincronização com GitHub é bidirecional — ver [`docs/deployment.md`](docs/deployment.md).
- **Self-host (GitHub + Cloudflare Workers + AWS S3)**: caminho recomendado, passo a passo em [`docs/self-host-github-aws.md`](docs/self-host-github-aws.md).
- **Self-host AWS-only (Lambda + S3 + CloudFront)**: também coberto no mesmo guia.

## Instalar no celular (PWA)

O Real Backup é instalável em Android e iOS sem precisar de Play Store — basta abrir no navegador e usar **"Instalar app"** (Chrome/Edge) ou **"Adicionar à Tela de Início"** (Safari iOS). Passo a passo em [`docs/install-android.md`](docs/install-android.md).

## Contribuição

Veja [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Licença

[MIT](LICENSE).