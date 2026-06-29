/**
 * ConversationalInterview.jsx
 * Replace: frontend/src/pages/Interview.jsx
 *
 * A real conversational interview — AI listens to your answer,
 * decides whether to follow up, probe deeper, or pivot to a new topic.
 * Uses the /api/conversation/* endpoints.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import CameraGate from '../components/CameraGate';

// ── API calls ────────────────────────────────────────────────────────────────
const API = 'http://localhost:8000';

const api = {
  startConversation: (sessionId) =>
    fetch(`${API}/api/conversation/start/${sessionId}`, { method: 'POST' }).then(r => r.json()),

  submitAnswer: (sessionId, answer) =>
    fetch(`${API}/api/conversation/respond/${sessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer }),
    }).then(r => r.json()),

  evaluate: (sessionId) =>
    fetch(`${API}/api/conversation/evaluate/${sessionId}`, { method: 'POST' }).then(r => r.json()),
};

// ── Constants ────────────────────────────────────────────────────────────────
const PHASE = {
  CAMERA_SETUP: 'camera_setup',
  COUNTDOWN:    'countdown',
  THINKING:     'thinking',    // AI deciding next question
  SPEAKING:     'speaking',    // TTS reading question
  LISTENING:    'listening',   // mic open, user answering
  PROCESSING:   'processing',  // submitting answer, AI thinking
  CLOSING:      'closing',     // AI delivering closing statement
  EVALUATING:   'evaluating',  // generating final report
  DONE:         'done',
};

const ACTION_CONFIG = {
  FOLLOW_UP: { label: 'Following up on your answer', color: '#378ADD', bg: '#E6F1FB', icon: 'ti-arrows-down-up' },
  PROBE:     { label: 'Tell me more about that',     color: '#7F77DD', bg: '#EEEDFE', icon: 'ti-zoom-in' },
  PIVOT:     { label: 'Moving to next topic',        color: '#1D9E75', bg: '#E1F5EE', icon: 'ti-arrow-right' },
  CLOSE:     { label: 'Wrapping up',                 color: '#EF9F27', bg: '#FAEEDA', icon: 'ti-flag' },
};

const CAT_STYLE = {
  technical:       { bg: '#E6F1FB', color: '#0C447C' },
  behavioural:     { bg: '#EEEDFE', color: '#3C3489' },
  'role-specific': { bg: '#FAEEDA', color: '#633806' },
  closing:         { bg: '#E1F5EE', color: '#085041' },
};

// ── Waveform ─────────────────────────────────────────────────────────────────
function Waveform({ active, color = '#1D9E75', bars = 12 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 3, height: 28 }}>
      <style>{`@keyframes wv{0%,100%{height:3px;opacity:.2}50%{height:24px;opacity:1}}`}</style>
      {Array.from({ length: bars }).map((_, i) => (
        <div key={i} style={{
          width: 3, borderRadius: 2, background: color,
          height: active ? undefined : 3,
          opacity: active ? undefined : 0.2,
          animation: active ? `wv ${0.6 + (i % 4) * 0.15}s ease-in-out ${(i % 6) * 0.09}s infinite` : 'none',
        }} />
      ))}
    </div>
  );
}

// ── Typewriter ────────────────────────────────────────────────────────────────
function TypewriterText({ text, onDone, speed = 25 }) {
  const [shown, setShown] = useState('');
  const idxRef = useRef(0);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    idxRef.current = 0;
    const cleanTimeout = setTimeout(() => {
      setShown('');
    }, 0);
    if (!text) return () => clearTimeout(cleanTimeout);
    const interval = setInterval(() => {
      idxRef.current++;
      setShown(text.slice(0, idxRef.current));
      if (idxRef.current >= text.length) { 
        clearInterval(interval); 
        onDoneRef.current?.(); 
      }
    }, speed);
    return () => {
      clearTimeout(cleanTimeout);
      clearInterval(interval);
    };
  }, [text, speed]);

  return (
    <span>
      {shown}
      {shown.length < (text?.length || 0) && (
        <span style={{ borderRight: '2px solid currentColor', marginLeft: 2, animation: 'cur .7s infinite' }}>
          <style>{`@keyframes cur{0%,100%{opacity:1}50%{opacity:0}}`}</style>
        </span>
      )}
    </span>
  );
}

// ── Countdown ────────────────────────────────────────────────────────────────
function Countdown({ onDone }) {
  const [n, setN] = useState(3);
  useEffect(() => {
    if (n <= 0) { onDone(); return; }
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



// ── Final Report ──────────────────────────────────────────────────────────────
function FinalReport({ evaluation, violations, onRestart }) {
  const ev = evaluation?.evaluation || {};
  const ds = ev.dimension_scores || {};

  const gradeColor = ev.overall_score >= 8 ? '#085041' : ev.overall_score >= 6 ? '#0C447C' : ev.overall_score >= 4 ? '#633806' : '#791F1F';
  const gradeBg    = ev.overall_score >= 8 ? '#E1F5EE' : ev.overall_score >= 6 ? '#E6F1FB' : ev.overall_score >= 4 ? '#FAEEDA' : '#FCEBEB';

  const recColor = {
    'Strong Yes': '#085041', 'Yes': '#0C447C', 'Maybe': '#633806',
    'No': '#791F1F', 'Strong No': '#791F1F',
  }[ev.hire_recommendation] || '#444';
  const recBg = {
    'Strong Yes': '#E1F5EE', 'Yes': '#E6F1FB', 'Maybe': '#FAEEDA',
    'No': '#FCEBEB', 'Strong No': '#FCEBEB',
  }[ev.hire_recommendation] || '#F5F5F5';

  const dims = [
    { key: 'technical_knowledge',  label: 'Technical',     icon: 'ti-cpu',      color: '#378ADD' },
    { key: 'communication',        label: 'Communication', icon: 'ti-message',  color: '#1D9E75' },
    { key: 'problem_solving',      label: 'Problem Solving',icon: 'ti-puzzle',  color: '#7F77DD' },
    { key: 'experience_relevance', label: 'Experience',    icon: 'ti-briefcase',color: '#EF9F27' },
    { key: 'behavioural_fit',      label: 'Behaviour',     icon: 'ti-brain',    color: '#D4537E' },
    { key: 'confidence',           label: 'Confidence',    icon: 'ti-flame',    color: '#D85A30' },
  ];

  const integrityScore = Math.max(0, 100 - (violations?.length || 0) * 12);

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', paddingBottom: '3rem' }}>

      {/* Hero */}
      <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 16, padding: '1.75rem 2rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 20 }}>
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: gradeBg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <i className="ti ti-trophy" style={{ fontSize: 30, color: gradeColor }} aria-hidden="true" />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginBottom: 4 }}>Interview complete</div>
          <h2 style={{ fontSize: 22, fontWeight: 500, margin: '0 0 6px', color: 'var(--color-text-primary)' }}>
            {ev.summary?.slice(0, 80) || 'Interview evaluated'}
          </h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 500, padding: '3px 12px', borderRadius: 99, background: recBg, color: recColor }}>
              Recommendation: {ev.hire_recommendation || '—'}
            </span>
          </div>
        </div>
        <div style={{ textAlign: 'center', flexShrink: 0 }}>
          <div style={{ fontSize: 48, fontWeight: 600, color: gradeColor, lineHeight: 1 }}>{ev.overall_score || '—'}</div>
          <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 2 }}>out of 10</div>
        </div>
      </div>

      {/* Dimension scores */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10, marginBottom: 14 }}>
        {dims.map(d => (
          <div key={d.key} style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '12px 8px', textAlign: 'center' }}>
            <i className={`ti ${d.icon}`} style={{ fontSize: 18, color: d.color, display: 'block', marginBottom: 6 }} aria-hidden="true" />
            <div style={{ fontSize: 22, fontWeight: 600, color: d.color }}>{ds[d.key] ?? '—'}</div>
            <div style={{ fontSize: 9, color: 'var(--color-text-secondary)', marginTop: 2, lineHeight: 1.4 }}>{d.label}</div>
            <div style={{ height: 3, background: 'var(--color-background-secondary)', borderRadius: 2, marginTop: 8, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: d.color, width: `${(ds[d.key] || 0) * 10}%`, borderRadius: 2 }} />
            </div>
          </div>
        ))}
      </div>

      {/* Summary */}
      <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1.1rem 1.25rem', marginBottom: 14 }}>
        <p style={{ fontWeight: 500, fontSize: 13, margin: '0 0 8px' }}>Overall assessment</p>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: '0 0 12px', lineHeight: 1.7 }}>{ev.summary}</p>
        {ev.detailed_feedback && (
          <p style={{ fontSize: 12, color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.7, borderTop: '0.5px solid var(--color-border-tertiary)', paddingTop: 12 }}>
            {ev.detailed_feedback}
          </p>
        )}
      </div>

      {/* Strengths + Improvements */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1rem 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#E1F5EE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="ti ti-thumb-up" style={{ fontSize: 14, color: '#0F6E56' }} aria-hidden="true" />
            </div>
            <span style={{ fontWeight: 500, fontSize: 13 }}>Strengths</span>
          </div>
          {(ev.strengths || []).map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
              <i className="ti ti-check" style={{ color: '#1D9E75', flexShrink: 0, marginTop: 1 }} aria-hidden="true" />{s}
            </div>
          ))}
        </div>
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1rem 1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#FAEEDA', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <i className="ti ti-bulb" style={{ fontSize: 14, color: '#854F0B' }} aria-hidden="true" />
            </div>
            <span style={{ fontWeight: 500, fontSize: 13 }}>Areas to improve</span>
          </div>
          {(ev.improvements || []).map((s, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
              <i className="ti ti-arrow-up-right" style={{ color: '#EF9F27', flexShrink: 0, marginTop: 1 }} aria-hidden="true" />{s}
            </div>
          ))}
        </div>
      </div>

      {/* Notable moments */}
      {ev.notable_moments?.length > 0 && (
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: 14 }}>
          <p style={{ fontWeight: 500, fontSize: 13, margin: '0 0 12px' }}>
            <i className="ti ti-star" style={{ marginRight: 6, color: '#EF9F27' }} aria-hidden="true" />Notable moments
          </p>
          {ev.notable_moments.map((m, i) => (
            <div key={i} style={{ padding: '10px 0', borderBottom: i < ev.notable_moments.length - 1 ? '0.5px solid var(--color-border-tertiary)' : 'none' }}>
              <p style={{ fontSize: 12, color: 'var(--color-text-primary)', fontStyle: 'italic', margin: '0 0 4px' }}>"{m.moment}"</p>
              <p style={{ fontSize: 11, color: 'var(--color-text-secondary)', margin: 0 }}>{m.assessment}</p>
            </div>
          ))}
        </div>
      )}

      {/* Topics */}
      {(ev.topics_covered?.length > 0 || ev.topics_missed?.length > 0) && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div style={{ background: '#E1F5EE', borderRadius: 10, padding: '12px 14px' }}>
            <p style={{ fontSize: 11, fontWeight: 500, color: '#085041', margin: '0 0 8px' }}>Topics covered</p>
            {(ev.topics_covered || []).map((t, i) => <div key={i} style={{ fontSize: 12, color: '#0F6E56', marginBottom: 3 }}>• {t}</div>)}
          </div>
          <div style={{ background: '#FAEEDA', borderRadius: 10, padding: '12px 14px' }}>
            <p style={{ fontSize: 11, fontWeight: 500, color: '#633806', margin: '0 0 8px' }}>Topics not covered</p>
            {(ev.topics_missed || []).map((t, i) => <div key={i} style={{ fontSize: 12, color: '#854F0B', marginBottom: 3 }}>• {t}</div>)}
          </div>
        </div>
      )}

      {/* Integrity */}
      <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <p style={{ fontWeight: 500, fontSize: 13, margin: 0 }}>
            <i className="ti ti-shield-check" style={{ marginRight: 6, color: integrityScore > 70 ? '#1D9E75' : '#E24B4A' }} aria-hidden="true" />
            Session integrity
          </p>
          <span style={{ fontSize: 13, fontWeight: 500, padding: '3px 12px', borderRadius: 99, background: integrityScore > 70 ? '#E1F5EE' : '#FCEBEB', color: integrityScore > 70 ? '#085041' : '#791F1F' }}>
            {integrityScore}% — {violations?.length || 0} violation{violations?.length !== 1 ? 's' : ''}
          </span>
        </div>
        {violations?.length === 0
          ? <p style={{ fontSize: 12, color: '#0F6E56', margin: 0 }}><i className="ti ti-circle-check" aria-hidden="true" style={{ marginRight: 4 }} />Clean session — no violations detected</p>
          : violations?.map((v, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, background: '#FCEBEB', borderRadius: 8, padding: '7px 10px', marginBottom: 6, fontSize: 12, color: '#791F1F' }}>
              <i className="ti ti-alert-triangle" aria-hidden="true" />
              <span style={{ flex: 1 }}>{v.msg || v}</span>
              <span style={{ fontSize: 10, opacity: 0.7 }}>{v.time || ''}</span>
            </div>
          ))
        }
      </div>

      <button onClick={onRestart} style={{ width: '100%', background: '#378ADD', color: '#fff', border: 'none', padding: '13px 0', borderRadius: 10, fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>
        <i className="ti ti-refresh" aria-hidden="true" style={{ marginRight: 6 }} />Practice again
      </button>
    </div>
  );
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
export default function ConversationalInterview() {
  const { sessionId } = useParams();
  const navigate      = useNavigate();

  const [phase, setPhase]               = useState(PHASE.CAMERA_SETUP);
  const [currentQ, setCurrentQ]         = useState(null);
  const [transcript, setTranscript]     = useState('');
  const [liveText, setLiveText]         = useState('');
  const [qNumber, setQNumber]           = useState(0);
  const [answerMode, setAnswerMode]     = useState('mic');
  const [typedAnswer, setTypedAnswer]   = useState('');
  const [actionLabel, setActionLabel]   = useState('');
  const [evaluation, setEvaluation]     = useState(null);
  const [violations, setViolations]     = useState([]);
  const [cheatAlert, setCheatAlert]     = useState('');
  const [error, setError]               = useState('');
  const [hasSpoken, setHasSpoken]       = useState(false);
  const [timeLeft, setTimeLeft]         = useState(120);

  const videoRef       = useRef(null);
  const cameraStream   = useRef(null);
  const screenStream   = useRef(null);
  const pendingStream  = useRef(null);
  const recognitionRef = useRef(null);
  const silenceRef     = useRef(null);
  const lastSpeechRef  = useRef(0);
  const timerRef       = useRef(null);
  const faceCheckRef   = useRef(null);
  const answerModeRef  = useRef('mic');
  const activeRef      = useRef(false);

  // ── Tab detection ──────────────────────────────────────────────────────────
  useEffect(() => {
    const fn = () => {
      if (document.hidden && activeRef.current) {
        const v = { msg: 'Switched tab or minimized window', time: new Date().toLocaleTimeString() };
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

  // Answer timer
  useEffect(() => {
    if (phase === PHASE.LISTENING) {
      setTimeout(() => setTimeLeft(120), 0);
      timerRef.current = setInterval(() => {
        setTimeLeft(t => {
          if (t <= 1) { clearInterval(timerRef.current); recognitionRef.current?.stop(); return 0; }
          return t - 1;
        });
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [phase]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      clearInterval(silenceRef.current);
      clearInterval(timerRef.current);
      clearInterval(faceCheckRef.current);
      cameraStream.current?.getTracks().forEach(t => t.stop());
      screenStream.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  // ── Camera ready ─────────────────────────────────────────────────────────
  const handleCameraReady = useCallback((stream, screen) => {
    cameraStream.current = stream;
    pendingStream.current = stream;
    screenStream.current = screen;
    setPhase(PHASE.COUNTDOWN);
  }, []);

  // ── After countdown → start interview ─────────────────────────────────────
  const handleCountdownDone = useCallback(async () => {
    activeRef.current = true;
    setPhase(PHASE.THINKING);
    try {
      const result = await api.startConversation(sessionId);
      setCurrentQ(result);
      setQNumber(1);
      setHasSpoken(false);
      setPhase(PHASE.SPEAKING);
    } catch {
      setError('Could not start interview. Is backend running?');
    }
  }, [sessionId]);

  const generateEvaluation = useCallback(async () => {
    setPhase(PHASE.EVALUATING);
    try {
      const result = await api.evaluate(sessionId);
      setEvaluation(result);
      setPhase(PHASE.DONE);
    } catch {
      setPhase(PHASE.DONE);
    }
  }, [sessionId]);

  // ── Submit answer → get next question ────────────────────────────────────
  const submitAnswer = useCallback(async (text) => {
    if (!text?.trim()) return;
    setPhase(PHASE.PROCESSING);
    try {
      const result = await api.submitAnswer(sessionId, text);

      if (result.is_last || result.action === 'CLOSE') {
        // Interview ending
        const closing = result.closing_message || "Thank you for your time. That concludes our interview.";
        setPhase(PHASE.CLOSING);
        // Speak closing statement
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(closing);
          u.rate = 0.85;
          u.onend = () => generateEvaluation();
          window.speechSynthesis.speak(u);
        } else {
          setTimeout(generateEvaluation, 1500);
        }
        return;
      }

      // Next question
      const actionCfg = ACTION_CONFIG[result.action] || ACTION_CONFIG.PIVOT;
      setActionLabel(`${actionCfg.label}...`);
      setTimeout(() => setActionLabel(''), 3000);

      setCurrentQ(result);
      setQNumber(result.question_number);
      setHasSpoken(false);
      setPhase(PHASE.SPEAKING);
    } catch {
      setError('Backend error. Is uvicorn running?');
      setPhase(PHASE.SPEAKING);
    }
  }, [sessionId, generateEvaluation]);

  // ── STT ───────────────────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    setError(''); setTranscript(''); setLiveText('');
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setError('Use Chrome/Edge for voice. Or switch to text mode.');
      setAnswerMode('text'); answerModeRef.current = 'text';
      setPhase(PHASE.LISTENING); return;
    }
    try { recognitionRef.current?.abort(); } catch { /* ignore */ }
    const r = new SR();
    r.continuous = true; r.interimResults = true; r.lang = 'en-US';
    r.onstart = () => {
      setPhase(PHASE.LISTENING);
      const startTime = Date.now();
      lastSpeechRef.current = 0; // 0 means speech hasn't started yet
      silenceRef.current = setInterval(() => {
        const elapsed = Date.now() - lastSpeechRef.current;
        if (lastSpeechRef.current > 0) {
          // User has started speaking, auto-submit after 6s of silence
          if (elapsed > 6000) {
            clearInterval(silenceRef.current);
            try { r.stop(); } catch { /* ignore */ }
          }
        } else {
          // User hasn't started speaking, allow 25s of thinking time
          if (Date.now() - startTime > 25000) {
            clearInterval(silenceRef.current);
            try { r.stop(); } catch { /* ignore */ }
          }
        }
      }, 500);
    };
    r.onresult = (e) => {
      lastSpeechRef.current = Date.now();
      let fin = '', int = '';
      for (let i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) fin += e.results[i][0].transcript;
        else int += e.results[i][0].transcript;
      }
      setTranscript(fin); setLiveText(int);
    };
    r.onerror = (e) => {
      clearInterval(silenceRef.current);
      if (e.error !== 'no-speech' && e.error !== 'aborted')
        setError(e.error === 'not-allowed' ? 'Mic denied — allow in browser settings.' : `Mic error: ${e.error}`);
      setPhase(PHASE.SPEAKING);
    };
    r.onend = () => {
      clearInterval(silenceRef.current); setLiveText('');
      setTranscript(prev => {
        if (prev.trim().length > 1) submitAnswer(prev);
        else setPhase(PHASE.SPEAKING);
        return prev;
      });
    };
    recognitionRef.current = r;
    r.start();
  }, [submitAnswer]);

  const stopNow = () => { clearInterval(silenceRef.current); try { recognitionRef.current?.stop(); } catch { /* ignore */ } };

  // ── TTS speak ─────────────────────────────────────────────────────────────
  const speakQuestion = useCallback((text) => {
    if (!text) return;
    window.speechSynthesis?.cancel();
    if (!('speechSynthesis' in window)) {
      answerModeRef.current === 'mic' ? startListening() : setPhase(PHASE.LISTENING);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.88; u.pitch = 1.05;
    const go = () => {
      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find(v =>
        v.name.includes('Google UK English Female') ||
        v.name.includes('Google US English Female') ||
        v.name.includes('Samantha') ||
        (v.lang === 'en-US')
      ) || voices[0];
      if (voice) u.voice = voice;
      u.onend = () => setTimeout(() => {
        if (answerModeRef.current === 'mic') startListening();
        else setPhase(PHASE.LISTENING);
      }, 800);
      u.onerror = () => {
        if (answerModeRef.current === 'mic') startListening();
        else setPhase(PHASE.LISTENING);
      };
      window.speechSynthesis.speak(u);
    };
    window.speechSynthesis.getVoices().length > 0 ? go() : (window.speechSynthesis.onvoiceschanged = go, go());
  }, [startListening]);

  // Auto-speak when question changes or phase becomes SPEAKING
  useEffect(() => {
    if (currentQ?.question && !hasSpoken && phase === PHASE.SPEAKING) {
      setTimeout(() => setHasSpoken(true), 0);
      speakQuestion(currentQ.question);
    }
  }, [currentQ?.question, hasSpoken, phase, speakQuestion]);

  // Reset on new question
  useEffect(() => {
    if (phase === PHASE.SPEAKING) {
      setTimeout(() => {
        setHasSpoken(false);
        setTranscript('');
        setLiveText('');
      }, 0);
    }
  }, [currentQ?.question, phase]);

  // ── Render gates ──────────────────────────────────────────────────────────
  if (phase === PHASE.CAMERA_SETUP) return <CameraGate questions={[{}]} onReady={handleCameraReady} />;
  if (phase === PHASE.COUNTDOWN)    return <Countdown onDone={handleCountdownDone} />;

  if (phase === PHASE.EVALUATING) {
    return (
      <div style={{ textAlign: 'center', padding: '5rem 2rem' }}>
        <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#E6F1FB', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <i className="ti ti-robot" style={{ fontSize: 26, color: '#185FA5' }} aria-hidden="true" />
        </div>
        <h3 style={{ fontSize: 18, fontWeight: 500, margin: '0 0 8px', color: 'var(--color-text-primary)' }}>Generating your evaluation...</h3>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>AI is analysing the full conversation. This takes about 15 seconds.</p>
      </div>
    );
  }

  if (phase === PHASE.DONE) {
    return <FinalReport evaluation={evaluation} violations={violations} onRestart={() => navigate('/')} />;
  }

  const catStyle = CAT_STYLE[currentQ?.category] || { bg: '#F1EFE8', color: '#444' };
  const actionCfg = ACTION_CONFIG[currentQ?.action] || ACTION_CONFIG.PIVOT;
  const timerColor = timeLeft > 60 ? '#1D9E75' : timeLeft > 20 ? '#EF9F27' : '#E24B4A';
  const integrityScore = Math.max(0, 100 - violations.length * 12);

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>

      {/* Cheat alert */}
      {cheatAlert && (
        <div style={{ position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, background: '#C0392B', color: '#fff', padding: '10px 20px', borderRadius: 10, fontSize: 13, fontWeight: 500, display: 'flex', gap: 10, alignItems: 'center', boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}>
          <i className="ti ti-alert-triangle" aria-hidden="true" style={{ fontSize: 16 }} />{cheatAlert}
        </div>
      )}

      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)' }}>AI Interview — Conversational</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {violations.length > 0 && (
            <span style={{ fontSize: 11, background: '#FCEBEB', color: '#791F1F', padding: '2px 9px', borderRadius: 99 }}>
              <i className="ti ti-alert-triangle" aria-hidden="true" style={{ marginRight: 3 }} />{violations.length} violation{violations.length > 1 ? 's' : ''}
            </span>
          )}
          <span style={{ fontSize: 11, background: integrityScore > 70 ? '#E1F5EE' : '#FCEBEB', color: integrityScore > 70 ? '#085041' : '#791F1F', padding: '2px 9px', borderRadius: 99, fontWeight: 500 }}>
            <i className="ti ti-shield" aria-hidden="true" style={{ marginRight: 3 }} />{integrityScore}%
          </span>
          <span style={{ fontSize: 11, background: '#E1F5EE', color: '#085041', padding: '3px 10px', borderRadius: 99 }}>
            <i className="ti ti-circle-check" aria-hidden="true" style={{ marginRight: 3 }} />Live
          </span>
        </div>
      </div>

      {/* Action label — shows AI's decision */}
      {actionLabel && (
        <div style={{ background: actionCfg.bg, border: `0.5px solid ${actionCfg.color}30`, borderRadius: 8, padding: '7px 14px', marginBottom: 10, fontSize: 12, color: actionCfg.color, display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className={`ti ${actionCfg.icon}`} aria-hidden="true" />{actionLabel}
        </div>
      )}

      {/* Progress bar — questions not fixed, show exchange count */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1, height: 4, background: 'var(--color-background-secondary)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', background: '#7F77DD', width: `${Math.min((qNumber / 9) * 100, 100)}%`, borderRadius: 2, transition: 'width .5s' }} />
        </div>
        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', minWidth: 60 }}>Exchange {qNumber}</span>
      </div>

      {/* Video call grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>

        {/* Webcam */}
        <div style={{ background: '#0F1117', borderRadius: 14, overflow: 'hidden', position: 'relative', aspectRatio: '4/3' }}>
          <video ref={videoRef} autoPlay muted playsInline
            onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />

          {phase === PHASE.LISTENING && (
            <div style={{ position: 'absolute', bottom: 14, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.65)', padding: '7px 18px', borderRadius: 99, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#1D9E75', animation: 'bk 1s infinite' }} />
              <style>{`@keyframes bk{0%,100%{opacity:1}50%{opacity:.15}}`}</style>
              <Waveform active={true} color="#1D9E75" bars={10} />
            </div>
          )}

          <div style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 11, padding: '3px 10px', borderRadius: 6 }}>
            <i className="ti ti-camera" aria-hidden="true" style={{ marginRight: 4 }} />You
          </div>

          <div style={{ position: 'absolute', top: 10, right: 10, background: integrityScore > 70 ? 'rgba(15,110,86,0.85)' : 'rgba(163,45,45,0.85)', color: '#fff', fontSize: 10, padding: '3px 9px', borderRadius: 6, fontWeight: 500 }}>
            <i className="ti ti-shield" aria-hidden="true" style={{ marginRight: 3 }} />{integrityScore}%
          </div>

          {/* Timer bar on camera */}
          {phase === PHASE.LISTENING && (
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, background: 'rgba(0,0,0,0.3)' }}>
              <div style={{ height: '100%', background: timerColor, width: `${(timeLeft / 120) * 100}%`, transition: 'width 1s linear' }} />
            </div>
          )}
        </div>

        {/* AI panel */}
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 14, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: 12 }}>

          {/* AI avatar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 46, height: 46, borderRadius: '50%', flexShrink: 0, background: phase === PHASE.SPEAKING ? '#378ADD' : '#E6F1FB', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background .3s', boxShadow: phase === PHASE.SPEAKING ? '0 0 0 6px rgba(55,138,221,0.15)' : 'none' }}>
              <i className="ti ti-robot" style={{ fontSize: 22, color: phase === PHASE.SPEAKING ? '#fff' : '#185FA5' }} aria-hidden="true" />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)' }}>AI Interviewer</div>
              <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
                {phase === PHASE.THINKING   ? 'Thinking...' :
                 phase === PHASE.SPEAKING   ? 'Speaking...' :
                 phase === PHASE.LISTENING  ? 'Listening to your answer...' :
                 phase === PHASE.PROCESSING ? 'Deciding next question...' :
                 phase === PHASE.CLOSING    ? 'Closing the interview...' : 'Ready'}
              </div>
            </div>
            {(phase === PHASE.SPEAKING || phase === PHASE.THINKING || phase === PHASE.PROCESSING) && (
              <Waveform active={true} color={phase === PHASE.SPEAKING ? '#378ADD' : '#7F77DD'} bars={8} />
            )}
          </div>

          {/* Badges */}
          {currentQ && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, fontWeight: 500, padding: '2px 9px', borderRadius: 99, background: catStyle.bg, color: catStyle.color }}>{currentQ.category}</span>
              <span style={{ fontSize: 11, padding: '2px 9px', borderRadius: 99, background: 'var(--color-background-secondary)', color: 'var(--color-text-secondary)' }}>{currentQ.difficulty}</span>
              {currentQ.topic && <span style={{ fontSize: 11, padding: '2px 9px', borderRadius: 99, background: '#FAEEDA', color: '#633806' }}>{currentQ.topic}</span>}
              {currentQ.action && ACTION_CONFIG[currentQ.action] && (
                <span style={{ fontSize: 10, padding: '2px 9px', borderRadius: 99, background: ACTION_CONFIG[currentQ.action].bg, color: ACTION_CONFIG[currentQ.action].color, marginLeft: 'auto' }}>
                  <i className={`ti ${ACTION_CONFIG[currentQ.action].icon}`} aria-hidden="true" style={{ marginRight: 3 }} />
                  {currentQ.action.replace('_', ' ')}
                </span>
              )}
            </div>
          )}

          {/* Question — typewriter */}
          <p style={{ fontSize: 15, color: 'var(--color-text-primary)', margin: 0, lineHeight: 1.7, flex: 1, minHeight: 64 }}>
            {currentQ?.question ? (
              <TypewriterText
                key={currentQ.question}
                text={currentQ.question}
                speed={28}
              />
            ) : (
              phase === PHASE.THINKING || phase === PHASE.PROCESSING
                ? <span style={{ color: 'var(--color-text-tertiary)' }}>AI is thinking...</span>
                : phase === PHASE.CLOSING
                ? <span style={{ color: 'var(--color-text-tertiary)', fontStyle: 'italic' }}>Delivering closing statement...</span>
                : null
            )}
          </p>

          {/* Controls */}
          <div style={{ display: 'flex', gap: 8, borderTop: '0.5px solid var(--color-border-tertiary)', paddingTop: 12 }}>
            <button
              onClick={() => { setHasSpoken(false); }}
              disabled={phase === PHASE.LISTENING || phase === PHASE.PROCESSING || phase === PHASE.THINKING}
              style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', background: '#E6F1FB', color: '#0C447C', border: '0.5px solid #B5D4F4', opacity: [PHASE.LISTENING, PHASE.PROCESSING, PHASE.THINKING].includes(phase) ? 0.4 : 1 }}
            >
              <i className="ti ti-volume" aria-hidden="true" style={{ marginRight: 4 }} />Replay
            </button>
            <button
              onClick={() => {
                const next = answerMode === 'mic' ? 'text' : 'mic';
                setAnswerMode(next); answerModeRef.current = next;
              }}
              disabled={phase === PHASE.PROCESSING || phase === PHASE.THINKING}
              style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', background: 'var(--color-background-secondary)', color: 'var(--color-text-secondary)', border: '0.5px solid var(--color-border-secondary)', opacity: [PHASE.PROCESSING, PHASE.THINKING].includes(phase) ? 0.4 : 1 }}
            >
              <i className={`ti ${answerMode === 'mic' ? 'ti-keyboard' : 'ti-microphone'}`} aria-hidden="true" style={{ marginRight: 4 }} />
              {answerMode === 'mic' ? 'Switch to text' : 'Switch to mic'}
            </button>
            <button
              onClick={() => submitAnswer("I'd like to skip this question.")}
              disabled={[PHASE.PROCESSING, PHASE.THINKING, PHASE.SPEAKING].includes(phase)}
              style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', background: 'var(--color-background-secondary)', color: 'var(--color-text-secondary)', border: '0.5px solid var(--color-border-secondary)', marginLeft: 'auto', opacity: [PHASE.PROCESSING, PHASE.THINKING, PHASE.SPEAKING].includes(phase) ? 0.4 : 1 }}
            >
              Skip
            </button>
          </div>
        </div>
      </div>

      {/* Timer bar */}
      {phase === PHASE.LISTENING && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-text-secondary)', marginBottom: 4 }}>
            <span>Time remaining to answer</span>
            <span style={{ color: timerColor, fontWeight: 500 }}>{timeLeft}s</span>
          </div>
          <div style={{ height: 4, background: 'var(--color-background-secondary)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ height: '100%', background: timerColor, width: `${(timeLeft / 120) * 100}%`, transition: 'width 1s linear', borderRadius: 2 }} />
          </div>
        </div>
      )}

      {/* Transcript — mic mode */}
      {(phase === PHASE.LISTENING || phase === PHASE.PROCESSING) && answerMode === 'mic' && (
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: phase === PHASE.LISTENING ? '#1D9E75' : 'var(--color-text-tertiary)', animation: phase === PHASE.LISTENING ? 'bk 1s infinite' : 'none' }} />
            <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', flex: 1 }}>
              {phase === PHASE.LISTENING ? 'Mic active — auto-submits after 6s silence' : 'Submitting your answer...'}
            </span>
            {phase === PHASE.LISTENING && <Waveform active={true} color="#1D9E75" bars={8} />}
          </div>
          <div style={{ background: 'var(--color-background-secondary)', borderRadius: 8, padding: '10px 14px', minHeight: 56, fontSize: 13, color: 'var(--color-text-primary)', lineHeight: 1.7, borderLeft: '3px solid #1D9E75' }}>
            {transcript
              ? <>{transcript}<span style={{ color: 'var(--color-text-tertiary)' }}> {liveText}</span></>
              : liveText
              ? <span style={{ color: 'var(--color-text-tertiary)' }}>{liveText}</span>
              : <span style={{ color: 'var(--color-text-tertiary)' }}>{phase === PHASE.LISTENING ? 'Speak now...' : 'Processing...'}</span>
            }
          </div>
          {phase === PHASE.LISTENING && (transcript || liveText) && (
            <button onClick={stopNow} style={{ marginTop: 10, background: '#E24B4A', color: '#fff', border: 'none', padding: '7px 18px', borderRadius: 8, fontSize: 12, fontWeight: 500, cursor: 'pointer' }}>
              <i className="ti ti-player-stop" aria-hidden="true" style={{ marginRight: 4 }} />Done — submit now
            </button>
          )}
        </div>
      )}

      {/* Text mode */}
      {phase === PHASE.LISTENING && answerMode === 'text' && (
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: 12 }}>
          <textarea
            autoFocus value={typedAnswer}
            onChange={e => setTypedAnswer(e.target.value)}
            placeholder="Type your answer here... (Ctrl+Enter to submit)"
            onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey && typedAnswer.trim()) { submitAnswer(typedAnswer); setTypedAnswer(''); } }}
            style={{ width: '100%', minHeight: 110, border: '0.5px solid var(--color-border-secondary)', borderRadius: 8, padding: '10px 12px', fontSize: 13, lineHeight: 1.65, color: 'var(--color-text-primary)', background: 'var(--color-background-secondary)', resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit' }}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button
              onClick={() => { submitAnswer(typedAnswer); setTypedAnswer(''); }}
              disabled={!typedAnswer.trim()}
              style={{ background: '#1D9E75', color: '#fff', border: 'none', padding: '8px 22px', borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer', opacity: typedAnswer.trim() ? 1 : 0.4 }}
            >Submit answer</button>
            <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)', alignSelf: 'center' }}>or Ctrl+Enter</span>
          </div>
        </div>
      )}

      {/* Processing indicator */}
      {phase === PHASE.PROCESSING && (
        <div style={{ background: '#EEEDFE', border: '0.5px solid #C4C0F5', borderRadius: 10, padding: '12px 16px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#3C3489' }}>
          <i className="ti ti-loader" aria-hidden="true" style={{ fontSize: 16 }} />
          AI is analysing your answer and deciding the next question...
        </div>
      )}

      {/* Closing phase */}
      {phase === PHASE.CLOSING && (
        <div style={{ background: '#E1F5EE', border: '0.5px solid #5DCAA5', borderRadius: 10, padding: '14px 16px', marginBottom: 12, fontSize: 13, color: '#085041' }}>
          <i className="ti ti-flag" aria-hidden="true" style={{ marginRight: 8 }} />
          Interview wrapping up — AI is delivering closing statement...
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ background: '#FCEBEB', border: '0.5px solid #F09595', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: 13, color: '#791F1F' }}>
          <i className="ti ti-alert-circle" aria-hidden="true" style={{ marginRight: 6 }} />{error}
        </div>
      )}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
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
