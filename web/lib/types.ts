export type LatLng = { lat: number; lng: number };

export type ListingMeta = {
  source: "streeteasy" | "zillow" | "manual" | "unknown";
  rawUrl?: string;
  address?: string;
  unit?: string;
  floor?: number;
  beds?: number | null;
  baths?: number | null;
  price?: number | null;
  imageUrl?: string | null;
  title?: string | null;
  // Always present after geocode resolution:
  resolvedAddress?: string;
  location?: LatLng;
};

export type BuildingFootprint = {
  // GeoJSON-ish polygon ring of [lng,lat] pairs (closed)
  ring: Array<[number, number]>;
  heightMeters: number;
  bin?: string;
};

export type WindowFacing = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export type SunSample = {
  // ISO timestamp
  t: string;
  // local hour 0..23.99
  hour: number;
  // sun altitude in radians
  altitude: number;
  // sun azimuth in radians (0 = south, west positive — SunCalc convention)
  azimuth: number;
  // 0..1, fraction of the unit "window" that is unobstructed by surrounding buildings
  visibility: number;
  // 0..1, direct light score for this sample (visibility * sin(altitude) clamped, weighted by facing)
  directScore: number;
};

export type DaySummary = {
  // YYYY-MM-DD local
  date: string;
  samples: SunSample[];
  // total minutes of direct sunlight on the window today (visibility > threshold AND altitude > 0)
  directMinutes: number;
  // 0..100 light score for this day
  dayScore: number;
};

export type AnalyzeResult = {
  listing: ListingMeta;
  facing: WindowFacing;
  floorMeters: number;
  // The day samples we computed (winter solstice + summer solstice + today by default)
  days: {
    winter: DaySummary;
    summer: DaySummary;
    today: DaySummary;
  };
  buildings: BuildingFootprint[];
  // Overall verdict
  verdict: {
    tier: "vampire" | "dim" | "decent" | "bright" | "radiant";
    headline: string;
    subhead: string;
    score: number; // 0..100
  };
};
