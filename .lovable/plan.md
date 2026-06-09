
# Sistema de Backup E2E para AWS S3 — MVP Web

App web responsivo (TanStack Start + Lovable Cloud) onde o usuário autentica, faz upload de arquivos pelo navegador, e os arquivos são criptografados no dispositivo antes de subir para um bucket S3 nosso (multi-tenant, isolado por prefixo de usuário). Cálculo de custos por região/classe/retenção, dashboard de uso, e UI específica por tipo (fotos / documentos / outros). Apps desktop/mobile com sincronismo em background ficam para fases futuras.

## Escopo desta fase (MVP web)

1. **Autenticação** — Email/senha + Google via Lovable Cloud. Tabela `profiles` com chave de criptografia derivada da senha do usuário (salt armazenado, chave nunca enviada ao servidor).
2. **Onboarding de criptografia** — Na primeira autenticação, deriva chave mestra (PBKDF2/Argon2 no browser via WebCrypto) a partir da senha + salt. Avisa claramente que perder a senha = perder os dados.
3. **Configurações de backup** — Seleção de:
   - Região AWS (us-east-1, sa-east-1, eu-west-1, etc.)
   - Classe de storage padrão (Standard) + política de lifecycle (mover para IA após N dias, Glacier após M dias)
   - Tempo de retenção (dias/meses/anos) — usado tanto para lifecycle quanto para estimativa
4. **Upload e sincronismo otimizado**
   - UI de drag-and-drop / file picker (múltiplos arquivos e pastas via `webkitdirectory`)
   - Para cada arquivo: hash SHA-256 do conteúdo original calculado no browser → consulta servidor se já existe (deduplicação) → se novo, criptografa (AES-GCM com chave derivada) → upload direto ao S3 via URL pré-assinada
   - Registro em `files` (metadados: nome original criptografado, hash, tamanho, tipo MIME, pasta lógica, região, classe storage, data upload, ETag S3, versão)
   - "Resync": compara hash local com `files` — só sobe o que mudou
5. **Resolução de conflito (nuvem mais recente)**
   - S3 versioning habilitado no bucket
   - Ao re-sincronizar, compara `last_modified` do S3 com `updated_at` local. Se nuvem é mais recente, mostra diálogo: "Arquivo na nuvem é mais recente, baixar?" — prioriza a versão mais recente conforme solicitado
6. **Estimativa de custos**
   - Tabela de preços por região/classe armazenada em `pricing` (seed inicial; atualizável manualmente)
   - Indexação prévia: ao selecionar arquivos para upload, soma volume e mostra estimativa antes de confirmar
   - Cálculo: `volume_GB × preço_por_GB_mês × meses_de_retenção` + custos estimados de requests PUT/GET + transferência out
   - Dashboard mostra: volume atual, custo mensal atual, custo projetado conforme retenção escolhida
7. **Organização automática por tipo**
   - Detecção por MIME/extensão → categorias: **Fotos** (galeria com thumbnails — thumbnail gerado e criptografado no browser antes do upload), **Vídeos** (player), **Documentos** (PDF/Office com viewer embutido), **Outros** (lista)
   - Navegação lateral por categoria + por pasta original
8. **Dashboard** — Volume total, breakdown por categoria/região/classe, custo atual, custo projetado por retenção, contagem de arquivos, últimas atividades

## Stack e infraestrutura

- **Frontend**: TanStack Start + React + Tailwind + shadcn/ui. WebCrypto API para criptografia client-side. `Suspense` + TanStack Query para data fetching.
- **Backend**: Lovable Cloud (Supabase) para auth, banco e RLS. Server functions (`createServerFn`) para emitir URLs pré-assinadas S3 e consultar metadados S3.
- **AWS**: 1 bucket por região configurada (criados sob demanda), com versioning, lifecycle rules e CORS. Credenciais AWS armazenadas como secrets do projeto (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`). Prefixo por usuário: `users/{user_id}/...`.
- **SDK**: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` em server functions.

## Schema do banco (Lovable Cloud)

- `profiles` — `id`, `email`, `display_name`, `encryption_salt`, `default_region`, `default_storage_class`, `retention_days`
- `files` — `id`, `user_id`, `folder_path`, `original_name_encrypted`, `content_hash`, `size_bytes`, `mime_type`, `category` (photo/video/document/other), `region`, `storage_class`, `s3_key`, `s3_version_id`, `s3_etag`, `last_modified_cloud`, `created_at`, `updated_at`
- `backup_jobs` — histórico de syncs (id, user_id, started_at, finished_at, files_uploaded, bytes_uploaded, status)
- `pricing` — `region`, `storage_class`, `price_per_gb_month`, `price_put_per_1k`, `price_get_per_1k`, `price_transfer_out_per_gb`
- RLS: usuário só vê suas próprias linhas em `files`/`backup_jobs`/`profiles`

## Fluxo de upload (resumo técnico)

```text
[browser] selecionar arquivos
   → calcular SHA-256 de cada arquivo
   → POST /api/check-existing (server fn) → retorna lista de hashes já existentes
   → mostrar estimativa de custos (volume novo × preço × retenção)
   → usuário confirma
   → para cada novo arquivo:
       criptografar (AES-GCM, IV aleatório por arquivo)
       POST /api/presign-upload → URL pré-assinada para s3_key = users/{uid}/{hash}
       PUT direto no S3
       POST /api/register-file → insere em `files`
   → atualizar dashboard
```

## Itens explicitamente fora desta fase

- App desktop (Electron/Tauri) e mobile nativo com sync em background — fase 2
- Cobrança/billing dos usuários pelo uso da AWS — fase 2 (Stripe metered billing)
- Compartilhamento entre usuários
- Restore em lote / download de pastas inteiras como ZIP (apenas download por arquivo no MVP)
- Edição online de documentos

## Riscos a comunicar ao usuário

- **Perda de senha = perda de dados** (criptografia E2E, sem recuperação possível) — exigir confirmação explícita no onboarding
- **Custos AWS na nossa conta** — precisa de limites/alertas de uso por usuário antes de abrir publicamente, senão um usuário pode gerar conta alta. Sugiro adicionar uma **quota por usuário** (ex: 10 GB grátis no MVP) já nesta fase.
- **Preços hardcoded em `pricing`** — desatualizam; precisam ser revisados periodicamente

## Pergunta antes de implementar

Confirma a quota gratuita de 10 GB por usuário no MVP? Sem isso, qualquer pessoa autenticando pode gerar custos ilimitados na sua conta AWS.
