import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Heart,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  useCreateNightlyWasteLog,
  useGetHostWasteInsights,
  useUpdateCostPerPlate,
  getGetHostWasteInsightsQueryKey,
  type EventType,
} from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { EVENT_LABELS, errMsg } from "@/lib/fadl";

function todayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function shortDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  return dt.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default function Insights() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading, isError, refetch } = useGetHostWasteInsights({
    query: { staleTime: 0 },
  });
  const createLog = useCreateNightlyWasteLog();
  const updateCost = useUpdateCostPerPlate();

  const [formOpen, setFormOpen] = useState(false);
  const [eventDate, setEventDate] = useState(todayYmd);
  const [eventType, setEventType] = useState<EventType>("iftar");
  const [platesCooked, setPlatesCooked] = useState("240");
  const [platesServed, setPlatesServed] = useState("200");
  const [platesLeftover, setPlatesLeftover] = useState("0");
  const [prefilledOnce, setPrefilledOnce] = useState(false);

  const [costInput, setCostInput] = useState("8");

  useEffect(() => {
    if (!data) return;
    setCostInput(String(data.costPerPlateCad));
    if (!prefilledOnce) {
      setPlatesLeftover(String(data.todayPrefillLeftover));
      if (data.todayPrefillLeftover > 0) {
        setPlatesCooked(String(200 + data.todayPrefillLeftover));
      }
      setPrefilledOnce(true);
    }
  }, [data, prefilledOnce]);

  function handleSaveLog(e: React.FormEvent) {
    e.preventDefault();
    const cooked = Math.max(1, Number(platesCooked) || 0);
    const served = Math.max(0, Number(platesServed) || 0);
    const leftover = Math.max(0, Number(platesLeftover) || 0);

    createLog.mutate(
      {
        data: {
          eventDate,
          eventType,
          platesCooked: cooked,
          platesServed: served,
          platesLeftover: leftover,
          notes: null,
        },
      },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetHostWasteInsightsQueryKey() });
          setFormOpen(false);
          toast({
            title: "Nightly log saved",
            description: `${cooked} cooked · ${served} served · ${leftover} left over.`,
          });
        },
        onError: (err) =>
          toast({
            title: "Could not save log",
            description: errMsg(err),
            variant: "destructive",
          }),
      },
    );
  }

  function handleSaveCost() {
    const parsed = Number(costInput);
    if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 200) {
      setCostInput(String(data?.costPerPlateCad ?? 8));
      return;
    }
    if (parsed === data?.costPerPlateCad) return;
    updateCost.mutate(
      { data: { costPerPlateCad: parsed } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetHostWasteInsightsQueryKey() });
          toast({ title: `Cost per plate set to $${parsed} CAD` });
        },
        onError: (err) =>
          toast({
            title: "Could not update cost",
            description: errMsg(err),
            variant: "destructive",
          }),
      },
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-3xl bg-muted" />
        <div className="h-64 animate-pulse rounded-3xl bg-muted" />
        <div className="h-44 animate-pulse rounded-3xl bg-muted" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="card-warm p-6 text-center">
        <p className="font-display text-xl">Couldn't load waste insights.</p>
        <button
          onClick={() => refetch()}
          className="tap btn-navy mt-4 inline-flex items-center gap-2 px-5"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  const chartData = data.logs.map((l) => ({
    date: shortDate(l.eventDate),
    Cooked: l.platesCooked,
    Served: l.platesServed,
    Leftover: l.platesLeftover,
  }));

  const dest = data.destinations;
  const orgPct = dest.totalLeftover
    ? Math.round((dest.rescuedByOrgs / dest.totalLeftover) * 100)
    : 0;
  const openPct = dest.totalLeftover
    ? Math.round((dest.rescuedByOpenTable / dest.totalLeftover) * 100)
    : 0;
  const wastePct = dest.totalLeftover
    ? Math.max(0, 100 - orgPct - openPct)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 rise">
        <div>
          <h1 className="font-display text-3xl font-semibold">
            Waste insights
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track cooking patterns so less goes to waste next week.
          </p>
        </div>
        {data.hasSampleData && (
          <span
            data-testid="badge-sample-insights"
            className="shrink-0 rounded-full bg-[hsl(42_85%_88%)] px-3 py-1 text-[11px] font-bold text-[hsl(32_75%_26%)]"
          >
            Sample data for demo
          </span>
        )}
      </div>

      {/* 15-second Nightly Log */}
      <section
        data-testid="card-nightly-log"
        className="card-warm overflow-hidden p-4 space-y-4"
      >
        <button
          type="button"
          data-testid="button-toggle-nightly-log"
          onClick={() => setFormOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gold text-[hsl(222_55%_13%)]">
              <Plus className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-foreground">
                Log tonight's event
              </p>
              <p className="text-xs text-muted-foreground">
                15-second check-in ·{" "}
                {data.todayPrefillLeftover > 0
                  ? `${data.todayPrefillLeftover} leftover plates prefilled from Fadl`
                  : "date, cooked, served, left over"}
              </p>
            </div>
          </div>
          {formOpen ? (
            <ChevronUp className="h-5 w-5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-5 w-5 text-muted-foreground" />
          )}
        </button>

        {formOpen && (
          <form
            onSubmit={handleSaveLog}
            className="space-y-4 border-t border-border pt-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold">
                <span className="text-muted-foreground">Date</span>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  data-testid="input-log-date"
                  className="field mt-1 min-h-11 text-sm"
                />
              </label>
              <label className="block text-xs font-semibold">
                <span className="text-muted-foreground">Event type</span>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as EventType)}
                  data-testid="select-log-event-type"
                  className="field mt-1 min-h-11 text-sm"
                >
                  {Object.entries(EVENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block text-xs font-semibold">
                <span className="text-muted-foreground">Plates cooked</span>
                <input
                  type="number"
                  min={1}
                  required
                  inputMode="numeric"
                  value={platesCooked}
                  onChange={(e) => setPlatesCooked(e.target.value)}
                  data-testid="input-log-cooked"
                  className="field font-num mt-1 min-h-11 text-base font-bold"
                />
              </label>
              <label className="block text-xs font-semibold">
                <span className="text-muted-foreground">Approx. served</span>
                <input
                  type="number"
                  min={0}
                  required
                  inputMode="numeric"
                  value={platesServed}
                  onChange={(e) => setPlatesServed(e.target.value)}
                  data-testid="input-log-served"
                  className="field font-num mt-1 min-h-11 text-base font-bold"
                />
              </label>
              <label className="block text-xs font-semibold">
                <span className="text-muted-foreground">Left over</span>
                <input
                  type="number"
                  min={0}
                  required
                  inputMode="numeric"
                  value={platesLeftover}
                  onChange={(e) => setPlatesLeftover(e.target.value)}
                  data-testid="input-log-leftover"
                  className="field font-num mt-1 min-h-11 text-base font-bold"
                />
              </label>
            </div>

            {data.todayPrefillLeftover > 0 && (
              <p className="text-xs text-[hsl(158_45%_28%)]">
                Prefilled left over with {data.todayPrefillLeftover} plates from
                tonight's Fadl posts. Adjust if needed.
              </p>
            )}

            <button
              type="submit"
              data-testid="button-save-nightly-log"
              disabled={createLog.isPending}
              className="tap btn-navy flex w-full min-h-12 items-center justify-center gap-2 text-sm"
            >
              {createLog.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4 text-gold" />
              )}
              Save nightly log
            </button>
          </form>
        )}
      </section>

      {/* Suggestion Card + Editable Cost per Plate */}
      {data.suggestion && (
        <section
          data-testid="card-cooking-suggestion"
          className="night-sky rounded-3xl p-5 text-[hsl(40_45%_95%)] space-y-4 rise"
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-gold">
            <Sparkles className="h-4 w-4" />
            Next week's suggestion
          </div>
          <p
            data-testid="text-suggestion-message"
            className="font-display text-xl font-semibold leading-snug"
          >
            {data.suggestion.message}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[hsl(222_45%_22%)] px-3.5 py-2.5 text-xs">
            <label
              htmlFor="cost-per-plate-input"
              className="flex items-center gap-1.5 font-medium text-[hsl(40_30%_84%)]"
            >
              <DollarSign className="h-3.5 w-3.5 text-gold" />
              Cost per plate (CAD)
            </label>
            <div className="flex items-center gap-2">
              <span className="font-num font-bold text-gold">$</span>
              <input
                id="cost-per-plate-input"
                type="number"
                step="0.5"
                min={0.5}
                max={200}
                inputMode="decimal"
                value={costInput}
                onChange={(e) => setCostInput(e.target.value)}
                onBlur={handleSaveCost}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveCost();
                  }
                }}
                data-testid="input-cost-per-plate"
                className="font-num w-16 rounded-lg bg-[hsl(222_55%_14%)] px-2 py-1 text-center text-sm font-bold text-[hsl(40_45%_95%)] ring-1 ring-[hsl(40_80%_55%/.4)]"
              />
              <button
                type="button"
                data-testid="button-save-cost"
                disabled={updateCost.isPending}
                onClick={handleSaveCost}
                className="tap rounded-lg bg-gold px-2.5 py-1 text-xs font-bold text-[hsl(222_55%_13%)] disabled:opacity-50"
              >
                Update
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Chart: Plates cooked vs. served vs. left over by night */}
      <section data-testid="card-nightly-chart" className="card-warm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold">
              Cooked vs. served vs. left over
            </h2>
            <p className="text-xs text-muted-foreground">
              Last {data.logs.length} logged nights
            </p>
          </div>
          <BarChart3 className="h-5 w-5 text-muted-foreground" />
        </div>

        {chartData.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Log your first night above to see your chart.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-3 text-xs font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(222_55%_22%)]" />
                Cooked
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(158_42%_38%)]" />
                Served
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[hsl(40_80%_52%)]" />
                Left over
              </span>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 4, left: -18, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="hsl(38 25% 86%)"
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: "hsl(222 20% 45%)" }}
                    interval="preserveStartEnd"
                    minTickGap={20}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "hsl(222 20% 45%)" }}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid hsl(38 28% 84%)",
                      backgroundColor: "hsl(40 45% 98%)",
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="Cooked"
                    fill="hsl(222 55% 22%)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="Served"
                    fill="hsl(158 42% 38%)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="Leftover"
                    fill="hsl(40 80% 52%)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </section>

      {/* Over-cooking by day of week */}
      {data.dayOfWeek.length > 0 && (
        <section
          data-testid="card-day-of-week"
          className="card-warm p-4 space-y-4"
        >
          <h2 className="font-display text-xl font-semibold">
            Over-cooking by day of week
          </h2>

          <ul className="space-y-1.5 rounded-2xl bg-muted/70 p-3.5 text-sm font-medium text-foreground">
            {data.plainEnglishSummary.map((line, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                <span>{line}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-2.5">
            {data.dayOfWeek.map((d) => {
              const barColor =
                d.overcookPct >= 30
                  ? "bg-[hsl(4_65%_48%)]"
                  : d.overcookPct >= 20
                    ? "bg-[hsl(38_85%_48%)]"
                    : "bg-[hsl(158_42%_38%)]";
              const widthPct = Math.min(100, Math.max(8, d.overcookPct * 2.2));
              return (
                <div key={d.dayIndex} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      {d.dayName}
                    </span>
                    <span className="font-num text-muted-foreground">
                      ~{d.overcookPct}% over ({d.avgCooked} cooked /{" "}
                      {d.avgServed} served)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Where leftovers went */}
      <section
        data-testid="card-leftover-destinations"
        className="card-warm p-4 space-y-4"
      >
        <div>
          <h2 className="font-display text-xl font-semibold">
            Where leftovers went
          </h2>
          <p className="text-xs text-muted-foreground">
            {dest.totalLeftover} total leftover plates across {data.logs.length}{" "}
            nights
          </p>
        </div>

        {dest.totalLeftover > 0 && (
          <div className="flex h-3.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-[hsl(158_45%_34%)]"
              style={{ width: `${orgPct}%` }}
              title={`Rescued by organizations: ${orgPct}%`}
            />
            <div
              className="h-full bg-gold"
              style={{ width: `${openPct}%` }}
              title={`Open table: ${openPct}%`}
            />
            <div
              className="h-full bg-[hsl(4_62%_50%)]"
              style={{ width: `${wastePct}%` }}
              title={`Wasted: ${wastePct}%`}
            />
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-[hsl(158_40%_93%)] p-3 text-[hsl(158_45%_22%)]">
            <Users className="h-4 w-4" />
            <p className="font-num mt-2 text-2xl font-bold">
              {dest.rescuedByOrgs}
            </p>
            <p className="text-[11px] font-semibold leading-tight">
              Organizations ({orgPct}%)
            </p>
          </div>
          <div className="rounded-2xl bg-[hsl(42_85%_90%)] p-3 text-[hsl(32_75%_24%)]">
            <Heart className="h-4 w-4" />
            <p className="font-num mt-2 text-2xl font-bold">
              {dest.rescuedByOpenTable}
            </p>
            <p className="text-[11px] font-semibold leading-tight">
              Open table ({openPct}%)
            </p>
          </div>
          <div className="rounded-2xl bg-[hsl(4_55%_93%)] p-3 text-[hsl(4_60%_34%)]">
            <Trash2 className="h-4 w-4" />
            <p className="font-num mt-2 text-2xl font-bold">{dest.wasted}</p>
            <p className="text-[11px] font-semibold leading-tight">
              Wasted ({wastePct}%)
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
