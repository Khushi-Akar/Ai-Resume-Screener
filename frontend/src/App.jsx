import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import Upload from './pages/Upload';
import ToolsMenu from './components/ToolsMenu';
import TailorPage from './pages/TailorPage';
import Dashboard from './pages/Dashboard';
import Home from './pages/Home';
import ConversationalInterview from './pages/Interview';
import InterviewPrep from './pages/InterviewPrep';
import InterviewReview from './pages/InterviewReview';
import Login from './pages/Login';
import Register from './pages/Register';
import RequireAuth from './components/RequireAuth';
import Quiz from './pages/Quiz';
import Leaderboard from './pages/Leaderboard';
import ResumeHistory from './pages/ResumeHistory';
import AdminDashboard from './pages/AdminDashboard';
import Settings from './pages/Settings';
import ErrorBoundary from './components/ErrorBoundary';
import { DraftProvider, useDraft } from './context/DraftContext';
import { setClientRedirectHandler } from './api/client';
import { useEffect } from 'react';

function ClientRedirectSync() {
  const navigate = useNavigate();
  const { setDraftSourcePath } = useDraft();

  useEffect(() => {
    setClientRedirectHandler(navigate, (path) => {
      setDraftSourcePath(path);
    });
    return () => {
      setClientRedirectHandler(null, null);
    };
  }, [navigate, setDraftSourcePath]);

  return null;
}

function App() {
  const { theme, toggleTheme } = useTheme();
  const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
  const latestSessionId = typeof window !== 'undefined' ? localStorage.getItem('latestSessionId') : null;
  
  // Parse is_admin status from JWT client-side
  let isAdmin = false;
  if (token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        window.atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      isAdmin = !!JSON.parse(jsonPayload).is_admin;
    } catch (e) {}
  }

  return (
    <DraftProvider>
      <BrowserRouter>
        <ClientRedirectSync />
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-200">
          {/* Navigation */}
          <nav className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
            <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-6 justify-between">
              <div className="flex items-center gap-8">
                <h1 className="text-xl font-bold text-blue-600 dark:text-blue-400">ResumeAI</h1>
                {token && (
                  <>
                    <ToolsMenu />
                    <a href="/quiz" className="text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1">Quiz</a>
                    <a href="/leaderboard" className="text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1">Leaderboard</a>
                    {isAdmin && <a href="/admin" className="text-sm text-red-600 dark:text-red-400 font-semibold hover:text-red-700 dark:hover:text-red-300 focus:outline-none focus:ring-2 focus:ring-red-500 rounded px-1">Admin</a>}
                  </>
                )}
              </div>
              <div className="flex items-center gap-4">
                <button
                  onClick={toggleTheme}
                  className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700 transition focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                  {theme === 'dark' ? (
                    <Sun className="w-5 h-5 text-yellow-500" />
                  ) : (
                    <Moon className="w-5 h-5 text-gray-600" />
                  )}
                </button>

                {token ? (
                  <>
                    <a href="/settings" className="text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1">Settings</a>
                    <button
                      onClick={() => {
                        localStorage.removeItem('authToken');
                        window.location.href = '/login';
                      }}
                      className="text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1"
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <>
                    <a href="/login" className="text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1">Login</a>
                    <a href="/register" className="text-sm text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 rounded px-1">Register</a>
                  </>
                )}
              </div>
            </div>
          </nav>
          {/* Pages */}
          <main className="max-w-7xl mx-auto px-6 py-8">
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<RequireAuth><Home /></RequireAuth>} />
                <Route path="/upload" element={<RequireAuth><Upload /></RequireAuth>} />
                <Route path="/tailor" element={<RequireAuth><TailorPage /></RequireAuth>} />
                <Route path="/interview-prep" element={<RequireAuth><InterviewPrep /></RequireAuth>} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/dashboard/:sessionId" element={<RequireAuth><Dashboard /></RequireAuth>} />
                <Route path="/interview/:sessionId" element={<RequireAuth><ConversationalInterview /></RequireAuth>} />
                <Route path="/interview-review/:sessionId" element={<RequireAuth><InterviewReview /></RequireAuth>} />
                <Route path="/quiz" element={<RequireAuth><Quiz /></RequireAuth>} />
                <Route path="/quiz/:sessionId" element={<RequireAuth><Quiz /></RequireAuth>} />
                <Route path="/leaderboard" element={<RequireAuth><Leaderboard /></RequireAuth>} />
                <Route path="/history" element={<RequireAuth><ResumeHistory /></RequireAuth>} />
                <Route path="/admin" element={<RequireAuth><AdminDashboard /></RequireAuth>} />
                <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
              </Routes>
            </ErrorBoundary>
          </main>
        </div>
      </BrowserRouter>
    </DraftProvider>
  );
}
export default App;