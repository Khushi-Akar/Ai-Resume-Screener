import { useState, useRef, useMemo } from "react";
import "./UploadPage.css";

// Same domain grouping your JobTitleSelect.jsx already uses — trim/extend as needed.
const JOB_DOMAINS = {
  Tech: ["Software Engineer", "Frontend Developer", "Backend Developer", "DevOps Engineer", "Data Engineer"],
  "Data & Analytics": ["Data Scientist", "Data Analyst", "ML Engineer", "BI Analyst"],
  "Product & Design": ["Product Manager", "UX Designer", "UI Designer"],
  Management: ["Engineering Manager", "Technical Program Manager"],
  "Sales & Marketing": ["Sales Executive", "Marketing Manager", "Growth Marketer"],
  "Finance & Operations": ["Financial Analyst", "Operations Manager"],
  "HR & Recruiting": ["Technical Recruiter", "HR Business Partner"],
  "Customer-Facing": ["Customer Success Manager", "Support Engineer"],
};

function DocIcon({ state }) {
  // state: 'idle' | 'active' | 'done'
  const stroke = state === "done" ? "#4FD1C5" : state === "active" ? "#F2B84B" : "#3a4257";
  return (
    <div className="up-doc-icon">
      <svg viewBox="0 0 46 58" fill="none">
        <rect x="1" y="1" width="44" height="56" rx="4" stroke={stroke} strokeWidth="1.6" />
        <path d="M9 16h20M9 24h28M9 32h28M9 40h18" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
      </svg>
      <div className="up-scanline" />
    </div>
  );
}

export default function UploadPage({ onSubmit }) {
  const [jobQuery, setJobQuery] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [comboOpen, setComboOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [jdOpen, setJdOpen] = useState(false);
  const [jobDescription, setJobDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  const filteredDomains = useMemo(() => {
    if (!jobQuery.trim()) return JOB_DOMAINS;
    const q = jobQuery.toLowerCase();
    const out = {};
    Object.entries(JOB_DOMAINS).forEach(([domain, titles]) => {
      const matches = titles.filter((t) => t.toLowerCase().includes(q));
      if (matches.length) out[domain] = matches;
    });
    return out;
  }, [jobQuery]);

  const pickTitle = (title) => {
    setJobTitle(title);
    setJobQuery("");
    setComboOpen(false);
  };

  const acceptFile = (f) => {
    if (!f) return;
    if (f.type !== "application/pdf") return;
    setFile(f);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    acceptFile(e.dataTransfer.files?.[0]);
  };

  const stepsComplete = (jobTitle ? 1 : 0) + (file ? 1 : 0) + (jobDescription.trim() ? 1 : 0);
  const requiredMet = Boolean(jobTitle) && Boolean(file);
  const meterPct = Math.round((stepsComplete / 3) * 100);

  const handleSubmit = async () => {
    if (!requiredMet || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit?.({ jobTitle, jobDescription, file });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="up-page">
      <div className="up-shell">
        <div className="up-eyebrow">STEP 1 — INTAKE</div>
        <h1 className="up-title">
          Get your resume past <em>the scanner.</em>
        </h1>
        <p className="up-sub">
          Upload your resume and tell us the role you're targeting. We'll score it, flag what an ATS
          would trip on, and show you exactly what to fix.
        </p>

        <div className="up-grid">
          {/* LEFT: form */}
          <div className="up-card">
            <div className="up-field">
              <div className="up-label">
                Target job title <span className="req">required</span>
              </div>
              <div className="up-combo">
                <input
                  className="up-combo-input"
                  placeholder="Search or pick a category — e.g. Software Engineer"
                  value={jobTitle ? jobTitle : jobQuery}
                  onFocus={() => setComboOpen(true)}
                  onChange={(e) => {
                    setJobTitle("");
                    setJobQuery(e.target.value);
                    setComboOpen(true);
                  }}
                />
                {comboOpen && (
                  <div className="up-combo-panel">
                    {Object.keys(filteredDomains).length === 0 && (
                      <div className="up-domain-label">no matches — try a broader term</div>
                    )}
                    {Object.entries(filteredDomains).map(([domain, titles]) => (
                      <div key={domain}>
                        <div className="up-domain-label">{domain.toUpperCase()}</div>
                        {titles.map((t) => (
                          <button key={t} type="button" className="up-option" onClick={() => pickTitle(t)}>
                            {t}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {jobTitle && (
                <div className="up-chip">
                  {jobTitle}
                  <button type="button" onClick={() => setJobTitle("")}>
                    ✕
                  </button>
                </div>
              )}
            </div>

            <div className="up-field">
              <div className="up-label">
                Resume (PDF) <span className="req">required</span>
              </div>
              <div
                className={`up-dropzone ${dragActive ? "drag-active" : ""} ${file ? "has-file" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf"
                  className="up-file-input"
                  onChange={(e) => acceptFile(e.target.files?.[0])}
                />
                {!file ? (
                  <>
                    <DocIcon state={dragActive ? "active" : "idle"} />
                    <p className="up-drop-title">
                      Drag your PDF here, or <span>browse</span>
                    </p>
                    <p className="up-drop-sub">PDF ONLY · MAX 5MB</p>
                  </>
                ) : (
                  <>
                    <DocIcon state="done" />
                    <div className="up-file-result">
                      <span className="up-file-name">{file.name}</span>
                      <button
                        type="button"
                        className="up-file-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFile(null);
                        }}
                      >
                        remove
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="up-field">
              <button
                type="button"
                className={`up-jd-toggle ${jdOpen ? "open" : ""}`}
                onClick={() => setJdOpen((o) => !o)}
              >
                <span className="chev">▸</span>
                Add job description <span className="opt">optional</span>
              </button>
              {jdOpen && (
                <textarea
                  className="up-textarea"
                  placeholder="Paste the job description here. Skip this and we'll score against typical expectations for the title instead."
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                />
              )}
            </div>

            <div className="up-submit-row">
              <button className="up-submit" disabled={!requiredMet || submitting} onClick={handleSubmit}>
                {submitting ? "Scanning…" : "Analyze resume"}
              </button>
              {!requiredMet && <span className="up-submit-hint">job title + resume needed to continue</span>}
            </div>
          </div>

          {/* RIGHT: readiness rail */}
          <div className="up-card">
            <p className="up-rail-title">READINESS LOG</p>
            <div className="up-log">
              <div className={`up-log-line ${jobTitle ? "ok" : "pending"}`}>
                <span className="dot" />
                {jobTitle ? `> job_title: "${jobTitle}"` : "> job_title: waiting…"}
              </div>
              <div className={`up-log-line ${file ? "ok" : "pending"}`}>
                <span className="dot" />
                {file ? `> resume.pdf: received` : "> resume.pdf: waiting…"}
              </div>
              <div className={`up-log-line ${jobDescription.trim() ? "ok" : ""}`}>
                <span className="dot" />
                {jobDescription.trim() ? "> job_description: set" : "> job_description: optional — skipped"}
              </div>
            </div>

            <div className="up-meter-track">
              <div className="up-meter-fill" style={{ width: `${meterPct}%` }} />
            </div>
            <div className="up-meter-label">
              <span>Intake complete</span>
              <span>{meterPct}%</span>
            </div>

            <div className="up-rail-divider" />
            <p className="up-rail-note">
              <strong>No job description?</strong> No problem — we'll benchmark your resume against typical
              expectations for the role you picked instead of a specific posting.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
