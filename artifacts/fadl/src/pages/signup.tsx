import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Loader2, Utensils, HandHeart, Repeat } from "lucide-react";
import { useRegisterAccount } from "@workspace/api-client-react";
import type { AccountRole } from "@workspace/api-client-react";
import { Wordmark } from "@/components/brand";
import { AddressField } from "@/components/address-field";
import { useRefreshSession, errMsg, HOST_TYPE_LABELS, RECEIVER_TYPE_LABELS } from "@/lib/fadl";

const ROLES: { v: AccountRole; t: string; d: string; icon: typeof Utensils }[] = [
  { v: "host", t: "Host", d: "We have food to give", icon: Utensils },
  { v: "receiver", t: "Receiver", d: "We pick up food", icon: HandHeart },
  { v: "both", t: "Both", d: "We do both", icon: Repeat },
];

export function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-sm font-medium">{children}</span>;
}

export default function Signup() {
  const [role, setRole] = useState<AccountRole>("host");
  const [f, setF] = useState({ email: "", password: "", organizationName: "", hostType: "masjid", receiverType: "shelter", maxKm: "10", contactName: "", contactPhone: "", address: "" });
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const reg = useRegisterAccount();
  const refresh = useRefreshSession();
  const [, nav] = useLocation();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const hosts = role !== "receiver";
  const recv = role !== "host";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    reg.mutate({ data: {
      email: f.email, password: f.password, role, organizationName: f.organizationName,
      hostType: hosts ? f.hostType : null, receiverType: recv ? f.receiverType : null,
      maxTravelDistanceKm: recv ? Number(f.maxKm) || null : null,
      contactName: f.contactName, contactPhone: f.contactPhone, address: f.address,
      latitude: coords?.lat ?? null, longitude: coords?.lng ?? null,
    } }, { onSuccess: async (u) => { await refresh(); nav(u.role === "receiver" ? "/find" : "/tonight"); } });
  };

  return (
    <div className="mx-auto min-h-[100dvh] max-w-md px-5 py-8 pb-16">
      <div className="flex items-center justify-between gap-2">
        <Wordmark />
        <Link href="/about" className="tap rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
          About
        </Link>
      </div>
      <h1 className="font-display mt-8 text-4xl font-semibold rise">Join Fadl</h1>
      <p className="mt-2 text-muted-foreground">Two minutes now, many plates saved later.</p>
      <form onSubmit={submit} className="mt-8 space-y-6">
        <div>
          <Label>Your organization is a…</Label>
          <div className="grid grid-cols-3 gap-2">
            {ROLES.map(({ v, t, d, icon: Icon }) => (
              <button type="button" key={v} data-testid={`button-role-${v}`} onClick={() => setRole(v)}
                className={`tap rounded-2xl border-[1.5px] p-3 text-left ${role === v ? "border-[hsl(222_55%_16%)] bg-navy text-[hsl(40_45%_95%)]" : "border-input bg-card"}`}>
                <Icon className={`h-5 w-5 ${role === v ? "text-gold" : ""}`} />
                <span className="mt-2 block font-semibold">{t}</span>
                <span className={`block text-xs ${role === v ? "text-[hsl(40_25%_78%)]" : "text-muted-foreground"}`}>{d}</span>
              </button>
            ))}
          </div>
        </div>
        <label className="block"><Label>Organization name</Label><input data-testid="input-org" required minLength={2} className="field" placeholder="Masjid Al-Noor" value={f.organizationName} onChange={set("organizationName")} /></label>
        {hosts && <label className="block"><Label>Host type</Label>
          <select data-testid="select-host-type" className="field" value={f.hostType} onChange={set("hostType")}>
            {Object.entries(HOST_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>}
        {recv && <div className="grid grid-cols-[1fr_7rem] gap-3">
          <label className="block"><Label>Receiver type</Label>
            <select data-testid="select-receiver-type" className="field" value={f.receiverType} onChange={set("receiverType")}>
              {Object.entries(RECEIVER_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          <label className="block"><Label>Max km</Label><input data-testid="input-max-km" type="number" min={1} inputMode="numeric" className="field" value={f.maxKm} onChange={set("maxKm")} /></label>
        </div>}
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><Label>Contact name</Label><input data-testid="input-contact-name" required minLength={2} className="field" value={f.contactName} onChange={set("contactName")} /></label>
          <label className="block"><Label>Phone</Label><input data-testid="input-contact-phone" required minLength={7} type="tel" className="field" value={f.contactPhone} onChange={set("contactPhone")} /></label>
        </div>
        <div><Label>Address</Label><AddressField address={f.address} onAddress={(v) => setF((p) => ({ ...p, address: v }))} coords={coords} onCoords={setCoords} /></div>
        <label className="block"><Label>Email</Label><input data-testid="input-email" type="email" required autoComplete="email" className="field" value={f.email} onChange={set("email")} /></label>
        <label className="block"><Label>Password</Label><input data-testid="input-password" type="password" required minLength={6} autoComplete="new-password" className="field" value={f.password} onChange={set("password")} /></label>
        {reg.isError && <p data-testid="text-signup-error" className="rounded-xl bg-[hsl(4_60%_94%)] p-3 text-sm text-destructive">{errMsg(reg.error)}</p>}
        <button data-testid="button-signup" disabled={reg.isPending} className="tap btn-gold flex w-full items-center justify-center">
          {reg.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Create account"}
        </button>
        <p className="text-center text-sm text-muted-foreground">Already on Fadl? <Link href="/login" data-testid="link-login" className="font-semibold text-foreground underline decoration-[hsl(40_80%_55%)] decoration-2 underline-offset-4">Sign in</Link></p>
      </form>
      <footer className="mt-10 border-t border-border pt-6 text-center text-xs text-muted-foreground space-y-2">
        <div className="flex items-center justify-center gap-4 font-medium">
          <Link href="/" className="hover:text-foreground">Home</Link>
          <Link href="/open-tables" className="hover:text-foreground">Open tables</Link>
          <Link href="/about" className="hover:text-foreground">About</Link>
        </div>
        <p>Built for the Ramadan Global Buildathon 2026.</p>
      </footer>
    </div>
  );
}
