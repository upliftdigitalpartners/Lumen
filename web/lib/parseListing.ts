// Listing-URL parser. StreetEasy and Zillow are heavily bot-protected (403 /
// captcha on most server-side requests), so we never *promise* a successful
// fetch. The reliable signal is the URL slug itself, which both sites
// embed addresses into. We extract everything we can from the slug and try
// a polite fetch for JSON-LD as a bonus.

import type { ListingMeta } from "./types";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export function detectSource(url: string): ListingMeta["source"] {
  try {
    const u = new URL(url);
    if (u.hostname.includes("streeteasy.com")) return "streeteasy";
    if (u.hostname.includes("zillow.com")) return "zillow";
    return "unknown";
  } catch {
    return "unknown";
  }
}

// StreetEasy URL patterns (rentals & sales):
//   /rental/3001234   /building/the-dakota
//   /building/the-dakota/3-A
//   /sale/12345678
// Their slugs typically *don't* embed the street address directly; we have
// to fetch the page for the address. Zillow URLs are far more useful:
//   https://www.zillow.com/homedetails/123-Main-St-APT-4B-New-York-NY-10001/12345678_zpid/
function parseAddressFromZillowSlug(pathname: string): string | null {
  // Zillow slug is "/homedetails/<dashed-address>/<zpid>_zpid/"
  const m = pathname.match(/\/homedetails\/([^/]+)\//);
  if (!m) return null;
  let addr = m[1];
  // Replace dashes with spaces, but keep "APT-4B" → "APT 4B"
  addr = addr.replace(/-/g, " ").replace(/\s+/g, " ").trim();
  // Re-collapse "APT 4 B" patterns is overkill; users can see the address.
  return addr;
}

function parseAddressFromStreetEasyHtml(html: string): { address?: string; unit?: string; floor?: number; image?: string; title?: string } {
  // Look for JSON-LD blocks.
  const out: { address?: string; unit?: string; floor?: number; image?: string; title?: string } = {};
  const ldMatches = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi);
  if (ldMatches) {
    for (const block of ldMatches) {
      const inner = block.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "");
      try {
        const json = JSON.parse(inner);
        const arr = Array.isArray(json) ? json : [json];
        for (const obj of arr) {
          const addr = obj?.address;
          if (addr) {
            if (typeof addr === "string") out.address = addr;
            else if (typeof addr === "object") {
              const parts = [addr.streetAddress, addr.addressLocality, addr.addressRegion, addr.postalCode]
                .filter(Boolean)
                .join(", ");
              if (parts) out.address = parts;
            }
          }
          if (obj?.image && typeof obj.image === "string") out.image ||= obj.image;
          if (Array.isArray(obj?.image) && obj.image.length) out.image ||= obj.image[0];
          if (obj?.name && typeof obj.name === "string") out.title ||= obj.name;
        }
      } catch {
        /* ignore */
      }
    }
  }
  // Floor: try to find "Xth floor" or "Floor X"
  const floorMatch = html.match(/(\d{1,3})(st|nd|rd|th)\s*(?:floor|fl\.)/i) ||
    html.match(/floor\s*(\d{1,3})/i);
  if (floorMatch) {
    const n = parseInt(floorMatch[1], 10);
    if (n > 0 && n < 200) out.floor = n;
  }
  // Unit: "Unit 4B" or "Apt 4B"
  const unitMatch = html.match(/\b(?:unit|apt\.?|apartment)\s*([0-9A-Z\-]+)\b/i);
  if (unitMatch) out.unit = unitMatch[1];
  return out;
}

export async function parseListing(url: string): Promise<ListingMeta> {
  const source = detectSource(url);
  const meta: ListingMeta = { source, rawUrl: url };
  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(url);
  } catch {
    return meta;
  }

  if (source === "zillow") {
    const a = parseAddressFromZillowSlug(parsedUrl.pathname);
    if (a) meta.address = a;
  }

  // Try a polite fetch — many runtimes will get 403, that's fine, slug is
  // already enough for Zillow and we'll prompt for address otherwise.
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
      // 6s timeout via AbortSignal
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const html = await res.text();
      const parsed = parseAddressFromStreetEasyHtml(html);
      if (parsed.address) meta.address ||= parsed.address;
      if (parsed.unit) meta.unit ||= parsed.unit;
      if (parsed.floor) meta.floor ||= parsed.floor;
      if (parsed.image) meta.imageUrl = parsed.image;
      if (parsed.title) meta.title = parsed.title;
    }
  } catch {
    /* swallow */
  }

  return meta;
}

// Heuristic: from a Zillow-style address string, infer floor/unit if
// possible. e.g. "123 Main St APT 4B New York NY 10001" → floor 4, unit "4B".
export function refineFromAddress(meta: ListingMeta): ListingMeta {
  if (!meta.address) return meta;
  if (!meta.unit) {
    const m = meta.address.match(/\b(?:apt|unit|#)\s*([0-9A-Z]+)\b/i);
    if (m) meta.unit = m[1];
  }
  if (!meta.floor && meta.unit) {
    const fm = meta.unit.match(/^(\d+)/);
    if (fm) {
      const n = parseInt(fm[1], 10);
      if (n > 0 && n < 100) meta.floor = n;
    }
  }
  return meta;
}
