import { useState } from "react";
import { MapPin, Loader2, CheckCircle2 } from "lucide-react";
import { geocodeAddress } from "@workspace/api-client-react";
import { errMsg } from "@/lib/fadl";

export function MapPreview({ lat, lng }: { lat: number; lng: number }) {
  const d = 0.006;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div className="overflow-hidden rounded-2xl border border-border rise">
      <iframe title="Location preview" src={src} className="h-40 w-full" loading="lazy" data-testid="map-preview" />
    </div>
  );
}

type Props = {
  address: string;
  onAddress: (v: string) => void;
  coords: { lat: number; lng: number } | null;
  onCoords: (c: { lat: number; lng: number } | null) => void;
};

export function AddressField({ address, onAddress, coords, onCoords }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [label, setLabel] = useState<string | null>(null);

  const verify = async () => {
    if (address.trim().length < 3) { setErr("Enter a fuller address"); return; }
    setBusy(true); setErr(null);
    try {
      const r = await geocodeAddress({ q: address.trim() });
      onCoords({ lat: r.latitude, lng: r.longitude });
      setLabel(r.displayName);
    } catch (e) {
      setErr(errMsg(e)); onCoords(null);
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input data-testid="input-address" className="field" placeholder="1200 Elm St, Springfield" value={address}
          onChange={(e) => { onAddress(e.target.value); onCoords(null); setLabel(null); }} />
        <button type="button" data-testid="button-verify-address" onClick={verify} disabled={busy}
          className="tap shrink-0 rounded-[.9rem] bg-navy px-4 text-sm font-semibold text-[hsl(40_45%_95%)] disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify address"}
        </button>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      {coords && (
        <>
          <p className="flex items-start gap-1.5 text-sm text-[hsl(158_45%_28%)]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{label ?? "Location confirmed"}</p>
          <MapPreview lat={coords.lat} lng={coords.lng} />
        </>
      )}
      {!coords && !err && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />Verify so receivers see accurate distance.</p>}
    </div>
  );
}
