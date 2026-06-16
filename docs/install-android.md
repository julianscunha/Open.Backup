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

- **Sem modo offline**: uploads e downloads exigem internet (S3 + Lovable Cloud).
- **Sem biometria nativa**: o desbloqueio rápido usa `IndexedDB` deste dispositivo (auto-unlock). A chave nunca sai do navegador.
- **Uploads grandes**: arquivos acima de ~1 GiB podem encostar no limite de memória do WebView Android em aparelhos antigos. Comportamento igual ao Chrome desktop/mobile.
- **Sem push notifications**: não implementado neste caminho.

## E quanto à Play Store?

Publicar na Play Store exige um wrapper (TWA via Bubblewrap/PWABuilder + Digital Asset Links + conta Google Play Console US$ 25) ou um app híbrido com Capacitor. Não é o caminho atual — abra uma issue se houver interesse.