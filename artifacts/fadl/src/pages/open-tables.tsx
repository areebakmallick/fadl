import { Link } from "wouter";
import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Heart,
  Leaf,
  MapPin,
  RefreshCw,
  UtensilsCrossed,
} from "lucide-react";
import {
  useListOpenTables,
  type OpenTablePost,
} from "@workspace/api-client-react";
import { Countdown, Crescent, Stars } from "@/components/brand";
import { EVENT_LABELS, STORAGE_LABELS, fmtTime, useAuth } from "@/lib/fadl";
import { STORAGE_ICON } from "@/pages/tonight";

function mapsDirectionsUrl(
  address: string,
  lat?: number | null,
  lng?: number | null,
) {
  const dest = lat != null && lng != null ? `${lat},${lng}` : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

function OpenTableCard({ t, i }: { t: OpenTablePost; i: number }) {
  const SIcon = STORAGE_ICON[t.storageMethod];
  const dirUrl = mapsDirectionsUrl(
    t.hostAddress,
    t.hostLatitude,
    t.hostLongitude,
  );

  return (
    <article
      data-testid={`card-open-table-${t.id}`}
      className="card-warm overflow-hidden rise"
      style={{ animationDelay: `${i * 0.06}s` }}
    >
      <div className="flex items-center justify-between gap-2 bg-gold px-4 py-2 text-xs font-bold text-[hsl(222_55%_13%)]">
        <span className="inline-flex items-center gap-1.5">
          <Heart className="h-3.5 w-3.5" />
          Open table
        </span>
        <span>Free — no questions asked, just come by.</span>
      </div>

      {t.photoDataUrl ? (
        <img
          src={t.photoDataUrl}
          alt={t.dishName}
          className="h-44 w-full object-cover"
        />
      ) : (
        <div className="night-sky grid h-20 place-items-center">
          <UtensilsCrossed className="h-6 w-6 text-gold" />
        </div>
      )}

      <div className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {EVENT_LABELS[t.eventType]} · {t.hostName}
            </p>
            <h2 className="font-display text-2xl font-semibold leading-tight">
              {t.dishName}
            </h2>
          </div>
          <div className="text-right shrink-0">
            <p
              data-testid={`open-table-plates-${t.id}`}
              className="font-num text-2xl font-semibold"
            >
              {t.platesRemaining}
            </p>
            <p className="text-xs text-muted-foreground">plates left</p>
          </div>
        </div>

        <Countdown
          deadline={t.pickupDeadline}
          testId={`countdown-open-table-${t.id}`}
        />

        <div className="flex flex-wrap gap-1.5 text-xs font-medium">
          {t.isHalal && (
            <span className="rounded-full bg-[hsl(158_40%_90%)] px-2.5 py-1 text-[hsl(158_45%_24%)]">
              Halal
            </span>
          )}
          {t.isVegetarian && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(158_40%_90%)] px-2.5 py-1 text-[hsl(158_45%_24%)]">
              <Leaf className="h-3 w-3" />
              Vegetarian
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
            <SIcon className="h-3 w-3" />
            {STORAGE_LABELS[t.storageMethod]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
            <Clock className="h-3 w-3" />
            Cooked {fmtTime(t.cookedAt)}
          </span>
          {t.allergens.map((a) => (
            <span
              key={a}
              className="rounded-full border border-[hsl(4_50%_80%)] px-2.5 py-1 capitalize text-[hsl(4_55%_40%)]"
            >
              {a}
            </span>
          ))}
        </div>

        <div className="rounded-2xl bg-muted/70 p-3.5 text-sm space-y-1.5">
          <p className="font-semibold">{t.hostName}</p>
          <p className="flex items-start gap-1.5 text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t.hostAddress}</span>
          </p>
          {t.pickupNotes && (
            <p className="mt-1 border-l-2 border-[hsl(40_80%_55%)] pl-2.5 italic text-foreground">
              {t.pickupNotes}
            </p>
          )}
        </div>

        <a
          href={dirUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid={`link-open-table-directions-${t.id}`}
          className="tap btn-navy flex w-full min-h-12 items-center justify-center gap-2 text-sm"
        >
          <ExternalLink className="h-4 w-4 text-gold" />
          Get directions
        </a>
      </div>
    </article>
  );
}

export default function OpenTables() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch, isFetching } = useListOpenTables({
    query: {
      refetchInterval: 5000,
      refetchIntervalInBackground: true,
      staleTime: 0,
    },
  });

  const backHref = user
    ? user.role === "receiver"
      ? "/find"
      : "/tonight"
    : "/";

  return (
    <div className="min-h-[100dvh]">
      <header className="night-sky relative overflow-hidden px-5 pb-8 pt-6 text-[hsl(40_45%_95%)]">
        <Stars />
        <div className="relative mx-auto max-w-xl">
          <div className="flex items-center justify-between gap-2">
            <Link
              href={backHref}
              className="tap inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-[hsl(40_45%_95%/.25)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {user ? "Back to app" : "Home"}
            </Link>
            <Link href="/" className="inline-flex items-center gap-1.5">
              <Crescent className="h-5 w-5" />
              <span className="font-display text-xl font-semibold">Fadl</span>
            </Link>
          </div>
          <h1 className="font-display mt-6 text-4xl font-semibold leading-tight">
            Open tables near you
          </h1>
          <p className="mt-2 text-sm text-[hsl(40_30%_82%)]">
            Free — no questions asked, just come by. No account or claim needed.
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-5 px-4 py-6 pb-16">
        {isLoading ? (
          [0, 1].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-muted" />
          ))
        ) : isError || !data ? (
          <div className="card-warm p-6 text-center">
            <p className="font-display text-xl">
              Couldn't load open tables right now.
            </p>
            <button
              onClick={() => refetch()}
              className="tap btn-navy mt-4 inline-flex items-center gap-2 px-5"
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </button>
          </div>
        ) : data.tables.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[hsl(36_30%_80%)] p-8 text-center">
            <svg viewBox="0 0 64 64" className="mx-auto h-14 w-14">
              <path
                d="M40 8a24 24 0 1 0 16 40A19 19 0 0 1 40 8Z"
                fill="hsl(40 80% 55%)"
                opacity=".85"
              />
            </svg>
            <p className="font-display mt-3 text-xl">
              No open tables right now.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              When a masjid or community event still has extra plates near the
              end of pickup, they open their table here.
            </p>
            <button
              onClick={() => refetch()}
              className="tap btn-navy mt-5 inline-flex items-center gap-2 px-6"
            >
              <RefreshCw
                className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        ) : (
          data.tables.map((t, i) => <OpenTableCard key={t.id} t={t} i={i} />)
        )}
      </main>
    </div>
  );
}
