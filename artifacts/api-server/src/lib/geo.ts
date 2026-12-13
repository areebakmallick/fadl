import { eq } from "drizzle-orm";
import { db, geocodeCacheTable } from "@workspace/db";
import { logger } from "./logger";

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface GeocodeLookupResult {
  query: string;
  displayName: string;
  latitude: number;
  longitude: number;
  cached: boolean;
}

export async function geocodeWithCache(
  rawQuery: string,
): Promise<GeocodeLookupResult | null> {
  const trimmed = rawQuery.trim();
  const normalized = trimmed.toLowerCase().replace(/\s+/g, " ");

  const cachedRows = await db
    .select()
    .from(geocodeCacheTable)
    .where(eq(geocodeCacheTable.normalizedQuery, normalized))
    .limit(1);

  if (cachedRows[0]) {
    return {
      query: trimmed,
      displayName: cachedRows[0].displayName,
      latitude: cachedRows[0].latitude,
      longitude: cachedRows[0].longitude,
      cached: true,
    };
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "1");
    url.searchParams.set("q", trimmed);

    const response = await fetch(url.toString(), {
      headers: {
        "User-Agent": "FadlFoodRescue/1.0 (https://fadl.community)",
        "Accept-Language": "en",
      },
    });

    if (!response.ok) {
      logger.warn({ status: response.status, query: trimmed }, "Nominatim geocode non-200");
      return null;
    }

    const data = (await response.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;

    const match = data[0];
    if (!match) {
      return null;
    }

    const latitude = Number.parseFloat(match.lat);
    const longitude = Number.parseFloat(match.lon);
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      return null;
    }

    const displayName = match.display_name || trimmed;

    await db
      .insert(geocodeCacheTable)
      .values({
        normalizedQuery: normalized,
        displayName,
        latitude,
        longitude,
      })
      .onConflictDoNothing();

    return {
      query: trimmed,
      displayName,
      latitude,
      longitude,
      cached: false,
    };
  } catch (err) {
    logger.error({ err, query: trimmed }, "Nominatim geocode failed");
    return null;
  }
}
