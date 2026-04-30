// Pulls real building footprints + heights from NYC Open Data.
// Dataset: "Building Footprints" (5zhs-2jue), MapPLUTO-derived,
// covers all five boroughs with `heightroof` (feet) and `groundelev`.
// API: https://data.cityofnewyork.us/resource/5zhs-2jue.geojson
// No API key required; supports SoQL with $where and within_box.

import { bboxAround } from "./geo";
import type { BuildingFootprint, LatLng } from "./types";

const FT_TO_M = 0.3048;

export async function fetchNearbyBuildings(
  origin: LatLng,
  radiusMeters = 220
): Promise<BuildingFootprint[]> {
  const bb = bboxAround(origin, radiusMeters);
  // SoCrata uses "within_box(loc_field, north, west, south, east)" — but the
  // building footprints dataset uses `the_geom`. We'll use $where with
  // intersects(...) via a polygon WKT, OR fall back to bbox query string.
  const url = new URL("https://data.cityofnewyork.us/resource/5zhs-2jue.geojson");
  // SoCrata supports $where with within_box on a multipolygon centroid.
  url.searchParams.set(
    "$where",
    `within_box(the_geom, ${bb.north}, ${bb.west}, ${bb.south}, ${bb.east})`
  );
  url.searchParams.set("$select", "the_geom,heightroof,groundelev,bin");
  url.searchParams.set("$limit", "400");

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      next: { revalidate: 60 * 60 * 24 * 7 }, // building heights rarely change
    });
  } catch {
    return [];
  }
  if (!res.ok) return [];
  const fc = (await res.json()) as {
    features?: Array<{
      properties: { heightroof?: string; groundelev?: string; bin?: string };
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
    const bin = f.properties.bin;

    const polys: number[][][] =
      f.geometry.type === "MultiPolygon"
        ? (f.geometry.coordinates as number[][][][]).flatMap((mp) => mp)
        : (f.geometry.coordinates as number[][][]);

    for (const ring of polys) {
      // ring is array of [lng,lat] pairs — outer ring first; inner rings
      // (holes) are rare for building footprints, skip after first.
      out.push({
        ring: ring.map((p) => [p[0], p[1]] as [number, number]),
        heightMeters,
        bin,
      });
      break;
    }
  }
  return out;
}

// For non-NYC fallback: synthesize a coarse "urban canyon" of nondescript
// buildings around the origin so we still produce *some* shadow context.
// This is honest: we tell the user the data is synthetic.
export function syntheticBlock(origin: LatLng): BuildingFootprint[] {
  const out: BuildingFootprint[] = [];
  // 4 surrounding blocks at ~50m each side, ~25m tall.
  const blocks = [
    { dx: -80, dy: -10, w: 50, h: 60, height: 30 },
    { dx: -80, dy: 60, w: 50, h: 50, height: 25 },
    { dx: 30, dy: 60, w: 50, h: 50, height: 28 },
    { dx: 30, dy: -10, w: 50, h: 60, height: 40 },
  ];
  // 1 deg lat ~ 111000m; 1 deg lng ~ 111000 * cos(lat) m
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
