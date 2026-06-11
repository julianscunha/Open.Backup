import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useEncryptionKey } from "./EncryptionKeyProvider";
import { deriveKey, makeVerifier, checkVerifier } from "@/lib/crypto";
import { setEncryptionVerifier } from "@/lib/s3.functions";

export function UnlockEncryptionDialog({
  open,
  onOpenChange,
  saltB64,
  verifier,
  onUnlocked,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  saltB64: string;
  verifier: string | null;
  onUnlocked?: () => void;
}) {
  const { unlock } = useEncryptionKey();
  const setVerifierFn = useServerFn(setEncryptionVerifier);
  const qc = useQueryClient();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isFirstTime = !verifier;

  async function handleUnlock() {
    setBusy(true);
    setError(null);
    try {
      if (isFirstTime) {
        if (password.length < 8) throw new Error("Use ao menos 8 caracteres.");
        if (password !== confirm) throw new Error("As senhas não coincidem.");
        const key = await deriveKey(password, saltB64);
        const v = await makeVerifier(key);
        await setVerifierFn({ data: { verifier: v } });
        await unlock(password, saltB64);
        qc.invalidateQueries({ queryKey: ["profile"] });
      } else {
        const key = await deriveKey(password, saltB64);
        const ok = await checkVerifier(verifier!, key);
        if (!ok) throw new Error("Senha incorreta.");
        await unlock(password, saltB64);
      }
      setPassword("");
      setConfirm("");
      onOpenChange(false);
      onUnlocked?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isFirstTime ? "Defina sua senha de criptografia" : "Desbloquear criptografia"}</DialogTitle>
          <DialogDescription>
            {isFirstTime
              ? "Esta senha criptografa seus arquivos no seu dispositivo antes do upload. Guarde-a com cuidado — sem ela, seus dados não podem ser recuperados."
              : "Digite sua senha de criptografia para descriptografar arquivos nesta sessão."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="enc-pw">Senha de criptografia</Label>
          <Input
            id="enc-pw"
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && password && (!isFirstTime || confirm)) handleUnlock();
            }}
          />
          {isFirstTime && (
            <>
              <Label htmlFor="enc-pw2">Confirme a senha</Label>
              <Input
                id="enc-pw2"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button onClick={handleUnlock} disabled={!password || busy || (isFirstTime && !confirm)}>
            {busy ? "Processando..." : isFirstTime ? "Definir" : "Desbloquear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}