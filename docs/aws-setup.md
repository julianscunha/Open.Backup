# Configuração da AWS

## 1. Criar usuário IAM

Console AWS → IAM → Users → **Create user**:

- Nome: `real-backup-app` (qualquer)
- Sem acesso ao console
- Anexar a policy mínima abaixo
- Gerar **Access key** → guardar `AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY`

## 2. Policy mínima

Substitua `BUCKET_PREFIX` pelo valor de `AWS_BACKUP_BUCKET_PREFIX` (ou use `BUCKET_NAME` explícito se for usar `AWS_BACKUP_BUCKET`).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ManageBuckets",
      "Effect": "Allow",
      "Action": [
        "s3:CreateBucket",
        "s3:HeadBucket",
        "s3:PutBucketVersioning",
        "s3:PutBucketCORS",
        "s3:PutLifecycleConfiguration"
      ],
      "Resource": "arn:aws:s3:::BUCKET_PREFIX-*"
    },
    {
      "Sid": "ManageObjects",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket",
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:GetObjectVersion",
        "s3:DeleteObjectVersion"
      ],
      "Resource": [
        "arn:aws:s3:::BUCKET_PREFIX-*",
        "arn:aws:s3:::BUCKET_PREFIX-*/*"
      ]
    }
  ]
}
```

Se preferir um bucket único pré-existente, troque os `Resource` por esse ARN e defina `AWS_BACKUP_BUCKET` no `.env`. Nesse caso o app não precisa de `s3:CreateBucket`.

## 3. Regiões suportadas

| Region          | Onde                                    |
| --------------- | --------------------------------------- |
| `us-east-1`     | N. Virginia (default)                   |
| `us-west-2`     | Oregon                                  |
| `sa-east-1`     | São Paulo                               |
| `eu-west-1`     | Irlanda                                 |
| `eu-central-1`  | Frankfurt                               |
| `ap-southeast-1`| Singapura                               |

O app cria um bucket por região conforme demanda (`<prefix>-<region>`).

## 4. CORS

O bucket é configurado automaticamente em `ensureBucket`. As origens vêm da variável `APP_ALLOWED_ORIGINS` (comma-separated). Se rodar localmente E em produção, inclua ambos:

```
APP_ALLOWED_ORIGINS="https://app.exemplo.com,http://localhost:3000"
```

Sem essa variável, o CORS fica fechado (intencional — segurança).

## 5. Lifecycle (auto-Glacier)

Aplicado automaticamente em buckets criados pelo app: após **30 dias**, objetos sob `users/` migram para `GLACIER`. Para desativar, remova a regra no console S3 da região correspondente.

## 6. Custos

- STANDARD: alto em GET/storage, ideal só nas semanas iniciais.
- GLACIER: ~10x mais barato em storage; restore tem latência (minutos a horas) e custo.
- Saída de dados (egress) é o maior custo recorrente — evite downloads em massa.