import { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { uploadAndScore, tailorForJD, downloadTailoredResume } from "../api/client";
import { Check } from "lucide-react";
import JobTitleSelect from "../components/JobTitleSelect";
import { useDraft } from "../context/DraftContext";
import "./TailorPage.css";



const MAX_FILE_BYTES = 5 * 1024 * 1024;


const FileIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M6 3h8l5 5v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z" /><path d="M14 3v5h5" />
  </svg>
);
const NoteIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M4 5h16v11H8l-4 4V5z" /><path d="M8 9h8M8 12h5" />
  </svg>
);
const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
const ArrowRightSmall = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

const StarIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);
const ShieldCheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="M9 11l2 2 4-4" />
  </svg>
);
const SparklesIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6l2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6l2.1-2.1" />
  </svg>
);

function DocIcon({ state }) {
  const stroke = state === "done" ? "#0F9D6C" : state === "active" ? "#0D9488" : "#CBD5E1";
  return (
    <div className="tj-doc-icon">
      <svg viewBox="0 0 46 58" fill="none">
        <rect x="1" y="1" width="44" height="56" rx="4" stroke={stroke} strokeWidth="1.6" />
        <path d="M9 16h20M9 24h28M9 32h28M9 40h18" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity="0.75" />
      </svg>
    </div>
  );
}

// --- Score ring used inside the static demo mockup ---
function ScoreRing({ value, color, size = 64 }) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (value / 100) * c;
  return (
    <div className="tj-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#E2E8F0" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
        />
      </svg>
      <div className="tj-ring-label">{value}</div>
    </div>
  );
}

// --- Static illustrative demo — not connected to real data ---
function DemoMockup({ onCtaClick }) {
  return (
    <div className="tj-demo">
      <div className="tj-demo-chrome">
        <span className="tj-demo-dot" /><span className="tj-demo-dot" /><span className="tj-demo-dot" />
        <span className="tj-demo-url">resumeai.app/tailor-preview</span>
      </div>
      <div className="tj-demo-body">
        <div className="tj-demo-resume">
          <p className="tj-demo-name">Aditi Verma</p>
          <p className="tj-demo-role">Backend Engineer</p>
          <p className="tj-demo-applying">Applying to: Senior Backend Engineer, TechCorp</p>

          <div className="tj-demo-section-label">EXPERIENCE</div>
          <div className="tj-demo-bullet">
            <span>Built <span className="tj-demo-bullet-highlight">REST APIs handling 2M+ requests/day</span> using Python and Redis caching.</span>
            <span className="tj-demo-tag">JD match</span>
          </div>
          <div className="tj-demo-bullet">
            <span>Migrated legacy services to a microservices architecture.</span>
          </div>

          <div className="tj-demo-section-label" style={{ marginTop: 10 }}>SKILLS</div>
          <div className="tj-demo-skills">
            <span className="tj-demo-skill matched">Python</span>
            <span className="tj-demo-skill matched">Redis</span>
            <span className="tj-demo-skill">Docker</span>
            <span className="tj-demo-skill">PostgreSQL</span>
          </div>
        </div>

        <div className="tj-demo-score">
          <div className="tj-score-row">
            <div>
              <ScoreRing value={52} color="#E14A3E" />
              <div className="tj-ring-caption" style={{ color: "#E14A3E" }}>BEFORE</div>
            </div>
            <span className="tj-arrow"><ArrowIcon /></span>
            <div>
              <ScoreRing value={91} color="#0F9D6C" />
              <div className="tj-ring-caption" style={{ color: "#0F9D6C" }}>AFTER</div>
            </div>
          </div>
          <button className="tj-demo-cta" onClick={onCtaClick} type="button">
            Try it on your resume <ArrowRightSmall />
          </button>
        </div>
      </div>
    </div>
  );
}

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

function LeftMarketingPanel() {
  return (
    <div className="tj-modal-left">
      <div>
        <div className="tj-modal-badge">POWERED BY AI</div>
        <h2 className="tj-modal-left-headline">Perfect resumes.<br />Every single time.</h2>
        <p className="tj-modal-left-subtext">
          Optimize your resume for applicant tracking systems by automatically matching your real experience with the target job posting.
        </p>
      </div>
      <div className="tj-modal-bullets">
        <div className="tj-modal-bullet">
          <span className="tj-modal-bullet-icon"><StarIcon /></span>
          <div className="tj-modal-bullet-text">
            <span className="tj-modal-bullet-title">ATS Benchmarked</span>
            <span className="tj-modal-bullet-desc">Align your resume keywords with exact job requirements.</span>
          </div>
        </div>
        <div className="tj-modal-bullet">
          <span className="tj-modal-bullet-icon"><ShieldCheckIcon /></span>
          <div className="tj-modal-bullet-text">
            <span className="tj-modal-bullet-title">100% Truthful</span>
            <span className="tj-modal-bullet-desc">We re-prioritize and reframe your real experiences—no fabrications.</span>
          </div>
        </div>
        <div className="tj-modal-bullet">
          <span className="tj-modal-bullet-icon"><SparklesIcon /></span>
          <div className="tj-modal-bullet-text">
            <span className="tj-modal-bullet-title">High-Impact Edits</span>
            <span className="tj-modal-bullet-desc">Improve readability and highlight key achievements.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TailorPage() {
  const location = useLocation();
  const {
    draftResumeFile,
    setDraftResumeFile,
    draftJobTitle,
    setDraftJobTitle,
    draftJobDescription,
    setDraftJobDescription,
    draftSourcePath,
    clearDraft,
  } = useDraft();

  const [jobTitle, setJobTitle] = useState("");
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stage, setStage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [result, setResult] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [jdPasteMode, setJdPasteMode] = useState(false);
  const [jdFileName, setJdFileName] = useState("");
  const [showJdWarning, setShowJdWarning] = useState(true);
  const fileInputRef = useRef(null);
  const fileInputJdRef = useRef(null);

  // Restore draft on mount if applicable
  useEffect(() => {
    if (draftSourcePath === location.pathname) {
      if (draftResumeFile) setFile(draftResumeFile);
      if (draftJobTitle) setJobTitle(draftJobTitle);
      if (draftJobDescription) setJobDescription(draftJobDescription);
      clearDraft();
    }
  }, [draftSourcePath, location.pathname, draftResumeFile, draftJobTitle, draftJobDescription, clearDraft]);

  const acceptFile = (f) => {
    if (!f) return;
    setFileError("");
    if (f.type !== "application/pdf") { setFileError("Only PDF files are supported."); return; }
    if (f.size > MAX_FILE_BYTES) { setFileError("File is larger than 5MB."); return; }
    setFile(f);
    
    // Read the file as an ArrayBuffer to create a persistent in-memory copy.
    // This prevents the browser from revoking access to the underlying file path
    // when the file input element is unmounted during the login redirect flow.
    const reader = new FileReader();
    reader.onload = () => {
      const arrayBuffer = reader.result;
      const safeBlob = new Blob([arrayBuffer], { type: f.type });
      const safeFile = new File([safeBlob], f.name, { type: f.type, lastModified: f.lastModified });
      setFile(safeFile);
      setDraftResumeFile(safeFile);
    };
    reader.readAsArrayBuffer(f);
  };

  const handleDrop = (e) => { e.preventDefault(); setDragActive(false); acceptFile(e.dataTransfer.files?.[0]); };

  const requiredMet = Boolean(jobTitle) && Boolean(file);

  const handleSubmit = async () => {
    if (submitting) return;
    if (!requiredMet) { setAttempted(true); return; }
    setSubmitting(true);
    setErrorMsg("");
    setResult(null);
    setShowJdWarning(true);
    let currentPhase = "scoring";
    try {
      setStage("scoring");
      // Call uploadAndScore with generateQuestions = false to save LLM API resources
      const scoreData = await uploadAndScore(file, jobTitle, jobDescription, false);
      if (!scoreData?.session_id) throw new Error("Could not score resume qualifications.");
      
      currentPhase = "tailoring";
      setStage("tailoring");
      const tailored = await tailorForJD(scoreData.session_id, jobDescription, jobTitle);
      if (!tailored?.tailored_id) throw new Error("Could not tailor resume text for target job.");
      
      clearDraft();
      setResult({
        scoreData,
        tailoredData: tailored
      });
    } catch (err) {
      const phase = currentPhase === "scoring" ? "Resume scoring failed" : "Resume tailoring failed";
      const detail = err.response?.data?.detail || err.message || "Something went wrong.";
      if (err.code === "ECONNABORTED" || err.message?.toLowerCase().includes("timeout") || err.response?.status === 504) {
        setErrorMsg(`${phase}: The AI service took too long to respond. Please try again.`);
      } else {
        setErrorMsg(`${phase}: ${detail}`);
      }
    } finally {
      setSubmitting(false);
      setStage("");
    }
  };

  const handleDownload = async () => {
    if (!result?.tailoredData) return;
    try { await downloadTailoredResume(result.tailoredData.tailored_id); }
    catch (err) { setErrorMsg(err.response?.data?.detail || err.message || "Download failed."); }
  };

  const currentStep = result ? 3 : (submitting ? 2 : 1);

  return (
    <div className="tj-page">
      <div className="tj-shell">
        {/* HERO */}
        <div className="tj-hero">
          <div>
            <div className="tj-eyebrow">TAILOR WITH JD</div>
            <h1 className="tj-title">
              One resume, <em>every job posting.</em>
            </h1>
            <p className="tj-sub">
              Upload your resume and paste the job you're applying to. We'll reorder and reframe your
              real experience to match it — nothing invented, only re-prioritized.
            </p>
            <button className="tj-cta" onClick={() => setIsModalOpen(true)} type="button">
              Tailor My Resume — See Results Free <ArrowIcon />
            </button>
            <p className="tj-cta-note">No card required · your original resume stays unchanged</p>
          </div>
          <DemoMockup onCtaClick={() => setIsModalOpen(true)} />
        </div>

        {/* MODAL OVERLAY */}
        {isModalOpen && (
          <div className="tj-modal-overlay" onClick={() => setIsModalOpen(false)}>
            <div className="tj-modal-container" onClick={(e) => e.stopPropagation()}>
              <button className="tj-modal-close" onClick={() => setIsModalOpen(false)} aria-label="Close modal">×</button>

              <LeftMarketingPanel />

              <div className="tj-modal-right">
                <div className="tj-modal-eyebrow">STEP-BY-STEP OPTIMIZER</div>

                {/* Step 1: Add files */}
                {currentStep === 1 && (
                  <>
                    <h3 className="tj-modal-headline">Upload your materials</h3>
                    <p className="tj-modal-sub">
                      Select your target job title and upload your files to get started.
                    </p>

                    <StepTracker currentStep={1} />

                    <div className="tj-modal-form-content">
                      {/* Target job title: reuse JobTitleSelect */}
                      <div className="tj-upload-card">
                        <JobTitleSelect
                          value={jobTitle}
                          onChange={(val) => { setJobTitle(val); setDraftJobTitle(val); }}
                          required={true}
                          error={attempted && !jobTitle ? "Target job title is required" : null}
                        />
                      </div>

                      {/* Resume Upload Card */}
                      <div className="tj-upload-card">
                        <div className="tj-upload-label">
                          <span className="tj-upload-title">
                            <FileIcon /> Resume (PDF)
                          </span>
                          <span className="tj-req">required</span>
                        </div>
                        <div
                          className={`tj-dropzone ${dragActive ? "drag-active" : ""} ${file ? "has-file" : ""}`}
                          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                          onDragLeave={() => setDragActive(false)}
                          onDrop={handleDrop}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <input ref={fileInputRef} type="file" accept="application/pdf" className="tj-file-input"
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => acceptFile(e.target.files?.[0])} />
                          {!file ? (
                            <>
                              <DocIcon state={dragActive ? "active" : "idle"} />
                              <p className="tj-drop-title">Drag your PDF here, or <span>browse</span></p>
                              <p className="tj-drop-sub">PDF ONLY · MAX 5MB</p>
                            </>
                          ) : (
                            <>
                              <DocIcon state="done" />
                              <div className="tj-file-result">
                                <span className="tj-file-name">{file.name}</span>
                                <button type="button" className="tj-file-remove"
                                  onClick={(e) => { e.stopPropagation(); setFile(null); setDraftResumeFile(null); }}>remove</button>
                              </div>
                            </>
                          )}
                        </div>
                        {fileError && <div className="tj-field-error">{fileError}</div>}
                        {attempted && !file && !fileError && <div className="tj-field-error">Upload your resume as a PDF to continue.</div>}
                      </div>

                      {/* Job Description Upload Card */}
                      <div className="tj-upload-card">
                        <div className="tj-upload-label">
                          <span className="tj-upload-title">
                            <NoteIcon /> Job Description
                          </span>
                          <div>
                            <span className="tj-opt" style={{ marginRight: 8, fontSize: '10.5px', fontWeight: '700', color: 'var(--v-text-muted)', background: 'var(--v-surface-2)', border: '1px solid var(--v-border-strong)', padding: '2px 8px', borderRadius: '999px' }}>optional</span>
                            <button
                              type="button"
                              className="tj-textarea-toggle-btn"
                              onClick={() => setJdPasteMode(!jdPasteMode)}
                            >
                              {jdPasteMode ? "Upload file instead" : "Paste text instead"}
                            </button>
                          </div>
                        </div>

                        {jdPasteMode ? (
                          <div className="tj-textarea-box">
                            <textarea
                              className="tj-textarea"
                              placeholder="Paste the full job description text you're applying to..."
                              value={jobDescription}
                              onChange={(e) => { setJobDescription(e.target.value); setDraftJobDescription(e.target.value); }}
                            />
                          </div>
                        ) : (
                          <div
                            className={`tj-dropzone ${dragActive ? "drag-active" : ""} ${jdFileName ? "has-file" : ""}`}
                            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                            onDragLeave={() => setDragActive(false)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDragActive(false);
                              const f = e.dataTransfer.files?.[0];
                              if (f) {
                                setJdFileName(f.name);
                                const reader = new FileReader();
                                reader.onload = (evt) => {
                                  const text = evt.target.result || "";
                                  setJobDescription(text);
                                  setDraftJobDescription(text);
                                };
                                reader.readAsText(f);
                              }
                            }}
                            onClick={() => fileInputJdRef.current?.click()}
                          >
                            <input
                              ref={fileInputJdRef}
                              type="file"
                              accept=".txt"
                              className="tj-file-input"
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  setJdFileName(f.name);
                                  const reader = new FileReader();
                                  reader.onload = (evt) => {
                                    const text = evt.target.result || "";
                                    setJobDescription(text);
                                    setDraftJobDescription(text);
                                  };
                                  reader.readAsText(f);
                                }
                              }}
                            />
                            {!jdFileName ? (
                              <>
                                <DocIcon state={dragActive ? "active" : "idle"} />
                                <p className="tj-drop-title">Drag your job description .txt here, or <span>browse</span></p>
                                <p className="tj-drop-sub">TXT ONLY · MAX 5MB</p>
                              </>
                            ) : (
                              <>
                                <DocIcon state="done" />
                                <div className="tj-file-result">
                                  <span className="tj-file-name">{jdFileName}</span>
                                  <button type="button" className="tj-file-remove"
                                    onClick={(e) => { e.stopPropagation(); setJdFileName(""); setJobDescription(""); setDraftJobDescription(""); }}>remove</button>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                      </div>

                      <div className="tj-submit-row">
                        <button className="tj-submit" disabled={submitting} onClick={handleSubmit}>
                          Tailor my resume <ArrowIcon />
                        </button>
                        {errorMsg && <div className="tj-submit-error">{errorMsg}</div>}
                      </div>
                    </div>
                  </>
                )}

                {/* Step 2: Analyze */}
                {currentStep === 2 && (
                  <>
                    <h3 className="tj-modal-headline">Analyzing & tailoring</h3>
                    <p className="tj-modal-sub">
                      We are benchmarking your achievements and aligning your experience to the job posting.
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
                )}

                {/* Step 3: Review */}
                {currentStep === 3 && (() => {
                  const score = Math.round(result.scoreData.fit_score || 0);
                  const scoreColor =
                    score >= 70 ? '#0F9D6C' :
                    score >= 50 ? '#E08A2C' :
                    '#E14A3E';

                  return (
                    <>
                      <h3 className="tj-modal-headline">Your tailored resume is ready</h3>
                      <p className="tj-modal-sub">
                        We have successfully re-prioritized your experiences to highlight the matching skills.
                      </p>

                      <StepTracker currentStep={3} />

                      <div className="tj-card" style={{ padding: 0, border: "none", boxShadow: "none" }}>
                        {/* JD Ignored Warning */}
                        {result.tailoredData.jd_used === false && showJdWarning && (
                          <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-250 dark:border-amber-900/50 rounded-xl p-4 mb-4 flex justify-between items-start text-amber-850 dark:text-amber-300 text-xs">
                            <div className="flex gap-2">
                              <span className="text-sm">⚠️</span>
                              <div>
                                <p className="font-semibold text-gray-900 dark:text-white">Job description ignored</p>
                                <p className="mt-0.5 opacity-90 leading-relaxed">We ignored the job description you provided because it didn't look like a valid posting. Your resume was tailored against typical expectations for this title instead.</p>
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

                        {/* Fit Score Gauge & Summary Card */}
                        <div className="flex flex-col items-center justify-center p-5 bg-gray-50/50 dark:bg-gray-900/30 border border-gray-150 dark:border-gray-800 rounded-2xl mb-6 shadow-sm">
                          <ScoreRing value={score} color={scoreColor} size={90} />
                          <div className="text-sm font-extrabold mt-3 tracking-tight" style={{ color: scoreColor }}>
                            Fit Score: {score}%
                          </div>
                          <p className="text-xs text-gray-550 dark:text-gray-400 text-center mt-2 leading-relaxed font-medium">
                            {result.scoreData.summary}
                          </p>
                        </div>

                        {/* Skills Comparison */}
                        <div className="space-y-4 mb-6">
                          {/* Matched Skills */}
                          <div>
                            <div className="tj-kw-label text-green-700 dark:text-green-450 flex items-center gap-1.5 font-bold">
                              <Check className="w-3.5 h-3.5 text-green-600 dark:text-green-400" strokeWidth={3} /> MATCHED SKILLS
                            </div>
                            <div className="tj-kw-row">
                              {result.scoreData.matched_skills?.length > 0 ? (
                                result.scoreData.matched_skills.map((skill) => (
                                  <span key={skill} className="tj-kw-matched">{skill}</span>
                                ))
                              ) : (
                                <span className="text-xs text-gray-400 dark:text-gray-500 italic pl-1">No skills matched.</span>
                              )}
                            </div>
                          </div>

                          {/* Missing Skills */}
                          <div>
                            <div className="tj-kw-label text-red-650 dark:text-red-400 flex items-center gap-1.5 font-bold">
                              <span className="text-red-500 text-base leading-none">•</span> MISSING SKILLS
                            </div>
                            <div className="tj-kw-row">
                              {result.scoreData.missing_skills?.length > 0 ? (
                                result.scoreData.missing_skills.map((skill) => (
                                  <span key={skill} className="tj-kw-missing">{skill}</span>
                                ))
                              ) : (
                                <span className="text-xs text-gray-400 dark:text-gray-500 italic pl-1">No missing skills detected.</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Resume Mistakes & Critique */}
                        {result.scoreData.mistakes?.length > 0 && (
                          <div className="space-y-3 mb-6">
                            <div className="tj-kw-label text-red-600 dark:text-red-400 font-bold">DETECTOR CRITIQUE & MISTAKES</div>
                            <div className="grid gap-3">
                              {result.scoreData.mistakes.map((mistake, idx) => (
                                <div key={idx} className="p-3 border border-red-100 dark:border-red-950/40 bg-red-50/10 dark:bg-red-950/5 rounded-xl text-xs space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[9px]">
                                      {mistake.category || "Mistake"}
                                    </span>
                                  </div>
                                  {mistake.quote && (
                                    <p className="font-semibold italic text-gray-800 dark:text-gray-200 pl-2 border-l-2 border-red-300 dark:border-red-800 my-1">
                                      &ldquo;{mistake.quote}&rdquo;
                                    </p>
                                  )}
                                  <p className="text-gray-655 dark:text-gray-350 leading-relaxed font-medium">
                                    {mistake.explanation}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Actionable Recommendations */}
                        {result.scoreData.recommendations?.length > 0 && (
                          <div className="space-y-3 mb-6">
                            <div className="tj-kw-label text-amber-700 dark:text-amber-400 font-bold">ATS IMPROVEMENT RECOMMENDATIONS</div>
                            <div className="grid gap-2">
                              {result.scoreData.recommendations.map((rec, idx) => (
                                <div key={idx} className="flex gap-2.5 items-start p-3 bg-amber-50/10 dark:bg-amber-950/5 border border-amber-100/50 dark:border-amber-900/20 rounded-xl text-xs">
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40 text-[10px] font-extrabold text-amber-700 dark:text-amber-300">
                                    {idx + 1}
                                  </span>
                                  <p className="text-gray-700 dark:text-gray-300 font-medium leading-relaxed">
                                    {rec}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tailored keywords & notes */}
                        <div className="border-t border-gray-150 dark:border-gray-750 pt-4 mt-6">
                          <div className="tj-selected" style={{ marginBottom: 16 }}>
                            <span>Tailored for: {jobTitle}</span>
                          </div>
                          <p className="tj-result-note text-xs text-gray-600 dark:text-gray-350 leading-relaxed mb-4 bg-gray-50 dark:bg-gray-900/40 p-3 rounded-xl border border-gray-100 dark:border-gray-800/80">
                            <strong>Note:</strong> {result.tailoredData.tailoring_note}
                          </p>

                          {result.tailoredData.matched_keywords?.length > 0 && (
                            <>
                              <div className="tj-kw-label text-teal-700 dark:text-teal-400 font-bold">TAILORED MATCHED KEYWORDS</div>
                              <div className="tj-kw-row mb-4">
                                {result.tailoredData.matched_keywords.map((k) => (
                                  <span key={k} className="tj-kw-matched">{k}</span>
                                ))}
                              </div>
                            </>
                          )}

                          {result.tailoredData.missing_keywords?.length > 0 && (
                            <>
                              <div className="tj-kw-label text-gray-500 dark:text-gray-400 font-bold">NOT EVIDENCED IN RESUME</div>
                              <div className="tj-kw-row mb-6">
                                {result.tailoredData.missing_keywords.map((k) => (
                                  <span key={k} className="tj-kw-missing">{k}</span>
                                ))}
                              </div>
                            </>
                          )}
                        </div>

                        <div className="tj-submit-row">
                          <button className="tj-submit" onClick={handleDownload}>Download tailored resume (PDF)</button>
                          <button
                            type="button"
                            className="tj-submit-secondary"
                            onClick={() => { setResult(null); setJobDescription(""); setFile(null); setJobTitle(""); setJdFileName(""); setAttempted(false); setShowJdWarning(true); }}
                          >
                            Tailor for a different job
                          </button>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
