## Objetivo
Ao baixar múltiplos arquivos selecionados, gerar 1 único `.zip` no navegador (com os arquivos já decifrados e descomprimidos) em vez de disparar N downloads.

## Implementação

1. **Dependência**: `bun add fflate` — biblioteca pequena, sem deps, roda no browser e suporta zip streaming. Já tratamos gzip via Web `DecompressionStream`, mas zip não é nativo.

2. **`src/routes/_authenticated/files.tsx` — substituir `handleBatchDownload`**:
   - Se `selected.size === 1`, manter o caminho atual `downloadOne` (sem zipar 1 arquivo).
   - Senão:
     - Para cada arquivo selecionado: `presignFn` → `fetch` → `decryptBlob` → `gzipDecompress` se `compressed` (mesma lógica do `downloadOne`, extraída em helper `decryptToBytes(file)`).
     - Montar dicionário `{ [name]: Uint8Array }` resolvendo colisões (sufixo `(2)`, `(3)`…).
     - `zipSync(dict, { level: 0 })` — STORE, já que conteúdo majoritariamente é mídia/já-comprimido; evita CPU desnecessária.
     - Disparar download de `backup-YYYY-MM-DD-HHmm.zip`.
   - Tratamento de erro: falha em 1 arquivo aborta o zip e mostra toast (mais previsível que zip parcial); contagem ok/fail removida nesse caminho.
   - Manter `batchBusy` para desabilitar botões.

3. **Sem mudanças** em servidor, schema, ou no fluxo de single-file download.

## Notas técnicas
- `fflate.zipSync` aceita `Uint8Array`; converter `ArrayBuffer → new Uint8Array(buf)`.
- Construção em memória — ok para seleções típicas. Streaming via `Zip` async pode ficar para uma iteração futura se houver feedback de uso com seleções grandes.
- Nome do arquivo dentro do zip vem do `names[file.id]` já decifrado (mesma fonte do `downloadOne`).
