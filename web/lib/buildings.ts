// Buildings provider. Primary source: OpenStreetMap Overpass API — works
// anywhere in the world and includes height tags from contributors. Fallback:
// for NYC addresses we also try the NYC OpenData "Building Footprints"
// dataset for higher-precision rooftop heights, then merge.

import { bboxAround } from "./geo";
import type { BuildingFootprint, LatLng } from "./types";

const FT_TO_M = 0.3048;

// Reasonable defaults for buildings that are missing height tags. We bias
// toward NOT under-shadowing (small heights would *over*sell sunlight).
const DEFAULT_LEVEL_HEIGHT_M = 3.1;
const FALLBACK_HEIGHTS_BY_TYPE: Record<string, number> = {
  apartments: 18,    // ~6 floors
  residential: 9,
  house: 7,
  detached: 7,
  semidetached_house: 7,
  terrace: 9,
  bungalow: 5,
  commercial: 12,
  retail: 9,
  office: 24,
  industrial: 12,
  warehouse: 9,
  hotel: 30,
  school: 12,
  hospital: 24,
  church: 14,
  garage: 4,
  shed: 3,
  yes: 9, // generic "building=yes"
};

function parseHeightString(s: string | undefined): number | null {
  if (!s) return null;
  // examples: "30", "30 m", "30m", "10'", "30 ft", "30.5"
  const meterMatch = s.match(/(-?\d+(?:\.\d+)?)\s*m?$/i);
  const feetMatch = s.match(/(-?\d+(?:\.\d+)?)\s*(?:'|ft)/i);
  if (feetMatch) return parseFloat(feetMatch[1]) * FT_TO_M;
  if (meterMatch) return parseFloat(meterMatch[1]);
  return null;
}

type OverpassNode = { id: number; lat: number; lon: number };
type OverpassWay = {
  id: number;
  type: "way";
  nodes: number[];
  tags?: Record<string, string>;
  geometry?: Array<{ lat: number; lon: number }>;
};
type OverpassRel = {
  id: number;
  type: "relation";
  members: Array<{ type: string; ref: number; role: string; geometry?: Array<{ lat: number; lon: number }> }>;
  tags?: Record<string, string>;
};

function ringFromGeom(geom: Array<{ lat: number; lon: number }>): Array<[number, number]> | null {
  if (!geom || geom.length < 3) return null;
  const ring = geom.map((p) => [p.lon, p.lat] as [number, number]);
  // close
  const a = ring[0], b = ring[ring.length - 1];
  if (a[0] !== b[0] || a[1] !== b[1]) ring.push([a[0], a[1]]);
  return ring;
}

function heightFromTags(tags?: Record<string, string>): number {
  if (!tags) return FALLBACK_HEIGHTS_BY_TYPE.yes;
  const explicit = parseHeightString(tags.height);
  if (explicit && explicit > 0) return explicit;
  const levels = parseFloat(tags["building:levels"] ?? "");
  if (isFinite(levels) && levels > 0) {
    const min = parseFloat(tags["building:min_level"] ?? "0") || 0;
    return Math.max(2.5, (levels - min) * DEFAULT_LEVEL_HEIGHT_M);
  }
  // est_height (sometimes present in NYC OSM imports, in feet)
  const est = parseFloat(tags["est_height"] ?? "");
  if (isFinite(est) && est > 0) return est * FT_TO_M;
  // fall back by type
  const t = (tags.building ?? "yes").toLowerCase();
  return FALLBACK_HEIGHTS_BY_TYPE[t] ?? FALLBACK_HEIGHTS_BY_TYPE.yes;
}

async function fetchOverpass(origin: LatLng, radiusMeters: number): Promise<BuildingFootprint[]> {
  const q = `
    [out:json][timeout:20];
    (
      way["building"](around:${radiusMeters},${origin.lat},${origin.lng});
      relation["building"]["type"="multipolygon"](around:${radiusMeters},${origin.lat},${origin.lng});
    );
    out body geom;
  `;
  // We cycle through multiple Overpass endpoints for resilience.
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.openstreetmap.fr/api/interpreter",
  ];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: "POST",
        body: "data=" + encodeURIComponent(q),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal: AbortSignal.timeout(15000),
        next: { revalidate: 60 * 60 * 24 * 7 },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { elements?: Array<OverpassWay | OverpassRel> };
      const out: BuildingFootprint[] = [];
      for (const el of data.elements ?? []) {
        if (el.type === "way") {
          const ring = el.geometry ? ringFromGeom(el.geometry) : null;
          if (!ring) continue;
          out.push({ ring, heightMeters: heightFromTags(el.tags) });
        } else if (el.type === "relation") {
          // multipolygon: take outer rings only
          const h = heightFromTags(el.tags);
          for (const m of el.members) {
            if (m.role !== "outer" || !m.geometry) continue;
            const ring = ringFromGeom(m.geometry);
            if (ring) out.push({ ring, heightMeters: h });
          }
        }
      }
      if (out.length > 0) return out;
    } catch {
      /* try next mirror */
    }
  }
  return [];
}

async function fetchNycOpenData(origin: LatLng, radiusMeters: number): Promise<BuildingFootprint[]> {
  const bb = bboxAround(origin, radiusMeters);
  const url = new URL("https://data.cityofnewyork.us/resource/5zhs-2jue.geojson");
  url.searchParams.set(
    "$where",
    `within_box(the_geom, ${bb.north}, ${bb.west}, ${bb.south}, ${bb.east})`
  );
  url.searchParams.set("$select", "the_geom,heightroof,bin");
  url.searchParams.set("$limit", "500");
  try {
    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 60 * 60 * 24 * 7 },
    });
    if (!res.ok) return [];
    const fc = (await res.json()) as {
      features?: Array<{
        properties: { heightroof?: string; bin?: string };
        geometry: {
          type: "MultiPolygon" | "Polygon";
          coordinates: number[][][] | number[][][][];
        };
      }>;
    };
    const out: BuildingFootprint[] = [];
    for (const f of fc.features ?? []) {
      const heightFt = parseFloat(f.properties.heightroof ?? "");
      if (!isFinite(heightFt) || heightFt <= 0) continue;
      const heightMeters = heightFt * FT_TO_M;
      const polys: number[][][] =
        f.geometry.type === "MultiPolygon"
          ? (f.geometry.coordinates as number[][][][]).flatMap((mp) => mp)
          : (f.geometry.coordinates as number[][][]);
      for (const ring of polys) {
        out.push({
          ring: ring.map((p) => [p[0], p[1]] as [number, number]),
          heightMeters,
          bin: f.properties.bin,
        });
        break; // outer ring only
      }
    }
    return out;
  } catch {
    return [];
  }
}

function isInNYC(p: LatLng) {
  return p.lat > 40.49 && p.lat < 40.92 && p.lng > -74.27 && p.lng < -73.69;
}

export async function fetchNearbyBuildings(
  origin: LatLng,
  radiusMeters = 300
): Promise<BuildingFootprint[]> {
  // Run both providers in parallel for NYC; for elsewhere, only Overpass.
  const promises: Array<Promise<BuildingFootprint[]>> = [fetchOverpass(origin, radiusMeters)];
  if (isInNYC(origin)) promises.push(fetchNycOpenData(origin, radiusMeters));
  const results = await Promise.all(promises);
  // Prefer NYC OpenData heights when available (more authoritative for NYC),
  // but use Overpass footprints for breadth. Quick merge by approximate
  // location: match polygons by their centroid within ~5m.
  const overpass = results[0] ?? [];
  const nyc = results[1] ?? [];
  if (nyc.length === 0) return overpass;

  const centroid = (ring: Array<[number, number]>) => {
    let x = 0, y = 0, n = 0;
    for (const [lng, lat] of ring) {
      x += lng;
      y += lat;
      n++;
    }
    return [x / n, y / n] as [number, number];
  };

  // For each Overpass building, see if a NYC footprint has a centroid within
  // ~10m and use that height instead.
  const nycCentroids = nyc.map((b) => ({ b, c: centroid(b.ring) }));
  const out: BuildingFootprint[] = overpass.map((b) => {
    const c = centroid(b.ring);
    let best: { b: BuildingFootprint; dist: number } | null = null;
    for (const nc of nycCentroids) {
      const dLat = (c[1] - nc.c[1]) * 111000;
      const dLng = (c[0] - nc.c[0]) * 111000 * Math.cos((c[1] * Math.PI) / 180);
      const dist = Math.hypot(dLat, dLng);
      if (dist < 12 && (!best || dist < best.dist)) best = { b: nc.b, dist };
    }
    if (best && best.b.heightMeters > 0) return { ...b, heightMeters: best.b.heightMeters };
    return b;
  });
  return out;
}

export function syntheticBlock(origin: LatLng): BuildingFootprint[] {
  // Used only as a last resort for offline / API-down scenarios.
  const out: BuildingFootprint[] = [];
  const blocks = [
    { dx: -90, dy: -10, w: 60, h: 70, height: 32 },
    { dx: -90, dy: 70, w: 60, h: 60, height: 26 },
    { dx: 30, dy: 70, w: 60, h: 60, height: 30 },
    { dx: 30, dy: -10, w: 60, h: 70, height: 44 },
    { dx: -30, dy: -90, w: 80, h: 50, height: 20 },
    { dx: -30, dy: 130, w: 80, h: 50, height: 22 },
  ];
  const latPerM = 1 / 111000;
  const lngPerM = 1 / (111000 * Math.cos((origin.lat * Math.PI) / 180));
  for (const b of blocks) {
    const minLat = origin.lat + b.dy * latPerM;
    const maxLat = origin.lat + (b.dy + b.h) * latPerM;
    const minLng = origin.lng + b.dx * lngPerM;
    const maxLng = origin.lng + (b.dx + b.w) * lngPerM;
    out.push({
      ring: [
        [minLng, minLat],
        [maxLng, minLat],
        [maxLng, maxLat],
        [minLng, maxLat],
        [minLng, minLat],
      ],
      heightMeters: b.height,
    });
  }
  return out;
}
