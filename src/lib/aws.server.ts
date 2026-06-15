import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketCorsCommand,
  PutBucketVersioningCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  PutObjectCommand,
  GetObjectCommand,
  PutBucketLifecycleConfigurationCommand,
} from "@aws-sdk/client-s3";

const SUPPORTED_REGIONS = [
  "us-east-1",
  "us-west-2",
  "sa-east-1",
  "eu-west-1",
  "eu-central-1",
  "ap-southeast-1",
] as const;

export type Region = (typeof SUPPORTED_REGIONS)[number];

export function isSupportedRegion(r: string): r is Region {
  return (SUPPORTED_REGIONS as readonly string[]).includes(r);
}

function allowedCorsOrigins(): string[] {
  const raw = process.env.APP_ALLOWED_ORIGINS || process.env.APP_ORIGIN || "";
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  // Fail closed: if not configured, only allow same-origin uploads via the app.
  // Avoids the wildcard CORS that lets any site replay leaked presigned URLs.
  return list.length > 0 ? list : ["null"];
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

const clients = new Map<string, S3Client>();
export function getS3(region: string): S3Client {
  let c = clients.get(region);
  if (!c) {
    c = new S3Client({
      region,
      credentials: {
        accessKeyId: requireEnv("AWS_ACCESS_KEY_ID"),
        secretAccessKey: requireEnv("AWS_SECRET_ACCESS_KEY"),
      },
    });
    clients.set(region, c);
  }
  return c;
}

export function bucketName(region: string): string {
  // Allow a fully-qualified bucket name via AWS_BACKUP_BUCKET (single bucket, any region)
  const explicit = process.env.AWS_BACKUP_BUCKET;
  if (explicit) return explicit.toLowerCase();

  const raw = requireEnv("AWS_BACKUP_BUCKET_PREFIX")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/^-+|-+$/g, "");
  // If the prefix already ends with the region, use it as-is. Otherwise append.
  const name = raw.endsWith(`-${region}`) || raw === region ? raw : `${raw}-${region}`;
  // S3 bucket names: 3-63 chars
  return name.slice(0, 63);
}

const ensured = new Set<string>();

export async function ensureBucket(region: string): Promise<string> {
  if (!isSupportedRegion(region)) throw new Error(`Unsupported region: ${region}`);
  const name = bucketName(region);
  if (ensured.has(name)) return name;
  const s3 = getS3(region);
  // 1) Try HEAD. If it succeeds, the bucket exists and we have access.
  try {
    await s3.send(new HeadBucketCommand({ Bucket: name }));
    ensured.add(name);
    return name;
  } catch (headErr: any) {
    const status = headErr?.$metadata?.httpStatusCode;
    // 403 = exists but no access; 301 = wrong region. Both are not recoverable by CreateBucket.
    if (status === 403 || status === 301) {
      throw new Error(
        `Bucket "${name}" exists but is not accessible to this IAM user (HTTP ${status}). ` +
          `Grant s3:ListBucket / s3:GetObject / s3:PutObject on arn:aws:s3:::${name} or set AWS_BACKUP_BUCKET to a bucket you own.`,
      );
    }
    // 404 / NoSuchBucket → try to create.
  }
  // 2) Create + configure. If IAM lacks CreateBucket, surface an actionable error.
  try {
    await s3.send(
      new CreateBucketCommand({
        Bucket: name,
        CreateBucketConfiguration:
          region === "us-east-1" ? undefined : { LocationConstraint: region as any },
      }),
    );
    await s3.send(
      new PutBucketVersioningCommand({
        Bucket: name,
        VersioningConfiguration: { Status: "Enabled" },
      }),
    );
    await s3.send(
      new PutBucketCorsCommand({
        Bucket: name,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedHeaders: ["*"],
              AllowedMethods: ["GET", "PUT", "HEAD"],
              AllowedOrigins: allowedCorsOrigins(),
              ExposeHeaders: ["ETag", "x-amz-version-id"],
              MaxAgeSeconds: 600,
            },
          ],
        },
      }),
    );
    // Lifecycle: após 30 dias em STANDARD_IA, mover para GLACIER (mais barato p/ longo prazo).
    // Aplicável a todos os objetos sob o prefixo "users/".
    try {
      await s3.send(
        new PutBucketLifecycleConfigurationCommand({
          Bucket: name,
          LifecycleConfiguration: {
            Rules: [
              {
                ID: "auto-tier-to-glacier-after-30d",
                Status: "Enabled",
                Filter: { Prefix: "users/" },
                Transitions: [{ Days: 30, StorageClass: "GLACIER" }],
              },
            ],
          },
        }),
      );
    } catch (lcErr) {
      console.warn("Lifecycle config falhou (segue sem auto-tiering):", lcErr);
    }
  } catch (createErr: any) {
    const code = createErr?.name || createErr?.Code;
    if (code === "AccessDenied" || code === "AccessDeniedException") {
      throw new Error(
        `IAM user is not allowed to s3:CreateBucket "${name}". ` +
          `Either (a) pre-create the bucket in the AWS Console and set AWS_BACKUP_BUCKET="${name}", ` +
          `or (b) grant s3:CreateBucket, s3:PutBucketVersioning, s3:PutBucketCORS on arn:aws:s3:::${name}.`,
      );
    }
    throw createErr;
  }
  ensured.add(name);
  return name;
}

export async function presignPut(params: {
  region: string;
  bucket: string;
  key: string;
  contentType?: string;
  storageClass?: string;
  contentLength?: number;
}) {
  const cmd = new PutObjectCommand({
    Bucket: params.bucket,
    Key: params.key,
    ContentType: params.contentType ?? "application/octet-stream",
    StorageClass: params.storageClass as any,
    ContentLength: params.contentLength,
  });
  return getSignedUrl(getS3(params.region), cmd, { expiresIn: 900 });
}

export async function presignGet(params: { region: string; bucket: string; key: string }) {
  const cmd = new GetObjectCommand({ Bucket: params.bucket, Key: params.key });
  return getSignedUrl(getS3(params.region), cmd, { expiresIn: 900 });
}

export async function headObject(params: { region: string; bucket: string; key: string }) {
  const r = await getS3(params.region).send(
    new HeadObjectCommand({ Bucket: params.bucket, Key: params.key }),
  );
  return {
    lastModified: r.LastModified ? r.LastModified.toISOString() : null,
    etag: r.ETag ?? null,
    versionId: r.VersionId ?? null,
    contentLength: Number(r.ContentLength ?? 0),
  };
}

export async function deleteObject(params: { region: string; bucket: string; key: string }) {
  await getS3(params.region).send(
    new DeleteObjectCommand({ Bucket: params.bucket, Key: params.key }),
  );
}