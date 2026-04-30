"use client";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import type { AnalyzeResult, WindowFacing } from "@/lib/types";
import HourlyChart from "@/components/HourlyChart";
import FacingPicker from "@/components/FacingPicker";
import Verdict from "@/components/Verdict";
import SkylineLoader from "@/components/SkylineLoader";

// Three.js scene must render client-only.
const ShadowScene = dynamic(() => import("@/components/ShadowScene"), {
  ssr: false,
  loading: () => <SkylineLoader message="loading scene" />,
});

type Season = "winter" | "summer" | "today";

export default function AnalyzeClient() {
  const params = useSearchParams();
  const router = useRouter();
  const url = params.get("url") ?? undefined;
  const address = params.get("address") ?? undefined;

  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [season, setSeason] = useState<Season>("winter");
  const [hour, setHour] = useState(12);
  const [facing, setFacing] = useState<WindowFacing>("S");
  const [floor, setFloor] = useState<number>(3);
  const [autoplay, setAutoplay] = useState(false);
  const [sunInfo, setSunInfo] = useState<{ altitude: number; bearing: number; visibility?: number } | null>(null);
  const initialLoaded = useRef(false);

  const fetchAnalyze = useCallback(
    async (overrides?: { facing?: WindowFacing; floor?: number }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            url,
            address,
            facing: overrides?.facing ?? facing,
            floor: overrides?.floor ?? floor,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Something went wrong.");
          setResult(null);
        } else {
          setResult(json as AnalyzeResult);
        }
      } catch (e) {
        setError("Network error. Try again?");
      } finally {
        setLoading(false);
      }
    },
    [url, address, facing, floor]
  );

  // Initial load
  useEffect(() => {
    if (initialLoaded.current) return;
    initialLoaded.current = true;
    if (!url && !address) {
      setError("No listing provided.");
      setLoading(false);
      return;
    }
    fetchAnalyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When facing or floor change after load, refetch.
  useEffect(() => {
    if (!initialLoaded.current || !result) return;
    if (facing !== result.facing || Math.round(result.floorMeters / 3.1) !== floor) {
      fetchAnalyze({ facing, floor });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing, floor]);

  // Autoplay sun across the day
  useEffect(() => {
    if (!autoplay) return;
    const id = setInterval(() => {
      setHour((h) => {
        const n = h + 0.25;
        return n >= 24 ? 4 : n;
      });
    }, 60);
    return () => clearInterval(id);
  }, [autoplay]);

  const day = result?.days[season];
  const currentSample = useMemo(() => {
    if (!day) return null;
    let best = day.samples[0];
    let bestD = Infinity;
    for (const s of day.samples) {
      const d = Math.abs(s.hour - hour);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }, [day, hour]);

  const headerTitle = result?.listing.title ?? result?.listing.address ?? address ?? url ?? "Analyzing…";

  return (
    <div className="relative">
      {/* Top bar */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-ink-950/70 border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 group">
            <span className="w-2 h-2 rounded-full bg-sun-400 group-hover:animate-pulse" />
            <span className="font-semibold tracking-tight">Lumen</span>
            <span className="text-[10px] uppercase tracking-[0.3em] text-white/30 font-mono ml-1">truth engine</span>
          </Link>
          <div className="hidden md:flex items-center gap-2 text-xs font-mono text-white/40">
            <span className="truncate max-w-[420px]">{result?.listing.resolvedAddress ?? "—"}</span>
          </div>
          <button
            onClick={() => router.push("/")}
            className="text-xs font-mono text-white/50 hover:text-white"
          >
            ← new search
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="max-w-7xl mx-auto px-6 py-6 lg:py-10">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4"
        >
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight truncate">
            {headerTitle}
          </h1>
          {result?.listing.source && result?.listing.source !== "manual" && (
            <div className="text-[10px] uppercase tracking-[0.25em] font-mono text-white/40 mt-1">
              source · {result.listing.source}
            </div>
          )}
        </motion.div>

        {error && (
          <div className="panel rounded-2xl p-6 border-red-500/40 ring-1 ring-red-500/30">
            <div className="text-red-300 font-medium">We hit a snag</div>
            <div className="text-white/60 mt-1 text-sm">{error}</div>
            <Link href="/" className="inline-block mt-4 text-sun-300 underline decoration-dotted">
              Try a different listing →
            </Link>
          </div>
        )}

        {!error && (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-6">
            {/* 3D scene */}
            <div className="relative">
              <div className="relative aspect-[16/10] rounded-2xl overflow-hidden border border-white/10 panel">
                {loading || !result ? (
                  <SkylineLoader message="tracing the sun" />
                ) : (
                  <>
                    <ShadowScene
                      result={result}
                      hour={hour}
                      season={season}
                      onSunInfo={setSunInfo}
                    />
                    {/* CSS vignette overlay (we removed postprocessing for build-size reasons) */}
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        boxShadow: "inset 0 0 140px 20px rgba(0,0,0,0.7)",
                        background:
                          "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.4) 100%)",
                      }}
                    />
                  </>
                )}
                {/* Overlay HUD */}
                {result && currentSample && (
                  <div className="absolute top-3 left-3 right-3 flex items-start justify-between pointer-events-none">
                    <div className="panel rounded-xl px-3 py-2 text-[10px] font-mono text-white/70">
                      <div className="uppercase tracking-[0.25em] text-white/40">{season}</div>
                      <div className="text-white text-sm">
                        {formatHour(hour)}
                      </div>
                    </div>
                    <div className="panel rounded-xl px-3 py-2 text-[10px] font-mono text-right text-white/70">
                      <div className="uppercase tracking-[0.25em] text-white/40">sun</div>
                      <div>alt {(((sunInfo?.altitude ?? currentSample.altitude) * 180) / Math.PI).toFixed(0)}°</div>
                      <div>az {(((sunInfo?.bearing ?? currentSample.azimuth) * 180) / Math.PI).toFixed(0)}°</div>
                      <div className={currentSample.visibility > 0.5 ? "text-sun-300" : "text-white/40"}>
                        vis {(currentSample.visibility * 100).toFixed(0)}%
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Time scrubber */}
              <div className="mt-4 panel rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <SeasonToggle value={season} onChange={setSeason} />
                  </div>
                  <button
                    onClick={() => setAutoplay((v) => !v)}
                    className={
                      "px-3 py-1.5 rounded-full text-xs font-mono border transition " +
                      (autoplay
                        ? "bg-sun-400 text-ink-950 border-sun-300"
                        : "bg-white/5 text-white/70 border-white/10 hover:bg-white/10")
                    }
                  >
                    {autoplay ? "■ pause" : "▶ play day"}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={0.25}
                  value={hour}
                  onChange={(e) => setHour(parseFloat(e.target.value))}
                  className="lumen-range w-full"
                />
                <div className="flex justify-between text-[10px] font-mono text-white/40 mt-2">
                  <span>12a</span><span>6a</span><span>noon</span><span>6p</span><span>12a</span>
                </div>
              </div>

              {/* Hourly charts */}
              {result && (
                <div className="mt-4 grid md:grid-cols-3 gap-3">
                  <div onClick={() => setSeason("winter")} className={season === "winter" ? "ring-2 ring-sun-400/60 rounded-2xl" : ""}>
                    <HourlyChart day={result.days.winter} hour={hour} onScrub={setHour} label="Winter solstice" active={season === "winter"} />
                  </div>
                  <div onClick={() => setSeason("today")} className={season === "today" ? "ring-2 ring-sun-400/60 rounded-2xl" : ""}>
                    <HourlyChart day={result.days.today} hour={hour} onScrub={setHour} label="Today" active={season === "today"} />
                  </div>
                  <div onClick={() => setSeason("summer")} className={season === "summer" ? "ring-2 ring-sun-400/60 rounded-2xl" : ""}>
                    <HourlyChart day={result.days.summer} hour={hour} onScrub={setHour} label="Summer solstice" active={season === "summer"} />
                  </div>
                </div>
              )}
            </div>

            {/* Right rail */}
            <div className="space-y-4">
              <AnimatePresence mode="wait">
                {result && !loading && (
                  <motion.div key="verdict" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <Verdict result={result} />
                  </motion.div>
                )}
              </AnimatePresence>

              <FacingPicker value={facing} onChange={setFacing} />

              <div className="panel rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-[10px] uppercase tracking-[0.25em] text-white/50 font-mono">Floor</div>
                  <div className="text-[10px] font-mono text-sun-300">{floor}</div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={50}
                  step={1}
                  value={floor}
                  onChange={(e) => setFloor(parseInt(e.target.value, 10))}
                  className="lumen-range w-full"
                />
                <div className="flex justify-between text-[9px] font-mono text-white/30 mt-2">
                  <span>ground</span><span>tower</span>
                </div>
              </div>

              {result && (
                <div className="panel rounded-2xl p-4">
                  <div className="text-[10px] uppercase tracking-[0.25em] text-white/50 font-mono mb-2">Surrounding skyline</div>
                  <div className="text-2xl font-semibold">{result.buildings.length}<span className="text-sm text-white/40 font-mono ml-2">buildings</span></div>
                  <div className="text-[11px] text-white/45 mt-1">
                    Tallest blocker:{" "}
                    <span className="text-white/80">
                      {Math.round(Math.max(0, ...result.buildings.map((b) => b.heightMeters)))}m
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SeasonToggle({
  value,
  onChange,
}: {
  value: Season;
  onChange: (v: Season) => void;
}) {
  const opts: Array<{ k: Season; l: string }> = [
    { k: "winter", l: "Winter" },
    { k: "today", l: "Today" },
    { k: "summer", l: "Summer" },
  ];
  return (
    <div className="inline-flex p-1 rounded-full bg-white/5 border border-white/10 text-xs font-mono">
      {opts.map((o) => (
        <button
          key={o.k}
          onClick={() => onChange(o.k)}
          className={
            "px-3 py-1 rounded-full transition " +
            (value === o.k
              ? "bg-sun-400 text-ink-950 font-semibold"
              : "text-white/60 hover:text-white")
          }
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

function formatHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const period = hh >= 12 && hh < 24 ? "p" : "a";
  const display = hh % 12 === 0 ? 12 : hh % 12;
  return `${display}:${mm.toString().padStart(2, "0")}${period}`;
}
