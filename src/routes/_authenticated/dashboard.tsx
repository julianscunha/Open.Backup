import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMyProfile, listMyFiles, getPricing, awsConfigured } from "@/lib/s3.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, Upload as UploadIcon } from "lucide-react";
import { estimateStorageCost, formatUSD, type PricingRow } from "@/lib/cost";
import { formatBytes } from "@/lib/format";
import { CATEGORY_LABEL, type Category } from "@/lib/categories";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Real Backup" },
      {
        name: "description",
        content:
          "Visão geral do seu backup criptografado: uso de armazenamento, distribuição por categoria e custo estimado em AWS S3.",
      },
      { name: "robots", content: "noindex,nofollow" },
      { property: "og:title", content: "Dashboard — Real Backup" },
      {
        property: "og:description",
        content: "Painel privado com uso de armazenamento e custos do seu backup.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const fetchProfile = useServerFn(getMyProfile);
  const fetchFiles = useServerFn(listMyFiles);
  const fetchPricing = useServerFn(getPricing);
  const fetchAws = useServerFn(awsConfigured);

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const files = useQuery({ queryKey: ["files"], queryFn: () => fetchFiles() });
  const pricing = useQuery({ queryKey: ["pricing"], queryFn: () => fetchPricing() });
  const aws = useQuery({ queryKey: ["aws-configured"], queryFn: () => fetchAws() });

  const used = profile.data?.used_bytes ?? 0;
  const quota = profile.data?.quota_bytes ?? 0;
  const pct = quota ? Math.min(100, (used / quota) * 100) : 0;

  const byCategory: Record<string, { count: number; bytes: number }> = {};
  const byRegion: Record<string, { count: number; bytes: number; storage_class: string; region: string }> = {};
  let monthlyTotal = 0;

  for (const f of files.data ?? []) {
    byCategory[f.category] = byCategory[f.category] || { count: 0, bytes: 0 };
    byCategory[f.category].count++;
    byCategory[f.category].bytes += f.encrypted_size_bytes;
    const k = `${f.region}|${f.storage_class}`;
    byRegion[k] = byRegion[k] || { count: 0, bytes: 0, storage_class: f.storage_class, region: f.region };
    byRegion[k].count++;
    byRegion[k].bytes += f.encrypted_size_bytes;
    const price = (pricing.data ?? []).find(
      (p: PricingRow) => p.region === f.region && p.storage_class === f.storage_class,
    );
    if (price) {
      const e = estimateStorageCost({
        bytes: f.encrypted_size_bytes,
        pricing: price as PricingRow,
        retentionDays: profile.data?.retention_days ?? 30,
      });
      monthlyTotal += e.monthly;
    }
  }

  const projectedAnnual = monthlyTotal * 12;

  // Cada arquivo guarda sua própria retenção, definida no momento do upload.
  // Mudanças no setting do perfil só valem para uploads futuros.
  let nextExpiryDays: number | null = null;
  const now = Date.now();
  for (const f of files.data ?? []) {
    const r = (f as { retention_days?: number | null }).retention_days ?? 0;
    if (!r || r <= 0) continue; // 0 ou null = permanente
    const expiresAt = new Date(f.created_at).getTime() + r * 86400000;
    const days = Math.ceil((expiresAt - now) / 86400000);
    if (nextExpiryDays === null || days < nextExpiryDays) nextExpiryDays = days;
  }
  const expiryLabel =
    (files.data?.length ?? 0) === 0
      ? "Nenhum arquivo"
      : nextExpiryDays === null
        ? "Sem expiração"
        : nextExpiryDays <= 0
          ? "Expira hoje"
          : `Expirando em ${nextExpiryDays} dia${nextExpiryDays === 1 ? "" : "s"}`;

  return (
    <AppShell email={profile.data?.email}>
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold truncate">Dashboard</h1>
            <p className="text-sm text-muted-foreground">Visão geral do seu backup criptografado</p>
          </div>
          <Link to="/upload" className="w-full sm:w-auto">
            <Button className="w-full sm:w-auto"><UploadIcon className="h-4 w-4 mr-2" /> Novo upload</Button>
          </Link>
        </div>

        {aws.data && !aws.data.configured && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>AWS não configurada</AlertTitle>
            <AlertDescription>
              Adicione os secrets <code>AWS_ACCESS_KEY_ID</code>, <code>AWS_SECRET_ACCESS_KEY</code> e <code>AWS_BACKUP_BUCKET_PREFIX</code> para habilitar uploads.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Volume armazenado</CardDescription>
              <CardTitle className="text-2xl">{formatBytes(used)}</CardTitle>
            </CardHeader>
            <CardContent>
              <Progress value={pct} />
              <p className="mt-2 text-xs text-muted-foreground">
                {pct.toFixed(1)}% de {formatBytes(quota)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Custo mensal estimado</CardDescription>
              <CardTitle className="text-2xl">{formatUSD(monthlyTotal)}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">Anual: {formatUSD(projectedAnnual)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Arquivos</CardDescription>
              <CardTitle className="text-2xl">{files.data?.length ?? 0}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">{expiryLabel}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Por categoria</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {(["photo", "video", "document", "audio", "other"] as Category[]).map((c) => (
                <div key={c} className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">{CATEGORY_LABEL[c]}</p>
                  <p className="text-lg font-semibold">{byCategory[c]?.count ?? 0}</p>
                  <p className="text-xs text-muted-foreground">{formatBytes(byCategory[c]?.bytes ?? 0)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Por região e classe</CardTitle>
          </CardHeader>
          <CardContent>
            {Object.keys(byRegion).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum arquivo ainda.</p>
            ) : (
              <div className="space-y-2">
                {Object.entries(byRegion).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between text-sm border-b py-2 last:border-0">
                    <span>
                      {v.region} <span className="text-muted-foreground">· {v.storage_class}</span>
                    </span>
                    <span className="text-muted-foreground">
                      {v.count} arq · {formatBytes(v.bytes)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}