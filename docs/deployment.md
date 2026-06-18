# Deploy

Três opções suportadas:

1. **Lovable + GitHub** (mais simples) — abaixo.
2. **Self-host: GitHub + Cloudflare Workers + AWS S3** — guia dedicado em [`self-host-github-aws.md`](self-host-github-aws.md).
3. **Self-host AWS-only (Lambda + S3 + CloudFront)** — também em [`self-host-github-aws.md`](self-host-github-aws.md).

## Opção 1: Lovable + GitHub

1. No editor Lovable, abra **Plus (+) → GitHub → Connect project**.
2. Autorize o Lovable GitHub App e escolha a org de destino.
3. Clique em **Create Repository** — o código vai para o GitHub e a sincronização passa a ser bidirecional (push GitHub ↔ alterações no Lovable).
4. Para publicar, use o botão **Publish** no Lovable.

### Variáveis em Lovable

- Cliente (`VITE_*`): já injetadas pela integração Supabase do Lovable.
- Servidor (AWS, `APP_ALLOWED_ORIGINS`, etc.): adicione via **Cloud → Secrets**.

## Opção 2: Self-host (Cloudflare Workers)

TanStack Start gera bundle para Workers. Passos:

```bash
bun install
bun run build
# Saída: .output/  (Workers + assets estáticos)
```

Suba com Wrangler (config próprio ou template oficial TanStack Start). Defina **todas** as variáveis do `.env.example` como **secrets do Worker** (não como `vars` em texto puro):

```bash
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put AWS_SECRET_ACCESS_KEY
# ...
```

Variáveis client (`VITE_*`) entram no build — defina antes de `bun run build` (ex.: em GitHub Actions).

## Opção 3: Outros hosts

Qualquer host compatível com TanStack Start (Node, Bun, Vercel, Netlify Edge) funciona, mas:

- O bundle alvo é o runtime de Workers (com `nodejs_compat`). Pacotes Node-only podem quebrar em outros runtimes.
- Garanta que **service role** e credenciais AWS fiquem só no runtime do servidor — nunca em `VITE_*`.

## Pós-deploy

1. Configure `APP_ALLOWED_ORIGINS` com o domínio publicado **antes** do primeiro upload — buckets criados antes ficam com CORS fechado para o novo domínio (corrigir manualmente no console S3).
2. Aplique as migrations Supabase (`supabase/migrations/`) no projeto de produção.
3. Crie o primeiro usuário e defina a senha de criptografia.

## Domínio customizado

- Lovable: **Project Settings → Domain**.
- Self-host: configure no provedor (Cloudflare, Vercel, etc.) e adicione o domínio em `APP_ALLOWED_ORIGINS`.