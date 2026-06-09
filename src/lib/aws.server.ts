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
import { PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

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
  const prefix = requireEnv("AWS_BACKUP_BUCKET_PREFIX")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
  return `${prefix}-${region}`;
}

const ensured = new Set<string>();

export async function ensureBucket(region: string): Promise<string> {
  if (!isSupportedRegion(region)) throw new Error(`Unsupported region: ${region}`);
  const name = bucketName(region);
  if (ensured.has(name)) return name;
  const s3 = getS3(region);
  try {
    await s3.send(new HeadBucketCommand({ Bucket: name }));
  } catch {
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
              AllowedOrigins: ["*"],
              ExposeHeaders: ["ETag", "x-amz-version-id"],
              MaxAgeSeconds: 3000,
            },
          ],
        },
      }),
    );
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
}) {
  const cmd = new PutObjectCommand({
    Bucket: params.bucket,
    Key: params.key,
    ContentType: params.contentType ?? "application/octet-stream",
    StorageClass: params.storageClass as any,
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