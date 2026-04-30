"use client";
import { motion, AnimatePresence } from "framer-motion";
import type { AnalyzeResult } from "@/lib/types";
import AnimatedNumber from "./AnimatedNumber";

const TIER_STYLES: Record<string, { ring: string; bg: string; emoji: string; aura: string }> = {
  vampire: { ring: "ring-purple-400/40", bg: "from-purple-500/30 to-ink-900", emoji: "🦇", aura: "rgba(124,92,255,0.55)" },
  dim:     { ring: "ring-slate-400/40", bg: "from-slate-500/30 to-ink-900", emoji: "🌫", aura: "rgba(180,190,220,0.45)" },
  decent:  { ring: "ring-amber-400/40", bg: "from-amber-500/20 to-ink-900", emoji: "🌤", aura: "rgba(255,200,90,0.5)" },
  bright:  { ring: "ring-sun-400/50", bg: "from-sun-500/30 to-ink-900", emoji: "☀", aura: "rgba(255,183,46,0.65)" },
  radiant: { ring: "ring-sun-300/60", bg: "from-sun-400/40 via-sun-500/20 to-ink-900", emoji: "🔥", aura: "rgba(255,138,10,0.75)" },
};

function ScoreRing({ score }: { score: number }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const dash = (score / 100) * c;
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" className="rotate-[-90deg]">
      <defs>
        <linearGradient id="score-grad" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#FFD659" />
          <stop offset="60%" stopColor="#FF8A0A" />
          <stop offset="100%" stopColor="#7C5CFF" />
        </linearGradient>
      </defs>
      <circle
        cx="48" cy="48" r={r}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="6"
      />
      <motion.circle
        cx="48" cy="48" r={r}
        fill="none"
        stroke="url(#score-grad)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c - dash }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

export default function Verdict({ result }: { result: AnalyzeResult }) {
  const t = TIER_STYLES[result.verdict.tier] ?? TIER_STYLES.decent;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className={`relative overflow-hidden panel rounded-3xl p-6 ring-2 ${t.ring} bg-gradient-to-br ${t.bg}`}
    >
      {/* Aura */}
      <motion.div
        key={result.verdict.tier}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.1, ease: "easeOut" }}
        className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full"
        style={{ background: `radial-gradient(circle, ${t.aura} 0%, transparent 65%)`, filter: "blur(8px)" }}
      />

      <div className="relative flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.3em] text-white/50 font-mono mb-2">verdict</div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={result.verdict.tier}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.35 }}
              className="text-3xl md:text-4xl font-semibold tracking-tight"
            >
              <span className="inline-block mr-2">{t.emoji}</span>
              {result.verdict.headline}
            </motion.div>
          </AnimatePresence>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={result.verdict.subhead}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="mt-2 text-white/60 max-w-md"
            >
              {result.verdict.subhead}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="relative shrink-0">
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <AnimatedNumber
              value={result.verdict.score}
              className="text-3xl font-semibold text-gradient-sun"
            />
            <div className="text-[9px] font-mono text-white/40 mt-0.5">/ 100</div>
          </div>
          <ScoreRing score={result.verdict.score} />
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-3 gap-3 text-xs">
        <Stat label="Winter direct" value={`${(result.days.winter.directMinutes / 60).toFixed(1)} h`} />
        <Stat label="Summer direct" value={`${(result.days.summer.directMinutes / 60).toFixed(1)} h`} />
        <Stat label="Floor / facing" value={`Fl ${(result.floorMeters / 3.1).toFixed(0)} · ${result.facing}`} />
      </div>
    </motion.div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="rounded-xl bg-black/30 border border-white/5 px-3 py-2"
    >
      <div className="text-[9px] uppercase tracking-[0.25em] text-white/40 font-mono">{label}</div>
      <div className="text-base font-medium text-white/90">{value}</div>
    </motion.div>
  );
}
