import { createFileRoute } from "@tanstack/react-router";
import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Cloud Backup" },
      { name: "description", content: "Backup criptografado de ponta a ponta para AWS S3." },
      { property: "og:title", content: "Cloud Backup" },
      { property: "og:description", content: "Backup criptografado de ponta a ponta para AWS S3." },
    ],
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
