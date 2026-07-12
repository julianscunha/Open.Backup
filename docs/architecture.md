# Architecture

## Overview

Open Backup is a single-page app with selective server-side rendering (TanStack Start) that performs all encryption in the browser. The server (Cloudflare Workers via `createServerFn`) only handles metadata and presigned URLs — never plain-text bytes.

```text
┌─────────── Browser ──────────────┐    ┌─── Workers / TanStack ───┐    ┌─── Supabase ───┐
│  Auth + UI                       │◄──►│  createServerFn          │◄──►│  Postgres+RLS  │
│  Crypto (WebCrypto)              │    │  requireSupabaseAuth     │    │  Auth          │
│  Compression (gzip)              │    │  presign S3              │    └────────────────┘
│  IndexedDB (device-level key)    │    │  HeadObject verification │
└──────────────┬───────────────────┘    └────────────┬─────────────┘
               │ presigned PUT/GET                   │
               ▼                                     │
        ┌──────────────┐  ◄──────────────────────────┘
        │   AWS S3     │
        │  (multi-reg) │
        └──────────────┘
```

## Key derivation

1. On first access, user sets an **encryption password** (separate from login password).
2. Server has already generated a random `encryption_salt` (16 bytes, at user signup).
3. Client runs **PBKDF2-SHA256, 250k iterations** → AES-GCM 256 key.
4. Client encrypts a fixed verification string → stores in `profiles.encryption_verifier`.
5. On future logins, server sends `salt + verifier`; client validates password locally.
6. Derived key goes to `IndexedDB` (scoped to `userId`) → device-level auto-unlock.

## Upload

```text
file → [gzip if beneficial] → [AES-GCM with random IV] → encrypted blob
              │
              ├── presignUploadFn({ region, content_hash, encrypted_size_bytes })
              │       ↳ validates quota, generates PUT URL with fixed ContentLength
              │
              ├── PUT to S3 (presigned URL, 15 min expiry)
              │
              └── registerFile({ s3_key, iv, ... })
                      ↳ HeadObject checks actual size
                      ↳ re-validates quota
                      ↳ saves to `files`
```

Details:

- Deduplication via `content_hash` (SHA-256 of plaintext, computed client-side).
- `original_name_encrypted` stores the encrypted name; `original_name_hint` stores only the extension for UI.
- Trigger `update_used_bytes` keeps `profiles.used_bytes` in sync.

## Download

1. Client calls `presignDownload({ file_id })`.
2. Server returns `{ url, iv, mime_type, original_name_encrypted, compressed }`.
3. Client downloads, decrypts with in-memory key, and (if `compressed`) decompresses with gunzip.

## Deletion

`deleteFile` deletes the S3 object first, then the database row. S3 failures don't block row deletion (the object can be cleaned up by lifecycle rules later).

## Storage classes and lifecycle

- Upload selects storage class via `pickStorageClass(retention_days, category)`.
- Newly created buckets receive a rule: after 30 days, objects under `users/` move to `GLACIER`.
- Restoring from GLACIER is manual (not yet automated — future improvement).

## Key tables

| Table        | Purpose                                                       |
| ------------ | ------------------------------------------------------------- |
| `profiles`   | User profile, quota, `encryption_salt`, `encryption_verifier` |
| `files`      | Encrypted metadata, S3 pointer (`region/bucket/key`), `iv`    |
| `backup_jobs`| Batch upload job history and errors                           |
| `pricing`    | Public pricing table per region and storage class             |

## Server functions

In `src/lib/s3.functions.ts`:

- `getMyProfile`, `updateProfileSettings`
- `setEncryptionVerifier`, `changeEncryptionVerifier`
- `listMyFiles`, `checkExistingHashes`
- `presignUploadFn`, `registerFile`, `presignDownload`, `headFile`, `deleteFile`
- `awsConfigured`
- `getPricing`

All use `requireSupabaseAuth` (RLS enforced for the logged-in user).

## PWA, offline shell, and upload queue

- **Manifest**: `public/manifest.webmanifest` (`start_url: /dashboard?source=pwa`, `display: standalone`, icons 192/512 + maskable).
- **Service worker**: generated via `vite-plugin-pwa` (`generateSW`). Strategies:
  - `NetworkFirst` for HTML (never cache-first for navigations).
  - `StaleWhileRevalidate` for `/assets/*`, manifest, icons, and fonts.
  - Excludes `/api/*`, `/_serverFn/*`, and `/~oauth` from caching.
- **Registration**: `src/lib/pwa-register.ts` only registers in real production — blocks dev and iframe execution.
- **Upload queue**: `src/lib/upload-queue.ts` persists `Blob + metadata` in IndexedDB (`pendingUploads`). Retry with exponential backoff (1s → 30s, up to 6 attempts); auto-resumes on `online` event and app reopen.
- **Post-login redirect**: `_authenticated/route.tsx` sends `?redirect=<path>` to `/auth`; `auth.tsx` validates (same-origin, starts with `/`) and navigates after login.