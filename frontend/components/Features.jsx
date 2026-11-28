const FEATURES = [
  {
    number: "01",
    title: "Understand your strengths",
    description: "Explore six skill areas through a guided assessment built around how you think, communicate, and work.",
    accent: "bg-[#e5f8eb] text-[#287346]",
  },
  {
    number: "02",
    title: "Compare course matches",
    description: "See a top recommendation alongside alternatives, compatibility details, and possible career directions.",
    accent: "bg-[#e8efff] text-[#283d7a]",
  },
  {
    number: "03",
    title: "Explore local schools",
    description: "Connect recommended courses to schools in Muntinlupa, so your next step feels closer and more practical.",
    accent: "bg-[#fff1df] text-[#9a5b18]",
  },
];

export default function Features() {
  return (
    <section className="bg-[#fffdf2] px-6 py-20 md:px-10 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#5798f5]">A clearer next step</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-[#111827] sm:text-4xl">
            Guidance shaped around you and your community.
          </h2>
          <p className="mt-4 text-base leading-7 text-gray-600">
            Thinker brings personal strengths, course choices, and nearby schools together in one student-friendly experience.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {FEATURES.map((feature) => (
            <article key={feature.number} className="rounded-3xl border border-[#e8e6dc] bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <span className={`inline-flex h-11 min-w-11 items-center justify-center rounded-2xl px-3 text-sm font-extrabold ${feature.accent}`}>
                {feature.number}
              </span>
              <h3 className="mt-6 text-xl font-bold text-[#111827]">{feature.title}</h3>
              <p className="mt-3 text-sm leading-6 text-gray-600">{feature.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
