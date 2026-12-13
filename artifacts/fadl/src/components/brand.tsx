import { Link } from "wouter";
import { Clock, BadgeCheck } from "lucide-react";
import { useNow, formatCountdown, fmtTime, STATUS_META } from "@/lib/fadl";
import type { PostStatus } from "@workspace/api-client-react";

export function Crescent({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M15.5 2.8A9.5 9.5 0 1 0 21.2 17 7.6 7.6 0 0 1 15.5 2.8Z" fill="hsl(40 80% 55%)" />
      <circle cx="18.6" cy="6.4" r="1.1" fill="hsl(42 85% 80%)" />
    </svg>
  );
}

export function Wordmark({ light = false, size = "md", href = "/" }: { light?: boolean; size?: "md" | "lg"; href?: string }) {
  return (
    <Link href={href} data-testid="link-home" className="inline-flex items-center gap-1.5">
      <Crescent className={size === "lg" ? "h-9 w-9" : "h-6 w-6"} />
      <span className={`font-display font-semibold ${size === "lg" ? "text-5xl" : "text-2xl"} ${light ? "text-[hsl(40_45%_95%)]" : "text-foreground"}`}>Fadl</span>
    </Link>
  );
}

export function StatusBadge({ status }: { status: PostStatus }) {
  const m = STATUS_META[status];
  return <span data-testid={`status-${status}`} className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${m.cls}`}>{m.label}</span>;
}

export function Countdown({ deadline, testId }: { deadline: string; testId?: string }) {
  const now = useNow();
  const ms = new Date(deadline).getTime() - now;
  const urgent = ms > 0 && ms < 15 * 60 * 1000;
  return (
    <div data-testid={testId} className={`flex items-center gap-2 rounded-xl px-3 py-2 ${ms <= 0 ? "bg-muted text-muted-foreground" : urgent ? "bg-[hsl(4_60%_94%)] text-[hsl(4_60%_38%)]" : "bg-[hsl(42_85%_92%)] text-[hsl(222_55%_16%)]"}`}>
      <Clock className="h-4 w-4 shrink-0" />
      <span className="font-num text-base font-semibold">{ms <= 0 ? "Closed" : formatCountdown(ms)}</span>
      <span className="text-xs opacity-75">pickup by {fmtTime(deadline)}</span>
    </div>
  );
}

export function VerifiedBadge() {
  return (
    <span data-testid="badge-verified" className="inline-flex items-center gap-1 rounded-full bg-[hsl(42_85%_88%)] px-2.5 py-1 text-xs font-semibold text-[hsl(222_55%_16%)]">
      <BadgeCheck className="h-4 w-4 text-[hsl(36_75%_42%)]" /> Verified
    </span>
  );
}

export function Stars() {
  const pts = [[8, 14], [22, 40], [70, 12], [86, 30], [55, 22], [40, 8], [92, 60], [14, 62]];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {pts.map(([x, y], i) => <span key={i} className="star" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.4}s` }} />)}
    </div>
  );
}
