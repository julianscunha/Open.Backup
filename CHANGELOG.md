# Changelog

Todas as mudanças relevantes deste projeto serão documentadas aqui.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/)
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Unreleased]

### Added
- Documentação inicial do repositório (README, CONTRIBUTING, SECURITY, docs/).
- Guia completo de self-host via GitHub + AWS em `docs/self-host-github-aws.md` (Cloudflare Workers + S3 ou AWS-only com Lambda + CloudFront).
- PWA instalável (Android/iOS) com manifest, ícones 192/512 + maskable e apple-touch-icon.
- Service worker (`vite-plugin-pwa`) com `NetworkFirst` para HTML e `StaleWhileRevalidate` para assets, registrado apenas em produção.
- Fila de upload persistente em IndexedDB com retry exponencial e retomada automática quando a rede volta.
- Redirect pós-login preserva o destino original (`?redirect=<path>`).
- `docs/install-android.md` com passo a passo e checklist de validação em dispositivo real.

### Security
- Presigned PUT agora trava `ContentLength`; `registerFile` valida tamanho real via `HeadObject`.
- CORS do S3 lê origens de `APP_ALLOWED_ORIGINS` em vez de `*`.

### Changed
- Aplicativo renomeado para **Real Backup**.
- Auto-unlock por dispositivo (chave em IndexedDB local).