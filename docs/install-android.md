# Instalar o Real Backup no celular

O Real Backup é um PWA (Progressive Web App) instalável. Não precisa de Play Store nem App Store — basta abrir o site no navegador do celular.

## Android (Chrome, Edge, Brave, Samsung Internet)

1. Abra o app publicado no navegador (ex.: `https://seu-dominio.lovable.app`).
2. Faça login normalmente.
3. Toque no menu ⋮ (três pontos) no canto superior direito.
4. Toque em **"Instalar app"** ou **"Adicionar à tela inicial"**.
5. Confirme. O ícone do Real Backup aparece como qualquer outro aplicativo.

Em alguns dispositivos o Chrome mostra um banner automático "Adicionar Real Backup à tela inicial" — basta tocar em **Instalar**.

Ao abrir pelo ícone, o app roda em tela cheia (sem barra de endereço), idêntico a um aplicativo nativo.

## iOS (iPhone / iPad — Safari)

O iOS **não** mostra prompt automático. É preciso adicionar manualmente:

1. Abra o app no **Safari** (Chrome no iOS não permite instalar PWAs).
2. Toque no botão **Compartilhar** (quadrado com seta para cima).
3. Role para baixo e toque em **"Adicionar à Tela de Início"**.
4. Confirme o nome ("Real Backup") e toque em **Adicionar**.

## Desinstalar

- **Android**: pressione o ícone → **Desinstalar**.
- **iOS**: pressione o ícone → **Remover app** → **Apagar app**.

## Atualizações

Atualizações de UI chegam automaticamente na próxima abertura — o app recarrega o HTML do servidor. Mudanças em `start_url`, `scope` ou `id` do manifest exigem reinstalar.

## Limitações conhecidas

- **Modo offline parcial**: o app shell (telas, listas já carregadas) abre mesmo sem rede graças ao service worker. Uploads/downloads de arquivos ainda exigem conexão — eles ficam em fila e retomam automaticamente quando a rede voltar.
- **Sem biometria nativa**: o desbloqueio rápido usa `IndexedDB` deste dispositivo (auto-unlock). A chave nunca sai do navegador.
- **Uploads grandes**: arquivos acima de ~1 GiB podem encostar no limite de memória do WebView Android em aparelhos antigos. Comportamento igual ao Chrome desktop/mobile.
- **Sem push notifications**: não implementado neste caminho.

## Checklist de validação em Android real

Roteiro para você validar a instalação depois de publicar:

1. **Antes de tudo**: o service worker só registra em produção publicada — no preview do Lovable ele é intencionalmente bloqueado. Teste sempre na URL `*.lovable.app` publicada (ou domínio próprio).
2. **Lighthouse PWA**: Chrome desktop → DevTools → Lighthouse → "Progressive Web App" → "Analyze page load". O score deve indicar "Installable" sem erros de manifest ou ícone.
3. **Instalação**: no celular, abra a URL publicada, instale pelo menu ⋮ → "Instalar app". O ícone do Real Backup aparece na gaveta de apps.
4. **Abrir pelo ícone — fluxo logado**: estando logado, abra pelo ícone. Deve cair direto em `/dashboard` em tela cheia, sem barra de endereço.
5. **Abrir pelo ícone — sessão expirada**: se a sessão expirou, deve cair em `/auth?redirect=/dashboard` e, após login, voltar para `/dashboard`.
6. **Deep link**: abra `https://seu-dominio.lovable.app/files` no Chrome com o app já instalado. O Android pergunta se quer abrir no app; ao abrir, vai direto para `/files` (ou pede login e depois redireciona pra `/files`).
7. **Offline shell**: com o app aberto, ative o modo avião e navegue entre telas já visitadas. Devem carregar a partir do cache. Tentar upload deve mostrar o alerta "Sem conexão".
8. **Upload com queda de rede**: comece um upload com Wi-Fi, desligue a rede no meio, religue. O upload deve retomar sozinho. Itens em erro mostram botão "Tentar novamente".
9. **App killed em background**: comece um upload, force-close o app (Configurações → Apps → Real Backup → Forçar parada), reabra. Os itens que estavam na fila aparecem como "pendentes" após desbloquear a chave de criptografia.

## E quanto à Play Store?

Publicar na Play Store exige um wrapper (TWA via Bubblewrap/PWABuilder + Digital Asset Links + conta Google Play Console US$ 25) ou um app híbrido com Capacitor. Não é o caminho atual — abra uma issue se houver interesse.