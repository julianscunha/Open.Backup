# Changelog

Todas as mudanças relevantes deste projeto serão documentadas aqui.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/)
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [Unreleased]

### Added
- Documentação inicial do repositório (README, CONTRIBUTING, SECURITY, docs/).

### Security
- Presigned PUT agora trava `ContentLength`; `registerFile` valida tamanho real via `HeadObject`.
- CORS do S3 lê origens de `APP_ALLOWED_ORIGINS` em vez de `*`.

### Changed
- Aplicativo renomeado para **Real Backup**.
- Auto-unlock por dispositivo (chave em IndexedDB local).