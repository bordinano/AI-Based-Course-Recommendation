"use client";

import { useContext, useState, useEffect } from "react";
import { StudentContext } from "@/context/StudentContext";
import { useRouter } from "next/navigation";
import { getResults } from "@/services/api";
import ThinkerLogo from "@/components/ThinkerLogo";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

function ScoreRing({ score }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const radius = 43;
  const circumference = 2 * Math.PI * radius;

  return (
    <svg viewBox="0 0 112 112" className="h-32 w-32" role="img" aria-label={`${safeScore}% fit score`}>
      <circle cx="56" cy="56" r={radius} fill="none" stroke="#e4e7ec" strokeWidth="13" />
      <circle
        cx="56"
        cy="56"
        r={radius}
        fill="none"
        stroke="#5b9cff"
        strokeWidth="13"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - safeScore / 100)}
        transform="rotate(-90 56 56)"
      />
      <text x="56" y="62" textAnchor="middle" className="fill-[#111827] text-[21px] font-bold">
        {Math.round(safeScore)}%
      </text>
    </svg>
  );
}

export default function ResultsPage() {
  const { student, attemptId, clearData } = useContext(StudentContext);
  const router = useRouter();

  const [results, setResults] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("All"); // All, Public, Private

  // Email sending states
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState(student.email || "");
  const [emailStatus, setEmailStatus] = useState(null); // null, "success", "error"
  const [emailMessage, setEmailMessage] = useState("");

  // Fetch results on mount
  useEffect(() => {
    if (!student.studentId || !attemptId) {
      router.push("/student");
      return;
    }

    const fetchResults = async () => {
      try {
        const data = await getResults(attemptId);
        setResults(data);
      } catch (error) {
        setErrorMessage(error.message || "Failed to load results. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchResults();
  }, [student.studentId, attemptId, router]);

  // Filter schools by type
  const filteredSchools = results?.recommended_schools?.filter((school) => {
    if (schoolFilter === "All") return true;
    return school.institution_type === schoolFilter;
  }) || [];

  const handleRetake = () => {
    clearData();
    router.push("/student");
  };

  const handleSendEmail = async () => {
    if (!emailInput.trim()) {
      setEmailStatus("error");
      setEmailMessage("Please enter an email address.");
      return;
    }

    // Simple email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailInput.trim())) {
      setEmailStatus("error");
      setEmailMessage("Please enter a valid email address.");
      return;
    }

    setIsSendingEmail(true);
    setEmailStatus(null);
    setEmailMessage("");

    try {
      const response = await fetch(`${API_BASE_URL}/assessment/attempts/${attemptId}/send-results`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailInput.trim() }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to send email.");
      }

      setEmailStatus("success");
      setEmailMessage("Results sent successfully to " + emailInput.trim() + "!");
    } catch (error) {
      setEmailStatus("error");
      setEmailMessage(error.message || "Failed to send email. Please try again.");
    } finally {
      setIsSendingEmail(false);
    }
  };

  if (isLoading) {
    return (
      <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center py-16">
        <div className="text-center">
          <ThinkerLogo />
          <div className="mt-8 flex flex-col items-center gap-4">
            {/* Animated spinner */}
            <div className="relative w-20 h-20">
              <svg className="w-full h-full text-[#283d7a]" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r="32"
                  fill="none"
                  stroke="#e5e7eb"
                  strokeWidth="6"
                />
                <circle
                  cx="40"
                  cy="40"
                  r="32"
                  fill="none"
                  stroke="#283d7a"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray="201"
                  strokeDashoffset="60"
                  className="animate-spin"
                  style={{
                    animation: "spin 1.5s linear infinite, dash 1.5s ease-in-out infinite",
                  }}
                />
                <style jsx>{`
                  @keyframes spin {
                    to { transform: rotate(360deg); }
                  }
                  @keyframes dash {
                    0% { stroke-dashoffset: 60; }
                    50% { stroke-dashoffset: 140; }
                    100% { stroke-dashoffset: 60; }
                  }
                `}</style>
              </svg>
            </div>
            <p className="text-lg text-gray-600 font-medium">Generating your recommendations...</p>
            <p className="text-sm text-gray-400">Loading your course and school recommendations…</p>
            {/* Progress bar */}
            <div className="w-64 h-2 bg-gray-200 rounded-full overflow-hidden mt-4">
              <div
                className="h-full bg-gradient-to-r from-[#283d7a] to-[#00a8e8] rounded-full animate-pulse"
                style={{ width: "100%" }}
              />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (errorMessage) {
    return (
      <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-md bg-white rounded-2xl p-8 shadow-sm text-center">
          <ThinkerLogo className="mx-auto" />
          <p className="mt-4 text-red-600">{errorMessage}</p>
          <div className="mt-6 flex gap-3 justify-center">
            <button
              onClick={() => router.push("/student")}
              className="rounded-full bg-white border border-gray-400 text-[#50505A] px-9 py-3 text-sm font-bold transition hover:bg-gray-50"
            >
              START OVER
            </button>
            <button
              onClick={handleRetake}
              className="rounded-full bg-[#50505A] px-9 py-3 text-sm font-bold text-white transition hover:bg-[#3f3f47]"
            >
              RETAKE ASSESSMENT
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!results) {
    return null;
  }

  const topProgram = results.recommended_programs?.[0];
  const otherPrograms = results.recommended_programs?.slice(1) || [];

  return (
    <main className="min-h-screen bg-linear-to-r from-[#cdffd8] to-[#94b9ff] py-16 px-6">
      <div className="max-w-5xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold text-[#111827]">Your Course Matches</h1>
            <p className="text-gray-600 mt-1">
              Course suggestions first, then schools that offer them.
            </p>
          </div>
          <ThinkerLogo />
        </div>

        {results.recommendation_mode === "provisional_ai" && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            These course matches are provisional AI guidance based on your assessment and the available program descriptions. They are not counselor-validated. Confirm course details and admissions requirements with each school.
          </div>
        )}

        {topProgram && (
          <section className="mb-10 rounded-3xl bg-[#fffbed] p-6 shadow-lg sm:p-9">
            <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
              <div>
                <p className="text-sm font-semibold text-gray-600">
                  {results.recommendation_mode === "provisional_ai" ? "Provisional Top Recommendation" : "Your Top Recommendation"}
                </p>
                <div className="mt-1 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-3xl font-bold leading-tight text-[#111827] sm:text-4xl">
                      {topProgram.program_name}
                    </h2>
                    <p className="mt-2 text-sm text-gray-600">{topProgram.degree_level}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <div>
                      <p className="text-sm font-medium text-gray-600">
                        {results.recommendation_mode === "provisional_ai" ? "AI fit score" : "Compatibility score"}
                      </p>
                      <p className="text-5xl font-extrabold tracking-tight text-[#111827]">
                        {topProgram.compatibility_score}%
                      </p>
                    </div>
                    <ScoreRing score={topProgram.compatibility_score} />
                  </div>
                </div>

                {topProgram.description && (
                  <p className="mt-5 max-w-2xl text-sm leading-relaxed text-gray-600">
                    {topProgram.description}
                  </p>
                )}

                <div className="mt-7">
                  <h3 className="font-semibold text-gray-700">Why this course?</h3>
                  {topProgram.explanation && (
                    <p className="mt-2 text-sm leading-relaxed text-[#111827]">
                      {topProgram.explanation}
                    </p>
                  )}
                  {topProgram.matched_skills?.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {results.recommendation_mode === "provisional_ai" ? "Your strongest assessed skills" : "Relevant assessed skills"}
                      </p>
                      <ul className="mt-2 space-y-2">
                        {topProgram.matched_skills.map((skill) => (
                          <li key={skill} className="flex items-center gap-2 text-sm font-medium text-[#111827]">
                            <span className="text-xl leading-none text-[#5b9cff]">✓</span>
                            {skill}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold text-[#283d7a]">
                  <span className="rounded-full bg-blue-50 px-3 py-2">Aptitude {topProgram.components.aptitude}%</span>
                  <span className="rounded-full bg-blue-50 px-3 py-2">Interest {topProgram.components.interest}%</span>
                  {topProgram.components.career != null && (
                    <span className="rounded-full bg-blue-50 px-3 py-2">Career {topProgram.components.career}%</span>
                  )}
                </div>
              </div>

              <aside className="border-t border-gray-200 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                <h3 className="text-sm font-semibold text-gray-600">Alternative Recommendations</h3>
                {otherPrograms.length > 0 ? (
                  <ol className="mt-3 space-y-3">
                    {otherPrograms.slice(0, 3).map((program, index) => (
                      <li key={program.academic_program_id} className="flex items-start gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-600 text-xs font-bold text-white">
                          {index + 1}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-medium text-[#111827]">
                          {program.program_name}
                        </span>
                        <span className="shrink-0 text-sm font-extrabold text-[#283d7a]">
                          {program.compatibility_score}%
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-sm text-gray-500">No alternative courses were returned.</p>
                )}

                <div className="mt-8 border-t border-gray-200 pt-5">
                  <h3 className="text-sm font-semibold text-gray-600">Career direction</h3>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-2xl text-[#283d7a]" aria-hidden="true">
                      ↗
                    </span>
                    <div>
                      <p className="font-semibold text-[#111827]">
                        {student.preferredCareer || "Still exploring"}
                      </p>
                      <p className="text-xs text-gray-500">Your selected career preference</p>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </section>
        )}

        {/* Recommended Schools with Filter */}
        <div className="mb-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-[#111827]">
              Recommended Schools in Muntinlupa City
            </h2>

            {/* School Type Filter */}
            <div className="flex gap-2 bg-white rounded-full p-1 shadow-sm">
              {["All", "Public", "Private"].map((type) => (
                <button
                  key={type}
                  onClick={() => setSchoolFilter(type)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    schoolFilter === type
                      ? "bg-[#283d7a] text-white"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <p className="text-gray-600 mb-6">
            Showing {filteredSchools.length} school{filteredSchools.length !== 1 ? "s" : ""} offering your recommended
            program{filteredSchools.length !== 1 ? "s" : ""}.
          </p>

          {filteredSchools.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <p className="text-gray-500">No schools match the selected filter.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSchools.map((school) => (
                <div
                  key={`${school.school_id}-${school.program_id}`}
                  className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <h3 className="text-xl font-bold text-[#111827]">{school.school_name}</h3>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          school.institution_type === "Public"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-purple-100 text-purple-700"
                        }`}
                      >
                        {school.institution_type}
                      </span>
                    </div>
                    <p className="mt-1 text-gray-600">
                      📚 <strong>{school.program_offered}</strong>
                    </p>
                    <p className="mt-1 text-gray-500 text-sm">📍 {school.address}</p>
                    {school.website_url && (
                      <a
                        href={school.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-block text-sm text-[#283d7a] hover:underline"
                      >
                        Visit website →
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Disclaimer */}
        <div className="bg-yellow-50 border-l-4 border-yellow-500 p-5 rounded-lg mb-8">
          <p className="text-sm text-gray-700">
            <strong>Note:</strong> The recommended schools are limited to educational institutions within Muntinlupa
            City that offer the recommended program. Students are encouraged to verify admission requirements and
            program availability directly with the institution.
          </p>
        </div>

        {/* Send Results Email Section */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-8">
          <h3 className="text-lg font-bold text-[#111827] mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-[#283d7a]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            Send Results to Email
          </h3>
          <p className="text-sm text-gray-600 mb-4">
            Enter your email address to receive a copy of these recommendations.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 max-w-md">
            <input
              type="email"
              className="flex-1 rounded-full border border-gray-400 bg-transparent px-5 py-3 text-sm outline-none transition focus:border-[#283d7a]"
              placeholder="Enter your email address"
              value={emailInput}
              onChange={(e) => {
                setEmailInput(e.target.value);
                setEmailStatus(null);
                setEmailMessage("");
              }}
              disabled={isSendingEmail}
            />
            <button
              onClick={handleSendEmail}
              disabled={isSendingEmail || !emailInput.trim()}
              className={`rounded-full px-6 py-3 text-sm font-bold text-white transition whitespace-nowrap ${
                isSendingEmail
                  ? "bg-gray-400 cursor-not-allowed"
                  : "bg-[#283d7a] hover:bg-[#1f315f]"
              }`}
            >
              {isSendingEmail ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Sending...
                </span>
              ) : (
                "SEND RESULTS"
              )}
            </button>
          </div>
          {emailStatus && (
            <p className={`mt-3 text-sm font-medium ${emailStatus === "success" ? "text-green-600" : "text-red-600"}`}>
              {emailMessage}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={handleRetake}
            className="rounded-full bg-white border border-gray-400 text-[#50505A] px-9 py-3 text-sm font-bold transition hover:bg-gray-50"
          >
            RETAKE ASSESSMENT
          </button>
          <button
            onClick={() => router.push("/")}
            className="rounded-full bg-[#50505A] px-9 py-3 text-sm font-bold text-white transition hover:bg-[#3f3f47]"
          >
            BACK TO HOME
          </button>
        </div>
      </div>
    </main>
  );
}
