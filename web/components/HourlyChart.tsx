"use client";
import type { DaySummary } from "@/lib/types";

export default function HourlyChart({
  day,
  hour,
  onScrub,
  label,
}: {
  day: DaySummary;
  hour: number;
  onScrub: (h: number) => void;
  label: string;
}) {
  // Bin samples into hourly visibility (avg).
  const bins = new Array(24).fill(null).map(() => ({ vis: 0, alt: 0, n: 0 }));
  for (const s of day.samples) {
    const h = Math.floor(s.hour);
    if (h < 0 || h > 23) continue;
    bins[h].vis += s.visibility;
    bins[h].alt += Math.max(0, s.altitude);
    bins[h].n += 1;
  }
  const W = 100; // viewBox %
  const H = 60;
  const barW = W / 24;
  return (
    <div className="panel rounded-2xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] uppercase tracking-[0.25em] text-white/50 font-mono">{label}</div>
        <div className="text-[10px] font-mono text-white/40">
          {(day.directMinutes / 60).toFixed(1)}h direct ·{" "}
          <span className="text-sun-300">{Math.round(day.dayScore)}/100</span>
        </div>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-24">
          <defs>
            <linearGradient id={`g-${label}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#FFD659" stopOpacity="1" />
              <stop offset="100%" stopColor="#FF8A0A" stopOpacity="0.4" />
            </linearGradient>
          </defs>
          {bins.map((b, i) => {
            const v = b.n ? b.vis / b.n : 0;
            const altF = b.n ? Math.min(1, b.alt / b.n / (Math.PI / 2)) : 0;
            const h = v * altF * (H - 4);
            return (
              <g key={i}>
                <rect
                  x={i * barW + 0.4}
                  y={H - h}
                  width={barW - 0.8}
                  height={h}
                  rx={0.6}
                  fill={`url(#g-${label})`}
                  opacity={v > 0.01 ? 1 : 0.18}
                />
              </g>
            );
          })}
          {/* Hour marker */}
          <line
            x1={hour * barW}
            x2={hour * barW}
            y1={0}
            y2={H}
            stroke="#fff"
            strokeOpacity="0.4"
            strokeWidth="0.4"
            strokeDasharray="1.2 1.2"
          />
        </svg>
        {/* Click to scrub */}
        <div
          className="absolute inset-0 cursor-crosshair"
          onClick={(e) => {
            const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
            const x = e.clientX - rect.left;
            onScrub(Math.max(0, Math.min(23.99, (x / rect.width) * 24)));
          }}
        />
      </div>
      <div className="flex justify-between text-[9px] font-mono text-white/30 mt-1 px-0.5">
        <span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span>
      </div>
    </div>
  );
}
