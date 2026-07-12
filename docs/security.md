# Security Model

## Assumptions

- The server is **untrusted** for file content: assume that a malicious administrator or complete database breach should not reveal files.
- User's device is trusted while the session is active. Device compromise exposes the key (intentional — no server-side key recovery).
- Encryption password is separate from login password. Forgetting it = data loss.

## Cryptography

| Item                | Algorithm / Parameter                  |
| ------------------- | -------------------------------------- |
| KDF                 | PBKDF2-HMAC-SHA256, 250k iterations, 16B salt |
| Key                 | AES-GCM 256 bits                       |
| IV                  | 12 random bytes per file (incl. names) |
| Verifier            | Fixed string ciphertext, stored in `profiles` |
| File name           | Encrypted (`original_name_encrypted`)  |

The key is **never** sent to the server. Salt and verifier are — both are public by design.

## Server-side defenses

- **RLS** enabled on `files`, `backup_jobs`, `profiles`; policies require `auth.uid() = user_id` (or `id` on `profiles`).
- **`pricing`** is the only public `SELECT` (prices aren't sensitive).
- **Quotas**: `presignUploadFn` validates and locks `ContentLength` in the presigned URL; `registerFile` re-checks with `HeadObject` on S3 before incrementing `used_bytes`. Client cannot lie.
- **Per-object cap**: 5 GiB per file (server constant).
- **S3 CORS**: origins come from `APP_ALLOWED_ORIGINS` / `APP_ORIGIN`. Without the variable → CORS closed (`"null"`), no wildcard.
- **Presigned URLs expire in 15 minutes**.
- **Service role**: used only inside server-only functions via dynamic `await import("@/integrations/supabase/client.server")` — never imported in browser-bundle code.

## Device-level auto-unlock

- Derived key is exported as `raw` AES key and stored in `IndexedDB` (`open-backup-keys`, scoped by `userId`).
- On mount, app validates key against `encryption_verifier` before accepting it. If validation fails, key is cleared and password is re-requested.
- `SIGNED_OUT` calls `clearDeviceKey` → key is removed from the device.
- Other devices/browsers continue to ask for password once each.

## Out of scope

- User-to-user file sharing (all files are private).
- Encryption password recovery (without key backup, it's impossible).
- Protection against malware on user's device.
- Privacy of statistical metadata (file sizes, counts, regions) — visible to database operator.

## Known limitations

- GLACIER restore is not yet automated.
- Access audit trail (who ran which server function when) depends on Workers/Supabase logs.