# Deployment

Two deployment paths are supported:

1. **Self-hosted: GitHub + Cloudflare Workers + AWS S3** — detailed guide in [`self-host-github-aws.md`](self-host-github-aws.md).
2. **AWS-only (Lambda + S3 + CloudFront)** — also covered in [`self-host-github-aws.md`](self-host-github-aws.md).

## Option 1: Self-hosted (Cloudflare Workers)

TanStack Start generates a bundle for Workers. Steps:

```bash
bun install
bun run build
# Output: .output/  (Workers + static assets)
```

Deploy with Wrangler (use your own config or the official TanStack Start template). Set **all** variables from `.env.example` as **Worker secrets** (not plain-text `vars`):

```bash
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put AWS_SECRET_ACCESS_KEY
# ...
```

Client variables (`VITE_*`) are embedded in the build — set them before `bun run build` (e.g., in GitHub Actions).

## Option 2: Other hosts

Any TanStack Start-compatible host (Node, Bun, Vercel, Netlify Edge) works, but:

- The target bundle is the Workers runtime (with `nodejs_compat`). Node-only packages may break on other runtimes.
- Ensure **service role** and AWS credentials stay only in server runtime — never in `VITE_*`.

## Post-deployment

1. Set `APP_ALLOWED_ORIGINS` with your published domain **before** the first upload — buckets created before will have CORS closed to the new domain (fix manually in the S3 console).
2. Apply Supabase migrations to your production project (if applicable).
3. Create your first user and set the encryption password.

## Custom domain

Configure at your provider (Cloudflare, Vercel, etc.) and add the domain to `APP_ALLOWED_ORIGINS` and `VITE_SITE_URL`.
