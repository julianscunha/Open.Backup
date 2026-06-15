# Política de Segurança

## Reportando uma vulnerabilidade

Por favor **não abra issues públicas** para vulnerabilidades. Envie um e-mail para o mantenedor com:

- Descrição do problema e impacto estimado
- Passos para reproduzir
- Versão / commit afetado
- (Opcional) sugestão de correção

Responderemos em até 5 dias úteis. Após a correção, o reporter pode ser creditado no `CHANGELOG.md` (se aceitar).

## Escopo

Estão **no escopo**:

- Quebra do modelo E2E (servidor conseguir ler arquivos em claro)
- Bypass de RLS / um usuário acessar dados de outro
- Vazamento de credenciais AWS / service role
- Burla de quota ou de validação de tamanho via cliente
- XSS, CSRF, IDOR, SSRF, injection
- Uso indevido de URLs pré-assinadas (CORS, expiração, replay)

**Fora do escopo**:

- Perda de dados por esquecimento da senha de criptografia (limitação intencional do E2E)
- Engenharia social, phishing
- Ataques que exigem acesso físico ao dispositivo do usuário
- Vulnerabilidades em dependências sem PoC explorável neste app
- Reports automatizados sem PoC (relatórios brutos de scanners)

## Princípios

- A chave de criptografia **nunca** existe no servidor.
- Tamanhos e quotas são verificados server-side via `HeadObject` no S3.
- CORS do bucket nunca usa `*` — sempre lê de `APP_ALLOWED_ORIGINS`.
- Toda tabela em `public` tem RLS habilitada e políticas escopadas a `auth.uid()`.