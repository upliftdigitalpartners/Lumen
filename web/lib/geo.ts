// Local-tangent-plane conversion: given an origin (lat,lng), convert any
// point on Earth to a flat (x = east meters, y = north meters) coordinate.
// Accurate to within a few meters at city-block scale, which is exactly what
// we need for shadow casting.

import type { LatLng } from "./types";

const EARTH_R = 6378137; // meters, WGS-84 equatorial radius

export function toLocalMeters(origin: LatLng, p: LatLng): { x: number; y: number } {
  const dLat = (p.lat - origin.lat) * (Math.PI / 180);
  const dLng = (p.lng - origin.lng) * (Math.PI / 180);
  const meanLat = ((origin.lat + p.lat) / 2) * (Math.PI / 180);
  const x = dLng * Math.cos(meanLat) * EARTH_R;
  const y = dLat * EARTH_R;
  return { x, y };
}

export function distanceMeters(a: LatLng, b: LatLng): number {
  const { x, y } = toLocalMeters(a, b);
  return Math.hypot(x, y);
}

// Bounding box around a point with a given radius in meters.
export function bboxAround(p: LatLng, radiusMeters: number) {
  const dLat = (radiusMeters / EARTH_R) * (180 / Math.PI);
  const dLng =
    (radiusMeters / (EARTH_R * Math.cos((p.lat * Math.PI) / 180))) *
    (180 / Math.PI);
  return {
    south: p.lat - dLat,
    north: p.lat + dLat,
    west: p.lng - dLng,
    east: p.lng + dLng,
  };
}
