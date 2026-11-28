import { useState, useEffect, useCallback } from 'react';
import { getLeaderboard } from '../api/client';

export default function Leaderboard() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const leaderboard = await getLeaderboard();
      setData(leaderboard);
    } catch (err) {
      console.error('Failed to load leaderboard data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const handleRefresh = () => {
    setLoading(true);
    fetchLeaderboard();
  };

  return (
    <div className="max-w-2xl mx-auto bg-white border border-gray-200 rounded-xl p-6 space-y-6">
      
      {/* Title */}
      <div className="flex items-center justify-between border-b border-gray-100 pb-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quiz Leaderboard</h2>
          <p className="text-sm text-gray-500 mt-0.5">Top 10 users ranked by total correct answers and speed.</p>
        </div>
        <button 
          onClick={handleRefresh}
          className="text-xs font-medium text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100 transition"
        >
          🔄 Refresh
        </button>
      </div>

      {/* Leaderboard Table */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      ) : data.length > 0 ? (
        <div className="overflow-hidden border border-gray-200 rounded-lg">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-semibold uppercase text-xs">
                <th className="px-4 py-3 text-center w-16">Rank</th>
                <th className="px-6 py-3">User</th>
                <th className="px-4 py-3 text-center">Correct Answers</th>
                <th className="px-4 py-3 text-center">Avg Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {data.map((row) => (
                <tr 
                  key={row.rank} 
                  className={`hover:bg-gray-50/50 ${
                    row.rank === 1 ? 'bg-amber-50/10' : ''
                  }`}
                >
                  <td className="px-4 py-4 text-center">
                    {row.rank === 1 ? (
                      <span className="text-xl">🥇</span>
                    ) : row.rank === 2 ? (
                      <span className="text-xl">🥈</span>
                    ) : row.rank === 3 ? (
                      <span className="text-xl">🥉</span>
                    ) : (
                      <span className="font-semibold text-gray-400">{row.rank}</span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-800">
                    {row.email}
                  </td>
                  <td className="px-4 py-4 text-center text-gray-700 font-medium">
                    {row.correct_count}
                  </td>
                  <td className="px-4 py-4 text-center text-gray-500 font-mono">
                    {row.avg_time}s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-center py-20 border border-dashed border-gray-200 rounded-lg">
          <p className="text-gray-400 text-sm">No attempts recorded yet.</p>
          <p className="text-gray-400 text-xs mt-1">Be the first to complete a quiz and claim rank #1!</p>
        </div>
      )}

    </div>
  );
}
