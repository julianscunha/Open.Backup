import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { deriveKey } from "@/lib/crypto";

type Ctx = {
  key: CryptoKey | null;
  unlock: (password: string, saltB64: string) => Promise<CryptoKey>;
  lock: () => void;
};

const EncryptionKeyContext = createContext<Ctx | null>(null);

export function EncryptionKeyProvider({ children }: { children: ReactNode }) {
  const [key, setKey] = useState<CryptoKey | null>(null);

  const unlock = useCallback(async (password: string, saltB64: string) => {
    const k = await deriveKey(password, saltB64);
    setKey(k);
    return k;
  }, []);

  const lock = useCallback(() => setKey(null), []);

  const value = useMemo(() => ({ key, unlock, lock }), [key, unlock, lock]);

  return <EncryptionKeyContext.Provider value={value}>{children}</EncryptionKeyContext.Provider>;
}

export function useEncryptionKey(): Ctx {
  const ctx = useContext(EncryptionKeyContext);
  if (!ctx) throw new Error("useEncryptionKey must be used inside EncryptionKeyProvider");
  return ctx;
}