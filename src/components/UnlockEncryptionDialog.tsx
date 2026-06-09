import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useEncryptionKey } from "./EncryptionKeyProvider";

export function UnlockEncryptionDialog({
  open,
  onOpenChange,
  saltB64,
  onUnlocked,
  isFirstTime,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  saltB64: string;
  onUnlocked?: () => void;
  isFirstTime?: boolean;
}) {
  const { unlock } = useEncryptionKey();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleUnlock() {
    setBusy(true);
    setError(null);
    try {
      await unlock(password, saltB64);
      setPassword("");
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
              if (e.key === "Enter" && password) handleUnlock();
            }}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button onClick={handleUnlock} disabled={!password || busy}>
            {busy ? "Processando..." : isFirstTime ? "Definir" : "Desbloquear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}