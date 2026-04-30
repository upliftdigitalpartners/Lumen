import { NextRequest, NextResponse } from "next/server";
import { parseListing, refineFromAddress, detectSource } from "@/lib/parseListing";
import { geocode } from "@/lib/geocode";
import { fetchNearbyBuildings, syntheticBlock } from "@/lib/buildings";
import {
  computeDay,
  localizeBuildings,
  solsticeDates,
  tierFromScore,
} from "@/lib/sun";
import type {
  AnalyzeResult,
  ListingMeta,
  WindowFacing,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = {
  url?: string;
  address?: string;
  facing?: WindowFacing;
  floor?: number;
};

const DEFAULT_FLOOR_HEIGHT_M = 3.1;

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  let listing: ListingMeta;
  if (body.url) {
    listing = await parseListing(body.url);
    if (body.address) listing.address = body.address; // user override wins
    listing = refineFromAddress(listing);
  } else if (body.address) {
    listing = {
      source: "manual",
      address: body.address,
    };
    listing = refineFromAddress(listing);
  } else {
    return NextResponse.json(
      { error: "Provide a listing URL or an address." },
      { status: 400 }
    );
  }

  if (body.floor && body.floor > 0) listing.floor = body.floor;

  if (!listing.address) {
    return NextResponse.json(
      {
        error:
          "We couldn't extract an address from that link. Paste the street address (e.g. '123 Main St, Brooklyn NY') and try again.",
        listing,
      },
      { status: 422 }
    );
  }

  const geo = await geocode(listing.address);
  if (!geo) {
    return NextResponse.json(
      {
        error:
          "Couldn't geocode that address. Try including the city and state.",
        listing,
      },
      { status: 422 }
    );
  }
  listing.location = { lat: geo.lat, lng: geo.lng };
  listing.resolvedAddress = geo.displayName;

  let buildings = await fetchNearbyBuildings(listing.location, 320);
  if (buildings.length < 4) {
    // Overpass occasionally returns nothing for very rural spots or when both
    // mirrors throttle. Fall back so the scene is never empty.
    buildings = [...buildings, ...syntheticBlock(listing.location)];
  }

  const localBuildings = localizeBuildings(listing.location, buildings);

  const facing: WindowFacing = body.facing ?? "S";
  const floor = listing.floor ?? 3;
  const observerHeight = floor * DEFAULT_FLOOR_HEIGHT_M;

  const { winter, summer } = solsticeDates();
  const today = new Date();

  const days = {
    winter: computeDay({
      date: winter,
      origin: listing.location,
      observerHeight,
      facing,
      buildings: localBuildings,
    }),
    summer: computeDay({
      date: summer,
      origin: listing.location,
      observerHeight,
      facing,
      buildings: localBuildings,
    }),
    today: computeDay({
      date: today,
      origin: listing.location,
      observerHeight,
      facing,
      buildings: localBuildings,
    }),
  };

  // Composite score: 60% weight to winter (the cruel truth-teller), 40% summer.
  const composite = days.winter.dayScore * 0.6 + days.summer.dayScore * 0.4;
  const tier = tierFromScore(composite);

  const result: AnalyzeResult = {
    listing,
    facing,
    floorMeters: observerHeight,
    days,
    buildings,
    verdict: { ...tier, score: Math.round(composite) },
  };

  return NextResponse.json(result);
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: NextRequest) {
  // Convenience: GET /api/analyze?url=... mirrors POST for the extension.
  const url = req.nextUrl.searchParams.get("url") ?? undefined;
  const address = req.nextUrl.searchParams.get("address") ?? undefined;
  const facing = (req.nextUrl.searchParams.get("facing") as WindowFacing) ?? undefined;
  const floor = req.nextUrl.searchParams.get("floor");
  const fakeReq = new NextRequest(req.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url,
      address,
      facing,
      floor: floor ? parseInt(floor, 10) : undefined,
    }),
  });
  return POST(fakeReq);
}

// Prevent unused import warning for detectSource if tree-shake misses it
void detectSource;
