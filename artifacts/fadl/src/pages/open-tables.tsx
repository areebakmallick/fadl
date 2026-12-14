import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Heart,
  Leaf,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  RefreshCw,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import {
  useListOpenTables,
  useMarkOpenTableOnMyWay,
  getListOpenTablesQueryKey,
  type OpenTablePost,
  type OpenTableStatus,
} from "@workspace/api-client-react";
import { Countdown, Crescent, Stars } from "@/components/brand";
import { FoodMap, type FoodMapPin, type MapPinColor } from "@/components/food-map";
import { OpenTableShareActions } from "@/components/open-table-share";
import { useToast } from "@/hooks/use-toast";
import {
  EVENT_LABELS,
  STORAGE_LABELS,
  errMsg,
  fmtTime,
  useAuth,
  useNow,
} from "@/lib/fadl";
import { STORAGE_ICON } from "@/pages/tonight";

const AVAILABILITY_META: Record<
  OpenTableStatus,
  { label: string; cls: string; dot: string }
> = {
  plenty: {
    label: "Plenty",
    cls: "bg-[hsl(158_40%_90%)] text-[hsl(158_45%_24%)]",
    dot: "bg-[hsl(158_55%_36%)]",
  },
  running_low: {
    label: "Running low",
    cls: "bg-[hsl(42_90%_86%)] text-[hsl(32_75%_26%)]",
    dot: "bg-[hsl(36_85%_44%)]",
  },
  almost_gone: {
    label: "Almost gone",
    cls: "bg-[hsl(4_65%_92%)] text-[hsl(4_65%_36%)]",
    dot: "bg-[hsl(4_65%_46%)]",
  },
  all_gone: {
    label: "All gone",
    cls: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

function formatUpdatedAgo(iso: string, now: number): string {
  const diffMin = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (diffMin === 0) return "Updated just now";
  if (diffMin === 1) return "Updated 1 min ago";
  return `Updated ${diffMin} min ago`;
}

function mapsDirectionsUrl(
  address: string,
  lat?: number | null,
  lng?: number | null,
) {
  const dest = lat != null && lng != null ? `${lat},${lng}` : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

function getStorageKey(t: OpenTablePost) {
  return `fadl_on_my_way_${t.id}_${t.openTableAt}`;
}

function readOnMyWay(key: string): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function OpenTableCard({ t, i }: { t: OpenTablePost; i: number }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const now = useNow();
  const onMyWayMut = useMarkOpenTableOnMyWay();
  const storageKey = getStorageKey(t);
  const [sentOnMyWay, setSentOnMyWay] = useState(() => readOnMyWay(storageKey));

  const SIcon = STORAGE_ICON[t.storageMethod];
  const dirUrl = mapsDirectionsUrl(
    t.hostAddress,
    t.hostLatitude,
    t.hostLongitude,
  );
  const avail = AVAILABILITY_META[t.openTableStatus] ?? AVAILABILITY_META.plenty;
  const showApproxPlates =
    t.openTableCountUpdated || t.openTableStatus === "plenty";

  function handleOnMyWay() {
    if (sentOnMyWay) return;
    onMyWayMut.mutate(
      { id: t.id },
      {
        onSuccess: () => {
          try {
            window.localStorage.setItem(storageKey, "1");
          } catch {
            // ignore storage errors
          }
          setSentOnMyWay(true);
          qc.invalidateQueries({ queryKey: getListOpenTablesQueryKey() });
          toast({
            title: "Thanks — the host knows you're coming",
          });
        },
        onError: (e) =>
          toast({
            title: "Could not send",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );
  }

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
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {EVENT_LABELS[t.eventType]} · {t.hostName}
              </p>
              {t.isSample && (
                <span className="rounded-full bg-[hsl(42_85%_88%)] px-2 py-0.5 text-[10px] font-bold text-[hsl(32_75%_26%)]">
                  Sample
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-semibold leading-tight">
              {t.dishName}
            </h2>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <div className="flex items-center gap-2">
              {showApproxPlates && (
                <span
                  data-testid={`open-table-plates-${t.id}`}
                  className="font-num text-sm font-bold text-foreground"
                >
                  ~{t.platesRemaining} plates
                </span>
              )}
              <span
                data-testid={`open-table-status-${t.id}`}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${avail.cls}`}
              >
                <span className={`h-2 w-2 rounded-full ${avail.dot}`} />
                {avail.label}
              </span>
            </div>
            <span
              data-testid={`open-table-updated-${t.id}`}
              className="text-[11px] text-muted-foreground"
            >
              {formatUpdatedAgo(t.openTableUpdatedAt, now)}
            </span>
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

        <div className="space-y-2.5">
          <p
            data-testid={`open-table-on-my-way-count-${t.id}`}
            className="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground"
          >
            <Users className="h-3.5 w-3.5 text-[hsl(36_75%_40%)]" />
            {t.onMyWayCount === 1
              ? "1 person on their way"
              : `${t.onMyWayCount} people on their way`}
          </p>

          <a
            href={dirUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`link-open-table-directions-${t.id}`}
            className="tap btn-navy flex min-h-12 w-full items-center justify-center gap-2 px-4 text-sm"
          >
            <ExternalLink className="h-4 w-4 text-gold" />
            Get directions
          </a>

          <button
            type="button"
            data-testid={`button-on-my-way-${t.id}`}
            disabled={sentOnMyWay || onMyWayMut.isPending}
            onClick={handleOnMyWay}
            className={`tap flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              sentOnMyWay
                ? "cursor-default bg-[hsl(158_40%_90%)] text-[hsl(158_45%_24%)]"
                : "bg-gold text-[hsl(222_55%_13%)] shadow-sm disabled:opacity-50"
            }`}
          >
            {sentOnMyWay ? (
              <>
                <Check className="h-4 w-4 shrink-0" />
                <span>Thanks — the host knows you're coming ✓</span>
              </>
            ) : (
              <>
                <Navigation className="h-4 w-4" />
                <span>I'm on my way</span>
              </>
            )}
          </button>

          <OpenTableShareActions
            postId={t.id}
            dishName={t.dishName}
            hostName={t.hostName}
            address={t.hostAddress}
            pickupDeadline={t.pickupDeadline}
          />
        </div>
      </div>
    </article>
  );
}

function statusToPinColor(status: OpenTableStatus): MapPinColor {
  if (status === "running_low") return "amber";
  if (status === "almost_gone") return "red";
  return "green";
}

export default function OpenTables() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [view, setView] = useState<"list" | "map">("list");
  const [mapSentIds, setMapSentIds] = useState<Set<number>>(() => new Set());
  const onMyWayMut = useMarkOpenTableOnMyWay();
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

  function handleMapOnMyWay(postId: number) {
    const table = data?.tables.find((x) => x.id === postId);
    if (!table) return;
    const key = getStorageKey(table);
    if (readOnMyWay(key) || mapSentIds.has(postId)) return;
    onMyWayMut.mutate(
      { id: postId },
      {
        onSuccess: () => {
          try {
            window.localStorage.setItem(key, "1");
          } catch {
            // ignore storage errors
          }
          setMapSentIds((prev) => new Set(prev).add(postId));
          qc.invalidateQueries({ queryKey: getListOpenTablesQueryKey() });
          toast({ title: "Thanks — the host knows you're coming" });
        },
        onError: (e) =>
          toast({
            title: "Could not send",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );
  }

  const mapPins: FoodMapPin[] = (data?.tables ?? [])
    .filter((t) => t.hostLatitude != null && t.hostLongitude != null)
    .map((t) => {
      const avail = AVAILABILITY_META[t.openTableStatus] ?? AVAILABILITY_META.plenty;
      const alreadySent = readOnMyWay(getStorageKey(t)) || mapSentIds.has(t.id);
      return {
        id: t.id,
        lat: t.hostLatitude!,
        lng: t.hostLongitude!,
        color: statusToPinColor(t.openTableStatus),
        dishName: t.dishName,
        hostName: t.hostName,
        hostAddress: t.hostAddress,
        badgeText: `${avail.label} · ~${t.platesRemaining} plates`,
        pickupDeadline: t.pickupDeadline,
        directionsUrl: mapsDirectionsUrl(t.hostAddress, t.hostLatitude, t.hostLongitude),
        showOnMyWay: true,
        sentOnMyWay: alreadySent,
        isSample: t.isSample,
      };
    });

  const userLoc =
    user?.latitude != null && user?.longitude != null
      ? { lat: user.latitude, lng: user.longitude, label: user.organizationName }
      : null;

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
            <div className="flex items-center gap-3">
              <Link
                href="/about"
                className="tap text-xs font-semibold text-[hsl(40_30%_85%)] hover:text-gold"
              >
                About
              </Link>
              <Link href="/" className="inline-flex items-center gap-1.5">
                <Crescent className="h-5 w-5" />
                <span className="font-display text-xl font-semibold">Fadl</span>
              </Link>
            </div>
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
        <div
          data-testid="toggle-open-tables-view"
          className="grid grid-cols-2 rounded-2xl bg-muted p-1"
        >
          <button
            type="button"
            data-testid="button-open-tables-list"
            onClick={() => setView("list")}
            className={`tap flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${
              view === "list"
                ? "bg-navy text-gold shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            <List className="h-4 w-4" />
            List
          </button>
          <button
            type="button"
            data-testid="button-open-tables-map"
            onClick={() => setView("map")}
            className={`tap flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${
              view === "map"
                ? "bg-navy text-gold shadow-sm"
                : "text-muted-foreground"
            }`}
          >
            <MapIcon className="h-4 w-4" />
            Map
          </button>
        </div>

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
        ) : view === "map" ? (
          <FoodMap
            pins={mapPins}
            userLocation={userLoc}
            onMarkOnMyWay={handleMapOnMyWay}
            legend={[
              { color: "#1F8A5B", label: "Open table: Plenty", shape: "pin" },
              { color: "#D97706", label: "Open table: Running low", shape: "pin" },
              { color: "#DC2626", label: "Open table: Almost gone", shape: "pin" },
              ...(userLoc
                ? [{ color: "#2563EB", label: "You are here", shape: "dot" as const }]
                : []),
            ]}
          />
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

        <footer className="border-t border-border pt-6 text-center text-xs text-muted-foreground space-y-2">
          <div className="flex items-center justify-center gap-4 font-medium">
            <Link href="/" className="hover:text-foreground">Home</Link>
            <Link href="/about" className="hover:text-foreground">About</Link>
          </div>
          <p>Built for the Ramadan Global Buildathon 2026.</p>
        </footer>
      </main>
    </div>
  );
}
