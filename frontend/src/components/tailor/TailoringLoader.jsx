import { useState, useEffect } from "react";

function StepTracker({ currentStep }) {
  return (
    <div className="tj-stepper">
      <div className={`tj-step ${currentStep >= 1 ? (currentStep > 1 ? "completed" : "active") : ""}`}>
        <span className="tj-step-num">{currentStep > 1 ? "✓" : "1"}</span>
        <span>Add files</span>
      </div>
      <div className="tj-step-line" />
      <div className={`tj-step ${currentStep >= 2 ? (currentStep > 2 ? "completed" : "active") : ""}`}>
        <span className="tj-step-num">{currentStep > 2 ? "✓" : "2"}</span>
        <span>Analyze</span>
      </div>
      <div className="tj-step-line" />
      <div className={`tj-step ${currentStep >= 3 ? "active" : ""}`}>
        <span className="tj-step-num">3</span>
        <span>Review</span>
      </div>
    </div>
  );
}

export default function TailoringLoader({ mode, loaderStepIdx, stage, path }) {
  const [internalStepIdx, setInternalStepIdx] = useState(0);

  const loaderSteps = [
    "Analyzing job requirements & core competencies...",
    "Scanning and matching verified resume qualifications...",
    "Rephrasing & optimizing experience bullets...",
    "Aligning ATS formatting and keyword density...",
    "Synthesizing customized summary & skill matrix...",
    "Finalizing tailored resume structure..."
  ];

  // Cycling secondary message every 15s so it never feels frozen during long AI generation
  useEffect(() => {
    const interval = setInterval(() => {
      setInternalStepIdx((prev) => (prev < loaderSteps.length - 1 ? prev + 1 : prev));
    }, 15000);
    return () => clearInterval(interval);
  }, [loaderSteps.length]);

  const activeIdx = loaderStepIdx !== undefined ? loaderStepIdx : internalStepIdx;
  const currentStepMessage = loaderSteps[Math.min(activeIdx, loaderSteps.length - 1)] || "Processing tailored resume...";
  const progressPercent = Math.min(((activeIdx + 1) / loaderSteps.length) * 100, 95);

  if (mode === "modal") {
    const isScoring = path === "check-fit" || stage === "scoring";
    return (
      <>
        <h3 className="tj-modal-headline">
          {isScoring ? "Analyzing qualifications" : "Tailoring resume"}
        </h3>
        <p className="tj-modal-sub">
          {isScoring
            ? "We are benchmarking your achievements and calculating your ATS score."
            : "Tailoring your resume — this can take up to 90 seconds on free-tier AI models, thanks for your patience."}
        </p>

        <StepTracker currentStep={2} />

        <div className="tj-analyze-container">
          <div className="tj-spinner" />
          <div className="tj-analyze-title">
            {isScoring ? "Analyzing resume qualifications..." : "Tailoring resume for the role..."}
          </div>
          <div className="tj-analyze-desc">
            {isScoring
              ? "This takes about 20-30 seconds. Do not close this modal or refresh the page."
              : "Comprehensive tailoring can take up to 90 seconds on free-tier AI models. Do not close this modal or refresh the page."}
          </div>

          {!isScoring && (
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 animate-pulse mt-4">
              {currentStepMessage}
            </div>
          )}
        </div>
      </>
    );
  }

  // Full perceived tailoring progress loader
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '55vh', width: '100%' }}>
      <div className="tj-compact-loader" style={{ padding: '56px 40px', maxWidth: '520px', margin: '0' }}>
        <div className="mb-6 relative flex items-center justify-center" style={{ width: '80px', height: '80px' }}>
          {/* Outer pulsing ring */}
          <div className="absolute inset-0 rounded-full bg-teal-100/40 dark:bg-teal-900/30 animate-ping" />
          {/* Colored icon */}
          <div className="relative z-10 bg-teal-50 dark:bg-teal-950/40 p-4 rounded-2xl border border-teal-100/50 dark:border-teal-900/30 text-teal-600 dark:text-teal-400">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="animate-pulse">
              <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="m17 14 1.5 1.5L20 14l-1.5-1.5z" fill="currentColor" stroke="none" />
              <line x1="8" y1="13" x2="14" y2="13" />
              <line x1="8" y1="17" x2="16" y2="17" />
            </svg>
          </div>
        </div>

        <div className="tj-analyze-title text-lg" style={{ color: 'var(--v-text)' }}>Tailoring your resume</div>
        <div className="tj-analyze-desc mb-6" style={{ color: 'var(--v-text-muted)', fontSize: '13.5px', marginTop: 4, lineHeight: '1.5' }}>
          Tailoring your resume — this can take up to 90 seconds on free-tier AI models, thanks for your patience.
        </div>

        {/* Perceived Progress Bar */}
        <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden mb-5 relative">
          <div 
            className="bg-teal-600 dark:bg-teal-500 h-2 rounded-full transition-all duration-1000 ease-out" 
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Cycling Status Messages */}
        <div className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 animate-pulse min-h-[1.5rem]">
          {currentStepMessage}
        </div>
      </div>
    </div>
  );
}
