## Escopo

Quatro pedidos, com uma ressalva importante no primeiro:

### 1. Teste em Android real — não posso executar
Não tenho acesso a um dispositivo Android físico no ambiente do Lovable. O que posso fazer:
- Garantir que o manifest, ícones e meta tags estão corretos (já feito na etapa anterior).
- Adicionar um checklist de validação manual em `docs/install-android.md` (passos com Chrome DevTools → Lighthouse PWA, e o que observar no celular).
- Garantir tecnicamente que abrir pelo ícone vai para `/dashboard` (ver item 4).

O teste em si precisa ser feito por você no celular. Eu deixo o ambiente pronto e o roteiro de validação.

### 2. Cache e modo offline (Service Worker controlado)
Seguir a skill PWA do Lovable: usar `vite-plugin-pwa` com `generateSW`, registro guardado para nunca rodar em dev/preview do Lovable, e estratégias seguras:

- `NetworkFirst` para navegações HTML (nunca cache-first em HTML).
- `CacheFirst` apenas para assets versionados (`/assets/*` com hash).
- `StaleWhileRevalidate` para ícones, manifest e fontes.
- Excluir rotas server (`/api/*`, `/_serverFn/*`) e `/~oauth` do cache.
- `registerType: "autoUpdate"`, `skipWaiting` + `clientsClaim`.
- Wrapper de registro em `src/lib/pwa-register.ts` que **recusa** registro quando: dev, dentro de iframe, hostnames `id-preview--*`, `preview--*`, `*.lovableproject.com`, `*.lovableproject-dev.com`, `*.beta.lovable.dev`, ou `?sw=off` na URL. Em qualquer um desses casos, desregistra SWs antigos do mesmo path.
- Importante: chamadas autenticadas, presigned URLs do S3 e descriptografia continuam exigindo rede. O "offline" cobre o shell da app (UI, listagens já visitadas via cache do TanStack Query no localStorage), não download de arquivos novos.

### 3. Upload resiliente em segundo plano
Hoje `src/routes/_authenticated/upload.tsx` faz upload direto no fetch. Vou adicionar:

- **Fila persistente** em IndexedDB (`uploadQueue`) com itens `{id, file, objectKey, status, attempts, lastError}`. O arquivo bruto fica em IndexedDB como `Blob` até confirmar sucesso.
- **Retry com backoff exponencial** (1s, 2s, 4s, 8s, máx 30s, até 6 tentativas) para falhas de rede / 5xx.
- **Auto-retomada** ao voltar `navigator.onLine` (listener `online`) e ao reabrir o app.
- **Background Sync API** quando disponível (`registration.sync.register('upload-queue')`) — fallback transparente para o listener `online` quando não suportado (iOS, alguns Androids).
- UI: badge na página de upload mostrando itens pendentes/falhos, botão "Tentar novamente" e "Cancelar".
- Para arquivos muito grandes em WebView Android (limite de memória), aviso quando `file.size > 100 MB` sugerindo Wi-Fi.

Não vou implementar upload multipart/chunked agora — fica fora do escopo desta entrega. Se um arquivo de 500MB+ falhar por OOM no WebView, o retry não resolve. Posso fazer numa próxima iteração se precisar.

### 4. Redirect pós-login para a tela certa
Hoje o app instalado abre em `start_url: "/dashboard"`, mas se a sessão expirou o usuário cai em `/auth` e depois sempre volta para `/dashboard`, ignorando se ele tentou abrir fotos/documentos.

Mudanças:
- `_authenticated/route.tsx` (gate gerenciado pela integração): já manda `redirect` para `/auth` com `search: { redirect: location.href }`. Confirmar que está assim.
- `src/routes/auth.tsx`: após login bem-sucedido, ler `search.redirect` validado (mesma origem, começa com `/`) e navegar para lá; fallback `/dashboard`.
- Adicionar `?source=pwa` em `start_url` no manifest e, no `auth.tsx`, se `source=pwa` e não houver `redirect`, ir para `/dashboard` (comportamento atual). Sem `pwa` e sem `redirect`, idem.
- Garantir que deep links (`/photos`, `/documents`) abertos com a app instalada (mesmo escopo) sejam capturados pela PWA e respeitem o redirect.

## Detalhes técnicos

**Arquivos novos:**
- `src/lib/pwa-register.ts` — wrapper guardado de registro
- `src/lib/upload-queue.ts` — IndexedDB + retry + backoff
- `src/lib/upload-queue.functions.ts` (se precisar revalidar token presigned) — opcional
- `src/components/UploadQueueStatus.tsx` — badge/lista

**Arquivos editados:**
- `vite.config.ts` — adicionar `VitePWA({ registerType: 'autoUpdate', injectRegister: null, devOptions: { enabled: false }, workbox: {...} })`
- `src/routes/__root.tsx` — chamar `registerPWA()` em `useEffect` no client
- `src/routes/_authenticated/upload.tsx` — usar fila em vez de fetch direto
- `src/routes/auth.tsx` — honrar `search.redirect`
- `public/manifest.webmanifest` — `start_url: "/dashboard?source=pwa"`
- `docs/install-android.md` — checklist de validação manual

**Dependência:** `bun add -d vite-plugin-pwa workbox-window`

**Não muda:** RLS, schema do banco, crypto (PBKDF2/AES-GCM), CORS do S3, server functions de assinatura, fluxo de cadastro.

## Riscos e limitações declarados

- iOS Safari não roda Background Sync — fallback é o listener `online`.
- Offline cobre só app shell + dados já em cache do React Query; arquivos novos exigem rede.
- Arquivos > ~100 MB em WebView Android podem dar OOM mesmo com retry.
- O SW só registra em produção publicada — no preview do Lovable não vai instalar (intencional, pra não travar o editor).
- Mudar `start_url` exige que usuários que já instalaram desinstalem e reinstalem.

## Validação ao final

- `bun run build` passa.
- Confirmar via Playwright que `/dashboard` carrega autenticado e `/auth?redirect=/photos` redireciona pra `/photos` após login.
- Roteiro manual em `docs/install-android.md` pra você rodar no celular.

Confirma que posso seguir? Se quiser que eu pule o SW (item 2) e foque só em retry de upload + redirect, me avisa.
