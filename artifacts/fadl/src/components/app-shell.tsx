import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Moon, Plus, Search, UserRound } from "lucide-react";
import type { UserProfile } from "@workspace/api-client-react";
import { Wordmark } from "@/components/brand";

export function AppShell({ user, children }: { user: UserProfile; children: ReactNode }) {
  const [loc] = useLocation();
  const isHost = user.role !== "receiver";
  const isRecv = user.role !== "host";
  const items = [
    ...(isHost ? [{ href: "/tonight", label: "Tonight", icon: Moon }, { href: "/post", label: "Post", icon: Plus }] : []),
    ...(isRecv ? [{ href: "/find", label: "Find food", icon: Search }] : []),
    { href: "/account", label: "Account", icon: UserRound },
  ];
  const findView = loc.startsWith("/find");

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-40 night-sky text-[hsl(40_45%_95%)] shadow-[0_8px_24px_-12px_hsl(222_55%_8%/.6)]">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <Wordmark light href={isHost ? "/tonight" : "/find"} />
          <span data-testid="text-org-name" className="max-w-[55%] truncate text-sm text-[hsl(40_30%_80%)]">{user.organizationName}</span>
        </div>
        {user.role === "both" && (
          <div className="mx-auto max-w-xl px-4 pb-3">
            <div className="relative grid grid-cols-2 rounded-2xl bg-[hsl(222_45%_22%)] p-1">
              <span className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-xl bg-gold transition-transform duration-300 ease-out"
                style={{ transform: findView ? "translateX(100%)" : "none" }} />
              <Link href="/tonight" data-testid="toggle-post-food" className={`relative z-10 py-2.5 text-center text-sm font-semibold transition-colors ${!findView ? "text-[hsl(222_55%_13%)]" : "text-[hsl(40_30%_85%)]"}`}>Post food</Link>
              <Link href="/find" data-testid="toggle-find-food" className={`relative z-10 py-2.5 text-center text-sm font-semibold transition-colors ${findView ? "text-[hsl(222_55%_13%)]" : "text-[hsl(40_30%_85%)]"}`}>Find food</Link>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-xl px-4 pt-5 pb-nav">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[hsl(222_40%_22%)] bg-navy pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
          {items.map(({ href, label, icon: Icon }) => {
            const active = loc === href || (href !== "/" && loc.startsWith(href));
            return (
              <Link key={href} href={href} data-testid={`nav-${label.toLowerCase().replace(" ", "-")}`}
                className={`tap flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-gold" : "text-[hsl(40_20%_70%)]"}`}>
                <span className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${active ? "bg-[hsl(40_80%_55%/.16)]" : ""}`}><Icon className="h-5 w-5" /></span>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
