"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";

export default function UrlInput({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const v = value.trim();
    if (!v) return;
    setBusy(true);
    const params = new URLSearchParams();
    if (/^https?:\/\//i.test(v)) params.set("url", v);
    else params.set("address", v);
    router.push(`/analyze?${params.toString()}`);
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.1 }}
      className="relative w-full max-w-2xl mx-auto"
    >
      <div className="panel rounded-2xl p-1.5 flex items-center gap-1 shadow-glow">
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste a StreetEasy / Zillow link, or type an address…"
          className="flex-1 bg-transparent px-4 py-3 text-base placeholder:text-white/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          className="relative inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-sun-300 via-sun-400 to-sun-500 text-ink-950 font-semibold disabled:opacity-50 hover:brightness-110 transition"
        >
          {busy ? "Tracing…" : "See the light"}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>
        </button>
      </div>
      <div className="mt-3 text-xs text-white/40 font-mono tracking-wide pl-2">
        Try: <button type="button" onClick={() => setValue("350 Bleecker St, New York, NY")} className="underline decoration-dotted hover:text-sun-300">350 Bleecker St, New York, NY</button>
        <span className="mx-2 opacity-40">·</span>
        <button type="button" onClick={() => setValue("75 Wall St, New York, NY 10005")} className="underline decoration-dotted hover:text-sun-300">75 Wall St</button>
      </div>
    </motion.form>
  );
}
