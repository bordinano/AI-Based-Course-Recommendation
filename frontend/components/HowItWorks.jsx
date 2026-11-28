const STEPS = [
  {
    number: "1",
    title: "Share what interests you",
    description: "Choose a career direction and the subjects or activities you enjoy.",
  },
  {
    number: "2",
    title: "Answer the skill questions",
    description: "Complete five short statements in each of six skill areas.",
  },
  {
    number: "3",
    title: "Explore your matches",
    description: "Review your top course, alternatives, career paths, and available local schools.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="bg-[#f4f7ff] px-6 py-20 md:px-10 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#5798f5]">Simple by design</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight text-[#111827] sm:text-4xl">From self-discovery to a next step.</h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-gray-600">
            A guided path turns your answers into options you can compare and discuss.
          </p>
        </div>

        <ol className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.number} className="relative rounded-3xl border border-[#e0e7f5] bg-white p-7">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#283d7a] text-lg font-extrabold text-white">{step.number}</span>
                {index < STEPS.length - 1 && <span aria-hidden="true" className="hidden text-2xl text-[#a9b8d8] md:block">→</span>}
              </div>
              <h3 className="mt-6 text-lg font-bold text-[#111827]">{step.title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-600">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
