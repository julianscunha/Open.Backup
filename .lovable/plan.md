## Mudanças

### 1. Renomear o app para "Real Backup"
- `public/manifest.webmanifest`: `name` "Real Backup", `short_name` "Real Backup".
- `src/routes/__root.tsx`: `title`, `description`, `og:title`, `og:description`, `apple-mobile-web-app-title` → "Real Backup".
- `src/routes/_authenticated/files.tsx`: `head().meta.title` → "Arquivos — Real Backup".
- `src/routes/_authenticated/dashboard.tsx`, `settings.tsx`, `upload.tsx`: ajustar títulos que contenham "Cloud Backup" / "Lovable App".
- `src/components/AppShell.tsx`: trocar o texto do logo/branding para "Real Backup".

### 2. Miniaturas de fotos no painel de arquivos
Como tudo é E2E criptografado, a miniatura precisa ser gerada no cliente.

- Em `src/routes/_authenticated/files.tsx`, criar `<PhotoThumb file={f} />`:
  - Substitui o ícone genérico quando `f.category === "photo"`.
  - Quadradinho 48×48 com `rounded-md overflow-hidden bg-muted`.
  - Usa `IntersectionObserver` (via `useEffect` + `ref`) para só baixar/decifrar quando entra na viewport.
  - Quando a chave existir e o card aparece: chama `presignDownload` → `fetch` → `decryptBlob` → (se `compressed`) `gzipDecompress` → cria `Blob` `URL.createObjectURL` e exibe em `<img>`.
  - Estado intermediário: ícone de imagem com spinner suave. Sem chave: ícone bloqueado.
  - Cache em ref `Map<id, string>` no nível da página para evitar re-decifrar ao trocar de aba.
  - `useEffect` cleanup revoga as object URLs ao desmontar.
  - Limite de simultaneidade (fila simples, max 3) para não travar com muitas fotos.

### 3. Mini player de vídeo
- Para `f.category === "video"`, criar `<VideoThumb file={f} onPlay={() => handleView(f)} />` (mesmo lazy + cache):
  - Decifra o vídeo, cria object URL e usa um `<video muted playsInline preload="metadata">` 64×48 como pôster.
  - Sobreposto, um botão de play (ícone `Play` da lucide) com `bg-black/40`.
  - Clique no thumb chama `handleView(file)` — o `Dialog` existente já contém o player (`<video controls>`). Esse é o "mini reprodutor".
- O `Dialog` atual já serve como mini player; nenhuma mudança estrutural no viewer.

### 4. Detalhes
- Não altera o backend nem o schema.
- Decryption acontece sob demanda; sem chave, mostra ícone padrão (comportamento atual preservado).
- Mantém os botões de ação (ver/baixar/excluir) intactos.

## Sem mudanças
- Lógica de upload, rotas, RLS, server functions.
