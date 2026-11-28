import { useState, useEffect } from 'react';

const TargetIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4">
    <circle cx="12" cy="12" r="8" />
    <circle cx="12" cy="12" r="4.2" />
    <circle cx="12" cy="12" r="0.6" fill="currentColor" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-4 h-4">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const ScoreRing = ({ score, color }) => {
  const radius = 34;
  const strokeWidth = 6.5;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center w-24 h-24">
      <svg className="w-24 h-24 transform -rotate-90">
        {/* Background track */}
        <circle
          cx="48"
          cy="48"
          r={radius}
          stroke="currentColor"
          strokeWidth={strokeWidth}
          fill="transparent"
          className="text-gray-150 dark:text-gray-700/50"
        />
        {/* Animated fill track */}
        <circle
          cx="48"
          cy="48"
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-black text-gray-900 dark:text-white leading-none">
          {score}
        </span>
        <span className="text-[8px] font-extrabold uppercase text-gray-400 dark:text-gray-550 mt-0.5 tracking-wider">
          Match
        </span>
      </div>
    </div>
  );
};

export default function LiveDemoWidget() {
  const [state, setState] = useState(1);
  const [prevState, setPrevState] = useState(1);
  const [score, setScore] = useState(0);

  if (state !== prevState) {
    setPrevState(state);
    if (state === 1 || state === 2) {
      setScore(0);
    } else if (state === 3) {
      setScore(73);
    } else if (state === 4) {
      setScore(89);
    }
  }

  // Rotate through 4 states
  useEffect(() => {
    const interval = setInterval(() => {
      setState((prev) => (prev === 4 ? 1 : prev + 1));
    }, 4500);
    return () => clearInterval(interval);
  }, []);

  // Animate score counter
  useEffect(() => {
    if (state === 2) {
      let start = 0;
      const end = 73;
      const duration = 1200;
      const step = Math.ceil(end / (duration / 16)); // ~60fps
      const timer = setInterval(() => {
        start += step;
        if (start >= end) {
          start = end;
          clearInterval(timer);
        }
        setScore(start);
      }, 16);
      return () => clearInterval(timer);
    } else if (state === 3) {
      let start = 73;
      const end = 89;
      const duration = 800;
      const step = Math.ceil((end - start) / (duration / 16));
      const timer = setInterval(() => {
        start += step;
        if (start >= end) {
          start = end;
          clearInterval(timer);
        }
        setScore(start);
      }, 16);
      return () => clearInterval(timer);
    }
  }, [state]);

  // Color for score ring
  const ringColor = state === 2 ? '#D97706' : '#0D9488'; // Amber for analyzing, Teal for strong match

  return (
    <div className="w-full max-w-[560px] bg-white dark:bg-gray-800 rounded-3xl border border-gray-200/80 dark:border-gray-700/80 shadow-2xl shadow-teal-500/10 dark:shadow-teal-400/5 overflow-hidden flex flex-col transition-all duration-300">
      {/* Top action row */}
      <div className="bg-gray-50/50 dark:bg-gray-900/40 border-b border-gray-150 dark:border-gray-700/60 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            See it in action
          </span>
        </div>
        <span className="text-[9px] font-extrabold bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border border-teal-200/50 dark:border-teal-900/30 px-2.5 py-0.5 rounded">
          Sample result
        </span>
      </div>

      {/* Browser Chrome Header */}
      <div className="bg-gray-100/50 dark:bg-gray-900/25 px-6 py-3 flex items-center gap-3 border-b border-gray-150 dark:border-gray-700/40">
        <div className="flex gap-1.5 shrink-0">
          <span className="w-2.5 h-2.5 rounded-full bg-red-400/80"></span>
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/80"></span>
          <span className="w-2.5 h-2.5 rounded-full bg-green-400/80"></span>
        </div>
        <div className="flex-1 bg-white dark:bg-gray-850 border border-gray-200/60 dark:border-gray-700/60 rounded-xl py-1 px-4 text-[10px] text-gray-400 dark:text-gray-550 font-mono truncate text-left">
          resumeai.app/tailor-preview
        </div>
      </div>

      {/* Main Dual Panels Wrapper */}
      <div className="p-6 flex gap-5 bg-white dark:bg-gray-800 text-left items-stretch min-h-[260px]">
        {/* LEFT PANEL: Fictional Candidate Resume Card */}
        <div className="w-[54%] bg-gray-50/40 dark:bg-gray-900/20 border border-gray-150 dark:border-gray-700/50 rounded-2xl p-5 flex flex-col justify-between space-y-4 relative overflow-hidden transition-all duration-300">
          
          {/* Header */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h4 className="text-sm font-black text-gray-900 dark:text-white leading-none">
                Ananya Sharma
              </h4>
              {state === 4 && (
                <span className="text-[8px] font-black uppercase bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-900 px-1.5 py-0.5 rounded-sm tracking-wide shrink-0 animate-in fade-in zoom-in-75 duration-300">
                  JD-Matched
                </span>
              )}
            </div>
            <p className="text-[10px] text-gray-405 dark:text-gray-500 font-bold leading-none">
              Sr. Product Designer
            </p>
          </div>

          {/* Target Info */}
          <div className="bg-white dark:bg-gray-850 border border-gray-150 dark:border-gray-700/60 p-2.5 rounded-xl text-[9px] space-y-1 leading-tight">
            <span className="text-gray-400 font-semibold block">Applying to:</span>
            <span className="text-gray-850 dark:text-gray-200 font-extrabold block">Product Architect @ OpenAI</span>
          </div>

          {/* Experience Section */}
          <div className="space-y-2.5 relative">
            {/* Ambient CSS Particle indicators (State 2) */}
            {state === 2 && (
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-around">
                <span className="absolute top-1 left-2 w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping opacity-75"></span>
                <span className="absolute bottom-2 right-4 w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping opacity-75"></span>
              </div>
            )}

            <span className="text-[8px] font-black text-gray-400 dark:text-gray-500 tracking-wider uppercase block">
              Experience
            </span>
            <div className="space-y-2.5">
              {/* Bullet 1 */}
              <div className="flex items-start gap-1.5">
                {state >= 3 ? (
                  <span className="text-teal-500 dark:text-teal-400 shrink-0 mt-0.5 animate-in zoom-in duration-300">
                    <CheckCircleIcon />
                  </span>
                ) : (
                  <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600 mt-1.5 shrink-0"></span>
                )}
                
                <div className="relative flex-1">
                  {/* State 1 & 2: Vague */}
                  <p className={`text-[10px] leading-snug text-gray-400 dark:text-gray-600 transition-opacity duration-500 ${state >= 3 ? 'opacity-0 absolute inset-0 line-through' : 'opacity-100'}`}>
                    Worked on designing features for the mobile app.
                  </p>
                  {/* State 3 & 4: Tailored */}
                  <p className={`text-[10px] leading-snug text-gray-800 dark:text-gray-200 font-bold transition-all duration-500 ${state >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1 pointer-events-none'}`}>
                    Designed mobile interface increasing conversion rate by 18%.
                  </p>
                </div>
              </div>

              {/* Bullet 2 */}
              <div className="flex items-start gap-1.5">
                {state >= 3 ? (
                  <span className="text-teal-500 dark:text-teal-400 shrink-0 mt-0.5 animate-in zoom-in duration-300">
                    <CheckCircleIcon />
                  </span>
                ) : (
                  <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600 mt-1.5 shrink-0"></span>
                )}

                <div className="relative flex-1">
                  {/* State 1 & 2: Vague */}
                  <p className={`text-[10px] leading-snug text-gray-400 dark:text-gray-600 transition-opacity duration-500 ${state >= 3 ? 'opacity-0 absolute inset-0 line-through' : 'opacity-100'}`}>
                    Collaborated with engineers to build code.
                  </p>
                  {/* State 3 & 4: Tailored */}
                  <p className={`text-[10px] leading-snug text-gray-800 dark:text-gray-200 font-bold transition-all duration-500 ${state >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1 pointer-events-none'}`}>
                    Partnered with engineers using Figma variables to save 20 hrs/week.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Skills Section */}
          <div className="space-y-1">
            <span className="text-[8px] font-black text-gray-400 dark:text-gray-550 tracking-wider uppercase block">
              Skills
            </span>
            <div className="flex flex-wrap gap-1 text-[7px] font-black text-gray-550 dark:text-gray-400">
              <span className="bg-gray-100 dark:bg-gray-850 px-1.5 py-0.5 rounded-sm border border-gray-200/50 dark:border-gray-700/50">FIGMA</span>
              <span className="bg-gray-100 dark:bg-gray-850 px-1.5 py-0.5 rounded-sm border border-gray-200/50 dark:border-gray-700/50">PROTOTYPING</span>
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Decorative Real-Time Animation Details */}
        <div className="w-[46%] border border-gray-150 dark:border-gray-700/50 rounded-2xl p-5 flex flex-col items-center justify-center bg-gray-50/20 dark:bg-gray-900/10 min-h-[160px] relative transition-all duration-300">
          
          {/* STATE 1: Comparing Loader */}
          {state === 1 && (
            <div className="flex flex-col items-center justify-center flex-1 h-full w-full text-center space-y-3.5 animate-in fade-in duration-300">
              <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
              <p className="text-xs font-black text-gray-700 dark:text-gray-300">
                Comparing keywords
              </p>
              <p className="text-[9.5px] text-gray-400 dark:text-gray-500 font-medium max-w-[130px] mx-auto leading-relaxed">
                Analyzing resume against OpenAI job guidelines
              </p>
            </div>
          )}

          {/* STATE 2: Analyzing Score Increments & Chip reveals */}
          {state === 2 && (
            <div className="flex flex-col items-center justify-center flex-1 h-full w-full text-center space-y-3 animate-in fade-in duration-300">
              <div className="flex justify-center">
                <ScoreRing score={score} color={ringColor} />
              </div>
              <div className="space-y-1">
                <p className="text-[9.5px] font-black text-amber-700 dark:text-amber-400">
                  Adding skills...
                </p>
                <div className="flex flex-wrap justify-center gap-1 max-w-[140px] mx-auto">
                  <span className="text-[8px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60 animate-in fade-in zoom-in-75 duration-200">
                    Figma
                  </span>
                  <span className="text-[8px] font-extrabold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60 animate-in fade-in zoom-in-75 duration-500">
                    A/B Testing
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* STATE 3: Match Results & Corrected Text Status */}
          {state === 3 && (
            <div className="flex flex-col items-center justify-center flex-1 h-full w-full text-center space-y-3 animate-in fade-in duration-300">
              <div className="flex justify-center">
                <ScoreRing score={score} color={ringColor} />
              </div>
              <div className="space-y-1.5">
                <span className="inline-block text-[8.5px] font-black px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-900/50 uppercase tracking-wider animate-bounce">
                  Strong Match
                </span>
                <p className="text-[8.5px] text-gray-400 dark:text-gray-500 font-bold max-w-[120px] mx-auto leading-tight">
                  Qualifications verified
                </p>
              </div>
            </div>
          )}

          {/* STATE 4: Final Success completed and Download ready */}
          {state === 4 && (
            <div className="flex flex-col items-center justify-center flex-1 h-full w-full text-center space-y-4 animate-in fade-in zoom-in-95 duration-300">
              <div className="w-12 h-12 rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-150 dark:border-teal-900 flex items-center justify-center mx-auto text-teal-600 dark:text-teal-400 shadow-sm shadow-teal-500/20">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <p className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider">
                Tailoring Done
              </p>
              <div className="bg-teal-600 dark:bg-teal-500 text-white rounded-lg px-3 py-1 text-[9px] font-bold inline-flex items-center gap-1.5 shadow-sm shadow-teal-500/20">
                📄 Ready to Send
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Footer message strip (State 4) */}
      <div className="relative">
        <div className={`bg-teal-500 dark:bg-teal-600 text-white text-center py-2 px-4 text-[9.5px] font-extrabold transition-all duration-500 flex items-center justify-center gap-1.5 ${state === 4 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none absolute inset-x-0 bottom-0'}`}>
          <TargetIcon />
          Your resume is optimized and ATS-ready
        </div>
      </div>

      {/* Progress loop indicators at the bottom */}
      <div className="bg-gray-50/50 dark:bg-gray-900/40 border-t border-gray-150 dark:border-gray-700/60 py-4 flex justify-center gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <button
            key={step}
            onClick={() => setState(step)}
            className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${state === step ? 'bg-teal-500 dark:bg-teal-400 w-3' : 'bg-gray-300 dark:bg-gray-700'}`}
            aria-label={`Go to state ${step}`}
          />
        ))}
      </div>
    </div>
  );
}
