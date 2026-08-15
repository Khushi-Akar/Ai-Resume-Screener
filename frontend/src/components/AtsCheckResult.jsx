import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, CircleAlert } from 'lucide-react';
import { downloadFixedResume } from '../api/client';

export default function AtsCheckResult({ data }) {
  const navigate = useNavigate();
  const { sessionId: routeSessionId } = useParams();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  if (!data) return null;

  const {
    session_id,
    is_parseable,
    sections_detected = [],
    contact_info_found,
    layout_issues = [],
    overall_pass,
    suggestions = []
  } = data;

  const activeSessionId = session_id || routeSessionId;

  const handleDownload = async () => {
    if (!activeSessionId) {
      setDownloadError("No session ID found to download corrected resume.");
      return;
    }
    setDownloading(true);
    setDownloadError('');
    try {
      await downloadFixedResume(activeSessionId);
    } catch (err) {
      let message = 'Could not generate your fixed resume. Please try again.';
      if (err.response && err.response.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed.detail) message = parsed.detail;
        } catch (parseErr) {
          // ignore
        }
      } else if (err.response?.data?.detail) {
        message = err.response.data.detail;
      } else if (err.message) {
        message = err.message;
      }
      setDownloadError(message);
    } finally {
      setDownloading(false);
    }
  };

  // Checklist states
  const missingSections = ["Experience", "Education", "Skills", "Contact"].filter(
    (s) => !sections_detected.includes(s)
  );
  const sectionsPass = missingSections.length === 0;

  const layoutPass = !layout_issues.some(
    (issue) =>
      issue.toLowerCase().includes("column") ||
      issue.toLowerCase().includes("table") ||
      issue.toLowerCase().includes("font") ||
      issue.toLowerCase().includes("paragraph") ||
      issue.toLowerCase().includes("bullet")
  );

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4 animate-in fade-in duration-200">
      {/* Overall Status Banner */}
      <div className={`bg-white dark:bg-gray-800 rounded-2xl border-l-4 ${overall_pass ? 'border-l-green-500' : 'border-l-indigo-500'} border border-gray-200 dark:border-gray-700 p-8 shadow-sm hover:shadow-md transition duration-250 flex flex-col md:flex-row gap-8 items-center md:items-start`}>
        <div className="flex flex-col items-center bg-gray-50 dark:bg-gray-900/50 p-5 rounded-2xl border border-gray-100 dark:border-gray-800 min-w-[160px]">
          <div className={`w-20 h-20 rounded-full flex items-center justify-center ${overall_pass ? 'bg-green-50/80 text-green-600 dark:bg-green-950/30 dark:text-green-400 shadow-lg shadow-green-500/10' : 'bg-indigo-50/80 text-indigo-600 dark:bg-indigo-950/30 dark:text-indigo-400 shadow-lg shadow-indigo-500/10'}`}>
            {overall_pass ? <CheckCircle2 className="w-10 h-10" /> : <CircleAlert className="w-10 h-10" />}
          </div>
          <p className={`text-xl font-extrabold mt-3 tracking-tight ${overall_pass ? 'text-green-750 dark:text-green-400' : 'text-indigo-700 dark:text-indigo-400'}`}>
            {overall_pass ? 'PASSED' : 'ACTION REQUIRED'}
          </p>
          <p className="text-gray-500 dark:text-gray-400 text-xs font-semibold mt-1 tracking-wider uppercase">ATS Status</p>
        </div>

        <div className="flex-1 space-y-3 text-center md:text-left">
          <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            ATS Parseability Check
          </h2>
          <p className="text-gray-650 dark:text-gray-300 text-sm leading-relaxed font-normal">
            {overall_pass
              ? "Excellent work! Your resume structure, layout, and text encoding are optimized for Applicant Tracking Systems (ATS). It is clean, readable, and ready for applications."
              : "We identified structural layout issues, missing sections, or character encoding warnings that could prevent Applicant Tracking Systems (ATS) from parsing your resume correctly. Follow the suggestions below to fix them."}
          </p>
        </div>
      </div>

      {/* Parseability Checklist Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
        <h3 className="font-bold text-gray-850 dark:text-white text-base mb-4 flex items-center gap-2">
          <svg className="w-5 h-5 shrink-0 text-indigo-500" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Parseability Checklist
        </h3>

        <div className="grid gap-3">
          {/* 1. File Format & Readability */}
          <div className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className={`text-lg ${is_parseable ? 'text-green-500' : 'text-red-500'}`}>
                ●
              </span>
              <span className="text-sm font-semibold text-gray-750 dark:text-gray-300">File Type & Text Extractability</span>
            </div>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${is_parseable ? 'bg-green-50 text-green-700 dark:bg-green-950/20' : 'bg-red-50 text-red-700 dark:bg-red-950/20'}`}>
              {is_parseable ? 'PASS' : 'FAIL'}
            </span>
          </div>

          {/* 2. Contact Info */}
          <div className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className={`text-lg ${contact_info_found ? 'text-green-500' : 'text-red-500'}`}>
                ●
              </span>
              <span className="text-sm font-semibold text-gray-750 dark:text-gray-300">Contact Details Found (Email or Phone)</span>
            </div>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${contact_info_found ? 'bg-green-50 text-green-700 dark:bg-green-950/20' : 'bg-red-50 text-red-700 dark:bg-red-950/20'}`}>
              {contact_info_found ? 'PASS' : 'FAIL'}
            </span>
          </div>

          {/* 3. Section Headings */}
          <div className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className={`text-lg ${sectionsPass ? 'text-green-500' : 'text-red-500'}`}>
                ●
              </span>
              <span className="text-sm font-semibold text-gray-750 dark:text-gray-300">
                Standard Section Headings (Experience, Education, Skills, Contact)
              </span>
            </div>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${sectionsPass ? 'bg-green-50 text-green-700 dark:bg-green-950/20' : 'bg-red-50 text-red-700 dark:bg-red-950/20'}`}>
              {sectionsPass ? 'PASS' : `FAIL (${sections_detected.length}/4 detected)`}
            </span>
          </div>

          {/* 4. Layout Sanity */}
          <div className="flex justify-between items-center p-3 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              <span className={`text-lg ${layoutPass ? 'text-green-500' : 'text-red-500'}`}>
                ●
              </span>
              <span className="text-sm font-semibold text-gray-750 dark:text-gray-300">Layout, Column & Font Sanity</span>
            </div>
            <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${layoutPass ? 'bg-green-50 text-green-700 dark:bg-green-950/20' : 'bg-red-50 text-red-700 dark:bg-red-950/20'}`}>
              {layoutPass ? 'PASS' : 'FAIL'}
            </span>
          </div>
        </div>
      </div>

      {/* Suggestions Box */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border-l-4 border-l-indigo-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/30 flex items-center justify-center border border-indigo-100 dark:border-indigo-900/50">
            <svg className="w-5 h-5 text-indigo-600 dark:text-indigo-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Suggestions to Improve
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Actionable checklist to optimize formatting and structure.
            </p>
          </div>
        </div>

        {suggestions.length > 0 ? (
          <div className="grid gap-3">
            {suggestions.map((rec, idx) => (
              <div
                key={idx}
                className="flex gap-4 items-start rounded-xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/10 dark:bg-indigo-950/5 p-4 transition hover:bg-indigo-50/20 dark:hover:bg-indigo-950/10"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                  {idx + 1}
                </span>
                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                  {rec}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400 italic">
            No improvements needed! Your resume has a solid, clean, ATS-compliant layout.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={handleDownload}
            disabled={downloading}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white font-bold py-3.5 rounded-2xl hover:shadow-md transition focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 shadow-sm shadow-indigo-600/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {downloading ? (
              <>
                <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Downloading...
              </>
            ) : (
              "Download ATS-Friendly Resume"
            )}
          </button>

          <button
            onClick={() => navigate('/upload')}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white font-bold py-3.5 rounded-2xl hover:shadow-md transition focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 shadow-sm shadow-indigo-600/25"
          >
            Upload Another Resume
          </button>
        </div>
        {downloadError && (
          <p className="text-red-500 text-xs font-semibold text-center mt-2 animate-in fade-in">
            {downloadError}
          </p>
        )}
      </div>
    </div>
  );
}
