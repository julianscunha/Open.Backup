## Problema

A regra dita: "a retenção é capturada no momento do upload e novos valores só valem para arquivos futuros". Mas hoje a tabela `files` não guarda `retention_days` por arquivo — o dashboard calcula "expirando em X dias" usando o valor *atual* do perfil para *todos* os arquivos. Por isso, ao trocar 365 → 364, os 3 arquivos existentes passaram a mostrar contagem baseada em 364 dias, em vez de manter os 365 dias originais.

## Solução

1. **Migração** — adicionar coluna `retention_days int` em `public.files` (nullable; `null` = indefinido/permanente, igual à semântica do perfil). Backfill dos 3 registros existentes com o `retention_days` atual do dono (melhor aproximação, já que não temos histórico).

2. **Capturar no upload** — em `registerFile` (`src/lib/s3.functions.ts`), ler `profiles.retention_days` do usuário e gravar no insert da `files`. Não exigir vindo do cliente (evita manipulação e mantém UI simples).

3. **Expor no `listMyFiles`** — incluir `retention_days` no select para o dashboard usar.

4. **Dashboard** (`src/routes/_authenticated/dashboard.tsx`) — trocar o cálculo: iterar arquivos, ignorar os com `retention_days` nulo ou 0 (permanentes), e para cada um calcular `created_at + file.retention_days * 86400000`. Pegar o menor `daysUntilExpiry`. Labels:
   - sem arquivos com retenção definida → "Sem expiração próxima"
   - menor ≤ 0 → "Expira hoje"
   - senão → "Expirando em N dia(s)"

5. **Sem mudanças** em settings — o aviso "nova retenção só vale para arquivos futuros" já está correto e agora passa a refletir o comportamento real.

## Arquivos

- nova migração SQL (add column + backfill)
- `src/lib/s3.functions.ts` (registerFile grava retention_days; listMyFiles retorna)
- `src/routes/_authenticated/dashboard.tsx` (cálculo por arquivo)
