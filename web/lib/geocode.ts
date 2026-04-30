// Free geocoding via OpenStreetMap Nominatim. Per their usage policy, we
// must include a descriptive User-Agent and limit request volume. We cache
// in-memory per server instance.

import type { LatLng } from "./types";

type GeocodeResult = {
  lat: number;
  lng: number;
  displayName: string;
};

const cache = new Map<string, GeocodeResult>();

const UA = "Lumen/0.1 (https://lumen.local; sunlight-analysis)";

export async function geocode(address: string): Promise<GeocodeResult | null> {
  const key = address.trim().toLowerCase();
  if (!key) return null;
  if (cache.has(key)) return cache.get(key)!;

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", address);
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "0");
  url.searchParams.set("limit", "1");
  // Bias to NYC if the query looks like it omits state.
  if (!/\b(NY|New York|NJ|Brooklyn|Queens|Bronx|Manhattan|Staten)\b/i.test(address)) {
    url.searchParams.set("countrycodes", "us");
  }

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { "User-Agent": UA, "Accept-Language": "en" },
      // Nominatim caches well; let Next cache too:
      next: { revalidate: 60 * 60 * 24 },
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const data = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
  }>;
  if (!data?.length) return null;
  const top = data[0];
  const out: GeocodeResult = {
    lat: parseFloat(top.lat),
    lng: parseFloat(top.lon),
    displayName: top.display_name,
  };
  cache.set(key, out);
  return out;
}

export function approxLocationFromZip(zip: string): LatLng | null {
  // Coarse fallback if geocoding fails — rough centroids of common NYC ZIPs.
  // Not exhaustive; real fallback is just "tell user we couldn't pin it".
  const map: Record<string, LatLng> = {
    "10001": { lat: 40.7506, lng: -73.9972 }, // Chelsea/Midtown West
    "10002": { lat: 40.7166, lng: -73.9863 }, // LES
    "10003": { lat: 40.7314, lng: -73.9890 }, // East Village
    "10009": { lat: 40.7264, lng: -73.9787 },
    "10010": { lat: 40.7396, lng: -73.9826 },
    "10011": { lat: 40.7416, lng: -74.0007 },
    "10013": { lat: 40.7203, lng: -74.0050 },
    "10014": { lat: 40.7340, lng: -74.0060 },
    "10016": { lat: 40.7461, lng: -73.9776 },
    "10017": { lat: 40.7522, lng: -73.9722 },
    "10019": { lat: 40.7656, lng: -73.9866 },
    "10021": { lat: 40.7693, lng: -73.9587 },
    "10025": { lat: 40.7986, lng: -73.9685 },
    "10128": { lat: 40.7816, lng: -73.9509 },
    "11201": { lat: 40.6951, lng: -73.9899 }, // Brooklyn Heights
    "11211": { lat: 40.7126, lng: -73.9531 }, // Williamsburg
    "11215": { lat: 40.6700, lng: -73.9842 }, // Park Slope
    "11217": { lat: 40.6824, lng: -73.9774 },
    "11222": { lat: 40.7280, lng: -73.9509 }, // Greenpoint
    "11231": { lat: 40.6776, lng: -74.0009 },
  };
  return map[zip] ?? null;
}
