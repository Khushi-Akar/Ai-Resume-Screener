import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSessionSummary } from '../api/client';

export default function InterviewReview() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [review, setReview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getSessionSummary(sessionId)
      .then(data => {
        setReview(data);
      })
      .catch(() => {
        setError('Failed to load interview review.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [sessionId]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto text-center py-20 text-gray-500">
        Loading interview review...
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="max-w-3xl mx-auto text-center py-20 text-red-600">
        {error || 'No review available.'}
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-start gap-6">
          <div className="w-20 h-20 rounded-3xl bg-indigo-50 flex items-center justify-center">
            <div className="text-3xl font-bold text-indigo-600">
              {review.average_score}
            </div>
          </div>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Interview review</h1>
            <p className="text-gray-600 mt-2">
              Final score, category insights, and improvement notes from this session.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mt-6">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm text-gray-500">Answered</p>
            <p className="text-2xl font-semibold text-gray-900">{review.answered}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-sm text-gray-500">Total questions</p>
            <p className="text-2xl font-semibold text-gray-900">{review.total_questions}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900">Strengths</h2>
          <ul className="mt-4 space-y-2 text-sm text-gray-600">
            {review.strengths?.length ? review.strengths.map((item, index) => (
              <li key={index} className="rounded-xl bg-green-50 p-3">{item}</li>
            )) : <li>No strengths recorded.</li>}
          </ul>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900">Areas to improve</h2>
          <ul className="mt-4 space-y-2 text-sm text-gray-600">
            {review.improvements?.length ? review.improvements.map((item, index) => (
              <li key={index} className="rounded-xl bg-amber-50 p-3">{item}</li>
            )) : <li>No improvement notes recorded.</li>}
          </ul>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900">Skill gaps</h2>
          <ul className="mt-4 space-y-2 text-sm text-gray-600">
            {review.missing_skills?.length ? review.missing_skills.map((item, index) => (
              <li key={index} className="rounded-xl bg-red-50 p-3">{item}</li>
            )) : <li>No missing skills found.</li>}
          </ul>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900">Question review</h2>
        <div className="mt-4 space-y-4">
          {review.questions?.map((question) => (
            <div key={question.id} className="rounded-2xl border border-gray-100 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold text-gray-900">{question.category} / {question.difficulty}</p>
                <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
                  {question.score || 'N/A'}
                </span>
              </div>
              <p className="mt-2 text-sm text-gray-700">{question.question}</p>
              {question.feedback && (
                <p className="mt-3 text-sm text-gray-600">{question.feedback}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-3 flex-col sm:flex-row">
        <button
          onClick={() => navigate(`/dashboard/${sessionId}`)}
          className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Back to dashboard
        </button>
        <button
          onClick={() => navigate('/')}
          className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Return home
        </button>
      </div>
    </div>
  );
}
