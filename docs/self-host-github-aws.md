# Self-hosting via GitHub + AWS

Complete guide to hosting **Open Backup** using your own GitHub repository and AWS infrastructure.

Two deployment paths are supported. Choose **one**:

| Path                             | Where server runs (server fns) | Static assets | File storage | Approx. cost (personal use) |
| -------------------------------- | ------------------------------ | -------------- | ------------ | --------------------------- |
| **A. Cloudflare Workers + S3**   | Cloudflare Workers (free tier) | Cloudflare     | AWS S3       | ~$0 + S3 costs              |
| **B. AWS-only (Lambda+S3+CF)**   | AWS Lambda                     | S3 + CloudFront| AWS S3       | ~$1-5/month + S3 costs      |

Path A is **recommended** (simpler, aligned with TanStack Start's native bundle). Path B is for when you need everything in AWS for compliance.

---

## Common Prerequisites

1. GitHub account.
2. AWS account with IAM user — follow [`aws-setup.md`](aws-setup.md) for the minimal policy.
3. Supabase project (migrations can be applied via dashboard).
4. Bun 1.1+ locally for testing before deployment.

---

## Step 1 — Push code to GitHub

```bash
cd open-backup
git init
git remote add origin git@github.com:<username>/open-backup.git
git add . && git commit -m "initial"
git push -u origin main
```

---

## Step 2 — Prepare AWS (S3 + IAM)

Details in [`aws-setup.md`](aws-setup.md). Summary:

1. **IAM user** `open-backup-app` with the minimal policy, generating `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`.
2. **Bucket**: let the app create on-demand (`AWS_BACKUP_BUCKET_PREFIX`) or pre-create one and use `AWS_BACKUP_BUCKET`.
3. **Enabled regions**: `us-east-1`, `us-west-2`, `sa-east-1`, `eu-west-1`, `eu-central-1`, `ap-southeast-1` (app creates buckets per region on-demand).
4. **CORS**: auto-configured by `ensureBucket` using `APP_ALLOWED_ORIGINS`. Include your final domain + `http://localhost:3000` for dev.
5. **Lifecycle**: automatic rule moves objects to GLACIER after 30 days.

---

## Step 3 — Environment variables

See all variables in [`.env.example`](../.env.example). **Client** variables (`VITE_*`) go into the **build**; **server** variables go into the **host runtime**.

| Variable                        | Build (client) | Runtime (server) |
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
| `AWS_BACKUP_BUCKET` (optional)  | —              | ✅               |
| `APP_ALLOWED_ORIGINS`           | —              | ✅               |

> `VITE_*` variables are **embedded in public JS** after build — never put secrets there.

---

## Path A — Cloudflare Workers + S3 (recommended)

TanStack Start generates a Workers-compatible bundle natively.

### A.1. Cloudflare account and Wrangler

```bash
bun add -g wrangler
wrangler login
```

### A.2. Configure `wrangler.toml`

Create at the root of your repo:

```toml
name = "open-backup"
main = ".output/server/index.mjs"
compatibility_date = "2024-12-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = ".output/public"
binding = "ASSETS"
```

### A.3. Register secrets (once)

```bash
wrangler secret put SUPABASE_URL
wrangler secret put SUPABASE_PUBLISHABLE_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put AWS_ACCESS_KEY_ID
wrangler secret put AWS_SECRET_ACCESS_KEY
wrangler secret put AWS_BACKUP_BUCKET_PREFIX
wrangler secret put APP_ALLOWED_ORIGINS
```

### A.4. CI/CD with GitHub Actions

Create `.github/workflows/deploy.yml`:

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

Register secrets in GitHub: **Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN` (token with *Edit Cloudflare Workers* permission)
- `CLOUDFLARE_ACCOUNT_ID`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`

Push to `main` → build → deploy.

### A.5. Custom domain

Cloudflare Dashboard → Workers & Pages → your worker → **Custom Domains → Add**. Point a domain that's in your Cloudflare account. Update `APP_ALLOWED_ORIGINS` to include the domain.

---

## Path B — AWS-only (Static S3 + Lambda + CloudFront)

For when you need **everything** in AWS.

### B.1. Overview

```text
Client → CloudFront → ┬─ S3 (static assets: HTML, JS, CSS)
                      └─ Lambda Function URL (server fns SSR)
```

### B.2. Adapter

TanStack Start has no official Lambda adapter. Use the community template [`@tanstack/start-server-aws-lambda`](https://github.com/TanStack/router/tree/main/examples) or wrap `.output/server/index.mjs` as a Node 20.x handler (the generated bundle is ESM and uses standard Web `fetch`, so a short shim works).

Handler skeleton (`lambda/index.mjs`):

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

### B.3. Infrastructure (recommended: AWS SAM or Terraform)

Components:

- **S3 bucket** `open-backup-web` (static, public read via CloudFront OAC).
- **Lambda** Node 20.x with Step 3 env vars (use **AWS Secrets Manager** for sensitive ones and inject into Lambda).
- **Lambda Function URL** (Auth: NONE — CloudFront filters).
- **CloudFront** with 2 origins:
  - Behavior `/_serverFn/*` and `/api/*` → Lambda Function URL.
  - Default behavior → S3.
- **Route 53** + ACM cert for custom domain.

Minimal SAM example at [`infra/sam.yaml`] is out of scope — open an issue if you want a ready template.

### B.4. CI/CD with GitHub Actions

```yaml
- run: bun run build
  env:
    VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
    # ... remaining VITE_* vars
- run: aws s3 sync .output/public s3://open-backup-web --delete
- run: |
    cd .output/server && zip -r ../server.zip .
    aws lambda update-function-code \
      --function-name open-backup-ssr \
      --zip-file fileb://../server.zip
- run: aws cloudfront create-invalidation --distribution-id $CF_DIST_ID --paths "/*"
```

Register `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (from a separate IAM user with **only deploy permissions** — don't confuse with the S3 data user) and `CF_DIST_ID` in GitHub secrets. Ideally use **OIDC** (`aws-actions/configure-aws-credentials`) to avoid long-lived keys.

---

## Step 4 — Post-deployment (any path)

1. **CORS**: ensure your published domain is in `APP_ALLOWED_ORIGINS`. Buckets created **before** the domain was set will have CORS closed — fix manually in the S3 console for that region.
2. **Migrations**: apply any Supabase migrations to your production project (via CLI or dashboard).
3. **First user**: register via `/auth`, set the encryption password (separate from login password). Without it, you can't decrypt files later.
4. **PWA**: service worker only registers in **published production** — test installation following [`install-android.md`](install-android.md).

---

## Credential rotation

- **AWS**: generate new access keys in IAM, update secrets on host (Wrangler/Lambda), confirm it works, deactivate old keys.
- **Supabase service role**: rotating it **invalidates sessions issued with the old key** — only server fns are affected, but plan a maintenance window.
- **CI**: rotate GitHub Actions tokens every 90 days.

## Expected costs (personal use, ~50 GB)

| Item                                       | Monthly approx. |
| ------------------------------------------ | --------------- |
| S3 STANDARD (first 30 days)                | $1.15           |
| S3 GLACIER (after 30 days, vast majority)  | $0.20           |
| S3 requests                                | $0.05           |
| Cloudflare Workers (Path A)                | $0              |
| Lambda + CloudFront (Path B)               | $1-3            |
| Supabase Free                              | $0              |

Data egress (downloads) varies most — avoid bulk restores.
