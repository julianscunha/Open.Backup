import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pickStorageClass } from "@/lib/categories";

type FileCategory = "photo" | "video" | "document" | "audio" | "other";
type StorageClass = "STANDARD" | "STANDARD_IA" | "GLACIER_IR" | "GLACIER" | "DEEP_ARCHIVE";

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select("*")
      .eq("id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

export const updateProfileSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (i: {
      default_region?: string;
      retention_days?: number;
      display_name?: string;
      quota_bytes?: number;
    }) => i,
  )
  .handler(async ({ context, data }) => {
    const MAX_QUOTA = 16 * 1024 ** 4; // 16 TiB
    if (data.quota_bytes !== undefined) {
      if (!Number.isFinite(data.quota_bytes) || data.quota_bytes <= 0 || data.quota_bytes > MAX_QUOTA) {
        throw new Error("Quota inválida. Valor máximo permitido: 16 TB.");
      }
    }
    const { error } = await context.supabase
      .from("profiles")
      .update(data)
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Define a senha de criptografia pela primeira vez (grava o verifier).
// Falha se já existir verifier — use changeEncryptionPassword para trocar.
export const setEncryptionVerifier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { verifier: string }) => i)
  .handler(async ({ context, data }) => {
    const { data: row } = await context.supabase
      .from("profiles")
      .select("encryption_verifier")
      .eq("id", context.userId)
      .maybeSingle();
    if (row?.encryption_verifier) {
      throw new Error("Senha de criptografia já configurada. Use a opção de troca.");
    }
    const { error } = await context.supabase
      .from("profiles")
      .update({ encryption_verifier: data.verifier })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Troca o verifier (apenas após o cliente validar a senha atual e
// re-cifrar/migrar o que for necessário do lado do cliente).
export const changeEncryptionVerifier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { verifier: string }) => i)
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ encryption_verifier: data.verifier })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getPricing = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("pricing").select("*");
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const listMyFiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("files")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const checkExistingHashes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { hashes: string[] }) => i)
  .handler(async ({ context, data }) => {
    if (!data.hashes.length) return [];
    const { data: rows, error } = await context.supabase
      .from("files")
      .select("content_hash")
      .in("content_hash", data.hashes);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r) => r.content_hash);
  });

export const presignUploadFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (i: {
      region: string;
      content_hash: string;
      content_type: string;
      size_bytes: number;
      encrypted_size_bytes?: number;
      category?: FileCategory;
    }) => i,
  )
  .handler(async ({ context, data }) => {
    const aws = await import("@/lib/aws.server");
    // Server-enforced upload size cap (per-object), bound to the presigned URL.
    const MAX_OBJECT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB
    const expected = Number(data.encrypted_size_bytes ?? data.size_bytes);
    if (!Number.isFinite(expected) || expected <= 0 || expected > MAX_OBJECT_BYTES) {
      throw new Error("Tamanho de upload inválido.");
    }
    // Quota check
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("used_bytes, quota_bytes, retention_days")
      .eq("id", context.userId)
      .maybeSingle();
    if (profile && profile.used_bytes + expected > profile.quota_bytes) {
      throw new Error("Cota excedida. Aumente a quota ou remova arquivos.");
    }
    const storageClass = pickStorageClass(profile?.retention_days ?? 0, data.category);
    const bucket = await aws.ensureBucket(data.region);
    const key = `users/${context.userId}/${data.content_hash}`;
    const url = await aws.presignPut({
      region: data.region,
      bucket,
      key,
      contentType: data.content_type,
      storageClass,
      contentLength: expected,
    });
    return { url, bucket, key, storage_class: storageClass };
  });

export const registerFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (i: {
      folder_path: string;
      original_name_encrypted: string;
      original_name_hint: string;
      content_hash: string;
      size_bytes: number;
      encrypted_size_bytes: number;
      mime_type: string | null;
      category: FileCategory;
      region: string;
      storage_class: StorageClass;
      s3_bucket: string;
      s3_key: string;
      s3_etag: string | null;
      s3_version_id: string | null;
      iv: string;
      compressed: boolean;
    }) => i,
  )
  .handler(async ({ context, data }) => {
    const aws = await import("@/lib/aws.server");
    // Verify actual uploaded size from S3 — never trust client-supplied encrypted_size_bytes.
    const head = await aws.headObject({
      region: data.region,
      bucket: data.s3_bucket,
      key: data.s3_key,
    });
    const actualEncryptedSize = Number(head.contentLength ?? 0);
    if (!actualEncryptedSize) {
      throw new Error("Objeto não encontrado no armazenamento.");
    }
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("retention_days, used_bytes, quota_bytes")
      .eq("id", context.userId)
      .maybeSingle();
    if (profile && profile.used_bytes + actualEncryptedSize > profile.quota_bytes) {
      // Roll back the orphan object to avoid wasting storage.
      try {
        await aws.deleteObject({ region: data.region, bucket: data.s3_bucket, key: data.s3_key });
      } catch {}
      throw new Error("Cota excedida. Upload cancelado.");
    }
    const { data: row, error } = await context.supabase
      .from("files")
      .upsert(
        {
          ...data,
          user_id: context.userId,
          encrypted_size_bytes: actualEncryptedSize,
          s3_etag: head.etag ?? data.s3_etag,
          s3_version_id: head.versionId ?? data.s3_version_id,
          retention_days: profile?.retention_days ?? 0,
          last_modified_cloud: new Date().toISOString(),
        },
        { onConflict: "user_id,content_hash" },
      )
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const presignDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { file_id: string }) => i)
  .handler(async ({ context, data }) => {
    const aws = await import("@/lib/aws.server");
    const { data: row, error } = await context.supabase
      .from("files")
      .select("region,s3_bucket,s3_key,iv,mime_type,original_name_encrypted,compressed")
      .eq("id", data.file_id)
      .maybeSingle();
    if (error || !row) throw new Error(error?.message ?? "Arquivo não encontrado");
    const url = await aws.presignGet({ region: row.region, bucket: row.s3_bucket, key: row.s3_key });
    return { url, iv: row.iv, mime_type: row.mime_type, original_name_encrypted: row.original_name_encrypted, compressed: row.compressed };
  });

export const headFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { file_id: string }) => i)
  .handler(async ({ context, data }) => {
    const aws = await import("@/lib/aws.server");
    const { data: row, error } = await context.supabase
      .from("files")
      .select("region,s3_bucket,s3_key,updated_at,last_modified_cloud")
      .eq("id", data.file_id)
      .maybeSingle();
    if (error || !row) throw new Error(error?.message ?? "Arquivo não encontrado");
    const head = await aws.headObject({ region: row.region, bucket: row.s3_bucket, key: row.s3_key });
    return { ...head, local_updated_at: row.updated_at };
  });

export const deleteFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { file_id: string }) => i)
  .handler(async ({ context, data }) => {
    const aws = await import("@/lib/aws.server");
    const { data: row, error } = await context.supabase
      .from("files")
      .select("region,s3_bucket,s3_key,user_id")
      .eq("id", data.file_id)
      .maybeSingle();
    if (error || !row) throw new Error(error?.message ?? "Arquivo não encontrado");
    try {
      await aws.deleteObject({ region: row.region, bucket: row.s3_bucket, key: row.s3_key });
    } catch (e) {
      console.error("S3 delete failed", e);
    }
    const { error: delErr } = await context.supabase.from("files").delete().eq("id", data.file_id);
    if (delErr) throw new Error(delErr.message);
    return { ok: true };
  });

export const awsConfigured = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({
    configured: Boolean(
      process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && process.env.AWS_BACKUP_BUCKET_PREFIX,
    ),
  }));