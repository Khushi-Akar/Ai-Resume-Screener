import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, ChevronDown, ChevronUp, Sparkles, FileText, AlertCircle, Quote } from 'lucide-react';

function ScoreRing({ value, strokeColor, size = 90 }) {
  const stroke = 7;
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
        <span className="text-xl font-black tracking-tight text-gray-900 dark:text-white">
          {value}
        </span>
        <span className="text-[9px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest -mt-0.5">
          / 100
        </span>
      </div>
    </div>
  );
}

export default function ContentAnalysisResult({ data, parseabilityScore }) {
  const navigate = useNavigate();
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [expandedCards, setExpandedCards] = useState({});

  if (!data) return null;

  const {
    content_score = 75,
    summary_critique = '',
    flagged_issues = []
  } = data;

  const effectiveParseScore = parseabilityScore !== undefined ? parseabilityScore : data.parseability_score;

  const toggleExpand = (idx) => {
    setExpandedCards((prev) => ({
      ...prev,
      [idx]: !prev[idx]
    }));
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  let contentThemeColor = '#10B981';
  let contentStatusText = 'EXCELLENT IMPACT';
  let contentBadgeBg = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800';

  if (content_score < 65) {
    contentThemeColor = '#EF4444';
    contentStatusText = 'NEEDS WORK';
    contentBadgeBg = 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800';
  } else if (content_score < 80) {
    contentThemeColor = '#F59E0B';
    contentStatusText = 'STRONG, FEW FIXES';
    contentBadgeBg = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800';
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4 animate-in fade-in duration-200">
      {/* Top Banner: Dual Scores (Content Quality Score & Parseability Score) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Content Quality Score (Tier 2) */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl border-l-4 border-l-indigo-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition flex items-center gap-6">
          <ScoreRing value={content_score} strokeColor={contentThemeColor} size={88} />
          <div className="space-y-1.5 flex-1">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide border ${contentBadgeBg}`}>
              {contentStatusText}
            </span>
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white tracking-tight">
              Content Quality Score
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-normal">
              Evaluates summary strength, action verbs, bullet impact, and metrics.
            </p>
          </div>
        </div>

        {/* Card 2: Parseability Score (Tier 1) */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl border-l-4 border-l-emerald-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition flex items-center gap-6">
          {effectiveParseScore !== undefined && effectiveParseScore !== null ? (
            <ScoreRing value={effectiveParseScore} strokeColor="#10B981" size={88} />
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center text-emerald-600 font-extrabold text-xl">
              100%
            </div>
          )}
          <div className="space-y-1.5 flex-1">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800">
              MACHINE READABLE
            </span>
            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white tracking-tight">
              Parseability Score
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 leading-normal">
              Verifies ATS structural parsing, section headings, and layout sanity.
            </p>
          </div>
        </div>
      </div>

      {/* Executive Summary Critique Card */}
      {summary_critique && (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-indigo-100 dark:border-indigo-900/50 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/50">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-gray-900 dark:text-white text-base">
                Executive Summary Audit
              </h4>
              <p className="text-xs text-gray-400 dark:text-gray-500 font-medium">
                Professional narrative & branding assessment
              </p>
            </div>
          </div>
          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed bg-indigo-50/30 dark:bg-indigo-950/20 p-4 rounded-2xl border border-indigo-100/60 dark:border-indigo-900/30 font-medium">
            {summary_critique}
          </p>
        </div>
      )}

      {/* Flagged Content Issues List */}
      <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-gray-900 dark:text-white text-lg flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-indigo-500" />
            Flagged Phrasing & Bullet Improvements
          </h3>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
            {flagged_issues.length} {flagged_issues.length === 1 ? 'Issue' : 'Issues'} Found
          </span>
        </div>

        {flagged_issues.length > 0 ? (
          <div className="space-y-4">
            {flagged_issues.map((item, idx) => {
              const isCollapsed = expandedCards[idx] === false;

              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-gray-200 dark:border-gray-700/80 bg-gray-50/50 dark:bg-gray-900/30 overflow-hidden transition-all duration-200 hover:border-indigo-300 dark:hover:border-indigo-700"
                >
                  {/* Issue Card Header */}
                  <div
                    onClick={() => toggleExpand(idx)}
                    className="p-4 flex items-center justify-between cursor-pointer select-none bg-white dark:bg-gray-800/80 border-b border-gray-100 dark:border-gray-800"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                        {idx + 1}
                      </span>
                      <span className="text-xs font-extrabold uppercase tracking-wide px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-900">
                        {item.category || 'Content Issue'}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-xs hidden sm:inline">
                        "{item.quote}"
                      </span>
                    </div>
                    <button className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                      {isCollapsed ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
                    </button>
                  </div>

                  {/* Issue Card Content */}
                  {!isCollapsed && (
                    <div className="p-5 space-y-4 animate-in fade-in duration-150">
                      {/* Flagged Snippet (Exact Quote) */}
                      <div>
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-400 dark:text-gray-500 block mb-1.5 flex items-center gap-1">
                          <Quote className="w-3.5 h-3.5 text-indigo-500" /> Quoted from your resume:
                        </span>
                        <div className="bg-red-50/60 dark:bg-red-950/20 border-l-4 border-l-red-500 border border-red-100 dark:border-red-900/40 p-3 rounded-xl text-xs font-medium text-red-900 dark:text-red-200 italic">
                          "{item.quote}"
                        </div>
                      </div>

                      {/* Explanation */}
                      <div>
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-400 dark:text-gray-500 block mb-1">
                          Why this needs improvement:
                        </span>
                        <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                          {item.explanation}
                        </p>
                      </div>

                      {/* Applied Suggested Rewrite Box */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" /> High-Impact Suggested Fix:
                          </span>
                          <button
                            onClick={() => handleCopy(item.suggested_fix, idx)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition"
                          >
                            {copiedIdx === idx ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied to Clipboard
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copy Fix
                              </>
                            )}
                          </button>
                        </div>
                        <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 p-4 rounded-xl text-xs font-semibold text-emerald-950 dark:text-emerald-200 leading-relaxed flex justify-between items-center gap-4">
                          <span>{item.suggested_fix}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400 italic text-center py-6">
            No writing or phrasing issues flagged! Your resume content uses strong action verbs and metrics.
          </p>
        )}
      </div>

      <div className="flex justify-center pt-2">
        <button
          onClick={() => navigate('/upload')}
          className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
        >
          Upload Another Resume
        </button>
      </div>
    </div>
  );
}
