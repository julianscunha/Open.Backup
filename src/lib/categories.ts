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