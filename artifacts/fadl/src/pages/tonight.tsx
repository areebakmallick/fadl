import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Check, TimerOff, Trash2, RotateCcw, Flame, Snowflake, Thermometer, RefreshCw, UtensilsCrossed } from "lucide-react";
import { useListMyHostPosts, useUpdateFoodPostStatus, useDeleteFoodPost, getListMyHostPostsQueryKey } from "@workspace/api-client-react";
import type { FoodPost, PostStatus } from "@workspace/api-client-react";
import { StatusBadge, Countdown } from "@/components/brand";
import { useToast } from "@/hooks/use-toast";
import { EVENT_LABELS, STORAGE_LABELS, fmtDate, fmtTime, errMsg } from "@/lib/fadl";

export const STORAGE_ICON = { kept_hot: Flame, refrigerated: Snowflake, room_temperature: Thermometer } as const;

function TonightCard({ p, i }: { p: FoodPost; i: number }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const upd = useUpdateFoodPostStatus();
  const del = useDeleteFoodPost();
  const done = () => qc.invalidateQueries({ queryKey: getListMyHostPostsQueryKey() });
  const setStatus = (status: PostStatus) => upd.mutate({ id: p.id, data: { status } }, {
    onSuccess: () => { done(); toast({ title: status === "picked_up" ? "Marked picked up. Jazakallah khair." : "Marked expired" }); },
    onError: (e) => toast({ title: "Couldn't update", description: errMsg(e), variant: "destructive" }),
  });
  const SIcon = STORAGE_ICON[p.storageMethod];
  const pct = p.totalPlates ? (p.platesRemaining / p.totalPlates) * 100 : 0;
  return (
    <article data-testid={`card-post-${p.id}`} className="card-warm overflow-hidden rise" style={{ animationDelay: `${i * 0.06}s` }}>
      {p.photoDataUrl && <img src={p.photoDataUrl} alt={p.dishName} className="h-40 w-full object-cover" />}
      <div className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{EVENT_LABELS[p.eventType]}</p>
            <h3 className="font-display text-2xl font-semibold leading-tight">{p.dishName}</h3>
          </div>
          <StatusBadge status={p.status} />
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Plates left</span>
            <span data-testid={`text-plates-${p.id}`} className="font-num text-lg font-semibold">{p.platesRemaining}<span className="text-muted-foreground"> / {p.totalPlates}</span></span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full origin-left rounded-full bg-gold transition-transform duration-700" style={{ transform: `scaleX(${pct / 100})` }} /></div>
        </div>
        <Countdown deadline={p.pickupDeadline} testId={`countdown-${p.id}`} />
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><SIcon className="h-4 w-4" />{STORAGE_LABELS[p.storageMethod]} · cooked {fmtTime(p.cookedAt)}</p>
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
          <button data-testid={`button-picked-up-${p.id}`} disabled={upd.isPending} onClick={() => setStatus("picked_up")} className="tap flex min-h-12 items-center justify-center gap-1.5 rounded-xl bg-navy text-sm font-semibold text-[hsl(40_45%_95%)] disabled:opacity-50"><Check className="h-4 w-4" />Picked up</button>
          <button data-testid={`button-expired-${p.id}`} disabled={upd.isPending} onClick={() => setStatus("expired")} className="tap flex min-h-12 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-input text-sm font-semibold disabled:opacity-50"><TimerOff className="h-4 w-4" />Expired</button>
          <button data-testid={`button-delete-${p.id}`} disabled={del.isPending} aria-label="Delete post"
            onClick={() => { if (confirm(`Delete "${p.dishName}"?`)) del.mutate({ id: p.id }, { onSuccess: () => { done(); toast({ title: "Post deleted" }); }, onError: (e) => toast({ title: "Couldn't delete", description: errMsg(e), variant: "destructive" }) }); }}
            className="tap grid min-h-12 w-12 place-items-center rounded-xl text-destructive hover:bg-[hsl(4_60%_95%)]"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
    </article>
  );
}

function PastRow({ p }: { p: FoodPost }) {
  const [, nav] = useLocation();
  return (
    <li data-testid={`row-past-${p.id}`} className="card-warm flex items-center gap-3 p-3">
      {p.photoDataUrl ? <img src={p.photoDataUrl} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="grid h-14 w-14 place-items-center rounded-xl bg-muted"><UtensilsCrossed className="h-5 w-5 text-muted-foreground" /></span>}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-semibold">{p.dishName}</p>
          {p.isSample && <span data-testid={`badge-sample-${p.id}`} className="rounded-full bg-[hsl(42_85%_88%)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[hsl(32_70%_28%)]">sample</span>}
        </div>
        <p className="text-xs text-muted-foreground">{EVENT_LABELS[p.eventType]} · {fmtDate(p.pickupDeadline)} · {p.totalPlates} plates</p>
      </div>
      <button data-testid={`button-post-again-${p.id}`} onClick={() => nav(`/post?fromPostId=${p.id}`)} className="tap flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-gold px-3.5 text-sm font-semibold text-[hsl(222_55%_13%)]"><RotateCcw className="h-4 w-4" />Post again</button>
    </li>
  );
}

export default function Tonight() {
  const { data, isLoading, isError, refetch } = useListMyHostPosts();
  if (isLoading) return <div className="space-y-4"><div className="h-24 animate-pulse rounded-2xl bg-muted" />{[0, 1].map((i) => <div key={i} className="h-64 animate-pulse rounded-2xl bg-muted" />)}</div>;
  if (isError || !data) return (
    <div className="card-warm p-6 text-center"><p className="font-display text-xl">Couldn't load tonight's posts.</p>
      <button data-testid="button-retry" onClick={() => refetch()} className="tap btn-navy mt-4 inline-flex items-center gap-2 px-5"><RefreshCw className="h-4 w-4" />Try again</button></div>
  );
  const s = data.summary;
  return (
    <div className="space-y-8">
      <section className="night-sky relative overflow-hidden rounded-3xl p-5 text-[hsl(40_45%_95%)] rise">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[hsl(40_60%_70%)]">Tonight</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div><p data-testid="text-active-count" className="font-num text-3xl font-semibold text-gold">{s.activeCount}</p><p className="text-xs text-[hsl(40_25%_78%)]">active posts</p></div>
          <div><p data-testid="text-plates-left" className="font-num text-3xl font-semibold">{s.tonightPlatesLeft}</p><p className="text-xs text-[hsl(40_25%_78%)]">plates left</p></div>
          <div><p className="font-num text-3xl font-semibold">{s.tonightPlatesTotal}</p><p className="text-xs text-[hsl(40_25%_78%)]">plates posted</p></div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold">Tonight's posts</h2>
          <Link href="/post" data-testid="link-new-post" className="tap inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gold px-4 text-sm font-semibold text-[hsl(222_55%_13%)]"><Plus className="h-4 w-4" />Post food</Link>
        </div>
        {data.tonightPosts.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[hsl(36_30%_80%)] p-8 text-center">
            <svg viewBox="0 0 64 64" className="mx-auto h-14 w-14"><path d="M40 8a24 24 0 1 0 16 40A19 19 0 0 1 40 8Z" fill="hsl(40 80% 55%)" opacity=".85" /></svg>
            <p className="font-display mt-3 text-xl">Nothing posted yet tonight.</p>
            <p className="mt-1 text-sm text-muted-foreground">When iftar winds down, post what's left. It takes under 30 seconds.</p>
            <Link href="/post" data-testid="link-empty-post" className="tap btn-navy mt-5 inline-flex items-center gap-2 px-6"><Plus className="h-4 w-4" />Post leftovers</Link>
          </div>
        ) : data.tonightPosts.map((p, i) => <TonightCard key={p.id} p={p} i={i} />)}
      </section>

      {data.pastPosts.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-semibold">Past posts</h2>
          <p className="text-sm text-muted-foreground">Same dish again? One tap brings back everything but the times and quantity.</p>
          <ul className="space-y-3">{data.pastPosts.map((p) => <PastRow key={p.id} p={p} />)}</ul>
        </section>
      )}
    </div>
  );
}
