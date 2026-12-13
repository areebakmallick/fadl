import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCurrentUser,
  getGetCurrentUserQueryKey,
  getListMyHostPostsQueryKey,
  getListNearbyPostsQueryKey,
  getGetMyStandingClaimQueryKey,
  getListMyClaimsQueryKey,
} from "@workspace/api-client-react";
import type { PostStatus } from "@workspace/api-client-react";

export function useAuth() {
  const q = useGetCurrentUser();
  return { user: q.data?.user ?? null, isLoading: q.isLoading };
}

export function useRefreshSession() {
  const qc = useQueryClient();
  return async () => {
    await qc.invalidateQueries({ queryKey: getGetCurrentUserQueryKey() });
    qc.invalidateQueries({ queryKey: getListMyHostPostsQueryKey() });
    qc.invalidateQueries({ queryKey: getListNearbyPostsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetMyStandingClaimQueryKey() });
    qc.invalidateQueries({ queryKey: getListMyClaimsQueryKey() });
  };
}

export function errMsg(e: unknown): string {
  const anyE = e as { data?: { error?: string }; message?: string } | null;
  return anyE?.data?.error ?? anyE?.message ?? "Something went wrong";
}

const tickers = new Set<(n: number) => void>();
let timer: ReturnType<typeof setInterval> | null = null;
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    tickers.add(setNow);
    if (!timer) timer = setInterval(() => { const n = Date.now(); tickers.forEach((f) => f(n)); }, 1000);
    return () => {
      tickers.delete(setNow);
      if (tickers.size === 0 && timer) { clearInterval(timer); timer = null; }
    };
  }, []);
  return now;
}

export function formatCountdown(ms: number) {
  if (ms <= 0) return "0:00";
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}
export function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const EVENT_LABELS: Record<string, string> = {
  iftar: "Iftar", eid_event: "Eid event", community_dinner: "Community dinner",
  wedding_walima: "Wedding / walima", conference: "Conference", other: "Other",
};
export const STORAGE_LABELS: Record<string, string> = {
  kept_hot: "Kept hot", refrigerated: "Refrigerated", room_temperature: "Room temperature",
};
export const HOST_TYPE_LABELS: Record<string, string> = {
  masjid: "Masjid", msa: "MSA / student group", community_org: "Community organization",
  event_venue: "Event venue", other: "Other",
};
export const RECEIVER_TYPE_LABELS: Record<string, string> = {
  shelter: "Shelter",
  womens_youth_shelter: "Women's / youth shelter",
  food_bank: "Food bank",
  student_association: "Student group / MSA",
  newcomer_refugee_centre: "Newcomer or refugee centre",
  seniors_residence: "Seniors' residence",
  community_group: "Community group",
  masjid_outreach: "Masjid outreach program",
};
export const STATUS_META: Record<PostStatus, { label: string; cls: string }> = {
  available: { label: "Available", cls: "bg-[hsl(158_40%_90%)] text-[hsl(158_45%_24%)]" },
  partly_claimed: { label: "Partly claimed", cls: "bg-[hsl(42_85%_88%)] text-[hsl(32_70%_28%)]" },
  fully_claimed: { label: "Fully claimed", cls: "bg-[hsl(222_40%_90%)] text-[hsl(222_50%_24%)]" },
  picked_up: { label: "All picked up", cls: "bg-[hsl(222_55%_16%)] text-[hsl(42_85%_88%)]" },
  expired: { label: "Expired", cls: "bg-[hsl(4_50%_92%)] text-[hsl(4_60%_38%)]" },
};

export function compressImage(file: File, maxW = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not load image"));
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
