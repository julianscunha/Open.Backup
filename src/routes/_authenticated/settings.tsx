import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMyProfile, updateProfileSettings, getPricing } from "@/lib/s3.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Configurações — Cloud Backup" }] }),
  component: SettingsPage,
});

const STORAGE_CLASSES = [
  { value: "STANDARD", label: "Standard — acesso imediato" },
  { value: "STANDARD_IA", label: "Standard-IA — acesso pouco frequente" },
  { value: "GLACIER_IR", label: "Glacier Instant Retrieval" },
  { value: "GLACIER", label: "Glacier Flexible Retrieval" },
  { value: "DEEP_ARCHIVE", label: "Deep Archive — mais barato" },
] as const;

function SettingsPage() {
  const fetchProfile = useServerFn(getMyProfile);
  const updateFn = useServerFn(updateProfileSettings);
  const fetchPricing = useServerFn(getPricing);
  const qc = useQueryClient();

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const pricing = useQuery({ queryKey: ["pricing"], queryFn: () => fetchPricing() });

  const [region, setRegion] = useState("us-east-1");
  const [storageClass, setStorageClass] = useState("STANDARD");
  const [retentionDays, setRetentionDays] = useState(365);
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    if (profile.data) {
      setRegion(profile.data.default_region);
      setStorageClass(profile.data.default_storage_class);
      setRetentionDays(profile.data.retention_days);
      setDisplayName(profile.data.display_name ?? "");
    }
  }, [profile.data]);

  const regions = Array.from(
    new Map((pricing.data ?? []).map((p: any) => [p.region, p.region_label])).entries(),
  );

  async function handleSave() {
    try {
      await updateFn({
        data: {
          default_region: region,
          default_storage_class: storageClass as any,
          retention_days: Number(retentionDays),
          display_name: displayName,
        },
      });
      toast.success("Configurações salvas");
      qc.invalidateQueries({ queryKey: ["profile"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const used = profile.data?.used_bytes ?? 0;
  const quota = profile.data?.quota_bytes ?? 0;
  const pct = quota ? (used / quota) * 100 : 0;

  return (
    <AppShell email={profile.data?.email}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold">Configurações</h1>
          <p className="text-sm text-muted-foreground">Padrões usados para novos uploads</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quota</CardTitle>
            <CardDescription>Limite de armazenamento da sua conta</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={pct} />
            <p className="text-sm text-muted-foreground">
              {formatBytes(used)} de {formatBytes(quota)} ({pct.toFixed(1)}%)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Padrões de backup</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Nome de exibição</Label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Região padrão</Label>
              <Select value={region} onValueChange={setRegion}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {regions.map(([code, label]) => (
                    <SelectItem key={code as string} value={code as string}>
                      {label as string} ({code as string})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Classe de storage padrão</Label>
              <Select value={storageClass} onValueChange={setStorageClass}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STORAGE_CLASSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Retenção (dias)</Label>
              <Input
                type="number"
                min={1}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Usado para estimar custos. Algumas classes têm mínimo de cobrança maior.
              </p>
            </div>
            <Button onClick={handleSave}>Salvar</Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}