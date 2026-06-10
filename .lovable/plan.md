## Problema

O signup está falhando com erro 500: `Database error saving new user`.

Causa raiz (visível nos logs de auth):
```
ERROR: function gen_random_bytes(integer) does not exist (SQLSTATE 42883)
```

O trigger `handle_new_user` chama `gen_random_bytes(16)` para gerar o `encryption_salt` do perfil, mas a extensão **pgcrypto** não está habilitada no schema correto. Como o trigger roda dentro da transação de signup do GoTrue, qualquer erro aqui aborta toda a criação do usuário em `auth.users`.

## Correção

Criar uma migration que:

1. Habilita `pgcrypto` no schema `extensions` (padrão Supabase):
   ```sql
   CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
   ```
2. Recria `public.handle_new_user` usando uma fonte de aleatoriedade que não dependa de pgcrypto, garantindo robustez mesmo se o `search_path` mudar. Opções:
   - `encode(extensions.gen_random_bytes(16), 'base64')` (qualificando o schema), **ou**
   - `replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')` (não precisa de pgcrypto; `gen_random_uuid` já é nativo no Postgres 13+).

Vou usar a primeira opção (pgcrypto qualificado), que é o padrão e mais previsível.

3. Verificar que o policy `INSERT` em `profiles` permite o trigger inserir. Como o trigger é `SECURITY DEFINER` e roda como owner, RLS é ignorado — não precisa mudança aqui.

## Validação

Após aplicar a migration:
1. Tentar signup novamente pela tela `/auth`.
2. Confirmar que aparece em `auth.users` e em `public.profiles` com `encryption_salt` preenchido.
3. Conferir os auth logs — não deve haver mais o erro de `gen_random_bytes`.

## Fora de escopo

Nenhuma alteração de UI ou de lógica de aplicação; é exclusivamente um fix de banco.