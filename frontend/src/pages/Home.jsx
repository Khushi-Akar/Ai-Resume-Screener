import { useNavigate } from 'react-router-dom';
import LiveDemoWidget from '../components/LiveDemoWidget';

const TargetIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="12" cy="12" r="0.6" fill="currentColor" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 12.5l2.3 2.3L16 10" />
  </svg>
);

const PencilIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 20h4L18.5 9.5a2.1 2.1 0 00-3-3L5 17v3z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6.5l3 3" />
  </svg>
);

const MessageSquareIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
  </svg>
);

export default function Home() {
  const navigate = useNavigate();
  const token = localStorage.getItem('authToken');
  let userEmail = '';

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
      userEmail = JSON.parse(jsonPayload).sub;
    } catch (e) {
      console.error('Failed to parse auth token:', e);
    }
  }

  const username = userEmail ? userEmail.split('@')[0] : 'user';

  const handleScrollToTools = () => {
    document.getElementById('active-tools')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="relative min-h-[calc(100vh-140px)] flex flex-col justify-between">
      {/* Background ambient glows */}
      <div className="absolute -top-20 -right-20 w-96 h-96 bg-teal-500/5 dark:bg-teal-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 -left-20 w-[400px] h-[400px] bg-indigo-500/5 dark:bg-indigo-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto w-full space-y-12 py-2 relative z-10">
        
        {/* 2-Column Hero Header */}
        <div className="flex flex-col lg:flex-row gap-8 items-center justify-between pt-4 pb-6">
          {/* Left Column: Greeting and Call to Action */}
          <div className="w-full lg:w-[46%] space-y-7 text-left">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800/80 px-3.5 py-1.5 rounded-full border border-gray-200/50 dark:border-gray-700/50">
              Resume Companion Hub
            </span>
            <div className="space-y-3">
              <h1 className="text-4xl md:text-[44px] font-black text-gray-900 dark:text-white tracking-tight leading-tight max-w-[400px]">
                Ready to elevate<br />
                your <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-500 to-indigo-500 font-black">career?</span>
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400 font-medium leading-relaxed">
                Welcome back, <span className="text-gray-800 dark:text-gray-200 font-bold">{username}</span>. Select one of our active AI-powered tools below to immediately optimize your resume draft for target job applications.
              </p>
            </div>

            {/* Bullet stat highlights */}
            <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-bold text-gray-650 dark:text-gray-400">
              <span className="flex items-center gap-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2.5 py-1 rounded-lg">
                ⚡ Instant score check
              </span>
              <span className="flex items-center gap-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2.5 py-1 rounded-lg">
                🎯 Visual keyword match
              </span>
              <span className="flex items-center gap-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 px-2.5 py-1 rounded-lg">
                🔒 100% secure & private
              </span>
            </div>

            {/* Explore Tools button */}
            <div className="pt-2">
              <button
                onClick={handleScrollToTools}
                className="bg-gradient-to-r from-teal-600 to-indigo-650 hover:from-teal-700 hover:to-indigo-750 text-white font-extrabold text-xs px-5 py-3 rounded-xl transition duration-200 inline-flex items-center gap-1.5 shadow-md shadow-indigo-500/10 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 dark:focus:ring-offset-gray-900"
              >
                Explore AI Tools
                <svg className="w-3.5 h-3.5 animate-bounce mt-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                </svg>
              </button>
            </div>
          </div>

          {/* Right Column: Animated Live Demo Widget */}
          <div className="w-full lg:w-[54%] flex justify-center lg:justify-end">
            <LiveDemoWidget />
          </div>
        </div>

        {/* Active Tools Section */}
        <div id="active-tools" className="space-y-6 pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            
            {/* Tailor with JD Card */}
            <button
              onClick={() => navigate('/tailor')}
              className="group text-left bg-white dark:bg-gray-800 rounded-3xl border border-gray-200/70 dark:border-gray-700/80 p-8 shadow-md hover:shadow-xl hover:-translate-y-1 hover:border-teal-500/40 dark:hover:border-teal-500/40 transition-all duration-300 flex flex-col justify-between h-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <div>
                <div className="bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 w-12 h-12 rounded-2xl flex items-center justify-center mb-6 border border-teal-100/50 dark:border-teal-900/30 transition-colors">
                  <TargetIcon />
                </div>
                <h2 className="text-xl font-extrabold text-gray-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                  Tailor with JD
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 font-medium leading-relaxed">
                  Rewrite and optimize your resume to match a specific job description. Highlight matched skills and address critical gaps in seconds.
                </p>
              </div>
              <div className="mt-8 inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-600 text-white gap-2 transition-all w-fit shadow-sm shadow-teal-600/10">
                Open Tool
                <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </div>
            </button>

            {/* Parseability Check Card */}
            <button
              onClick={() => navigate('/upload')}
              className="group text-left bg-white dark:bg-gray-800 rounded-3xl border border-gray-200/70 dark:border-gray-700/80 p-8 shadow-md hover:shadow-xl hover:-translate-y-1 hover:border-indigo-500/40 dark:hover:border-indigo-500/40 transition-all duration-300 flex flex-col justify-between h-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <div>
                <div className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 w-12 h-12 rounded-2xl flex items-center justify-center mb-6 border border-indigo-100/50 dark:border-indigo-900/30 transition-colors">
                  <CheckCircleIcon />
                </div>
                <h2 className="text-xl font-extrabold text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                  Parseability Check
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 font-medium leading-relaxed">
                  Check if ATS software can correctly read and extract your resume's structure in 30 seconds. Verify layout, font, and section headers instantly.
                </p>
              </div>
              <div className="mt-8 inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 text-white gap-2 transition-all w-fit shadow-sm shadow-indigo-600/10">
                Open Tool
                <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </div>
            </button>

            {/* Practice Interview Card */}
            <button
              onClick={() => navigate('/interview-prep')}
              className="group text-left bg-white dark:bg-gray-800 rounded-3xl border border-gray-200/70 dark:border-gray-700/80 p-8 shadow-md hover:shadow-xl hover:-translate-y-1 hover:border-amber-500/40 dark:hover:border-amber-500/40 transition-all duration-350 flex flex-col justify-between h-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <div>
                <div className="bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 w-12 h-12 rounded-2xl flex items-center justify-center mb-6 border border-amber-100/50 dark:border-amber-900/30 transition-colors">
                  <MessageSquareIcon />
                </div>
                <h2 className="text-xl font-extrabold text-gray-900 dark:text-white group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                  Practice Interview
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 font-medium leading-relaxed">
                  Practice dynamic behavioral & technical interview questions generated from your target job description. Get real-time audio analysis and a detailed report.
                </p>
              </div>
              <div className="mt-8 inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600 text-white gap-2 transition-all w-fit shadow-sm shadow-amber-600/10">
                Open Tool
                <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                </svg>
              </div>
            </button>

          </div>
        </div>

      </div>
    </div>
  );
}
