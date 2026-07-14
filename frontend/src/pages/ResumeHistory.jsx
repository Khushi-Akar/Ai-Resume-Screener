import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getResumeHistory, getResumeDiff } from '../api/client';

export default function ResumeHistory() {
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [trend, setTrend] = useState([]);
  const [loading, setLoading] = useState(true);

  // Comparison selection
  const [selectedIds, setSelectedIds] = useState([]); // Array of maximum 2 session IDs
  
  // Diff viewer state
  const [diffData, setDiffData] = useState(null);
  const [diffLoading, setDiffLoading] = useState(false);

  // Helper to decode userId from token
  const getUserIdFromToken = () => {
    const token = localStorage.getItem('authToken');
    if (!token) return null;
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        window.atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload).user_id;
    } catch (e) {
      console.error('Failed to decode user_id from token:', e);
      return null;
    }
  };

  const userId = getUserIdFromToken();

  useEffect(() => {
    if (userId) {
      fetchHistory();
    } else {
      setLoading(false);
    }
  }, [userId]);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const data = await getResumeHistory(userId);
      setHistory(data.history || []);
      setTrend(data.score_trend || []);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 2) {
        // Replace the oldest selection
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const handleCompare = async () => {
    if (selectedIds.length !== 2) return;
    
    // Sort selectedIds so that the older session is A and newer is B
    // History is ordered desc by created_at, so item with larger index in history list is older (Version A)
    const index0 = history.findIndex((h) => h.session_id === selectedIds[0]);
    const index1 = history.findIndex((h) => h.session_id === selectedIds[1]);

    const sessionAId = index0 > index1 ? selectedIds[0] : selectedIds[1];
    const sessionBId = index0 > index1 ? selectedIds[1] : selectedIds[0];

    try {
      setDiffLoading(true);
      setDiffData(null);
      const result = await getResumeDiff(sessionAId, sessionBId);
      setDiffData(result);
    } catch (err) {
      console.error('Failed to load diff details:', err);
      alert('Error fetching resume comparison.');
    } finally {
      setDiffLoading(false);
    }
  };

  const handleClearCompare = () => {
    setSelectedIds([]);
    setDiffData(null);
  };

  if (!userId) {
    return (
      <div className="text-center py-20 bg-white border border-gray-200 rounded-xl p-8 max-w-md mx-auto">
        <p className="text-red-500 font-medium">Session Expired</p>
        <button 
          onClick={() => navigate('/login')}
          className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700"
        >
          Go to Login
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Resume Version History</h2>
          <p className="text-sm text-gray-500 mt-1">
            Track and compare historical versions of your scanned resumes.
          </p>
        </div>
        <button
          onClick={() => navigate(-1)}
          className="bg-gray-50 hover:bg-gray-100 text-gray-700 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 transition"
        >
          Back to Dashboard
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Timeline Panel */}
        <div className="md:col-span-1 space-y-4">
          <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-gray-100">
              <h3 className="font-bold text-gray-800 text-sm">Upload Timeline</h3>
              {selectedIds.length > 0 && (
                <button 
                  onClick={handleClearCompare}
                  className="text-xs text-red-500 hover:underline"
                >
                  Clear ({selectedIds.length})
                </button>
              )}
            </div>

            {loading ? (
              <div className="text-center py-10 text-gray-400 text-sm">Loading timeline...</div>
            ) : history.length > 0 ? (
              <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
                {history.map((item) => {
                  const isSelected = selectedIds.includes(item.session_id);
                  const uploadDate = new Date(item.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  return (
                    <div 
                      key={item.session_id}
                      onClick={() => handleSelect(item.session_id)}
                      className={`cursor-pointer border p-3.5 rounded-xl transition ${
                        isSelected 
                          ? 'border-blue-500 bg-blue-50/20' 
                          : 'border-gray-200 bg-white hover:border-blue-300'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2">
                          <input 
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}} // Handled by div onClick
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4.5 w-4.5"
                          />
                          <span className="text-xs font-semibold bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md">
                            v{item.version}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-blue-600">
                          {item.fit_score}%
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-2 font-medium">{uploadDate}</p>
                      <p className="text-xs text-gray-600 mt-1 line-clamp-2">{item.summary}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-10 text-gray-400 text-xs italic">No uploads recorded yet.</div>
            )}

            {/* Compare trigger */}
            {selectedIds.length === 2 && (
              <button
                onClick={handleCompare}
                disabled={diffLoading}
                className="w-full bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold hover:bg-blue-700 transition"
              >
                {diffLoading ? 'Comparing...' : 'Compare Selected'}
              </button>
            )}
          </div>
        </div>

        {/* Diff / Comparison display panel */}
        <div className="md:col-span-2 space-y-6">
          {diffLoading ? (
            <div className="bg-white border border-gray-200 rounded-xl p-20 flex flex-col justify-center items-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-4"></div>
              <p className="text-gray-500 text-sm font-medium">Computing resume difference...</p>
            </div>
          ) : diffData ? (
            /* Diff Viewer Component Output */
            <div className="space-y-6">
              
              {/* Summary / Deltas Bar */}
              <div className="bg-white border border-gray-200 rounded-xl p-5 grid grid-cols-3 gap-4 text-center">
                <div className="border-r border-gray-100 py-1">
                  <span className="text-gray-400 text-xs font-medium uppercase">Version A (v{diffData.version_a})</span>
                  <p className="text-2xl font-bold text-gray-700 mt-1">{diffData.score_a}%</p>
                </div>
                <div className="border-r border-gray-100 py-1">
                  <span className="text-gray-400 text-xs font-medium uppercase">Version B (v{diffData.version_b})</span>
                  <p className="text-2xl font-bold text-gray-700 mt-1">{diffData.score_b}%</p>
                </div>
                <div className="py-1">
                  <span className="text-gray-400 text-xs font-medium uppercase">Fit Score Change</span>
                  <p className={`text-2xl font-black mt-1 ${
                    diffData.score_delta > 0 
                      ? 'text-green-600' 
                      : diffData.score_delta < 0 
                      ? 'text-red-600' 
                      : 'text-gray-600'
                  }`}>
                    {diffData.score_delta > 0 ? `+${diffData.score_delta}` : diffData.score_delta}%
                  </p>
                </div>
              </div>

              {/* Skills Delta Widget */}
              <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
                <h4 className="font-bold text-gray-800 text-sm pb-2 border-b border-gray-100">Skills Comparison</h4>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Matched Skills changes */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-gray-500 uppercase">Matched Skills Delta</span>
                    {diffData.skills_delta.matched_added.length === 0 && diffData.skills_delta.matched_removed.length === 0 ? (
                      <p className="text-xs text-gray-400 italic">No change in matched skills.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {diffData.skills_delta.matched_added.map((s) => (
                          <span key={s} className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                            + {s}
                          </span>
                        ))}
                        {diffData.skills_delta.matched_removed.map((s) => (
                          <span key={s} className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200 line-through">
                            - {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Missing Skills changes */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-gray-500 uppercase">Missing Skills Delta</span>
                    {diffData.skills_delta.missing_added.length === 0 && diffData.skills_delta.missing_removed.length === 0 ? (
                      <p className="text-xs text-gray-400 italic">No change in missing skills.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {diffData.skills_delta.missing_removed.map((s) => (
                          <span key={s} className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200">
                            Fixed: {s}
                          </span>
                        ))}
                        {diffData.skills_delta.missing_added.map((s) => (
                          <span key={s} className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                            New: {s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Text Diff View */}
              <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
                <h4 className="font-bold text-gray-800 text-sm pb-2 border-b border-gray-100">Resume Text Diff</h4>
                
                <div className="whitespace-pre-wrap font-sans text-sm leading-relaxed border p-6 bg-gray-50/30 rounded-xl max-h-[400px] overflow-y-auto">
                  {diffData.inline_diff.map((chunk, idx) => {
                    if (chunk.type === 'equal') {
                      return <span key={idx} className="text-gray-800">{chunk.value}</span>;
                    } else if (chunk.type === 'insert') {
                      return (
                        <span key={idx} className="bg-green-100 text-green-800 px-1 rounded font-medium border-b border-green-200">
                          {chunk.value}
                        </span>
                      );
                    } else {
                      return (
                        <span key={idx} className="bg-red-100 text-red-800 px-1 rounded line-through border-b border-red-200">
                          {chunk.value}
                        </span>
                      );
                    }
                  })}
                </div>
              </div>

            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-20 text-center space-y-2">
              <span className="text-3xl">⚖️</span>
              <h4 className="font-bold text-gray-800">Compare Resume Uploads</h4>
              <p className="text-sm text-gray-400 max-w-sm mx-auto">
                Select any two resume versions from the timeline on the left, then click <b>Compare Selected</b> to inspect changes.
              </p>
            </div>
          )}
        </div>

      </div>

    </div>
  );
}
