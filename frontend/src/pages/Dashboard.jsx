import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { RadialBarChart, RadialBar, PolarAngleAxis } from 'recharts';
import { prepareInterview, getSession, getJobRecommendations, addJobPosting, downloadFixedResume, runContentAnalysis } from '../api/client';
import { useState, useEffect } from 'react';
import AtsCheckResult from '../components/AtsCheckResult';
import ContentAnalysisResult from '../components/ContentAnalysisResult';
import AnalysisStepper from '../components/AnalysisStepper';

function AtsDashboardView({ atsData, activeSessionId }) {
  const [contentLoading, setContentLoading] = useState(false);
  const [contentData, setContentData] = useState(null);
  const [contentError, setContentError] = useState('');

  const handleRunDeepAnalysis = async () => {
    const validDataId = atsData?.session_id && atsData.session_id !== 0 ? atsData.session_id : null;
    const validActiveId = activeSessionId && activeSessionId !== "0" && activeSessionId !== 0 ? activeSessionId : null;
    const targetId = validDataId || validActiveId;

    if (!targetId) {
      setContentError("No valid session found to analyze.");
      return;
    }
    setContentLoading(true);
    setContentError('');
    try {
      const res = await runContentAnalysis(targetId);
      setContentData(res);
    } catch (err) {
      console.error("Deep Content Analysis error:", err);
      setContentError(err.response?.data?.detail || err.message || "Failed to run content analysis.");
    } finally {
      setContentLoading(false);
    }
  };

  if (contentLoading) {
    return (
      <div className="py-8">
        <AnalysisStepper tier={2} />
      </div>
    );
  }

  if (contentData) {
    return (
      <ContentAnalysisResult
        data={contentData}
        parseabilityScore={atsData?.ats_score}
      />
    );
  }

  return (
    <>
      <AtsCheckResult
        data={atsData}
        onRunContentAnalysis={handleRunDeepAnalysis}
      />
      {contentError && (
        <p className="text-red-500 text-xs font-semibold text-center mt-3">
          {contentError}
        </p>
      )}
    </>
  );
}

function ScoreGauge({ score }) {
  const color =
    score >= 70 ? '#0F8A6E' :
    score >= 50 ? '#D97706' :
    '#C0392B';

  const isDark = document.documentElement.classList.contains('dark');
  const bgFill = isDark ? '#374151' : '#F3F4F6';

  const data = [{ value: score, fill: color }];

  return (
    <div className="flex flex-col items-center bg-amber-50/20 dark:bg-amber-950/10 p-5 rounded-2xl border border-amber-100/40 dark:border-amber-900/10">
      <RadialBarChart
        width={160}
        height={100}
        cx={80}
        cy={90}
        innerRadius={55}
        outerRadius={80}
        startAngle={180}
        endAngle={0}
        data={data}
      >
        <PolarAngleAxis
          type="number"
          domain={[0, 100]}
          tick={false}
        />
        <RadialBar
          dataKey="value"
          cornerRadius={8}
          background={{ fill: bgFill }}
        />
      </RadialBarChart>

      <p className="text-4xl font-extrabold mt-[-30px]" style={{ color }}>
        {Math.round(score)}
      </p>

      <p className="text-gray-500 dark:text-gray-400 text-xs font-semibold mt-1 tracking-wider uppercase">Fit Score</p>
    </div>
  );
}

function SkillChip({ skill, type }) {
  const base = "px-3 py-1.5 rounded-xl text-xs font-semibold border";

  const styles =
    type === 'matched'
      ? `${base} bg-green-50 dark:bg-green-950/20 text-green-700 dark:text-green-400 border-green-150 dark:border-green-900/40`
      : `${base} bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 border-red-150 dark:border-red-900/40`;

  return <span className={styles}>{skill}</span>;
}

const FALLBACK_JOBS_FRONTEND = [
  {
    id: "sample-1",
    title: "Software Engineer - Python",
    company: "Tech Innovations",
    description: "Looking for a Software Engineer with expertise in Python, FastAPI, and PostgreSQL. You will design, build, and maintain APIs, integrate third-party services, and write clean, maintainable backend code. Docker and cloud deployment experience are a plus.",
    location: "Remote",
    salary_range: "$110,000 - $140,000",
    match_score: 75.0
  },
  {
    id: "sample-2",
    title: "Data Scientist",
    company: "Data Insights Corp",
    description: "We are seeking a Data Scientist to analyze complex datasets, build machine learning models, and present insights to stakeholders. You must have strong skills in Python, Pandas, Scikit-Learn, and SQL. Communication skills are key.",
    location: "New York, NY",
    salary_range: "$120,000 - $150,000",
    match_score: 68.0
  },
  {
    id: "sample-3",
    title: "Machine Learning Engineer",
    company: "Future AI",
    description: "Join our AI research team to build and train state-of-the-art NLP and computer vision models. Experience with PyTorch, TensorFlow, and deploying deep learning models in cloud platforms is required.",
    location: "San Francisco, CA",
    salary_range: "$135,000 - $170,000",
    match_score: 82.0
  }
];

export default function Dashboard() {
  const { sessionId } = useParams();
  const { state: data } = useLocation();
  const navigate = useNavigate();

  const mode = data?.mode || localStorage.getItem(`mode_${sessionId}`) || "fit";
  const isAts = mode === "ats";

  let atsData = data?.atsData;
  if (isAts && !atsData) {
    const cached = localStorage.getItem(`atsData_${sessionId}`);
    if (cached) {
      try {
        atsData = JSON.parse(cached);
      } catch (e) {
        console.error("Failed to parse cached ATS data", e);
      }
    }
  }

  if (isAts) {
    if (!atsData) {
      return (
        <div className="text-center text-gray-500 dark:text-gray-400 py-20 font-medium text-sm">
          Loading ATS Parseability Results...
        </div>
      );
    }
    return <AtsDashboardView atsData={atsData} activeSessionId={sessionId} />;
  }

  const [preparing, setPreparing] = useState(false);
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(!data);
  const [sessionError, setSessionError] = useState('');
  const [showJdWarning, setShowJdWarning] = useState(true);

  const [recommendations, setRecommendations] = useState([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(true);
  const [expandedJobIds, setExpandedJobIds] = useState({});
  const [showModal, setShowModal] = useState(false);
  
  // Job modal form state
  const [jobTitle, setJobTitle] = useState('');
  const [jobCompany, setJobCompany] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [addingJob, setAddingJob] = useState(false);

  const [downloadingResume, setDownloadingResume] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const [prevSessionId, setPrevSessionId] = useState(sessionId);
  if (sessionId !== prevSessionId) {
    setPrevSessionId(sessionId);
    if (!data) {
      setLoadingSession(true);
      setSession(null);
      setSessionError('');
    }
  }

  useEffect(() => {
    if (!data) {
      setSessionError('');
      getSession(sessionId)
        .then((result) => setSession(result))
        .catch((err) => {
          console.error(err);
          setSessionError(
            err.response?.data?.detail || 
            'Could not load resume analysis session.'
          );
        })
        .finally(() => setLoadingSession(false));
    }
  }, [data, sessionId]);

  useEffect(() => {
    if (sessionId) {
      fetchRecommendations();
    }
  }, [sessionId]);

  const fetchRecommendations = async () => {
    try {
      setRecommendationsLoading(true);
      const res = await getJobRecommendations(sessionId);
      setRecommendations(res);
    } catch (err) {
      console.error("Failed to load recommendations, falling back to samples:", err);
      setRecommendations(FALLBACK_JOBS_FRONTEND);
    } finally {
      setRecommendationsLoading(false);
    }
  };

  const handleToggleExpand = (id) => {
    setExpandedJobIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleAddJobSubmit = async () => {
    if (!jobTitle.trim() || !jobCompany.trim() || !jobDescription.trim()) {
      alert('Please fill out all fields.');
      return;
    }

    try {
      setAddingJob(true);
      await addJobPosting(jobTitle, jobCompany, jobDescription, undefined, undefined, sourceUrl);
      setShowModal(false);
      setJobTitle('');
      setJobCompany('');
      setJobDescription('');
      setSourceUrl('');
      alert('Job posting added successfully!');
      fetchRecommendations();
    } catch (err) {
      console.error(err);
      alert('Failed to add job posting.');
    } finally {
      setAddingJob(false);
    }
  };

  const handleDownloadFixedResume = async () => {
    setDownloadingResume(true);
    setDownloadError('');

    try {
      await downloadFixedResume(sessionId);
    } catch (err) {
      let message = 'Could not generate your fixed resume. Please try again.';

      if (err.response && err.response.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const parsed = JSON.parse(text);
          if (parsed.detail) message = parsed.detail;
        } catch (parseErr) {
          // ignore — keep generic message
        }
      }

      setDownloadError(message);
    } finally {
      setDownloadingResume(false);
    }
  };

  const sessionData = data || session;

  const handleStartInterview = async () => {
    try {
      setPreparing(true);

      await prepareInterview(sessionId);
      localStorage.setItem('latestSessionId', sessionId);

      navigate(`/interview/${sessionId}`);
    } catch (error) {
      console.error(error);
      alert('Failed to prepare interview.');
    } finally {
      setPreparing(false);
    }
  };

  if (sessionError) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-6 animate-in fade-in duration-200">
        <div className="w-16 h-16 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 border border-red-100 dark:border-red-800 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
          ⚠️
        </div>
        <div className="space-y-2">
          <h3 className="font-bold text-gray-900 dark:text-white text-lg">Analysis Load Failed</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">{sessionError}</p>
        </div>
        <div className="flex gap-4 justify-center">
          <button
            onClick={() => {
              setSessionError('');
              setLoadingSession(true);
              getSession(sessionId)
                .then((result) => setSession(result))
                .catch((err) => {
                  console.error(err);
                  setSessionError(err.response?.data?.detail || 'Could not load resume analysis session.');
                })
                .finally(() => setLoadingSession(false));
            }}
            className="bg-amber-600 dark:bg-amber-500 text-white px-5 py-2.5 rounded-xl font-medium text-sm hover:bg-amber-700 dark:hover:bg-amber-600 transition"
          >
            🔄 Try Again
          </button>
          <button
            onClick={() => navigate('/')}
            className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 px-5 py-2.5 rounded-xl font-medium text-sm hover:bg-gray-50 dark:hover:bg-gray-700 transition"
          >
            Go back to Upload
          </button>
        </div>
      </div>
    );
  }

  if (!sessionData) {
    return (
      <div role="status" aria-live="polite" className="text-center text-gray-500 dark:text-gray-400 py-20 font-medium text-sm">
        {loadingSession ? 'Loading your session...' : 'No session data found.'}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-4">
      {/* JD Ignored Warning */}
      {sessionData.jd_used === false && showJdWarning && (
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-250 dark:border-amber-900/50 rounded-2xl p-4 flex justify-between items-start text-amber-850 dark:text-amber-300 text-sm">
          <div className="flex gap-3">
            <span className="text-lg">⚠️</span>
            <div>
              <p className="font-semibold text-gray-905 dark:text-white">Job description ignored</p>
              <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-450">We ignored the job description you provided because it didn't look like a real posting. Your resume was scored against typical expectations for this title instead.</p>
            </div>
          </div>
          <button
            onClick={() => setShowJdWarning(false)}
            className="text-amber-500 hover:text-amber-700 dark:hover:text-amber-200 focus:outline-none ml-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Score + Summary */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border-l-4 border-l-amber-500 border border-gray-200 dark:border-gray-700 p-8 shadow-sm hover:shadow-md transition duration-250 flex flex-col md:flex-row gap-8 items-center md:items-start">
        <ScoreGauge score={sessionData.fit_score} />

        <div className="flex-1 space-y-3">
          <div className="flex flex-wrap gap-4 justify-between items-center">
            <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white tracking-tight">
              Resume Analysis
            </h2>
            <button
              onClick={() => navigate('/history')}
              className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 rounded-xl border border-amber-100 dark:border-amber-900/50 transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
            >
              📜 Version History
            </button>
          </div>

          <p className="text-gray-650 dark:text-gray-300 text-sm leading-relaxed font-normal">
            {sessionData.summary}
          </p>
        </div>
      </div>

      {/* Skills Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Matched Skills Card */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border-l-4 border-l-green-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
          <h3 className="font-bold text-green-700 dark:text-green-450 text-base mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Matched Skills
          </h3>

          <div className="flex flex-wrap gap-2">
            {sessionData.matched_skills?.length > 0 ? (
              sessionData.matched_skills.map((skill, idx) => (
                <SkillChip
                  key={`${skill}-${idx}`}
                  skill={skill}
                  type="matched"
                />
              ))
            ) : (
              <span className="text-xs text-gray-400 dark:text-gray-500 italic">No skills matched.</span>
            )}
          </div>
        </div>

        {/* Missing Skills Card */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border-l-4 border-l-red-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
          <h3 className="font-bold text-red-600 dark:text-red-400 text-base mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Missing Skills
          </h3>

          <div className="flex flex-wrap gap-2">
            {sessionData.missing_skills?.length > 0 ? (
              sessionData.missing_skills.map((skill, idx) => (
                <SkillChip
                  key={`${skill}-${idx}`}
                  skill={skill}
                  type="missing"
                />
              ))
            ) : (
              <span className="text-xs text-gray-400 dark:text-gray-500 italic">No skills identified as missing.</span>
            )}
          </div>
        </div>

      </div>

      {/* Action Plan */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border-l-4 border-l-amber-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center border border-amber-100 dark:border-amber-900/50">
            <svg className="w-5 h-5 text-amber-600 dark:text-amber-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Action Plan
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Recommended fixes to optimize your resume for ATS screening.
            </p>
          </div>
        </div>

        {sessionData.recommendations?.length > 0 ? (
          <div className="grid gap-3">
            {sessionData.recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="flex gap-4 items-start rounded-xl border border-amber-100 dark:border-amber-900/40 bg-amber-50/10 dark:bg-amber-950/5 p-4 transition hover:bg-amber-50/20 dark:hover:bg-amber-950/10"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/40 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                  {idx + 1}
                </span>
                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed font-medium">
                  {rec}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 dark:text-gray-400 italic">
            Recommendations will be generated after your resume is analyzed.
          </p>
        )}
      </div>

      {/* Resume Mistakes & Critique */}
      {sessionData.mistakes?.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border-l-4 border-l-red-500 border border-gray-200 dark:border-gray-700 p-6 shadow-sm hover:shadow-md transition duration-200">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/20 flex items-center justify-center border border-red-100 dark:border-red-900/30">
              <svg className="w-5 h-5 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Resume Mistakes & Critique
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Identified critical content, format, spelling, or structural errors in your resume.
              </p>
            </div>
          </div>
          <div className="grid gap-3">
            {sessionData.mistakes.map((mistake, idx) => {
              const isObject = mistake && typeof mistake === 'object';
              const category = isObject ? mistake.category : 'Mistake';
              const quote = isObject ? mistake.quote : mistake;
              const explanation = isObject ? mistake.explanation : null;

              return (
                <div
                  key={idx}
                  className="flex gap-4 items-start rounded-xl border border-red-100 dark:border-red-900/30 bg-red-50/10 dark:bg-red-950/5 p-4"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/40 text-xs font-semibold text-red-750 dark:text-red-300">
                    {idx + 1}
                  </span>
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/50">
                        {category}
                      </span>
                    </div>
                    {quote && (
                      <p className="text-sm text-gray-800 dark:text-gray-200 font-medium italic border-l-2 border-red-300 dark:border-red-800 pl-3 py-0.5 bg-gray-50/30 dark:bg-gray-900/20 rounded-r-lg">
                        &ldquo;{quote}&rdquo;
                      </p>
                    )}
                    {explanation && (
                      <p className="text-sm text-gray-655 dark:text-gray-350 leading-relaxed pl-3">
                        {explanation}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recommended Jobs */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-6 space-y-4 hover:shadow-md transition duration-200">
        <div className="flex justify-between items-center pb-2 border-b border-gray-100 dark:border-gray-750">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Recommended Jobs</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Semantic match based on your resume qualifications.</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 rounded-xl border border-amber-100 dark:border-amber-900/50 transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
          >
            ➕ Add Job Posting
          </button>
        </div>

        <div role="status" aria-live="polite">
          {recommendationsLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="border border-gray-100 dark:border-gray-700 rounded-xl p-4 bg-gray-50/20 dark:bg-gray-900/20 animate-pulse space-y-3">
                  <div className="flex justify-between items-start">
                    <div className="space-y-2 w-2/3">
                      <div className="h-4 bg-gray-250 dark:bg-gray-700 rounded w-3/4 animate-pulse"></div>
                      <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-1/2 animate-pulse"></div>
                    </div>
                    <div className="h-5 bg-gray-250 dark:bg-gray-700 rounded w-16 animate-pulse"></div>
                  </div>
                  <div className="h-2 bg-gray-200 dark:bg-gray-800 rounded w-full animate-pulse"></div>
                  <div className="h-3 bg-gray-200 dark:bg-gray-800 rounded w-5/6 animate-pulse"></div>
                  <div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-28 animate-pulse"></div>
                </div>
              ))}
            </div>
          ) : recommendations.length > 0 ? (
            <div className="space-y-4">
              {recommendations.map((job, idx) => {
                const jobId = job.id || `job-${idx}`;
                const isExpanded = !!expandedJobIds[jobId];
                const score = job.match_score !== undefined ? job.match_score : (job.similarity || 0);
                
                const applyUrl = job.source_url && job.source_url.trim()
                  ? job.source_url
                  : `https://www.google.com/search?q=${encodeURIComponent(`${job.title} ${job.company} careers`)}`;
                
                const badgeColorClass = 
                  score >= 70 
                    ? 'bg-green-50 dark:bg-green-950/20 text-green-750 dark:text-green-450 border-green-200/50 dark:border-green-800/60' 
                    : score >= 50 
                    ? 'bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border-amber-200/50 dark:border-amber-900/60' 
                    : 'bg-red-50 dark:bg-red-950/20 text-red-750 dark:text-red-400 border-red-200/50 dark:border-red-900/60';

                return (
                  <div key={jobId} className="border border-gray-100 dark:border-gray-750 rounded-xl p-5 bg-gray-50/20 dark:bg-gray-900/20 hover:bg-gray-50/50 dark:hover:bg-gray-900/50 transition duration-150 space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-gray-900 dark:text-white text-sm">{job.company}</span>
                        <span className="text-gray-400 dark:text-gray-500 mx-2">•</span>
                        <span className="text-gray-750 dark:text-gray-300 text-sm font-semibold">{job.title}</span>
                      </div>
                      <div className="text-right">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${badgeColorClass}`}>
                          {score}% Match
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-gray-600 dark:text-gray-350 leading-relaxed font-normal">
                      {job.description ? (job.description.length > 150 ? `${job.description.slice(0, 150)}...` : job.description) : ''}
                    </p>

                    <div className="flex flex-wrap gap-3 text-[11px] text-gray-500 dark:text-gray-400 font-medium">
                      {job.location && (
                        <span className="flex items-center gap-1">
                          <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                          {job.location}
                        </span>
                      )}
                      {job.salary_range && (
                        <span className="flex items-center gap-1">
                          <svg className="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                          {job.salary_range}
                        </span>
                      )}
                    </div>

                    <div className="flex justify-between items-center pt-2">
                      <button
                        onClick={() => handleToggleExpand(jobId)}
                        className="text-xs text-amber-600 dark:text-amber-400 font-bold hover:underline focus:outline-none focus:underline focus:ring-2 focus:ring-amber-500 rounded"
                        aria-expanded={isExpanded}
                      >
                        {isExpanded ? 'Hide Details' : 'View Details'}
                      </button>
                      
                      <div className="flex items-center gap-2">
                        <a
                          href={applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600 px-3.5 py-2 rounded-xl transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
                        >
                          🔗 Apply Now
                        </a>

                        <button
                          onClick={() => alert(`Added "${job.title}" at ${job.company} to your job tracker!`)}
                          className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 rounded-xl border border-amber-100 dark:border-amber-900/50 transition focus:outline-none focus:ring-2 focus:ring-amber-500"
                        >
                          💼 Add to tracker
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-wrap leading-relaxed bg-amber-50/10 dark:bg-amber-950/5 border border-amber-100/50 dark:border-amber-900/20 p-4 rounded-xl mt-2 max-h-40 overflow-y-auto font-normal">
                        {job.description}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-10 border border-dashed border-gray-250 dark:border-gray-700 rounded-xl">
              <p className="text-gray-400 dark:text-gray-500 text-sm">No job matches found.</p>
              <p className="text-gray-400 dark:text-gray-500 text-xs mt-1">Try adding some job descriptions using the button above.</p>
            </div>
          )}
        </div>
      </div>

      {/* Start Interview */}
      <button
        onClick={handleStartInterview}
        disabled={preparing}
        className="w-full bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600 text-white font-bold py-3.5 rounded-2xl hover:shadow-md transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 shadow-sm shadow-amber-600/25"
      >
        {preparing
          ? 'Preparing Interview...'
          : 'Start Mock Interview'}
      </button>

      {/* Add Job Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 max-w-md w-full p-6 space-y-4 shadow-lg animate-in fade-in zoom-in-95 duration-150">
            <div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Add Job Posting</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Paste job details to index it for recommendation matches.</p>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label htmlFor="job-title-input" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Job Title</label>
                <input
                  id="job-title-input"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Senior Frontend Engineer"
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-850 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
                />
              </div>

              <div>
                <label htmlFor="job-company-input" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Company</label>
                <input
                  id="job-company-input"
                  type="text"
                  value={jobCompany}
                  onChange={(e) => setJobCompany(e.target.value)}
                  placeholder="e.g. OpenAI"
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-850 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
                />
              </div>

              <div>
                <label htmlFor="job-desc-textarea" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Job Description</label>
                <textarea
                  id="job-desc-textarea"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the full job requirements and details here..."
                  rows={5}
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-850 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
                />
              </div>

              <div>
                <label htmlFor="job-url-input" className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Job Posting URL (optional)</label>
                <input
                  id="job-url-input"
                  type="text"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://company.com/careers/job-id"
                  className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-850 dark:text-white p-2.5 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
                />
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-2 border-t border-gray-100 dark:border-gray-700">
              <button
                onClick={() => setShowModal(false)}
                className="bg-white dark:bg-gray-750 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-700 transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
              >
                Cancel
              </button>
              <button
                onClick={handleAddJobSubmit}
                disabled={addingJob}
                className="bg-amber-600 dark:bg-amber-500 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-amber-700 dark:hover:bg-amber-600 disabled:opacity-50 transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
              >
                {addingJob ? 'Adding...' : 'Add Posting'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}