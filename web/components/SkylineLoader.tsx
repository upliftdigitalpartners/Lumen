"use client";
import { motion } from "framer-motion";

// SVG city silhouette with a sun rising. Shown while we crunch the analysis.
const BUILDINGS: Array<{ x: number; w: number; h: number }> = [
  { x: 0,   w: 38, h: 90 },
  { x: 40,  w: 30, h: 130 },
  { x: 72,  w: 52, h: 150 },
  { x: 126, w: 22, h: 80 },
  { x: 150, w: 46, h: 170 },
  { x: 198, w: 28, h: 110 },
  { x: 228, w: 60, h: 200 },
  { x: 290, w: 36, h: 140 },
  { x: 328, w: 42, h: 100 },
  { x: 372, w: 30, h: 80 },
  { x: 404, w: 56, h: 220 },
  { x: 462, w: 30, h: 110 },
  { x: 494, w: 46, h: 160 },
  { x: 542, w: 32, h: 100 },
  { x: 576, w: 40, h: 130 },
  { x: 618, w: 28, h: 80 },
];

export default function SkylineLoader({ message }: { message?: string }) {
  return (
    <div className="relative w-full h-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#1a0f3a] via-[#3a1f5e] to-[#ff8a4c]">
      {/* Stars */}
      <div className="absolute inset-0 opacity-60">
        {Array.from({ length: 40 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-0.5 h-0.5 rounded-full bg-white"
            style={{
              left: `${(i * 37) % 100}%`,
              top: `${(i * 53) % 70}%`,
            }}
            animate={{ opacity: [0.2, 0.9, 0.2] }}
            transition={{ duration: 2 + (i % 5) * 0.4, repeat: Infinity, delay: i * 0.07 }}
          />
        ))}
      </div>

      {/* Sun rising */}
      <motion.div
        className="absolute left-1/2 -translate-x-1/2"
        initial={{ y: "70%", opacity: 0 }}
        animate={{ y: "30%", opacity: 1 }}
        transition={{ duration: 2.4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
      >
        <div className="relative">
          <div
            className="w-28 h-28 rounded-full"
            style={{
              background: "radial-gradient(circle, #FFE48A 0%, #FFB72E 50%, transparent 75%)",
              filter: "blur(2px)",
            }}
          />
          <div
            className="absolute inset-0 rounded-full animate-pulse"
            style={{
              background: "radial-gradient(circle, rgba(255,228,138,0.6) 0%, transparent 60%)",
            }}
          />
        </div>
      </motion.div>

      {/* Skyline */}
      <svg
        viewBox="0 0 640 240"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 w-full h-2/3"
      >
        <defs>
          <linearGradient id="bld-grad" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#0e0a25" />
            <stop offset="100%" stopColor="#06070d" />
          </linearGradient>
          <linearGradient id="bld-edge" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#FF8A0A" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#FF8A0A" stopOpacity="0" />
          </linearGradient>
        </defs>
        {BUILDINGS.map((b, i) => (
          <g key={i}>
            <rect x={b.x} y={240 - b.h} width={b.w} height={b.h} fill="url(#bld-grad)" />
            <rect x={b.x} y={240 - b.h} width={b.w} height="2" fill="url(#bld-edge)" />
            {/* random little windows */}
            {Array.from({ length: Math.floor(b.h / 22) }).map((_, j) => (
              <rect
                key={j}
                x={b.x + 4 + ((j * 7) % (b.w - 8))}
                y={240 - b.h + 8 + j * 18}
                width="3"
                height="3"
                fill="#FFD659"
                opacity={(j + i) % 3 === 0 ? 0.85 : 0.25}
              />
            ))}
          </g>
        ))}
      </svg>

      {/* Foreground glow */}
      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-ink-950 via-ink-950/70 to-transparent" />

      {/* Message */}
      <div className="absolute inset-x-0 bottom-6 text-center">
        <div className="text-[11px] uppercase tracking-[0.4em] text-white/70 font-mono">
          {message ?? "tracing the sun"}
        </div>
        <div className="mt-1 text-[10px] font-mono text-white/40">
          pulling skyline · running solar geometry
        </div>
      </div>
    </div>
  );
}
