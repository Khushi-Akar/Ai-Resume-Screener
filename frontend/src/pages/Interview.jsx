/**
 * ConversationalInterview.jsx
 * Replace: frontend/src/pages/Interview.jsx
 *
 * A voice-driven conversational interview — AI speaks the question,
 * you speak your answer. Camera stays on for proctoring.
 * Uses Web Speech API for real-time live transcription and TTS.
 * Uses the /api/conversation/* endpoints.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import CameraGate from '../components/CameraGate';
import { startConversation, respondToConversation, evaluateConversation } from '../api/client';

import {
  AlertCircle,
  Loader2,
  Mic,
  Code,
  MessageCircle,
  Cpu,
  Briefcase,
  Users,
  TrendingUp,
  CheckCircle2,
  RotateCcw,
  Home,
  LayoutDashboard,
  MessageSquareQuote,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  XCircle,
  Check,
  AlertTriangle,
  Award,
} from 'lucide-react';

// ── Constants ────────────────────────────────────────────────────────────────
const PHASE = {
  CAMERA_SETUP: 'camera_setup',
  COUNTDOWN:    'countdown',
  QUESTION:     'question',      // showing question, user typing
  SUBMITTING:   'submitting',    // waiting for AI next question
  EVALUATING:   'evaluating',    // generating final report
  DONE:         'done',
};

// ── Shared Voice & Pause Constants ──────────────────────────────────────────
const SILENCE_SUBMIT_DELAY_MS = 2500; // 2.5s sustained silence after user speaks to auto-submit response
const MAX_VOICE_RECONNECT_RETRIES = 3; // Max silent reconnect attempts for speech recognition errors

// ── Typewriter ────────────────────────────────────────────────────────────────
function TypewriterText({ text, onDone, speed = 25 }) {
  const [prevText, setPrevText] = useState(text);
  const [shown, setShown] = useState('');
  const onDoneRef = useRef(onDone);

  if (text !== prevText) {
    setPrevText(text);
    setShown('');
  }

  // Keep the ref updated with the latest onDone callback
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!text) {
      onDoneRef.current?.();
      return;
    }

    let idx = 0;
    const interval = setInterval(() => {
      idx++;
      setShown(text.slice(0, idx));
      if (idx >= text.length) {
        clearInterval(interval);
        onDoneRef.current?.();
      }
    }, speed);

    return () => {
      clearInterval(interval);
    };
  }, [text, speed]);

  return (
    <span>
      {shown}
      {shown.length < text.length && (
        <span className="typewriter-cursor" style={{ borderRight: '2px solid currentColor', marginLeft: 2, animation: 'cur .7s infinite' }}>
          <style>{`@keyframes cur{0%,100%{opacity:1}50%{opacity:0}}`}</style>
        </span>
      )}
    </span>
  );
}

// ── Countdown ────────────────────────────────────────────────────────────────
function Countdown({ onDone }) {
  const [n, setN] = useState(3);
  const hasFiredRef = useRef(false);

  useEffect(() => {
    if (n <= 0) {
      if (!hasFiredRef.current) {
        hasFiredRef.current = true;
        console.log('[COUNTDOWN DEBUG] Countdown reached 0 -> triggering onDone exactly once');
        onDone();
      }
      return;
    }
    const t = setTimeout(() => setN(x => x - 1), 1000);
    return () => clearTimeout(t);
  }, [n, onDone]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(8,8,20,0.93)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
      <style>{`@keyframes popN{from{transform:scale(2);opacity:0}to{transform:scale(1);opacity:1}}`}</style>
      <div style={{ fontSize: n > 0 ? 110 : 68, fontWeight: 700, color: '#fff', animation: 'popN .5s ease-out', lineHeight: 1 }}>
        {n > 0 ? n : 'Go!'}
      </div>
      <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 15, marginTop: 18 }}>
        {n > 0 ? 'Interview starting...' : 'Good luck — speak clearly!'}
      </p>
    </div>
  );
}

// ── Circular Score Ring Gauge ────────────────────────────────────────────────
function ScoreRingHero({ value, size = 96 }) {
  const normalized = Math.max(0, Math.min(10, Number(value) || 0));
  const pct = (normalized / 10) * 100;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  
  // Tiers per approved spec: emerald for >=7, amber for 5-6.9, red/rose for <5
  const color = normalized >= 7 ? '#10B981' : normalized >= 5 ? '#F59E0B' : '#EF4444';
  const textColor = normalized >= 7
    ? 'text-emerald-600 dark:text-emerald-400'
    : normalized >= 5
    ? 'text-amber-600 dark:text-amber-400'
    : 'text-rose-600 dark:text-rose-400';

  return (
    <div className="relative flex items-center justify-center flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          className="text-gray-200 dark:text-gray-700"
          strokeWidth={stroke}
          stroke="currentColor"
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className={`text-2xl font-extrabold leading-none tracking-tight ${textColor}`}>
          {typeof value === 'number' ? (value % 1 === 0 ? value : value.toFixed(1)) : (value || '0')}
        </span>
        <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mt-0.5">
          / 10
        </span>
      </div>
    </div>
  );
}

// ── Mock Evaluation Generator for Testing & Previews ─────────────────────────
function getMockEvaluation(scoreParam) {
  const score = scoreParam !== null && !isNaN(parseFloat(scoreParam)) ? parseFloat(scoreParam) : 2.0;
  
  if (score >= 7) {
    return {
      session_id: 49,
      evaluation: {
        overall_score: score,
        hire_recommendation: score >= 8.5 ? 'Strong Yes' : 'Yes',
        summary: 'The candidate demonstrated exceptional technical depth across system architecture, practical design trade-offs, and clear STAR-method communication with quantified past engineering impact.',
        dimension_scores: {
          technical_knowledge: Math.min(10, score + 0.5),
          communication: score,
          problem_solving: Math.min(10, score + 0.2),
          experience_relevance: score,
          behavioural_fit: Math.min(10, score + 0.4),
          confidence: Math.max(0, score - 0.2),
        },
        strengths: [
          'Demonstrated deep architectural understanding of distributed microservices and asynchronous message queues.',
          'Articulated concrete performance metrics and trade-offs made in previous high-throughput production systems.',
          'Maintained exceptional clarity, professional tone, and structured STAR storytelling throughout behavioral questions.'
        ],
        improvements: [
          'Could dive deeper into specific telemetry and distributed tracing configurations when discussing incident debugging.',
          'Consider detailing cross-functional alignment strategies when managing non-technical stakeholder expectations.'
        ],
        notable_moments: [
          {
            moment: 'We decomposed the monolith into event-driven services, reducing end-to-end latency by 42%.',
            assessment: 'High-signal response showing quantitative business impact and sound architectural reasoning.'
          },
          {
            moment: 'When requirements shifted late in the sprint, I organized an impact matrix to re-prioritize with product managers.',
            assessment: 'Demonstrated proactive leadership and pragmatic conflict resolution.'
          }
        ],
        topics_covered: [
          'Distributed System Architecture & Caching',
          'Database Sharding & Query Optimization',
          'STAR Behavioral Problem Resolution',
          'CI/CD Pipeline Automation'
        ],
        topics_missed: [
          'Edge Computing & CDN Failover Policies'
        ],
        detailed_feedback: 'The candidate provided articulate, thorough, and technically precise answers across all core competencies. Their hands-on experience and structured communication make them a standout candidate for senior engineering roles.'
      }
    };
  } else if (score >= 5) {
    return {
      session_id: 49,
      evaluation: {
        overall_score: score,
        hire_recommendation: 'Maybe',
        summary: 'The candidate demonstrated foundational competence in core areas but lacked depth when probed on edge cases, failure scenarios, and scalability considerations.',
        dimension_scores: {
          technical_knowledge: score,
          communication: Math.min(10, score + 0.5),
          problem_solving: Math.max(0, score - 0.5),
          experience_relevance: score,
          behavioural_fit: Math.min(10, score + 0.2),
          confidence: Math.max(0, score - 0.3),
        },
        strengths: [
          'Good high-level understanding of standard web frameworks and relational database design.',
          'Polite and collaborative conversational tone throughout all interview questions.'
        ],
        improvements: [
          'Elaborate more deeply on system failure recovery and disaster mitigation scenarios.',
          'Provide more quantified results and metrics rather than general high-level statements.'
        ],
        notable_moments: [
          {
            moment: 'We used Redis caching to help reduce database load when traffic surged.',
            assessment: 'Showed correct architectural instinct though lacked specific eviction policy details.'
          },
          {
            moment: 'I prefer to work independently before bringing team members into code reviews.',
            assessment: 'Good initiative but should emphasize earlier peer collaboration.'
          }
        ],
        topics_covered: [
          'REST API Design & Authentication',
          'Basic Database Schema Modeling',
          'Teamwork & Collaboration'
        ],
        topics_missed: [
          'Distributed Lock Management',
          'High Availability & Disaster Recovery'
        ],
        detailed_feedback: 'A solid candidate with good fundamental skills. With further exposure to large-scale distributed architectures and complex systems debugging, they will be well prepared for higher-level responsibilities.'
      }
    };
  } else {
    return {
      session_id: 49,
      evaluation: {
        overall_score: score,
        hire_recommendation: score <= 2.5 ? 'No' : 'Strong No',
        summary: 'The candidate was largely non-responsive throughout the interview, refusing to discuss their background or relevant technical problem-solving experiences. Because core competencies could not be evaluated, hiring cannot be recommended.',
        dimension_scores: {
          technical_knowledge: 2.0,
          communication: 3.0,
          problem_solving: 1.5,
          experience_relevance: 2.5,
          behavioural_fit: 2.0,
          confidence: 1.0,
        },
        strengths: [
          'Punctual attendance and maintained active camera connection throughout the interview session.',
          'Acknowledged interviewer prompts and instructions politely.'
        ],
        improvements: [
          'Provide structured STAR-method examples detailing personal contributions in past engineering projects.',
          'Elaborate on architectural decisions and trade-offs when asked technical system design questions.',
          'Demonstrate active engagement during behavioral prompts by sharing concrete workplace scenarios.'
        ],
        notable_moments: [
          {
            moment: 'I would rather not talk about my past company’s stack.',
            assessment: 'Declined to discuss foundational technical stack experience relevant to the role.'
          },
          {
            moment: 'I am familiar with distributed systems concepts.',
            assessment: 'Stated high-level familiarity but hesitated when probed on message queuing mechanisms.'
          }
        ],
        topics_covered: [
          'General Introduction & Background',
          'High-Level System Architecture'
        ],
        topics_missed: [
          'Database Indexing & Query Optimization',
          'Concurrency & State Management',
          'Cross-functional Team Collaboration',
          'Incident Management & Debugging'
        ],
        detailed_feedback: 'The candidate was largely non-responsive throughout the interview, refusing to discuss their background or relevant technical problem-solving experiences. Because core competencies could not be evaluated, hiring cannot be recommended.'
      }
    };
  }
}

// ── Final Report ──────────────────────────────────────────────────────────────
function FinalReport({ evaluation, violations, onRestart, onHome }) {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'feedback' | 'coverage'
  const ev = evaluation?.evaluation || {};
  const ds = ev.dimension_scores || {};
  const overallScore = typeof ev.overall_score === 'number' ? ev.overall_score : parseFloat(ev.overall_score) || 0;
  const rec = ev.hire_recommendation || 'Maybe';

  const badgeConfig = (() => {
    const norm = (rec || '').toLowerCase().trim();
    if (norm.includes('strong yes')) {
      return {
        label: 'Strong Yes',
        icon: CheckCircle2,
        pillClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
      };
    }
    if (norm.includes('yes')) {
      return {
        label: 'Yes',
        icon: CheckCircle2,
        pillClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
      };
    }
    if (norm.includes('maybe')) {
      return {
        label: 'Maybe',
        icon: AlertCircle,
        pillClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700',
      };
    }
    return {
      label: rec || 'No',
      icon: XCircle,
      pillClass: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700',
    };
  })();

  const BadgeIcon = badgeConfig.icon;

  const dims = [
    { key: 'technical_knowledge',  label: 'Technical',       icon: Code },
    { key: 'communication',        label: 'Communication',   icon: MessageCircle },
    { key: 'problem_solving',      label: 'Problem Solving', icon: Cpu },
    { key: 'experience_relevance', label: 'Experience',      icon: Briefcase },
    { key: 'behavioural_fit',      label: 'Behaviour',       icon: Users },
    { key: 'confidence',           label: 'Confidence',      icon: TrendingUp },
  ];

  const integrityScore = Math.max(0, 100 - (violations?.length || 0) * 12);

  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-12 transition-colors duration-200">

      {/* ── PERSISTENT HERO HEADER ────────────────────────────────────────── */}
      <div className="bg-white dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6 transition-colors">
        <div className="flex items-start sm:items-center gap-5 flex-1 min-w-0 w-full">
          <ScoreRingHero value={overallScore} size={96} />
          
          <div className="space-y-1.5 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                Interview Complete
              </span>
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-0.5 rounded-full border ${badgeConfig.pillClass}`}>
                <BadgeIcon className="w-3.5 h-3.5 flex-shrink-0" />
                Recommendation: {badgeConfig.label}
              </span>
            </div>
            
            <h2 className="text-base md:text-lg font-bold text-gray-900 dark:text-white leading-snug break-words">
              {ev.summary || 'Comprehensive Interview Evaluation'}
            </h2>
            
            <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">
              Evaluated holistically across technical depth, behavioral fit, and communication clarity.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 w-full md:w-auto justify-end flex-shrink-0">
          <button
            onClick={onRestart}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white font-semibold text-xs shadow-sm transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Practice Again
          </button>
          <button
            onClick={onHome}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-semibold text-xs transition border border-gray-200 dark:border-gray-600"
          >
            <Home className="w-3.5 h-3.5" />
            Home
          </button>
        </div>
      </div>

      {/* ── SEGMENTED NAVIGATION TABS ─────────────────────────────────────── */}
      <div className="flex bg-gray-100 dark:bg-gray-800/90 p-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex-1 py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
            activeTab === 'overview'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-bold'
              : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          Overview
        </button>
        <button
          onClick={() => setActiveTab('feedback')}
          className={`flex-1 py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
            activeTab === 'feedback'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-bold'
              : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <MessageSquareQuote className="w-4 h-4" />
          Detailed Feedback
          {((ev.strengths?.length || 0) + (ev.improvements?.length || 0) > 0) && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 font-bold">
              {(ev.strengths?.length || 0) + (ev.improvements?.length || 0)}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('coverage')}
          className={`flex-1 py-2.5 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
            activeTab === 'coverage'
              ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm font-bold'
              : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Coverage & Integrity
          {violations?.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold">
              {violations.length}
            </span>
          )}
        </button>
      </div>

      {/* ── TAB 1: OVERVIEW ──────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Dimension Scores (6-Card Grid) */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {dims.map(d => {
              const rawScore = ds[d.key] ?? 0;
              const numScore = typeof rawScore === 'number' ? rawScore : parseFloat(rawScore) || 0;
              const clampedScore = Math.max(0, Math.min(10, numScore));
              const pct = Math.min(100, Math.max(0, (clampedScore / 10) * 100));
              
              // Tiers per spec: red < 4, amber 4 - 6.9, emerald 7+
              const tier = clampedScore >= 7 ? 'emerald' : clampedScore >= 4 ? 'amber' : 'rose';
              const hexColor = tier === 'emerald' ? '#10B981' : tier === 'amber' ? '#F59E0B' : '#EF4444';
              const textColor = tier === 'emerald'
                ? 'text-emerald-600 dark:text-emerald-400'
                : tier === 'amber'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-rose-600 dark:text-rose-400';
              const iconBg = tier === 'emerald'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
                : tier === 'amber'
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400';

              const DimIcon = d.icon;

              return (
                <div
                  key={d.key}
                  className="bg-white dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl p-4 flex flex-col justify-between shadow-sm hover:shadow-md transition-all duration-200"
                >
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${iconBg}`}>
                      <DimIcon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">
                      {d.label}
                    </span>
                  </div>
                  
                  <div className="flex items-baseline justify-between gap-1 mb-2.5">
                    <span className={`text-2xl font-extrabold ${textColor}`}>
                      {numScore % 1 === 0 ? numScore : numScore.toFixed(1)}
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 font-semibold">/ 10</span>
                  </div>

                  {/* Prominent Colored Progress Bar */}
                  <div className="w-full bg-gray-100 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: hexColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Assessment & Feedback (2 Columns) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl p-5 shadow-sm space-y-2.5 transition-colors">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
                Overall Assessment
              </h3>
              <p className="text-xs md:text-sm text-gray-800 dark:text-gray-200 leading-relaxed font-normal">
                {ev.summary || 'No summary assessment provided for this session.'}
              </p>
            </div>

            <div className="bg-white dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl p-5 shadow-sm space-y-2.5 transition-colors">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                Detailed Qualitative Analysis
              </h3>
              <p className="text-xs md:text-sm text-gray-800 dark:text-gray-200 leading-relaxed font-normal">
                {ev.detailed_feedback || 'The candidate demonstrated practical understanding with specific responses. Continue focusing on concrete metrics and structured STAR-method storytelling.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: DETAILED FEEDBACK ─────────────────────────────────────── */}
      {activeTab === 'feedback' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Strengths & Improvements (2 Columns) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Strengths Card */}
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-5 shadow-sm space-y-3 transition-colors">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                  <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
                  Key Strengths
                </h3>
              </div>
              <div className="space-y-2.5">
                {(ev.strengths || []).length > 0 ? (
                  ev.strengths.map((s, i) => (
                    <div key={i} className="flex items-start gap-2.5 p-3 rounded-lg bg-white/80 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/40 text-xs md:text-sm text-emerald-950 dark:text-emerald-100 leading-relaxed font-normal shadow-xs">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 flex-shrink-0">✓</span>
                      <span>{s}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 italic">No specific strengths recorded.</p>
                )}
              </div>
            </div>

            {/* Areas to Improve Card */}
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-5 shadow-sm space-y-3 transition-colors">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-900/60 flex items-center justify-center text-amber-700 dark:text-amber-300">
                  <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.5} />
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                  Areas to Improve
                </h3>
              </div>
              <div className="space-y-2.5">
                {(ev.improvements || []).length > 0 ? (
                  ev.improvements.map((s, i) => (
                    <div key={i} className="flex items-start gap-2.5 p-3 rounded-lg bg-white/80 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/40 text-xs md:text-sm text-amber-950 dark:text-amber-100 leading-relaxed font-normal shadow-xs">
                      <span className="text-amber-600 dark:text-amber-400 font-bold mt-0.5 flex-shrink-0">↗</span>
                      <span>{s}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 italic">No specific improvement areas noted.</p>
                )}
              </div>
            </div>
          </div>

          {/* Notable Moments Quote Cards */}
          {ev.notable_moments?.length > 0 && (
            <div className="bg-white dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl p-5 shadow-sm space-y-3.5 transition-colors">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                <MessageSquareQuote className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Notable Interview Moments
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {ev.notable_moments.map((m, i) => {
                  const assessment = m.assessment || '';
                  const isPositive = /good|strong|great|positive|impressive|clear|well|effective/i.test(assessment) && !/not good|lacking|poor|unclear|weak/i.test(assessment);
                  const borderAccent = isPositive ? 'border-l-emerald-500' : 'border-l-amber-500';
                  const cardBg = isPositive 
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30' 
                    : 'bg-amber-50/40 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/30';
                  const tagBg = isPositive
                    ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800';
                  const tagText = isPositive ? 'Highlighted Strength' : 'Growth Area';

                  return (
                    <div
                      key={i}
                      className={`border border-l-4 ${borderAccent} ${cardBg} rounded-r-xl p-4 space-y-2.5 shadow-xs transition-colors`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${tagBg}`}>
                          {tagText}
                        </span>
                      </div>
                      <p className="text-xs md:text-sm font-medium text-gray-900 dark:text-gray-100 italic leading-relaxed">
                        “{m.moment}”
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed font-normal">
                        {assessment}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: COVERAGE & INTEGRITY ──────────────────────────────────── */}
      {activeTab === 'coverage' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Topics Covered & Missed (2 Columns) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Topics Covered */}
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-5 shadow-sm space-y-3 transition-colors">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Topics Covered ({ev.topics_covered?.length || 0})
              </h3>
              <div className="space-y-2">
                {(ev.topics_covered || []).length > 0 ? (
                  ev.topics_covered.map((t, i) => (
                    <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/80 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/40 text-xs text-emerald-950 dark:text-emerald-100 font-medium shadow-xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                      <span>{t}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 italic">No specific topic list recorded.</p>
                )}
              </div>
            </div>

            {/* Topics Missed */}
            <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl p-5 shadow-sm space-y-3 transition-colors">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                Unexplored Competencies ({ev.topics_missed?.length || 0})
              </h3>
              <div className="space-y-2">
                {(ev.topics_missed || []).length > 0 ? (
                  ev.topics_missed.map((t, i) => (
                    <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white/80 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-800/40 text-xs text-rose-950 dark:text-rose-100 font-medium shadow-xs">
                      <span className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0" />
                      <span>{t}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 italic">All target competency topics were addressed.</p>
                )}
              </div>
            </div>
          </div>

          {/* Session Integrity */}
          <div className="bg-white dark:bg-gray-800 border border-gray-200/90 dark:border-gray-700 rounded-xl p-5 shadow-sm space-y-3.5 transition-colors">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Proctoring & Session Integrity Audit
              </h3>
              <span className={`text-xs font-bold px-3 py-1 rounded-full border ${
                integrityScore >= 80
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
              }`}>
                {integrityScore}% Integrity ({violations?.length || 0} event{violations?.length !== 1 ? 's' : ''})
              </span>
            </div>

            {violations?.length === 0 ? (
              <div className="p-3.5 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl flex items-center gap-2.5 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>Clean session — Full camera and browser focus maintained throughout the interview.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {violations.map((v, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 rounded-xl text-xs text-rose-900 dark:text-rose-200">
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                      {v.msg || v}
                    </span>
                    <span className="text-[10px] text-rose-600 dark:text-rose-400 font-mono font-bold">
                      {v.time || ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function ConversationalInterview() {
  const { sessionId } = useParams();
  const navigate      = useNavigate();

  // Support direct review / preview modes for testing report score tiers
  const [phase, setPhase] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('preview') === 'report' || p.has('mockReport') || p.has('score') || p.has('testReport')) {
      return PHASE.DONE;
    }
    return PHASE.CAMERA_SETUP;
  });
  const [evaluation, setEvaluation] = useState(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('preview') === 'report' || p.has('mockReport') || p.has('score') || p.has('testReport')) {
      return getMockEvaluation(p.get('score') || '2.0');
    }
    return null;
  });
  const [currentQ, setCurrentQ]         = useState(null);
  const [typedAnswer, setTypedAnswer]   = useState('');
  const [qNumber, setQNumber]           = useState(0);
  const [, setHistory]                  = useState([]);
  const [loaderStepIdx, setLoaderStepIdx] = useState(0);
  const [error, setError]               = useState('');

  const [actionLabel, setActionLabel]   = useState('');
  const [violations, setViolations]     = useState([]);
  const [cheatAlert, setCheatAlert]     = useState('');
  const videoRef               = useRef(null);
  const cameraStream           = useRef(null);
  const pendingStream          = useRef(null);
  const transcriptContainerRef = useRef(null);
  const faceCheckRef           = useRef(null);
  const activeRef              = useRef(false);

  // Auto-scroll transcript container as speech is recognized
  useEffect(() => {
    if (transcriptContainerRef.current) {
      transcriptContainerRef.current.scrollTop = transcriptContainerRef.current.scrollHeight;
    }
  }, [typedAnswer]);

  // --- Voice Mode State and Refs ---
  const [isSpeaking, setIsSpeaking]     = useState(false);
  const [isListening, setIsListening]   = useState(false);
  const [, setVoiceStatus]              = useState('idle'); // 'idle' | 'speaking' | 'listening' | 'error'
  const [voiceError, setVoiceError]     = useState('');

  const synthesisUtteranceRef = useRef(null);
  const recognitionRef        = useRef(null);
  const isListeningRef        = useRef(false);
  const isManualStopRef       = useRef(false);
  const speechTimeoutRef      = useRef(null);
  const ttsSafetyTimeoutRef   = useRef(null);
  const baseTextRef           = useRef('');
  const typedAnswerRef        = useRef(typedAnswer);
  const silenceTimerRef       = useRef(null);
  const reconnectAttemptsRef  = useRef(0);
  const reconnectTimeoutRef   = useRef(null);
  const voiceErrorTimeoutRef  = useRef(null);
  const handleSubmitRef       = useRef(null);
  const startListeningRef     = useRef(null);
  const conversationStartedRef        = useRef(false);
  const startConversationCallCountRef = useRef(0);
  const startListeningCallCountRef    = useRef(0);

  // Keep typedAnswerRef updated for use in callbacks
  useEffect(() => {
    typedAnswerRef.current = typedAnswer;
  }, [typedAnswer]);

  // Cleanup speech APIs on unmount
  useEffect(() => {
    return () => {
      isManualStopRef.current = true;
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.abort();
        } catch {
          // ignore speech recognition abort errors
        }
        recognitionRef.current = null;
      }
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
      if (ttsSafetyTimeoutRef.current) {
        clearTimeout(ttsSafetyTimeoutRef.current);
      }
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (voiceErrorTimeoutRef.current) {
        clearTimeout(voiceErrorTimeoutRef.current);
      }
    };
  }, []);

  const integrityScore = Math.max(0, 100 - violations.length * 12);

  // Cycle loading messages during interview preparation
  useEffect(() => {
    if (phase !== PHASE.SUBMITTING || currentQ) return;
    const interval = setInterval(() => {
      setLoaderStepIdx(prev => (prev < 5 ? prev + 1 : 0));
    }, 2500);
    return () => clearInterval(interval);
  }, [phase, currentQ]);

  // ── Tab detection ──────────────────────────────────────────────────────────
  useEffect(() => {
    const fn = () => {
      if (document.hidden && activeRef.current) {
        const v = { msg: 'Tab switched', time: new Date().toLocaleTimeString() };
        setViolations(p => [...p, v]);
        setCheatAlert('⚠ Tab switch detected and logged');
        setTimeout(() => setCheatAlert(''), 4000);
      }
    };
    document.addEventListener('visibilitychange', fn);
    return () => document.removeEventListener('visibilitychange', fn);
  }, []);

  // Face check every 8s
  useEffect(() => {
    if (phase === PHASE.CAMERA_SETUP || phase === PHASE.DONE || !activeRef.current) return;
    faceCheckRef.current = setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      const c = document.createElement('canvas'); c.width = 80; c.height = 60;
      const ctx = c.getContext('2d'); ctx.drawImage(v, 0, 0, 80, 60);
      const d = ctx.getImageData(0, 0, 80, 60).data;
      let b = 0; for (let i = 0; i < d.length; i += 4) b += d[i];
      if (b / (d.length / 4) < 8) {
        const viol = { msg: 'Face not visible in camera', time: new Date().toLocaleTimeString() };
        setViolations(p => [...p, viol]);
        setCheatAlert('⚠ Stay visible in camera frame');
        setTimeout(() => setCheatAlert(''), 4000);
      }
    }, 8000);
    return () => clearInterval(faceCheckRef.current);
  }, [phase]);

  // Attach stream when video element mounts
  useEffect(() => {
    if (pendingStream.current && videoRef.current) {
      videoRef.current.srcObject = pendingStream.current;
      videoRef.current.play().catch(() => {});
      pendingStream.current = null;
    }
  }, [phase]);

  // Keep stream alive - reattach if lost
  useEffect(() => {
    const interval = setInterval(() => {
      if (videoRef.current && cameraStream.current) {
        if (videoRef.current.srcObject !== cameraStream.current) {
          videoRef.current.srcObject = cameraStream.current;
          videoRef.current.play().catch(() => {});
        }
      }
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cameraStream.current?.getTracks().forEach(t => t.stop());
      clearInterval(faceCheckRef.current);
    };
  }, []);

  // ── Callbacks (Strict Dependency Order) ──────────────────────────────────
  const cleanUpAudioAndSpeech = useCallback(() => {
    isManualStopRef.current = true;
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    if (ttsSafetyTimeoutRef.current) {
      clearTimeout(ttsSafetyTimeoutRef.current);
      ttsSafetyTimeoutRef.current = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore speech recognition abort errors
      }
      recognitionRef.current = null;
    }
    isListeningRef.current = false;
    setIsSpeaking(false);
    setIsListening(false);
    setVoiceStatus('idle');
  }, []);

  const handleSubmit = useCallback(async (customText) => {
    cleanUpAudioAndSpeech();
    const answer = (typeof customText === 'string' ? customText : typedAnswerRef.current || typedAnswer).trim();
    if (!answer || !currentQ) {
      console.warn('[DEBUG FRONTEND] handleSubmit validation failed. answer empty or currentQ null');
      return;
    }
    setHistory(prev => [...prev, { role: 'candidate', content: answer }]);
    setTypedAnswer('');
    typedAnswerRef.current = '';
    baseTextRef.current = '';
    setPhase(PHASE.SUBMITTING);
    setError('');

    try {
      const result = await respondToConversation(sessionId, answer);

      if (result.is_last || result.action === 'CLOSE') {
        setPhase(PHASE.EVALUATING);
        try {
          const evalResult = await evaluateConversation(sessionId);
          setEvaluation(evalResult);
        } catch(e) {
          console.error('[DEBUG FRONTEND] evaluateConversation failed:', e);
          setEvaluation(null);
        }
        setPhase(PHASE.DONE);
        return;
      }

      // Show action label briefly
      const labels = {
        FOLLOW_UP: '↩ Following up on your answer...',
        PROBE: '🔍 Interesting — digging deeper...',
        PIVOT: '→ Moving to next topic',
      };
      setActionLabel(labels[result.action] || '');
      setTimeout(() => setActionLabel(''), 2500);

      setCurrentQ(result);
      setQNumber(result.question_number || qNumber + 1);
      setHistory(prev => [...prev, { role: 'interviewer', content: result.question }]);
      setPhase(PHASE.QUESTION);
    } catch(e) {
      console.error('[DEBUG FRONTEND] handleSubmit exception:', e);
      const msg = e.response?.data?.detail || e.message || 'Something went wrong. Please try again.';
      setError(msg);
      setPhase(PHASE.QUESTION);
    }
  }, [typedAnswer, currentQ, sessionId, qNumber, cleanUpAudioAndSpeech]);

  // Keep handleSubmitRef synchronized with current handleSubmit
  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  }, [handleSubmit]);

  // --- Voice Control Helpers ---
  const startListening = useCallback(() => {
    startListeningCallCountRef.current += 1;
    console.log(`[EXECUTION DEBUG] startListening invoked. Total startListening calls on this mount: ${startListeningCallCountRef.current}`);

    // Clear any pending reconnect or silence timers
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const showPassiveVoiceError = (msg, duration = 3500) => {
      setVoiceError(msg);
      if (voiceErrorTimeoutRef.current) clearTimeout(voiceErrorTimeoutRef.current);
      voiceErrorTimeoutRef.current = setTimeout(() => setVoiceError(''), duration);
    };

    // FIX 4: Cancel any active TTS audio lock before acquiring microphone
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (ttsSafetyTimeoutRef.current) {
      clearTimeout(ttsSafetyTimeoutRef.current);
      ttsSafetyTimeoutRef.current = null;
    }
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showPassiveVoiceError('Speech recognition not supported in this browser. Please use Google Chrome or Microsoft Edge.', 6000);
      setVoiceStatus('error');
      return;
    }

    // Clean up any lingering previous instance
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {
        // ignore speech recognition abort errors
      }
      recognitionRef.current = null;
    }

    isManualStopRef.current = false;
    baseTextRef.current = typedAnswerRef.current;

    // FIX 1: Fresh SpeechRecognition instance created on every recording session
    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    recognitionRef.current = rec;

    rec.onstart = () => {
      console.log('[SPEECH DEBUG] onstart: SpeechRecognition engine started successfully');
      isListeningRef.current = true;
      setIsListening(true);
      setVoiceStatus('listening');
      setVoiceError('');
      reconnectAttemptsRef.current = 0; // Reset retries on successful connect
    };

    rec.onaudiostart = () => {
      console.log('[SPEECH DEBUG] onaudiostart: Audio capture hardware started');
    };

    rec.onsoundstart = () => {
      console.log('[SPEECH DEBUG] onsoundstart: Sound/audio energy detected');
    };

    rec.onspeechstart = () => {
      console.log('[SPEECH DEBUG] onspeechstart: Human speech recognized by engine');
    };

    rec.onresult = (event) => {
      console.log('[SPEECH DEBUG] onresult: Event received! Raw results count:', event.results.length, event.results);
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = 0; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      const combined = (finalTranscript + (interimTranscript ? (finalTranscript ? ' ' : '') + interimTranscript : '')).trim();
      console.log('[SPEECH DEBUG] onresult parsed:', { finalTranscript, interimTranscript, combined });

      if (combined) {
        const spacing = baseTextRef.current ? ' ' : '';
        const fullAnswer = baseTextRef.current + spacing + combined;
        setTypedAnswer(fullAnswer);
        typedAnswerRef.current = fullAnswer;

        // Auto-Submit on Silence: Reset debounce timer on new speech
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
        silenceTimerRef.current = setTimeout(() => {
          const answerToSubmit = (typedAnswerRef.current || '').trim();
          if (answerToSubmit) {
            console.log(`[VOICE AUTO-SUBMIT] Sustained silence of ${SILENCE_SUBMIT_DELAY_MS}ms detected. Submitting response automatically.`);
            if (handleSubmitRef.current) {
              handleSubmitRef.current(answerToSubmit);
            }
          }
        }, SILENCE_SUBMIT_DELAY_MS);
      }
    };

    rec.onspeechend = () => {
      console.log('[SPEECH DEBUG] onspeechend: Human speech ended');
    };

    rec.onsoundend = () => {
      console.log('[SPEECH DEBUG] onsoundend: Sound energy ended');
    };

    rec.onaudioend = () => {
      console.log('[SPEECH DEBUG] onaudioend: Audio capture hardware stopped');
    };

    // FIX 2: Ignore harmless 'no-speech' and 'aborted' without crashing session
    rec.onerror = (event) => {
      console.warn('[SPEECH DEBUG] onerror: SpeechRecognition error event:', event.error, event.message, event);
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      isManualStopRef.current = true;
      isListeningRef.current = false;
      setIsListening(false);

      if (event.error === 'not-allowed') {
        showPassiveVoiceError('Microphone permission denied. Please allow microphone access in browser settings.', 5000);
        setVoiceStatus('error');
        return;
      } else if (event.error === 'audio-capture') {
        showPassiveVoiceError('No microphone detected. Please check your audio device.', 5000);
        setVoiceStatus('error');
        return;
      }

      // Silent Auto-Retry for network or transient speech errors
      if (reconnectAttemptsRef.current < MAX_VOICE_RECONNECT_RETRIES) {
        reconnectAttemptsRef.current += 1;
        showPassiveVoiceError(`Reconnecting speech recognition (attempt ${reconnectAttemptsRef.current}/${MAX_VOICE_RECONNECT_RETRIES})...`, 2500);
        reconnectTimeoutRef.current = setTimeout(() => {
          startListeningRef.current?.();
        }, 600);
      } else {
        // All retries failed: Fallback to auto-submitting whatever was captured
        const fallbackAnswer = (typedAnswerRef.current || '').trim();
        if (fallbackAnswer) {
          showPassiveVoiceError('Network interrupted: Submitting your spoken response...', 3000);
          if (handleSubmitRef.current) {
            handleSubmitRef.current(fallbackAnswer);
          }
        } else {
          showPassiveVoiceError('Speech recognition connection error. Retrying...', 3500);
        }
      }
      setVoiceStatus('error');
    };

    // FIX 3: Auto-restart on unexpected onend (silence cutoff) when user hasn't stopped
    rec.onend = () => {
      const endType = isManualStopRef.current
        ? 'manual stop (user stopped/submitted/tts started)'
        : (recognitionRef.current !== rec)
        ? 'abort-triggered (replaced by new instance)'
        : 'natural end (browser silence/timeout cutoff)';

      console.log(`[SPEECH DEBUG] onend: Session ended. Reason: [${endType}]. Active instance match: ${recognitionRef.current === rec}`);

      if (recognitionRef.current !== rec) {
        return;
      }

      if (!isManualStopRef.current) {
        // Natural pause cutoff in browser — seamlessly auto-restart with fresh instance after 300ms cooldown
        baseTextRef.current = typedAnswerRef.current;
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('[SPEECH DEBUG] onend auto-restart: starting fresh recognition instance after 300ms cooldown');
          try {
            startListeningRef.current?.();
          } catch (e) {
            console.error('[DEBUG VOICE] Failed to auto-restart recognition on natural pause:', e);
          }
        }, 300);
      } else {
        isListeningRef.current = false;
        setIsListening(false);
        setVoiceStatus(prev => prev === 'error' ? 'error' : 'idle');
      }
    };

    try {
      rec.start();
    } catch (e) {
      console.error('[DEBUG VOICE] Exception starting fresh recognition instance:', e);
      showPassiveVoiceError('Failed to start microphone: ' + e.message, 4000);
      isListeningRef.current = false;
      setIsListening(false);
      setVoiceStatus('error');
    }
  }, []);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  // FIX 4: Robust TTS playback with persistent utterance ref and safety timeout
  const speakQuestion = useCallback((text) => {
    if (!text) return;

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    if (ttsSafetyTimeoutRef.current) {
      clearTimeout(ttsSafetyTimeoutRef.current);
      ttsSafetyTimeoutRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore speech recognition abort errors
      }
      recognitionRef.current = null;
    }

    isManualStopRef.current = false;
    setIsSpeaking(true);
    setVoiceStatus('speaking');
    setVoiceError('');

    if (window.speechSynthesis) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.lang = 'en-US';
      synthesisUtteranceRef.current = utterance; // Keep ref to prevent GC before onend

      const voices = window.speechSynthesis.getVoices();
      const v = voices.find(x => x.lang.startsWith('en')) || voices[0];
      if (v) utterance.voice = v;

      const finishSpeaking = () => {
        if (ttsSafetyTimeoutRef.current) {
          clearTimeout(ttsSafetyTimeoutRef.current);
          ttsSafetyTimeoutRef.current = null;
        }
        setIsSpeaking(false);
        setVoiceStatus('idle');

        if (!isManualStopRef.current) {
          speechTimeoutRef.current = setTimeout(() => {
            startListening();
          }, 400);
        }
      };

      utterance.onstart = () => {
        setIsSpeaking(true);
        setVoiceStatus('speaking');
      };

      utterance.onend = finishSpeaking;

      utterance.onerror = (event) => {
        console.warn('[DEBUG VOICE] SpeechSynthesisUtterance error:', event);
        finishSpeaking();
      };

      // Safety fallback: if onend never fires within timeout, unblock isSpeaking
      const words = text.split(/\s+/).length;
      const estimatedMs = Math.max(10000, Math.min(25000, (words / 2) * 1000 + 3000));
      ttsSafetyTimeoutRef.current = setTimeout(() => {
        console.warn('[DEBUG VOICE] TTS safety fallback triggered to unblock speaking state.');
        finishSpeaking();
      }, estimatedMs);

      window.speechSynthesis.speak(utterance);
    } else {
      setVoiceError('Speech synthesis not supported in this browser.');
      setVoiceStatus('error');
    }
  }, [startListening]);

  // Auto-play when question changes
  useEffect(() => {
    if (phase === PHASE.QUESTION && currentQ?.question) {
      // Intentional: syncs React state with the browser speech API when a new question appears.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      speakQuestion(currentQ.question);
    }
    return () => {
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
      if (ttsSafetyTimeoutRef.current) {
        clearTimeout(ttsSafetyTimeoutRef.current);
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentQ?.question, phase, speakQuestion]);

  // ── Countdown Done ─────────────────────────────────────────────────────────
  const handleCountdownDone = useCallback(async () => {
    startConversationCallCountRef.current += 1;
    console.log(`[EXECUTION DEBUG] handleCountdownDone invoked. Total calls on this mount: ${startConversationCallCountRef.current}, sessionId: ${sessionId}`);

    if (conversationStartedRef.current) {
      console.warn(`[INTERVIEW GUARD] startConversation skipped: conversation already started for sessionId: ${sessionId}`);
      return;
    }
    conversationStartedRef.current = true;
    activeRef.current = true;
    setLoaderStepIdx(0);
    setPhase(PHASE.SUBMITTING);
    setError('');

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      console.warn('[DEBUG FRONTEND] startConversation request timed out after 70 seconds');
      controller.abort();
    }, 70000); // 70 second timeout

    try {
      const result = await startConversation(sessionId, controller.signal);
      clearTimeout(timeout);

      if (!result || !result.question) {
        console.warn('[DEBUG FRONTEND] startConversation result invalid or question empty:', result);
        setError('Could not get first question. Please refresh and try again.');
        conversationStartedRef.current = false;
        activeRef.current = false;
        setPhase(PHASE.CAMERA_SETUP);
        return;
      }
      setCurrentQ(result);
      setQNumber(1);
      setHistory([{ role: 'interviewer', content: result.question }]);
      setTypedAnswer('');
      typedAnswerRef.current = '';
      baseTextRef.current = '';
      setPhase(PHASE.QUESTION);
    } catch(e) {
      clearTimeout(timeout);
      console.error('Start conversation failed:', e);
      if (e.name === 'AbortError') {
        setError('Request timed out. Check that uvicorn is running and OpenRouter API key is set in .env');
      } else {
        const detail = e.response?.data?.detail || e.message || 'Could not connect. Is uvicorn running on port 8000?';
        setError('Failed to start: ' + detail);
      }
      conversationStartedRef.current = false;
      activeRef.current = false;
      setPhase(PHASE.CAMERA_SETUP);
    }
  }, [sessionId]);

  const handleCameraReady = useCallback((stream) => {
    if (phase !== PHASE.CAMERA_SETUP) {
      console.warn(`[CAMERA GATE GUARD] handleCameraReady ignored because phase is already: ${phase}`);
      return;
    }
    cameraStream.current = stream;
    pendingStream.current = stream;
    conversationStartedRef.current = false;
    activeRef.current = false;
    setPhase(PHASE.COUNTDOWN);
  }, [phase]);

  const handleRestart = useCallback(() => {
    cleanUpAudioAndSpeech();
    setCurrentQ(null);
    setTypedAnswer('');
    typedAnswerRef.current = '';
    baseTextRef.current = '';
    setQNumber(0);
    setHistory([]);
    setLoaderStepIdx(0);
    setError('');
    setActionLabel('');
    setEvaluation(null);
    setViolations([]);
    setCheatAlert('');
    conversationStartedRef.current = false;
    activeRef.current = false;
    startConversationCallCountRef.current = 0;
    startListeningCallCountRef.current = 0;
    setPhase(PHASE.CAMERA_SETUP);
  }, [cleanUpAudioAndSpeech]);

  // ── Render Gates ───────────────────────────────────────────────────────────
  if (error && phase === PHASE.CAMERA_SETUP) {
    return (
      <div style={{ maxWidth: 540, margin: '48px auto', padding: '24px', background: '#FCEBEB', border: '0.5px solid #F09595', borderRadius: 12, color: '#791F1F', textAlign: 'center' }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#FCEBEB', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', border: '2px solid #E24B4A' }}>
          <i className="ti ti-alert-triangle" style={{ fontSize: 24, color: '#E24B4A' }} aria-hidden="true" />
        </div>
        <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8, color: '#791F1F' }}>Interview Initialization Failed</h3>
        <p style={{ fontSize: 13, marginBottom: 20, color: '#5C1D1D', lineHeight: 1.5 }}>{error}</p>
        <button 
          onClick={() => { setError(''); setPhase(PHASE.CAMERA_SETUP); }} 
          style={{ background: '#F59E0B', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500 }}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (phase === PHASE.SUBMITTING && !currentQ) {
    const loaderSteps = [
      "Reading your resume...",
      "Analyzing your experience...",
      "Matching with job qualifications...",
      "Crafting custom interview questions...",
      "Initializing proctoring safeguards...",
      "Finalizing interview setup..."
    ];

    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', width: '100%' }}>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          @keyframes ping {
            0% { transform: scale(0.95); opacity: 0.8; }
            70%, 100% { transform: scale(1.6); opacity: 0; }
          }
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.65; }
          }
        `}</style>
        <div style={{
          background: 'var(--color-background-primary)',
          border: '0.5px solid var(--color-border-tertiary)',
          borderRadius: 20,
          padding: '48px 40px',
          maxWidth: '480px',
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 20px 50px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 24 }}>
            <div style={{ position: 'relative', width: 80, height: 80, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'rgba(245, 158, 11, 0.12)', animation: 'ping 1.5s infinite' }} />
              <div style={{ position: 'relative', zIndex: 10, background: '#FEF3E2', padding: 18, borderRadius: 16, border: '0.5px solid rgba(245, 158, 11, 0.25)', color: '#F59E0B' }}>
                <Loader2 style={{ animation: 'spin 1.2s linear infinite' }} size={36} />
              </div>
            </div>
          </div>

          <h3 style={{ fontSize: 18, fontWeight: 650, margin: '0 0 6px', color: 'var(--color-text-primary)', tracking: '-0.01em' }}>
            Preparing your interview...
          </h3>
          <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: 1.6, marginBottom: 24 }}>
            AI is analyzing your resume and generating custom questions. This takes about 15 seconds.
          </p>

          <div style={{ width: '100%', background: 'var(--color-background-secondary)', height: 6, borderRadius: 99, overflow: 'hidden', marginBottom: 20, position: 'relative' }}>
            <div
              style={{
                background: '#F59E0B',
                height: '100%',
                borderRadius: 99,
                transition: 'width 1s ease-out',
                width: `${((loaderStepIdx + 1) / loaderSteps.length) * 100}%`
              }}
            />
          </div>

          <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#D97706', animation: 'pulse 1.5s infinite' }}>
            {loaderSteps[loaderStepIdx] || "Processing..."}
          </div>
        </div>
      </div>
    );
  }

  if (phase === PHASE.CAMERA_SETUP) {
    return <CameraGate onReady={handleCameraReady} />;
  }

  if (phase === PHASE.COUNTDOWN) {
    return <Countdown onDone={handleCountdownDone} />;
  }

  if (phase === PHASE.EVALUATING) {
    return (
      <div style={{ textAlign: 'center', padding: '5rem 2rem' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#FEF3E2', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <i className="ti ti-robot" style={{ fontSize: 28, color: '#F59E0B' }} aria-hidden="true" />
        </div>
        <h3 style={{ fontSize: 18, fontWeight: 500, margin: '0 0 8px', color: 'var(--color-text-primary)' }}>
          Generating your evaluation...
        </h3>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          AI is reading the full conversation. This takes about 15 seconds.
        </p>
      </div>
    );
  }

  if (phase === PHASE.DONE) {
    return <FinalReport
      evaluation={evaluation}
      violations={violations}
      onRestart={handleRestart}
      onHome={() => navigate('/')}
    />;
  }

  // ── RENDER MAIN INTERVIEW UI (for QUESTION and SUBMITTING phases) ───────────
  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', width: '100%' }}>

      {/* Cheat alert banner */}
      {cheatAlert && (
        <div style={{ position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, background: '#C0392B', color: '#fff', padding: '10px 20px', borderRadius: 10, fontSize: 13, fontWeight: 500, boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}>
          {cheatAlert}
        </div>
      )}

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>AI Interview — Conversational</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {violations.length > 0 && (
            <span style={{ fontSize: 11, background: '#FCEBEB', color: '#791F1F', padding: '2px 9px', borderRadius: 99 }}>
              {violations.length} violation{violations.length > 1 ? 's' : ''}
            </span>
          )}
          <span style={{ fontSize: 11, background: integrityScore > 70 ? '#E1F5EE' : '#FCEBEB', color: integrityScore > 70 ? '#085041' : '#791F1F', padding: '2px 9px', borderRadius: 99, fontWeight: 500 }}>
            {integrityScore}% integrity
          </span>
          <span style={{ fontSize: 11, background: '#E1F5EE', color: '#085041', padding: '3px 10px', borderRadius: 99 }}>Live</span>
        </div>
      </div>

      {/* Progress */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1, height: 4, background: 'var(--color-background-secondary)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', background: '#F59E0B', width: `${Math.min((qNumber / 10) * 100, 100)}%`, borderRadius: 2, transition: 'width .5s' }} />
        </div>
        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Exchange {qNumber}</span>
      </div>

      {/* Action label */}
      {actionLabel && (
        <div style={{ background: '#FEF3E2', borderRadius: 8, padding: '8px 14px', marginBottom: 10, fontSize: 12, color: '#D97706', fontWeight: 500 }}>
          {actionLabel}
        </div>
      )}

      {error && (
        <div style={{ background: '#FCEBEB', border: '0.5px solid #F09595', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: 13, color: '#791F1F', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{error}</span>
          <button onClick={() => setError('')} style={{ background: 'transparent', border: 'none', color: '#791F1F', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>✕</button>
        </div>
      )}

      {/* Video call container (Webcam ~75% width on desktop, AI panel ~25%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4 items-stretch">

        {/* Left column (~75% on desktop): Camera feed */}
        <div 
          className="lg:col-span-8 xl:col-span-9 aspect-[4/3] md:aspect-video lg:aspect-auto min-h-[440px] lg:min-h-[540px]"
          style={{ background: '#0F1117', borderRadius: 16, overflow: 'hidden', position: 'relative', width: '100%', height: '100%' }}
        >
          <video ref={videoRef} autoPlay muted playsInline
            onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
            onPause={() => videoRef.current?.play().catch(() => {})}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
          />
          <div style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 11, padding: '3px 10px', borderRadius: 6, backdropFilter: 'blur(4px)' }}>You</div>
          <div style={{ position: 'absolute', top: 12, right: 12, background: integrityScore > 70 ? 'rgba(15,110,86,0.85)' : 'rgba(163,45,45,0.85)', color: '#fff', fontSize: 10, padding: '3px 9px', borderRadius: 6, fontWeight: 500, backdropFilter: 'blur(4px)' }}>
            {integrityScore}%
          </div>
        </div>

        {/* Right column (~25% on desktop): AI Interviewer card + Voice Answer panel */}
        <div className="lg:col-span-4 xl:col-span-3" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* AI question panel */}
          <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 14, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: phase === PHASE.SUBMITTING ? '#F59E0B' : '#FEF3E2', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'background .3s' }}>
                <i className="ti ti-robot" style={{ fontSize: 20, color: phase === PHASE.SUBMITTING ? '#fff' : '#F59E0B' }} aria-hidden="true" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-primary)' }}>AI Interviewer</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2, flexWrap: 'wrap' }}>
                  <span>{phase === PHASE.SUBMITTING ? 'Thinking of next question...' : 'Ready for your response'}</span>
                  {phase === PHASE.QUESTION && qNumber > 0 && (
                    <span style={{ background: 'var(--color-background-secondary)', color: 'var(--color-text-secondary)', padding: '1px 5px', borderRadius: 4, fontWeight: 600, fontSize: 10 }}>
                      {qNumber}/10
                    </span>
                  )}
                </div>
              </div>
            </div>

            {phase === PHASE.QUESTION && currentQ?.category && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {(() => {
                  const cat = currentQ.category.toLowerCase();
                  let bg = '#FEF3E2';
                  let color = '#D97706';
                  let border = '0.5px solid #FCD34D';
                  if (cat === 'intro') {
                    bg = '#EEF2FF';
                    color = '#4F46E5';
                    border = '0.5px solid #A5B4FC';
                  } else if (cat === 'behavioural' || cat === 'behavioral') {
                    bg = '#FDF2F8';
                    color = '#DB2777';
                    border = '0.5px solid #F472B6';
                  } else if (cat === 'role-specific') {
                    bg = '#F0FDF4';
                    color = '#16A34A';
                    border = '0.5px solid #86EFAC';
                  }
                  return (
                    <span style={{ fontSize: 10, background: bg, color: color, border: border, padding: '2px 7px', borderRadius: 99, fontWeight: 600, textTransform: 'uppercase' }}>
                      {currentQ.category}
                    </span>
                  );
                })()}
                {currentQ?.topic && (
                  <span style={{ fontSize: 10, background: '#E1F5EE', color: '#0F6E56', border: '0.5px solid #5DCAA5', padding: '2px 7px', borderRadius: 99, fontWeight: 600, textTransform: 'capitalize' }}>
                    {currentQ.topic}
                  </span>
                )}
              </div>
            )}

            {/* Question text with typewriter */}
            <div style={{ fontSize: 14, color: 'var(--color-text-primary)', lineHeight: 1.6, minHeight: 60, margin: '2px 0' }}>
              {phase === PHASE.SUBMITTING ? (
                <span style={{ color: 'var(--color-text-tertiary)', fontStyle: 'italic' }}>
                  AI is thinking of next question<span className="anim-dots" />
                  <style>{`
                    .anim-dots::after {
                      content: '';
                      animation: adots 1.5s infinite;
                    }
                    @keyframes adots {
                      0% { content: ''; }
                      25% { content: '.'; }
                      50% { content: '..'; }
                      75% { content: '...'; }
                      100% { content: ''; }
                    }
                  `}</style>
                </span>
              ) : currentQ?.question ? (
                <TypewriterText
                  key={currentQ.question}
                  text={currentQ.question}
                  speed={25}
                />
              ) : null}
            </div>

            {/* Question Action Row: TTS Hear Question */}
            {phase === PHASE.QUESTION && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', borderTop: '0.5px solid var(--color-border-tertiary)', paddingTop: 8, marginTop: 'auto' }}>
                <button
                  onClick={() => speakQuestion(currentQ.question)}
                  disabled={isSpeaking}
                  style={{
                    background: isSpeaking ? 'var(--color-background-secondary)' : 'none',
                    border: '0.5px solid var(--color-border-secondary)',
                    borderRadius: 6, padding: '4px 10px', fontSize: 11, cursor: isSpeaking ? 'not-allowed' : 'pointer',
                    color: isSpeaking ? 'var(--color-text-tertiary)' : 'var(--color-text-secondary)',
                    display: 'flex', alignItems: 'center', gap: 5, fontWeight: 500
                  }}
                >
                  🔊 {isSpeaking ? 'Speaking...' : 'Hear question'}
                </button>
              </div>
            )}
          </div>

          {/* Voice Response Area & Spoken Transcript (QUESTION phase) */}
          {phase === PHASE.QUESTION && (
            <div style={{
              background: 'var(--color-background-primary)',
              border: isListening ? '1.5px solid #1D9E75' : '1px solid var(--color-border-tertiary)',
              borderRadius: 14,
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              boxShadow: isListening ? '0 0 0 3px rgba(29, 158, 117, 0.12)' : 'none',
              transition: 'all .3s ease'
            }}>
              {/* Title */}
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                Spoken Response
              </div>

              {/* READ-ONLY LIVE TRANSCRIPT DISPLAY */}
              <div
                ref={transcriptContainerRef}
                style={{
                  minHeight: 110,
                  maxHeight: 180,
                  overflowY: 'auto',
                  background: 'var(--color-background-secondary)',
                  border: '0.5px solid var(--color-border-secondary)',
                  borderRadius: 10,
                  padding: '10px 12px',
                  fontSize: 13,
                  lineHeight: 1.6,
                  color: 'var(--color-text-primary)',
                  position: 'relative',
                  userSelect: 'text',
                }}
              >
                {typedAnswer.trim() ? (
                  <div style={{ wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
                    {typedAnswer}
                    {isListening && (
                      <span style={{
                        display: 'inline-block',
                        width: 5,
                        height: 13,
                        background: '#1D9E75',
                        marginLeft: 4,
                        verticalAlign: 'middle',
                        borderRadius: 1,
                        animation: 'cur .8s infinite'
                      }} />
                    )}
                  </div>
                ) : (
                  <div style={{ color: 'var(--color-text-tertiary)', fontStyle: 'italic', fontSize: 12, height: '100%', display: 'flex', alignItems: 'center' }}>
                    {isListening ? 'Speak your answer into your microphone...' : 'Your spoken transcript will appear here.'}
                  </div>
                )}
              </div>

              {/* Voice Error Alert */}
              {voiceError && (
                <div style={{ fontSize: 11, color: '#E24B4A', background: '#FCEBEB', padding: '6px 10px', borderRadius: 6, border: '0.5px solid #F09595', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertCircle size={14} />
                  <span>{voiceError}</span>
                </div>
              )}

              {/* Fallback button if recognition stops */}
              {!isListening && !isSpeaking && (
                <button
                  onClick={() => {
                    isManualStopRef.current = false;
                    startListening();
                  }}
                  style={{
                    width: '100%',
                    background: '#1D9E75',
                    color: '#fff',
                    border: 'none',
                    padding: '10px 14px',
                    borderRadius: 8,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    boxShadow: '0 2px 6px rgba(29, 158, 117, 0.2)',
                    transition: 'all .2s'
                  }}
                >
                  <Mic size={15} />
                  Start Speaking
                </button>
              )}
            </div>
          )}

          {/* Submitting state */}
          {phase === PHASE.SUBMITTING && (
            <div style={{ background: '#FEF3E2', border: '0.5px solid #FCD34D', borderRadius: 10, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#D97706' }}>
              <i className="ti ti-loader" aria-hidden="true" style={{ fontSize: 18 }} />
              <span>AI is analyzing your spoken answer and preparing next question<span className="anim-dots" /></span>
            </div>
          )}

          {/* Error */}
          {error && (
            <div style={{ background: '#FCEBEB', border: '0.5px solid #F09595', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#791F1F' }}>
              {error}
            </div>
          )}
        </div>

      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
        {[
          { label: 'Exchange', value: qNumber },
          { label: 'Integrity', value: `${integrityScore}%` },
          { label: 'Violations', value: violations.length },
        ].map(s => (
          <div key={s.label} style={{ background: 'var(--color-background-secondary)', borderRadius: 8, padding: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 500, color: s.label === 'Violations' && s.value > 0 ? '#E24B4A' : 'var(--color-text-primary)' }}>{s.value}</div>
            <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>{s.label}</div>
          </div>
        ))}
      </div>

    </div>
  );
}
