import type { ReactNode } from "react";
import { Sidebar, MobileNav } from "@/components/admin/Sidebar";
import { UserMenu } from "@/components/admin/UserMenu";

/** Same frame as the other panel pages: sidebar, top bar, title. */
export function PageShell({ icon, title, subtitle, actions, children }: { icon: ReactNode; title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen text-foreground overflow-hidden">
      <div className="pointer-events-none fixed -top-40 -left-40 h-[500px] w-[500px] rounded-full bg-gold/15 blur-[120px]" />
      <div className="pointer-events-none fixed bottom-0 right-0 h-[500px] w-[500px] rounded-full bg-gold/10 blur-[120px]" />
      <Sidebar />
      <main className="flex-1 min-w-0 relative">
        <header className="sticky top-0 z-20 border-b border-border bg-background/70 backdrop-blur-2xl">
          <div className="flex items-center justify-between gap-4 px-4 lg:px-8 py-3.5">
            <div className="flex items-center gap-3 flex-1">
              <MobileNav />
            </div>
            <UserMenu />
          </div>
        </header>
        <div className="px-4 sm:px-6 lg:px-8 py-8 animate-fade-up">
          <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-gold-soft border border-gold/20">{icon}</div>
              <div className="min-w-0">
                <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">{title}</h1>
                {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
              </div>
            </div>
            {actions}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
