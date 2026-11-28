import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
  LineChart, Line
} from 'recharts';
import { getAdminAnalytics } from '../api/client';

const COLORS = ['#EF4444', '#F59E0B', '#3B82F6', '#10B981']; // Red, Orange, Blue, Green for Pie chart

export default function AdminDashboard() {
  const navigate = useNavigate();
  // Helper to check is_admin from token
  const checkIsAdmin = () => {
    const token = localStorage.getItem('authToken');
    if (!token) return false;
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        window.atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return !!JSON.parse(jsonPayload).is_admin;
    } catch (e) {
      console.error(e);
      return false;
    }
  };

  const isAdmin = checkIsAdmin();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(isAdmin);
  const [error, setError] = useState('');

  const fetchAnalytics = useCallback(
    () =>
      getAdminAnalytics()
        .then((analyticsData) => {
          setError('');
          setData(analyticsData);
        })
        .catch((err) => {
          console.error(err);
          setError(err.response?.data?.detail || 'Failed to fetch admin analytics.');
        })
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    if (isAdmin) {
      fetchAnalytics();
    }
  }, [isAdmin, fetchAnalytics]);

  const handleRetry = () => {
    setLoading(true);
    setError('');
    fetchAnalytics();
  };

  if (!isAdmin) {
    return (
      <div className="text-center py-20 bg-white border border-gray-200 rounded-xl p-8 max-w-md mx-auto">
        <span className="text-4xl">⚠️</span>
        <h2 className="text-lg font-bold text-gray-900 mt-4">Access Denied</h2>
        <p className="text-sm text-gray-500 mt-2">
          This dashboard is reserved for administrator accounts only.
        </p>
        <button
          onClick={() => navigate('/')}
          className="mt-6 bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold hover:bg-blue-700"
        >
          Return Home
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="bg-white border border-gray-200 rounded-xl p-20 flex flex-col justify-center items-center max-w-5xl mx-auto">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-gray-500 text-sm font-medium">Fetching administrative metrics...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="text-center py-20 bg-white border border-gray-200 rounded-xl p-8 max-w-md mx-auto">
        <p className="text-red-500 font-semibold">Error Loading Analytics</p>
        <p className="text-xs text-gray-400 mt-1">{error}</p>
        <button
          onClick={handleRetry}
          className="mt-4 bg-gray-50 border border-gray-200 text-gray-700 px-4 py-2 rounded-xl text-sm font-semibold hover:bg-gray-100"
        >
          Retry
        </button>
      </div>
    );
  }

  const { kpis, top_missing_skills, score_distribution, daily_trend } = data;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Admin Analytics Dashboard</h2>
          <p className="text-sm text-gray-500 mt-1">
            Overview of application usage, resume scores, and skill gaps.
          </p>
        </div>
        <button
          onClick={() => navigate('/')}
          className="bg-gray-50 hover:bg-gray-100 text-gray-700 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 transition"
        >
          Back to Main Site
        </button>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm text-center">
          <span className="text-xs font-semibold text-gray-400 uppercase">Total Users</span>
          <p className="text-2xl font-bold text-gray-800 mt-1">{kpis.total_users}</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm text-center">
          <span className="text-xs font-semibold text-gray-400 uppercase">Resumes Uploaded</span>
          <p className="text-2xl font-bold text-gray-800 mt-1">{kpis.total_uploads}</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm text-center">
          <span className="text-xs font-semibold text-gray-400 uppercase">Interviews Done</span>
          <p className="text-2xl font-bold text-gray-800 mt-1">{kpis.total_interviews}</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm text-center">
          <span className="text-xs font-semibold text-gray-400 uppercase">Average Fit Score</span>
          <p className="text-2xl font-bold text-blue-600 mt-1">{kpis.avg_score}%</p>
        </div>

      </div>

      {/* Primary Graphs Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Bar Chart: Missing Skills */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-bold text-gray-800 text-sm">Top 10 Most Frequently Missing Skills</h3>
            <p className="text-xs text-gray-400">Common developer skills lacking from uploaded resumes.</p>
          </div>
          <div className="h-64">
            {top_missing_skills.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={top_missing_skills}
                  layout="vertical"
                  margin={{ top: 5, right: 20, left: 30, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" />
                  <YAxis dataKey="skill" type="category" width={90} style={{ fontSize: '10px' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3B82F6" radius={[0, 4, 4, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-gray-400 italic">
                No missing skills data available.
              </div>
            )}
          </div>
        </div>

        {/* Pie Chart: Score Distribution */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-bold text-gray-800 text-sm">Resume Score Distribution</h3>
            <p className="text-xs text-gray-400">Proportion of fit scores divided into performance bands.</p>
          </div>
          <div className="h-64 flex items-center">
            {score_distribution.some(d => d.value > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={score_distribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {[...score_distribution.keys()].map((index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="w-full text-center text-xs text-gray-400 italic">
                No resume scoring data recorded yet.
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Daily Uploads Line Chart */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-bold text-gray-800 text-sm">Resume Upload Activity (Last 30 Days)</h3>
          <p className="text-xs text-gray-400">Daily count of resume parsing and analysis requests.</p>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={daily_trend}
              margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" style={{ fontSize: '10px' }} />
              <YAxis allowDecimals={false} style={{ fontSize: '10px' }} />
              <Tooltip />
              <Line 
                type="monotone" 
                dataKey="uploads" 
                stroke="#10B981" 
                strokeWidth={2.5}
                activeDot={{ r: 6 }} 
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

    </div>
  );
}
