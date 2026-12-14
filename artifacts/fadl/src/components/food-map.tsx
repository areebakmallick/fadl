import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatCountdown } from "@/lib/fadl";

export type MapPinColor = "gold" | "green" | "amber" | "red" | "navy";

export interface FoodMapPin {
  id: number;
  lat: number;
  lng: number;
  color: MapPinColor;
  dishName: string;
  hostName: string;
  hostAddress: string;
  badgeText: string;
  pickupDeadline: string;
  directionsUrl: string;
  showOnMyWay?: boolean;
  sentOnMyWay?: boolean;
  isSample?: boolean;
}

export interface UserLocationDot {
  lat: number;
  lng: number;
  label: string;
}

const PIN_FILL: Record<MapPinColor, { bg: string; inner: string }> = {
  gold: { bg: "#D99B26", inner: "#14213D" },
  green: { bg: "#1F8A5B", inner: "#FFFFFF" },
  amber: { bg: "#D97706", inner: "#FFFFFF" },
  red: { bg: "#DC2626", inner: "#FFFFFF" },
  navy: { bg: "#1B2B4B", inner: "#E3A93B" },
};

const DEMO_CENTER: [number, number] = [43.6629, -79.3578];

function createPinIcon(color: MapPinColor) {
  const { bg, inner } = PIN_FILL[color];
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42" style="filter:drop-shadow(0 3px 5px rgba(14,26,51,0.35))">
      <path d="M16 1C7.716 1 1 7.716 1 16c0 10.5 13.6 24.1 14.2 24.7a1.1 1.1 0 0 0 1.6 0C17.4 40.1 31 26.5 31 16 31 7.716 24.284 1 16 1Z" fill="${bg}" stroke="#FFFFFF" stroke-width="2"/>
      <circle cx="16" cy="15.5" r="5.5" fill="${inner}"/>
    </svg>
  `;
  return L.divIcon({
    html: svg,
    className: "fadl-map-pin",
    iconSize: [32, 42],
    iconAnchor: [16, 41],
    popupAnchor: [0, -36],
  });
}

function createUserDotIcon() {
  const html = `
    <div style="position:relative;width:22px;height:22px;display:grid;place-items:center;">
      <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.28);"></span>
      <span style="position:relative;width:12px;height:12px;border-radius:9999px;background:#2563EB;border:2.5px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.35);"></span>
    </div>
  `;
  return L.divIcon({
    html,
    className: "fadl-user-dot",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -10],
  });
}

function buildPopupElement(
  pin: FoodMapPin,
  onMarkOnMyWay?: (id: number) => void,
): HTMLElement {
  const root = document.createElement("div");
  root.style.fontFamily = "system-ui, -apple-system, sans-serif";
  root.style.minWidth = "200px";
  root.style.color = "#14213D";

  const hostRow = document.createElement("div");
  hostRow.style.display = "flex";
  hostRow.style.alignItems = "center";
  hostRow.style.justifyContent = "space-between";
  hostRow.style.gap = "6px";

  const hostEl = document.createElement("div");
  hostEl.textContent = pin.hostName;
  hostEl.style.fontSize = "11px";
  hostEl.style.fontWeight = "600";
  hostEl.style.color = "#64748B";
  hostEl.style.textTransform = "uppercase";
  hostEl.style.letterSpacing = "0.04em";
  hostRow.appendChild(hostEl);

  if (pin.isSample) {
    const samplePill = document.createElement("span");
    samplePill.textContent = "Sample";
    samplePill.style.fontSize = "10px";
    samplePill.style.fontWeight = "700";
    samplePill.style.padding = "1px 6px";
    samplePill.style.borderRadius = "9999px";
    samplePill.style.background = "#FEF3C7";
    samplePill.style.color = "#92400E";
    samplePill.style.flexShrink = "0";
    hostRow.appendChild(samplePill);
  }

  root.appendChild(hostRow);

  const dishEl = document.createElement("div");
  dishEl.textContent = pin.dishName;
  dishEl.style.fontSize = "15px";
  dishEl.style.fontWeight = "700";
  dishEl.style.marginTop = "2px";
  dishEl.style.lineHeight = "1.2";
  root.appendChild(dishEl);

  const metaRow = document.createElement("div");
  metaRow.style.display = "flex";
  metaRow.style.alignItems = "center";
  metaRow.style.justifyContent = "space-between";
  metaRow.style.gap = "8px";
  metaRow.style.marginTop = "6px";

  const badge = document.createElement("span");
  badge.textContent = pin.badgeText;
  badge.style.fontSize = "11px";
  badge.style.fontWeight = "700";
  badge.style.padding = "2px 8px";
  badge.style.borderRadius = "9999px";
  badge.style.background = "#F4ECE0";
  badge.style.color = "#14213D";
  metaRow.appendChild(badge);

  const countdown = document.createElement("span");
  const msLeft = new Date(pin.pickupDeadline).getTime() - Date.now();
  const expired = msLeft <= 0;
  const urgent = msLeft > 0 && msLeft < 15 * 60_000;
  countdown.textContent = expired ? "Ended" : `${formatCountdown(msLeft)} left`;
  countdown.style.fontSize = "11px";
  countdown.style.fontWeight = "600";
  countdown.style.color = urgent ? "#B91C1C" : "#475569";
  metaRow.appendChild(countdown);

  root.appendChild(metaRow);

  const actions = document.createElement("div");
  actions.style.display = "flex";
  actions.style.flexDirection = "column";
  actions.style.gap = "6px";
  actions.style.marginTop = "10px";

  const dirLink = document.createElement("a");
  dirLink.href = pin.directionsUrl;
  dirLink.target = "_blank";
  dirLink.rel = "noopener noreferrer";
  dirLink.textContent = "Get directions";
  dirLink.style.display = "block";
  dirLink.style.textAlign = "center";
  dirLink.style.padding = "8px 10px";
  dirLink.style.borderRadius = "10px";
  dirLink.style.background = "#14213D";
  dirLink.style.color = "#E3A93B";
  dirLink.style.fontWeight = "700";
  dirLink.style.fontSize = "12px";
  dirLink.style.textDecoration = "none";
  actions.appendChild(dirLink);

  if (pin.showOnMyWay) {
    const omwBtn = document.createElement("button");
    omwBtn.type = "button";
    omwBtn.textContent = pin.sentOnMyWay
      ? "Thanks — host knows ✓"
      : "I'm on my way";
    omwBtn.disabled = Boolean(pin.sentOnMyWay);
    omwBtn.style.padding = "8px 10px";
    omwBtn.style.borderRadius = "10px";
    omwBtn.style.border = "none";
    omwBtn.style.cursor = pin.sentOnMyWay ? "default" : "pointer";
    omwBtn.style.background = pin.sentOnMyWay ? "#DCFCE7" : "#E3A93B";
    omwBtn.style.color = pin.sentOnMyWay ? "#166534" : "#14213D";
    omwBtn.style.fontWeight = "700";
    omwBtn.style.fontSize = "12px";
    if (!pin.sentOnMyWay && onMarkOnMyWay) {
      omwBtn.addEventListener("click", () => {
        onMarkOnMyWay(pin.id);
        omwBtn.textContent = "Thanks — host knows ✓";
        omwBtn.disabled = true;
        omwBtn.style.background = "#DCFCE7";
        omwBtn.style.color = "#166534";
        omwBtn.style.cursor = "default";
      });
    }
    actions.appendChild(omwBtn);
  }

  root.appendChild(actions);
  return root;
}

export interface MapLegendItem {
  color: string;
  label: string;
  shape?: "pin" | "dot";
}

export function FoodMap({
  pins,
  userLocation,
  onMarkOnMyWay,
  legend,
}: {
  pins: FoodMapPin[];
  userLocation?: UserLocationDot | null;
  onMarkOnMyWay?: (id: number) => void;
  legend: MapLegendItem[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const fittedRef = useRef(false);
  const onMarkRef = useRef(onMarkOnMyWay);
  onMarkRef.current = onMarkOnMyWay;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = userLocation
      ? [userLocation.lat, userLocation.lng]
      : pins.length > 0
        ? [pins[0].lat, pins[0].lng]
        : DEMO_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;
    fittedRef.current = false;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // Initialize map once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = L.latLngBounds([]);

    if (userLocation) {
      const userMarker = L.marker([userLocation.lat, userLocation.lng], {
        icon: createUserDotIcon(),
        zIndexOffset: 500,
      }).bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;color:#14213D;"><strong>Your location</strong><br/>${userLocation.label}</div>`,
      );
      userMarker.addTo(layer);
      bounds.extend([userLocation.lat, userLocation.lng]);
    }

    for (const pin of pins) {
      const marker = L.marker([pin.lat, pin.lng], {
        icon: createPinIcon(pin.color),
        zIndexOffset: pin.color === "gold" ? 400 : 100,
      });
      marker.bindPopup(() => buildPopupElement(pin, onMarkRef.current), {
        maxWidth: 260,
      });
      marker.addTo(layer);
      bounds.extend([pin.lat, pin.lng]);
    }

    if (!fittedRef.current && bounds.isValid()) {
      if (pins.length + (userLocation ? 1 : 0) === 1) {
        map.setView(bounds.getCenter(), 14);
      } else {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14 });
      }
      fittedRef.current = true;
    }
  }, [pins, userLocation]);

  return (
    <div data-testid="food-map-container" className="space-y-2.5 rise">
      <div className="relative isolate overflow-hidden rounded-3xl border border-border bg-muted shadow-sm">
        <div
          ref={containerRef}
          className="h-[420px] w-full"
          style={{ minHeight: 380 }}
        />
      </div>
      <div
        data-testid="map-legend"
        className="card-warm flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5 text-xs text-foreground"
      >
        {legend.map((item) => (
          <span key={item.label} className="inline-flex items-center gap-1.5 font-medium">
            {item.shape === "dot" ? (
              <span className="relative inline-grid h-4 w-4 place-items-center">
                <span
                  className="absolute inset-0 rounded-full opacity-25"
                  style={{ backgroundColor: item.color }}
                />
                <span
                  className="relative h-2.5 w-2.5 rounded-full border-2 border-white shadow-xs"
                  style={{ backgroundColor: item.color }}
                />
              </span>
            ) : (
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="13"
                height="17"
                viewBox="0 0 32 42"
                aria-hidden="true"
                className="shrink-0"
              >
                <path
                  d="M16 1C7.716 1 1 7.716 1 16c0 10.5 13.6 24.1 14.2 24.7a1.1 1.1 0 0 0 1.6 0C17.4 40.1 31 26.5 31 16 31 7.716 24.284 1 16 1Z"
                  fill={item.color}
                  stroke="#FFFFFF"
                  strokeWidth="2.5"
                />
                <circle
                  cx="16"
                  cy="15.5"
                  r="5.5"
                  fill={item.color === "#D99B26" ? "#14213D" : item.color === "#1B2B4B" ? "#E3A93B" : "#FFFFFF"}
                />
              </svg>
            )}
            <span>{item.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
