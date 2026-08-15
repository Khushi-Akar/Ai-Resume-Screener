import { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { uploadAndScore } from "../api/client";
import JobTitleSelect from "../components/JobTitleSelect";
import { useDraft } from "../context/DraftContext";
import FileDropzone from "../components/FileDropzone";
import "./InterviewPrep.css";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function DocIcon({ state }) {
  const stroke = state === "done" ? "#10B981" : state === "active" ? "#F59E0B" : "#cbd5e1";
  return (
    <div className="ip-doc-icon">
      <svg viewBox="0 0 46 58" fill="none" style={{ width: 34, height: 42 }}>
        <rect x="1" y="1" width="44" height="56" rx="4" stroke={stroke} strokeWidth="2" />
        <path d="M9 16h20M9 24h28M9 32h28M9 40h18" stroke={stroke} strokeWidth="2" strokeLinecap="round" opacity="0.75" />
      </svg>
    </div>
  );
}

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
  </svg>
);

export default function InterviewPrep() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    draftResumeFile,
    setDraftResumeFile,
    draftJobTitle,
    setDraftJobTitle,
    draftJobDescription,
    setDraftJobDescription,
    draftSourcePath,
    setDraftSourcePath,
    clearDraft,
  } = useDraft();

  const [jobTitle, setJobTitle] = useState("");
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [jdFileName, setJdFileName] = useState("");
  const [jdPasteMode, setJdPasteMode] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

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

  const handleSubmit = async () => {
    setAttempted(true);
    if (!file || !jobTitle) return;
    setSubmitting(true);
    setErrorMsg("");
    try {
      const data = await uploadAndScore(file, jobTitle, jobDescription, true);
      if (data && data.session_id) {
        clearDraft();
        navigate(`/interview/${data.session_id}`);
      } else {
        throw new Error("Failed to initialize interview session.");
      }
    } catch (err) {
      if (err.response?.status === 401) {
        setDraftResumeFile(file);
        setDraftJobTitle(jobTitle);
        setDraftJobDescription(jobDescription);
        setDraftSourcePath(location.pathname);
        return;
      }
      setErrorMsg(err.response?.data?.detail || err.message || "Failed to initialize interview.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ip-page">
      <div className="ip-shell">
        {/* HERO */}
        <div className="ip-hero">
          {/* Left Column: Marketing Info */}
          <div className="ip-marketing">
            <span className="ip-badge">Practice Mode</span>
            <h1 className="ip-sidebar-title">Conversational AI <em>Interview.</em></h1>
            <p className="ip-sidebar-desc">
              Benchmark your readiness with dynamic technical and behavioral questions generated directly from your resume and target role details.
            </p>
            <div className="ip-bullets">
              <div className="ip-bullet">
                <span className="ip-bullet-check">✓</span>
                <span><strong>AI Persona</strong>: Interactive follow-ups based on your answers</span>
              </div>
              <div className="ip-bullet">
                <span className="ip-bullet-check">✓</span>
                <span><strong>Integrity Check</strong>: Optional live proctoring & tab-switch tracking</span>
              </div>
              <div className="ip-bullet">
                <span className="ip-bullet-check">✓</span>
                <span><strong>Detailed Report</strong>: Receive feedback on scores, strengths, and missing skills</span>
              </div>
            </div>
            <div className="ip-disclaimer">
              🔒 Live camera feed is processed locally and never uploaded to any server.
            </div>
          </div>

          {/* Right Column: Functional Card */}
          <div className="ip-card">
            <div className="ip-form-header">
              <h2 className="ip-title">Prepare Your Interview</h2>
              <p className="ip-subtitle">Provide your context to let the AI custom-generate questions for your session.</p>
            </div>

            {submitting ? (
              <div className="ip-loader">
                <span className="ip-spinner" />
                <h3 className="ip-loader-title">Generating Custom Interview...</h3>
                <p className="ip-loader-subtitle">We are extracting your resume details and preparing the AI interviewer. This will take about 10 seconds.</p>
              </div>
            ) : (
              <div className="ip-form-content">
                {/* Target Job Title */}
                <div className="ip-form-group">
                  <JobTitleSelect
                    value={jobTitle}
                    onChange={(val) => { setJobTitle(val); setDraftJobTitle(val); }}
                    required={true}
                    error={attempted && !jobTitle ? "Target job title is required" : null}
                  />
                </div>

                {/* Resume PDF */}
                <div className="ip-form-group">
                  <label className="ip-label">
                    <span>Resume (PDF) <span className="text-red-500">*</span></span>
                  </label>
                  <FileDropzone
                    file={file}
                    onFileSelect={(selectedFile) => {
                      setFileError("");
                      setFile(selectedFile);
                      setDraftResumeFile(selectedFile);
                    }}
                    onFileRemove={() => {
                      setFile(null);
                      setDraftResumeFile(null);
                    }}
                    onValidationError={(err) => setFileError(err)}
                    classNamePrefix="ip"
                    placeholderTitle="Drag your resume PDF here, or <span>browse</span>"
                    placeholderSub="PDF only (Max 5MB)"
                  />
                  {fileError && <div className="ip-field-error">{fileError}</div>}
                  {attempted && !file && !fileError && <div className="ip-field-error">Please upload your resume to start.</div>}
                </div>

                {/* Job Description (Optional) */}
                <div className="ip-form-group">
                  <div className="ip-label-row">
                    <label className="ip-label">Job Description</label>
                    <div className="ip-label-actions">
                      <button
                        type="button"
                        className="ip-toggle-btn"
                        onClick={() => setJdPasteMode(!jdPasteMode)}
                      >
                        {jdPasteMode ? "Upload file instead" : "Paste text instead"}
                      </button>
                    </div>
                  </div>

                  {jdPasteMode ? (
                    <div className="ip-textarea-wrapper">
                      <textarea
                        className="ip-textarea"
                        placeholder="Paste the full job posting details here to generate highly relevant role-specific questions..."
                        value={jobDescription}
                        onChange={(e) => { setJobDescription(e.target.value); setDraftJobDescription(e.target.value); }}
                      />
                    </div>
                  ) : (
                    <div
                      className={`ip-dropzone ${dragActive ? "drag-active" : ""} ${jdFileName ? "has-file" : ""}`}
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
                        className="ip-file-input"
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
                          <p className="ip-drop-text">Drag job description .txt here, or <span>browse</span></p>
                          <p className="ip-drop-subtext">TXT only (Max 5MB)</p>
                        </>
                      ) : (
                        <>
                          <DocIcon state="done" />
                          <div className="ip-file-details">
                            <span className="ip-file-name">{jdFileName}</span>
                            <button
                              type="button"
                              className="ip-file-remove"
                              onClick={(e) => { e.stopPropagation(); setJdFileName(""); setJobDescription(""); setDraftJobDescription(""); }}
                            >
                              Remove
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="ip-actions">
                  <button className="ip-submit-btn" onClick={handleSubmit}>
                    Start Practice Interview <ArrowIcon />
                  </button>
                  {errorMsg && <div className="ip-submit-error">{errorMsg}</div>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
