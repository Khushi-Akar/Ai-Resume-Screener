import { useState } from "react";
import JobTitleSelect from "../JobTitleSelect";
import FileDropzone from "../FileDropzone";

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
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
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

export function LeftMarketingPanel() {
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

export default function TailorForm({
  path,
  setPath,
  jobTitle,
  setJobTitle,
  setDraftJobTitle,
  file,
  setFile,
  setDraftResumeFile,
  setSessionId,
  fileError,
  setFileError,
  attempted,
  setAttempted,
  jobDescription,
  setJobDescription,
  setDraftJobDescription,
  submitting,
  handleSubmit,
  errorMsg,
  setErrorMsg,
  setDraftMode,
  jdPasteMode,
  setJdPasteMode,
  jdFileName,
  setJdFileName,
  fileInputJdRef
}) {
  const [dragActive, setDragActive] = useState(false);

  return (
    <>
      {/* Path Selection Toggle */}
      <div className="tj-mode-toggle">
        <button
          type="button"
          className={`tj-mode-btn ${path === "check-fit" ? "active" : ""}`}
          onClick={() => {
            setPath("check-fit");
            setDraftMode("check-fit");
            setErrorMsg("");
            setAttempted(false);
          }}
        >
          Analyze & Tailor
        </button>
        <button
          type="button"
          className={`tj-mode-btn ${path === "tailor-direct" ? "active" : ""}`}
          onClick={() => {
            setPath("tailor-direct");
            setDraftMode("tailor-direct");
            setErrorMsg("");
            setAttempted(false);
          }}
        >
          Quick Tailor
        </button>
      </div>

      <h3 className="tj-modal-headline">Upload your materials</h3>
      <p className="tj-modal-sub">
        {path === "check-fit"
          ? "Select your target job title and upload your files to get started."
          : "Upload your files and provide a job description to get started."}
      </p>

      <StepTracker currentStep={1} />

      <div className="tj-modal-form-content">
        {/* Target job title: reuse JobTitleSelect */}
        {path === "check-fit" && (
          <div className="tj-upload-card">
            <JobTitleSelect
              value={jobTitle}
              onChange={(val) => {
                setJobTitle(val);
                setDraftJobTitle(val);
              }}
              required={true}
              error={attempted && !jobTitle ? "Target job title is required" : null}
            />
          </div>
        )}

        {/* Resume Upload Card */}
        <div className="tj-upload-card">
          <div className="tj-upload-label">
            <span className="tj-upload-title">
              <FileIcon /> Resume (PDF) <span className="text-red-500">*</span>
            </span>
          </div>
          <FileDropzone
            file={file}
            onFileSelect={(selectedFile) => {
              setFileError("");
              setFile(selectedFile);
              setDraftResumeFile(selectedFile);
              setSessionId(null);
            }}
            onFileRemove={() => {
              setFile(null);
              setDraftResumeFile(null);
              setSessionId(null);
            }}
            onValidationError={(err) => setFileError(err)}
            classNamePrefix="tj"
          />
          {fileError && <div className="tj-field-error">{fileError}</div>}
          {attempted && !file && !fileError && (
            <div className="tj-field-error">Upload your resume as a PDF to continue.</div>
          )}
        </div>

        {/* Job Description Upload Card */}
        <div className="tj-upload-card">
          <div className="tj-upload-label">
            <span className="tj-upload-title">
              <NoteIcon /> Job Description{path === "tailor-direct" && <span className="text-red-500"> *</span>}
            </span>
            <div>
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
                onChange={(e) => {
                  setJobDescription(e.target.value);
                  setDraftJobDescription(e.target.value);
                }}
              />
            </div>
          ) : (
            <div
              className={`tj-dropzone ${dragActive ? "drag-active" : ""} ${jdFileName ? "has-file" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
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
                    <button
                      type="button"
                      className="tj-file-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        setJdFileName("");
                        setJobDescription("");
                        setDraftJobDescription("");
                      }}
                    >
                      remove
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          {attempted && path === "tailor-direct" && !jobDescription && (
            <div className="tj-field-error">Job description is required for Quick Tailor.</div>
          )}
        </div>

        <div className="tj-submit-row">
          <button className="tj-submit" disabled={submitting} onClick={handleSubmit}>
            {path === "check-fit" ? "Analyze Fit" : "Tailor my resume"} <ArrowIcon />
          </button>
          {errorMsg && <div className="tj-submit-error">{errorMsg}</div>}
        </div>
      </div>
    </>
  );
}
