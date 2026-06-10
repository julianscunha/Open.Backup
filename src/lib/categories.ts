export type Category = "photo" | "video" | "document" | "audio" | "other";

export function categoryFromMime(mime: string | null | undefined, name?: string): Category {
  const m = (mime ?? "").toLowerCase();
  if (m.startsWith("image/")) return "photo";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  if (
    m === "application/pdf" ||
    m.startsWith("application/vnd.openxmlformats") ||
    m.startsWith("application/vnd.ms-") ||
    m.startsWith("application/msword") ||
    m === "application/rtf" ||
    m.startsWith("text/")
  ) return "document";
  const ext = (name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (["jpg","jpeg","png","gif","webp","heic","avif","bmp","tiff"].includes(ext)) return "photo";
  if (["mp4","mov","webm","mkv","avi","m4v"].includes(ext)) return "video";
  if (["mp3","wav","flac","aac","ogg","m4a"].includes(ext)) return "audio";
  if (["pdf","doc","docx","xls","xlsx","ppt","pptx","txt","md","rtf","csv"].includes(ext)) return "document";
  return "other";
}

export const CATEGORY_LABEL: Record<Category, string> = {
  photo: "Fotos",
  video: "Vídeos",
  document: "Documentos",
  audio: "Áudio",
  other: "Outros",
};

// Heurística: tipos já comprimidos pela própria natureza (mídia/arquivos compactados)
// não devem ser comprimidos novamente — só desperdiça CPU.
const ALREADY_COMPRESSED_MIME_PREFIX = ["image/", "video/", "audio/"];
const ALREADY_COMPRESSED_MIME = new Set([
  "application/zip",
  "application/x-7z-compressed",
  "application/x-rar-compressed",
  "application/gzip",
  "application/x-bzip2",
  "application/x-xz",
  "application/pdf",
]);
const ALREADY_COMPRESSED_EXT = new Set([
  "zip","7z","rar","gz","bz2","xz","tgz","tbz","pdf",
  "jpg","jpeg","png","gif","webp","heic","avif","mp3","mp4","mov","mkv","webm","m4a","aac","ogg","flac",
]);

export function isCompressible(mime: string | null | undefined, name?: string): boolean {
  const m = (mime ?? "").toLowerCase();
  if (m && ALREADY_COMPRESSED_MIME_PREFIX.some((p) => m.startsWith(p))) return false;
  if (m && ALREADY_COMPRESSED_MIME.has(m)) return false;
  const ext = (name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext && ALREADY_COMPRESSED_EXT.has(ext)) return false;
  return true;
}

export type StorageClass = "STANDARD" | "STANDARD_IA" | "GLACIER_IR" | "GLACIER" | "DEEP_ARCHIVE";

/**
 * Escolha automática da classe inicial de storage. Independente da retenção,
 * tudo entra em STANDARD_IA — o ciclo de vida do bucket (configurado em ensureBucket)
 * move automaticamente para GLACIER após 30 dias quando a retenção é > 30 dias ou indefinida.
 * Isso é implícito para o usuário; ele só escolhe o período de retenção.
 */
export function pickStorageClass(_retentionDays: number, _category?: Category): StorageClass {
  return "STANDARD_IA";
}