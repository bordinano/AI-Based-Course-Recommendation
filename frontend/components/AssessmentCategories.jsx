const SKILLS = [
  { name: "Analytical & Logical", note: "How you notice patterns and solve problems." },
  { name: "Verbal & Linguistic", note: "How you understand ideas and express them." },
  { name: "Quantitative & Numerical", note: "How you work with numbers and measurements." },
  { name: "Spatial & Mechanical", note: "How you picture, build, and understand systems." },
  { name: "Interpersonal & Emotional", note: "How you relate to people and respond to feelings." },
  { name: "Organizational & Detail-Oriented", note: "How you plan, organize, and notice details." },
];

export default function AssessmentCategories() {
  return (
    <section className="bg-[#fffdf2] px-6 py-20 md:px-10 md:py-24">
      <div className="mx-auto max-w-7xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#5798f5]">A broader view of your strengths</p>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-[#111827] sm:text-4xl">
            Six skill areas. One fuller picture.
          </h2>
          <p className="mt-4 text-base leading-7 text-gray-600">
            Your course matches consider different ways of thinking, learning, and working—not a single test score.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SKILLS.map((skill, index) => (
            <article key={skill.name} className="flex gap-4 rounded-2xl border border-[#e8e6dc] bg-white p-5 shadow-sm">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf1ff] text-xs font-extrabold text-[#283d7a]">
                0{index + 1}
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#111827]">{skill.name}</h3>
                <p className="mt-1 text-xs leading-5 text-gray-600">{skill.note}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
