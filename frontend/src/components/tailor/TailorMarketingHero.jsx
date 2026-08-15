const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const ArrowRightSmall = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

function ScoreRing({ value, color, size = 64 }) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (value / 100) * c;
  return (
    <div className="tj-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--v-border)" strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={c} strokeDashoffset={offset} strokeLinecap="round"
        />
      </svg>
      <div className="tj-ring-label">{value}</div>
    </div>
  );
}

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

export default function TailorMarketingHero({ onCtaClick }) {
  return (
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
        <button className="tj-cta" onClick={onCtaClick} type="button">
          Tailor My Resume — See Results Free <ArrowIcon />
        </button>
        <p className="tj-cta-note">No card required · your original resume stays unchanged</p>
      </div>
      <DemoMockup onCtaClick={onCtaClick} />
    </div>
  );
}
