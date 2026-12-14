import { useEffect, useState } from "react";
import { Download, MessageCircle, Share2 } from "lucide-react";
import { useGetImpactStats } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function getLandingUrl(): string {
  if (typeof window === "undefined") return "/";
  const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${window.location.origin}${base || "/"}`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function renderImpactCardPng(params: {
  hostName: string;
  platesRescued: number;
  organizationsServed: number;
  openTablesShared: number;
  includesSampleData: boolean;
}): string {
  const W = 1080;
  const H = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Deep navy gradient background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#0D1830");
  grad.addColorStop(0.55, "#152548");
  grad.addColorStop(1, "#0B1426");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold radial glow behind top logo
  const glow = ctx.createRadialGradient(W / 2, 190, 20, W / 2, 190, 340);
  glow.addColorStop(0, "rgba(227, 169, 59, 0.16)");
  glow.addColorStop(1, "rgba(227, 169, 59, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle stars
  const stars: [number, number, number][] = [
    [130, 140, 2.5],
    [940, 170, 3],
    [870, 110, 2],
    [210, 260, 2],
    [910, 320, 2.5],
    [160, 880, 2],
    [920, 840, 2.5],
  ];
  ctx.fillStyle = "rgba(247, 232, 196, 0.55)";
  for (const [sx, sy, sr] of stars) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gold border frame
  roundRectPath(ctx, 44, 44, W - 88, H - 88, 36);
  ctx.strokeStyle = "rgba(227, 169, 59, 0.42)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Fadl crescent logo + wordmark centered at top
  const cx = W / 2 - 74;
  const cy = 148;
  ctx.save();
  ctx.fillStyle = "#E3A93B";
  ctx.beginPath();
  ctx.arc(cx, cy, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111F3D";
  ctx.beginPath();
  ctx.arc(cx + 12, cy - 8, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#F8F3E7";
  ctx.font = "600 58px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("Fadl", W / 2 - 26, 150);

  // Small uppercase label
  ctx.fillStyle = "#E3A93B";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("COMMUNITY FOOD RESCUE IMPACT", W / 2, 235);

  // Main headline
  const headline = `${params.hostName} rescued ${params.platesRescued.toLocaleString()} plates this Ramadan with Fadl`;
  ctx.font = "600 56px Georgia, 'Times New Roman', serif";
  ctx.fillStyle = "#F8F3E7";
  const lines = wrapText(ctx, headline, W - 180);
  const lineHeight = 72;
  const startY = 345 - ((lines.length - 2) * lineHeight) / 2;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    // Highlight the plates count in gold if present on this line
    const platesToken = `${params.platesRescued.toLocaleString()} plates`;
    if (line.includes(platesToken)) {
      const [before, after] = line.split(platesToken);
      const totalWidth = ctx.measureText(line).width;
      let cursorX = W / 2 - totalWidth / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = "#F8F3E7";
      ctx.fillText(before, cursorX, y);
      cursorX += ctx.measureText(before).width;
      ctx.fillStyle = "#E3A93B";
      ctx.fillText(platesToken, cursorX, y);
      cursorX += ctx.measureText(platesToken).width;
      ctx.fillStyle = "#F8F3E7";
      ctx.fillText(after, cursorX, y);
    } else {
      ctx.textAlign = "center";
      ctx.fillStyle = "#F8F3E7";
      ctx.fillText(line, W / 2, y);
    }
  });

  // Two stat boxes side by side
  const boxY = 605;
  const boxW = 420;
  const boxH = 210;
  const gap = 36;
  const leftX = W / 2 - boxW - gap / 2;
  const rightX = W / 2 + gap / 2;

  const statBoxes = [
    {
      x: leftX,
      value: params.organizationsServed.toLocaleString(),
      label: "Organizations served",
    },
    {
      x: rightX,
      value: params.openTablesShared.toLocaleString(),
      label: "Open tables shared",
    },
  ];

  for (const box of statBoxes) {
    roundRectPath(ctx, box.x, boxY, boxW, boxH, 28);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(227, 169, 59, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#E3A93B";
    ctx.font = "700 74px system-ui, -apple-system, sans-serif";
    ctx.fillText(box.value, box.x + boxW / 2, boxY + 86);

    ctx.fillStyle = "#D8D2C5";
    ctx.font = "600 26px system-ui, -apple-system, sans-serif";
    ctx.fillText(box.label, box.x + boxW / 2, boxY + 156);
  }

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#F8F3E7";
  ctx.font = "italic 30px Georgia, 'Times New Roman', serif";
  ctx.fillText("Iftar leftovers, rescued tonight.", W / 2, 912);

  if (params.includesSampleData) {
    ctx.fillStyle = "rgba(227, 169, 59, 0.85)";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillText("Including sample data", W / 2, 962);
  }

  return canvas.toDataURL("image/png");
}

export function ShareImpactButton({ hostName }: { hostName: string }) {
  const { data } = useGetImpactStats();
  const [open, setOpen] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>("");

  useEffect(() => {
    if (!open || !data) return;
    const png = renderImpactCardPng({
      hostName,
      platesRescued: data.platesRescued,
      organizationsServed: data.organizationsServed,
      openTablesShared: data.openTablesShared,
      includesSampleData: data.includesSampleData,
    });
    setImageUrl(png);
  }, [open, data, hostName]);

  if (!data) return null;

  const landingUrl = getLandingUrl();
  const whatsappText = `${hostName} rescued ${data.platesRescued.toLocaleString()} plates this Ramadan with Fadl — serving ${data.organizationsServed.toLocaleString()} organizations and sharing ${data.openTablesShared.toLocaleString()} open tables! See how Fadl works: ${landingUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  function handleDownload() {
    if (!imageUrl) return;
    const slug = hostName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const a = document.createElement("a");
    a.href = imageUrl;
    a.download = `fadl-impact-${slug || "ramadan"}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  return (
    <>
      <button
        type="button"
        data-testid="button-share-impact"
        onClick={() => setOpen(true)}
        className="tap btn-navy flex min-h-12 w-full items-center justify-center gap-2 text-sm"
      >
        <Share2 className="h-4 w-4 text-gold" />
        Share our impact
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md rounded-3xl border-[hsl(38_28%_84%)] bg-[hsl(40_45%_98%)] p-5">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-semibold text-foreground">
              Share your impact
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={`${hostName} rescued ${data.platesRescued} plates this Ramadan with Fadl`}
                data-testid="img-impact-card"
                className="w-full rounded-2xl border border-border shadow-md"
              />
            ) : (
              <div className="aspect-square w-full animate-pulse rounded-2xl bg-muted" />
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                data-testid="button-download-impact"
                onClick={handleDownload}
                className="tap btn-gold flex min-h-12 items-center justify-center gap-2 px-4 text-sm"
              >
                <Download className="h-4 w-4" />
                Download image
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="link-share-impact-whatsapp"
                className="tap flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[hsl(142_64%_34%)] px-4 text-sm font-semibold text-white transition-opacity hover:opacity-95"
              >
                <MessageCircle className="h-4 w-4" />
                Share on WhatsApp
              </a>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
