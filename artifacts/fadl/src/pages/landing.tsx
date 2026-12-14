import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Building2, HeartHandshake, GraduationCap, Loader2, ArrowRight, Camera, Send, Truck, LogOut, Utensils, X, Sparkles } from "lucide-react";
import { useDemoLogin, useListOpenTables, useLogoutAccount } from "@workspace/api-client-react";
import type { DemoLoginInputDemoRole } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Crescent, Stars } from "@/components/brand";
import { ImpactCounter } from "@/components/impact-counter";
import { useAuth, useRefreshSession, errMsg } from "@/lib/fadl";

const DEMOS: { role: DemoLoginInputDemoRole; label: string; sub: string; icon: typeof Building2; to: string }[] = [
  { role: "masjid", label: "Try as Masjid", sub: "Post tonight's leftovers", icon: Building2, to: "/tonight" },
  { role: "shelter", label: "Try as Shelter", sub: "Find food nearby", icon: HeartHandshake, to: "/find" },
  { role: "student_group", label: "Try as Student Group", sub: "Post and find, both", icon: GraduationCap, to: "/tonight" },
];

export function DemoButtons({ dark = false }: { dark?: boolean }) {
  const demo = useDemoLogin();
  const refresh = useRefreshSession();
  const [, nav] = useLocation();
  const { toast } = useToast();
  return (
    <div className="grid gap-3">
      {DEMOS.map(({ role, label, sub, icon: Icon, to }) => {
        const busy = demo.isPending && demo.variables?.data.demoRole === role;
        return (
          <button key={role} data-testid={`button-demo-${role}`} disabled={demo.isPending}
            onClick={() => demo.mutate({ data: { demoRole: role } }, {
              onSuccess: async () => { await refresh(); nav(to); },
              onError: (e) => toast({ title: "Demo login failed", description: errMsg(e), variant: "destructive" }),
            })}
            className={`tap flex min-h-[4.25rem] items-center gap-4 rounded-2xl px-4 text-left ${dark ? "bg-[hsl(222_45%_20%)] text-[hsl(40_45%_95%)] ring-1 ring-[hsl(40_80%_55%/.25)]" : "card-warm"}`}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gold text-[hsl(222_55%_13%)]">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Icon className="h-5 w-5" />}
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{label}</span>
              <span className={`block text-sm ${dark ? "text-[hsl(40_25%_75%)]" : "text-muted-foreground"}`}>{sub}</span>
            </span>
            <ArrowRight className="h-5 w-5 opacity-60" />
          </button>
        );
      })}
    </div>
  );
}

const STEPS = [
  { icon: Camera, t: "Post", d: "Snap the trays, set a pickup time. Under 30 seconds." },
  { icon: Send, t: "Offer", d: "Nearby shelters and student groups see it, with distance and a live countdown." },
  { icon: Truck, t: "Pickup", d: "They come to the side door. Food reaches people, not the bin." },
];

export default function Landing() {
  const { user } = useAuth();
  const logout = useLogoutAccount();
  const refresh = useRefreshSession();
  const { toast } = useToast();
  const [guideDismissed, setGuideDismissed] = useState(false);
  const { data: openTables } = useListOpenTables({
    query: { refetchInterval: 10000 },
  });
  const openCount = openTables?.count ?? 0;
  const dashboardHref = user ? (user.role === "receiver" ? "/find" : "/tonight") : "/";

  return (
    <div className="min-h-[100dvh]">
      <section className="night-sky relative overflow-hidden px-5 pb-14 pt-8 text-[hsl(40_45%_95%)]">
        <Stars />
        <div className="relative mx-auto max-w-xl">
          <div className="flex items-center justify-between gap-2 rise">
            <Link href={dashboardHref} className="inline-flex items-center gap-1.5">
              <Crescent className="h-6 w-6" />
              <span className="font-display text-2xl font-semibold">Fadl</span>
            </Link>
            <div className="flex items-center gap-2">
              <Link
                href="/about"
                data-testid="link-header-about"
                className="tap rounded-full px-3 py-2 text-xs font-semibold text-[hsl(40_35%_88%)] hover:text-gold"
              >
                About
              </Link>
              {user ? (
                <>
                  <Link
                    href={dashboardHref}
                    data-testid="link-dashboard"
                    className="tap rounded-full bg-[hsl(222_45%_22%)] px-3.5 py-2 text-xs font-semibold text-gold ring-1 ring-[hsl(40_80%_55%/.35)]"
                  >
                    Dashboard
                  </Link>
                  <button
                    type="button"
                    data-testid="button-landing-logout"
                    disabled={logout.isPending}
                    onClick={() =>
                      logout.mutate(undefined, {
                        onSuccess: async () => {
                          await refresh();
                        },
                        onError: (e) =>
                          toast({
                            title: "Log out failed",
                            description: errMsg(e),
                            variant: "destructive",
                          }),
                      })
                    }
                    className="tap inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold ring-1 ring-[hsl(40_45%_95%/.25)]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Log out</span>
                  </button>
                </>
              ) : (
                <Link href="/login" data-testid="link-signin" className="tap rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-[hsl(40_45%_95%/.25)]">Sign in</Link>
              )}
            </div>
          </div>
          {!guideDismissed && (
            <div
              data-testid="card-judges-guide"
              className="mt-6 rounded-2xl border border-[hsl(40_80%_55%/.4)] bg-[hsl(222_48%_18%/.92)] p-4 text-[hsl(40_45%_95%)] shadow-lg rise"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-gold">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  Judges: try Fadl in 60 seconds
                </p>
                <button
                  type="button"
                  data-testid="button-dismiss-judges-guide"
                  aria-label="Dismiss judges guide"
                  onClick={() => setGuideDismissed(true)}
                  className="tap -mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-[hsl(40_25%_75%)] hover:bg-[hsl(222_45%_26%)] hover:text-[hsl(40_45%_95%)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[hsl(40_30%_86%)]">
                <li className="flex gap-2">
                  <span className="font-num font-bold text-gold">1)</span>
                  <span>Click "Try as Masjid" and post some food.</span>
                </li>
                <li className="flex gap-2">
                  <span className="font-num font-bold text-gold">2)</span>
                  <span>
                    Open an incognito window, click "Try as Shelter", and accept
                    the gold "Offered to you" card — watch the masjid's card
                    update live.
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="font-num font-bold text-gold">3)</span>
                  <span>
                    Click "Open tables near you" to see what the public sees (no
                    login).
                  </span>
                </li>
              </ol>
              <p className="mt-2.5 rounded-xl bg-[hsl(222_50%_13%/.7)] px-3 py-2 text-[11px] leading-snug text-[hsl(40_65%_78%)]">
                Use 'Skip 10-min wait (demo)' and 'Open now (demo)' to see every
                step quickly.
              </p>
            </div>
          )}
          <div className="mt-10 rise" style={{ animationDelay: ".1s" }}>
            <Crescent className="h-14 w-14" />
            <h1 className="font-display mt-4 text-[2.9rem] font-semibold leading-[1.02]">Iftar leftovers,<br /><span className="text-gold italic">rescued tonight.</span></h1>
            <p className="mt-5 max-w-sm text-[hsl(40_25%_80%)]">
              <span className="font-display italic text-gold">Fadl</span> means both <em>surplus</em> and <em>bounty, grace</em> in Arabic. What's left over is still a gift.
            </p>
          </div>
          <div className="mt-8 rise" style={{ animationDelay: ".16s" }}>
            <Link
              href="/open-tables"
              data-testid="link-open-tables"
              className="tap flex min-h-[4.25rem] items-center justify-between gap-3 rounded-2xl bg-gold px-4 py-3 text-[hsl(222_55%_13%)] shadow-[0_12px_30px_-10px_hsl(40_80%_55%/.45)]"
            >
              <span className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-navy text-gold">
                  <Utensils className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold leading-tight">
                    Open tables near you
                  </span>
                  <span
                    data-testid="text-open-tables-count"
                    className="block text-xs font-medium opacity-85"
                  >
                    {openCount === 0
                      ? "Free community walk-in food · none open right now"
                      : `${openCount} open ${openCount === 1 ? "table" : "tables"} now · free, no login`}
                  </span>
                </span>
              </span>
              <ArrowRight className="h-5 w-5 shrink-0" />
            </Link>
          </div>
          <div className="mt-7 rise" style={{ animationDelay: ".2s" }}>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(40_60%_70%)]">One tap demo</p>
            <DemoButtons dark />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-xl px-5 py-10 space-y-10">
        <ImpactCounter />

        <div>
          <h2 className="font-display text-3xl font-semibold">How it works</h2>
          <ol className="mt-6 space-y-4">
            {STEPS.map(({ icon: Icon, t, d }, i) => (
              <li key={t} className="card-warm flex gap-4 p-5 rise" style={{ animationDelay: `${0.1 * i}s` }}>
                <div className="flex flex-col items-center">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-navy text-gold"><Icon className="h-5 w-5" /></span>
                </div>
                <div>
                  <p className="font-num text-xs text-muted-foreground">0{i + 1}</p>
                  <h3 className="font-display text-xl font-semibold">{t}</h3>
                  <p className="mt-1 text-muted-foreground">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <p className="rounded-2xl bg-[hsl(42_85%_90%)] p-5 text-[hsl(222_55%_16%)]">
          Works for <strong>masjids</strong>, <strong>MSAs</strong>, <strong>community groups</strong>, and <strong>event venues</strong> — anywhere a long table ends with full trays.
        </p>
        <div className="grid gap-3">
          <Link href="/signup" data-testid="link-signup" className="tap btn-navy flex items-center justify-center gap-2">Create account <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/login" data-testid="link-login" className="tap card-warm flex min-h-14 items-center justify-center font-semibold">Sign in</Link>
        </div>
        <footer className="border-t border-border pt-6 text-center text-xs text-muted-foreground space-y-2">
          <div className="flex items-center justify-center gap-4 font-medium">
            <Link href="/about" data-testid="link-footer-about" className="hover:text-foreground">About Fadl</Link>
            <Link href="/open-tables" className="hover:text-foreground">Open tables</Link>
          </div>
          <p>Built for the Ramadan Global Buildathon 2026.</p>
        </footer>
      </section>
    </div>
  );
}
