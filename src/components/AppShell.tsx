import { Link, useRouter, useLocation } from "@tanstack/react-router";
import { Cloud, LayoutDashboard, Upload, Folder, Settings, LogOut, Lock, Unlock } from "lucide-react";
import { type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useEncryptionKey } from "./EncryptionKeyProvider";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/upload", label: "Upload", icon: Upload },
  { to: "/files", label: "Arquivos", icon: Folder },
  { to: "/settings", label: "Configurações", icon: Settings },
] as const;

export function AppShell({ children, email }: { children: ReactNode; email?: string | null }) {
  const router = useRouter();
  const loc = useLocation();
  const { key, lock } = useEncryptionKey();

  async function handleSignOut() {
    lock();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden md:flex w-60 flex-col border-r bg-sidebar text-sidebar-foreground">
        <div className="flex items-center gap-2 px-4 py-4 border-b">
          <Cloud className="h-5 w-5 text-primary" />
          <span className="font-semibold">Cloud Backup</span>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {NAV.map((n) => {
            const Icon = n.icon;
            const active = loc.pathname.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "hover:bg-sidebar-accent/50"
                }`}
              >
                <Icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t p-3 space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            {key ? <Unlock className="h-3 w-3 text-primary" /> : <Lock className="h-3 w-3" />}
            <span>{key ? "Criptografia ativa" : "Bloqueado"}</span>
          </div>
          <div className="truncate">{email}</div>
          <Button variant="outline" size="sm" onClick={handleSignOut} className="w-full">
            <LogOut className="h-3 w-3 mr-2" /> Sair
          </Button>
        </div>
      </aside>
      <main className="flex-1 min-w-0">
        <header className="md:hidden flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-primary" />
            <span className="font-semibold">Cloud Backup</span>
          </div>
          <Button variant="ghost" size="sm" onClick={handleSignOut}><LogOut className="h-4 w-4" /></Button>
        </header>
        <nav className="md:hidden flex border-b overflow-x-auto">
          {NAV.map((n) => {
            const Icon = n.icon;
            const active = loc.pathname.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex flex-1 min-w-fit items-center justify-center gap-2 px-3 py-2 text-xs ${
                  active ? "border-b-2 border-primary text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}