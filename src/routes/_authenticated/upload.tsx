import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  getMyProfile,
  getPricing,
  checkExistingHashes,
  presignUploadFn,
  registerFile,
  awsConfigured,
} from "@/lib/s3.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, FolderUp, Upload as UploadIcon, CheckCircle2, FileWarning, X } from "lucide-react";
import { encryptBlob, encryptString, sha256Hex, gzipCompress } from "@/lib/crypto";
import { categoryFromMime, isCompressible } from "@/lib/categories";
import { estimateStorageCost, formatUSD, type PricingRow } from "@/lib/cost";
import { formatBytes } from "@/lib/format";
import { useEncryptionKey } from "@/components/EncryptionKeyProvider";
import { UnlockEncryptionDialog } from "@/components/UnlockEncryptionDialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/upload")({
  head: () => ({ meta: [{ title: "Upload — Real Backup" }] }),
  component: UploadPage,
});

type Item = {
  file: File;
  hash?: string;
  status: "pending" | "hashing" | "duplicate" | "ready" | "uploading" | "done" | "error";
  progress: number;
  error?: string;
  willCompress: boolean;
  estimatedCompressedSize?: number; // for stats display (best-effort: same as original until measured)
};

function UploadPage() {
  const fetchProfile = useServerFn(getMyProfile);
  const fetchPricing = useServerFn(getPricing);
  const fetchAws = useServerFn(awsConfigured);
  const checkHashesFn = useServerFn(checkExistingHashes);
  const presignFn = useServerFn(presignUploadFn);
  const registerFn = useServerFn(registerFile);
  const qc = useQueryClient();

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const pricing = useQuery({ queryKey: ["pricing"], queryFn: () => fetchPricing() });
  const aws = useQuery({ queryKey: ["aws-configured"], queryFn: () => fetchAws() });

  const [items, setItems] = useState<Item[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { key } = useEncryptionKey();
  const [unlockOpen, setUnlockOpen] = useState(false);
  const dirRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const totalBytes = items.reduce((s, i) => (i.status === "duplicate" ? s : s + i.file.size), 0);
  const compressibleCount = items.filter((i) => i.status !== "duplicate" && i.willCompress).length;
  const compressibleBytes = items
    .filter((i) => i.status !== "duplicate" && i.willCompress)
    .reduce((s, i) => s + i.file.size, 0);

  // Server picks storage class implicitly. For cost estimate we use STANDARD_IA (default tier).
  const pricingRow = (pricing.data ?? []).find(
    (p: PricingRow) =>
      p.region === profile.data?.default_region && p.storage_class === "STANDARD_IA",
  ) as PricingRow | undefined;
  const retention = profile.data?.retention_days ?? 0;
  const estimate = pricingRow
    ? estimateStorageCost({
        bytes: totalBytes,
        pricing: pricingRow,
        retentionDays: retention === 0 ? 365 : retention, // for estimation only
        putRequests: items.filter((i) => i.status !== "duplicate").length,
      })
    : null;

  async function addFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    const fresh: Item[] = Array.from(list).map((f) => ({
      file: f,
      status: "pending",
      progress: 0,
      willCompress: isCompressible(f.type, f.name),
    }));
    setItems((cur) => [...cur, ...fresh]);
    setAnalyzing(true);
    try {
      const hashed: Item[] = [];
      for (const it of fresh) {
        const buf = await it.file.arrayBuffer();
        const hash = await sha256Hex(buf);
        hashed.push({ ...it, hash, status: "ready" });
      }
      const existing = new Set(await checkHashesFn({ data: { hashes: hashed.map((h) => h.hash!) } }));
      setItems((cur) => {
        const map = new Map(cur.map((c) => [c.file, c]));
        for (const h of hashed) {
          const status: Item["status"] = existing.has(h.hash!) ? "duplicate" : "ready";
          map.set(h.file, { ...h, status });
        }
        return Array.from(map.values());
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAnalyzing(false);
    }
  }

  function removeItem(idx: number) {
    setItems((cur) => cur.filter((_, i) => i !== idx));
  }

  async function startUpload() {
    if (!key) {
      setUnlockOpen(true);
      return;
    }
    if (!profile.data) return;
    setUploading(true);
    try {
      const region = profile.data.default_region;
      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        if (it.status !== "ready") continue;
        try {
          setItems((cur) => cur.map((c, i) => (i === idx ? { ...c, status: "uploading", progress: 5 } : c)));
          let plain = await it.file.arrayBuffer();
          let compressed = false;
          if (it.willCompress) {
            try {
              const z = await gzipCompress(plain);
              if (z.byteLength < plain.byteLength * 0.95) {
                plain = z;
                compressed = true;
              }
            } catch {
              // se falhar, segue sem compressão
            }
          }
          const { blob, ivB64 } = await encryptBlob(plain, key);
          const encryptedName = await encryptString(it.file.name, key);
          const category = categoryFromMime(it.file.type, it.file.name);
          const presign = await presignFn({
            data: {
              region,
              content_hash: it.hash!,
              content_type: "application/octet-stream",
              size_bytes: blob.size,
              encrypted_size_bytes: blob.size,
              category,
            },
          });
          setItems((cur) =>
            cur.map((c, i) =>
              i === idx
                ? { ...c, progress: 30, estimatedCompressedSize: compressed ? plain.byteLength : c.file.size }
                : c,
            ),
          );
          await new Promise<void>((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("PUT", presign.url);
            xhr.setRequestHeader("Content-Type", "application/octet-stream");
            xhr.upload.onprogress = (e) => {
              if (e.lengthComputable) {
                const p = 30 + (e.loaded / e.total) * 60;
                setItems((cur) => cur.map((c, i) => (i === idx ? { ...c, progress: p } : c)));
              }
            };
            xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`S3 ${xhr.status}`)));
            xhr.onerror = () => reject(new Error("Erro de rede"));
            xhr.send(blob);
          });
          await registerFn({
            data: {
              folder_path: "/",
              original_name_encrypted: encryptedName,
              original_name_hint: it.file.name.split(".").pop()?.toLowerCase() ?? "",
              content_hash: it.hash!,
              size_bytes: it.file.size,
              encrypted_size_bytes: blob.size,
              mime_type: it.file.type || null,
              category: category as any,
              region,
              storage_class: presign.storage_class as any,
              s3_bucket: presign.bucket,
              s3_key: presign.key,
              s3_etag: "",
              s3_version_id: null,
              iv: ivB64,
              compressed,
            },
          });
          setItems((cur) => cur.map((c, i) => (i === idx ? { ...c, status: "done", progress: 100 } : c)));
        } catch (e) {
          setItems((cur) =>
            cur.map((c, i) => (i === idx ? { ...c, status: "error", error: (e as Error).message } : c)),
          );
        }
      }
      qc.invalidateQueries({ queryKey: ["files"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Upload concluído");
    } finally {
      setUploading(false);
    }
  }

  const readyCount = items.filter((i) => i.status === "ready").length;
  const dupCount = items.filter((i) => i.status === "duplicate").length;

  return (
    <AppShell email={profile.data?.email}>
      <div className="mx-auto w-full max-w-5xl space-y-6">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold truncate">Upload</h1>
          <p className="text-sm text-muted-foreground">
            Os arquivos são comprimidos (quando vale a pena) e criptografados no seu navegador antes do envio.
          </p>
        </div>

        {aws.data && !aws.data.configured && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>AWS não configurada</AlertTitle>
            <AlertDescription>Configure os secrets AWS antes de fazer upload.</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap gap-3">
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => addFiles(e.target.files)}
              />
              <input
                ref={dirRef}
                type="file"
                hidden
                multiple
                {...({ webkitdirectory: "", directory: "" } as any)}
                onChange={(e) => addFiles(e.target.files)}
              />
              <Button variant="outline" onClick={() => fileRef.current?.click()}>
                <UploadIcon className="h-4 w-4 mr-2" /> Selecionar arquivos
              </Button>
              <Button variant="outline" onClick={() => dirRef.current?.click()}>
                <FolderUp className="h-4 w-4 mr-2" /> Selecionar pasta
              </Button>
              {items.length > 0 && (
                <Button variant="ghost" onClick={() => setItems([])} disabled={uploading}>
                  Limpar lista
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {items.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pré-visualização e custo estimado</CardTitle>
              <CardDescription>
                {readyCount} novo(s), {dupCount} duplicado(s) — {formatBytes(totalBytes)}
                {compressibleCount > 0 && (
                  <> · {compressibleCount} comprimível(eis) ({formatBytes(compressibleBytes)})</>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {estimate && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                  <Stat label="Mensal" value={formatUSD(estimate.monthly)} />
                  <Stat label="No período" value={formatUSD(estimate.storage)} />
                  <Stat label="Requests" value={formatUSD(estimate.requests)} />
                  <Stat label="Total estimado" value={formatUSD(estimate.total)} />
                </div>
              )}
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {items.map((it, idx) => {
                  const saved =
                    it.estimatedCompressedSize !== undefined && it.estimatedCompressedSize < it.file.size
                      ? it.file.size - it.estimatedCompressedSize
                      : 0;
                  return (
                    <div key={idx} className="flex items-center gap-3 border rounded-md p-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <p className="truncate font-medium">{it.file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatBytes(it.file.size)}
                          {it.willCompress && it.status !== "duplicate" && (
                            <> · será comprimido</>
                          )}
                          {saved > 0 && (
                            <> · economizou {formatBytes(saved)} ({((saved / it.file.size) * 100).toFixed(0)}%)</>
                          )}
                        </p>
                        {it.status === "uploading" && <Progress value={it.progress} className="mt-1 h-1" />}
                        {it.error && <p className="text-xs text-destructive mt-1">{it.error}</p>}
                      </div>
                      <span className="text-xs">
                        {it.status === "duplicate" && (
                          <span className="flex items-center gap-1 text-muted-foreground">
                            <FileWarning className="h-3 w-3" /> já existe
                          </span>
                        )}
                        {it.status === "done" && (
                          <span className="flex items-center gap-1 text-primary">
                            <CheckCircle2 className="h-3 w-3" /> ok
                          </span>
                        )}
                        {it.status === "ready" && <span className="text-muted-foreground">pronto</span>}
                        {it.status === "uploading" && (
                          <span className="text-primary">{it.progress.toFixed(0)}%</span>
                        )}
                        {it.status === "error" && <span className="text-destructive">erro</span>}
                      </span>
                      {(it.status === "ready" || it.status === "duplicate" || it.status === "error") &&
                        !uploading && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => removeItem(idx)}
                            aria-label="Remover"
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        )}
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={startUpload}
                  disabled={uploading || analyzing || readyCount === 0 || (aws.data && !aws.data.configured)}
                >
                  {uploading ? "Enviando..." : `Iniciar upload (${readyCount})`}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {profile.data && (
        <UnlockEncryptionDialog
          open={unlockOpen}
          onOpenChange={setUnlockOpen}
          saltB64={profile.data.encryption_salt}
          verifier={(profile.data as { encryption_verifier?: string | null }).encryption_verifier ?? null}
          onUnlocked={() => startUpload()}
        />
      )}
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}
