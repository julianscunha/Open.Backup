# Arquitetura

## Visão geral

O Real Backup é uma SPA com SSR seletivo (TanStack Start) que executa toda criptografia no navegador. O servidor (Cloudflare Workers via `createServerFn`) só lida com metadata e URLs pré-assinadas — nunca com bytes em claro.

```text
┌─────────── Navegador ────────────┐    ┌─── Workers / TanStack ───┐    ┌─── Supabase ───┐
│  Auth + UI                       │◄──►│  createServerFn          │◄──►│  Postgres+RLS  │
│  Crypto (WebCrypto)              │    │  requireSupabaseAuth     │    │  Auth          │
│  Compressão (gzip)               │    │  presign S3              │    └────────────────┘
│  IndexedDB (chave de dispositivo)│    │  HeadObject verifica     │
└──────────────┬───────────────────┘    └────────────┬─────────────┘
               │ presigned PUT/GET                   │
               ▼                                     │
        ┌──────────────┐  ◄──────────────────────────┘
        │   AWS S3     │
        │  (multi-reg) │
        └──────────────┘
```

## Derivação de chave

1. No primeiro acesso, usuário define uma **senha de criptografia** (separada da senha de login).
2. O servidor já tinha gerado um `encryption_salt` aleatório de 16 bytes (no `handle_new_user`).
3. Cliente roda **PBKDF2-SHA256, 200.000 iterações** → chave AES-GCM 256.
4. Cliente cifra uma string fixa de verificação → grava em `profiles.encryption_verifier`.
5. Em logins futuros, o servidor manda `salt + verifier`; o cliente valida a senha localmente.
6. Chave derivada vai para `IndexedDB` (escopada ao `userId`) → auto-unlock no mesmo dispositivo.

## Upload

```text
arquivo → [gzip se útil] → [AES-GCM com IV aleatório] → blob cifrado
              │
              ├── presignUploadFn({ region, content_hash, encrypted_size_bytes })
              │       ↳ valida quota, gera URL PUT com ContentLength fixo
              │
              ├── PUT direto no S3 (URL pré-assinada, 15 min)
              │
              └── registerFile({ s3_key, iv, ... })
                      ↳ HeadObject confere tamanho real
                      ↳ re-checa quota
                      ↳ grava em `files`
```

Detalhes:

- Deduplicação via `content_hash` (SHA-256 do plaintext, no cliente).
- `original_name_encrypted` é o nome cifrado; `original_name_hint` guarda só a extensão para UI.
- Trigger `update_used_bytes` mantém `profiles.used_bytes` em sincronia.

## Download

1. Cliente chama `presignDownload({ file_id })`.
2. Servidor devolve `{ url, iv, mime_type, original_name_encrypted, compressed }`.
3. Cliente baixa, decifra com a chave em memória e (se `compressed`) descomprime com gunzip.

## Exclusão

`deleteFile` apaga o objeto no S3 e depois a linha em `files`. Falhas em S3 não bloqueiam a remoção do registro (objeto pode ser limpo por lifecycle).

## Storage classes e lifecycle

- Upload escolhe a classe via `pickStorageClass(retention_days, category)`.
- Bucket recém-criado recebe regra: após 30 dias, move objetos sob `users/` para `GLACIER`.
- Reativação para download requer restore (não tratado automaticamente — futuro).

## Tabelas relevantes

| Tabela        | Função                                                          |
| ------------- | --------------------------------------------------------------- |
| `profiles`    | Perfil, quota, `encryption_salt`, `encryption_verifier`         |
| `files`       | Metadata cifrada, ponteiro S3 (`region/bucket/key`), `iv`, hash |
| `backup_jobs` | Histórico de jobs (uploads em lote, erros)                      |
| `pricing`     | Tabela pública de preços por região/classe                      |

## Server functions

Em `src/lib/s3.functions.ts`:

- `getMyProfile`, `updateProfileSettings`
- `setEncryptionVerifier`, `changeEncryptionVerifier`
- `listMyFiles`, `checkExistingHashes`
- `presignUploadFn`, `registerFile`, `presignDownload`, `headFile`, `deleteFile`
- `awsConfigured`
- `getPricing`

Todas usam `requireSupabaseAuth` (RLS aplicada como o usuário logado).

## PWA, offline shell e fila de upload

- **Manifest**: `public/manifest.webmanifest` (`start_url: /dashboard?source=pwa`, `display: standalone`, ícones 192/512 + maskable).
- **Service worker**: gerado via `vite-plugin-pwa` (`generateSW`). Estratégias:
  - `NetworkFirst` para HTML (nunca cache-first em navegações).
  - `StaleWhileRevalidate` para `/assets/*`, manifest, ícones e fontes.
  - Exclui `/api/*`, `/_serverFn/*` e `/~oauth` do cache.
- **Registro guardado**: `src/lib/pwa-register.ts` só registra em produção real — bloqueia dev, iframes e hostnames do Lovable preview (`id-preview--*`, `*.lovableproject.com`, etc.).
- **Fila de upload**: `src/lib/upload-queue.ts` persiste `Blob + metadata` em IndexedDB (`pendingUploads`). Retry com backoff exponencial (1s → 30s, até 6 tentativas), retomada automática no evento `online` e ao reabrir o app.
- **Redirect pós-login**: `_authenticated/route.tsx` envia `?redirect=<path>` para `/auth`; `auth.tsx` valida (mesma origem, começa com `/`) e navega após login.