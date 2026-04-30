"use client";
import type { WindowFacing } from "@/lib/types";

const DIRS: WindowFacing[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export default function FacingPicker({
  value,
  onChange,
}: {
  value: WindowFacing;
  onChange: (v: WindowFacing) => void;
}) {
  return (
    <div className="panel rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] uppercase tracking-[0.25em] text-white/50 font-mono">Window faces</div>
        <div className="text-[10px] font-mono text-sun-300">{value}</div>
      </div>
      <div className="relative h-44 w-44 mx-auto">
        {/* Outer ring */}
        <div className="absolute inset-0 rounded-full border border-white/10" />
        <div className="absolute inset-3 rounded-full border border-white/5" />
        {/* Center label */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-[10px] uppercase tracking-[0.3em] text-white/30 font-mono">facing</div>
        </div>
        {DIRS.map((dir, i) => {
          const angle = (i * Math.PI * 2) / 8 - Math.PI / 2; // 0 = top = N
          const r = 78;
          const x = Math.cos(angle) * r + 88;
          const y = Math.sin(angle) * r + 88;
          const active = dir === value;
          return (
            <button
              key={dir}
              onClick={() => onChange(dir)}
              style={{ left: x - 16, top: y - 16 }}
              className={
                "absolute w-8 h-8 rounded-full text-[11px] font-semibold flex items-center justify-center transition " +
                (active
                  ? "bg-sun-400 text-ink-950 shadow-glow ring-2 ring-sun-200/60"
                  : "bg-white/5 hover:bg-white/10 text-white/70")
              }
            >
              {dir}
            </button>
          );
        })}
      </div>
    </div>
  );
}
