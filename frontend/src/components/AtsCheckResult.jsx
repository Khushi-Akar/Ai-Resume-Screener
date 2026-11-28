import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, XCircle, Sparkles } from 'lucide-react';
import { downloadFixedResume } from '../api/client';

function ScoreRing({ value, strokeColor, size = 100 }) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (value / 100) * c;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="currentColor"
          className="text-gray-200 dark:text-gray-700"
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={strokeColor}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-1000 ease-out"
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">
          {value}
        </span>
        <span className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest -mt-1">
          / 100
        </span>
      </div>
    </div>
  );
}

export default function AtsCheckResult({ data, onRunContentAnalysis }) {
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
    suggestions = [],
    ats_score: serverAtsScore
  } = data;

  const activeSessionId = session_id || routeSessionId;

  // 1. Checklist calculations & fallback score if missing from server payload
  const fileTypeScore = is_parseable ? 30 : 0;
  const contactScore = contact_info_found ? 15 : 0;

  const sectionsCount = sections_detected.length;
  const sectionsScore = Math.min(20, sectionsCount * 5);

  const hasColumnTableIssue = layout_issues.some(
    (issue) => issue.toLowerCase().includes("column") || issue.toLowerCase().includes("table")
  );
  const hasFontIssue = layout_issues.some(
    (issue) => issue.toLowerCase().includes("font") || issue.toLowerCase().includes("character") || issue.toLowerCase().includes("encoding")
  );

  let layoutFontScore = 20;
  let layoutFontStatus = 'PASS';
  if (hasColumnTableIssue) {
    layoutFontScore = 0;
    layoutFontStatus = 'FAIL';
  } else if (hasFontIssue) {
    layoutFontScore = 10;
    layoutFontStatus = 'WARNING';
  }

  const hasBulletIssue = layout_issues.some((issue) => issue.toLowerCase().includes("bullet"));
  const hasDenseIssue = layout_issues.some((issue) => issue.toLowerCase().includes("dense"));

  let bulletStructureScore = 15;
  let bulletStructureStatus = 'PASS';
  if (hasBulletIssue && hasDenseIssue) {
    bulletStructureScore = 0;
    bulletStructureStatus = 'FAIL';
  } else if (hasBulletIssue || hasDenseIssue) {
    bulletStructureScore = 7.5;
    bulletStructureStatus = 'WARNING';
  }

  const computedScore = Math.min(100, Math.max(0, Math.round(
    fileTypeScore + contactScore + sectionsScore + layoutFontScore + bulletStructureScore
  )));

  const atsScore = typeof serverAtsScore === 'number' ? serverAtsScore : computedScore;

  // 2. Status Label & Theme Color Mapping
  let statusLabel = 'EXCELLENT';
  let themeColor = '#10B981'; // Emerald 500
  let badgeBg = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800';
  let borderLeft = 'border-l-emerald-500';
  let descriptionText = "Excellent work! Your resume structure, layout, and text encoding are fully optimized for Applicant Tracking Systems (ATS). It is clean, easily readable, and ready for machine parsing.";

  if (atsScore < 60) {
    statusLabel = 'NEEDS WORK';
    themeColor = '#EF4444'; // Red 500
    badgeBg = 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800';
    borderLeft = 'border-l-red-500';
    descriptionText = "We identified critical structural, layout, or parseability issues that will prevent Applicant Tracking Systems (ATS) from reading your resume. Follow the actionable suggestions below to fix them.";
  } else if (atsScore < 80) {
    statusLabel = 'GOOD, SOME IMPROVEMENTS NEEDED';
    themeColor = '#F59E0B'; // Amber 500
    badgeBg = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800';
    borderLeft = 'border-l-amber-500';
    descriptionText = "Your resume is readable by ATS, but contains layout warnings, missing sections, or formatting details that could lower machine extraction accuracy. Implement the suggestions below to optimize it.";
  }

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

  const getStatusIcon = (status) => {
    if (status === 'PASS') return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
    if (status === 'WARNING') return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
    return <XCircle className="w-4 h-4 text-red-500 shrink-0" />;
  };

  const getBadgeStyle = (status) => {
    if (status === 'PASS') return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900';
    if (status === 'WARNING') return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900';
    return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900';
  };

  const isNearPerfect = atsScore >= 90;

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4 animate-in fade-in duration-200">
      {/* Overall Score & Status Banner */}
      <div className={`bg-white dark:bg-gray-800 rounded-2xl border-l-4 ${borderLeft} border border-gray-200 dark:border-gray-700 p-8 shadow-sm hover:shadow-md transition duration-250 flex flex-col md:flex-row gap-8 items-center md:items-start`}>
        <div className="flex flex-col items-center bg-gray-50 dark:bg-gray-900/50 p-5 rounded-2xl border border-gray-100 dark:border-gray-800 min-w-[170px]">
          <ScoreRing value={atsScore} strokeColor={themeColor} size={100} />
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-black uppercase tracking-wide border mt-4 text-center ${badgeBg}`}>
            {statusLabel}
          </span>
          <p className="text-gray-500 dark:text-gray-400 text-[11px] font-semibold mt-1.5 tracking-wider uppercase">
            Parseability Score
          </p>
        </div>

        <div className="flex-1 space-y-3 text-center md:text-left">
          <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
            Parseability Report
          </h2>
          <p className="text-gray-650 dark:text-gray-300 text-sm leading-relaxed font-normal">
            {descriptionText}
          </p>
          <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-3 rounded-xl border border-indigo-100 dark:border-indigo-900/40 text-xs text-indigo-900 dark:text-indigo-300 font-medium">
            💡 <strong>Parseability Scope:</strong> Checks whether ATS software can correctly read and extract your resume's structure — not resume writing quality.
          </div>
        </div>
      </div>

      {/* Weighted Parseability Checklist Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-850 dark:text-white text-base flex items-center gap-2">
            <svg className="w-5 h-5 shrink-0 text-indigo-500" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Weighted Parseability Checklist
          </h3>
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
            Total Score: <strong className="text-gray-900 dark:text-white">{atsScore}/100</strong>
          </span>
        </div>

        <div className="grid gap-3">
          {/* 1. File Type & Text Extractability */}
          <div className="flex justify-between items-center p-3.5 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              {getStatusIcon(is_parseable ? 'PASS' : 'FAIL')}
              <div>
                <span className="text-sm font-semibold text-gray-750 dark:text-gray-300 block">
                  File Type & Text Extractability
                </span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                  Direct text parsing check (Max 30 pts)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                {fileTypeScore}/30 pts
              </span>
              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-md border ${getBadgeStyle(is_parseable ? 'PASS' : 'FAIL')}`}>
                {is_parseable ? 'PASS' : 'FAIL'}
              </span>
            </div>
          </div>

          {/* 2. Contact Details Found */}
          <div className="flex justify-between items-center p-3.5 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              {getStatusIcon(contact_info_found ? 'PASS' : 'FAIL')}
              <div>
                <span className="text-sm font-semibold text-gray-750 dark:text-gray-300 block">
                  Contact Details Found (Email or Phone)
                </span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                  Recruiter contact access check (Max 15 pts)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                {contactScore}/15 pts
              </span>
              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-md border ${getBadgeStyle(contact_info_found ? 'PASS' : 'FAIL')}`}>
                {contact_info_found ? 'PASS' : 'FAIL'}
              </span>
            </div>
          </div>

          {/* 3. Standard Section Headings */}
          <div className="flex justify-between items-center p-3.5 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              {getStatusIcon(sectionsCount === 4 ? 'PASS' : sectionsCount > 0 ? 'WARNING' : 'FAIL')}
              <div>
                <span className="text-sm font-semibold text-gray-750 dark:text-gray-300 block">
                  Standard Section Headings
                </span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                  Experience, Education, Skills, Contact ({sectionsCount}/4 detected, 5 pts each)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                {sectionsScore}/20 pts
              </span>
              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-md border ${getBadgeStyle(sectionsCount === 4 ? 'PASS' : sectionsCount > 0 ? 'WARNING' : 'FAIL')}`}>
                {sectionsCount === 4 ? 'PASS' : `PARTIAL (${sectionsCount}/4)`}
              </span>
            </div>
          </div>

          {/* 4. Layout, Column & Font Sanity */}
          <div className="flex justify-between items-center p-3.5 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              {getStatusIcon(layoutFontStatus)}
              <div>
                <span className="text-sm font-semibold text-gray-750 dark:text-gray-300 block">
                  Layout, Column & Font Sanity
                </span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                  Single-column & font encoding verification (Max 20 pts)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                {layoutFontScore}/20 pts
              </span>
              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-md border ${getBadgeStyle(layoutFontStatus)}`}>
                {layoutFontStatus === 'WARNING' ? 'SOFT WARNING' : layoutFontStatus}
              </span>
            </div>
          </div>

          {/* 5. Bullet & Structure Sanity */}
          <div className="flex justify-between items-center p-3.5 rounded-xl bg-gray-50/50 dark:bg-gray-900/30 border border-gray-100 dark:border-gray-800">
            <div className="flex items-center gap-3">
              {getStatusIcon(bulletStructureStatus)}
              <div>
                <span className="text-sm font-semibold text-gray-750 dark:text-gray-300 block">
                  Bullet & Structure Sanity
                </span>
                <span className="text-[11px] text-gray-400 dark:text-gray-500 font-medium">
                  Standard bullet point usage & text density check (Max 15 pts)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                {bulletStructureScore}/15 pts
              </span>
              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-md border ${getBadgeStyle(bulletStructureStatus)}`}>
                {bulletStructureStatus === 'WARNING' ? 'SOFT WARNING' : bulletStructureStatus}
              </span>
            </div>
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

      {/* Action Buttons & Tier 2 Transition */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-gray-100 dark:border-gray-800">
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          {isNearPerfect ? (
            <button
              onClick={onRunContentAnalysis}
              className="bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-extrabold py-3 px-6 rounded-xl shadow-md hover:shadow-indigo-500/20 transition flex items-center justify-center gap-2 text-sm"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>Run Deep Content Analysis →</span>
            </button>
          ) : (
            <>
              <button
                onClick={onRunContentAnalysis}
                className="bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white font-extrabold py-3 px-6 rounded-xl shadow-md hover:shadow-indigo-500/20 transition flex items-center justify-center gap-2 text-sm"
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Run Deep Content Analysis →</span>
              </button>

              <button
                onClick={handleDownload}
                disabled={downloading}
                className="bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 font-semibold py-2.5 px-4 rounded-xl text-xs transition disabled:opacity-50"
              >
                {downloading ? "Downloading..." : "Download Fixed PDF"}
              </button>
            </>
          )}
        </div>

        <button
          onClick={() => navigate('/upload')}
          className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 px-3 py-2 rounded-lg border border-transparent hover:border-gray-200 dark:hover:border-gray-700 transition"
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
  );
}
