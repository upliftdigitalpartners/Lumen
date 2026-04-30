"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import type { DaySummary } from "@/lib/types";

export default function HourlyChart({
  day,
  hour,
  onScrub,
  label,
  active,
}: {
  day: DaySummary;
  hour: number;
  onScrub: (h: number) => void;
  label: string;
  active?: boolean;
}) {
  const [hoverHour, setHoverHour] = useState<number | null>(null);
  const bins = new Array(24).fill(null).map(() => ({ vis: 0, alt: 0, n: 0, direct: 0 }));
  for (const s of day.samples) {
    const h = Math.floor(s.hour);
    if (h < 0 || h > 23) continue;
    bins[h].vis += s.visibility;
    bins[h].alt += Math.max(0, s.altitude);
    bins[h].direct += s.directScore;
    bins[h].n += 1;
  }
  const W = 100;
  const H = 60;
  const barW = W / 24;
  const labelId = label.replace(/\s+/g, "-").toLowerCase();
  const showHover = hoverHour != null;
  const focusHour = showHover ? hoverHour! : hour;
  const focusBin = bins[Math.floor(focusHour)] ?? bins[0];
  const focusVis = focusBin.n ? focusBin.vis / focusBin.n : 0;

  return (
    <motion.div
      layout
      whileHover={{ y: -2 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className={
        "panel rounded-2xl p-4 cursor-pointer transition-shadow " +
        (active ? "shadow-glow" : "")
      }
    >
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] uppercase tracking-[0.25em] text-white/60 font-mono">{label}</div>
        <div className="text-[10px] font-mono text-white/45">
          {(day.directMinutes / 60).toFixed(1)}h direct ·{" "}
          <span className="text-sun-300 font-semibold">{Math.round(day.dayScore)}/100</span>
        </div>
      </div>

      <div
        className="relative"
        onMouseLeave={() => setHoverHour(null)}
        onMouseMove={(e) => {
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          const x = e.clientX - rect.left;
          setHoverHour(Math.max(0, Math.min(23.99, (x / rect.width) * 24)));
        }}
        onClick={(e) => {
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          const x = e.clientX - rect.left;
          onScrub(Math.max(0, Math.min(23.99, (x / rect.width) * 24)));
        }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-24 select-none">
          <defs>
            <linearGradient id={`g-${labelId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#FFD659" stopOpacity="1" />
              <stop offset="100%" stopColor="#FF8A0A" stopOpacity="0.4" />
            </linearGradient>
            <linearGradient id={`g-dim-${labelId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#7C5CFF" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#7C5CFF" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          {bins.map((b, i) => {
            const v = b.n ? b.vis / b.n : 0;
            const altF = b.n ? Math.min(1, b.alt / b.n / (Math.PI / 2)) : 0;
            const h = Math.max(v * altF * (H - 4), v > 0.02 ? 1.2 : 0);
            const isFocus = Math.floor(focusHour) === i;
            return (
              <g key={i}>
                <rect
                  x={i * barW + 0.4}
                  y={H - h}
                  width={barW - 0.8}
                  height={h}
                  rx={0.6}
                  fill={v > 0.02 ? `url(#g-${labelId})` : `url(#g-dim-${labelId})`}
                  opacity={v > 0.02 ? 1 : 0.4}
                  style={{
                    transform: isFocus ? "translateY(-1px)" : "none",
                    filter: isFocus ? "drop-shadow(0 0 4px rgba(255,183,46,0.8))" : "none",
                    transition: "transform 0.15s, filter 0.2s",
                  }}
                />
              </g>
            );
          })}
          <line
            x1={hour * barW}
            x2={hour * barW}
            y1={0}
            y2={H}
            stroke="#fff"
            strokeOpacity="0.55"
            strokeWidth="0.4"
          />
          {showHover && (
            <line
              x1={focusHour * barW}
              x2={focusHour * barW}
              y1={0}
              y2={H}
              stroke="#FFD659"
              strokeOpacity="0.85"
              strokeWidth="0.5"
              strokeDasharray="1.5 1.5"
            />
          )}
        </svg>

        {showHover && (
          <div
            className="absolute -top-2 -translate-y-full pointer-events-none"
            style={{
              left: `calc(${(focusHour / 24) * 100}% + 0px)`,
              transform: `translate(-50%, -100%)`,
            }}
          >
            <div className="px-2 py-1 rounded-lg bg-ink-900/95 border border-white/10 backdrop-blur text-[10px] font-mono text-white whitespace-nowrap shadow-lg">
              <div className="text-sun-300">{formatHour(focusHour)}</div>
              <div className="text-white/70">{Math.round(focusVis * 100)}% direct</div>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-between text-[9px] font-mono text-white/30 mt-1 px-0.5">
        <span>12a</span>
        <span>6a</span>
        <span>12p</span>
        <span>6p</span>
        <span>12a</span>
      </div>
    </motion.div>
  );
}

function formatHour(h: number) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const period = hh >= 12 && hh < 24 ? "p" : "a";
  const display = hh % 12 === 0 ? 12 : hh % 12;
  return `${display}:${mm.toString().padStart(2, "0")}${period}`;
}
