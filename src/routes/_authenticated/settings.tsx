import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMyProfile, updateProfileSettings, getPricing, setEncryptionVerifier, changeEncryptionVerifier } from "@/lib/s3.functions";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Info, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/format";
import { deriveKey, makeVerifier, checkVerifier } from "@/lib/crypto";
import { useEncryptionKey } from "@/components/EncryptionKeyProvider";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Configurações — Real Backup" },
      {
        name: "description",
        content:
          "Gerencie sua senha de criptografia, região padrão de armazenamento, retenção e preferências do Real Backup.",
      },
      { name: "robots", content: "noindex,nofollow" },
      { property: "og:title", content: "Configurações — Real Backup" },
      {
        property: "og:description",
        content: "Ajuste senha de criptografia, região e retenção do seu backup.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const fetchProfile = useServerFn(getMyProfile);
  const updateFn = useServerFn(updateProfileSettings);
  const fetchPricing = useServerFn(getPricing);
  const setVerifierFn = useServerFn(setEncryptionVerifier);
  const changeVerifierFn = useServerFn(changeEncryptionVerifier);
  const { unlock } = useEncryptionKey();
  const qc = useQueryClient();

  const profile = useQuery({ queryKey: ["profile"], queryFn: () => fetchProfile() });
  const pricing = useQuery({ queryKey: ["pricing"], queryFn: () => fetchPricing() });

  const [region, setRegion] = useState("us-east-1");
  const [retentionDays, setRetentionDays] = useState<number>(365);
  const [initialRetention, setInitialRetention] = useState<number>(365);
  const [displayName, setDisplayName] = useState("");
  const [quotaGB, setQuotaGB] = useState<number>(10);

  useEffect(() => {
    if (profile.data) {
      setRegion(profile.data.default_region);
      const r = profile.data.retention_days ?? 0;
      setRetentionDays(r);
      setInitialRetention(r);
      setDisplayName(profile.data.display_name ?? "");
      const gb = Math.round(((profile.data.quota_bytes ?? 0) / (1024 ** 3)) * 100) / 100;
      setQuotaGB(gb);
    }
  }, [profile.data]);

  const regions = Array.from(
    new Map((pricing.data ?? []).map((p: any) => [p.region, p.region_label])).entries(),
  );

  async function handleSave() {
    try {
      const MAX_GB = 16 * 1024; // 16 TiB
      if (!Number.isFinite(quotaGB) || quotaGB <= 0 || quotaGB > MAX_GB) {
        throw new Error("Quota inválida. Defina um valor entre 1 GB e 16 TB (16384 GB).");
      }
      const quotaBytes = Math.round(quotaGB * 1024 ** 3);
      if (quotaBytes < used) {
        throw new Error("A nova quota é menor que o uso atual. Remova arquivos antes de reduzir.");
      }
      await updateFn({
        data: {
          default_region: region,
          retention_days: Number(retentionDays),
          display_name: displayName,
          quota_bytes: quotaBytes,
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

  const verifier = (profile.data as { encryption_verifier?: string | null } | undefined)?.encryption_verifier ?? null;
  const saltB64 = profile.data?.encryption_salt ?? "";
  const hasPassword = Boolean(verifier);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  async function handlePasswordSave() {
    setPwBusy(true);
    try {
      if (newPw.length < 8) throw new Error("Use ao menos 8 caracteres.");
      if (newPw !== confirmPw) throw new Error("As senhas não coincidem.");
      if (hasPassword) {
        const curKey = await deriveKey(currentPw, saltB64);
        const ok = await checkVerifier(verifier!, curKey);
        if (!ok) throw new Error("Senha atual incorreta.");
        const newKey = await deriveKey(newPw, saltB64);
        const v = await makeVerifier(newKey);
        await changeVerifierFn({ data: { verifier: v } });
        await unlock(newPw, saltB64);
        toast.success("Senha alterada. Arquivos antigos continuam acessíveis apenas com a senha original.", { duration: 8000 });
      } else {
        const newKey = await deriveKey(newPw, saltB64);
        const v = await makeVerifier(newKey);
        await setVerifierFn({ data: { verifier: v } });
        await unlock(newPw, saltB64);
        toast.success("Senha de criptografia definida.");
      }
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      qc.invalidateQueries({ queryKey: ["profile"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <AppShell email={profile.data?.email}>
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold truncate">Configurações</h1>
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
            <div className="space-y-2 pt-2">
              <Label>Limite de armazenamento (GB) — máx. 16384 (16 TB)</Label>
              <Input
                type="number"
                min={1}
                max={16384}
                step={1}
                value={quotaGB}
                onChange={(e) => setQuotaGB(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Defina manualmente a cota da sua conta. Salve em "Padrões de backup" abaixo.
              </p>
            </div>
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

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Lock className="h-4 w-4" /> Senha de criptografia
            </CardTitle>
            <CardDescription>
              Esta senha é usada para cifrar seus arquivos no seu dispositivo antes do upload.
              Ela nunca sai do navegador e não pode ser recuperada — guarde-a com cuidado.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {hasPassword && (
              <div className="space-y-2">
                <Label>Senha atual</Label>
                <Input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} />
              </div>
            )}
            <div className="space-y-2">
              <Label>{hasPassword ? "Nova senha" : "Senha"}</Label>
              <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Confirmar {hasPassword ? "nova senha" : "senha"}</Label>
              <Input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
            </div>

            {hasPassword && (
              <Alert>
                <Info className="h-4 w-4" />
                <AlertTitle>Atenção ao trocar a senha</AlertTitle>
                <AlertDescription>
                  Arquivos já enviados continuam cifrados com a senha anterior — você precisará
                  dela para descriptografá-los. A nova senha valerá para os próximos uploads.
                </AlertDescription>
              </Alert>
            )}

            <Button
              onClick={handlePasswordSave}
              disabled={pwBusy || !newPw || !confirmPw || (hasPassword && !currentPw)}
            >
              {pwBusy ? "Processando..." : hasPassword ? "Trocar senha" : "Definir senha"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
