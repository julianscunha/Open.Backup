import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { deriveKey } from "@/lib/crypto";
import { supabase } from "@/integrations/supabase/client";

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

  // Isolamento de sessão: ao trocar de usuário ou deslogar, descarta a chave.
  useEffect(() => {
    let currentUserId: string | null = null;
    supabase.auth.getUser().then(({ data }) => {
      currentUserId = data.user?.id ?? null;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user?.id ?? null;
      if (event === "SIGNED_OUT" || next !== currentUserId) {
        setKey(null);
      }
      currentUserId = next;
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo(() => ({ key, unlock, lock }), [key, unlock, lock]);

  return <EncryptionKeyContext.Provider value={value}>{children}</EncryptionKeyContext.Provider>;
}

export function useEncryptionKey(): Ctx {
  const ctx = useContext(EncryptionKeyContext);
  if (!ctx) throw new Error("useEncryptionKey must be used inside EncryptionKeyProvider");
  return ctx;
}