## Objetivo
Garantir responsividade em mobile sem barras de rolagem horizontal. Sidebar vira menu hambúrguer; barras de ações se adaptam.

## Mudanças

### 1. `src/components/AppShell.tsx` — hamburger no mobile
- Manter sidebar fixa em `md+`.
- Remover a barra de tabs horizontal (`overflow-x-auto`) que hoje vaza.
- Substituir por header mobile com botão hambúrguer (`Menu` lucide) à esquerda, logo no centro, sign-out à direita.
- Usar `Sheet` (shadcn) abrindo da esquerda contendo os mesmos itens do `NAV` + status de criptografia + email + sair. Fechar ao navegar (controlado, `onOpenChange`).
- Wrapper raiz: `min-h-screen w-full overflow-x-hidden`. `<main>` com `min-w-0 w-full`. Padding `p-3 sm:p-4 md:p-6`.

### 2. `src/routes/_authenticated/files.tsx` — linha do arquivo
- Card do arquivo: trocar `flex items-center gap-3` por grid responsivo para sobreviver a 360px:
  - mobile: `grid-cols-[auto_auto_minmax(0,1fr)] gap-2`, botões de ação numa segunda linha (`col-span-full justify-end flex gap-1`).
  - `sm:` volta a `flex` em uma linha.
- `truncate` no nome (já existe), confirmar `min-w-0` no container.
- Cabeçalho de seleção: `flex-wrap`, botões "Baixar/Excluir" `flex-1 sm:flex-none`.
- TabsList: já tem `flex-wrap h-auto`, ok.
- Header da página: `flex-wrap` no botão "Desbloquear" — botão `w-full sm:w-auto`.

### 3. `src/routes/_authenticated/dashboard.tsx`, `settings.tsx`, `upload.tsx`
- Auditar headers com `flex items-center justify-between` para garantir `flex-wrap gap-2` + título com `truncate` + `min-w-0`.
- Botão de ação primária (`Novo upload`, `Salvar`, etc.) `w-full sm:w-auto`.
- Containers `mx-auto max-w-*` mantidos; adicionar `px-0` (padding já vem do AppShell).
- Sem mudanças estruturais grandes — apenas classes responsivas onde houver risco de transbordamento.

### 4. Viewport
- Trocar preview pro mobile via `preview_ui--set_preview_device_viewport` para o usuário ver o resultado.

## Sem mudanças
- Lógica, dados, rotas. Apenas markup/Tailwind.
