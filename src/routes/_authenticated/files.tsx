import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getMyProfile, listMyFiles, presignDownload, deleteFile } from "@/lib/s3.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Download, Eye, Trash2, Lock, Image as ImageIcon, FileText, Music, Video, File as FileIcon } from "lucide-react";
import { decryptBlob, decryptString, gzipDecompress } from "@/lib/crypto";
import { zipSync } from "fflate";
import { useEncryptionKey } from "@/components/EncryptionKeyProvider";
import { UnlockEncryptionDialog } from "@/components/UnlockEncryptionDialog";
import { MediaThumb } from "@/components/MediaThumb";
import { formatBytes, formatDate } from "@/lib/format";
import { CATEGORY_LABEL, type Category } from "@/lib/categories";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/files")({
  head: () => ({
    meta: [
      { title: "Arquivos — Real Backup" },
      {
        name: "description",
        content:
          "Navegue, visualize e baixe seus arquivos criptografados armazenados em AWS S3 pelo Real Backup.",
      },
      { name: "robots", content: "noindex,nofollow" },
      { property: "og:title", content: "Arquivos — Real Backup" },
      {
        property: "og:description",
        content: "Biblioteca privada dos seus arquivos criptografados ponta a ponta.",
      },
    ],
  }),
  component: FilesPage,
});

type Row = {
  id: string;
  category: string;
  size_bytes: number;
  mime_type: string | null;
  created_at: string;
  original_name_encrypted: string;
  original_name_hint: string | null;
  region: string;
  storage_class: string;
  compressed?: boolean;
};

function FilesPage() {
  const fetchProfile = useServerFn(getMyProfile);
  const fetchFiles = useServerFn(listMyFiles);
  const presignFn = useServerFn(presignDownload);
  const deleteFn = useServerFn(deleteFile);
  const qc = useQueryClient();

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const files = useQuery({ queryKey: ["files"], queryFn: () => fetchFiles() });

  const { key } = useEncryptionKey();
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  const [viewer, setViewer] = useState<{ url: string; mime: string; name: string } | null>(null);
  const [tab, setTab] = useState<Category | "all">("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchBusy, setBatchBusy] = useState(false);

  useEffect(() => {
    if (!key || !files.data) return;
    let active = true;
    (async () => {
      const out: Record<string, string> = {};
      for (const f of files.data as Row[]) {
        if (names[f.id]) continue;
        try {
          out[f.id] = await decryptString(f.original_name_encrypted, key);
        } catch {
          out[f.id] = `Arquivo.${f.original_name_hint ?? ""}`;
        }
      }
      if (active && Object.keys(out).length) setNames((n) => ({ ...n, ...out }));
    })();
    return () => {
      active = false;
    };
  }, [key, files.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = (files.data as Row[] | undefined)?.filter((f) => tab === "all" || f.category === tab) ?? [];
  const allSelected = filtered.length > 0 && filtered.every((f) => selected.has(f.id));
  const someSelected = selected.size > 0;

  function toggleOne(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(filtered.map((f) => f.id)));
  }

  async function downloadOne(file: Row): Promise<void> {
    if (!key) throw new Error("Desbloqueie a criptografia.");
    const plain = await decryptToBytes(file);
    const blob = new Blob([plain], { type: file.mime_type ?? "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = names[file.id] ?? `arquivo.${file.original_name_hint ?? "bin"}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function decryptToBytes(file: Row): Promise<ArrayBuffer> {
    if (!key) throw new Error("Desbloqueie a criptografia.");
    const { url, iv } = await presignFn({ data: { file_id: file.id } });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Falha ao baixar (${res.status})`);
    const enc = await res.arrayBuffer();
    let plain = await decryptBlob(enc, iv, key);
    if (file.compressed) plain = await gzipDecompress(plain);
    return plain;
  }

  function uniqueName(taken: Set<string>, base: string): string {
    if (!taken.has(base)) { taken.add(base); return base; }
    const dot = base.lastIndexOf(".");
    const stem = dot > 0 ? base.slice(0, dot) : base;
    const ext = dot > 0 ? base.slice(dot) : "";
    let i = 2;
    while (taken.has(`${stem} (${i})${ext}`)) i++;
    const name = `${stem} (${i})${ext}`;
    taken.add(name);
    return name;
  }

  async function handleBatchDownload() {
    if (!key) return setUnlockOpen(true);
    const items = filtered.filter((f) => selected.has(f.id));
    if (!items.length) return;
    setBatchBusy(true);
    try {
      if (items.length === 1) {
        await downloadOne(items[0]);
        toast.success("Arquivo baixado");
        return;
      }
      const taken = new Set<string>();
      const entries: Record<string, Uint8Array> = {};
      for (const f of items) {
        const bytes = await decryptToBytes(f);
        const base = names[f.id] ?? `arquivo-${f.id}.${f.original_name_hint ?? "bin"}`;
        entries[uniqueName(taken, base)] = new Uint8Array(bytes);
      }
      const zipped = zipSync(entries, { level: 0 });
      // Copy into a fresh ArrayBuffer so Blob doesn't choke on SharedArrayBuffer typings
      const buf = new Uint8Array(zipped.byteLength);
      buf.set(zipped);
      const blob = new Blob([buf], { type: "application/zip" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      const ts = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
      a.download = `backup-${ts}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast.success(`${items.length} arquivos compactados`);
    } catch (e) {
      console.error(e);
      toast.error((e as Error).message || "Falha ao gerar o zip");
    } finally {
      setBatchBusy(false);
    }
  }

  async function handleBatchDelete() {
    const items = filtered.filter((f) => selected.has(f.id));
    if (!items.length) return;
    if (!confirm(`Excluir ${items.length} arquivo(s) da nuvem? Esta ação não pode ser desfeita.`)) return;
    setBatchBusy(true);
    let ok = 0, fail = 0;
    for (const f of items) {
      try {
        await deleteFn({ data: { file_id: f.id } });
        ok++;
      } catch (e) {
        fail++;
        console.error(e);
      }
    }
    setBatchBusy(false);
    setSelected(new Set());
    qc.invalidateQueries({ queryKey: ["files"] });
    qc.invalidateQueries({ queryKey: ["profile"] });
    if (fail) toast.error(`${ok} excluídos, ${fail} falharam`);
    else toast.success(`${ok} arquivo(s) excluído(s)`);
  }

  async function handleView(file: Row) {
    if (!key) return setUnlockOpen(true);
    try {
      const { url, iv } = await presignFn({ data: { file_id: file.id } });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Falha ao baixar (${res.status})`);
      const enc = await res.arrayBuffer();
      let plain = await decryptBlob(enc, iv, key);
      if (file.compressed) plain = await gzipDecompress(plain);
      const blob = new Blob([plain], { type: file.mime_type ?? "application/octet-stream" });
      const objUrl = URL.createObjectURL(blob);
      setViewer({ url: objUrl, mime: file.mime_type ?? "application/octet-stream", name: names[file.id] ?? "arquivo" });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleDownload(file: Row) {
    if (!key) return setUnlockOpen(true);
    try {
      const { url, iv } = await presignFn({ data: { file_id: file.id } });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Falha ao baixar (${res.status})`);
      const enc = await res.arrayBuffer();
      let plain = await decryptBlob(enc, iv, key);
      if (file.compressed) plain = await gzipDecompress(plain);
      const blob = new Blob([plain], { type: file.mime_type ?? "application/octet-stream" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = names[file.id] ?? `arquivo.${file.original_name_hint ?? "bin"}`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleDelete(file: Row) {
    if (!confirm("Excluir este arquivo da nuvem? Esta ação não pode ser desfeita.")) return;
    try {
      await deleteFn({ data: { file_id: file.id } });
      qc.invalidateQueries({ queryKey: ["files"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Arquivo excluído");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <AppShell email={profile.data?.email}>
      <div className="mx-auto w-full max-w-6xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold truncate">Arquivos</h1>
            <p className="text-sm text-muted-foreground">Total: {files.data?.length ?? 0}</p>
          </div>
          {!key && profile.data && (
            <Button variant="outline" onClick={() => setUnlockOpen(true)} className="w-full sm:w-auto">
              <Lock className="h-4 w-4 mr-2" /> Desbloquear para ver nomes
            </Button>
          )}
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="all">Tudo</TabsTrigger>
            {(["photo", "video", "document", "audio", "other"] as Category[]).map((c) => (
              <TabsTrigger key={c} value={c}>{CATEGORY_LABEL[c]}</TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={tab} className="mt-4">
            {filtered.length === 0 ? (
              <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">Nenhum arquivo nesta categoria.</CardContent></Card>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-3 px-2 py-1 flex-wrap">
                  <Checkbox checked={allSelected} onCheckedChange={toggleAll} aria-label="Selecionar todos" />
                  <span className="text-sm text-muted-foreground">
                    {someSelected ? `${selected.size} selecionado(s)` : "Selecionar todos"}
                  </span>
                  {someSelected && (
                    <div className="ml-auto flex gap-2 w-full sm:w-auto">
                      <Button size="sm" variant="outline" onClick={handleBatchDownload} disabled={batchBusy} className="flex-1 sm:flex-none">
                        <Download className="h-4 w-4 mr-1" /> Baixar
                      </Button>
                      <Button size="sm" variant="outline" onClick={handleBatchDelete} disabled={batchBusy} className="flex-1 sm:flex-none">
                        <Trash2 className="h-4 w-4 mr-1 text-destructive" /> Excluir
                      </Button>
                    </div>
                  )}
                </div>
                {filtered.map((f) => (
                  <Card key={f.id}>
                    <CardContent className="grid grid-cols-[auto_auto_minmax(0,1fr)] sm:flex sm:items-center items-center gap-2 sm:gap-3 py-3">
                      <Checkbox
                        checked={selected.has(f.id)}
                        onCheckedChange={() => toggleOne(f.id)}
                        aria-label="Selecionar arquivo"
                      />
                      {f.category === "photo" || f.category === "video" ? (
                        <MediaThumb
                          fileId={f.id}
                          kind={f.category as "photo" | "video"}
                          mime={f.mime_type}
                          compressed={f.compressed}
                          onClick={f.category === "video" ? () => handleView(f) : () => handleView(f)}
                        />
                      ) : (
                        <CategoryIcon category={f.category} />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="truncate font-medium">
                          {names[f.id] ?? (key ? "Decifrando…" : `Criptografado (.${f.original_name_hint ?? "bin"})`)}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {formatBytes(f.size_bytes)} · {f.region} · {f.storage_class} · {formatDate(f.created_at)}
                        </p>
                      </div>
                      <div className="col-span-full flex justify-end gap-1 sm:contents">
                        <Button variant="ghost" size="sm" onClick={() => handleView(f)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDownload(f)}>
                          <Download className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(f)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {profile.data && (
        <UnlockEncryptionDialog
          open={unlockOpen}
          onOpenChange={setUnlockOpen}
          saltB64={profile.data.encryption_salt}
          verifier={(profile.data as { encryption_verifier?: string | null }).encryption_verifier ?? null}
        />
      )}

      <Dialog open={!!viewer} onOpenChange={(o) => { if (!o && viewer) { URL.revokeObjectURL(viewer.url); setViewer(null); } }}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate">{viewer?.name}</DialogTitle>
          </DialogHeader>
          {viewer && <ViewerBody url={viewer.url} mime={viewer.mime} />}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function CategoryIcon({ category }: { category: string }) {
  const cls = "h-5 w-5 text-muted-foreground shrink-0";
  if (category === "photo") return <ImageIcon className={cls} />;
  if (category === "video") return <Video className={cls} />;
  if (category === "audio") return <Music className={cls} />;
  if (category === "document") return <FileText className={cls} />;
  return <FileIcon className={cls} />;
}

function ViewerBody({ url, mime }: { url: string; mime: string }) {
  if (mime.startsWith("image/")) return <img src={url} alt="" className="max-h-[70vh] mx-auto" />;
  if (mime.startsWith("video/")) return <video src={url} controls className="max-h-[70vh] w-full" />;
  if (mime.startsWith("audio/")) return <audio src={url} controls className="w-full" />;
  if (mime === "application/pdf") return <iframe src={url} className="w-full h-[70vh]" />;
  if (mime.startsWith("text/")) return <iframe src={url} className="w-full h-[70vh] bg-white" />;
  return (
    <div className="text-center py-8">
      <p className="text-sm text-muted-foreground mb-4">Pré-visualização indisponível para este tipo.</p>
      <a href={url} download className="underline text-primary text-sm">Baixar arquivo</a>
    </div>
  );
}