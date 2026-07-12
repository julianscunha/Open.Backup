# AWS Setup

## 1. Create IAM user

AWS Console → IAM → Users → **Create user**:

- Name: `open-backup-app` (or any name you prefer)
- No console access
- Attach the minimal policy below
- Generate **Access key** → save `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`

## 2. Minimal policy

Replace `BUCKET_PREFIX` with your `AWS_BACKUP_BUCKET_PREFIX` value (or use explicit `BUCKET_NAME` if using `AWS_BACKUP_BUCKET`).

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

If you prefer a single pre-existing bucket, replace the `Resource` with that bucket's ARN and set `AWS_BACKUP_BUCKET` in `.env`. In that case, the app doesn't need `s3:CreateBucket`.

## 3. Supported regions

| Region          | Location                               |
| --------------- | -------------------------------------- |
| `us-east-1`     | N. Virginia (default)                  |
| `us-west-2`     | Oregon                                 |
| `sa-east-1`     | São Paulo, Brazil                      |
| `eu-west-1`     | Dublin, Ireland                        |
| `eu-central-1`  | Frankfurt, Germany                     |
| `ap-southeast-1`| Singapore                              |

The app creates one bucket per region on-demand (`<prefix>-<region>`).

## 4. CORS

Buckets are configured automatically by `ensureBucket`. Origins come from the `APP_ALLOWED_ORIGINS` variable (comma-separated). If running locally and in production, include both:

```
APP_ALLOWED_ORIGINS="https://app.example.com,http://localhost:3000"
```

Without this variable, CORS remains closed (intentional for security).

## 5. Lifecycle (auto-Glacier)

Automatically applied to buckets created by the app: after **30 days**, objects under `users/` migrate to `GLACIER`. To disable, remove the rule from the S3 console for that region.

## 6. Costs

- STANDARD: high for GET/storage; cost-effective only in the first few weeks.
- GLACIER: ~10x cheaper for storage; restores have latency (minutes to hours) and cost.
- Data egress (outbound transfer) is the largest recurring cost — avoid bulk downloads.