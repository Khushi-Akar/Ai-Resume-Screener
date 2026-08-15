export default function TailoredResumeResult({
  result,
  jobTitle,
  showJdWarning,
  setShowJdWarning,
  handleDownload,
  handleTailorDifferentJob
}) {
  if (!result?.tailoredData) return null;

  return (
    <div className="tj-results-single-col">
      {/* JD Ignored Warning */}
      {result.tailoredData.jd_used === false && showJdWarning && (
        <div className="bg-amber-50 dark:bg-amber-955/25 border border-amber-200 dark:border-amber-900/50 rounded-xl p-4 flex justify-between items-start text-amber-800 dark:text-amber-205 text-xs mb-6">
          <div className="flex gap-2">
            <span className="text-sm">⚠️</span>
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">Job description ignored</p>
              <p className="mt-0.5 opacity-90 leading-relaxed">
                We ignored the job description you provided because it didn't look like a valid posting. 
                Your resume was tailored against typical expectations for this title instead.
              </p>
            </div>
          </div>
          <button 
            onClick={() => setShowJdWarning(false)} 
            className="text-amber-500 hover:text-amber-700 dark:hover:text-amber-200 focus:outline-none ml-2 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      <div className="p-8 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm space-y-6">
        <div className="border-b border-gray-150 dark:border-gray-700 pb-4 flex justify-between items-center flex-wrap gap-4">
          <div>
            <h4 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Tailored Resume Details</h4>
            <div className="text-sm text-gray-600 dark:text-gray-400">
              Role: <span className="font-semibold text-teal-600 dark:text-teal-400">{jobTitle || "Target Role"}</span>
            </div>
          </div>

          {/* Compact Fit Score badge for Path 1 */}
          {result.scoreData && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border border-teal-200/50 dark:border-teal-900/30">
              <span className="w-2 h-2 rounded-full bg-teal-500" />
              Fit Score: {Math.round(result.scoreData.fit_score || 0)}%
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-2">TAILORING SUMMARY</div>
            <p className="text-sm text-gray-750 dark:text-gray-300 leading-relaxed bg-gray-50 dark:bg-gray-900/40 p-4 rounded-xl border border-gray-100 dark:border-gray-800/80">
              {result.tailoredData.tailoring_note}
            </p>
          </div>

          {/* Matched Keywords */}
          {result.tailoredData.matched_keywords?.length > 0 && (
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-2">TAILORED MATCHED KEYWORDS</div>
              <div className="tj-kw-row">
                {result.tailoredData.matched_keywords.map((k, index) => (
                  <span key={`${k}-${index}`} className="tj-kw-matched">{k}</span>
                ))}
              </div>
            </div>
          )}

          {/* Missing Keywords */}
          {result.tailoredData.missing_keywords?.length > 0 && (
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400 mb-2">NOT EVIDENCED IN RESUME</div>
              <div className="tj-kw-row">
                {result.tailoredData.missing_keywords.map((k, index) => (
                  <span key={`${k}-${index}`} className="tj-kw-missing">{k}</span>
                ))}
              </div>
            </div>
          )}

          {/* Empty state keywords fallback */}
          {(!result.tailoredData.matched_keywords || result.tailoredData.matched_keywords.length === 0) &&
           (!result.tailoredData.missing_keywords || result.tailoredData.missing_keywords.length === 0) && (
            <div className="text-xs text-gray-500 dark:text-gray-400 italic bg-gray-50 dark:bg-gray-900/20 p-4 rounded-xl border border-gray-100 dark:border-gray-800/50 leading-relaxed">
              Since this resume was tailored against standard industry expectations for the <strong>{jobTitle || "Target Role"}</strong> position, specific keywords from your target job description were not matched. However, the experience formatting, sections structure, and phrasing have been optimized for general ATS readability.
            </div>
          )}
        </div>

        <div className="flex gap-4 flex-wrap pt-6 border-t border-gray-200 dark:border-gray-700 mt-6">
          <button className="tj-submit" style={{ flex: 1, minWidth: 200 }} onClick={handleDownload}>
            Download tailored resume (PDF)
          </button>
          <button
            type="button"
            className="tj-submit"
            style={{ flex: 1, minWidth: 200 }}
            onClick={handleTailorDifferentJob}
          >
            Tailor for a different job
          </button>
        </div>
      </div>
    </div>
  );
}
