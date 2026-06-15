import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { checkVerifier, deriveKey } from "@/lib/crypto";
import { supabase } from "@/integrations/supabase/client";
import { clearDeviceKey, loadDeviceKey, saveDeviceKey } from "@/lib/deviceKeyStore";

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
    try {
      const { data } = await supabase.auth.getUser();
      if (data.user?.id) await saveDeviceKey(data.user.id, k);
    } catch {
      /* ignore */
    }
    return k;
  }, []);

  const lock = useCallback(() => {
    setKey(null);
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.id) clearDeviceKey(data.user.id);
    });
  }, []);

  // Auto-unlock: ao montar, tenta carregar a chave persistida deste dispositivo
  // e validá-la contra o verifier do perfil. Se válida, libera sem prompt.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) return;
      const stored = await loadDeviceKey(uid);
      if (!stored) return;
      const { data: profile } = await supabase
        .from("profiles")
        .select("encryption_verifier")
        .eq("id", uid)
        .maybeSingle();
      const verifier = profile?.encryption_verifier;
      if (!verifier) return;
      const ok = await checkVerifier(verifier, stored);
      if (cancelled) return;
      if (ok) setKey(stored);
      else await clearDeviceKey(uid);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
        const prev = currentUserId;
        if (prev) clearDeviceKey(prev);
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