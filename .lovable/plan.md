## Objetivo
Tornar o webapp instalável em celular/desktop (Add to Home Screen), abrindo em tela cheia sem barra do navegador, com ícone próprio e nome definido.

## Mudanças

### 1. Manifesto — `public/manifest.webmanifest`
Criar manifesto com:
- `name`: "Lovable App" (ou nome real do app)
- `short_name`: versão curta para ícone
- `start_url`: "/"
- `display`: "standalone"
- `theme_color` e `background_color` alinhados ao design system
- Ícones nos tamanhos 192×192, 512×512

### 2. Ícones — `public/icon-192.png`, `public/icon-512.png`
Gerar ícones do app via imagegen. Se houver identidade visual (logo/cores), usar ela.

### 3. Meta tags — `src/routes/__root.tsx`
Adicionar no `<head>`:
- `<link rel="manifest" href="/manifest.webmanifest" />`
- `<meta name="theme-color" content="..." />`
- `<link rel="apple-touch-icon" href="/icon-192.png" />`

### 4. Verificar metadados
Confirmar que `title` e `description` no `head()` do root estão preenchidos com nome real do app (não placeholders genéricos).

## O que NÃO fazer
- Não adicionar service worker ou offline caching (o usuário pediu apenas "PWA instalável", não offline).
- Não usar vite-plugin-pwa nem workbox.

## Entrega
App instalável em iOS e Android via "Adicionar à Tela Inicial", abre em tela cheia sem barra do navegador.
