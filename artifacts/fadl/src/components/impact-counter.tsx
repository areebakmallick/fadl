import { Building2, Heart, Leaf, UtensilsCrossed } from "lucide-react";
import { useGetImpactStats } from "@workspace/api-client-react";

export function ImpactCounter({ compact = false }: { compact?: boolean }) {
  const { data, isLoading } = useGetImpactStats({
    query: { refetchInterval: 15000 },
  });

  if (isLoading) {
    return (
      <div className="h-36 animate-pulse rounded-3xl bg-muted" />
    );
  }

  if (!data) return null;

  const stats = [
    {
      label: "Plates rescued",
      value: data.platesRescued.toLocaleString(),
      icon: UtensilsCrossed,
      testId: "impact-plates-rescued",
    },
    {
      label: "Organizations served",
      value: data.organizationsServed.toLocaleString(),
      icon: Building2,
      testId: "impact-orgs-served",
    },
    {
      label: "Open tables shared",
      value: data.openTablesShared.toLocaleString(),
      icon: Heart,
      testId: "impact-open-tables",
    },
    {
      label: "Meals kept from landfill",
      value: data.estimatedMealsSaved.toLocaleString(),
      icon: Leaf,
      testId: "impact-meals-saved",
    },
  ];

  return (
    <section
      data-testid="card-impact-counter"
      className={`card-warm ${compact ? "p-4" : "p-5"} space-y-3.5 rise`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Community impact
        </p>
        {data.includesSampleData && (
          <span
            data-testid="badge-impact-sample"
            className="rounded-full bg-[hsl(42_85%_88%)] px-2.5 py-0.5 text-[10px] font-bold text-[hsl(32_75%_26%)]"
          >
            Including sample data
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {stats.map(({ label, value, icon: Icon, testId }) => (
          <div
            key={label}
            className="rounded-2xl bg-[hsl(40_40%_95%)] p-3.5 space-y-1"
          >
            <div className="flex items-center justify-between">
              <span
                data-testid={testId}
                className="font-num text-2xl font-bold text-[hsl(222_55%_14%)]"
              >
                {value}
              </span>
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-navy text-gold">
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="text-xs font-medium leading-tight text-muted-foreground">
              {label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
