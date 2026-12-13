import { useEffect, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, X, Loader2, Check, ShieldCheck } from "lucide-react";
import {
  useCreateFoodPost, useGetFoodPost, getGetFoodPostQueryKey, useListMyHostPosts,
  getListMyHostPostsQueryKey, getGetCurrentUserQueryKey,
} from "@workspace/api-client-react";
import type { AllergenTag, EventType, QuantityUnit, StorageMethod } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth, compressImage, toLocalInput, errMsg, EVENT_LABELS, STORAGE_LABELS } from "@/lib/fadl";
import { STORAGE_ICON } from "@/pages/tonight";

const ALLERGENS: AllergenTag[] = ["nuts", "dairy", "gluten", "eggs", "seafood", "sesame"];
const SAFETY = ["Food was prepared and stored safely", "Allergens are listed", "I'm authorized to donate this food"];

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2.5 text-sm font-semibold"><span className="font-num grid h-6 w-6 place-items-center rounded-full bg-navy text-[11px] text-gold">{n}</span>{title}</h2>
      {children}
    </section>
  );
}

export default function PostFood() {
  const search = useSearch();
  const fromId = Number(new URLSearchParams(search).get("fromPostId")) || 0;
  const { user } = useAuth();
  const dash = useListMyHostPosts();
  const src = useGetFoodPost(fromId, { query: { enabled: !!fromId, queryKey: getGetFoodPostQueryKey(fromId) } });
  const create = useCreateFoodPost();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [dishName, setDishName] = useState("");
  const [eventType, setEventType] = useState<EventType>("iftar");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<QuantityUnit>("plates");
  const [ppt, setPpt] = useState("10");
  const [deadline, setDeadline] = useState(() => toLocalInput(new Date(Date.now() + 3600e3)));
  const [cooked, setCooked] = useState(() => toLocalInput(new Date(Date.now() - 7200e3)));
  const [quick, setQuick] = useState<number | null>(60);
  const [storage, setStorage] = useState<StorageMethod>("kept_hot");
  const [allergens, setAllergens] = useState<AllergenTag[]>([]);
  const [halal, setHalal] = useState(true);
  const [veg, setVeg] = useState(false);
  const [notes, setNotes] = useState("");
  const [saveNotes, setSaveNotes] = useState(false);
  const [safety, setSafety] = useState([false, false, false]);

  const notesInit = useRef(false);
  useEffect(() => {
    if (notesInit.current || fromId) return;
    const saved = dash.data?.savedPickupNotes ?? user?.savedPickupNotes;
    if (saved) {
      notesInit.current = true;
      setNotes(saved);
    }
  }, [dash.data, user, fromId]);

  const prefilled = useRef(false);
  useEffect(() => {
    const p = src.data;
    if (!p || prefilled.current) return;
    prefilled.current = true;
    setDishName(p.dishName); setEventType(p.eventType); setStorage(p.storageMethod); setAllergens(p.allergens);
    setHalal(p.isHalal); setVeg(p.isVegetarian); setNotes(p.pickupNotes ?? ""); setPhoto(p.photoDataUrl);
    if (p.unit === "trays") { setUnit("trays"); if (p.platesPerTray) setPpt(String(p.platesPerTray)); }
  }, [src.data]);

  const qty = Number(quantity) || 0;
  const total = unit === "trays" ? qty * (Number(ppt) || 0) : qty;
  const canSubmit = safety.every(Boolean) && dishName.trim().length >= 2 && qty >= 1 && (unit === "plates" || Number(ppt) >= 1);

  const onFile = async (f?: File) => {
    if (!f) return;
    setPhotoBusy(true);
    try { setPhoto(await compressImage(f)); } catch (e) { toast({ title: "Photo failed", description: errMsg(e), variant: "destructive" }); }
    finally { setPhotoBusy(false); }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    create.mutate({ data: {
      dishName: dishName.trim(), eventType, quantity: qty, unit, platesPerTray: unit === "trays" ? Number(ppt) : null,
      pickupDeadline: new Date(deadline).toISOString(), cookedAt: new Date(cooked).toISOString(),
      storageMethod: storage, allergens, isHalal: halal, isVegetarian: veg,
      pickupNotes: notes.trim() || null, savePickupNotes: saveNotes, photoDataUrl: photo,
      safetyPreparedSafely: safety[0], safetyAllergensListed: safety[1], safetyAuthorizedToDonate: safety[2],
    } }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListMyHostPostsQueryKey() });
        if (saveNotes) qc.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
        toast({ title: "Posted. Nearby receivers can see it now." });
        nav("/tonight");
      },
    });
  };

  return (
    <form onSubmit={submit} className="space-y-8">
      <div className="rise">
        <h1 className="font-display text-3xl font-semibold">{fromId ? "Post again" : "Post leftovers"}</h1>
        <p className="mt-1 text-muted-foreground">{fromId ? "Details carried over. Add tonight's quantity and go." : "Thirty seconds. Then back to the dishes."}</p>
      </div>

      <Section n={1} title="Photo (optional)">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" data-testid="input-photo" onChange={(e) => onFile(e.target.files?.[0])} />
        {photo ? (
          <div className="relative overflow-hidden rounded-2xl">
            <img src={photo} alt="Dish" className="h-48 w-full object-cover" />
            <button type="button" data-testid="button-remove-photo" onClick={() => setPhoto(null)} className="tap absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full bg-navy/80 text-[hsl(40_45%_95%)]"><X className="h-4 w-4" /></button>
          </div>
        ) : (
          <button type="button" data-testid="button-add-photo" onClick={() => fileRef.current?.click()} className="tap flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[hsl(36_30%_78%)] text-muted-foreground">
            {photoBusy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}<span className="text-sm font-medium">Snap the trays</span>
          </button>
        )}
      </Section>

      <Section n={2} title="Dish name">
        <input data-testid="input-dish" required className="field" placeholder="Chicken biryani" value={dishName} onChange={(e) => setDishName(e.target.value)} />
      </Section>

      <Section n={3} title="Event">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(EVENT_LABELS) as EventType[]).map((k) => <button type="button" key={k} data-testid={`chip-event-${k}`} data-on={eventType === k} onClick={() => setEventType(k)} className="tap chip text-sm">{EVENT_LABELS[k]}</button>)}
        </div>
      </Section>

      <Section n={4} title="How much?">
        <div className="flex gap-2">
          <input data-testid="input-quantity" type="number" min={1} inputMode="numeric" className="field font-num text-lg" placeholder="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          <div className="grid shrink-0 grid-cols-2 rounded-[.9rem] bg-muted p-1">
            {(["plates", "trays"] as QuantityUnit[]).map((u) => <button type="button" key={u} data-testid={`toggle-unit-${u}`} onClick={() => setUnit(u)} className={`tap rounded-xl px-4 text-sm font-semibold capitalize ${unit === u ? "bg-navy text-[hsl(40_45%_95%)]" : ""}`}>{u}</button>)}
          </div>
        </div>
        {unit === "trays" && (
          <div className="rise space-y-2 rounded-2xl bg-[hsl(42_85%_92%)] p-4">
            <label className="block text-sm font-medium">About how many plates per tray?
              <input data-testid="input-plates-per-tray" type="number" min={1} inputMode="numeric" className="field mt-1.5 font-num" value={ppt} onChange={(e) => setPpt(e.target.value)} /></label>
            <p data-testid="text-total-plates" className="text-sm">That's about <span className="font-num text-lg font-semibold">{total}</span> plates.</p>
          </div>
        )}
      </Section>

      <Section n={5} title="Pickup by">
        <div className="grid grid-cols-3 gap-2">
          {[30, 60, 120].map((m) => <button type="button" key={m} data-testid={`button-quick-${m}`} data-on={quick === m} onClick={() => { setQuick(m); setDeadline(toLocalInput(new Date(Date.now() + m * 60e3))); }} className="tap chip">{m === 30 ? "30 min" : `${m / 60} hr`}</button>)}
        </div>
        <input data-testid="input-deadline" type="datetime-local" className="field font-num" value={deadline} onChange={(e) => { setDeadline(e.target.value); setQuick(null); }} />
      </Section>

      <Section n={6} title="Cooked at">
        <input data-testid="input-cooked" type="datetime-local" className="field font-num" value={cooked} onChange={(e) => setCooked(e.target.value)} />
      </Section>

      <Section n={7} title="How it's been kept">
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(STORAGE_LABELS) as StorageMethod[]).map((k) => { const I = STORAGE_ICON[k]; return (
            <button type="button" key={k} data-testid={`chip-storage-${k}`} data-on={storage === k} onClick={() => setStorage(k)} className="tap chip flex flex-col items-center gap-1 rounded-2xl py-3 text-xs"><I className="h-5 w-5" />{STORAGE_LABELS[k]}</button>); })}
        </div>
      </Section>

      <Section n={8} title="Contains">
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => { const on = allergens.includes(a); return <button type="button" key={a} data-testid={`chip-allergen-${a}`} data-on={on} onClick={() => setAllergens(on ? allergens.filter((x) => x !== a) : [...allergens, a])} className="tap chip text-sm capitalize">{a}</button>; })}
        </div>
      </Section>

      <Section n={9} title="Dietary">
        <div className="grid grid-cols-2 gap-2">
          {[["Halal", halal, setHalal], ["Vegetarian", veg, setVeg]].map(([l, v, s]) => (
            <label key={l as string} className={`tap flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-4 ${v ? "border-[hsl(40_80%_55%)] bg-[hsl(42_85%_94%)]" : "border-input bg-card"}`}>
              <input type="checkbox" data-testid={`checkbox-${(l as string).toLowerCase()}`} checked={v as boolean} onChange={(e) => (s as (b: boolean) => void)(e.target.checked)} className="h-5 w-5 accent-[hsl(222_55%_16%)]" />
              <span className="font-medium">{l as string}</span>
            </label>
          ))}
        </div>
      </Section>

      <Section n={10} title="Pickup notes">
        <textarea data-testid="input-notes" rows={2} className="field resize-none" placeholder="Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick." value={notes} onChange={(e) => setNotes(e.target.value)} />
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" data-testid="checkbox-save-notes" checked={saveNotes} onChange={(e) => setSaveNotes(e.target.checked)} className="h-5 w-5 accent-[hsl(222_55%_16%)]" />Save as my default pickup notes</label>
      </Section>

      <section className="night-sky space-y-2 rounded-3xl p-4 text-[hsl(40_45%_95%)]">
        <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-gold" />Before you post</h2>
        {SAFETY.map((t, i) => (
          <button type="button" key={t} data-testid={`checkbox-safety-${i}`} onClick={() => setSafety(safety.map((v, j) => (j === i ? !v : v)))} className="tap flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 transition-colors ${safety[i] ? "border-[hsl(40_80%_55%)] bg-gold text-[hsl(222_55%_13%)]" : "border-[hsl(40_30%_70%/.5)]"}`}>{safety[i] && <Check className="h-4 w-4" strokeWidth={3} />}</span>
            <span className="text-sm">{t}</span>
          </button>
        ))}
      </section>

      {create.isError && <p data-testid="text-post-error" className="rounded-xl bg-[hsl(4_60%_94%)] p-3 text-sm text-destructive">{errMsg(create.error)}</p>}
      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30">
        <button data-testid="button-submit-post" disabled={!canSubmit || create.isPending} className="tap btn-gold flex w-full items-center justify-center gap-2 text-lg shadow-[0_12px_30px_-12px_hsl(222_55%_13%/.5)]">
          {create.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Post {total > 0 ? <span className="font-num">{total}</span> : null} {total > 0 ? "plates" : "food"}</>}
        </button>
      </div>
    </form>
  );
}
