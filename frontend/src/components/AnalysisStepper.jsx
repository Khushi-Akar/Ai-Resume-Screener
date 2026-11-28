import React, { useState, useEffect } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

export default function AnalysisStepper({
  tier = 1,
  title,
  subtitle,
}) {
  const [activeChecklistIdx, setActiveChecklistIdx] = useState(0);

  const tier1Stages = ["Reading PDF", "Checking Structure", "Preparing Report"];
  const tier2Stages = ["Reading Resume", "Analyzing Content", "Preparing Suggestions"];

  const stages = tier === 2 ? tier2Stages : tier1Stages;

  const tier1Checklist = [
    "File type & text extractability",
    "Contact details (email & phone)",
    "Standard section headings (Experience, Education, etc.)",
    "Layout, column & font sanity",
    "Bullet & structure formatting"
  ];

  const tier2Checklist = [
    "Executive summary strength & clarity",
    "Action verbs & sentence phrasing",
    "Quantifiable metrics & impact check",
    "Grammar & passive voice audit",
    "Generating actionable rewrite suggestions"
  ];

  const checklist = tier === 2 ? tier2Checklist : tier1Checklist;

  // Cycle through checklist items as perceived progress advances
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveChecklistIdx((prev) => (prev < checklist.length - 1 ? prev + 1 : prev));
    }, 2200);
    return () => clearInterval(interval);
  }, [checklist.length]);

  // Map active checklist item to active stage (0..2)
  const currentStageIdx = Math.min(
    Math.floor((activeChecklistIdx / checklist.length) * stages.length),
    stages.length - 1
  );

  return (
    <div className="max-w-md mx-auto py-5 px-5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-md text-center animate-in fade-in duration-200 space-y-4">
      {/* 3-Stage Progress Header */}
      <div className="flex items-center justify-center gap-2 px-1">
        {stages.map((stageLabel, idx) => {
          const isCompleted = idx < currentStageIdx;
          const isActive = idx === currentStageIdx;

          return (
            <React.Fragment key={idx}>
              <div className="flex flex-col items-center gap-1">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold transition-all duration-300 ${
                    isCompleted
                      ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/20'
                      : isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 ring-2 ring-indigo-100 dark:ring-indigo-950'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-400 dark:text-gray-500'
                  }`}
                >
                  {isCompleted ? '✓' : idx + 1}
                </div>
                <span
                  className={`text-[10px] font-bold max-w-[80px] leading-tight ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : isCompleted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-gray-400 dark:text-gray-500'
                  }`}
                >
                  {stageLabel}
                </span>
              </div>
              {idx < stages.length - 1 && (
                <div
                  className={`flex-1 h-0.5 max-w-[50px] -mt-4 transition-all duration-500 ${
                    idx < currentStageIdx ? 'bg-emerald-500' : 'bg-gray-200 dark:bg-gray-700'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* Central Spinner & Titles */}
      <div className="space-y-1">
        <div className="relative w-10 h-10 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-indigo-100 dark:border-indigo-950 animate-pulse" />
          <Loader2 className="w-6 h-6 text-indigo-600 dark:text-indigo-400 animate-spin" />
        </div>
        <h3 className="text-base font-extrabold text-gray-900 dark:text-white tracking-tight">
          {title || (tier === 2 ? "Running Deep Content Analysis..." : "Scanning Resume Structure...")}
        </h3>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-xs mx-auto leading-tight">
          {subtitle || (tier === 2 
            ? "Evaluating summary impact, sentence phrasing, missing metrics, and generating rewrite fixes." 
            : "Testing text extractability, detecting column layout issues, and verifying standard section headers.")}
        </p>
      </div>

      {/* Live Interactive Ticking Checklist */}
      <div className="bg-gray-50 dark:bg-gray-900/60 rounded-xl border border-gray-100 dark:border-gray-800 p-3 text-left space-y-2">
        <p className="text-[10px] font-extrabold text-gray-400 dark:text-gray-500 uppercase tracking-widest px-1">
          Live Verification Checklist
        </p>
        <div className="space-y-1.5">
          {checklist.map((item, idx) => {
            const isDone = idx < activeChecklistIdx;
            const isCurrent = idx === activeChecklistIdx;

            return (
              <div
                key={idx}
                className={`flex items-center gap-2.5 p-1.5 rounded-lg transition-all duration-300 ${
                  isCurrent
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50'
                    : 'bg-transparent'
                }`}
              >
                <div className="shrink-0">
                  {isDone ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 animate-spin" />
                  ) : (
                    <div className="w-3.5 h-3.5 rounded-full border-2 border-gray-300 dark:border-gray-600" />
                  )}
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    isDone
                      ? 'text-gray-700 dark:text-gray-300'
                      : isCurrent
                      ? 'text-indigo-700 dark:text-indigo-300 font-bold'
                      : 'text-gray-400 dark:text-gray-500'
                  }`}
                >
                  {item}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
