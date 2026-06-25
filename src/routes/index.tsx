import { createFileRoute } from "@tanstack/react-router";
import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { SITE_URL } from "@/lib/site";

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
      { property: "og:url", content: SITE_URL },
    ],
    links: [{ rel: "canonical", href: SITE_URL }],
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
