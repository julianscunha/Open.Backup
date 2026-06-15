# Modelo de segurança

## Premissas

- O servidor é **untrusted** para conteúdo: assume-se que um administrador hostil ou um vazamento total do banco não deve revelar arquivos.
- O dispositivo do usuário é trusted enquanto a sessão estiver ativa. Comprometimento do dispositivo expõe a chave (intencional — não há recuperação server-side).
- A senha de criptografia é separada da senha de login. Esquecê-la = perda de dados.

## Criptografia

| Item            | Algoritmo / Parâmetro                              |
| --------------- | -------------------------------------------------- |
| KDF             | PBKDF2-HMAC-SHA256, 200.000 iterações, sal 16 B    |
| Chave           | AES-GCM 256 bits                                   |
| IV              | 12 bytes aleatórios por arquivo (incl. nome)       |
| Verifier        | Cifra de string fixa, guardada em `profiles`       |
| Nome do arquivo | Cifrado (`original_name_encrypted`)                |

A chave **nunca** é enviada ao servidor. O salt e o verifier sim — ambos são públicos por design.

## Defesas server-side

- **RLS** habilitada em `files`, `backup_jobs`, `profiles`; políticas exigem `auth.uid() = user_id` (ou `id` em `profiles`).
- **`pricing`** é o único `SELECT` público (preços não são sensíveis).
- **Quotas**: `presignUploadFn` valida + trava `ContentLength` na URL pré-assinada; `registerFile` re-confere com `HeadObject` no S3 antes de incrementar `used_bytes`. Cliente não consegue mentir.
- **Per-object cap**: 5 GiB por arquivo (constante no servidor).
- **CORS S3**: origens vêm de `APP_ALLOWED_ORIGINS` / `APP_ORIGIN`. Sem variável → CORS fechado (`"null"`), não wildcard.
- **Presigned URL expira em 15 min**.
- **Service role**: usada só dentro de funções server-only via `await import("@/integrations/supabase/client.server")` — nunca importada em código que chega ao bundle do navegador.

## Auto-unlock

- Chave derivada é exportada como `raw` AES key e gravada em `IndexedDB` (`real-backup-keys`, escopada por `userId`).
- Em mount, o app valida a chave contra `encryption_verifier` antes de aceitá-la. Se falhar, limpa e pede senha.
- `SIGNED_OUT` chama `clearDeviceKey` → chave removida do dispositivo.
- Outros dispositivos / browsers continuam pedindo a senha uma vez.

## O que está fora do modelo

- Compartilhamento entre usuários (todo arquivo é privado).
- Recuperação de senha de criptografia (sem backup de chave, não há como).
- Proteção contra malware no dispositivo do usuário.
- Privacidade de metadata estatística (tamanhos, contagens, regiões) — visível ao operador do banco.

## Limites conhecidos

- Restore de objetos em GLACIER ainda não é automatizado.
- Auditoria de acesso (quem rodou qual server fn quando) depende dos logs do Workers/Supabase.