import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { RadialBarChart, RadialBar, PolarAngleAxis } from 'recharts';
import { prepareInterview, getSession } from '../api/client';
import { useState, useEffect } from 'react';

function ScoreGauge({ score }) {
  const color =
    score >= 70 ? '#0F8A6E' :
    score >= 50 ? '#B06A00' :
    '#C0392B';

  const data = [{ value: score, fill: color }];

  return (
    <div className="flex flex-col items-center">
      <RadialBarChart
        width={200}
        height={120}
        cx={100}
        cy={110}
        innerRadius={70}
        outerRadius={100}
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
          background={{ fill: '#F3F4F6' }}
        />
      </RadialBarChart>

      <p className="text-4xl font-bold mt-[-40px]" style={{ color }}>
        {Math.round(score)}
      </p>

      <p className="text-gray-400 text-sm mt-1">Fit Score</p>
    </div>
  );
}

function SkillChip({ skill, type }) {
  const base = "px-3 py-1 rounded-full text-xs font-medium";

  const styles =
    type === 'matched'
      ? `${base} bg-green-100 text-green-700`
      : `${base} bg-red-100 text-red-700`;

  return <span className={styles}>{skill}</span>;
}



export default function Dashboard() {
  const { sessionId } = useParams();
  const { state: data } = useLocation();
  const navigate = useNavigate();

  const [preparing, setPreparing] = useState(false);
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(!data);

  const [prevSessionId, setPrevSessionId] = useState(sessionId);
  if (sessionId !== prevSessionId) {
    setPrevSessionId(sessionId);
    if (!data) {
      setLoadingSession(true);
      setSession(null);
    }
  }

  useEffect(() => {
    if (!data) {
      getSession(sessionId)
        .then((result) => setSession(result))
        .catch(() => {})
        .finally(() => setLoadingSession(false));
    }
  }, [data, sessionId]);

  const sessionData = data || session;

  const handleStartInterview = async () => {
    try {
      setPreparing(true);

      await prepareInterview(sessionId);

      navigate(`/interview/${sessionId}`);
    } catch (error) {
      console.error(error);
      alert('Failed to prepare interview.');
    } finally {
      setPreparing(false);
    }
  };

  if (!sessionData) {
    return (
      <div className="text-center text-gray-500 py-20">
        {loadingSession ? 'Loading your session...' : 'No session data found.'}
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">

      {/* Score + Summary */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 flex gap-8 items-start">
        <ScoreGauge score={sessionData.fit_score} />

        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900 mb-2">
            Resume Analysis
          </h2>

          <p className="text-gray-600 text-sm leading-relaxed">
            {sessionData.summary}
          </p>
        </div>
      </div>

      {/* Skills */}
      <div className="grid grid-cols-2 gap-4">

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-700 mb-3">
            Matched Skills
          </h3>

          <div className="flex flex-wrap gap-2">
            {sessionData.matched_skills?.map((skill) => (
              <SkillChip
                key={skill}
                skill={skill}
                type="matched"
              />
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-700 mb-3">
            Missing Skills
          </h3>

          <div className="flex flex-wrap gap-2">
            {sessionData.missing_skills?.map((skill) => (
              <SkillChip
                key={skill}
                skill={skill}
                type="missing"
              />
            ))}
          </div>
        </div>

      </div>

      {/* Action Plan */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
            <i className="ti ti-checklist text-blue-600 text-lg" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              Action Plan
            </h3>
            <p className="text-sm text-gray-500">
              Recommended fixes to optimize your resume for ATS screening.
            </p>
          </div>
        </div>

        {sessionData.recommendations?.length > 0 ? (
          <div className="grid gap-3">
            {sessionData.recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="flex gap-4 items-start rounded-xl border border-blue-100 bg-blue-50/20 p-4"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                  {idx + 1}
                </span>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {rec}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 italic">
            Recommendations will be generated after your resume is analyzed.
          </p>
        )}
      </div>

      {(sessionData.improved_skills?.length || sessionData.down_skills?.length) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sessionData.improved_skills?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-700 mb-3">
                Improved Skills Since Last Time
              </h3>
              <div className="flex flex-wrap gap-2">
                {sessionData.improved_skills.map((skill) => (
                  <span key={skill} className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-medium">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {sessionData.down_skills?.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-700 mb-3">
                Skills to Improve
              </h3>
              <div className="flex flex-wrap gap-2">
                {sessionData.down_skills.map((skill) => (
                  <span key={skill} className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-medium">
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Resume Mistakes & Critique */}
      {sessionData.mistakes?.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center border border-red-100">
              <i className="ti ti-alert-triangle text-red-600 text-lg" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Resume Mistakes & Critique
              </h3>
              <p className="text-sm text-gray-500">
                Identified critical content, format, spelling, or structural errors in your resume.
              </p>
            </div>
          </div>
          <div className="grid gap-3">
            {sessionData.mistakes.map((mistake, idx) => (
              <div
                key={idx}
                className="flex gap-4 items-start rounded-xl border border-red-100 bg-red-50/20 p-4"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-semibold text-red-700">
                  {idx + 1}
                </span>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {mistake}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Start Interview */}
      <button
        onClick={handleStartInterview}
        disabled={preparing}
        className="w-full bg-purple-600 text-white py-3 rounded-xl font-medium hover:bg-purple-700 disabled:opacity-50 transition"
      >
        {preparing
          ? 'Preparing Interview...'
          : 'Start Mock Interview'}
      </button>

    </div>
  );
}