import { Check } from "lucide-react";

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

function ScoreRing({ value, color, size = 64 }) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (value / 100) * c;
  return (
    <div className="tj-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--v-border)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
        />
      </svg>
      <div className="tj-ring-label">{value}</div>
    </div>
  );
}

export default function FitScoreResult({
  result,
  jobTitle,
  submittingTailor,
  handleGetTailoredResume,
  errorMsg
}) {
  if (!result?.scoreData) return null;

  const fitScore = Math.round(result.scoreData.fit_score || 0);
  const ringColor = fitScore >= 70 ? '#0F9D6C' : fitScore >= 50 ? '#E08A2C' : '#E14A3E';

  return (
    <div className="tj-results-grid">
      {/* Left Column: Critique and Recommendations */}
      <div className="tj-results-left">
        {/* Fit Score & Summary Card */}
        <div className="tj-fit-score-banner">
          <div className="tj-fit-score-banner-gauge">
            <ScoreRing value={fitScore} color={ringColor} size={110} />
            <div className="text-sm font-extrabold mt-2.5 tracking-tight" style={{ color: ringColor }}>
              Fit Score: {fitScore}%
            </div>
          </div>
          <div className="tj-fit-score-banner-text">
            <h3 className="text-base font-bold text-gray-900 dark:text-white mb-2">Qualifications Summary</h3>
            <p className="tj-fit-score-banner-summary">
              {result.scoreData.summary}
            </p>
          </div>
        </div>

        {/* Resume Critique / Issues Found */}
        {result.scoreData.mistakes?.length > 0 && (
          <div className="p-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm space-y-4">
            <h4 className="text-lg font-bold text-gray-900 dark:text-white">
              Resume Critique
            </h4>
            <div className="grid gap-3.5">
              {result.scoreData.mistakes.map((mistake, idx) => (
                <div key={idx} className="p-4 border border-red-100 dark:border-red-950/30 bg-red-50/20 dark:bg-red-950/10 rounded-xl text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 px-2.5 py-1 rounded-md font-bold uppercase tracking-wider text-[9px]">
                      {mistake.category || "Issue"}
                    </span>
                  </div>
                  {mistake.quote && (
                    <blockquote className="pl-3 border-l-2 border-red-400 dark:border-red-600 my-2 font-medium italic text-gray-800 dark:text-gray-200 bg-red-50/40 dark:bg-red-950/20 py-1.5 pr-2 rounded-r-md">
                      &ldquo;{mistake.quote}&rdquo;
                    </blockquote>
                  )}
                  <p className="text-gray-600 dark:text-gray-350 leading-relaxed font-medium">
                    {mistake.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actionable Recommendations */}
        {result.scoreData.recommendations?.length > 0 && (
          <div className="p-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm space-y-4">
            <h4 className="text-lg font-bold text-gray-900 dark:text-white">
              ATS Improvement Recommendations
            </h4>
            <div className="grid gap-2.5">
              {result.scoreData.recommendations.map((rec, idx) => (
                <div key={idx} className="flex gap-3 items-start p-3 bg-amber-50/55 dark:bg-amber-955/5 border border-amber-200/30 dark:border-amber-900/20 rounded-xl text-xs">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                    {idx + 1}
                  </span>
                  <p className="text-gray-700 dark:text-gray-350 font-medium leading-relaxed">
                    {rec}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Optimize card, Skills tags, and Metadata */}
      <div className="tj-results-right">
        {/* Optimize & Tailor Card */}
        <div className="p-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm space-y-4">
          <h4 className="text-lg font-bold text-gray-900 dark:text-white">Optimize & Tailor</h4>
          <p className="text-xs text-gray-550 dark:text-gray-450 leading-relaxed mb-5">
            Align your resume with standard ATS parsing expectations for this role. We will rewrite the summary, experience details, and skill sets to match this target job posting perfectly.
          </p>
          <div className="flex gap-4 items-center">
            <button
              className="tj-submit"
              disabled={submittingTailor}
              onClick={handleGetTailoredResume}
            >
              Get Tailored Resume <ArrowIcon />
            </button>
            {errorMsg && <div className="tj-submit-error">{errorMsg}</div>}
          </div>
        </div>

        {/* Skills Analysis */}
        <div className="p-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm space-y-5">
          <h4 className="text-lg font-bold text-gray-900 dark:text-white">Keywords & Skills Profile</h4>
          {/* Matched Skills */}
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1.5 mb-2">
              <Check className="w-3.5 h-3.5 text-teal-650 dark:text-teal-400" strokeWidth={3} /> MATCHED SKILLS
            </div>
            <div className="tj-kw-row">
              {result.scoreData.matched_skills?.length > 0 ? (
                result.scoreData.matched_skills.map((skill, index) => (
                  <span key={`${skill}-${index}`} className="tj-kw-matched">{skill}</span>
                ))
              ) : (
                <span className="text-xs text-gray-450 dark:text-gray-500 italic pl-1">No skills matched.</span>
              )}
            </div>
          </div>

          {/* Missing Skills */}
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5 mb-2">
              <span className="text-red-500 text-base leading-none">•</span> MISSING SKILLS
            </div>
            <div className="tj-kw-row">
              {result.scoreData.missing_skills?.length > 0 ? (
                result.scoreData.missing_skills.map((skill, index) => (
                  <span key={`${skill}-${index}`} className="tj-kw-missing">{skill}</span>
                ))
              ) : (
                <span className="text-xs text-gray-450 dark:text-gray-500 italic pl-1">No missing skills detected.</span>
              )}
            </div>
          </div>
        </div>

        {/* Analyzed Against Card */}
        <div className="p-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm space-y-4">
          <h4 className="text-lg font-bold text-gray-900 dark:text-white">Analyzed Against</h4>
          <div className="space-y-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">Job Title</span>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">{result.scoreData.job_title || jobTitle || "Target Role"}</p>
            </div>
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">Date Analyzed</span>
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mt-0.5">
                {result.scoreData.created_at ? new Date(result.scoreData.created_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric"
                }) : "N/A"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
