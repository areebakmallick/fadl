import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { fmtTime } from "@/lib/fadl";

export function getOpenTablesUrl(): string {
  if (typeof window === "undefined") return "/open-tables";
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${window.location.origin}${base}/open-tables`;
}

export function buildWhatsAppShareUrl(params: {
  dishName: string;
  hostName: string;
  address: string;
  pickupDeadline: string;
}): string {
  const link = getOpenTablesUrl();
  const deadlineTime = fmtTime(params.pickupDeadline);
  const text = `Free ${params.dishName} at ${params.hostName}, ${params.address} until ${deadlineTime}. No questions asked, just come by: ${link}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function OpenTableShareActions({
  postId,
  dishName,
  hostName,
  address,
  pickupDeadline,
  compact = false,
}: {
  postId: number;
  dishName: string;
  hostName: string;
  address: string;
  pickupDeadline: string;
  compact?: boolean;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const whatsappUrl = buildWhatsAppShareUrl({
    dishName,
    hostName,
    address,
    pickupDeadline,
  });

  async function handleCopyLink() {
    const url = getOpenTablesUrl();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const el = document.createElement("textarea");
        el.value = url;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      toast({ title: "Open tables link copied" });
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Could not copy link",
        description: url,
        variant: "destructive",
      });
    }
  }

  return (
    <div className="grid grid-cols-[1.35fr_1fr] gap-2">
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`link-share-whatsapp-${postId}`}
        className={`tap inline-flex items-center justify-center gap-1.5 rounded-xl bg-[hsl(142_64%_34%)] px-2.5 font-semibold text-white whitespace-nowrap transition-opacity hover:opacity-95 ${
          compact ? "min-h-10 text-xs" : "min-h-11 text-xs sm:text-sm"
        }`}
      >
        <MessageCircle className="h-4 w-4 shrink-0" />
        <span>Share on WhatsApp</span>
      </a>
      <button
        type="button"
        data-testid={`button-copy-link-${postId}`}
        onClick={() => void handleCopyLink()}
        className={`tap inline-flex items-center justify-center gap-1.5 rounded-xl border border-input bg-[hsl(40_45%_98%)] px-2.5 font-semibold text-foreground whitespace-nowrap transition-colors ${
          compact ? "min-h-10 text-xs" : "min-h-11 text-xs sm:text-sm"
        }`}
      >
        {copied ? (
          <>
            <Check className="h-4 w-4 shrink-0 text-[hsl(158_45%_30%)]" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-4 w-4 shrink-0" />
            <span>Copy link</span>
          </>
        )}
      </button>
    </div>
  );
}
