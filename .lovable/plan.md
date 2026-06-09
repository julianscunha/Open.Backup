
# Continuação da implementação

A fundação já está pronta: tabelas (`profiles`, `files`, `backup_jobs`, `pricing`), Google + email auth ativados, AWS SDK instalado. Falta construir o app em cima disso.

## O que vou construir nesta etapa

### 1. Seed da tabela `pricing`
Preços S3 (Standard, Standard-IA, Glacier IR, Glacier, Deep Archive) para regiões: us-east-1, us-west-2, sa-east-1 (São Paulo), eu-west-1, eu-central-1, ap-southeast-1. Valores reais de novembro/2025.

### 2. Helpers de criptografia client-side (`src/lib/crypto.ts`)
- Deriva chave AES-GCM-256 a partir da senha do usuário + salt usando PBKDF2 (250k iter, WebCrypto)
- Mantém a chave em memória (nunca persistida)
- Funções: `deriveKey(password, saltB64)`, `encryptFile(file, key)` → `{ blob, ivB64 }`, `decryptBlob(blob, ivB64, key)`, `sha256(file)`, `encryptString` / `decryptString` (para nomes de arquivo)
- Provider React (`EncryptionKeyProvider`) para guardar a chave durante a sessão; ao recarregar a página o usuário precisa redigitar a senha (modal "desbloquear")

### 3. Server functions (TanStack Start, `src/lib/*.functions.ts`)
- `getOrCreateBucket(region)` → cria bucket `{prefix}-{region}-{userId-shard}` com versioning + lifecycle (Standard → IA após N dias → Glacier) + CORS, e retorna o nome
- `presignUpload({ region, key, contentType })` → URL pré-assinada PUT (15 min)
- `presignDownload({ fileId })` → URL pré-assinada GET
- `checkExistingHashes({ hashes })` → retorna quais já existem (dedup)
- `registerFile({...metadados})` → grava em `files`, checa quota
- `headObject({ fileId })` → consulta `last_modified` no S3 para detecção de conflito
- `deleteFile({ fileId })`
- Todas usam `requireSupabaseAuth`; bucket prefix vem de `process.env.AWS_BACKUP_BUCKET_PREFIX`

### 4. Estimativa de custos (`src/lib/cost.ts`)
Função pura que recebe `{ bytes, region, storageClass, retentionDays }` e retorna `{ storageCost, requestCost, transferCost, totalEstimate, monthly }`. Reutilizada na tela de upload (preview) e dashboard (atual + projetado).

### 5. Rotas e UI (TanStack Start)

```
src/routes/
├── __root.tsx               (atualizar: provider de cripto + onAuthStateChange)
├── index.tsx                (landing → redireciona logado p/ dashboard, senão p/ /auth)
├── auth.tsx                 (signin/signup email + Google; modal de senha de cripto)
└── _authenticated/
    ├── route.tsx            (gerenciado, já existe após config de auth)
    ├── dashboard.tsx        (volume, custo atual, custo projetado, breakdown por categoria/região)
    ├── upload.tsx           (drag-and-drop + webkitdirectory; preview de custos; barra de progresso; conflito nuvem-vs-local)
    ├── files.tsx            (layout com sidebar de categorias; default = "Tudo")
    ├── files.photos.tsx     (galeria de thumbnails)
    ├── files.videos.tsx     (grid com player)
    ├── files.documents.tsx  (lista com viewer PDF inline)
    ├── files.other.tsx      (lista genérica c/ download)
    └── settings.tsx         (região padrão, classe de storage, retenção em dias/meses/anos, exibição da quota)
```

### 6. Componentes compartilhados
- `<AppShell>` com sidebar (Dashboard / Upload / Arquivos / Configurações), header com email e botão sair
- `<QuotaBar>` exibe used/total e bloqueia upload acima da quota
- `<UnlockEncryptionModal>` aparece quando a chave não está em memória
- `<CostBreakdown>` reutilizável

### 7. Wiring final
- `src/start.ts`: adicionar `attachSupabaseAuth` ao `functionMiddleware`
- `__root.tsx`: subscriber único de `onAuthStateChange` que invalida o router

## Fluxos cobertos

| Fluxo do usuário | Como funciona |
|---|---|
| Cadastro/login | Email/senha ou Google. Trigger cria `profiles` com salt. |
| Primeiro upload | Modal pede senha → deriva chave → upload usa essa chave. |
| Upload otimizado | SHA-256 local → check hashes existentes → preview de custo → confirma → criptografa → presign PUT → grava metadata. Arquivos duplicados são "deduplicados" silenciosamente. |
| Conflito | Antes de re-uploadar um arquivo já existente com o mesmo nome, comparamos `HeadObject.LastModified` com `updated_at` local; se nuvem mais recente → modal "Manter versão da nuvem (recomendado) / Sobrescrever". |
| Custos | Calculados ao indexar (antes do upload) e no dashboard usando preços + retenção. Mostra mensal e total no período. |
| Organização por tipo | `category` derivada de MIME no momento do upload; cada categoria tem rota e viewer próprio. |
| Quota | Default 10 GB por usuário, bloqueia upload acima disso (proteção contra custos descontrolados na sua conta AWS). |

## Fora desta iteração (sigo em fases seguintes)

- App desktop/mobile com sincronismo em background (precisa Electron/Tauri)
- Restore de pastas inteiras como ZIP
- Compartilhamento entre usuários e billing por usuário
- Geração de thumbnails de vídeo (no MVP só foto)

## O que você ainda precisa fazer

1. **Adicionar os secrets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_BACKUP_BUCKET_PREFIX`** quando puder — o app não cria buckets nem faz upload sem eles. O resto da UI (auth, dashboard, navegação) funciona sem.
2. Confirmar que o usuário IAM dessas credenciais tem permissão para: `s3:CreateBucket`, `s3:PutBucketVersioning`, `s3:PutBucketCORS`, `s3:PutLifecycleConfiguration`, `s3:PutObject`, `s3:GetObject`, `s3:HeadObject`, `s3:DeleteObject` no prefixo escolhido.

Confirma que posso seguir com tudo isso?
