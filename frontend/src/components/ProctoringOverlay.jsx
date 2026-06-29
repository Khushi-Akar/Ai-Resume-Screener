/**
 * ProctoringOverlay.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * All visual proctoring UI components:
 *
 *  <CheatAlert />         — red sliding banner at top when violation fires
 *  <FaceStatusBadge />    — small badge on camera showing face status
 *  <IntegrityMeter />     — live integrity % bar during interview
 *  <ViolationLog />       — full log shown at end of interview
 *  <ProctoringReport />   — complete integrity card for the final report page
 */

import { useEffect } from 'react';

// ── CheatAlert ────────────────────────────────────────────────────────────────
export function CheatAlert({ msg, onDismiss }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDismiss, 4500);
    return () => clearTimeout(t);
  }, [msg, onDismiss]);

  if (!msg) return null;

  return (
    <>
      <style>{`
        @keyframes slideDown {
          from { transform: translateX(-50%) translateY(-60px); opacity: 0; }
          to   { transform: translateX(-50%) translateY(0);     opacity: 1; }
        }
      `}</style>
      <div
        onClick={onDismiss}
        style={{
          position: 'fixed', top: 16, left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          background: '#C0392B', color: '#fff',
          padding: '11px 22px 11px 16px',
          borderRadius: 10,
          fontSize: 13, fontWeight: 500,
          display: 'flex', alignItems: 'center', gap: 10,
          boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
          animation: 'slideDown .3s ease-out',
          cursor: 'pointer', userSelect: 'none',
          maxWidth: 480,
        }}
      >
        <i className="ti ti-alert-triangle" style={{ fontSize: 18, flexShrink: 0 }} aria-hidden="true" />
        <span style={{ flex: 1 }}>{msg}</span>
        <span style={{ fontSize: 11, opacity: 0.7, marginLeft: 8 }}>tap to dismiss</span>
      </div>
    </>
  );
}

// ── FaceStatusBadge ────────────────────────────────────────────────────────────
export function FaceStatusBadge({ status }) {
  const cfg = {
    present:      { bg: 'rgba(15,110,86,0.85)',  icon: 'ti-user-check',    label: 'Face OK' },
    absent:       { bg: 'rgba(163,45,45,0.9)',   icon: 'ti-user-off',      label: 'No face' },
    multiple:     { bg: 'rgba(163,45,45,0.9)',   icon: 'ti-users',         label: 'Multiple faces!' },
    looking_away: { bg: 'rgba(176,106,0,0.9)',   icon: 'ti-eye-off',       label: 'Look at screen' },
    unknown:      { bg: 'rgba(40,40,60,0.7)',    icon: 'ti-camera',        label: 'Checking...' },
  };
  const c = cfg[status] || cfg.unknown;

  return (
    <div style={{
      position: 'absolute', bottom: 10, left: 10,
      background: c.bg, color: '#fff',
      fontSize: 10, fontWeight: 500,
      padding: '3px 10px', borderRadius: 6,
      display: 'flex', alignItems: 'center', gap: 5,
      backdropFilter: 'blur(4px)',
    }}>
      <i className={`ti ${c.icon}`} aria-hidden="true" />
      {c.label}
    </div>
  );
}

// ── IntegrityMeter ─────────────────────────────────────────────────────────────
export function IntegrityMeter({ score, violations }) {
  const color = score > 80 ? '#1D9E75' : score > 60 ? '#EF9F27' : '#E24B4A';
  const bg    = score > 80 ? '#E1F5EE' : score > 60 ? '#FAEEDA' : '#FCEBEB';
  const textC = score > 80 ? '#085041' : score > 60 ? '#633806' : '#791F1F';

  return (
    <div style={{
      background: bg,
      border: `0.5px solid ${color}`,
      borderRadius: 8,
      padding: '8px 14px',
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <i className="ti ti-shield-check" style={{ fontSize: 16, color, flexShrink: 0 }} aria-hidden="true" />
      <div style={{ flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 11, fontWeight: 500, color: textC }}>Session integrity</span>
          <span style={{ fontSize: 11, fontWeight: 700, color }}>{score}%</span>
        </div>
        <div style={{ height: 4, background: 'rgba(0,0,0,0.1)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${score}%`, background: color, borderRadius: 2, transition: 'width .5s' }} />
        </div>
      </div>
      {violations > 0 && (
        <span style={{ fontSize: 11, background: '#FCEBEB', color: '#791F1F', padding: '2px 8px', borderRadius: 99, flexShrink: 0 }}>
          {violations} violation{violations !== 1 ? 's' : ''}
        </span>
      )}
    </div>
  );
}

// ── ViolationLog ───────────────────────────────────────────────────────────────
const VIOLATION_ICONS = {
  tab_switch:     { icon: 'ti-browser',     color: '#791F1F', bg: '#FCEBEB' },
  no_face:        { icon: 'ti-camera-off',  color: '#791F1F', bg: '#FCEBEB' },
  multiple_faces: { icon: 'ti-users',       color: '#791F1F', bg: '#FCEBEB' },
  look_away:      { icon: 'ti-eye-off',     color: '#633806', bg: '#FAEEDA' },
  mouse_away:     { icon: 'ti-cursor-off',  color: '#633806', bg: '#FAEEDA' },
};

export function ViolationLog({ violations }) {
  if (!violations?.length) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', fontSize: 13, color: '#0F6E56' }}>
        <i className="ti ti-circle-check" style={{ fontSize: 18 }} aria-hidden="true" />
        No violations detected — clean session
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {violations.map((v) => {
        const style = VIOLATION_ICONS[v.type] || { icon: 'ti-alert-triangle', color: '#791F1F', bg: '#FCEBEB' };
        return (
          <div key={v.id} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            background: style.bg, borderRadius: 8,
            padding: '8px 12px', fontSize: 12,
          }}>
            <i className={`ti ${style.icon}`} style={{ color: style.color, fontSize: 15, flexShrink: 0 }} aria-hidden="true" />
            <span style={{ flex: 1, color: style.color, fontWeight: 500 }}>{v.msg}</span>
            <span style={{ fontSize: 10, color: style.color, opacity: 0.7 }}>{v.time}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── ProctoringReport ──────────────────────────────────────────────────────────
export function ProctoringReport({ violations, violationCounts, integrityScore }) {
  const isClean = violations.length === 0;
  const metrics = [
    { label: 'Tab switches',    value: violationCounts.tab_switch     || 0, icon: 'ti-browser',    threshold: 0 },
    { label: 'Face absences',   value: violationCounts.no_face        || 0, icon: 'ti-camera-off', threshold: 0 },
    { label: 'Multi-face',      value: violationCounts.multiple_faces || 0, icon: 'ti-users',      threshold: 0 },
    { label: 'Look-aways',      value: violationCounts.look_away      || 0, icon: 'ti-eye-off',    threshold: 2 },
    { label: 'Focus losses',    value: violationCounts.mouse_away     || 0, icon: 'ti-cursor-off', threshold: 1 },
  ];

  return (
    <div style={{
      background: 'var(--color-background-primary)',
      border: '0.5px solid var(--color-border-tertiary)',
      borderRadius: 12, padding: '1.1rem 1.25rem',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: isClean ? '#E1F5EE' : '#FCEBEB',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <i className={`ti ${isClean ? 'ti-shield-check' : 'ti-shield-x'}`}
              style={{ fontSize: 18, color: isClean ? '#0F6E56' : '#A32D2D' }} aria-hidden="true" />
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)' }}>
              Session integrity report
            </div>
            <div style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>
              {isClean ? 'No integrity violations detected' : `${violations.length} violation${violations.length > 1 ? 's' : ''} logged`}
            </div>
          </div>
        </div>
        <div style={{
          fontSize: 24, fontWeight: 600,
          color: integrityScore > 80 ? '#0F6E56' : integrityScore > 60 ? '#B06A00' : '#A32D2D',
        }}>
          {integrityScore}%
        </div>
      </div>

      {/* Metrics grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 14 }}>
        {metrics.map(m => {
          const bad = m.value > m.threshold;
          return (
            <div key={m.label} style={{
              background: bad ? '#FCEBEB' : '#E1F5EE',
              borderRadius: 8, padding: '10px 8px', textAlign: 'center',
            }}>
              <i className={`ti ${m.icon}`}
                style={{ fontSize: 16, color: bad ? '#A32D2D' : '#0F6E56', display: 'block', marginBottom: 4 }}
                aria-hidden="true" />
              <div style={{ fontSize: 18, fontWeight: 600, color: bad ? '#791F1F' : '#085041' }}>
                {m.value}
              </div>
              <div style={{ fontSize: 9, color: bad ? '#A32D2D' : '#0F6E56', lineHeight: 1.3, marginTop: 2 }}>
                {m.label}
              </div>
            </div>
          );
        })}
      </div>

      {/* Integrity bar */}
      <div style={{ marginBottom: violations.length ? 14 : 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 11, color: 'var(--color-text-secondary)' }}>Overall integrity</span>
          <span style={{ fontSize: 11, fontWeight: 500, color: integrityScore > 80 ? '#0F6E56' : '#A32D2D' }}>
            {integrityScore > 80 ? 'Good' : integrityScore > 60 ? 'Moderate' : 'Poor'}
          </span>
        </div>
        <div style={{ height: 6, background: 'var(--color-background-secondary)', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{
            height: '100%', borderRadius: 3,
            width: `${integrityScore}%`,
            background: integrityScore > 80 ? '#1D9E75' : integrityScore > 60 ? '#EF9F27' : '#E24B4A',
            transition: 'width .6s',
          }} />
        </div>
      </div>

      {/* Violation log */}
      {violations.length > 0 && <ViolationLog violations={violations} />}
    </div>
  );
}
