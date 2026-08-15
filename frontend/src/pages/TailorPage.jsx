import { useState, useRef, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { uploadAndScore, uploadForTailoring, tailorForJD, downloadTailoredResume } from "../api/client";
import { Sun, Moon } from "lucide-react";
import { useDraft } from "../context/DraftContext";
import { useTheme } from "../hooks/useTheme";

import TailorMarketingHero from "../components/tailor/TailorMarketingHero";
import TailorForm, { LeftMarketingPanel } from "../components/tailor/TailorForm";
import FitScoreResult from "../components/tailor/FitScoreResult";
import TailoredResumeResult from "../components/tailor/TailoredResumeResult";
import TailoringLoader from "../components/tailor/TailoringLoader";

import "./TailorPage.css";

export default function TailorPage() {
  const { theme, toggleTheme } = useTheme();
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
    draftMode,
    setDraftMode,
    clearDraft,
  } = useDraft();

  const [jobTitle, setJobTitle] = useState("");
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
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
  const [path, setPath] = useState("check-fit");
  const [submittingTailor, setSubmittingTailor] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [loaderStepIdx, setLoaderStepIdx] = useState(0);
  const fileInputJdRef = useRef(null);

  // Restore draft on mount if applicable
  useEffect(() => {
    if (draftSourcePath === location.pathname) {
      if (draftResumeFile) setFile(draftResumeFile);
      if (draftJobTitle) setJobTitle(draftJobTitle);
      if (draftJobDescription) setJobDescription(draftJobDescription);
      if (draftMode) setPath(draftMode);
      clearDraft();
    }
  }, [draftSourcePath, location.pathname, draftResumeFile, draftJobTitle, draftJobDescription, draftMode, clearDraft]);

  // Timed state cycle for perceived tailoring progress messages
  useEffect(() => {
    let interval;
    if (submittingTailor) {
      setLoaderStepIdx(0);
      interval = setInterval(() => {
        setLoaderStepIdx((prev) => (prev < 4 ? prev + 1 : prev));
      }, 5000); // 5 seconds per step, total ~25 seconds
    } else {
      setLoaderStepIdx(0);
    }
    return () => clearInterval(interval);
  }, [submittingTailor]);

  const requiredMet = path === "check-fit"
    ? Boolean(jobTitle) && Boolean(file)
    : Boolean(file) && Boolean(jobDescription);

  const handleSubmit = async () => {
    if (submitting) return;
    if (!requiredMet) { setAttempted(true); return; }
    setSubmitting(true);
    setErrorMsg("");
    setResult(null);
    setShowJdWarning(true);
    
    if (path === "check-fit") {
      try {
        setStage("scoring");
        const scoreData = await uploadAndScore(file, jobTitle, jobDescription, false);
        if (!scoreData?.session_id) throw new Error("Could not score resume qualifications.");
        setSessionId(scoreData.session_id);
        
        clearDraft();
        setResult({
          scoreData,
          tailoredData: null
        });
        setIsModalOpen(false);
      } catch (err) {
        if (err.response?.status === 401) {
          setDraftResumeFile(file);
          setDraftJobTitle(jobTitle);
          setDraftJobDescription(jobDescription);
          setDraftMode(path);
          setDraftSourcePath(location.pathname);
          return;
        }
        const detail = err.response?.data?.detail || err.message || "Something went wrong.";
        const prefix = "Resume scoring failed";
        if (err.code === "ECONNABORTED" || err.message?.toLowerCase().includes("timeout") || err.response?.status === 504) {
          setErrorMsg(`${prefix}: The AI service took too long to respond. Please try again.`);
        } else {
          setErrorMsg(`${prefix}: ${detail}`);
        }
      } finally {
        setSubmitting(false);
        setStage("");
      }
    } else {
      // Path 2: Tailor Directly
      let currentPhase = "session-creation";
      try {
        setStage("tailoring");
        currentPhase = "session-creation";
        let currentSessionId = sessionId;
        if (!currentSessionId) {
          const atsData = await uploadForTailoring(file);
          if (!atsData?.session_id) throw new Error("Could not create resume session.");
          currentSessionId = atsData.session_id;
          setSessionId(currentSessionId);
        }
        
        currentPhase = "tailoring";
        const tailored = await tailorForJD(currentSessionId, jobDescription, "");
        if (!tailored?.tailored_id) throw new Error("Could not tailor resume text for target job.");
        
        clearDraft();
        setResult({
          scoreData: null,
          tailoredData: tailored
        });
        setIsModalOpen(false);
      } catch (err) {
        if (err.response?.status === 401) {
          setDraftResumeFile(file);
          setDraftJobTitle(jobTitle);
          setDraftJobDescription(jobDescription);
          setDraftMode(path);
          setDraftSourcePath(location.pathname);
          return;
        }
        const phase = currentPhase === "session-creation" ? "Resume upload failed" : "Resume tailoring failed";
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
    }
  };

  const handleGetTailoredResume = async () => {
    if (submittingTailor || !result?.scoreData?.session_id) return;
    setSubmittingTailor(true);
    setErrorMsg("");
    try {
      const tailored = await tailorForJD(result.scoreData.session_id, jobDescription, jobTitle);
      if (!tailored?.tailored_id) throw new Error("Could not tailor resume text for target job.");
      setSessionId(result.scoreData.session_id);
      setResult(prev => ({
        ...prev,
        tailoredData: tailored
      }));
    } catch (err) {
      const detail = err.response?.data?.detail || err.message || "Something went wrong.";
      if (err.code === "ECONNABORTED" || err.message?.toLowerCase().includes("timeout") || err.response?.status === 504) {
        setErrorMsg(`Resume tailoring failed: The AI service took too long to respond. Please try again.`);
      } else {
        setErrorMsg(`Resume tailoring failed: ${detail}`);
      }
    } finally {
      setSubmittingTailor(false);
    }
  };

  const handleDownload = async () => {
    if (!result?.tailoredData) return;
    try { await downloadTailoredResume(result.tailoredData.tailored_id); }
    catch (err) { setErrorMsg(err.response?.data?.detail || err.message || "Download failed."); }
  };

  const handleTailorDifferentJob = () => {
    setResult(null);
    setJobTitle("");
    setJobDescription("");
    setJdFileName("");
    setErrorMsg("");
    setAttempted(false);
    setShowJdWarning(true);
    setIsModalOpen(true);
  };

  const currentStep = result ? 3 : (submitting ? 2 : 1);

  return (
    <div className={`tj-page ${result ? "tj-results-page" : ""}`}>
      <div className="tj-shell">
        {result ? (
          <div className="tj-results-layout">
            <div className="tj-results-header">
              <div>
                <h1 className="tj-results-title">
                  {result.scoreData && !result.tailoredData
                    ? "Qualifications Analysis"
                    : "Tailoring Complete"}
                </h1>
                <p className="tj-results-subtitle">
                  {result.scoreData && !result.tailoredData
                    ? "Benchmarked fit score and optimization feedback for your target role."
                    : "Your tailored resume has been optimized for the target job description."}
                </p>
              </div>
            </div>

            {submittingTailor ? (
              <TailoringLoader loaderStepIdx={loaderStepIdx} />
            ) : result.tailoredData ? (
              <TailoredResumeResult
                result={result}
                jobTitle={jobTitle}
                showJdWarning={showJdWarning}
                setShowJdWarning={setShowJdWarning}
                handleDownload={handleDownload}
                handleTailorDifferentJob={handleTailorDifferentJob}
              />
            ) : (
              <FitScoreResult
                result={result}
                jobTitle={jobTitle}
                submittingTailor={submittingTailor}
                handleGetTailoredResume={handleGetTailoredResume}
                errorMsg={errorMsg}
              />
            )}
          </div>
        ) : (
          <>
            <TailorMarketingHero onCtaClick={() => setIsModalOpen(true)} />

            {/* MODAL OVERLAY */}
            {isModalOpen && (
              <div className="tj-modal-overlay" onClick={() => setIsModalOpen(false)}>
                <div className="tj-modal-container" onClick={(e) => e.stopPropagation()}>
                  <button 
                    type="button"
                    className="tj-modal-theme-toggle" 
                    onClick={toggleTheme} 
                    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-yellow-500" />
                    ) : (
                      <Moon className="w-4 h-4 text-gray-650" />
                    )}
                  </button>
                  <button className="tj-modal-close" onClick={() => setIsModalOpen(false)} aria-label="Close modal">×</button>

                  <LeftMarketingPanel />

                  <div className="tj-modal-right">
                    <div className="tj-modal-eyebrow">STEP-BY-STEP OPTIMIZER</div>

                    {/* Step 1: Add files */}
                    {currentStep === 1 && (
                      <TailorForm
                        path={path}
                        setPath={setPath}
                        jobTitle={jobTitle}
                        setJobTitle={setJobTitle}
                        setDraftJobTitle={setDraftJobTitle}
                        file={file}
                        setFile={setFile}
                        setDraftResumeFile={setDraftResumeFile}
                        setSessionId={setSessionId}
                        fileError={fileError}
                        setFileError={setFileError}
                        attempted={attempted}
                        setAttempted={setAttempted}
                        jobDescription={jobDescription}
                        setJobDescription={setJobDescription}
                        setDraftJobDescription={setDraftJobDescription}
                        submitting={submitting}
                        handleSubmit={handleSubmit}
                        errorMsg={errorMsg}
                        setErrorMsg={setErrorMsg}
                        setDraftMode={setDraftMode}
                        jdPasteMode={jdPasteMode}
                        setJdPasteMode={setJdPasteMode}
                        jdFileName={jdFileName}
                        setJdFileName={setJdFileName}
                        fileInputJdRef={fileInputJdRef}
                      />
                    )}

                    {/* Step 2: Analyze */}
                    {currentStep === 2 && (
                      <TailoringLoader
                        mode="modal"
                        stage={stage}
                        path={path}
                      />
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
