// Sun-position math and the per-window light-score algorithm.
//
// We rely on SunCalc (MIT) for solar geometry. SunCalc returns:
//   altitude in radians (>0 = above horizon)
//   azimuth  in radians, measured from south, west positive (i.e. 0 = due south,
//            π/2 = west, -π/2 = east). We convert internally to a "compass
//            bearing from north, clockwise" (0 = N, π/2 = E, π = S, 3π/2 = W)
//            because that matches the orientation of building footprints.
//
// Shadow algorithm:
//   For each sample time, take the sun's altitude and bearing. Project a ray
//   from the apartment window outward toward the sun. Walk through nearby
//   buildings and compute the maximum apparent angle to their roofline along
//   that bearing. If the sun's altitude exceeds the highest blocker, light is
//   direct; else it's blocked. We also compute an aperture-style visibility:
//   the fraction of the upper hemisphere "around" the sun direction that is
//   unobstructed, which gives smoother gradients than a binary block.

import SunCalc from "suncalc";
import type {
  BuildingFootprint,
  DaySummary,
  LatLng,
  SunSample,
  WindowFacing,
} from "./types";
import { toLocalMeters } from "./geo";

const FACING_BEARING: Record<WindowFacing, number> = {
  N: 0,
  NE: Math.PI / 4,
  E: Math.PI / 2,
  SE: (3 * Math.PI) / 4,
  S: Math.PI,
  SW: (5 * Math.PI) / 4,
  W: (3 * Math.PI) / 2,
  NW: (7 * Math.PI) / 4,
};

// Convert SunCalc azimuth (from south, CW positive west) → compass bearing
// from north, clockwise. SunCalc: azimuth 0 = S, +π/2 = W, ±π = N, -π/2 = E.
// Compass: 0 = N, π/2 = E, π = S, 3π/2 = W.
export function sunCalcAzToBearing(azFromSouth: number): number {
  let b = azFromSouth + Math.PI; // shift origin from S→N
  // Now 0 = N when azFromSouth = -π or π. SunCalc west-positive matches our
  // CW convention since (S→W→N) is clockwise looking down. ✓
  while (b < 0) b += 2 * Math.PI;
  while (b >= 2 * Math.PI) b -= 2 * Math.PI;
  return b;
}

// Bearing difference, smallest absolute angle in [0, π].
function bearingDelta(a: number, b: number): number {
  let d = Math.abs(a - b) % (2 * Math.PI);
  if (d > Math.PI) d = 2 * Math.PI - d;
  return d;
}

type LocalBuilding = {
  // Polygon vertices in local meters relative to apartment origin.
  pts: Array<{ x: number; y: number }>;
  height: number; // meters above ground (we ignore groundelev — flat city assumption)
};

export function localizeBuildings(
  origin: LatLng,
  buildings: BuildingFootprint[]
): LocalBuilding[] {
  return buildings.map((b) => ({
    pts: b.ring.map(([lng, lat]) => toLocalMeters(origin, { lat, lng })),
    height: b.heightMeters,
  }));
}

// Returns the maximum elevation angle (radians, 0=horizontal) from the
// observer point (at given height) toward any building roofline visible
// within `coneHalfWidth` of the given bearing. If none, returns 0.
function maxBlockingAltitude(
  observerHeight: number,
  bearing: number,
  buildings: LocalBuilding[],
  coneHalfWidth: number
): number {
  let maxAlt = 0;
  for (const b of buildings) {
    // Quick reject: if the building is entirely behind the observer w.r.t.
    // this bearing, skip. We test all polygon vertices.
    let anyInCone = false;
    let bestVertexAlt = 0;
    for (const p of b.pts) {
      const dist = Math.hypot(p.x, p.y);
      if (dist < 0.5) continue;
      // Vertex bearing in the same compass convention (atan2(x,y) — careful):
      // Our local frame has x = east, y = north. Compass bearing from north
      // clockwise: bearing = atan2(x, y).
      const vBearing = Math.atan2(p.x, p.y); // in [-π, π]
      const norm = vBearing < 0 ? vBearing + 2 * Math.PI : vBearing;
      const delta = bearingDelta(norm, bearing);
      if (delta <= coneHalfWidth) {
        anyInCone = true;
        const dh = b.height - observerHeight;
        if (dh <= 0) continue;
        const alt = Math.atan2(dh, dist);
        if (alt > bestVertexAlt) bestVertexAlt = alt;
      }
    }
    if (anyInCone && bestVertexAlt > maxAlt) maxAlt = bestVertexAlt;
  }
  return maxAlt;
}

// Visibility: 0 if the sun is fully blocked; 1 if it's well above any roof;
// linear ramp of ~5° around the rooftop.
function visibilityFromBlocking(sunAlt: number, blockAlt: number): number {
  const margin = (5 * Math.PI) / 180;
  if (sunAlt <= 0) return 0;
  const diff = sunAlt - blockAlt;
  if (diff >= margin) return 1;
  if (diff <= -margin) return 0;
  return (diff + margin) / (2 * margin);
}

export function computeDay(opts: {
  date: Date;
  origin: LatLng;
  observerHeight: number;
  facing: WindowFacing;
  buildings: LocalBuilding[];
  // Sample interval in minutes
  stepMinutes?: number;
}): DaySummary {
  const step = opts.stepMinutes ?? 15;
  const facingBearing = FACING_BEARING[opts.facing];
  const samples: SunSample[] = [];
  // 24-hour scan from local midnight to next midnight in 15-min steps
  const start = new Date(opts.date);
  start.setHours(0, 0, 0, 0);
  let directMinutes = 0;
  for (let m = 0; m < 24 * 60; m += step) {
    const t = new Date(start.getTime() + m * 60 * 1000);
    const pos = SunCalc.getPosition(t, opts.origin.lat, opts.origin.lng);
    const sunBearing = sunCalcAzToBearing(pos.azimuth);
    const facingDelta = bearingDelta(sunBearing, facingBearing);
    // A window only "sees" sun in the front 180° hemisphere. Beyond that,
    // light is reflected/ambient at best — score 0 for direct.
    let visibility = 0;
    let directScore = 0;
    if (pos.altitude > 0 && facingDelta < Math.PI / 2) {
      const block = maxBlockingAltitude(
        opts.observerHeight,
        sunBearing,
        opts.buildings,
        (10 * Math.PI) / 180
      );
      visibility = visibilityFromBlocking(pos.altitude, block);
      // Weight direct light by cos(angle between window normal and sun) and
      // by sin(altitude) (Lambert's cosine law for a vertical surface).
      const normalFactor = Math.cos(facingDelta);
      const altFactor = Math.sin(pos.altitude);
      directScore = Math.max(0, visibility * normalFactor * altFactor);
      if (visibility > 0.5) directMinutes += step;
    }
    samples.push({
      t: t.toISOString(),
      hour: t.getHours() + t.getMinutes() / 60,
      altitude: pos.altitude,
      azimuth: sunBearing,
      visibility,
      directScore,
    });
  }
  // Day score: integrate directScore across the day, normalize.
  const integral = samples.reduce((s, x) => s + x.directScore, 0) * step; // pseudo Wh
  // ~6.5 hours of full direct sun (visibility=1, normalFactor=1, sin(alt)=0.7)
  // ≈ 0.7 * 60 min * 6.5h = 273 → call that "100".
  const dayScore = Math.min(100, (integral / 273) * 100);
  return {
    date: opts.date.toISOString().slice(0, 10),
    samples,
    directMinutes,
    dayScore,
  };
}

export function tierFromScore(score: number): {
  tier: "vampire" | "dim" | "decent" | "bright" | "radiant";
  headline: string;
  subhead: string;
} {
  if (score < 12)
    return {
      tier: "vampire",
      headline: "Vampire Cave",
      subhead:
        "Direct sunlight is essentially zero. You'll be a ring-light professional in no time.",
    };
  if (score < 30)
    return {
      tier: "dim",
      headline: "Dim",
      subhead:
        "A handful of bright minutes per day. Plants will sulk; people may too.",
    };
  if (score < 55)
    return {
      tier: "decent",
      headline: "Decent",
      subhead:
        "Workable light during a chunk of the day — enough for a fiddle-leaf to survive.",
    };
  if (score < 78)
    return {
      tier: "bright",
      headline: "Bright",
      subhead:
        "Genuinely sunny windows for most usable hours. Coffee-on-the-couch energy.",
    };
  return {
    tier: "radiant",
    headline: "Radiant",
    subhead:
      "Direct sun for hours. Bring blackout curtains and a pair of sunglasses.",
  };
}

// Default solstice dates for the *current* year (UTC noon, then localized at
// origin). Using current year keeps things relevant.
export function solsticeDates(year = new Date().getFullYear()) {
  return {
    winter: new Date(Date.UTC(year, 11, 21, 17, 0, 0)),
    summer: new Date(Date.UTC(year, 5, 21, 17, 0, 0)),
  };
}
