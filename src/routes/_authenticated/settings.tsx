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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Info } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Configurações — Cloud Backup" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const fetchProfile = useServerFn(getMyProfile);
  const updateFn = useServerFn(updateProfileSettings);
  const fetchPricing = useServerFn(getPricing);
  const qc = useQueryClient();

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const pricing = useQuery({ queryKey: ["pricing"], queryFn: () => fetchPricing() });

  const [region, setRegion] = useState("us-east-1");
  const [retentionDays, setRetentionDays] = useState<number>(365);
  const [initialRetention, setInitialRetention] = useState<number>(365);
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    if (profile.data) {
      setRegion(profile.data.default_region);
      const r = profile.data.retention_days ?? 0;
      setRetentionDays(r);
      setInitialRetention(r);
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
          retention_days: Number(retentionDays),
          display_name: displayName,
        },
      });
      toast.success("Configurações salvas");
      setInitialRetention(Number(retentionDays));
      qc.invalidateQueries({ queryKey: ["profile"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const used = profile.data?.used_bytes ?? 0;
  const quota = profile.data?.quota_bytes ?? 0;
  const pct = quota ? (used / quota) * 100 : 0;
  const retentionChanged = Number(retentionDays) !== initialRetention;
  const isPermanent = Number(retentionDays) === 0;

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
            <CardDescription>
              A classe de armazenamento é escolhida automaticamente conforme o tipo do arquivo
              e a retenção, otimizando custo sem você precisar pensar nisso.
            </CardDescription>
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
              <Label>Retenção (dias) — use 0 para indefinido</Label>
              <Input
                type="number"
                min={0}
                value={retentionDays}
                onChange={(e) => setRetentionDays(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                {isPermanent
                  ? "Retenção indefinida — arquivos permanecem até você removê-los manualmente."
                  : "Após esse período os arquivos podem ser removidos automaticamente."}
              </p>
            </div>

            {retentionChanged && (
              <Alert>
                <Info className="h-4 w-4" />
                <AlertTitle>A nova retenção só vale para arquivos futuros</AlertTitle>
                <AlertDescription>
                  Arquivos já enviados mantêm a retenção definida no momento do upload.
                  Para alterar, faça um novo upload ou remova manualmente.
                </AlertDescription>
              </Alert>
            )}

            <Button onClick={handleSave}>Salvar</Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
