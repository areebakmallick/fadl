import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Check,
  TimerOff,
  Trash2,
  RotateCcw,
  Flame,
  Snowflake,
  Thermometer,
  RefreshCw,
  UtensilsCrossed,
  FastForward,
  Users,
  Sparkles,
  BadgeCheck,
  KeyRound,
  AlertTriangle,
  ThumbsUp,
  Heart,
  ExternalLink,
} from "lucide-react";
import {
  useListMyHostPosts,
  useUpdateFoodPostStatus,
  useDeleteFoodPost,
  useSkipOfferWait,
  useConfirmClaimPickup,
  useOpenPostToCommunity,
  useAdjustOpenTablePlates,
  getListMyHostPostsQueryKey,
} from "@workspace/api-client-react";
import type {
  FoodPost,
  PostClaimSummary,
  PostStatus,
} from "@workspace/api-client-react";
import { StatusBadge, Countdown } from "@/components/brand";
import { ImpactCounter } from "@/components/impact-counter";
import { OpenTableShareActions } from "@/components/open-table-share";
import { ShareImpactButton } from "@/components/share-impact-modal";
import { useToast } from "@/hooks/use-toast";
import {
  EVENT_LABELS,
  RECEIVER_TYPE_LABELS,
  STORAGE_LABELS,
  fmtDate,
  fmtTime,
  formatCountdown,
  useAuth,
  useNow,
  errMsg,
} from "@/lib/fadl";

export const STORAGE_ICON = {
  kept_hot: Flame,
  refrigerated: Snowflake,
  room_temperature: Thermometer,
} as const;

function HostClaimRow({
  c,
  isNew,
  onConfirmed,
}: {
  c: PostClaimSummary;
  isNew: boolean;
  onConfirmed: () => void;
}) {
  const { toast } = useToast();
  const confirmMut = useConfirmClaimPickup();
  const [enteringCode, setEnteringCode] = useState(false);
  const [code, setCode] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const typeLabel = c.receiverType
    ? (RECEIVER_TYPE_LABELS[c.receiverType] ?? c.receiverType)
    : null;

  function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = code.trim();
    if (!/^\d{4}$/.test(trimmed)) {
      setErrorMsg("Enter the 4-digit code shown on the driver's screen.");
      return;
    }
    confirmMut.mutate(
      { id: c.id, data: { pickupCode: trimmed } },
      {
        onSuccess: () => {
          setEnteringCode(false);
          setCode("");
          setErrorMsg(null);
          onConfirmed();
          toast({
            title: `Pickup confirmed for ${c.receiverName}`,
            description: `${c.platesClaimed} plates marked Picked up.`,
          });
        },
        onError: (err) => {
          setErrorMsg(errMsg(err));
        },
      },
    );
  }

  return (
    <li
      data-testid={`host-claim-${c.id}`}
      className={`rounded-xl px-3 py-2.5 text-sm transition-all duration-500 space-y-2 ${
        isNew
          ? "bg-[hsl(42_85%_90%)] ring-2 ring-[hsl(40_80%_55%)]"
          : "bg-[hsl(40_45%_98%)]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="flex flex-wrap items-center gap-1.5 font-semibold">
            <span className="truncate">{c.receiverName}</span>
            {c.receiverVerified && (
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[hsl(158_45%_32%)]" />
            )}
            {typeLabel && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {typeLabel}
              </span>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-semibold text-foreground">
              {c.platesClaimed} plates
            </span>
            <span>· claimed {fmtTime(c.claimedAt)}</span>
            {c.status === "picked_up" ? (
              <span
                data-testid={`claim-status-${c.id}`}
                className="inline-flex items-center gap-1 rounded-full bg-[hsl(158_40%_90%)] px-2 py-0.5 text-[10px] font-bold text-[hsl(158_45%_24%)]"
              >
                <Check className="h-3 w-3" />
                Picked up{c.pickedUpAt ? ` · ${fmtTime(c.pickedUpAt)}` : ""}
              </span>
            ) : c.status === "released" ? (
              <span
                data-testid={`claim-status-${c.id}`}
                className="rounded-full bg-[hsl(4_50%_92%)] px-2 py-0.5 text-[10px] font-bold text-[hsl(4_60%_38%)]"
              >
                Released
              </span>
            ) : (
              <span
                data-testid={`claim-status-${c.id}`}
                className="rounded-full bg-[hsl(42_85%_88%)] px-2 py-0.5 text-[10px] font-bold text-[hsl(32_70%_28%)]"
              >
                Claimed
              </span>
            )}
          </p>
        </div>

        {c.status === "claimed" && !enteringCode && (
          <button
            type="button"
            data-testid={`button-confirm-pickup-${c.id}`}
            onClick={() => {
              setEnteringCode(true);
              setErrorMsg(null);
            }}
            className="tap inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-navy px-3 py-1.5 text-xs font-semibold text-gold"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Confirm pickup
          </button>
        )}
      </div>

      {enteringCode && c.status === "claimed" && (
        <form
          onSubmit={submitCode}
          className="rounded-xl border border-[hsl(40_60%_75%)] bg-[hsl(42_85%_95%)] p-2.5 space-y-2"
        >
          <p className="text-xs font-medium text-[hsl(222_55%_16%)]">
            Enter {c.receiverName}'s 4-digit pickup code:
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              placeholder="1234"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 4));
                setErrorMsg(null);
              }}
              data-testid={`input-pickup-code-${c.id}`}
              className="font-num w-24 rounded-xl border border-input bg-background px-3 py-2 text-center text-base font-bold tracking-widest"
            />
            <button
              type="submit"
              data-testid={`button-submit-code-${c.id}`}
              disabled={confirmMut.isPending}
              className="tap flex-1 min-h-10 rounded-xl bg-navy px-3 text-xs font-semibold text-gold disabled:opacity-50"
            >
              {confirmMut.isPending ? "Checking..." : "Verify"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEnteringCode(false);
                setCode("");
                setErrorMsg(null);
              }}
              className="tap min-h-10 rounded-xl border border-input px-2.5 text-xs font-semibold text-muted-foreground"
            >
              Cancel
            </button>
          </div>
          {errorMsg && (
            <p
              data-testid={`error-pickup-code-${c.id}`}
              className="text-xs font-medium text-destructive"
            >
              {errorMsg}
            </p>
          )}
        </form>
      )}

      {c.rating === "good" && (
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[hsl(158_45%_28%)]">
          <ThumbsUp className="h-3.5 w-3.5" />
          Feedback: Food was good
        </p>
      )}

      {c.rating === "issue" && (
        <div
          data-testid={`claim-issue-${c.id}`}
          className="rounded-xl border border-[hsl(4_55%_80%)] bg-[hsl(4_60%_96%)] px-3 py-2 text-xs text-[hsl(4_60%_32%)]"
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Issue reported by {c.receiverName} (visible only to you)
          </p>
          {c.ratingNote && <p className="mt-1">{c.ratingNote}</p>}
        </div>
      )}
    </li>
  );
}

function TonightCard({
  p,
  i,
  highlightedClaimIds,
}: {
  p: FoodPost;
  i: number;
  highlightedClaimIds: Set<number>;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  const now = useNow();
  const upd = useUpdateFoodPostStatus();
  const del = useDeleteFoodPost();
  const skipWait = useSkipOfferWait();
  const openCommunity = useOpenPostToCommunity();
  const adjustTable = useAdjustOpenTablePlates();

  const done = () =>
    qc.invalidateQueries({ queryKey: getListMyHostPostsQueryKey() });

  const setStatus = (status: PostStatus) =>
    upd.mutate(
      { id: p.id, data: { status } },
      {
        onSuccess: () => {
          done();
          toast({ title: "Marked expired" });
        },
        onError: (e) =>
          toast({
            title: "Couldn't update",
            description: errMsg(e),
            variant: "destructive",
          }),
      },
    );

  const SIcon = STORAGE_ICON[p.storageMethod];
  const pct = p.totalPlates ? (p.platesRemaining / p.totalPlates) * 100 : 0;
  const inExclusiveWindow =
    !p.openToAllAt &&
    p.pendingOffers.length > 0 &&
    (p.status === "available" || p.status === "partly_claimed");

  const earliestOfferEnd = p.pendingOffers[0]?.exclusiveUntil;
  const offerMsLeft = earliestOfferEnd
    ? new Date(earliestOfferEnd).getTime() - now
    : 0;

  const activeAndCollectedClaims = p.claims.filter(
    (c) => c.status === "claimed" || c.status === "picked_up",
  );
  const pickedUpClaims = activeAndCollectedClaims.filter(
    (c) => c.status === "picked_up",
  );
  const pickedUpPlates = pickedUpClaims.reduce(
    (sum, c) => sum + c.platesClaimed,
    0,
  );

  const isActiveWithPlates =
    p.platesRemaining > 0 &&
    (p.status === "available" || p.status === "partly_claimed") &&
    new Date(p.pickupDeadline).getTime() > now;
  const isOpenTable =
    Boolean(p.openTableAt) &&
    p.openTableStatus !== "all_gone" &&
    isActiveWithPlates;
  const msToDeadline = new Date(p.pickupDeadline).getTime() - now;
  const inLast20Min = msToDeadline > 0 && msToDeadline <= 20 * 60 * 1000;

  return (
    <article
      data-testid={`card-post-${p.id}`}
      className="card-warm overflow-hidden rise"
      style={{ animationDelay: `${i * 0.06}s` }}
    >
      {p.photoDataUrl && (
        <img
          src={p.photoDataUrl}
          alt={p.dishName}
          className="h-40 w-full object-cover"
        />
      )}
      <div className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {EVENT_LABELS[p.eventType]}
            </p>
            <h3 className="font-display text-2xl font-semibold leading-tight">
              {p.dishName}
            </h3>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <StatusBadge status={p.status} />
            {isOpenTable && (
              <span
                data-testid={`badge-open-table-${p.id}`}
                className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold text-[hsl(222_55%_13%)]"
              >
                <Heart className="h-3 w-3" />
                Open table
              </span>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Plates left</span>
            <span
              data-testid={`text-plates-${p.id}`}
              className="font-num text-lg font-semibold"
            >
              {p.platesRemaining}
              <span className="text-muted-foreground"> / {p.totalPlates}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full origin-left rounded-full bg-gold transition-transform duration-700"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
          {activeAndCollectedClaims.length > 0 && (
            <p
              data-testid={`pickup-progress-${p.id}`}
              className="mt-2 text-xs font-semibold text-[hsl(222_45%_28%)]"
            >
              Picked up: {pickedUpClaims.length} of{" "}
              {activeAndCollectedClaims.length}{" "}
              {activeAndCollectedClaims.length === 1 ? "claim" : "claims"} (
              {pickedUpPlates} of {p.totalPlates} plates)
            </p>
          )}
        </div>

        <Countdown deadline={p.pickupDeadline} testId={`countdown-${p.id}`} />

        {inExclusiveWindow && (
          <div
            data-testid={`offer-window-${p.id}`}
            className="rounded-2xl border border-[hsl(40_70%_70%)] bg-[hsl(42_85%_92%)] p-3.5 text-sm text-[hsl(222_55%_14%)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-4 w-4 text-[hsl(36_75%_40%)]" />
                Exclusive offer window
              </span>
              <span className="font-num text-xs font-semibold text-[hsl(32_70%_28%)]">
                {formatCountdown(offerMsLeft)} left
              </span>
            </div>
            <p className="mt-1 text-xs text-[hsl(222_30%_32%)]">
              Offered first to{" "}
              {p.pendingOffers
                .map((o) => `${o.receiverName} (${o.offeredPlates} plates)`)
                .join(", ")}
              . Opens to all receivers after 10 min or if declined.
            </p>
            <button
              type="button"
              data-testid={`button-skip-wait-${p.id}`}
              disabled={skipWait.isPending}
              onClick={() =>
                skipWait.mutate(
                  { id: p.id },
                  {
                    onSuccess: () => {
                      done();
                      toast({
                        title: "Opened to all receivers",
                        description:
                          "Skipped the 10-minute exclusive wait for demo.",
                      });
                    },
                    onError: (e) =>
                      toast({
                        title: "Could not skip wait",
                        description: errMsg(e),
                        variant: "destructive",
                      }),
                  },
                )
              }
              className="tap mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-navy px-3 py-1.5 text-xs font-semibold text-gold disabled:opacity-50"
            >
              <FastForward className="h-3.5 w-3.5" />
              Skip 10-min wait (demo)
            </button>
          </div>
        )}

        {p.openToAllAt &&
          !isOpenTable &&
          (p.status === "available" || p.status === "partly_claimed") && (
            <p className="text-xs font-medium text-[hsl(158_45%_28%)]">
              Open to all nearby receivers
            </p>
          )}

        {isActiveWithPlates && !p.openTableAt && (
          <div className="rounded-2xl border border-border bg-muted/50 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                Community open table
              </p>
              <p className="text-xs text-muted-foreground">
                {inLast20Min
                  ? "Last 20 min — let neighbors walk in for unclaimed plates."
                  : "Available in the last 20 min, or open early for demos."}
              </p>
            </div>
            {inLast20Min ? (
              <button
                type="button"
                data-testid={`button-open-community-${p.id}`}
                disabled={openCommunity.isPending}
                onClick={() =>
                  openCommunity.mutate(
                    { id: p.id },
                    {
                      onSuccess: () => {
                        done();
                        toast({
                          title: "Open table is live",
                          description: "Unclaimed plates now appear on /open-tables.",
                        });
                      },
                      onError: (e) =>
                        toast({
                          title: "Could not open table",
                          description: errMsg(e),
                          variant: "destructive",
                        }),
                    },
                  )
                }
                className="tap shrink-0 rounded-xl bg-gold px-3 py-2 text-xs font-bold text-[hsl(222_55%_13%)] disabled:opacity-50"
              >
                Open to the community
              </button>
            ) : (
              <button
                type="button"
                data-testid={`button-open-demo-${p.id}`}
                disabled={openCommunity.isPending}
                onClick={() =>
                  openCommunity.mutate(
                    { id: p.id },
                    {
                      onSuccess: () => {
                        done();
                        toast({
                          title: "Open table is live",
                          description: "Unclaimed plates now appear on /open-tables.",
                        });
                      },
                      onError: (e) =>
                        toast({
                          title: "Could not open table",
                          description: errMsg(e),
                          variant: "destructive",
                        }),
                    },
                  )
                }
                className="tap shrink-0 text-xs font-semibold text-[hsl(36_75%_38%)] underline underline-offset-4 disabled:opacity-50"
              >
                Open now (demo)
              </button>
            )}
          </div>
        )}

        {isOpenTable && (
          <div
            data-testid={`open-table-controls-${p.id}`}
            className="rounded-2xl border border-[hsl(40_70%_70%)] bg-[hsl(42_85%_94%)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[hsl(222_55%_14%)]">
                <Heart className="h-3.5 w-3.5 text-[hsl(36_75%_40%)]" />
                Live on Open tables
              </span>
              <Link
                href="/open-tables"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[hsl(222_55%_22%)] underline underline-offset-4"
              >
                View public page
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>

            <div
              data-testid={`host-on-my-way-${p.id}`}
              className="flex items-center justify-between rounded-xl bg-[hsl(40_45%_98%)] px-3 py-2 text-xs font-semibold text-[hsl(222_55%_16%)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-[hsl(36_75%_40%)]" />
                {p.onMyWayCount === 0
                  ? "No one on their way yet"
                  : p.onMyWayCount === 1
                    ? "1 person on their way"
                    : `${p.onMyWayCount} people on their way`}
              </span>
              <span className="text-[11px] font-medium text-muted-foreground">
                updates live
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[hsl(222_30%_32%)]">
                Tap availability status:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid={`button-status-plenty-${p.id}`}
                  disabled={adjustTable.isPending}
                  onClick={() =>
                    adjustTable.mutate(
                      { id: p.id, data: { status: "plenty" } },
                      { onSuccess: () => done() },
                    )
                  }
                  className={`tap min-h-10 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                    p.openTableStatus === "plenty"
                      ? "bg-[hsl(158_45%_30%)] text-white ring-2 ring-[hsl(158_45%_30%)] ring-offset-1"
                      : "bg-[hsl(158_40%_90%)] text-[hsl(158_45%_24%)]"
                  }`}
                >
                  Plenty
                </button>
                <button
                  type="button"
                  data-testid={`button-status-running-low-${p.id}`}
                  disabled={adjustTable.isPending}
                  onClick={() =>
                    adjustTable.mutate(
                      { id: p.id, data: { status: "running_low" } },
                      { onSuccess: () => done() },
                    )
                  }
                  className={`tap min-h-10 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                    p.openTableStatus === "running_low"
                      ? "bg-[hsl(36_85%_44%)] text-white ring-2 ring-[hsl(36_85%_44%)] ring-offset-1"
                      : "bg-[hsl(42_85%_86%)] text-[hsl(32_75%_26%)]"
                  }`}
                >
                  Running low
                </button>
                <button
                  type="button"
                  data-testid={`button-status-almost-gone-${p.id}`}
                  disabled={adjustTable.isPending}
                  onClick={() =>
                    adjustTable.mutate(
                      { id: p.id, data: { status: "almost_gone" } },
                      { onSuccess: () => done() },
                    )
                  }
                  className={`tap min-h-10 rounded-xl px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                    p.openTableStatus === "almost_gone"
                      ? "bg-[hsl(4_65%_44%)] text-white ring-2 ring-[hsl(4_65%_44%)] ring-offset-1"
                      : "bg-[hsl(4_60%_92%)] text-[hsl(4_60%_36%)]"
                  }`}
                >
                  Almost gone
                </button>
                <button
                  type="button"
                  data-testid={`button-open-all-gone-${p.id}`}
                  disabled={adjustTable.isPending}
                  onClick={() =>
                    adjustTable.mutate(
                      { id: p.id, data: { status: "all_gone", allGone: true } },
                      {
                        onSuccess: () => {
                          done();
                          toast({
                            title: "Marked all gone",
                            description:
                              "Removed from the public open tables page and reset the on-my-way count.",
                          });
                        },
                      },
                    )
                  }
                  className="tap min-h-10 rounded-xl bg-navy px-3 text-xs font-bold text-gold disabled:opacity-50"
                >
                  All gone
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[hsl(40_55%_80%)] pt-2.5">
              <span className="text-[11px] font-medium text-[hsl(222_30%_34%)]">
                Optional count:
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid={`button-open-minus-1-${p.id}`}
                  disabled={adjustTable.isPending}
                  onClick={() =>
                    adjustTable.mutate(
                      { id: p.id, data: { decrement: 1 } },
                      { onSuccess: () => done() },
                    )
                  }
                  className="tap min-h-8 rounded-lg border border-input bg-[hsl(40_45%_98%)] px-3 font-num text-xs font-bold text-foreground disabled:opacity-50"
                >
                  –1
                </button>
                <button
                  type="button"
                  data-testid={`button-open-minus-5-${p.id}`}
                  disabled={adjustTable.isPending}
                  onClick={() =>
                    adjustTable.mutate(
                      { id: p.id, data: { decrement: 5 } },
                      { onSuccess: () => done() },
                    )
                  }
                  className="tap min-h-8 rounded-lg border border-input bg-[hsl(40_45%_98%)] px-3 font-num text-xs font-bold text-foreground disabled:opacity-50"
                >
                  –5
                </button>
              </div>
            </div>

            <div className="border-t border-[hsl(40_55%_80%)] pt-2.5">
              <OpenTableShareActions
                compact
                postId={p.id}
                dishName={p.dishName}
                hostName={user?.organizationName ?? "Community host"}
                address={user?.address ?? ""}
                pickupDeadline={p.pickupDeadline}
              />
            </div>
          </div>
        )}

        {p.claims.length > 0 && (
          <div
            data-testid={`claims-list-${p.id}`}
            className="rounded-2xl bg-muted/70 p-3.5 space-y-2"
          >
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Users className="h-3.5 w-3.5" />
              Claims ({p.claims.length})
            </p>
            <ul className="space-y-2">
              {p.claims.map((c) => (
                <HostClaimRow
                  key={c.id}
                  c={c}
                  isNew={highlightedClaimIds.has(c.id)}
                  onConfirmed={done}
                />
              ))}
            </ul>
          </div>
        )}

        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <SIcon className="h-4 w-4" />
          {STORAGE_LABELS[p.storageMethod]} · cooked {fmtTime(p.cookedAt)}
        </p>

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button
            data-testid={`button-expired-${p.id}`}
            disabled={upd.isPending || p.status === "expired" || p.status === "picked_up"}
            onClick={() => setStatus("expired")}
            className="tap flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-input text-sm font-semibold disabled:opacity-50"
          >
            <TimerOff className="h-4 w-4" />
            Mark expired
          </button>
          <button
            data-testid={`button-delete-${p.id}`}
            disabled={del.isPending}
            aria-label="Delete post"
            onClick={() => {
              if (confirm(`Delete "${p.dishName}"?`))
                del.mutate(
                  { id: p.id },
                  {
                    onSuccess: () => {
                      done();
                      toast({ title: "Post deleted" });
                    },
                    onError: (e) =>
                      toast({
                        title: "Couldn't delete",
                        description: errMsg(e),
                        variant: "destructive",
                      }),
                  },
                );
            }}
            className="tap grid min-h-11 w-11 place-items-center rounded-xl text-destructive hover:bg-[hsl(4_60%_95%)]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

function PastRow({ p }: { p: FoodPost }) {
  const [, nav] = useLocation();
  return (
    <li
      data-testid={`row-past-${p.id}`}
      className="card-warm flex items-center gap-3 p-3"
    >
      {p.photoDataUrl ? (
        <img
          src={p.photoDataUrl}
          alt=""
          className="h-14 w-14 rounded-xl object-cover"
        />
      ) : (
        <span className="grid h-14 w-14 place-items-center rounded-xl bg-muted">
          <UtensilsCrossed className="h-5 w-5 text-muted-foreground" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-semibold">{p.dishName}</p>
          {p.isSample && (
            <span
              data-testid={`badge-sample-${p.id}`}
              className="rounded-full bg-[hsl(42_85%_88%)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[hsl(32_70%_28%)]"
            >
              sample
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {EVENT_LABELS[p.eventType]} · {fmtDate(p.pickupDeadline)} ·{" "}
          {p.totalPlates} plates
        </p>
      </div>
      <button
        data-testid={`button-post-again-${p.id}`}
        onClick={() => nav(`/post?fromPostId=${p.id}`)}
        className="tap flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-gold px-3.5 text-sm font-semibold text-[hsl(222_55%_13%)]"
      >
        <RotateCcw className="h-4 w-4" />
        Post again
      </button>
    </li>
  );
}

export default function Tonight() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data, isLoading, isError, refetch } = useListMyHostPosts({
    query: {
      refetchInterval: 5000,
      refetchIntervalInBackground: true,
      staleTime: 0,
    },
  });

  const seenClaimIds = useRef<Set<number> | null>(null);
  const [highlightedClaimIds, setHighlightedClaimIds] = useState<Set<number>>(
    () => new Set(),
  );

  useEffect(() => {
    if (!data) return;
    const allClaims = data.tonightPosts.flatMap((p) => p.claims ?? []);
    if (seenClaimIds.current === null) {
      seenClaimIds.current = new Set(allClaims.map((c) => c.id));
      return;
    }

    const newlyArrived = allClaims.filter((c) => !seenClaimIds.current!.has(c.id));
    if (newlyArrived.length === 0) return;

    for (const c of newlyArrived) {
      seenClaimIds.current.add(c.id);
      toast({
        title: `${c.receiverName} claimed ${c.platesClaimed} plates`,
        description: "Confirm their 4-digit code at pickup.",
      });
    }

    const newIds = newlyArrived.map((c) => c.id);
    setHighlightedClaimIds((prev) => {
      const next = new Set(prev);
      newIds.forEach((id) => next.add(id));
      return next;
    });

    const timeout = setTimeout(() => {
      setHighlightedClaimIds((prev) => {
        const next = new Set(prev);
        newIds.forEach((id) => next.delete(id));
        return next;
      });
    }, 8000);

    return () => clearTimeout(timeout);
  }, [data, toast]);

  if (isLoading)
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        {[0, 1].map((i) => (
          <div key={i} className="h-64 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );

  if (isError || !data)
    return (
      <div className="card-warm p-6 text-center">
        <p className="font-display text-xl">Couldn't load tonight's posts.</p>
        <button
          data-testid="button-retry"
          onClick={() => refetch()}
          className="tap btn-navy mt-4 inline-flex items-center gap-2 px-5"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );

  const s = data.summary;
  return (
    <div className="space-y-8">
      <section className="night-sky relative overflow-hidden rounded-3xl p-5 text-[hsl(40_45%_95%)] rise">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(40_60%_70%)]">
          Tonight · live updates
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div>
            <p
              data-testid="text-active-count"
              className="font-num text-3xl font-semibold text-gold"
            >
              {s.activeCount}
            </p>
            <p className="text-xs text-[hsl(40_25%_78%)]">active posts</p>
          </div>
          <div>
            <p
              data-testid="text-plates-left"
              className="font-num text-3xl font-semibold"
            >
              {s.tonightPlatesLeft}
            </p>
            <p className="text-xs text-[hsl(40_25%_78%)]">plates left</p>
          </div>
          <div>
            <p className="font-num text-3xl font-semibold">
              {s.tonightPlatesTotal}
            </p>
            <p className="text-xs text-[hsl(40_25%_78%)]">plates posted</p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold">
            Tonight's posts
          </h2>
          <Link
            href="/post"
            data-testid="link-new-post"
            className="tap inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gold px-4 text-sm font-semibold text-[hsl(222_55%_13%)]"
          >
            <Plus className="h-4 w-4" />
            Post food
          </Link>
        </div>
        {data.tonightPosts.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[hsl(36_30%_80%)] p-8 text-center">
            <svg viewBox="0 0 64 64" className="mx-auto h-14 w-14">
              <path
                d="M40 8a24 24 0 1 0 16 40A19 19 0 0 1 40 8Z"
                fill="hsl(40 80% 55%)"
                opacity=".85"
              />
            </svg>
            <p className="font-display mt-3 text-xl">
              No food posted tonight yet.
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              When iftar winds down, post what's left. It takes under 30
              seconds.
            </p>
            <Link
              href="/post"
              data-testid="link-empty-post"
              className="tap btn-navy mt-5 inline-flex items-center gap-2 px-6"
            >
              <Plus className="h-4 w-4" />
              Post leftovers
            </Link>
          </div>
        ) : (
          data.tonightPosts.map((p, i) => (
            <TonightCard
              key={p.id}
              p={p}
              i={i}
              highlightedClaimIds={highlightedClaimIds}
            />
          ))
        )}
      </section>

      {data.pastPosts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-semibold">Past posts</h2>
          <p className="text-sm text-muted-foreground">
            Same dish again? One tap brings back everything but the times and
            quantity.
          </p>
          <ul className="space-y-3">
            {data.pastPosts.map((p) => (
              <PastRow key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-3">
        <ImpactCounter compact />
        <ShareImpactButton hostName={user?.organizationName ?? "Our community"} />
      </div>
    </div>
  );
}
