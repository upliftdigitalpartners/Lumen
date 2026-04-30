"use client";
import { motion } from "framer-motion";
import type { AnalyzeResult } from "@/lib/types";

const TIER_STYLES: Record<string, { ring: string; bg: string; emoji: string }> = {
  vampire: { ring: "ring-purple-400/40", bg: "from-purple-500/30 to-ink-900", emoji: "🦇" },
  dim:     { ring: "ring-slate-400/40", bg: "from-slate-500/30 to-ink-900", emoji: "🌫" },
  decent:  { ring: "ring-amber-400/40", bg: "from-amber-500/20 to-ink-900", emoji: "🌤" },
  bright:  { ring: "ring-sun-400/50", bg: "from-sun-500/30 to-ink-900", emoji: "☀" },
  radiant: { ring: "ring-sun-300/60", bg: "from-sun-400/40 via-sun-500/20 to-ink-900", emoji: "🔥" },
};

export default function Verdict({ result }: { result: AnalyzeResult }) {
  const t = TIER_STYLES[result.verdict.tier] ?? TIER_STYLES.decent;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className={`relative panel rounded-3xl p-6 ring-2 ${t.ring} bg-gradient-to-br ${t.bg}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-white/50 font-mono mb-2">verdict</div>
          <div className="text-3xl md:text-4xl font-semibold tracking-tight">
            {t.emoji} {result.verdict.headline}
          </div>
          <div className="mt-2 text-white/60 max-w-md">{result.verdict.subhead}</div>
        </div>
        <div className="text-right">
          <div className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/40">Lumen score</div>
          <div className="text-5xl md:text-6xl font-semibold text-gradient-sun">
            {result.verdict.score}
          </div>
          <div className="text-[10px] font-mono text-white/40">/ 100</div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-3 text-xs">
        <Stat label="Winter direct" value={`${(result.days.winter.directMinutes / 60).toFixed(1)} h`} />
        <Stat label="Summer direct" value={`${(result.days.summer.directMinutes / 60).toFixed(1)} h`} />
        <Stat label="Floor / facing" value={`Fl ${(result.floorMeters / 3.1).toFixed(0)} · ${result.facing}`} />
      </div>
    </motion.div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2">
      <div className="text-[9px] uppercase tracking-[0.25em] text-white/40 font-mono">{label}</div>
      <div className="text-base font-medium text-white/90">{value}</div>
    </div>
  );
}
