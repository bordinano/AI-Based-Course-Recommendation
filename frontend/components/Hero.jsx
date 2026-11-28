import Link from "next/link";

const SKILL_AREAS = [
  "Analytical",
  "Verbal",
  "Quantitative",
  "Spatial",
  "Interpersonal",
  "Organizational",
];

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-linear-to-br from-[#e9fff0] via-[#eef5ff] to-[#9bbcff]">
      <div className="mx-auto grid min-h-[680px] max-w-7xl items-center gap-12 px-6 py-20 md:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
        <div className="relative z-10">
          <span className="inline-flex rounded-full border border-[#283d7a]/15 bg-white/70 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#283d7a]">
            Course and school guidance for Muntinlupa
          </span>
          <h1 className="mt-6 max-w-2xl text-5xl font-black leading-[1.04] tracking-tight text-[#111827] sm:text-6xl">
            Find a course that fits your potential.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#39445a]">
            Discover how your strengths, interests, and career goals connect to courses and schools near you.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/student"
              className="rounded-full bg-[#283d7a] px-8 py-4 text-sm font-bold text-white shadow-lg shadow-[#283d7a]/20 transition hover:-translate-y-0.5 hover:bg-[#1f315f]"
            >
              START YOUR ASSESSMENT
            </Link>
            <a href="#how-it-works" className="px-3 py-3 text-sm font-semibold text-[#283d7a] hover:underline">
              See how it works
            </a>
          </div>
          <p className="mt-5 text-xs font-medium text-gray-600">
            Six skill areas · Multiple interests · Local school matches
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-lg">
          <div aria-hidden="true" className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-[#a9c7ff]/70 blur-2xl" />
          <div aria-hidden="true" className="absolute -bottom-8 -left-8 h-40 w-40 rounded-full bg-[#b9f5cb]/80 blur-2xl" />
          <div className="relative rounded-[2rem] border border-white/80 bg-[#fffdf2] p-7 shadow-[0_28px_80px_rgba(40,61,122,0.18)] sm:p-9">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#65708a]">Your course profile</p>
                <h2 className="mt-2 text-2xl font-extrabold text-[#111827]">More than a test score</h2>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#283d7a] text-xl font-black text-white">T.</span>
            </div>

            <p className="mt-3 text-sm leading-6 text-gray-600">
              We look at six kinds of strengths, then connect the results to interests and career direction.
            </p>

            <div className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {SKILL_AREAS.map((area, index) => (
                <div key={area} className="rounded-xl border border-[#e9e7dc] bg-white/80 px-3 py-3">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#7180a4]">0{index + 1}</span>
                  <p className="mt-1 text-xs font-semibold text-[#202a43]">{area}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex items-center gap-3 rounded-2xl bg-[#eaf1ff] p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg text-[#5798f5]">↗</span>
              <p className="text-sm font-semibold leading-5 text-[#283d7a]">
                Course matches, nearby schools, and career paths in one result.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
