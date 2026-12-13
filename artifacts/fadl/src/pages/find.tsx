import { MapPin, Navigation, Phone, RefreshCw, Sparkles, UtensilsCrossed, Leaf } from "lucide-react";
import { useListNearbyPosts } from "@workspace/api-client-react";
import type { NearbyFoodPost } from "@workspace/api-client-react";
import { StatusBadge, Countdown, VerifiedBadge } from "@/components/brand";
import { useAuth, EVENT_LABELS, STORAGE_LABELS } from "@/lib/fadl";
import { STORAGE_ICON } from "@/pages/tonight";

function FoodCard({ p, i }: { p: NearbyFoodPost; i: number }) {
  const SIcon = STORAGE_ICON[p.storageMethod];
  return (
    <article data-testid={`card-nearby-${p.id}`} className={`card-warm overflow-hidden rise ${!p.withinRange ? "opacity-80" : ""}`} style={{ animationDelay: `${i * 0.06}s` }}>
      <div className="relative">
        {p.photoDataUrl ? <img src={p.photoDataUrl} alt={p.dishName} className="h-44 w-full object-cover" /> : <div className="night-sky grid h-24 place-items-center"><UtensilsCrossed className="h-7 w-7 text-gold" /></div>}
        <span data-testid={`text-distance-${p.id}`} className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${p.withinRange ? "bg-gold text-[hsl(222_55%_13%)]" : "bg-[hsl(222_55%_13%/.85)] text-[hsl(40_45%_95%)]"}`}>
          <Navigation className="h-3.5 w-3.5" />{p.distanceKm != null ? `${p.distanceKm.toFixed(1)} km` : "Distance unknown"}{!p.withinRange && " · outside range"}
        </span>
      </div>
      <div className="space-y-3.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{EVENT_LABELS[p.eventType]}</p>
            <h3 className="font-display text-2xl font-semibold leading-tight">{p.dishName}</h3>
          </div>
          <div className="text-right">
            <p className="font-num text-2xl font-semibold">{p.platesRemaining}<span className="text-base text-muted-foreground">/{p.totalPlates}</span></p>
            <p className="text-xs text-muted-foreground">plates left</p>
          </div>
        </div>
        <Countdown deadline={p.pickupDeadline} testId={`countdown-nearby-${p.id}`} />
        <div className="flex flex-wrap gap-1.5 text-xs font-medium">
          <StatusBadge status={p.status} />
          {p.isHalal && <span className="rounded-full bg-[hsl(158_40%_90%)] px-2.5 py-1 text-[hsl(158_45%_24%)]">Halal</span>}
          {p.isVegetarian && <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(158_40%_90%)] px-2.5 py-1 text-[hsl(158_45%_24%)]"><Leaf className="h-3 w-3" />Vegetarian</span>}
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1"><SIcon className="h-3 w-3" />{STORAGE_LABELS[p.storageMethod]}</span>
          {p.allergens.map((a) => <span key={a} className="rounded-full border border-[hsl(4_50%_80%)] px-2.5 py-1 capitalize text-[hsl(4_55%_40%)]">{a}</span>)}
        </div>
        <div className="rounded-2xl bg-muted/70 p-3 text-sm">
          <p className="font-semibold">{p.hostName}</p>
          <p className="mt-0.5 flex items-start gap-1.5 text-muted-foreground"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{p.hostAddress}</p>
          {p.pickupNotes && <p className="mt-2 border-l-2 border-[hsl(40_80%_55%)] pl-2 italic">{p.pickupNotes}</p>}
          <a href={`tel:${p.hostContactPhone}`} data-testid={`link-call-${p.id}`} className="tap mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-navy font-semibold text-[hsl(40_45%_95%)]"><Phone className="h-4 w-4" />Call {p.hostContactName}</a>
        </div>
      </div>
    </article>
  );
}

export default function Find() {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch, isFetching } = useListNearbyPosts();
  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 rise">
        <div>
          <h1 className="font-display text-3xl font-semibold">Find food</h1>
          <p className="mt-1 text-sm text-muted-foreground">Within {data?.receiverMaxDistanceKm ?? user?.maxTravelDistanceKm ?? "—"} km of {user?.organizationName}</p>
        </div>
        {(data?.receiverVerified || user?.verified) && <VerifiedBadge />}
      </div>
      <div data-testid="text-claims-note" className="flex gap-3 rounded-2xl bg-[hsl(42_85%_90%)] p-4 text-sm text-[hsl(222_55%_16%)]">
        <Sparkles className="h-5 w-5 shrink-0 text-[hsl(36_75%_42%)]" />
        <p>One-tap claims and standing claims are coming in the next phase. For now, call the host to arrange pickup.</p>
      </div>
      {isLoading ? [0, 1].map((i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />) :
        isError || !data ? (
          <div className="card-warm p-6 text-center"><p className="font-display text-xl">Couldn't load nearby food.</p>
            <button data-testid="button-retry" onClick={() => refetch()} className="tap btn-navy mt-4 inline-flex items-center gap-2 px-5"><RefreshCw className="h-4 w-4" />Try again</button></div>
        ) : data.posts.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[hsl(36_30%_80%)] p-8 text-center">
            <svg viewBox="0 0 64 64" className="mx-auto h-14 w-14"><path d="M40 8a24 24 0 1 0 16 40A19 19 0 0 1 40 8Z" fill="hsl(40 80% 55%)" opacity=".85" /></svg>
            <p className="font-display mt-3 text-xl">Quiet night so far.</p>
            <p className="mt-1 text-sm text-muted-foreground">Hosts usually post right after maghrib and tarawih. Check back soon.</p>
            <button data-testid="button-refresh" onClick={() => refetch()} className="tap btn-navy mt-5 inline-flex items-center gap-2 px-6"><RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />Refresh</button>
          </div>
        ) : data.posts.map((p, i) => <FoodCard key={p.id} p={p} i={i} />)}
    </div>
  );
}
