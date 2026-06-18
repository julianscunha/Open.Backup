# Self-hosting via GitHub + AWS

Guia completo para hospedar o **Real Backup** usando seu próprio repositório GitHub e infraestrutura AWS, sem depender da publicação do Lovable.

Existem dois caminhos suportados. Escolha **um**:

| Caminho                           | Onde roda o servidor (server fns) | Onde roda o estático | Onde ficam os arquivos | Custo aprox. (uso pessoal) |
| --------------------------------- | --------------------------------- | -------------------- | ---------------------- | -------------------------- |
| **A. Cloudflare Workers + S3**    | Cloudflare Workers (free tier)    | Cloudflare           | AWS S3                 | ~US$ 0 + custo S3          |
| **B. AWS-only (Lambda + S3 + CF)**| AWS Lambda@Edge / Lambda + API GW | S3 + CloudFront      | AWS S3                 | ~US$ 1-5/mês + custo S3    |

Caminho A é o **recomendado** (mais simples, alinhado ao bundle nativo do TanStack Start). Caminho B é para quem precisa de tudo dentro da AWS por compliance.

---

## Pré-requisitos comuns

1. Conta GitHub.
2. Conta AWS com usuário IAM — siga [`aws-setup.md`](aws-setup.md) para a policy mínima.
3. Projeto Supabase (ou Lovable Cloud) com as migrations de `supabase/migrations/` aplicadas.
4. Bun 1.1+ local para testar antes de subir.

---

## Passo 1 — Subir o código para o GitHub

### Se o projeto está no Lovable

1. No editor Lovable, abra **Plus (+) → GitHub → Connect project**.
2. Autorize o Lovable GitHub App e escolha a organização.
3. Clique em **Create Repository**. A sincronização vira bidirecional.

### Se você baixou o ZIP

```bash
cd real-backup
git init
git remote add origin git@github.com:<usuario>/real-backup.git
git add . && git commit -m "initial"
git push -u origin main
```

---

## Passo 2 — Preparar AWS (S3 + IAM)

Detalhes em [`aws-setup.md`](aws-setup.md). Resumo:

1. **Usuário IAM** `real-backup-app` com a policy mínima, gerando `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`.
2. **Bucket**: deixe o app criar sob demanda (`AWS_BACKUP_BUCKET_PREFIX`) ou pré-crie um e use `AWS_BACKUP_BUCKET`.
3. **Regiões** habilitadas: `us-east-1`, `us-west-2`, `sa-east-1`, `eu-west-1`, `eu-central-1`, `ap-southeast-1` (o app cria buckets por região conforme demanda).
4. **CORS**: configurado automaticamente em `ensureBucket` usando `APP_ALLOWED_ORIGINS`. Inclua o domínio final + `http://localhost:3000` para dev.
5. **Lifecycle**: regra automática move objetos para GLACIER após 30 dias.

---

## Passo 3 — Variáveis de ambiente

Liste todas as variáveis em [`.env.example`](../.env.example). As de **cliente** (`VITE_*`) entram no **build**; as de **servidor** entram no **runtime do host**.

| Nome                            | Build (client) | Runtime (server) |
| ------------------------------- | -------------- | ---------------- |
| `VITE_SUPABASE_URL`             | ✅             | —                |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | ✅             | —                |
| `VITE_SUPABASE_PROJECT_ID`      | ✅             | —                |
| `SUPABASE_URL`                  | —              | ✅               |
| `SUPABASE_PUBLISHABLE_KEY`      | —              | ✅               |
| `SUPABASE_SERVICE_ROLE_KEY`     | —              | ✅ (secret)      |
| `AWS_ACCESS_KEY_ID`             | —              | ✅ (secret)      |
| `AWS_SECRET_ACCESS_KEY`         | —              | ✅ (secret)      |
| `AWS_BACKUP_BUCKET_PREFIX`      | —              | ✅               |
| `AWS_BACKUP_BUCKET` (opcional)  | —              | ✅               |
| `APP_ALLOWED_ORIGINS`           | —              | ✅               |

> `VITE_*` ficam **embutidas no JS público** após o build — nunca coloque chaves sensíveis lá.

---

## Caminho A — Cloudflare Workers + S3 (recomendado)

TanStack Start gera bundle compatível com Workers nativamente.

### A.1. Conta Cloudflare e Wrangler

```bash
bun add -g wrangler
wrangler login
```

### A.2. Configurar `wrangler.toml`

Crie na raiz do repo:

```toml
name = "real-backup"
main = ".output/server/index.mjs"
compatibility_date = "2024-12-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = ".output/public"
binding = "ASSETS"
```

### A.3. Cadastrar secrets (uma vez)

```bash
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_PUBLISHABLE_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put AWS_ACCESS_KEY_ID
wrangler secret put AWS_SECRET_ACCESS_KEY
wrangler secret put AWS_BACKUP_BUCKET_PREFIX
wrangler secret put APP_ALLOWED_ORIGINS
```

### A.4. CI/CD pelo GitHub Actions

Crie `.github/workflows/deploy.yml`:

```yaml
name: Deploy
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v1
      - run: bun install --frozen-lockfile
      - run: bun run build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_PUBLISHABLE_KEY: ${{ secrets.VITE_SUPABASE_PUBLISHABLE_KEY }}
          VITE_SUPABASE_PROJECT_ID: ${{ secrets.VITE_SUPABASE_PROJECT_ID }}
      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

Cadastre os secrets no GitHub: **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN` (token com permissão *Edit Cloudflare Workers*)
- `CLOUDFLARE_ACCOUNT_ID`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`

Push para `main` → build → deploy.

### A.5. Domínio customizado

Cloudflare Dashboard → Workers & Pages → seu worker → **Custom Domains → Add**. Aponte um domínio que esteja na sua conta Cloudflare. Atualize `APP_ALLOWED_ORIGINS` para incluir o domínio.

---

## Caminho B — AWS-only (S3 estático + Lambda + CloudFront)

Quando você precisa que **tudo** esteja na AWS.

### B.1. Visão geral

```text
Cliente → CloudFront → ┬─ S3 (assets estáticos: HTML, JS, CSS)
                       └─ Lambda Function URL (server fns SSR)
```

### B.2. Adapter

TanStack Start não tem adapter oficial para Lambda. Use o template comunitário [`@tanstack/start-server-aws-lambda`](https://github.com/TanStack/router/tree/main/examples) ou empacote `.output/server/index.mjs` como handler Node 20.x (o bundle gerado é ESM e usa `fetch` Web-standard, então um shim curto basta).

Esqueleto do handler (`lambda/index.mjs`):

```js
import { handler as ssr } from "../.output/server/index.mjs";
export const handler = async (event) => {
  const req = new Request(
    `https://${event.requestContext.domainName}${event.rawPath}${event.rawQueryString ? "?" + event.rawQueryString : ""}`,
    { method: event.requestContext.http.method, headers: event.headers,
      body: event.body ? Buffer.from(event.body, event.isBase64Encoded ? "base64" : "utf8") : undefined },
  );
  const res = await ssr(req);
  const body = Buffer.from(await res.arrayBuffer());
  return {
    statusCode: res.status,
    headers: Object.fromEntries(res.headers),
    isBase64Encoded: true,
    body: body.toString("base64"),
  };
};
```

### B.3. Infra (recomendado: AWS SAM ou Terraform)

Componentes:

- **S3 bucket** `real-backup-web` (estático, public read via OAC do CloudFront).
- **Lambda** Node 20.x com env vars do Passo 3 (use **AWS Secrets Manager** para as sensíveis e injete no Lambda).
- **Lambda Function URL** (Auth: NONE — o CloudFront filtra).
- **CloudFront** com 2 origens:
  - Behavior `/_serverFn/*` e `/api/*` → Lambda Function URL.
  - Default behavior → S3.
- **Route 53** + ACM cert para o domínio customizado.

Exemplo mínimo de SAM em [`infra/sam.yaml`] fica fora do escopo deste doc — abra uma issue se quiser um template pronto.

### B.4. CI/CD pelo GitHub Actions

```yaml
- run: bun run build
  env:
    VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
    # ... demais VITE_*
- run: aws s3 sync .output/public s3://real-backup-web --delete
- run: |
    cd .output/server && zip -r ../server.zip .
    aws lambda update-function-code \
      --function-name real-backup-ssr \
      --zip-file fileb://../server.zip
- run: aws cloudfront create-invalidation --distribution-id $CF_DIST_ID --paths "/*"
```

Cadastre `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (de um usuário IAM separado, **só com permissões de deploy** — não confunda com o usuário do S3 de dados) e `CF_DIST_ID` nos secrets do GitHub. Idealmente, use **OIDC** (`aws-actions/configure-aws-credentials`) para evitar chaves de longa duração.

---

## Passo 4 — Pós-deploy (qualquer caminho)

1. **CORS**: garanta que o domínio publicado está em `APP_ALLOWED_ORIGINS`. Buckets criados **antes** dessa variável ter o domínio ficam com CORS fechado — corrija manualmente no console S3 da região.
2. **Migrations**: aplique `supabase/migrations/` no projeto de produção (CLI do Supabase ou painel).
3. **Primeiro usuário**: registre via `/auth`, defina a senha de criptografia (separada da senha de login). Sem ela, não há como decifrar arquivos depois.
4. **PWA**: o service worker só registra em **produção publicada** — teste a instalação seguindo [`install-android.md`](install-android.md).

---

## Rotação de credenciais

- **AWS**: gere novas access keys no IAM, atualize secrets no host (Wrangler/Lambda), confirme funcionamento, desative as antigas.
- **Supabase service role**: rotacionar **invalida sessões emitidas com a chave antiga** — apenas server fns são afetadas, mas planeje janela de manutenção.
- **CI**: rotacione tokens GitHub Actions a cada 90 dias.

## Custos esperados (uso pessoal, ~50 GB)

| Item                                          | Mensal aprox. |
| --------------------------------------------- | ------------- |
| S3 STANDARD (primeiros 30 dias)               | US$ 1,15      |
| S3 GLACIER (após 30 dias, esmagadora maioria) | US$ 0,20      |
| Requests S3                                   | US$ 0,05      |
| Cloudflare Workers (caminho A)                | US$ 0         |
| Lambda + CloudFront (caminho B)               | US$ 1-3       |
| Supabase Free                                 | US$ 0         |

Egress (download) é o que mais varia — evite restaurações em massa.
