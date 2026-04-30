import Hero from "@/components/Hero";

export default function Home() {
  return (
    <main className="relative min-h-screen">
      <Hero />
      {/* How it works */}
      <section className="relative max-w-6xl mx-auto px-6 py-24 border-t border-white/5">
        <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
          How it works
        </h2>
        <p className="mt-3 text-white/55 max-w-2xl">
          No magic. Just open data and a few hundred lines of trigonometry.
        </p>
        <div className="mt-10 grid md:grid-cols-4 gap-4">
          {[
            { step: "01", title: "We parse the link", body: "We pull the address, floor, and unit from the listing URL or page." },
            { step: "02", title: "We pin the spot", body: "OpenStreetMap geocodes it to a precise lat/lng on the planet." },
            { step: "03", title: "We rebuild the skyline", body: "NYC OpenData gives us every nearby building's footprint and rooftop height." },
            { step: "04", title: "We chase the sun", body: "SunCalc tracks the sun every 15 min through winter & summer solstice. We ray-march the shadows." },
          ].map((s) => (
            <div key={s.step} className="panel rounded-2xl p-5">
              <div className="text-[10px] uppercase tracking-[0.3em] text-sun-300 font-mono mb-3">{s.step}</div>
              <div className="font-medium">{s.title}</div>
              <div className="text-sm text-white/55 mt-2 leading-relaxed">{s.body}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="max-w-6xl mx-auto px-6 py-10 border-t border-white/5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-xs text-white/40 font-mono">
        <div>© Lumen. Open data, open math.</div>
        <div className="flex gap-4">
          <span>SunCalc</span>
          <span>·</span>
          <span>OpenStreetMap</span>
          <span>·</span>
          <span>NYC Building Footprints</span>
        </div>
      </footer>
    </main>
  );
}
