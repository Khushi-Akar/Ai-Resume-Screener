/**
 * ConversationalInterview.jsx
 * Replace: frontend/src/pages/Interview.jsx
 *
 * A text-only conversational interview — AI shows the question,
 * you type the answer. Camera stays on for proctoring.
 * Uses the /api/conversation/* endpoints.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import CameraGate from '../components/CameraGate';

import { startConversation, respondToConversation, evaluateConversation } from '../api/client';

// ── Constants ────────────────────────────────────────────────────────────────
const PHASE = {
  CAMERA_SETUP: 'camera_setup',
  COUNTDOWN:    'countdown',
  QUESTION:     'question',      // showing question, user typing
  SUBMITTING:   'submitting',    // waiting for AI next question
  EVALUATING:   'evaluating',    // generating final report
  DONE:         'done',
};

// ── Typewriter ────────────────────────────────────────────────────────────────
function TypewriterText({ text, onDone, speed = 25 }) {
  const [shown, setShown] = useState('');
  const onDoneRef = useRef(onDone);

  // Keep the ref updated with the latest onDone callback
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    console.log('[DEBUG FRONTEND] TypewriterText useEffect run - text:', text);
    if (!text) {
      console.log('[DEBUG FRONTEND] TypewriterText no text, calling onDone');
      setShown('');
      onDoneRef.current?.();
      return;
    }

    setShown('');
    let idx = 0;
    const interval = setInterval(() => {
      idx++;
      setShown(text.slice(0, idx));
      if (idx >= text.length) {
        console.log('[DEBUG FRONTEND] TypewriterText typing complete, calling onDone');
        clearInterval(interval);
        onDoneRef.current?.();
      }
    }, speed);

    return () => {
      console.log('[DEBUG FRONTEND] TypewriterText useEffect cleanup');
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
        {n > 0 ? 'Interview starting...' : 'Good luck — type clearly!'}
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

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function ConversationalInterview() {
  const { sessionId } = useParams();
  const navigate      = useNavigate();

  const [phase, setPhase]               = useState(PHASE.CAMERA_SETUP);
  const [currentQ, setCurrentQ]         = useState(null);
  const [typedAnswer, setTypedAnswer]   = useState('');
  const [qNumber, setQNumber]           = useState(0);

  console.log('[DEBUG FRONTEND] ConversationalInterview Render - phase:', phase, 'qNumber:', qNumber, 'currentQ exists:', !!currentQ);
  const [actionLabel, setActionLabel]   = useState('');
  const [evaluation, setEvaluation]     = useState(null);
  const [violations, setViolations]     = useState([]);
  const [cheatAlert, setCheatAlert]     = useState('');
  const [error, setError]               = useState('');
  const [isTyping, setIsTyping]         = useState(false);

  const videoRef        = useRef(null);
  const cameraStream    = useRef(null);
  const pendingStream   = useRef(null);
  const textareaRef     = useRef(null);
  const faceCheckRef    = useRef(null);
  const activeRef       = useRef(false);

  // --- Voice Mode State and Refs ---
  const [isSpeaking, setIsSpeaking]     = useState(false);
  const [isListening, setIsListening]   = useState(false);
  const [voiceStatus, setVoiceStatus]   = useState('idle'); // 'idle' | 'speaking' | 'listening' | 'error'
  const [voiceError, setVoiceError]     = useState('');

  const synthesisUtteranceRef = useRef(null);
  const recognitionRef        = useRef(null);
  const isListeningRef        = useRef(false);
  const isManualStopRef       = useRef(false);
  const speechTimeoutRef      = useRef(null);
  const baseTextRef           = useRef('');
  const typedAnswerRef        = useRef(typedAnswer);

  // Keep typedAnswerRef updated for use in callbacks
  useEffect(() => {
    typedAnswerRef.current = typedAnswer;
  }, [typedAnswer]);

  // Initialize Speech APIs once on mount
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (typeof window !== 'undefined') {
      if (SpeechRecognition) {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        recognitionRef.current = rec;
      }
      if (window.speechSynthesis) {
        const u = new SpeechSynthesisUtterance();
        u.rate = 0.9;
        u.lang = 'en-US';
        synthesisUtteranceRef.current = u;
      }
    }

    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {
          console.error('Error aborting recognition on unmount:', e);
        }
      }
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
    };
  }, []);




  const integrityScore = Math.max(0, 100 - violations.length * 12);
  const wordCount = typedAnswer.trim() ? typedAnswer.trim().split(/\s+/).filter(Boolean).length : 0;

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

  // Auto focus textarea when phase changes to QUESTION
  useEffect(() => {
    if (phase === PHASE.QUESTION) {
      const timer = setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [phase]);

  // --- Voice Control Helpers ---
  const startListening = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError('Speech recognition not supported in this browser.');
      setVoiceStatus('error');
      return;
    }

    if (!recognitionRef.current) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';
      recognitionRef.current = rec;
    }

    if (isListeningRef.current) {
      console.log('[DEBUG VOICE] Speech recognition is already running.');
      return;
    }

    baseTextRef.current = typedAnswerRef.current;
    const rec = recognitionRef.current;

    rec.onstart = () => {
      isListeningRef.current = true;
      setIsListening(true);
      setVoiceStatus('listening');
      setVoiceError('');
    };

    rec.onresult = (event) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = 0; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      const currentTranscript = finalTranscript || interimTranscript;
      if (currentTranscript) {
        const spacing = baseTextRef.current ? ' ' : '';
        setTypedAnswer(baseTextRef.current + spacing + currentTranscript);
      }
    };

    rec.onerror = (event) => {
      console.error('[DEBUG VOICE] SpeechRecognition error:', event);
      if (event.error === 'aborted') {
        return;
      }
      setVoiceError('Mic error: ' + (event.error || 'unknown error'));
      if (event.error === 'not-allowed') {
        setVoiceError('Mic access denied. Please allow microphone permissions.');
      }
      setIsListening(false);
      isListeningRef.current = false;
      setVoiceStatus('error');
    };

    rec.onend = () => {
      console.log('[DEBUG VOICE] SpeechRecognition onend fired.');
      isListeningRef.current = false;
      setIsListening(false);
      setVoiceStatus(prev => prev === 'error' ? 'error' : 'idle');
    };

    try {
      rec.start();
    } catch (e) {
      console.error('[DEBUG VOICE] Exception starting recognition:', e);
      setVoiceError('Failed to start microphone: ' + e.message);
      setIsListening(false);
      isListeningRef.current = false;
      setVoiceStatus('error');
    }
  }, []);

  const speakQuestion = useCallback((text) => {
    if (!text) return;

    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }

    if (recognitionRef.current && isListeningRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {
        console.error('[DEBUG VOICE] Error aborting recognition before synthesis:', e);
      }
    }

    isManualStopRef.current = false;
    setIsSpeaking(true);
    setVoiceStatus('speaking');
    setVoiceError('');

    if (window.speechSynthesis) {
      if (!synthesisUtteranceRef.current) {
        const u = new SpeechSynthesisUtterance();
        u.rate = 0.9;
        u.lang = 'en-US';
        synthesisUtteranceRef.current = u;
      }

      const utterance = synthesisUtteranceRef.current;
      utterance.text = text;

      const voices = window.speechSynthesis.getVoices();
      const v = voices.find(x => x.lang.startsWith('en')) || voices[0];
      if (v) utterance.voice = v;

      utterance.onstart = () => {
        setIsSpeaking(true);
        setVoiceStatus('speaking');
      };

      utterance.onend = () => {
        console.log('[DEBUG VOICE] SpeechSynthesisUtterance onend fired.');
        setIsSpeaking(false);
        setVoiceStatus('idle');

        if (!isManualStopRef.current) {
          speechTimeoutRef.current = setTimeout(() => {
            startListening();
          }, 400);
        }
      };

      utterance.onerror = (event) => {
        console.error('[DEBUG VOICE] SpeechSynthesisUtterance error:', event);
        setIsSpeaking(false);
        setVoiceStatus('error');
        setVoiceError('Speech synthesis failed: ' + (event.error || 'unknown error'));
      };

      window.speechSynthesis.speak(utterance);
    } else {
      setVoiceError('Speech synthesis not supported in this browser.');
      setVoiceStatus('error');
    }
  }, [startListening]);

  // Auto-play when question changes
  useEffect(() => {
    if (phase === PHASE.QUESTION && currentQ?.question) {
      speakQuestion(currentQ.question);
    }
    return () => {
      if (speechTimeoutRef.current) {
        clearTimeout(speechTimeoutRef.current);
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [currentQ?.question, phase, speakQuestion]);

  const handleStopAll = useCallback(() => {
    isManualStopRef.current = true;
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);

    if (recognitionRef.current && isListeningRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error('[DEBUG VOICE] Error stopping recognition on manual stop:', e);
      }
    }
    setIsListening(false);
    setVoiceStatus('idle');
  }, []);

  const cleanUpAudioAndSpeech = useCallback(() => {
    isManualStopRef.current = true;
    if (speechTimeoutRef.current) {
      clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (recognitionRef.current && isListeningRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (e) {
        console.error('[DEBUG VOICE] Error aborting recognition during cleanup:', e);
      }
    }
    setIsSpeaking(false);
    setIsListening(false);
    setVoiceStatus('idle');
  }, []);

  const handleSubmit = useCallback(async () => {
    console.log('[DEBUG FRONTEND] handleSubmit called. typedAnswer:', typedAnswer, 'currentQ:', currentQ);
    cleanUpAudioAndSpeech();
    if (!typedAnswer.trim() || !currentQ) {
      console.warn('[DEBUG FRONTEND] handleSubmit validation failed. typedAnswer empty or currentQ null');
      return;
    }
    const answer = typedAnswer.trim();
    setTypedAnswer('');
    setPhase(PHASE.SUBMITTING);
    setError('');

    try {
      console.log('[DEBUG FRONTEND] Calling respondToConversation...');
      const result = await respondToConversation(sessionId, answer);
      console.log('[DEBUG FRONTEND] respondToConversation response:', result);

      if (result.is_last || result.action === 'CLOSE') {
        console.log('[DEBUG FRONTEND] Interview is complete. Transitioning to EVALUATING.');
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
      setPhase(PHASE.QUESTION);
      setTimeout(() => textareaRef.current?.focus(), 150);
    } catch(e) {
      console.error('[DEBUG FRONTEND] handleSubmit exception:', e);
      setError('Something went wrong. Please try again.');
      setPhase(PHASE.QUESTION);
    }
  }, [typedAnswer, currentQ, sessionId, qNumber, cleanUpAudioAndSpeech]);

  // ── Skip Question ──────────────────────────────────────────────────────────
  const handleSkip = useCallback(async () => {
    console.log('[DEBUG FRONTEND] handleSkip called');
    cleanUpAudioAndSpeech();
    setTypedAnswer('');
    setPhase(PHASE.SUBMITTING);
    try {
      console.log('[DEBUG FRONTEND] Calling respondToConversation (skip)...');
      const result = await respondToConversation(sessionId, "I'd like to skip this question.");
      console.log('[DEBUG FRONTEND] respondToConversation (skip) response:', result);
      if (result.is_last || result.action === 'CLOSE') {
        console.log('[DEBUG FRONTEND] Skip led to complete. Transitioning to EVALUATING.');
        setPhase(PHASE.EVALUATING);
        try {
          const e = await evaluateConversation(sessionId);
          setEvaluation(e);
        } catch(e) {
          console.error('[DEBUG FRONTEND] evaluateConversation (skip) failed:', e);
        }
        setPhase(PHASE.DONE);
        return;
      }
      setCurrentQ(result);
      setQNumber(result.question_number || qNumber + 1);
      setPhase(PHASE.QUESTION);
      setTimeout(() => textareaRef.current?.focus(), 150);
    } catch(e) {
      console.error('[DEBUG FRONTEND] handleSkip exception:', e);
      setPhase(PHASE.QUESTION);
    }
  }, [sessionId, qNumber, cleanUpAudioAndSpeech]);

  // ── Countdown Done ─────────────────────────────────────────────────────────
  const handleCountdownDone = useCallback(async () => {
    console.log('[DEBUG FRONTEND] handleCountdownDone called');
    if (activeRef.current) {
      console.log('[DEBUG FRONTEND] handleCountdownDone already active, ignoring');
      return;
    }
    activeRef.current = true;
    setPhase(PHASE.SUBMITTING);
    setError('');
    console.log('Countdown done, calling startConversation for session:', sessionId);

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      console.warn('[DEBUG FRONTEND] startConversation request timed out after 30 seconds');
      controller.abort();
    }, 30000); // 30 second timeout

    try {
      console.log('[DEBUG FRONTEND] Calling startConversation...');
      const result = await startConversation(sessionId, controller.signal);
      clearTimeout(timeout);
      console.log('Got first question:', result);

      if (!result || !result.question) {
        console.warn('[DEBUG FRONTEND] startConversation result invalid or question empty:', result);
        setError('Could not get first question. Please refresh and try again.');
        return;
      }
      setCurrentQ(result);
      setQNumber(1);
      setTypedAnswer('');
      setPhase(PHASE.QUESTION);
      setTimeout(() => textareaRef.current?.focus(), 100);
    } catch(e) {
      clearTimeout(timeout);
      console.error('Start conversation failed:', e);
      if (e.name === 'AbortError') {
        setError('Request timed out after 30 seconds. Check that uvicorn is running and OpenRouter API key is set in .env');
      } else {
        setError('Failed to start: ' + (e.message || 'Could not connect. Is uvicorn running on port 8000?'));
      }
      setPhase(PHASE.CAMERA_SETUP);
    }
  }, [sessionId]);

  const handleCameraReady = useCallback((stream) => {
    cameraStream.current = stream;
    pendingStream.current = stream;
    activeRef.current = false;
    setPhase(PHASE.COUNTDOWN);
  }, []);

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
          style={{ background: '#378ADD', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 500 }}
        >
          Try Again
        </button>
      </div>
    );
  }

  if (phase === PHASE.SUBMITTING && !currentQ) {
    return (
      <div style={{ textAlign: 'center', padding: '5rem 2rem' }}>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#EEEDFE', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <i className="ti ti-loader" style={{ fontSize: 28, color: '#7F77DD', animation: 'spin 1.5s linear infinite' }} aria-hidden="true" />
        </div>
        <h3 style={{ fontSize: 18, fontWeight: 500, margin: '0 0 8px', color: 'var(--color-text-primary)' }}>
          Preparing your interview...
        </h3>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          AI is analyzing your resume and generating custom questions.
        </p>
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
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#E6F1FB', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <i className="ti ti-robot" style={{ fontSize: 28, color: '#185FA5' }} aria-hidden="true" />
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
      onRestart={() => navigate('/')}
    />;
  }

  // ── RENDER MAIN INTERVIEW UI (for QUESTION and SUBMITTING phases) ───────────
  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>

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
          <div style={{ height: '100%', background: '#7F77DD', width: `${Math.min((qNumber / 9) * 100, 100)}%`, borderRadius: 2, transition: 'width .5s' }} />
        </div>
        <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>Exchange {qNumber}</span>
      </div>

      {/* Action label */}
      {actionLabel && (
        <div style={{ background: '#E6F1FB', borderRadius: 8, padding: '8px 14px', marginBottom: 10, fontSize: 12, color: '#0C447C', fontWeight: 500 }}>
          {actionLabel}
        </div>
      )}

      {/* Video call grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>

        {/* Camera feed */}
        <div style={{ background: '#0F1117', borderRadius: 14, overflow: 'hidden', position: 'relative', aspectRatio: '4/3' }}>
          <video ref={videoRef} autoPlay muted playsInline
            onLoadedMetadata={() => videoRef.current?.play().catch(() => {})}
            onPause={() => videoRef.current?.play().catch(() => {})}
            style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
          />
          <div style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 11, padding: '3px 10px', borderRadius: 6 }}>You</div>
          <div style={{ position: 'absolute', top: 10, right: 10, background: integrityScore > 70 ? 'rgba(15,110,86,0.85)' : 'rgba(163,45,45,0.85)', color: '#fff', fontSize: 10, padding: '3px 9px', borderRadius: 6, fontWeight: 500 }}>
            {integrityScore}%
          </div>
        </div>

        {/* AI question panel */}
        <div style={{ background: 'var(--color-background-primary)', border: '0.5px solid var(--color-border-tertiary)', borderRadius: 14, padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 44, height: 44, borderRadius: '50%', background: phase === PHASE.SUBMITTING ? '#7F77DD' : '#E6F1FB', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'background .3s' }}>
              <i className="ti ti-robot" style={{ fontSize: 22, color: phase === PHASE.SUBMITTING ? '#fff' : '#185FA5' }} aria-hidden="true" />
            </div>
            <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)' }}>AI Interviewer</div>
                <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <span>{phase === PHASE.SUBMITTING ? 'Thinking of next question...' : 'Ready for your answer'}</span>
                  {phase === PHASE.QUESTION && qNumber > 0 && (
                    <span style={{ background: '#F3F4F6', color: '#4B5563', padding: '1px 6px', borderRadius: 4, fontWeight: 600, fontSize: 10 }}>
                      Question {qNumber} of 9
                    </span>
                  )}
                </div>
              </div>
              
              {phase === PHASE.QUESTION && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {currentQ?.category && (
                    <span style={{ fontSize: 10, background: '#EEEDFE', color: '#534AB7', border: '0.5px solid #C4C0F5', padding: '2px 8px', borderRadius: 99, fontWeight: 600, textTransform: 'uppercase' }}>
                      {currentQ.category}
                    </span>
                  )}
                  {currentQ?.topic && (
                    <span style={{ fontSize: 10, background: '#E1F5EE', color: '#0F6E56', border: '0.5px solid #5DCAA5', padding: '2px 8px', borderRadius: 99, fontWeight: 600, textTransform: 'capitalize' }}>
                      {currentQ.topic}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* TTS and Voice mode controls */}
          {phase === PHASE.QUESTION && currentQ?.question && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <style>{`
                  .voice-dot-speaking {
                    width: 8px; height: 8px; background: #378ADD; border-radius: 50%;
                    animation: pulse-speaking 1.2s infinite ease-in-out;
                  }
                  .voice-dot-listening {
                    width: 8px; height: 8px; background: #1D9E75; border-radius: 50%;
                    animation: pulse-listening 1s infinite ease-in-out;
                  }
                  @keyframes pulse-speaking {
                    0% { transform: scale(0.8); opacity: 0.5; }
                    50% { transform: scale(1.2); opacity: 1; }
                    100% { transform: scale(0.8); opacity: 0.5; }
                  }
                  @keyframes pulse-listening {
                    0% { transform: scale(0.8); box-shadow: 0 0 0 0 rgba(29, 158, 117, 0.7); }
                    70% { transform: scale(1.1); box-shadow: 0 0 0 6px rgba(29, 158, 117, 0); }
                    100% { transform: scale(0.8); box-shadow: 0 0 0 0 rgba(29, 158, 117, 0); }
                  }
                `}</style>
                <button
                  onClick={() => speakQuestion(currentQ.question)}
                  disabled={isSpeaking}
                  style={{
                    background: isSpeaking ? 'var(--color-background-secondary)' : 'none',
                    border: '0.5px solid var(--color-border-secondary)',
                    borderRadius: 6, padding: '5px 12px', fontSize: 11, cursor: isSpeaking ? 'not-allowed' : 'pointer',
                    color: isSpeaking ? 'var(--color-text-tertiary)' : 'var(--color-text-secondary)',
                    display: 'flex', alignItems: 'center', gap: 5, fontWeight: 500
                  }}
                >
                  🔊 {isSpeaking ? 'Interviewer Speaking...' : 'Hear question'}
                </button>

                {isListening ? (
                  <button
                    onClick={() => {
                      isManualStopRef.current = true;
                      if (recognitionRef.current) {
                        try { recognitionRef.current.stop(); } catch (e) {}
                      }
                    }}
                    style={{
                      background: 'none', border: '0.5px solid #F09595',
                      borderRadius: 6, padding: '5px 12px', fontSize: 11, cursor: 'pointer',
                      color: '#E24B4A', display: 'flex', alignItems: 'center', gap: 5, fontWeight: 500
                    }}
                  >
                    🛑 Stop Listening
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      isManualStopRef.current = false;
                      startListening();
                    }}
                    disabled={isSpeaking}
                    style={{
                      background: isSpeaking ? 'var(--color-background-secondary)' : 'none',
                      border: '0.5px solid var(--color-border-secondary)',
                      borderRadius: 6, padding: '5px 12px', fontSize: 11, cursor: isSpeaking ? 'not-allowed' : 'pointer',
                      color: isSpeaking ? 'var(--color-text-tertiary)' : 'var(--color-text-secondary)',
                      display: 'flex', alignItems: 'center', gap: 5, fontWeight: 500
                    }}
                  >
                    🎙 Start Voice Input
                  </button>
                )}

                {(isSpeaking || isListening) && (
                  <button
                    onClick={handleStopAll}
                    style={{
                      background: 'none', border: '0.5px solid var(--color-border-secondary)',
                      borderRadius: 6, padding: '5px 12px', fontSize: 11, cursor: 'pointer',
                      color: 'var(--color-text-secondary)', fontWeight: 500
                    }}
                  >
                    ⏹ Interrupt/Stop All
                  </button>
                )}

                {/* Voice Status Indicator */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto', fontSize: 11 }}>
                  {voiceStatus === 'speaking' && (
                    <span style={{ color: '#378ADD', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span className="voice-dot-speaking" /> Interviewer speaking...
                    </span>
                  )}
                  {voiceStatus === 'listening' && (
                    <span style={{ color: '#1D9E75', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 500 }}>
                      <span className="voice-dot-listening" /> Mic active · Speak now
                    </span>
                  )}
                  {voiceStatus === 'idle' && (
                    <span style={{ color: 'var(--color-text-tertiary)' }}>Voice mode ready</span>
                  )}
                  {voiceStatus === 'error' && (
                    <span style={{ color: '#E24B4A', fontWeight: 500 }}>Voice system error</span>
                  )}
                </div>
              </div>

              {voiceError && (
                <div style={{ fontSize: 11, color: '#E24B4A', background: '#FCEBEB', padding: '6px 10px', borderRadius: 6, border: '0.5px solid #F09595', marginTop: 4 }}>
                  ⚠ {voiceError}
                </div>
              )}
            </div>
          )}

          {/* Question text with typewriter */}
          <div style={{ fontSize: 15, color: 'var(--color-text-primary)', lineHeight: 1.7, flex: 1, minHeight: 80 }}>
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
                onDone={() => textareaRef.current?.focus()}
              />
            ) : null}
          </div>

          {/* Replay and Skip buttons */}
          {phase === PHASE.QUESTION && (
            <div style={{ display: 'flex', gap: 8, borderTop: '0.5px solid var(--color-border-tertiary)', paddingTop: 10 }}>
              <button
                onClick={handleSkip}
                style={{ fontSize: 12, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', background: 'var(--color-background-secondary)', color: 'var(--color-text-secondary)', border: '0.5px solid var(--color-border-secondary)', marginLeft: 'auto' }}>
                Skip this question
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Answer box — always visible during QUESTION phase */}
      {phase === PHASE.QUESTION && (
        <div style={{ background: 'var(--color-background-primary)', border: '2px solid #7F77DD', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 500, color: '#534AB7' }}>
              ✏ Your answer
            </span>
            <span style={{ fontSize: 11, color: 'var(--color-text-tertiary)' }}>
              {typedAnswer.length} characters · Ctrl+Enter to submit
            </span>
          </div>
          <textarea
            ref={textareaRef}
            value={typedAnswer}
            onChange={e => setTypedAnswer(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && e.ctrlKey && typedAnswer) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Type your answer here... Be detailed and specific. Press Ctrl+Enter to submit."
            autoFocus
            style={{
              width: '100%',
              minHeight: 140,
              border: 'none',
              outline: 'none',
              fontSize: 14,
              lineHeight: 1.7,
              color: 'var(--color-text-primary)',
              background: 'transparent',
              resize: 'vertical',
              boxSizing: 'border-box',
              fontFamily: 'inherit',
            }}
          />
          
          {/* Word count display */}
          <div style={{ marginTop: -4, marginBottom: 10, display: 'flex', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: wordCount >= 10 ? '#0F6E56' : '#D97706', fontWeight: 500 }}>
              {wordCount} words
            </span>
          </div>

          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            <button
              onClick={handleSubmit}
              disabled={!typedAnswer}
              style={{
                flex: 1,
                background: typedAnswer ? '#7F77DD' : '#E5E7EB',
                color: typedAnswer ? '#fff' : '#9CA3AF',
                border: 'none',
                padding: '11px 0',
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 500,
                cursor: typedAnswer ? 'pointer' : 'not-allowed',
                transition: 'background .2s',
              }}>
              Submit answer →
            </button>
          </div>
        </div>
      )}

      {/* Submitting state */}
      {phase === PHASE.SUBMITTING && (
        <div style={{ background: '#EEEDFE', border: '0.5px solid #C4C0F5', borderRadius: 10, padding: '14px 16px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#3C3489' }}>
          <i className="ti ti-loader" aria-hidden="true" style={{ fontSize: 18 }} />
          <span>AI is thinking of next question<span className="anim-dots" /></span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{ background: '#FCEBEB', border: '0.5px solid #F09595', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: 13, color: '#791F1F' }}>
          {error}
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
