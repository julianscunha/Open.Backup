import { createFileRoute } from "@tanstack/react-router";
import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Real Backup — Backup criptografado para AWS S3" },
      {
        name: "description",
        content:
          "Backup pessoal com criptografia ponta a ponta (AES-GCM 256) e armazenamento em AWS S3 multi-região. Sua senha nunca sai do dispositivo.",
      },
      { property: "og:title", content: "Real Backup — Backup criptografado para AWS S3" },
      {
        property: "og:description",
        content:
          "Backup pessoal com criptografia ponta a ponta e armazenamento em AWS S3 multi-região. O servidor nunca vê seus arquivos em claro.",
      },
      { property: "og:url", content: "https://whisper-sync-keeper.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://whisper-sync-keeper.lovable.app/" }],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    throw redirect({ to: data.user ? "/dashboard" : "/auth" });
  },
  component: Index,
});

function Index() {
  return null;
}
