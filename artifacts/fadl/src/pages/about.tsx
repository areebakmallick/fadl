import { Link } from "wouter";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  Calendar,
  Heart,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Crescent, Stars } from "@/components/brand";
import { useAuth } from "@/lib/fadl";

const FLOW_STEPS = [
  { num: "01", title: "Post", desc: "A volunteer snaps the trays and sets a pickup deadline in under 30 seconds." },
  { num: "02", title: "Auto-offer to organizations", desc: "Closest matched shelters, food banks, and MSAs get a 10-minute exclusive offer first." },
  { num: "03", title: "Claim", desc: "Organizations claim full or partial plates based on what they can distribute tonight." },
  { num: "04", title: "Pickup code", desc: "Each claim gets its own 4-digit pickup code confirmed independently at the door." },
  { num: "05", title: "Open table", desc: "Anything left opens to the public on Open tables — free, no sign-up, no questions asked." },
];

export default function About() {
  const { user } = useAuth();
  const backHref = user
    ? user.role === "receiver"
      ? "/find"
      : "/tonight"
    : "/";

  return (
    <div className="min-h-[100dvh]">
      <header className="night-sky relative overflow-hidden px-5 pb-10 pt-6 text-[hsl(40_45%_95%)]">
        <Stars />
        <div className="relative mx-auto max-w-xl">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={backHref}
              className="tap inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-[hsl(40_45%_95%/.25)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {user ? "Back to app" : "Home"}
            </Link>
            <Link href="/" className="inline-flex items-center gap-1.5">
              <Crescent className="h-5 w-5" />
              <span className="font-display text-xl font-semibold">Fadl</span>
            </Link>
          </div>
          <h1 className="font-display mt-7 text-4xl font-semibold leading-tight">
            About <span className="italic text-gold">Fadl</span>
          </h1>
          <p className="mt-2.5 text-sm text-[hsl(40_30%_82%)]">
            Rescue tonight, prevent tomorrow — community food rescue built for
            masjids, MSAs, and neighborhood kitchens.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-5 px-4 py-6 pb-14">
        {/* The problem */}
        <section className="card-warm p-5 space-y-2.5 rise">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(36_75%_38%)]">
            The problem
          </p>
          <h2 className="font-display text-2xl font-semibold leading-tight">
            Full trays at 9 PM, hungry neighbors two kilometres away.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every night in Ramadan, masjids and community events end up with
            leftover food while shelters, students, and families nearby need it.
            Existing food rescue apps are built for approved food businesses —
            not a masjid volunteer locking up at 9 PM.
          </p>
        </section>

        {/* How Fadl works */}
        <section className="card-warm p-5 space-y-4 rise">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(36_75%_38%)]">
            How Fadl works
          </p>
          <ol className="space-y-3">
            {FLOW_STEPS.map((s) => (
              <li key={s.num} className="flex items-start gap-3">
                <span className="font-num grid h-8 w-8 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-gold">
                  {s.num}
                </span>
                <div>
                  <p className="font-semibold text-foreground">{s.title}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {s.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* The twist */}
        <section className="night-sky rounded-3xl p-5 text-[hsl(40_45%_95%)] space-y-2.5 rise">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-gold">
            <BarChart3 className="h-4 w-4" />
            The twist
          </div>
          <h2 className="font-display text-2xl font-semibold">
            "Rescue tonight, prevent tomorrow."
          </h2>
          <p className="text-sm leading-relaxed text-[hsl(40_25%_82%)]">
            A 15-second nightly log turns leftovers into plain-English insights
            — showing hosts which nights they consistently over-cook and how
            many plates (and dollars) they can save next week.
          </p>
        </section>

        {/* Who it's for */}
        <section className="card-warm p-5 space-y-3.5 rise">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(36_75%_38%)]">
            <Users className="h-4 w-4" />
            Who it's for
          </div>
          <div className="space-y-3 text-sm">
            <div className="rounded-2xl bg-muted/70 p-3.5">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Building2 className="h-4 w-4 text-[hsl(36_75%_38%)]" />
                Hosts
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Masjids, MSAs, community organizations, and event venues.
              </p>
            </div>
            <div className="rounded-2xl bg-muted/70 p-3.5">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Heart className="h-4 w-4 text-[hsl(36_75%_38%)]" />
                Receivers
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Shelters, women's and youth shelters, food banks, student groups
                / MSAs, newcomer or refugee centres, seniors' residences,
                community groups, and masjid outreach programs.
              </p>
            </div>
            <div className="rounded-2xl bg-[hsl(42_85%_92%)] p-3.5 text-[hsl(222_55%_14%)]">
              <p className="font-semibold">Neighbors nearby</p>
              <p className="mt-1 text-xs leading-relaxed text-[hsl(222_30%_30%)]">
                Anyone nearby can walk in through public{" "}
                <Link
                  href="/open-tables"
                  className="font-semibold underline underline-offset-2"
                >
                  Open tables
                </Link>{" "}
                — free, no login, no questions asked.
              </p>
            </div>
          </div>
        </section>

        {/* Dignity */}
        <section className="card-warm p-5 space-y-2 rise">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(36_75%_38%)]">
            Dignity first
          </p>
          <h2 className="font-display text-2xl font-semibold">
            Help that feels like hospitality.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Organizations get first offer so food reaches people through groups
            they already trust. When a host opens the remaining trays as an Open
            table, it requires no sign-up and asks no questions — just come by.
          </p>
        </section>

        {/* Beyond Ramadan */}
        <section className="card-warm p-5 space-y-2 rise">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(36_75%_38%)]">
            <Calendar className="h-4 w-4" />
            Beyond Ramadan
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Fadl works year-round for <strong>Eid events</strong>,{" "}
            <strong>community dinners</strong>,{" "}
            <strong>weddings / walimas</strong>, and{" "}
            <strong>conferences</strong> — anywhere a long table ends with warm
            trays left over.
          </p>
        </section>

        {/* Food safety */}
        <section className="card-warm p-5 space-y-2.5 rise">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(158_45%_28%)]">
            <ShieldCheck className="h-4 w-4" />
            Food safety
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every post requires a 3-point safety checklist, cooked-at time, how
            food was stored (kept hot, refrigerated, or room temperature),
            allergen tags, Halal/vegetarian labels, and verified receiver
            organizations.
          </p>
          <p className="rounded-xl bg-muted/70 p-3 text-xs leading-relaxed text-muted-foreground">
            Every Canadian province and territory has a food donation law that
            protects donors acting in good faith (for example, Ontario's{" "}
            <em>Donation of Food Act, 1994</em>). This is not legal advice —
            please follow local public health guidance.
          </p>
        </section>

        {/* The name */}
        <section className="rounded-3xl bg-[hsl(42_85%_90%)] p-5 text-[hsl(222_55%_14%)] space-y-1.5 rise">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.16em] text-[hsl(32_75%_28%)]">
            <Sparkles className="h-3.5 w-3.5" />
            The name
          </div>
          <p className="font-display text-2xl font-semibold">
            <span className="italic">Fadl</span> (فضل)
          </p>
          <p className="text-sm leading-relaxed">
            <strong>Fadl</strong> means both <em>surplus</em> and{" "}
            <em>bounty / grace</em> in Arabic. What's left over is still a gift.
          </p>
        </section>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <Link
            href="/open-tables"
            className="tap btn-gold flex min-h-12 items-center justify-center gap-1.5 text-sm"
          >
            Open tables
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href={backHref}
            className="tap btn-navy flex min-h-12 items-center justify-center text-sm"
          >
            {user ? "Back to app" : "Try the demo"}
          </Link>
        </div>

        <footer className="border-t border-border pt-6 text-center text-xs text-muted-foreground space-y-2">
          <div className="flex items-center justify-center gap-4 font-medium">
            <Link href="/" className="hover:text-foreground">Home</Link>
            <Link href="/open-tables" className="hover:text-foreground">Open tables</Link>
            <Link href="/about" className="hover:text-foreground">About</Link>
          </div>
          <p>Built for the Ramadan Global Buildathon 2026.</p>
        </footer>
      </main>
    </div>
  );
}
