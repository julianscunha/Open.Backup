import { Link, useRouter, useLocation } from "@tanstack/react-router";
import { Cloud, LayoutDashboard, Upload, Folder, Settings, LogOut, Lock, Unlock, Menu } from "lucide-react";
import { useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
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
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleSignOut() {
    lock();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  const navList = (
    <nav className="flex-1 p-2 space-y-1">
      {NAV.map((n) => {
        const Icon = n.icon;
        const active = loc.pathname.startsWith(n.to);
        return (
          <Link
            key={n.to}
            to={n.to}
            onClick={() => setMenuOpen(false)}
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
  );

  const footer = (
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
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-background">
      <aside className="hidden md:flex w-60 flex-col border-r bg-sidebar text-sidebar-foreground">
        <div className="flex items-center gap-2 px-4 py-4 border-b">
          <Cloud className="h-5 w-5 text-primary" />
          <span className="font-semibold">Cloud Backup</span>
        </div>
        {navList}
        {footer}
      </aside>
      <main className="flex-1 min-w-0 w-full">
        <header className="md:hidden grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b px-3 py-2">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Abrir menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 p-0 flex flex-col bg-sidebar text-sidebar-foreground">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <div className="flex items-center gap-2 px-4 py-4 border-b">
                <Cloud className="h-5 w-5 text-primary" />
                <span className="font-semibold">Cloud Backup</span>
              </div>
              {navList}
              {footer}
            </SheetContent>
          </Sheet>
          <div className="flex items-center gap-2 min-w-0 justify-center">
            <Cloud className="h-5 w-5 text-primary shrink-0" />
            <span className="font-semibold truncate">Cloud Backup</span>
          </div>
          <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sair">
            <LogOut className="h-4 w-4" />
          </Button>
        </header>
        <div className="p-3 sm:p-4 md:p-6">{children}</div>
      </main>
    </div>
  );
}