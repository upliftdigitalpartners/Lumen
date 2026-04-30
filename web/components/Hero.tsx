"use client";
import { motion } from "framer-motion";
import UrlInput from "./UrlInput";

export default function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="aurora animate-float-slow" />
      <div className="absolute inset-0 bg-grid bg-[size:48px_48px] opacity-[0.18] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
      {/* Sun ring */}
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[800px] h-[800px] sun-ring rounded-full opacity-70" />

      <div className="relative max-w-6xl mx-auto px-6 pt-24 pb-20 md:pt-36 md:pb-28">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="flex justify-center mb-8"
        >
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full panel text-[11px] uppercase tracking-[0.25em] font-mono text-white/60">
            <span className="w-1.5 h-1.5 rounded-full bg-sun-400 animate-pulse" />
            The StreetEasy Truth Engine
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.05 }}
          className="text-center text-5xl md:text-7xl font-semibold tracking-[-0.02em] leading-[1.02]"
        >
          Stop falling for{" "}
          <span className="text-gradient-sun">wide-angle lenses.</span>
          <br />
          See the actual light.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15 }}
          className="mt-6 max-w-2xl mx-auto text-center text-white/60 text-lg md:text-xl"
        >
          Paste any NYC apartment listing. Lumen reverse-engineers the skyline
          and simulates exactly how much direct sunlight that window gets —
          hour by hour, season by season.
        </motion.p>

        <div className="mt-10">
          <UrlInput />
        </div>

        {/* Feature row */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.3 }}
          className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          {[
            {
              title: "Real building data",
              desc: "Pulls live NYC building footprints with rooftop heights — not stock photos.",
              k: "1M+",
              klabel: "buildings indexed",
            },
            {
              title: "Solstice-tested",
              desc: "Compares mid-summer to dead-of-winter. Beautiful in June, cave in January? You'll know.",
              k: "365",
              klabel: "days simulated",
            },
            {
              title: "Free, forever",
              desc: "OpenStreetMap geocoding + NYC OpenData + pure math. No paid APIs, no tracking.",
              k: "$0",
              klabel: "no signup",
            },
          ].map((f) => (
            <div key={f.title} className="panel panel-hover rounded-2xl p-6">
              <div className="flex items-end gap-2 mb-2">
                <span className="text-3xl font-semibold text-gradient-sun">{f.k}</span>
                <span className="text-[10px] uppercase tracking-[0.2em] text-white/40 font-mono pb-1">{f.klabel}</span>
              </div>
              <h3 className="text-lg font-medium">{f.title}</h3>
              <p className="text-sm text-white/55 mt-1.5 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, delay: 0.6 }}
          className="mt-16 text-center text-xs text-white/30 font-mono"
        >
          made with ☀ for renters tired of being lied to
        </motion.div>
      </div>
    </section>
  );
}
