import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Image as ImageIcon, Play, Lock, Loader2 } from "lucide-react";
import { presignDownload } from "@/lib/s3.functions";
import { decryptBlob, gzipDecompress } from "@/lib/crypto";
import { useEncryptionKey } from "./EncryptionKeyProvider";

// Cache global de object URLs por id de arquivo (evita re-decifrar).
const urlCache = new Map<string, string>();
// Fila simples para limitar concorrência (3 simultâneos).
let running = 0;
const queue: Array<() => void> = [];
function acquire(): Promise<void> {
  return new Promise((resolve) => {
    const tryRun = () => {
      if (running < 3) {
        running++;
        resolve();
      } else {
        queue.push(tryRun);
      }
    };
    tryRun();
  });
}
function release() {
  running--;
  const next = queue.shift();
  if (next) next();
}

type Props = {
  fileId: string;
  kind: "photo" | "video";
  mime: string | null;
  compressed?: boolean;
  onClick?: () => void;
};

export function MediaThumb({ fileId, kind, mime, compressed, onClick }: Props) {
  const { key } = useEncryptionKey();
  const presignFn = useServerFn(presignDownload);
  const ref = useRef<HTMLDivElement | null>(null);
  const [url, setUrl] = useState<string | null>(urlCache.get(fileId) ?? null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">(
    urlCache.has(fileId) ? "ready" : "idle",
  );

  useEffect(() => {
    if (!key || url || state === "loading") return;
    const el = ref.current;
    if (!el) return;
    let cancelled = false;

    const load = async () => {
      setState("loading");
      await acquire();
      try {
        if (cancelled) return;
        const cached = urlCache.get(fileId);
        if (cached) {
          setUrl(cached);
          setState("ready");
          return;
        }
        const { url: presigned, iv } = await presignFn({ data: { file_id: fileId } });
        const res = await fetch(presigned);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const enc = await res.arrayBuffer();
        let plain = await decryptBlob(enc, iv, key);
        if (compressed) plain = await gzipDecompress(plain);
        const blob = new Blob([plain], { type: mime ?? (kind === "photo" ? "image/*" : "video/*") });
        const obj = URL.createObjectURL(blob);
        urlCache.set(fileId, obj);
        if (cancelled) {
          URL.revokeObjectURL(obj);
          urlCache.delete(fileId);
          return;
        }
        setUrl(obj);
        setState("ready");
      } catch {
        if (!cancelled) setState("error");
      } finally {
        release();
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [key, fileId, url, state, compressed, mime, kind, presignFn]);

  const Wrap = onClick ? "button" : "div";

  return (
    <Wrap
      ref={ref as never}
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`relative h-12 w-12 shrink-0 rounded-md overflow-hidden bg-muted flex items-center justify-center ${
        onClick ? "cursor-pointer hover:opacity-90" : ""
      }`}
      aria-label={kind === "video" ? "Reproduzir vídeo" : "Visualização da foto"}
    >
      {!key ? (
        <Lock className="h-4 w-4 text-muted-foreground" />
      ) : state === "loading" || state === "idle" ? (
        kind === "video" ? (
          <Play className="h-4 w-4 text-muted-foreground" />
        ) : (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        )
      ) : state === "error" || !url ? (
        kind === "video" ? (
          <Play className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ImageIcon className="h-4 w-4 text-muted-foreground" />
        )
      ) : kind === "photo" ? (
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <>
          <video
            src={url}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
            <Play className="h-4 w-4 text-white fill-white" />
          </span>
        </>
      )}
    </Wrap>
  );
}