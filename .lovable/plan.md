## Objetivo

Tornar o Real Backup instalável como PWA em Android (e iOS) sem service worker — apenas metadados de manifest + ícones + tags `<head>`. Sem offline, sem cache-busting, sem mexer em criptografia/uploads.

## Por que manifest-only

O usuário escolheu "instalar no celular rapidamente". Não foi pedido funcionamento offline, push, nem publicação na Play Store. Manifest-only é o caminho mais seguro: zero risco de quebrar preview Lovable com service worker stale, zero impacto no fluxo E2E (WebCrypto, IndexedDB e presigned URLs continuam funcionando idênticos no Chrome instalado).

## Mudanças

### 1. `public/manifest.webmanifest` — revisar/completar
Garantir todos os campos exigidos pelo Chrome para mostrar o prompt "Adicionar à tela inicial":
- `name`: "Real Backup"
- `short_name`: "Real Backup"
- `description`: descrição curta em PT
- `start_url`: "/dashboard"
- `scope`: "/"
- `display`: "standalone"
- `orientation`: "portrait"
- `background_color`: cor do tema (ler de `src/styles.css`)
- `theme_color`: idem
- `lang`: "pt-BR"
- `categories`: ["productivity", "utilities"]
- `icons`: 192x192 e 512x512 (PNG, `purpose: "any"`) + 512x512 `purpose: "maskable"` (recortável para Android adaptive icons)

### 2. Ícones em `public/`
Gerar 3 PNGs a partir de um ícone novo (cofre/escudo com nuvem, alinhado ao branding Real Backup):
- `public/icon-192.png` (192x192)
- `public/icon-512.png` (512x512)
- `public/icon-maskable-512.png` (512x512, com safe-zone de 80% para Android mascarar)
- `public/apple-touch-icon.png` (180x180) para iOS

### 3. `<head>` em `src/routes/__root.tsx`
Adicionar tags que Chrome/Safari consultam ao instalar:
- `<link rel="manifest" href="/manifest.webmanifest">`
- `<meta name="theme-color" content="...">`
- `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`
- `<meta name="apple-mobile-web-app-capable" content="yes">`
- `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`
- `<meta name="apple-mobile-web-app-title" content="Real Backup">`
- `<meta name="mobile-web-app-capable" content="yes">`

(Verificar antes quais já existem para não duplicar.)

### 4. Documentação
- `docs/install-android.md` (novo): passo-a-passo para o usuário final — abrir o app publicado no Chrome Android → menu ⋮ → "Instalar app" / "Adicionar à tela inicial". Mesmo procedimento iOS via Safari → Compartilhar → "Adicionar à Tela de Início". Notar limitação iOS: sem prompt automático.
- `README.md`: nova seção "Instalar no celular" linkando ao guia.

## O que NÃO será feito

- Nenhum service worker, nenhum `vite-plugin-pwa`, nenhum `workbox`.
- Sem suporte offline (uploads/downloads exigem rede de qualquer forma).
- Sem TWA / Play Store (caminho separado, requer conta Google Play + assetlinks).
- Sem Capacitor / código nativo.
- Sem alterações em CORS S3, server functions, RLS, ou fluxo de criptografia.
- Sem mexer em `src/integrations/supabase/*` nem em migrations.

## Limitações conhecidas (a comunicar no doc)

- iOS Safari não mostra prompt automático — usuário precisa usar "Adicionar à Tela de Início" manualmente.
- Após instalado, alterações em `start_url`/`scope`/`id` exigem reinstalar.
- Uploads grandes (>1 GiB) podem sofrer limite de memória em WebViews/PWAs Android antigos — comportamento idêntico ao Chrome atual.
- Biometria nativa não está disponível neste caminho — auto-unlock continua via IndexedDB (escolha atual).

## Próximo passo após aprovar

Trocar para build mode, gerar os 3 ícones (imagegen), atualizar manifest + `__root.tsx`, criar `docs/install-android.md`, e adicionar seção no README.
