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
  const loaderSteps = [
    "Reading your resume...",
    "Matching against job requirements...",
    "Identifying keyword optimization opportunities...",
    "Aligning experience descriptions...",
    "Finalizing tailored content..."
  ];

  if (mode === "modal") {
    return (
      <>
        <h3 className="tj-modal-headline">
          {path === "check-fit" ? "Analyzing qualifications" : "Tailoring resume"}
        </h3>
        <p className="tj-modal-sub">
          {path === "check-fit"
            ? "We are benchmarking your achievements and calculating your ATS score."
            : "We are aligning your experience with the target job posting."}
        </p>

        <StepTracker currentStep={2} />

        <div className="tj-analyze-container">
          <div className="tj-spinner" />
          <div className="tj-analyze-title">
            {stage === "scoring" ? "Analyzing resume qualifications..." : "Tailoring resume for the role..."}
          </div>
          <div className="tj-analyze-desc">
            This takes about 30 seconds. Do not close this modal or refresh the page.
          </div>
        </div>
      </>
    );
  }

  // Otherwise, render full perceived tailoring progress loader
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '55vh', width: '100%' }}>
      <div className="tj-compact-loader" style={{ padding: '56px 40px', maxWidth: '500px', margin: '0' }}>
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
        <div className="tj-analyze-desc mb-6" style={{ color: 'var(--v-text-muted)', fontSize: '13.5px', marginTop: 4 }}>
          Aligning your experiences with target job keywords. This takes about 30 seconds.
        </div>

        {/* Perceived Progress Bar */}
        <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden mb-6 relative">
          <div 
            className="bg-teal-600 dark:bg-teal-500 h-2 rounded-full transition-all duration-1000 ease-out" 
            style={{ width: `${(loaderStepIdx + 1) * 20}%` }}
          />
        </div>

        {/* Cycling Status Messages */}
        <div className="text-xs font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 animate-pulse">
          {loaderSteps[loaderStepIdx] || "Processing..."}
        </div>
      </div>
    </div>
  );
}
