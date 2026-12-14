import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, LogOut } from "lucide-react";
import { useUpdateProfile, useLogoutAccount } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { VerifiedBadge } from "@/components/brand";
import { AddressField } from "@/components/address-field";
import { Label } from "@/pages/signup";
import { useAuth, useRefreshSession, errMsg, HOST_TYPE_LABELS, RECEIVER_TYPE_LABELS } from "@/lib/fadl";

export default function Account() {
  const { user } = useAuth();
  const upd = useUpdateProfile();
  const logout = useLogoutAccount();
  const refresh = useRefreshSession();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const [f, setF] = useState({ organizationName: "", receiverType: "shelter", address: "", contactName: "", contactPhone: "", maxKm: "", notes: "" });
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const init = useRef<number | null>(null);

  useEffect(() => {
    if (!user || init.current === user.id) return;
    init.current = user.id;
    setF({ organizationName: user.organizationName, receiverType: user.receiverType ?? "shelter", address: user.address, contactName: user.contactName, contactPhone: user.contactPhone, maxKm: user.maxTravelDistanceKm?.toString() ?? "", notes: user.savedPickupNotes ?? "" });
    if (user.latitude != null && user.longitude != null) setCoords({ lat: user.latitude, lng: user.longitude });
  }, [user]);

  if (!user) return null;
  const isHost = user.role !== "receiver";
  const isRecv = user.role !== "host";
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    upd.mutate({ data: {
      organizationName: f.organizationName, address: f.address, contactName: f.contactName, contactPhone: f.contactPhone,
      latitude: coords?.lat ?? null, longitude: coords?.lng ?? null,
      ...(isRecv ? { receiverType: f.receiverType, maxTravelDistanceKm: Number(f.maxKm) || null } : {}),
      ...(isHost ? { savedPickupNotes: f.notes.trim() || null } : {}),
    } }, {
      onSuccess: async () => { await refresh(); toast({ title: "Profile saved" }); },
      onError: (e) => toast({ title: "Couldn't save", description: errMsg(e), variant: "destructive" }),
    });
  };

  const doLogout = () => logout.mutate(undefined, { onSettled: () => { qc.clear(); nav("/"); } });

  return (
    <div className="space-y-6">
      <section className="night-sky rounded-3xl p-5 text-[hsl(40_45%_95%)] rise">
        <div className="flex items-start justify-between gap-3">
          <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gold font-display text-2xl font-semibold text-[hsl(222_55%_13%)]">{user.organizationName.slice(0, 1)}</div>
          {user.verified && isRecv && <VerifiedBadge />}
        </div>
        <h1 data-testid="text-account-org" className="font-display mt-4 text-2xl font-semibold">{user.organizationName}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
          {user.hostType && (
            <span className="rounded-full bg-[hsl(222_45%_24%)] px-2.5 py-1 font-medium text-[hsl(40_35%_88%)]">
              {HOST_TYPE_LABELS[user.hostType] ?? user.hostType}
            </span>
          )}
          {user.receiverType && (
            <span
              data-testid="badge-receiver-type"
              className="rounded-full bg-[hsl(40_80%_55%/.2)] px-2.5 py-1 font-semibold text-gold"
            >
              {RECEIVER_TYPE_LABELS[user.receiverType] ?? user.receiverType}
            </span>
          )}
          <span className="text-[hsl(40_25%_75%)]">{user.email}</span>
        </div>
      </section>

      <form onSubmit={save} className="card-warm space-y-5 p-4">
        <label className="block"><Label>Organization name</Label><input data-testid="input-org" className="field" value={f.organizationName} onChange={set("organizationName")} /></label>
        {isRecv && (
          <label className="block">
            <Label>Receiver type</Label>
            <select data-testid="select-account-receiver-type" className="field" value={f.receiverType} onChange={set("receiverType")}>
              {Object.entries(RECEIVER_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
        )}
        <div><Label>Address</Label><AddressField address={f.address} onAddress={(v) => setF((p) => ({ ...p, address: v }))} coords={coords} onCoords={setCoords} /></div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><Label>Contact name</Label><input data-testid="input-contact-name" className="field" value={f.contactName} onChange={set("contactName")} /></label>
          <label className="block"><Label>Phone</Label><input data-testid="input-contact-phone" type="tel" className="field" value={f.contactPhone} onChange={set("contactPhone")} /></label>
        </div>
        {isRecv && <label className="block"><Label>Max travel distance (km)</Label><input data-testid="input-max-km" type="number" min={1} inputMode="numeric" className="field font-num" value={f.maxKm} onChange={set("maxKm")} /></label>}
        {isHost && <label className="block"><Label>Saved pickup notes</Label><textarea data-testid="input-notes" rows={2} className="field resize-none" placeholder="Side entrance off Monarch Park Ave — ring bell and ask for Sr. Areeba Mallick." value={f.notes} onChange={set("notes")} /></label>}
        <button data-testid="button-save-profile" disabled={upd.isPending} className="tap btn-navy flex w-full items-center justify-center">{upd.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : "Save changes"}</button>
      </form>

      <button data-testid="button-logout" onClick={doLogout} disabled={logout.isPending} className="tap flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border-[1.5px] border-[hsl(4_50%_80%)] font-semibold text-destructive">
        <LogOut className="h-4 w-4" />Log out
      </button>
    </div>
  );
}
