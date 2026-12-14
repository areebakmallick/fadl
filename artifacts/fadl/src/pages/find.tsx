import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  Check,
  Clock,
  ExternalLink,
  Leaf,
  List,
  Map as MapIcon,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
  Ticket,
  UtensilsCrossed,
  X,
} from "lucide-react";
import {
  useClaimFoodPost,
  useDeclineOffer,
  useGetMyStandingClaim,
  useListMyClaims,
  useListNearbyPosts,
  useRateClaimPickup,
  useUpsertStandingClaim,
  getGetMyStandingClaimQueryKey,
  getListMyClaimsQueryKey,
  getListNearbyPostsQueryKey,
  type AllergenTag,
  type EventType,
  type NearbyFoodPost,
  type ReceiverClaim,
} from "@workspace/api-client-react";
import { Countdown, StatusBadge, VerifiedBadge } from "@/components/brand";
import { FoodMap, type FoodMapPin, type MapPinColor } from "@/components/food-map";
import { useToast } from "@/hooks/use-toast";
import {
  EVENT_LABELS,
  RECEIVER_TYPE_LABELS,
  STORAGE_LABELS,
  errMsg,
  fmtTime,
  formatCountdown,
  useAuth,
  useNow,
} from "@/lib/fadl";
import { STORAGE_ICON } from "@/pages/tonight";

const ALLERGENS: AllergenTag[] = [
  "nuts",
  "dairy",
  "gluten",
  "eggs",
  "seafood",
  "sesame",
];

const EVENT_TYPES: EventType[] = [
  "iftar",
  "eid_event",
  "community_dinner",
  "wedding_walima",
  "conference",
  "other",
];

function mapsDirectionsUrl(address: string, lat?: number | null, lng?: number | null) {
  const dest =
    lat != null && lng != null
      ? `${lat},${lng}`
      : address;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

function StandingClaimCard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading } = useGetMyStandingClaim();
  const save = useUpsertStandingClaim();
  const [editing, setEditing] = useState(false);

  const sc = data?.standingClaim ?? null;

  const [active, setActive] = useState(true);
  const [maxPlates, setMaxPlates] = useState(25);
  const [pickupWithinMinutes, setPickupWithinMinutes] = useState(30);
  const [maxDistanceKm, setMaxDistanceKm] = useState(5);
  const [halalOnly, setHalalOnly] = useState(false);
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [excludeAllergens, setExcludeAllergens] = useState<AllergenTag[]>([]);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);

  useEffect(() => {
    if (sc) {
      setActive(sc.active);
      setMaxPlates(sc.maxPlates);
      setPickupWithinMinutes(sc.pickupWithinMinutes);
      setMaxDistanceKm(sc.maxDistanceKm);
      setHalalOnly(sc.halalOnly);
      setVegetarianOnly(sc.vegetarianOnly);
      setExcludeAllergens(sc.excludeAllergens);
      setEventTypes(sc.eventTypes);
    }
  }, [sc]);

  function persist(next: {
    active: boolean;
    maxPlates: number;
    pickupWithinMinutes: number;
    maxDistanceKm: number;
    halalOnly: boolean;
    vegetarianOnly: boolean;
    excludeAllergens: AllergenTag[];
    eventTypes: EventType[];
  }) {
    save.mutate(
      { data: next },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetMyStandingClaimQueryKey() });
          setEditing(false);
          toast({
            title: next.active
              ? "Standing claim active"
              : "Standing claim paused",
          });
        },
        onError: (e) =>
          toast({
            title: "Could not save standing claim",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );
  }

  function toggleActive() {
    const nextActive = sc ? !sc.active : true;
    setActive(nextActive);
    persist({
      active: nextActive,
      maxPlates: sc?.maxPlates ?? maxPlates,
      pickupWithinMinutes: sc?.pickupWithinMinutes ?? pickupWithinMinutes,
      maxDistanceKm: sc?.maxDistanceKm ?? maxDistanceKm,
      halalOnly: sc?.halalOnly ?? halalOnly,
      vegetarianOnly: sc?.vegetarianOnly ?? vegetarianOnly,
      excludeAllergens: sc?.excludeAllergens ?? excludeAllergens,
      eventTypes: sc?.eventTypes ?? eventTypes,
    });
  }

  if (isLoading) {
    return <div className="h-28 animate-pulse rounded-2xl bg-muted" />;
  }

  return (
    <section
      data-testid="card-standing-claim"
      className="card-warm p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Standing claim
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                sc?.active
                  ? "bg-[hsl(158_40%_90%)] text-[hsl(158_45%_24%)]"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {sc?.active ? "On" : "Off"}
            </span>
          </div>
          {sc ? (
            <p className="mt-1 text-sm font-medium text-foreground">
              Up to <strong>{sc.maxPlates} plates</strong>, any night · pickup
              within <strong>{sc.pickupWithinMinutes} min</strong> · within{" "}
              <strong>{sc.maxDistanceKm} km</strong>
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              Get first 10-minute exclusive offers when nearby hosts post food.
            </p>
          )}
          {sc && (
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-medium">
              {sc.halalOnly && (
                <span className="rounded-full bg-[hsl(158_40%_90%)] px-2 py-0.5 text-[hsl(158_45%_24%)]">
                  Halal only
                </span>
              )}
              {sc.vegetarianOnly && (
                <span className="rounded-full bg-[hsl(158_40%_90%)] px-2 py-0.5 text-[hsl(158_45%_24%)]">
                  Vegetarian only
                </span>
              )}
              {sc.excludeAllergens.map((a) => (
                <span
                  key={a}
                  className="rounded-full border border-[hsl(4_50%_80%)] px-2 py-0.5 text-[hsl(4_55%_40%)]"
                >
                  No {a}
                </span>
              ))}
              {sc.eventTypes.length > 0 ? (
                sc.eventTypes.map((et) => (
                  <span key={et} className="rounded-full bg-muted px-2 py-0.5">
                    {EVENT_LABELS[et]}
                  </span>
                ))
              ) : (
                <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                  All event types
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            data-testid="toggle-standing-claim"
            disabled={save.isPending}
            onClick={toggleActive}
            aria-label="Toggle standing claim"
            className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
              sc?.active ? "bg-gold" : "bg-muted"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-navy transition-transform ${
                sc?.active ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
          <button
            type="button"
            data-testid="button-edit-standing-claim"
            onClick={() => setEditing((v) => !v)}
            className="tap grid h-9 w-9 place-items-center rounded-xl border border-input text-muted-foreground hover:text-foreground"
            aria-label="Edit standing claim"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editing && (
        <form
          className="space-y-4 border-t border-border pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            persist({
              active,
              maxPlates,
              pickupWithinMinutes,
              maxDistanceKm,
              halalOnly,
              vegetarianOnly,
              excludeAllergens,
              eventTypes,
            });
          }}
        >
          <div className="grid grid-cols-3 gap-2.5">
            <label className="block text-xs font-medium">
              <span className="text-muted-foreground">Up to plates</span>
              <input
                type="number"
                min={1}
                max={500}
                value={maxPlates}
                onChange={(e) => setMaxPlates(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-semibold"
              />
            </label>
            <label className="block text-xs font-medium">
              <span className="text-muted-foreground">Pickup (min)</span>
              <input
                type="number"
                min={5}
                max={240}
                value={pickupWithinMinutes}
                onChange={(e) =>
                  setPickupWithinMinutes(Number(e.target.value) || 15)
                }
                className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-semibold"
              />
            </label>
            <label className="block text-xs font-medium">
              <span className="text-muted-foreground">Within (km)</span>
              <input
                type="number"
                min={0.5}
                max={100}
                step={0.5}
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm font-semibold"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Dietary filters
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setHalalOnly((v) => !v)}
                className={`tap rounded-full px-3 py-1.5 text-xs font-semibold ${
                  halalOnly
                    ? "bg-navy text-gold"
                    : "border border-input text-muted-foreground"
                }`}
              >
                Halal only
              </button>
              <button
                type="button"
                onClick={() => setVegetarianOnly((v) => !v)}
                className={`tap rounded-full px-3 py-1.5 text-xs font-semibold ${
                  vegetarianOnly
                    ? "bg-navy text-gold"
                    : "border border-input text-muted-foreground"
                }`}
              >
                Vegetarian only
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {ALLERGENS.map((a) => {
                const selected = excludeAllergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() =>
                      setExcludeAllergens((prev) =>
                        selected ? prev.filter((x) => x !== a) : [...prev, a],
                      )
                    }
                    className={`tap rounded-full px-2.5 py-1 text-xs font-medium ${
                      selected
                        ? "bg-[hsl(4_65%_42%)] text-white"
                        : "border border-input text-muted-foreground"
                    }`}
                  >
                    No {a}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">
              Event types (leave all unselected to accept any)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EVENT_TYPES.map((et) => {
                const selected = eventTypes.includes(et);
                return (
                  <button
                    key={et}
                    type="button"
                    onClick={() =>
                      setEventTypes((prev) =>
                        selected ? prev.filter((x) => x !== et) : [...prev, et],
                      )
                    }
                    className={`tap rounded-full px-2.5 py-1 text-xs font-medium ${
                      selected
                        ? "bg-gold text-[hsl(222_55%_13%)] font-semibold"
                        : "border border-input text-muted-foreground"
                    }`}
                  >
                    {EVENT_LABELS[et]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              data-testid="button-save-standing-claim"
              disabled={save.isPending}
              className="tap btn-navy flex-1 min-h-11 text-sm"
            >
              Save standing claim
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="tap min-h-11 rounded-xl border border-input px-4 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function FoodCard({
  p,
  i,
  isExclusive = false,
  standingMaxPlates,
  onClaimed,
}: {
  p: NearbyFoodPost;
  i: number;
  isExclusive?: boolean;
  standingMaxPlates: number | null;
  onClaimed: (claim: ReceiverClaim) => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const now = useNow();
  const claimMut = useClaimFoodPost();
  const declineMut = useDeclineOffer();

  const maxClaimable = p.platesRemaining;
  const defaultPlates = Math.max(
    1,
    standingMaxPlates != null
      ? Math.min(maxClaimable, standingMaxPlates)
      : maxClaimable,
  );

  const [claiming, setClaiming] = useState(false);
  const [plates, setPlates] = useState(defaultPlates);

  useEffect(() => {
    if (!claiming) {
      setPlates(defaultPlates);
    } else {
      setPlates((prev) => Math.min(Math.max(1, prev), maxClaimable));
    }
  }, [defaultPlates, maxClaimable, claiming]);

  const SIcon = STORAGE_ICON[p.storageMethod];
  const offerMsLeft = p.offerExpiresAt
    ? new Date(p.offerExpiresAt).getTime() - now
    : 0;

  function submitClaim() {
    claimMut.mutate(
      { id: p.id, data: { platesClaimed: plates } },
      {
        onSuccess: (createdClaim) => {
          setClaiming(false);
          qc.invalidateQueries({ queryKey: getListNearbyPostsQueryKey() });
          qc.invalidateQueries({ queryKey: getListMyClaimsQueryKey() });
          toast({
            title: `Claimed ${createdClaim.platesClaimed} plates`,
            description: `Pickup code: ${createdClaim.pickupCode}`,
          });
          onClaimed(createdClaim);
        },
        onError: (e) =>
          toast({
            title: "Could not claim",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );
  }

  function handleDecline() {
    if (!p.offerId) return;
    declineMut.mutate(
      { id: p.offerId },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getListNearbyPostsQueryKey() });
          toast({
            title: "Offer declined",
            description: "Opened to other nearby receivers.",
          });
        },
        onError: (e) =>
          toast({
            title: "Could not decline",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );
  }

  return (
    <article
      data-testid={isExclusive ? `card-offer-${p.id}` : `card-nearby-${p.id}`}
      className={`card-warm overflow-hidden rise ${
        isExclusive ? "ring-2 ring-[hsl(40_80%_55%)]" : ""
      } ${!p.withinRange && !isExclusive ? "opacity-85" : ""}`}
      style={{ animationDelay: `${i * 0.06}s` }}
    >
      {isExclusive && (
        <div className="flex items-center justify-between gap-2 bg-gold px-4 py-2 text-xs font-bold text-[hsl(222_55%_13%)]">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
            <Sparkles className="h-3.5 w-3.5" />
            Offered to you
          </span>
          <span className="font-num">
            {formatCountdown(offerMsLeft)} to accept
          </span>
        </div>
      )}

      <div className="relative">
        {p.photoDataUrl ? (
          <img
            src={p.photoDataUrl}
            alt={p.dishName}
            className="h-44 w-full object-cover"
          />
        ) : (
          <div className="night-sky grid h-24 place-items-center">
            <UtensilsCrossed className="h-7 w-7 text-gold" />
          </div>
        )}
        <span
          data-testid={`text-distance-${p.id}`}
          className={`absolute left-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
            p.withinRange
              ? "bg-gold text-[hsl(222_55%_13%)]"
              : "bg-[hsl(222_55%_13%/.85)] text-[hsl(40_45%_95%)]"
          }`}
        >
          <Navigation className="h-3.5 w-3.5" />
          {p.distanceKm != null
            ? `${p.distanceKm.toFixed(1)} km`
            : "Distance unknown"}
          {!p.withinRange && " · outside range"}
        </span>
      </div>

      <div className="space-y-3.5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {EVENT_LABELS[p.eventType]} · {p.hostName}
              </p>
              {p.isSample && (
                <span className="rounded-full bg-[hsl(42_85%_88%)] px-2 py-0.5 text-[10px] font-bold text-[hsl(32_75%_26%)]">
                  Sample
                </span>
              )}
            </div>
            <h3 className="font-display text-2xl font-semibold leading-tight">
              {p.dishName}
            </h3>
          </div>
          <div className="text-right shrink-0">
            <p className="font-num text-2xl font-semibold">
              {p.platesRemaining}
              <span className="text-base text-muted-foreground">
                /{p.totalPlates}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">plates left</p>
          </div>
        </div>

        <Countdown
          deadline={p.pickupDeadline}
          testId={`countdown-nearby-${p.id}`}
        />

        <div className="flex flex-wrap gap-1.5 text-xs font-medium">
          <StatusBadge status={p.status} />
          {p.isHalal && (
            <span className="rounded-full bg-[hsl(158_40%_90%)] px-2.5 py-1 text-[hsl(158_45%_24%)]">
              Halal
            </span>
          )}
          {p.isVegetarian && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(158_40%_90%)] px-2.5 py-1 text-[hsl(158_45%_24%)]">
              <Leaf className="h-3 w-3" />
              Vegetarian
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
            <SIcon className="h-3 w-3" />
            {STORAGE_LABELS[p.storageMethod]}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-muted-foreground">
            <Clock className="h-3 w-3" />
            Cooked {fmtTime(p.cookedAt)}
          </span>
          {p.allergens.map((a) => (
            <span
              key={a}
              className="rounded-full border border-[hsl(4_50%_80%)] px-2.5 py-1 capitalize text-[hsl(4_55%_40%)]"
            >
              {a}
            </span>
          ))}
        </div>

        <div className="rounded-2xl bg-muted/70 p-3 text-sm">
          <p className="font-semibold">{p.hostName}</p>
          <p className="mt-0.5 flex items-start gap-1.5 text-muted-foreground">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
            {p.hostAddress}
          </p>
          {p.pickupNotes && (
            <p className="mt-2 border-l-2 border-[hsl(40_80%_55%)] pl-2 italic">
              {p.pickupNotes}
            </p>
          )}
        </div>

        {claiming ? (
          <div className="rounded-2xl border border-[hsl(40_70%_70%)] bg-[hsl(42_85%_95%)] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">How many plates?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlates((n) => Math.max(1, n - 1))}
                  className="tap grid h-9 w-9 place-items-center rounded-xl border border-input bg-background"
                  aria-label="Decrease plates"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={maxClaimable}
                  value={plates}
                  onChange={(e) =>
                    setPlates(
                      Math.min(
                        maxClaimable,
                        Math.max(1, Number(e.target.value) || 1),
                      ),
                    )
                  }
                  data-testid={`input-claim-plates-${p.id}`}
                  className="font-num w-16 rounded-xl border border-input bg-background py-1.5 text-center text-base font-bold"
                />
                <button
                  type="button"
                  onClick={() =>
                    setPlates((n) => Math.min(maxClaimable, n + 1))
                  }
                  className="tap grid h-9 w-9 place-items-center rounded-xl border border-input bg-background"
                  aria-label="Increase plates"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                data-testid={`button-confirm-claim-${p.id}`}
                disabled={claimMut.isPending}
                onClick={submitClaim}
                className="tap btn-navy flex flex-1 min-h-12 items-center justify-center gap-2 text-sm"
              >
                <Check className="h-4 w-4" />
                Confirm {plates} plates
              </button>
              <button
                type="button"
                onClick={() => setClaiming(false)}
                className="tap min-h-12 rounded-xl border border-input px-3.5 text-sm font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : isExclusive ? (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              data-testid={`button-accept-offer-${p.id}`}
              onClick={() => {
                setPlates(defaultPlates);
                setClaiming(true);
              }}
              className="tap flex min-h-12 items-center justify-center gap-2 rounded-xl bg-navy text-sm font-semibold text-gold"
            >
              <Check className="h-4 w-4" />
              Accept ({defaultPlates} plates)
            </button>
            <button
              type="button"
              data-testid={`button-decline-offer-${p.id}`}
              disabled={declineMut.isPending}
              onClick={handleDecline}
              className="tap flex min-h-12 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-input px-4 text-sm font-semibold text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              <X className="h-4 w-4" />
              Decline
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid={`button-claim-${p.id}`}
            onClick={() => {
              setPlates(defaultPlates);
              setClaiming(true);
            }}
            className="tap btn-navy flex w-full min-h-12 items-center justify-center gap-2 text-sm"
          >
            <Ticket className="h-4 w-4 text-gold" />
            Claim ({defaultPlates} plates)
          </button>
        )}
      </div>
    </article>
  );
}

function PickupCard({ c }: { c: ReceiverClaim }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const rateMut = useRateClaimPickup();
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueNote, setIssueNote] = useState("");

  const dirUrl = mapsDirectionsUrl(
    c.hostAddress,
    c.hostLatitude,
    c.hostLongitude,
  );

  function submitRating(rating: "good" | "issue", note?: string) {
    rateMut.mutate(
      { id: c.id, data: { rating, note: note?.trim() || null } },
      {
        onSuccess: () => {
          setIssueOpen(false);
          setIssueNote("");
          qc.invalidateQueries({ queryKey: getListMyClaimsQueryKey() });
          toast({
            title:
              rating === "good"
                ? "Thanks for the feedback"
                : "Issue shared privately with the host",
          });
        },
        onError: (e) =>
          toast({
            title: "Could not save feedback",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );
  }

  return (
    <article
      data-testid={`card-pickup-${c.id}`}
      className="card-warm overflow-hidden p-4 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {EVENT_LABELS[c.eventType]} · {c.hostName}
          </p>
          <h3 className="font-display text-2xl font-semibold leading-tight">
            {c.dishName}
          </h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {c.platesClaimed} plates claimed · {fmtTime(c.claimedAt)}
          </p>
        </div>

        {c.status === "picked_up" ? (
          <div
            data-testid={`badge-picked-up-${c.id}`}
            className="rounded-2xl bg-[hsl(158_40%_90%)] px-3.5 py-2 text-center text-[hsl(158_45%_24%)] shrink-0"
          >
            <span className="inline-flex items-center gap-1 text-xs font-bold">
              <Check className="h-4 w-4" />
              Picked up
            </span>
            {c.pickedUpAt && (
              <span className="block text-[11px] font-medium">
                {fmtTime(c.pickedUpAt)}
              </span>
            )}
          </div>
        ) : c.status === "released" ? (
          <div
            data-testid={`badge-released-${c.id}`}
            className="rounded-2xl bg-[hsl(4_50%_92%)] px-3.5 py-2 text-center text-[hsl(4_60%_38%)] shrink-0"
          >
            <span className="text-xs font-bold">Released</span>
          </div>
        ) : (
          <div className="rounded-2xl bg-navy px-3.5 py-2 text-center text-[hsl(40_45%_95%)] shrink-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[hsl(40_60%_70%)]">
              Pickup code
            </span>
            <span
              data-testid={`text-pickup-code-${c.id}`}
              className="font-num text-2xl font-bold tracking-widest text-gold"
            >
              {c.pickupCode}
            </span>
          </div>
        )}
      </div>

      {c.status === "claimed" && (
        <Countdown
          deadline={c.pickupDeadline}
          testId={`countdown-pickup-${c.id}`}
        />
      )}

      {c.status === "released" && (
        <p className="rounded-xl bg-[hsl(4_50%_95%)] px-3 py-2 text-xs text-[hsl(4_60%_36%)]">
          This claim was not collected before the deadline and its plates were
          released.
        </p>
      )}

      {c.status === "picked_up" && (
        <div className="rounded-2xl border border-border bg-[hsl(40_45%_98%)] p-3.5 space-y-2.5">
          {c.rating ? (
            <div className="text-xs font-medium">
              {c.rating === "good" ? (
                <p className="inline-flex items-center gap-1.5 text-[hsl(158_45%_28%)]">
                  <ThumbsUp className="h-4 w-4" />
                  Rated: Food was good
                </p>
              ) : (
                <div className="text-[hsl(4_60%_36%)]">
                  <p className="inline-flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4" />
                    Issue reported privately to {c.hostName}
                  </p>
                  {c.ratingNote && <p className="mt-1">{c.ratingNote}</p>}
                </div>
              )}
            </div>
          ) : (
            <>
              <p className="text-xs font-semibold text-muted-foreground">
                How was the food?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid={`button-rate-good-${c.id}`}
                  disabled={rateMut.isPending}
                  onClick={() => submitRating("good")}
                  className="tap flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[hsl(158_40%_90%)] px-3 text-xs font-semibold text-[hsl(158_45%_24%)]"
                >
                  <ThumbsUp className="h-4 w-4" />
                  Food was good
                </button>
                <button
                  type="button"
                  data-testid={`button-rate-issue-${c.id}`}
                  disabled={rateMut.isPending}
                  onClick={() => setIssueOpen((v) => !v)}
                  className="tap flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[hsl(4_50%_80%)] px-3 text-xs font-semibold text-[hsl(4_55%_40%)]"
                >
                  <AlertTriangle className="h-4 w-4" />
                  There was an issue
                </button>
              </div>
              {issueOpen && (
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    placeholder="Optional note (visible only to the host)"
                    value={issueNote}
                    onChange={(e) => setIssueNote(e.target.value)}
                    data-testid={`input-issue-note-${c.id}`}
                    className="w-full rounded-xl border border-input bg-background p-2.5 text-xs"
                  />
                  <button
                    type="button"
                    data-testid={`button-submit-issue-${c.id}`}
                    disabled={rateMut.isPending}
                    onClick={() => submitRating("issue", issueNote)}
                    className="tap btn-navy w-full min-h-10 text-xs"
                  >
                    Send issue to host
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="rounded-2xl bg-muted/70 p-3.5 text-sm space-y-2">
        <p className="flex items-start gap-1.5 font-medium">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(38_75%_38%)]" />
          <span>{c.hostAddress}</span>
        </p>
        {c.pickupNotes && (
          <p className="border-l-2 border-[hsl(40_80%_55%)] pl-2.5 italic text-foreground">
            {c.pickupNotes}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Contact: {c.hostContactName} · {c.hostContactPhone}
        </p>
      </div>

      {c.status === "claimed" && (
        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={dirUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`link-directions-${c.id}`}
            className="tap flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-gold text-sm font-semibold text-[hsl(222_55%_13%)]"
          >
            <ExternalLink className="h-4 w-4" />
            Get directions
          </a>
          <a
            href={`tel:${c.hostContactPhone}`}
            data-testid={`link-call-claim-${c.id}`}
            className="tap flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-navy text-sm font-semibold text-[hsl(40_45%_95%)]"
          >
            <Phone className="h-4 w-4" />
            Call host
          </a>
        </div>
      )}
    </article>
  );
}

export default function Find() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"feed" | "pickups">("feed");
  const [view, setView] = useState<"list" | "map">("list");
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );

  const { data: standingData } = useGetMyStandingClaim();
  const standingMaxPlates = standingData?.standingClaim?.maxPlates ?? null;

  const { data, isLoading, isError, refetch, isFetching } = useListNearbyPosts({
    query: {
      refetchInterval: 5000,
      refetchIntervalInBackground: true,
      staleTime: 0,
    },
  });
  const { data: myClaims = [] } = useListMyClaims({
    query: {
      refetchInterval: 5000,
      refetchIntervalInBackground: true,
      staleTime: 0,
    },
  });

  // Notify receiver via Browser Notification when a new exclusive offer arrives
  const seenOfferIds = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!data) return;
    const currentOffers = data.exclusiveOffers;
    if (seenOfferIds.current === null) {
      seenOfferIds.current = new Set(
        currentOffers.map((o) => o.offerId).filter((id): id is number => id != null),
      );
      return;
    }
    for (const offer of currentOffers) {
      if (offer.offerId != null && !seenOfferIds.current.has(offer.offerId)) {
        seenOfferIds.current.add(offer.offerId);
        if (
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          new Notification("New food offer on Fadl", {
            body: `${offer.dishName} (${offer.offeredPlates ?? offer.platesRemaining} plates) from ${offer.hostName}`,
          });
        }
      }
    }
  }, [data]);

  async function requestNotifications() {
    if (typeof Notification === "undefined") return;
    const res = await Notification.requestPermission();
    setNotifPerm(res);
  }

  const exclusiveCount = data?.exclusiveOffers.length ?? 0;
  const openCount = data?.posts.length ?? 0;
  const feedCount = exclusiveCount + openCount;

  const mapPins: FoodMapPin[] = [
    ...(data?.exclusiveOffers ?? [])
      .filter((p) => p.hostLatitude != null && p.hostLongitude != null)
      .map((p) => ({
        id: p.id,
        lat: p.hostLatitude!,
        lng: p.hostLongitude!,
        color: "gold" as MapPinColor,
        dishName: p.dishName,
        hostName: p.hostName,
        hostAddress: p.hostAddress,
        badgeText: `Offered · ${p.offeredPlates ?? p.platesRemaining} plates`,
        pickupDeadline: p.pickupDeadline,
        directionsUrl: mapsDirectionsUrl(p.hostAddress, p.hostLatitude, p.hostLongitude),
        isSample: p.isSample,
      })),
    ...(data?.posts ?? [])
      .filter((p) => p.hostLatitude != null && p.hostLongitude != null)
      .map((p) => {
        let color: MapPinColor = "navy";
        if (p.openTableAt) {
          color =
            p.openTableStatus === "running_low"
              ? "amber"
              : p.openTableStatus === "almost_gone"
                ? "red"
                : "green";
        }
        return {
          id: p.id,
          lat: p.hostLatitude!,
          lng: p.hostLongitude!,
          color,
          dishName: p.dishName,
          hostName: p.hostName,
          hostAddress: p.hostAddress,
          badgeText: `${p.platesRemaining} plates left`,
          pickupDeadline: p.pickupDeadline,
          directionsUrl: mapsDirectionsUrl(p.hostAddress, p.hostLatitude, p.hostLongitude),
          isSample: p.isSample,
        };
      }),
  ];

  const userLoc =
    user?.latitude != null && user?.longitude != null
      ? { lat: user.latitude, lng: user.longitude, label: user.organizationName }
      : null;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 rise">
        <div>
          <h1 className="font-display text-3xl font-semibold">Food near you</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{user?.organizationName}</span>
            {user?.receiverType && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                {RECEIVER_TYPE_LABELS[user.receiverType] ?? user.receiverType}
              </span>
            )}
            <span>· live</span>
          </div>
        </div>
        {(data?.receiverVerified || user?.verified) && <VerifiedBadge />}
      </div>

      {notifPerm === "default" && (
        <button
          type="button"
          data-testid="button-enable-notifications"
          onClick={() => void requestNotifications()}
          className="tap flex w-full items-center justify-between gap-3 rounded-2xl bg-[hsl(42_85%_90%)] px-4 py-3 text-left text-sm text-[hsl(222_55%_16%)]"
        >
          <span className="flex items-center gap-2.5 font-medium">
            <Bell className="h-4 w-4 shrink-0 text-[hsl(36_75%_40%)]" />
            Get browser alerts when food is offered to you
          </span>
          <span className="shrink-0 rounded-full bg-navy px-3 py-1 text-xs font-semibold text-gold">
            Enable
          </span>
        </button>
      )}

      <StandingClaimCard />

      <div className="grid grid-cols-2 rounded-2xl bg-muted p-1">
        <button
          type="button"
          data-testid="tab-food-near-you"
          onClick={() => setTab("feed")}
          className={`tap rounded-xl py-2.5 text-sm font-semibold transition-colors ${
            tab === "feed"
              ? "bg-navy text-gold shadow-sm"
              : "text-muted-foreground"
          }`}
        >
          Food near you ({feedCount})
        </button>
        <button
          type="button"
          data-testid="tab-my-pickups"
          onClick={() => setTab("pickups")}
          className={`tap rounded-xl py-2.5 text-sm font-semibold transition-colors ${
            tab === "pickups"
              ? "bg-navy text-gold shadow-sm"
              : "text-muted-foreground"
          }`}
        >
          My pickups ({myClaims.length})
        </button>
      </div>

      {tab === "pickups" ? (
        myClaims.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[hsl(36_30%_80%)] p-8 text-center">
            <Ticket className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="font-display mt-3 text-xl">No pickups claimed yet.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When you claim a post, your 4-digit pickup code and directions
              appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {myClaims.map((c) => (
              <PickupCard key={c.id} c={c} />
            ))}
          </div>
        )
      ) : isLoading ? (
        [0, 1].map((i) => (
          <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />
        ))
      ) : isError || !data ? (
        <div className="card-warm p-6 text-center">
          <p className="font-display text-xl">Couldn't load nearby food.</p>
          <button
            data-testid="button-retry"
            onClick={() => refetch()}
            className="tap btn-navy mt-4 inline-flex items-center gap-2 px-5"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            data-testid="toggle-find-view"
            className="grid grid-cols-2 rounded-2xl bg-muted p-1"
          >
            <button
              type="button"
              data-testid="button-find-list"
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
              data-testid="button-find-map"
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

          {view === "map" ? (
            <FoodMap
              pins={mapPins}
              userLocation={userLoc}
              legend={[
                { color: "#D99B26", label: "Offered to you (exclusive offer)", shape: "pin" },
                { color: "#1B2B4B", label: "Available to claim", shape: "pin" },
                { color: "#1F8A5B", label: "Open table: Plenty", shape: "pin" },
                { color: "#D97706", label: "Open table: Running low", shape: "pin" },
                { color: "#DC2626", label: "Open table: Almost gone", shape: "pin" },
                ...(userLoc
                  ? [{ color: "#2563EB", label: "Your location", shape: "dot" as const }]
                  : []),
              ]}
            />
          ) : feedCount === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-[hsl(36_30%_80%)] p-8 text-center">
              <svg viewBox="0 0 64 64" className="mx-auto h-14 w-14">
                <path
                  d="M40 8a24 24 0 1 0 16 40A19 19 0 0 1 40 8Z"
                  fill="hsl(40 80% 55%)"
                  opacity=".85"
                />
              </svg>
              <p className="font-display mt-3 text-xl">Quiet night so far.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Hosts usually post right after maghrib and tarawih. This page checks
                automatically every 5 seconds.
              </p>
              <button
                data-testid="button-refresh"
                onClick={() => refetch()}
                className="tap btn-navy mt-5 inline-flex items-center gap-2 px-6"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
                />
                Refresh now
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {data.exclusiveOffers.length > 0 && (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[hsl(36_75%_38%)]">
                    Exclusive offers for you
                  </p>
                  {data.exclusiveOffers.map((p, i) => (
                    <FoodCard
                      key={`offer-${p.id}`}
                      p={p}
                      i={i}
                      isExclusive
                      standingMaxPlates={standingMaxPlates}
                      onClaimed={() => setTab("pickups")}
                    />
                  ))}
                </div>
              )}

              {data.posts.length > 0 && (
                <div className="space-y-3">
                  {data.exclusiveOffers.length > 0 && (
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Open to all receivers
                    </p>
                  )}
                  {data.posts.map((p, i) => (
                    <FoodCard
                      key={`open-${p.id}`}
                      p={p}
                      i={i}
                      standingMaxPlates={standingMaxPlates}
                      onClaimed={() => setTab("pickups")}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
