import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  BarChart3,
  Building2,
  Check,
  ChevronDown,
  GraduationCap,
  HeartHandshake,
  Home,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Search,
  UserRound,
} from "lucide-react";
import {
  useDemoLogin,
  useLogoutAccount,
  type DemoLoginInputDemoRole,
  type UserProfile,
} from "@workspace/api-client-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { Wordmark } from "@/components/brand";
import { errMsg, useRefreshSession } from "@/lib/fadl";

const DEMO_ROLE_BY_EMAIL: Record<string, DemoLoginInputDemoRole> = {
  "host@demo.com": "masjid",
  "shelter@demo.com": "shelter",
  "students@demo.com": "student_group",
};

const DEMO_SWITCH_OPTIONS: {
  role: DemoLoginInputDemoRole;
  label: string;
  to: string;
  icon: typeof Building2;
}[] = [
  { role: "masjid", label: "Try as Masjid", to: "/tonight", icon: Building2 },
  { role: "shelter", label: "Try as Shelter", to: "/find", icon: HeartHandshake },
  {
    role: "student_group",
    label: "Try as Student Group",
    to: "/tonight",
    icon: GraduationCap,
  },
];

export function AppShell({
  user,
  children,
}: {
  user: UserProfile;
  children: ReactNode;
}) {
  const [loc, nav] = useLocation();
  const logout = useLogoutAccount();
  const demoLogin = useDemoLogin();
  const refresh = useRefreshSession();
  const { toast } = useToast();

  const isHost = user.role !== "receiver";
  const isRecv = user.role !== "host";
  const dashboardHref = isHost ? "/tonight" : "/find";
  const currentDemoRole = DEMO_ROLE_BY_EMAIL[user.email.toLowerCase()] ?? null;
  const switching = logout.isPending || demoLogin.isPending;

  const items = [
    ...(isHost
      ? [
          { href: "/tonight", label: "Tonight", icon: Moon },
          { href: "/post", label: "Post", icon: Plus },
          { href: "/insights", label: "Insights", icon: BarChart3 },
        ]
      : []),
    ...(isRecv ? [{ href: "/find", label: "Find food", icon: Search }] : []),
    { href: "/account", label: "Account", icon: UserRound },
  ];
  const findView = loc.startsWith("/find");

  async function handleLogout() {
    try {
      await logout.mutateAsync();
      await refresh();
      nav("/");
    } catch (e) {
      toast({
        title: "Log out failed",
        description: errMsg(e),
        variant: "destructive",
      });
    }
  }

  async function handleSwitchDemo(
    role: DemoLoginInputDemoRole,
    to: string,
  ) {
    try {
      await logout.mutateAsync();
      await demoLogin.mutateAsync({ data: { demoRole: role } });
      await refresh();
      nav(to);
    } catch (e) {
      toast({
        title: "Could not switch role",
        description: errMsg(e),
        variant: "destructive",
      });
    }
  }

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-40 night-sky text-[hsl(40_45%_95%)] shadow-[0_8px_24px_-12px_hsl(222_55%_8%/.6)]">
        <div className="mx-auto max-w-xl px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Wordmark light href={dashboardHref} />
            <div className="flex items-center gap-2">
              <Link
                href="/about"
                data-testid="link-shell-about"
                className="tap inline-flex min-h-9 items-center rounded-full px-2.5 py-1.5 text-xs font-medium text-[hsl(40_30%_85%)] hover:text-gold"
              >
                About
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    data-testid="button-switch-role"
                    disabled={switching}
                    className="tap inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[hsl(222_45%_22%)] px-3 py-1.5 text-xs font-semibold text-gold ring-1 ring-[hsl(40_80%_55%/.35)]"
                  >
                    {switching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : null}
                    <span>Switch role</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-56 rounded-2xl border-[hsl(38_28%_84%)] bg-[hsl(40_45%_98%)] p-1.5 text-[hsl(222_55%_13%)] shadow-xl"
                >
                  <DropdownMenuItem
                    onSelect={() => nav("/")}
                    data-testid="menu-item-home"
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-medium"
                  >
                    <Home className="mr-2 h-4 w-4 text-muted-foreground" />
                    <span>Home</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1 bg-[hsl(38_28%_88%)]" />
                  <DropdownMenuLabel className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Demo accounts
                  </DropdownMenuLabel>
                  {DEMO_SWITCH_OPTIONS.map(({ role, label, to, icon: Icon }) => {
                    const active = currentDemoRole === role;
                    return (
                      <DropdownMenuItem
                        key={role}
                        data-testid={`menu-switch-${role}`}
                        onSelect={() => void handleSwitchDemo(role, to)}
                        className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-medium"
                      >
                        <Icon className="mr-2 h-4 w-4 text-[hsl(38_75%_38%)]" />
                        <span className="flex-1">{label}</span>
                        {active && (
                          <Check className="h-4 w-4 text-[hsl(158_45%_32%)]" />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                  <DropdownMenuSeparator className="my-1 bg-[hsl(38_28%_88%)]" />
                  <DropdownMenuItem
                    data-testid="menu-item-logout"
                    onSelect={() => void handleLogout()}
                    className="cursor-pointer rounded-xl px-3 py-2.5 text-sm font-medium text-[hsl(4_65%_42%)] focus:text-[hsl(4_65%_42%)]"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <button
                type="button"
                data-testid="button-header-logout"
                disabled={switching}
                onClick={() => void handleLogout()}
                className="tap inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-[hsl(40_30%_85%)] ring-1 ring-[hsl(40_45%_95%/.2)] hover:text-gold"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log out</span>
              </button>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-xs text-[hsl(40_25%_75%)]">
            <span data-testid="text-org-name" className="truncate font-medium">
              {user.organizationName}
            </span>
          </div>
        </div>

        {user.role === "both" && (
          <div className="mx-auto max-w-xl px-4 pb-3">
            <div className="relative grid grid-cols-2 rounded-2xl bg-[hsl(222_45%_22%)] p-1">
              <span
                className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-xl bg-gold transition-transform duration-300 ease-out"
                style={{ transform: findView ? "translateX(100%)" : "none" }}
              />
              <Link
                href="/tonight"
                data-testid="toggle-post-food"
                className={`relative z-10 py-2.5 text-center text-sm font-semibold transition-colors ${!findView ? "text-[hsl(222_55%_13%)]" : "text-[hsl(40_30%_85%)]"}`}
              >
                Post food
              </Link>
              <Link
                href="/find"
                data-testid="toggle-find-food"
                className={`relative z-10 py-2.5 text-center text-sm font-semibold transition-colors ${findView ? "text-[hsl(222_55%_13%)]" : "text-[hsl(40_30%_85%)]"}`}
              >
                Find food
              </Link>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-xl px-4 pt-5 pb-nav">
        {children}
        <footer className="mt-10 border-t border-border pt-5 pb-4 text-center text-xs text-muted-foreground space-y-1.5">
          <div className="flex items-center justify-center gap-4 font-medium">
            <Link href="/about" className="hover:text-foreground">About</Link>
            <Link href="/open-tables" className="hover:text-foreground">Open tables</Link>
          </div>
          <p>Built for the Ramadan Global Buildathon 2026.</p>
        </footer>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-[hsl(222_40%_22%)] bg-navy pb-[env(safe-area-inset-bottom)]">
        <div
          className="mx-auto grid max-w-xl"
          style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
        >
          {items.map(({ href, label, icon: Icon }) => {
            const active =
              loc === href || (href !== "/" && loc.startsWith(href));
            return (
              <Link
                key={href}
                href={href}
                data-testid={`nav-${label.toLowerCase().replace(" ", "-")}`}
                className={`tap flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-gold" : "text-[hsl(40_20%_70%)]"}`}
              >
                <span
                  className={`grid h-8 w-12 place-items-center rounded-full transition-colors ${active ? "bg-[hsl(40_80%_55%/.16)]" : ""}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
