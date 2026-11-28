"use client";

import { useContext, useState, useEffect, useRef } from "react";
import { StudentContext } from "@/context/StudentContext";
import { useRouter } from "next/navigation";
import { getAssessmentQuestions, createAttempt, submitResponses, completeAttempt, getResults } from "@/services/api";
import ThinkerLogo from "@/components/ThinkerLogo";

const AI_LOADING_STEPS = [
  { text: "Assessment complete", delay: 1200 },
  { text: "Matching courses to your skills", delay: 1800 },
  { text: "Comparing your interests and career preference", delay: 1800 },
  { text: "Preparing your recommendations", delay: 1800 },
];

// Step-by-step loading animation
function AILoadingSequence() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    let currentStep = 0;
    let timeoutId;

    const runSequence = () => {
      if (currentStep < AI_LOADING_STEPS.length) {
        setStep(currentStep);
        timeoutId = setTimeout(() => {
          currentStep++;
          runSequence();
        }, AI_LOADING_STEPS[currentStep].delay);
      } else {
        currentStep = 0;
        runSequence();
      }
    };

    runSequence();
    return () => clearTimeout(timeoutId);
  }, []);

  return (
    <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center px-6">
      <div className="text-center">
        <ThinkerLogo className="mx-auto" />
        <div className="mt-12 flex flex-col items-center gap-6">
          {/* Animated brain/icon */}
          <div className="relative w-32 h-32">
            <div className="absolute inset-0 border-4 border-[#283d7a]/20 rounded-full" />
            <div className="absolute inset-0 border-4 border-[#283d7a] border-t-transparent rounded-full animate-spin" />
            <div className="absolute inset-4 border-4 border-[#00a8e8]/50 border-r-transparent rounded-full animate-spin reverse" />
            <div className="absolute inset-8 border-4 border-[#cdffd8]/50 border-b-transparent rounded-full animate-spin" />
            <div className="absolute inset-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-gradient-to-br from-[#283d7a] to-[#00a8e8] rounded-full flex items-center justify-center">
              <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
          </div>

          {/* Step text with typewriter effect */}
          <div className="min-h-[3rem] w-full max-w-md">
            {AI_LOADING_STEPS.map((s, i) => (
              <div
                key={i}
                className={`text-center transition-all duration-300 ${
                  i < step ? "text-gray-500" : i === step ? "text-[#111827] font-semibold" : "invisible"
                }`}
                style={{ minHeight: "1.5rem" }}
              >
                {i <= step && (
                  <span className={i === step ? "relative" : ""}>
                    {s.text}
                    {i === step && <span className="absolute -right-3 animate-blink">|</span>}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Progress dots */}
          <div className="flex gap-2 justify-center">
          {AI_LOADING_STEPS.map((_, i) => (
              <span
                key={i}
                className={`w-2 h-2 rounded-full transition-all duration-300 ${
                  i < step ? "bg-[#283d7a]" : i === step ? "bg-[#00a8e8] animate-pulse" : "bg-gray-300"
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }
        .animate-blink { animation: blink 1s infinite; }
      `}</style>
    </main>
  );
}

const CAREER_PATHS_BY_PROGRAM = [
  {
    match: ["information technology", "computer science"],
    careers: ["Software Developer", "Data Analyst", "Systems Analyst", "AI/ML Engineer"],
  },
  {
    match: ["information systems"],
    careers: ["Systems Analyst", "Business Analyst", "Data Analyst", "IT Project Manager"],
  },
  {
    match: ["data science"],
    careers: ["Data Analyst", "Data Scientist", "Systems Analyst", "AI/ML Engineer"],
  },
  {
    match: ["computer engineering"],
    careers: ["Software Developer", "Hardware Engineer", "Systems Analyst", "AI/ML Engineer"],
  },
];

const SKILL_REASONS = {
  "analytical and logical skills": "Strong analytical and problem-solving skills",
  "quantitative and numerical skills": "High quantitative and logical reasoning",
  "spatial and mechanical skills": "Strong spatial and mechanical reasoning",
  "verbal and linguistic skills": "Strong verbal and communication skills",
  "interpersonal and emotional skills": "Strong interpersonal and emotional awareness",
  "organizational and detail-oriented skills": "Strong organizational and detail-oriented skills",
};

const shortProgramName = (name = "") => name
  .replace(/^Bachelor of Science in /i, "BS ")
  .replace(/^Bachelor of Arts in /i, "BA ")
  .replace(/^Associate in /i, "Associate in ");

const getCareerPaths = (programName = "") => {
  const normalizedName = programName.toLowerCase();
  return CAREER_PATHS_BY_PROGRAM.find(({ match }) =>
    match.some((term) => normalizedName.includes(term))
  )?.careers || ["Related Analyst", "Industry Specialist", "Project Coordinator", "Further Study"];
};

// Results grouped by school
function ResultsDisplay({ recommendations, onClose, onEmailSubmit }) {
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [emailStatus, setEmailStatus] = useState(""); // "success" | "error"

  const recommendedPrograms = recommendations?.recommended_programs || [];
  const recommendedSchools = recommendations?.recommended_schools || [];
  const programsById = new Map(
    recommendedPrograms.map((program) => [program.academic_program_id, program])
  );

  // Group the schools that offer each recommended course.
  const schoolsMap = new Map();
  recommendedSchools.forEach((schoolRow) => {
    const program = programsById.get(schoolRow.program_id);
    if (!program) return;

    const key = schoolRow.school_id;
    if (!schoolsMap.has(key)) {
      schoolsMap.set(key, {
        school_id: schoolRow.school_id,
        school_name: schoolRow.school_name,
        institution_type: schoolRow.institution_type,
        address: schoolRow.address,
        website: schoolRow.website_url,
        programs: [],
      });
    }
    schoolsMap.get(key).programs.push({
      program_id: program.academic_program_id,
      program_name: program.program_name,
      compatibility_score: program.compatibility_score,
      explanation: program.explanation,
    });
  });

  const schools = Array.from(schoolsMap.values());
  const topRecommendation = recommendedPrograms[0];
  const compatibilityScore = Math.max(0, Math.min(100, Math.round(Number(topRecommendation?.compatibility_score) || 0)));
  const topSkills = (topRecommendation?.matched_skills || []).slice(0, 2);
  const whyThisCourse = [
    ...topSkills.map((skill) => SKILL_REASONS[skill.toLowerCase()] || `Strength in ${skill.toLowerCase()}`),
    Number(topRecommendation?.components?.interest) > 0 && "Good fit with your selected interests",
    Number(topRecommendation?.components?.career) > 0 && "Supports your preferred career direction",
  ].filter(Boolean).slice(0, 3);
  if (!whyThisCourse.length && topRecommendation?.explanation) {
    whyThisCourse.push(topRecommendation.explanation);
  }
  const careerPaths = getCareerPaths(topRecommendation?.program_name);

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) return;

    setIsSending(true);
    setEmailStatus("");
    try {
      await onEmailSubmit(email.trim());
      setEmailStatus("success");
    } catch (err) {
      setEmailStatus("error");
    } finally {
      setIsSending(false);
    }
  };

  const handleDownloadPdf = () => {
    const schoolDetails = Array.from(document.querySelectorAll("details[data-school-results]"));
    const previousOpenStates = schoolDetails.map((details) => details.open);
    schoolDetails.forEach((details) => { details.open = true; });

    const restoreSchoolCards = () => {
      schoolDetails.forEach((details, index) => { details.open = previousOpenStates[index]; });
      window.removeEventListener("afterprint", restoreSchoolCards);
    };

    window.addEventListener("afterprint", restoreSchoolCards);
    window.print();
  };

  return (
    <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] px-4 py-6 md:px-8 print:bg-white print:px-0 print:py-0">
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-4"><ThinkerLogo /></div>
        <div className="overflow-hidden rounded-3xl bg-[#fffbed] shadow-xl print:rounded-none print:bg-white print:shadow-none">
        {/* Header */}
        <div className="p-6 pb-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-gray-600">Your assessment results</h2>
              <p className="mt-1 text-xs text-gray-500">Course recommendations based on your skills, interests, and career goals.</p>
            </div>
          </div>
        </div>

        <section className="grid gap-10 px-6 pb-8 pt-3 md:grid-cols-2 md:px-10 md:py-8">
          <div>
            <div className="grid grid-cols-[minmax(0,1fr)_112px] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_144px]">
              <div>
                <p className="text-xs font-semibold text-gray-600">Your Top Recommendation</p>
                <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight text-[#111827] sm:text-4xl">
                  {topRecommendation?.program_name || "No course match available"}
                </h1>
                <p className="mt-5 text-sm font-semibold text-gray-600">Compatibility Score</p>
                <p className="text-5xl font-black leading-none text-[#111827] sm:text-6xl">{compatibilityScore}%</p>
              </div>
              <div
                className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-full sm:h-36 sm:w-36"
                style={{ background: `conic-gradient(#5798f5 0 ${compatibilityScore}%, #e5e7eb ${compatibilityScore}% 100%)` }}
                role="img"
                aria-label={`${compatibilityScore}% compatibility`}
              >
                <div className="flex h-[68%] w-[68%] items-center justify-center rounded-full bg-[#fffbed] text-lg font-extrabold text-[#111827] sm:text-xl">
                  {compatibilityScore}%
                </div>
              </div>
            </div>

            <div className="mt-7">
              <h2 className="text-sm font-semibold text-gray-600">Why This Course?</h2>
              <ul className="mt-2 space-y-2">
                {whyThisCourse.map((reason) => (
                  <li key={reason} className="flex items-start gap-2 text-sm font-medium text-[#111827]">
                    <span aria-hidden="true" className="text-xl font-bold leading-4 text-[#5798f5]">✓</span>
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-8">
            <section>
              <h2 className="text-xs font-semibold text-gray-600">Alternative Recommendations</h2>
              <ol className="mt-2 space-y-3">
                {recommendedPrograms.slice(1, 4).map((program, index) => (
                  <li key={program.academic_program_id} className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#55545a] text-xs font-bold text-white">{index + 1}</span>
                    <span className="min-w-0 flex-1">{shortProgramName(program.program_name)}</span>
                    <span className="font-extrabold">{Math.round(Number(program.compatibility_score) || 0)}%</span>
                  </li>
                ))}
                {recommendedPrograms.length < 2 && (
                  <li className="text-sm text-gray-500">No alternative courses were returned.</li>
                )}
              </ol>
            </section>

            <section>
              <h2 className="text-xs font-semibold text-gray-600">Career Opportunities</h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {careerPaths.map((career, index) => (
                  <div key={career} className="flex flex-col items-center text-center">
                    <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center text-2xl font-bold text-black">
                      {["</>", "▥", "◎", "AI"][index]}
                    </span>
                    <span className="mt-1 text-xs font-medium leading-tight text-[#111827]">{career}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </section>

        {recommendations.recommendation_mode === "provisional_ai" && (
          <p className="border-t border-[#e9e3d3] px-6 py-3 text-xs text-amber-800 md:px-10">
            Provisional AI guidance from your assessment and available course descriptions; not counselor-validated.
          </p>
        )}

        {/* Schools offering the recommended programs */}
        <div className="border-t border-[#e9e3d3] p-6 md:px-10">
          <h3 className="text-lg font-semibold text-[#111827]">Schools that offer your recommended courses</h3>
          {schools.map((school, sIdx) => (
            <details
              key={school.school_id ?? `school-${sIdx}`}
              data-school-results
              className="group mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 bg-gray-50 px-5 py-4 hover:bg-gray-100 [&::-webkit-details-marker]:hidden">
                <span className="flex min-w-0 items-center gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#283d7a] to-[#00a8e8]">
                    <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-left text-base font-semibold text-[#111827]">{school.school_name}</span>
                    <span className="block truncate text-left text-sm text-gray-500">{school.address}</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className={`hidden rounded-full px-3 py-1 text-xs font-semibold sm:inline-flex ${
                  school.institution_type === 'Public'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-purple-100 text-purple-700'
                }`}>
                  {school.institution_type}
                  </span>
                  <span className="text-xs text-gray-500">{school.programs.length} {school.programs.length === 1 ? "course" : "courses"}</span>
                  <svg className="h-5 w-5 text-gray-500 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6" />
                  </svg>
                </span>
              </summary>

              {/* Programs List */}
              <div className="divide-y divide-gray-100">
                {school.programs.map((program, pIdx) => (
                  <div
                    key={program.program_id ? `${school.school_id ?? `school-${sIdx}`}-${program.program_id}` : `school-${sIdx}-program-${pIdx}`}
                    className={`px-6 py-4 flex items-center justify-between gap-4 transition-colors ${
                      pIdx === 0 ? "bg-gradient-to-r from-[#283d7a]/5 to-[#00a8e8]/5" : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        {pIdx === 0 && (
                          <span className="px-2 py-0.5 bg-[#283d7a] text-white text-xs font-bold rounded-full">
                            TOP MATCH
                          </span>
                        )}
                        <span className="text-lg font-semibold text-[#111827] truncate">{program.program_name}</span>
                      </div>
                      <div className="mt-2 flex items-center gap-4 flex-wrap text-sm">
                        <div className="flex items-center gap-1 text-gray-600">
                          <span className="font-semibold text-[#283d7a]">{program.compatibility_score}%</span>
                          <span>Match</span>
                        </div>
                        <div className="flex-1 min-w-[100px] h-1.5 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#283d7a] to-[#00a8e8] rounded-full transition-all duration-500"
                            style={{ width: `${program.compatibility_score}%` }}
                          />
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-gray-500 italic">&quot;{program.explanation}&quot;</p>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          ))}
          {schools.length === 0 && (
            <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
              No active school records are linked to the recommended courses yet.
            </p>
          )}
        </div>

        {/* Email and PDF result actions */}
        <section className="border-t border-[#e9e3d3] p-6 md:p-10 print:hidden" aria-label="Receive your assessment result">
          <div className="grid items-stretch gap-8 md:grid-cols-2 md:gap-10">
            <div className="flex flex-col justify-center">
              <h2 className="text-3xl font-extrabold tracking-tight text-[#111827]">Receive Your Result</h2>
              <p className="mt-2 max-w-sm text-sm text-gray-600">Send your recommendation report directly to your email.</p>
              <form onSubmit={handleEmailSubmit} className="mt-6 space-y-3">
                <label htmlFor="result-email" className="block text-sm font-medium text-[#111827]">Email Address</label>
                <div className="relative">
                  <input
                    id="result-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full rounded-full border border-gray-500 bg-transparent px-4 py-3 text-sm focus:border-[#283d7a] focus:outline-none"
                    disabled={isSending}
                    autoComplete="email"
                    required
                  />
                  {isSending && <span className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 animate-spin rounded-full border-2 border-gray-300 border-t-[#283d7a]" />}
                </div>
                <button
                  type="submit"
                  disabled={isSending || !email.trim()}
                  className="mx-auto block w-3/5 rounded-full bg-[#55545a] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#3f3e44] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSending ? "SENDING..." : "SEND RESULT"}
                </button>
                {emailStatus === "error" && <p role="alert" className="text-center text-sm text-red-600">Failed to send. Please check the email address and try again.</p>}
                <div className="flex items-center gap-3 py-1 text-xs text-gray-500"><span className="h-px flex-1 bg-gray-200" /><span>or</span><span className="h-px flex-1 bg-gray-200" /></div>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="mx-auto block w-3/5 rounded-full border border-gray-500 px-5 py-3 text-xs font-bold text-[#111827] transition hover:bg-white"
                >
                  DOWNLOAD PDF
                </button>
                <p className="text-center text-xs text-gray-500">Choose “Save as PDF” in the print window.</p>
              </form>
            </div>

            <div className={`flex min-h-72 flex-col items-center justify-center rounded-2xl px-6 py-8 text-center ${emailStatus === "success" ? "bg-[#98bd9c]" : "bg-[#e1eddd]"}`} aria-live="polite">
              {emailStatus === "success" ? (
                <>
                  <span className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-lime-400 text-5xl font-light leading-none text-lime-400" aria-hidden="true">✓</span>
                  <h3 className="mt-4 text-xl font-bold text-lime-300">Recommendation sent<br />successfully!</h3>
                  <p className="mt-2 text-sm text-[#243329]">Please check your email inbox.</p>
                </>
              ) : (
                <>
                  <span className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-[#a8d16d] text-4xl text-[#79a744]" aria-hidden="true">✉</span>
                  <h3 className="mt-4 text-xl font-bold text-[#355640]">Your result is ready</h3>
                  <p className="mt-2 text-sm text-[#35463a]">Email it to yourself or download a PDF copy.</p>
                </>
              )}
              <svg className="mt-5 h-20 w-32 text-[#111827]" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 120 72" aria-hidden="true">
                <rect x="8" y="8" width="96" height="58" rx="7" fill="#f6ca66" />
                <path d="m10 12 46 37 46-37M10 62l31-29m60 29L72 33" />
                {emailStatus === "success" && <><circle cx="101" cy="55" r="16" fill="#a8ff24" stroke="none" /><path d="m93 55 6 6 11-13" stroke="#fff" strokeWidth="4" /></>}
              </svg>
            </div>
          </div>
        </section>

        <div className="px-6 pb-6 md:px-10 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="mx-auto block rounded-full border border-gray-300 px-8 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
          >
            RETURN TO PROFILE
          </button>
        </div>
      </div>
      </div>
    </main>
  );
}

export default function AssessmentQuestionsPage() {
  const { student, attemptId, setAttemptId } = useContext(StudentContext);
  const router = useRouter();

  const [categories, setCategories] = useState([]);
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasCompletedAttempt, setHasCompletedAttempt] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [recommendations, setRecommendations] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const answerLockRef = useRef(false);
  const advanceTimeoutRef = useRef(null);

  const currentCategory = categories[currentCategoryIndex];
  const currentQuestions = currentCategory?.questions || [];
  const currentQuestion = currentQuestions[currentQuestionIndex];
  const answerChoices = currentQuestion?.answer_options || [];
  const totalQuestionsInCategory = currentQuestions.length;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : null;
  const isLastQuestionInCategory = currentQuestionIndex === totalQuestionsInCategory - 1;
  const isLastCategory = currentCategoryIndex === categories.length - 1;

  useEffect(() => () => {
    if (advanceTimeoutRef.current) clearTimeout(advanceTimeoutRef.current);
  }, []);

  // Fetch questions and create attempt on mount
  useEffect(() => {
    if (!student.studentId) {
      router.push("/student");
      return;
    }

    const initAssessment = async () => {
      setIsLoading(true);
      try {
        const questionsData = await getAssessmentQuestions();
        const loadedCategories = questionsData.categories || [];
        const hasCompleteSixSkillSet = loadedCategories.length === 6
          && loadedCategories.every((category) => {
            const categoryQuestions = category.questions || [];
            return categoryQuestions.length === 5
              && categoryQuestions.every((question) => question.question_text?.trim())
              && categoryQuestions.every((question) => (question.answer_options || []).length === 5);
          });
        if (!hasCompleteSixSkillSet) {
          throw new Error("Assessment data is incomplete. Load the six skill areas, five questions per area, and five answer choices per question, then try again.");
        }
        setCategories(loadedCategories);

        const attempt = await createAttempt(student.studentId);
        setAttemptId(attempt.id);
      } catch (error) {
        setErrorMessage(error.message || "Failed to load assessment. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    initAssessment();
  }, [student.studentId, router, setAttemptId]);

  const handleAnswer = (answerOptionId) => {
    if (!currentQuestion || answerLockRef.current || isSubmitting) return;

    answerLockRef.current = true;
    setIsAdvancing(true);
    const nextAnswers = { ...answers, [currentQuestion.id]: answerOptionId };
    setAnswers(nextAnswers);

    advanceTimeoutRef.current = setTimeout(() => {
      advanceTimeoutRef.current = null;
      setIsAdvancing(false);
      answerLockRef.current = false;

      if (isLastQuestionInCategory && isLastCategory) {
        handleSubmit(nextAnswers);
      } else if (isLastQuestionInCategory) {
        setCurrentCategoryIndex((previous) => previous + 1);
        setCurrentQuestionIndex(0);
      } else {
        setCurrentQuestionIndex((previous) => previous + 1);
      }
    }, 180);
  };

  const loadRecommendations = async () => {
    setIsProcessing(true);
    setErrorMessage("");
    try {
      const results = await getResults(attemptId);
      if (!results.recommended_programs?.length) {
        throw new Error("No course recommendations were returned.");
      }
      setRecommendations(results);
      setShowResults(true);
    } catch (error) {
      setErrorMessage(error.message || "Could not load course recommendations.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePrevious = () => {
    if (isAdvancing || isSubmitting) return;
    if (currentQuestionIndex === 0) {
      if (currentCategoryIndex > 0) {
        setCurrentCategoryIndex((prev) => prev - 1);
        setCurrentQuestionIndex(categories[currentCategoryIndex - 1]?.questions.length - 1 || 0);
      }
    } else {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const handleSubmit = async (submittedAnswers = answers) => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage("");

    try {
      const responses = Object.entries(submittedAnswers).map(([questionId, answerOptionId]) => ({
        question_id: Number(questionId),
        answer_option_id: answerOptionId,
      }));

      await submitResponses(attemptId, responses);
      await completeAttempt(attemptId);
      setHasCompletedAttempt(true);

      setIsSubmitting(false);
      await loadRecommendations();
    } catch (error) {
      setIsSubmitting(false);
      setErrorMessage(error.message || "Failed to submit assessment. Please try again.");
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center">
        <div className="text-center">
          <ThinkerLogo />
          <p className="mt-4 text-lg text-gray-600">Loading assessment...</p>
        </div>
      </main>
    );
  }

  // Processing state with step-by-step animation
  if (isProcessing) {
    return <AILoadingSequence />;
  }

  if (showResults) {
    return (
      <ResultsDisplay
        recommendations={recommendations}
        onClose={() => router.push("/student")}
        onEmailSubmit={async (email) => {
          const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
          const response = await fetch(`${API_BASE_URL}/assessment/attempts/${attemptId}/send-results`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          });
          if (!response.ok) throw new Error("Failed to send email");
        }}
      />
    );
  }

  if (errorMessage && hasCompletedAttempt) {
    return (
      <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center px-6">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
          <ThinkerLogo className="mx-auto" />
          <p className="mt-4 text-red-600">{errorMessage}</p>
          <p className="mt-2 text-sm text-gray-600">Your assessment is saved. You can retry course matching without answering again.</p>
          <button
            type="button"
            onClick={loadRecommendations}
            className="mt-6 rounded-full bg-[#283d7a] px-8 py-3 text-sm font-bold text-white transition hover:bg-[#1f3065]"
          >
            RETRY COURSE MATCHES
          </button>
          <button
            type="button"
            onClick={() => router.push("/student")}
            className="mt-3 block w-full rounded-full border border-gray-300 px-8 py-3 text-sm font-bold text-gray-700 transition hover:bg-gray-50"
          >
            RETURN TO PROFILE
          </button>
        </div>
      </main>
    );
  }

  // Error state
  if (errorMessage && !currentQuestion) {
    return (
      <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center px-6">
        <div className="w-full max-w-md bg-white rounded-2xl p-8 shadow-sm text-center">
          <ThinkerLogo className="mx-auto" />
          <p className="mt-4 text-red-600">{errorMessage}</p>
          <button
            onClick={() => router.push("/student")}
            className="mt-6 rounded-full bg-[#50505A] px-9 py-3 text-sm font-bold text-white transition hover:bg-[#3f3f47]"
          >
            GO BACK
          </button>
        </div>
      </main>
    );
  }

  if (!currentQuestion) {
    return null;
  }

  return (
    <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center px-6 py-8">
      <div className="w-full max-w-3xl">

        {/* Logo */}
        <div className="mb-4">
          <ThinkerLogo />
        </div>

        {/* Assessment Panel */}
        <section className="relative bg-[#fffbed] rounded-2xl min-h-[550px] overflow-hidden shadow-sm flex flex-col">

          {/* Category Header */}
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50/50">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#283d7a] uppercase tracking-wide">
                Category {currentCategoryIndex + 1} of {categories.length}
              </span>
              <span className="text-xs font-semibold text-[#00a8e8] uppercase tracking-wide">
                {currentCategory?.name} 
              </span>
            </div>
            {/* One progress bar for each skill category */}
            <div className="grid grid-cols-6 gap-2" role="group" aria-label="Progress by skill category">
              {categories.map((category, index) => {
                const questions = category.questions || [];
                const answeredCount = questions.filter((question) => answers[question.id]).length;
                const progress = questions.length ? (answeredCount / questions.length) * 100 : 0;

                return (
                  <div key={category.id ?? category.name} title={category.name}>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-gray-200"
                      role="progressbar"
                      aria-label={`${category.name} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progress)}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${index === currentCategoryIndex ? "bg-[#00a8e8]" : "bg-[#283d7a]"}`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className={`mt-1 block text-center text-[10px] ${index === currentCategoryIndex ? "font-bold text-[#283d7a]" : "text-gray-500"}`}>
                      {index + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 flex flex-col items-center px-6 pt-6 pb-20">

            <div className="mb-4 text-xs text-gray-500">
              Question {currentQuestionIndex + 1} of {totalQuestionsInCategory}
            </div>

            {/* Question */}
            <div className="flex items-center justify-center flex-1 w-full">
              <p className="max-w-xl text-center text-xl md:text-2xl font-semibold text-[#111827] leading-relaxed">
                {currentQuestion.question_text}
              </p>
            </div>

            {/* Answer Choices */}
            <div className="w-full max-w-md space-y-2 mb-8">
              {answerChoices.map((choice) => {
                const selected = currentAnswer === choice.id;

                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => handleAnswer(choice.id)}
                    disabled={isAdvancing || isSubmitting}
                    className={`w-full h-10 rounded-full border text-sm font-semibold transition ${
                      selected
                        ? "bg-[#283d7a] text-white border-[#283d7a]"
                        : "bg-transparent text-[#111827] border-gray-400 hover:bg-white"
                    }`}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Navigation - Centered Bottom */}
          <div className="absolute bottom-0 left-0 right-0 px-6 pb-6">
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={handlePrevious}
                disabled={(currentCategoryIndex === 0 && currentQuestionIndex === 0) || isAdvancing || isSubmitting}
                className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl transition ${
                  (currentCategoryIndex === 0 && currentQuestionIndex === 0) || isAdvancing || isSubmitting
                    ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                    : "bg-white text-[#283d7a] border border-gray-400 hover:bg-gray-50"
                }`}
                aria-label="Previous question"
              >
                ‹
              </button>
              <span className="text-xs text-gray-500">Choose an answer to continue automatically</span>
            </div>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="absolute bottom-20 left-1/2 -translate-x-1/2 px-4 py-2 bg-red-100 text-red-700 text-sm rounded-full">
              {errorMessage}
            </div>
          )}
        </section>
      </div>

    </main>
  );
}
