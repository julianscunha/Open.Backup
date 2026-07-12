# Open Backup

A secure, open-source backup solution for photos, videos, and files with **end-to-end encryption (E2E)** and **multi-region Amazon S3 storage**. The server never sees your files in plain text — your encryption password and key never leave your device.

![Stack](https://img.shields.io/badge/stack-TanStack_Start_%2B_React_19-blue)
![Backend](https://img.shields.io/badge/backend-Supabase-3ECF8E)
![Storage](https://img.shields.io/badge/storage-AWS_S3-FF9900)
![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **E2E Encryption**: AES-GCM 256, key derived via PBKDF2 (SHA-256, 250k iterations) with per-user salt.
- **Optimized upload**: optional gzip compression + encryption + direct S3 upload via presigned URL.
- **Deduplication**: identical files (same hash) are not re-uploaded.
- **Multi-region**: `us-east-1`, `us-west-2`, `sa-east-1`, `eu-west-1`, `eu-central-1`, `ap-southeast-1`.
- **Auto-tiering**: lifecycle rule automatically moves objects to **GLACIER** after 30 days (minimum long-term cost).
- **Device-level auto-unlock**: derived key stored in local IndexedDB, so the app opens unlocked on return visits — no re-transmission to server.
- **Quota & retention**: per-user limits enforced server-side via `HeadObject` (doesn't trust client).
- **Preview**: photo thumbnails and inline video player in the file dashboard.
- **Installable PWA**: installable on Android/iOS, offline shell, and resilient upload queue that auto-resumes when network returns.
- **Deep-link support**: deep links (`/files`, `/dashboard`, etc.) opened from the PWA icon return to the correct destination after login.

## Stack

- **Frontend**: React 19 + TanStack Start v1 + Vite 7 + Tailwind v4 + shadcn/ui
- **Backend**: TanStack `createServerFn` (no Edge Functions) running on Cloudflare Workers
- **DB/Auth**: Supabase (Postgres + RLS, Auth)
- **Storage**: Amazon S3 (encrypted by client before upload)

## Architecture (High-Level)

```text
┌────────────┐   plaintext never sent    ┌──────────────────┐
│  Browser   │ ─── gzip ─► AES-GCM ─────►│  S3 (presigned)  │
│  (key in   │                           └──────────────────┘
│  IndexedDB)│        encrypted metadata
│            │ ──────────────────────────► ┌──────────────────┐
│            │ ◄─── presigned URL ─────── │ TanStack server  │
└────────────┘                            │   functions      │
                                          │  (Workers + RLS) │
                                          └────────┬─────────┘
                                                   │
                                            ┌──────▼──────┐
                                            │  Supabase   │
                                            │ (Postgres)  │
                                            └─────────────┘
```

Details: [`docs/architecture.md`](docs/architecture.md).

## Prerequisites

- Node 20+ or Bun 1.1+
- Supabase project (migrations can be applied manually via dashboard)
- AWS account with IAM user and S3 permissions — see [`docs/aws-setup.md`](docs/aws-setup.md)

## Local Setup

```bash
git clone https://github.com/yourusername/open.backup.git
cd open.backup
bun install
cp .env.example .env   # fill in your values
bun dev
```

App will run at `http://localhost:3000`.

## Environment Variables

| Variable                        | Scope  | Required | Description                                                 |
| ------------------------------- | ------ | -------- | ----------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | client | yes      | Your Supabase project URL                                   |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | client | yes      | Supabase public (anon) key                                  |
| `VITE_SUPABASE_PROJECT_ID`      | client | yes      | Supabase project ID                                         |
| `SUPABASE_URL`                  | server | yes      | Server-side mirror of the URL                               |
| `SUPABASE_PUBLISHABLE_KEY`      | server | yes      | Server-side mirror of the anon key                          |
| `SUPABASE_SERVICE_ROLE_KEY`     | server | yes      | Service role key — **NEVER expose to client**               |
| `AWS_ACCESS_KEY_ID`             | server | yes      | IAM credential with S3 permission                           |
| `AWS_SECRET_ACCESS_KEY`         | server | yes      | IAM credential                                              |
| `AWS_BACKUP_BUCKET_PREFIX`      | server | yes      | Prefix for creating per-region buckets                      |
| `AWS_BACKUP_BUCKET`             | server | optional | If set, uses this single bucket across all regions          |
| `APP_ALLOWED_ORIGINS`           | server | recommended | Allowed origins for S3 CORS (comma-separated)              |
| `VITE_SITE_URL`                 | client | recommended | Public URL for canonical tags, OpenGraph, and sitemap.xml  |

`.env.example` contains all of these with placeholders.

## Scripts

| Command      | What it does                               |
| ------------ | ------------------------------------------ |
| `bun dev`    | dev server (Vite + TanStack Start)         |
| `bun build`  | production build (Workers + client)        |
| `bun start`  | run the production build locally           |
| `bun lint`   | ESLint                                     |

## Security Model (Summary)

- Server stores only `encryption_salt` (public) and `encryption_verifier` (test ciphertext). Never the password or key.
- AES-GCM 256 with random IV per file; file names are also encrypted.
- Presigned URLs have a fixed `ContentLength` — client cannot forge size to bypass quota.
- S3 bucket CORS is restricted to `APP_ALLOWED_ORIGINS` (no wildcard `*`).
- Row-level security (RLS) on all tables, scoped to `auth.uid()`.
- Auto-unlock stores the key **only on the device** (IndexedDB), never on the server.

Detailed security model and threat analysis: [`docs/security.md`](docs/security.md) and [`SECURITY.md`](SECURITY.md).

## Project Structure

```text
src/
├── routes/               # File-based routing (TanStack)
│   ├── __root.tsx
│   ├── index.tsx
│   ├── auth.tsx
│   └── _authenticated/   # protected subtree
├── components/           # UI components (shadcn/ui)
├── lib/
│   ├── crypto.ts         # PBKDF2 + AES-GCM helpers
│   ├── deviceKeyStore.ts # IndexedDB for device-level auto-unlock
│   ├── aws.server.ts     # S3 SDK (server-only)
│   └── s3.functions.ts   # createServerFn handlers (presign, register, etc.)
├── integrations/supabase # Auto-generated Supabase clients
└── styles.css            # Design tokens (Tailwind v4)
docs/                     # Detailed documentation
```

## Deployment

- **Self-hosted (GitHub + Cloudflare Workers + AWS S3)**: recommended path, step-by-step guide in [`docs/self-host-github-aws.md`](docs/self-host-github-aws.md).
- **AWS-only (Lambda + S3 + CloudFront)**: also covered in the same guide.

## Install on Mobile (PWA)

Open Backup is installable on Android and iOS without the Play Store — just open the URL in your browser and use **"Install app"** (Chrome/Edge) or **"Add to Home Screen"** (Safari iOS). See [`docs/install-android.md`](docs/install-android.md) for detailed steps.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## License

[MIT](LICENSE).