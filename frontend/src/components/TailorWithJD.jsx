import { useState } from "react";
import { tailorForJD, downloadTailoredResume } from "../api/client";

export default function TailorWithJD({ sessionId, defaultJobTitle }) {
  const [jobDescription, setJobDescription] = useState("");
  const [customJobTitle, setCustomJobTitle] = useState(defaultJobTitle || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const canSubmit = !loading;

  const handleTailor = async () => {
    if (!canSubmit || loading) return;
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const data = await tailorForJD(sessionId, jobDescription, customJobTitle);
      setResult(data);
    } catch (err) {
      console.error(err);
      setError(
        err.response?.data?.detail || "Something went wrong while tailoring your resume."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!result?.tailored_id || downloading) return;
    setDownloading(true);
    setError("");

    try {
      await downloadTailoredResume(result.tailored_id);
    } catch (err) {
      console.error(err);
      setError("Failed to download tailored PDF.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-4">
      <div>
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">
          🎯 Tailor Resume to Job Description
        </h3>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Paste the job description of a role you want to apply to. We'll optimize your resume to highlight matching skills and highlight missing keywords.
        </p>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Target Job Title
          </label>
          <input
            type="text"
            value={customJobTitle}
            onChange={(e) => setCustomJobTitle(e.target.value)}
            placeholder="e.g. Senior Software Engineer"
            className="w-full text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Job Description <span className="text-gray-400 font-normal">(Optional)</span>
          </label>
          <textarea
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
            placeholder="Paste job description here..."
            rows={4}
            className="w-full text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-800 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />

        </div>

        {error && (
          <p className="text-red-500 dark:text-red-400 text-xs font-medium">
            ⚠️ {error}
          </p>
        )}

        <button
          onClick={handleTailor}
          disabled={!canSubmit || loading}
          className="w-full sm:w-auto bg-teal-600 dark:bg-teal-500 text-white px-5 py-2.5 rounded-xl font-medium text-sm hover:bg-teal-700 dark:hover:bg-teal-600 disabled:opacity-50 disabled:cursor-not-allowed transition"
        >
          {loading ? "Optimizing & Tailoring..." : "Tailor Resume"}
        </button>
      </div>

      {result && (
        <div className="pt-4 border-t border-gray-100 dark:border-gray-700 space-y-4 animate-in fade-in duration-200">
          <div className="bg-green-50/50 dark:bg-green-950/10 border border-green-100 dark:border-green-900/30 rounded-xl p-4">
            <h4 className="text-sm font-semibold text-green-800 dark:text-green-400">
              ✓ Tailoring Note
            </h4>
            <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
              {result.tailoring_note}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-gray-50/50 dark:bg-gray-900/20 border border-gray-100 dark:border-gray-700 rounded-xl p-4">
              <h5 className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                Matched Keywords
              </h5>
              <div className="flex flex-wrap gap-1.5">
                {result.matched_keywords && result.matched_keywords.length > 0 ? (
                  result.matched_keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400"
                    >
                      {kw}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-gray-400 italic">None matched</span>
                )}
              </div>
            </div>

            <div className="bg-gray-50/50 dark:bg-gray-900/20 border border-gray-100 dark:border-gray-700 rounded-xl p-4">
              <h5 className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                Missing Keywords
              </h5>
              <div className="flex flex-wrap gap-1.5">
                {result.missing_keywords && result.missing_keywords.length > 0 ? (
                  result.missing_keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                    >
                      {kw}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-gray-400 italic">None missing</span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={handleDownload}
            disabled={downloading}
            className="w-full bg-green-600 dark:bg-green-500 text-white px-5 py-2.5 rounded-xl font-medium text-sm hover:bg-green-700 dark:hover:bg-green-600 disabled:opacity-50 transition"
          >
            {downloading ? "Generating tailored PDF..." : "📥 Download Tailored Resume (PDF)"}
          </button>
        </div>
      )}
    </div>
  );
}
