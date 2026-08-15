import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { uploadAndAtsCheck } from "../api/client";
import { useDraft } from "../context/DraftContext";
import FileDropzone from "../components/FileDropzone";
import "./UploadPage.css";

const FileIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M6 3h8l5 5v13a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1z" />
    <path d="M14 3v5h5" />
  </svg>
);
const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="M5 13l4 4L19 7" />
  </svg>
);

export default function UploadPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    draftResumeFile,
    setDraftResumeFile,
    draftSourcePath,
    clearDraft,
  } = useDraft();

  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [attempted, setAttempted] = useState(false);

  // Restore draft on mount if applicable
  useEffect(() => {
    if (draftSourcePath === location.pathname) {
      if (draftResumeFile) setFile(draftResumeFile);
      clearDraft();
    }
  }, [draftSourcePath, location.pathname, draftResumeFile, clearDraft]);

  const requiredMet = Boolean(file);

  const handleSubmit = async () => {
    if (submitting) return;
    if (!requiredMet) {
      setAttempted(true);
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const data = await uploadAndAtsCheck(file);
      if (data && data.session_id) {
        clearDraft();
        localStorage.setItem("latestSessionId", data.session_id);
        localStorage.setItem(`mode_${data.session_id}`, "ats");
        navigate(`/dashboard/${data.session_id}`, { state: { mode: "ats", atsData: data } });
      } else {
        throw new Error("Invalid response from server");
      }
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || "Something went wrong while scanning your resume.";
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const eyebrowText = "FREE · INSTANT ATS PARSEABILITY";
  const titleHtml = (
    <>Get your resume past <em>the scanner.</em></>
  );
  const subtext = "Upload your resume to perform a free parseability test. We'll verify text extractability, detect layout issues, check standard sections, and validate contact details instantly.";
  const bullets = [
    "Instant structure checklist",
    "Detect layout & font errors",
    "Verify contact details & headers"
  ];

  return (
    <div className="up-page">
      <div className="up-shell">
        {/* HERO */}
        <div className="up-hero">
          {/* Left Column: Marketing Info */}
          <div>
            <div className="up-eyebrow">{eyebrowText}</div>
            <h1 className="up-title">{titleHtml}</h1>
            <p className="up-sub">{subtext}</p>

            <div className="up-bullets-list">
              {bullets.map((b, idx) => (
                <div className="up-bullet-item" key={idx}>
                  <span className="up-bullet-icon"><CheckIcon /></span>
                  {b}
                </div>
              ))}
            </div>
            <p className="up-trust-line">No card required · your original resume stays unchanged</p>
          </div>

          {/* Right Column: Functional Card */}
          <div className="up-card">
            {submitting ? (
              <div className="up-analyze-container">
                <div className="up-spinner" />
                <div className="up-analyze-title">
                  Running ATS parseability check...
                </div>
                <div className="up-analyze-desc">
                  This takes about 5 seconds. Do not refresh the page.
                </div>
              </div>
            ) : (
              <div className="up-form-content">
                {/* Resume Upload Card (Required) */}
                <div className="up-upload-card">
                  <div className="up-upload-label">
                    <span className="up-upload-title">
                      <FileIcon /> Resume (PDF) <span className="text-red-500">*</span>
                    </span>
                  </div>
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
                    classNamePrefix="up"
                  />
                  {fileError && <div className="up-field-error">{fileError}</div>}
                  {attempted && !file && !fileError && <div className="up-field-error">Upload your resume as a PDF to continue.</div>}
                </div>

                <div className="up-submit-row">
                  <button className="up-submit" onClick={handleSubmit}>
                    Analyze Resume <ArrowIcon />
                  </button>
                  {errorMsg && <div className="up-submit-error">{errorMsg}</div>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
