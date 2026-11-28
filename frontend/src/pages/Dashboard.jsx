import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { RadialBarChart, RadialBar, PolarAngleAxis } from 'recharts';
import { prepareInterview, getSession, runContentAnalysis } from '../api/client';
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

  const [preparing, setPreparing] = useState(false);
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(!data);
  const [sessionError, setSessionError] = useState('');
  const [showJdWarning, setShowJdWarning] = useState(true);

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
    if (isAts) return;
    if (!data) {
      getSession(sessionId)
        .then((result) => {
          setSessionError('');
          setSession(result);
        })
        .catch((err) => {
          console.error(err);
          setSessionError(
            err.response?.data?.detail || 
            'Could not load resume analysis session.'
          );
        })
        .finally(() => setLoadingSession(false));
    }
  }, [isAts, data, sessionId]);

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

    </div>
  );
}