import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Upload from './pages/Upload';
import Dashboard from './pages/Dashboard';
import ConversationalInterview from './pages/Interview';
import InterviewReview from './pages/InterviewReview';
import Login from './pages/Login';
import Register from './pages/Register';
import RequireAuth from './components/RequireAuth';

function App() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-50">
        {/* Navigation */}
        <nav className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-6 justify-between">
            <div className="flex items-center gap-8">
              <h1 className="text-xl font-bold text-blue-600">ResumeAI</h1>
              <a href="/" className="text-sm text-gray-600 hover:text-blue-600">Upload</a>
            </div>
            <div className="flex items-center gap-4">
              {token ? (
                <button
                  onClick={() => {
                    localStorage.removeItem('authToken');
                    window.location.href = '/login';
                  }}
                  className="text-sm text-gray-600 hover:text-blue-600"
                >
                  Logout
                </button>
              ) : (
                <>
                  <a href="/login" className="text-sm text-gray-600 hover:text-blue-600">Login</a>
                  <a href="/register" className="text-sm text-gray-600 hover:text-blue-600">Register</a>
                </>
              )}
            </div>
          </div>
        </nav>
        {/* Pages */}
        <main className="max-w-5xl mx-auto px-6 py-8">
          <Routes>
            <Route path="/" element={<RequireAuth><Upload /></RequireAuth>} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/dashboard/:sessionId" element={<RequireAuth><Dashboard /></RequireAuth>} />
            <Route path="/interview/:sessionId" element={<RequireAuth><ConversationalInterview /></RequireAuth>} />
            <Route path="/interview-review/:sessionId" element={<RequireAuth><InterviewReview /></RequireAuth>} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
export default App;