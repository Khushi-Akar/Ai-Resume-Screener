/**
 * CameraGate.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Mandatory camera + mic setup screen that blocks the interview
 * until all checks pass.
 *
 * Checks performed:
 *  ✓ Browser supports getUserMedia
 *  ✓ Camera permission granted
 *  ✓ Mic permission granted
 *  ✓ Video stream is live
 *  ✓ Lighting is sufficient (brightness > threshold)
 *  ✓ Face is visible (using face-api if loaded, else brightness fallback)
 *
 * Props:
 *   onReady(stream)  — called when all checks pass and user clicks "Start"
 */

import { useState, useRef, useEffect } from 'react';
import * as faceapi from '@vladmandic/face-api';

const MODELS_PATH = '/models';

// ── Check item ────────────────────────────────────────────────────────────────
function CheckRow({ label, desc, status }) {
  const icon  = status === 'pass' ? 'ti-check' : status === 'fail' ? 'ti-x' : 'ti-loader';
  const bg    = status === 'pass' ? '#E1F5EE'  : status === 'fail' ? '#FCEBEB' : 'var(--color-background-secondary)';
  const color = status === 'pass' ? '#0F6E56'  : status === 'fail' ? '#A32D2D' : 'var(--color-text-tertiary)';

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      padding: '10px 0',
      borderBottom: '0.5px solid var(--color-border-tertiary)',
    }}>
      <div style={{
        width: 28, height: 28, borderRadius: '50%',
        background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <i className={`ti ${icon}`} style={{ fontSize: 13, color }} aria-hidden="true" />
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-primary)' }}>{label}</div>
        <div style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginTop: 1 }}>{desc}</div>
      </div>
      <div style={{ marginLeft: 'auto', fontSize: 11, fontWeight: 500, color }}>
        {status === 'pass' ? 'Passed' : status === 'fail' ? 'Failed' : 'Checking...'}
      </div>
    </div>
  );
}

// ── Main gate ─────────────────────────────────────────────────────────────────
export default function CameraGate({ onReady, questions = [], voiceError = '' }) {
  const videoRef  = useRef(null);
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);

  const [step, setStep]     = useState('intro');   // intro | checking | ready | error
  const [errMsg, setErrMsg] = useState('');
  const [checks, setChecks] = useState({
    browser:     null,   // null=pending, true=pass, false=fail
    camera:      null,
    mic:         null,
    stream:      null,
    screenshare: null,
    lighting:    null,
    face:        null,
  });
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [countdown, setCountdown]       = useState(null); // 3-2-1 before starting

  // Load face-api models silently
  useEffect(() => {
    faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_PATH)
      .then(() => setModelsLoaded(true))
      .catch(() => setModelsLoaded(false));
  }, []);

  const setCheck = (key, value) =>
    setChecks(prev => ({ ...prev, [key]: value }));

  // ── Run all checks ──────────────────────────────────────────────────────────
  const runChecks = async () => {
    setStep('checking');
    setErrMsg('');
    setChecks({ browser: null, camera: null, mic: null, stream: null, screenshare: null, lighting: null, face: null });

    // Stop any existing stream
    streamRef.current?.getTracks().forEach(t => t.stop());
    screenStreamRef.current?.getTracks().forEach(t => t.stop());

    // 1. Browser support
    if (!navigator.mediaDevices?.getUserMedia) {
      setCheck('browser', false);
      setErrMsg('Your browser does not support camera access. Please use Chrome or Edge.');
      setStep('error');
      return;
    }
    setCheck('browser', true);
    await delay(300);

    // 2. Get camera + mic
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: true,
      });
      streamRef.current = stream;
    } catch (e) {
      setCheck('camera', false);
      setCheck('mic', false);
      setErrMsg(
        e.name === 'NotAllowedError'
          ? 'Camera and mic access denied. Click the lock/camera icon in your browser address bar → Allow → then click Try Again.'
          : e.name === 'NotFoundError'
          ? 'No camera found. Please connect a webcam and try again.'
          : `Camera error: ${e.message}`
      );
      setStep('error');
      return;
    }

    setCheck('camera', true);
    setCheck('mic', true);
    await delay(200);

    // Get Screen Share (Mandatory)
    let screenStream;
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true
      });
      screenStreamRef.current = screenStream;
      setCheck('screenshare', true);
    } catch {
      setCheck('screenshare', false);
      setErrMsg('Screen sharing access denied or cancelled. Screen sharing is mandatory to proceed.');
      setStep('error');
      return;
    }
    await delay(200);

    // 3. Attach to video element
    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
      await new Promise(res => { video.onloadedmetadata = res; });
      await video.play().catch(() => {});
    }

    // 4. Verify stream is live
    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack || videoTrack.readyState !== 'live') {
      setCheck('stream', false);
      setErrMsg('Camera stream is not active. Try unplugging and reconnecting your camera.');
      setStep('error');
      return;
    }
    setCheck('stream', true);
    await delay(300);

    // 5. Wait for camera to warm up (cold start = dark frame)
    await delay(2000);

    // 6. Lighting check
    let brightness = 0;
    try {
      const c = document.createElement('canvas'); c.width = 160; c.height = 120;
      const ctx = c.getContext('2d'); ctx.drawImage(video, 0, 0, 160, 120);
      const d = ctx.getImageData(0, 0, 160, 120).data;
      for (let i = 0; i < d.length; i += 4) brightness += d[i];
      brightness /= d.length / 4;
    } catch { brightness = 50; }

    const lightingOk = brightness > 18;
    setCheck('lighting', lightingOk);
    await delay(300);

    // 7. Face check
    let faceOk;
    if (modelsLoaded && video) {
      try {
        const det = await faceapi.detectSingleFace(
          video, new faceapi.TinyFaceDetectorOptions({ scoreThreshold: 0.35 })
        );
        faceOk = !!det;
      } catch { faceOk = brightness > 25; }
    } else {
      faceOk = brightness > 25; // fallback
    }
    setCheck('face', faceOk);

    const screenTracks = screenStream.getVideoTracks();
    const screenActive = screenTracks.length > 0 && screenTracks[0].readyState === 'live';

    // Done
    if (!lightingOk) {
      setErrMsg('Lighting is too dark. Move to a brighter area or turn on a light, then try again.');
      setStep('error');
      return;
    }

    if (!faceOk) {
      setErrMsg('Face not detected. Make sure your face is clearly visible and centered in the camera frame, then try again.');
      setStep('error');
      return;
    }

    if (!screenActive) {
      setErrMsg('Screen sharing is not active. Please restart checks.');
      setStep('error');
      return;
    }

    setStep('ready');
  };

  // ── Countdown then call onReady ─────────────────────────────────────────────
  const beginCountdown = () => {
    setCountdown(3);
  };

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      const camStream = streamRef.current;
      const scrStream = screenStreamRef.current;
      // Nullify the refs so the cleanup function doesn't stop the active tracks
      streamRef.current = null;
      screenStreamRef.current = null;
      onReady(camStream, scrStream);
      return;
    }
    const t = setTimeout(() => setCountdown(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, onReady]);

  // ── Cleanup ─────────────────────────────────────────────────────────────────
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    screenStreamRef.current?.getTracks().forEach(t => t.stop());
  }, []);

  // ── COUNTDOWN SCREEN ─────────────────────────────────────────────────────────
  if (countdown !== null) {
    return (
      <div style={{
        position: 'fixed', inset: 0, background: 'rgba(8,8,18,0.92)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', zIndex: 9999,
      }}>
        <style>{`
          @keyframes pop { from { transform: scale(2); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        `}</style>
        <div style={{
          fontSize: countdown > 0 ? 120 : 72,
          fontWeight: 700, color: '#fff', lineHeight: 1,
          animation: 'pop .5s ease-out',
          key: countdown,
        }}>
          {countdown > 0 ? countdown : 'Go!'}
        </div>
        <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 16, marginTop: 20 }}>
          {countdown > 0 ? 'Interview starting...' : 'Good luck!'}
        </p>
      </div>
    );
  }


  return (
    <div style={{ maxWidth: 540, margin: '48px auto', padding: '0 16px 40px' }}>

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: 28 }}>
        <div style={{
          width: 68, height: 68, borderRadius: '50%',
          background: '#E6F1FB',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 14px',
        }}>
          <i className="ti ti-video" style={{ fontSize: 30, color: '#185FA5' }} aria-hidden="true" />
        </div>
        <h2 style={{ fontSize: 22, fontWeight: 500, margin: '0 0 8px', color: 'var(--color-text-primary)' }}>
          Camera setup required
        </h2>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: 0, lineHeight: 1.65 }}>
          This interview requires your camera and mic to be active.
          Your session is monitored for integrity. Nothing is uploaded to any server.
        </p>
      </div>

      {/* Rules box — shown before starting */}
      {step === 'intro' && (
        <div style={{
          background: '#FCEBEB', border: '0.5px solid #F5BABA',
          borderRadius: 10, padding: '14px 16px', marginBottom: 20,
        }}>
          <p style={{ fontSize: 12, fontWeight: 500, color: '#791F1F', margin: '0 0 10px' }}>
            <i className="ti ti-shield-lock" aria-hidden="true" style={{ marginRight: 6 }} />
            Interview rules — read before starting
          </p>
          {[
            'Keep your face clearly visible in the camera at all times',
            'Do not switch browser tabs — every switch is logged',
            'No other people should appear in your camera frame',
            'Do not look away from the screen for extended periods',
            'Violations reduce your integrity score shown in the final report',
          ].map((r, i) => (
            <div key={i} style={{ fontSize: 11, color: '#A32D2D', marginBottom: 5, display: 'flex', gap: 6 }}>
              <i className="ti ti-circle-dot" style={{ marginTop: 1, flexShrink: 0 }} aria-hidden="true" />{r}
            </div>
          ))}
        </div>
      )}

      {/* Video preview */}
      <div style={{
        background: '#0F1117', borderRadius: 14, overflow: 'hidden',
        aspectRatio: '16/9', marginBottom: 16, position: 'relative',
      }}>
        <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={() => {
        videoRef.current?.play().catch(() => {});
      }}
      style={{
        width: '100%', height: '100%',
        objectFit: 'cover',
        transform: 'scaleX(-1)',  // mirror effect
      }}
    />

        {step === 'intro' && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <i className="ti ti-camera-off" style={{ fontSize: 40, color: 'rgba(255,255,255,0.25)' }} aria-hidden="true" />
            <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 13 }}>Camera preview will appear here</span>
          </div>
        )}

        {step === 'ready' && (
          <div style={{ position: 'absolute', top: 10, left: 10, background: 'rgba(15,110,86,0.85)', color: '#fff', fontSize: 11, padding: '3px 10px', borderRadius: 6, fontWeight: 500 }}>
            <i className="ti ti-circle-check" aria-hidden="true" style={{ marginRight: 4 }} />All checks passed
          </div>
        )}

        {step === 'checking' && (
          <div style={{ position: 'absolute', bottom: 10, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 11, padding: '5px 14px', borderRadius: 99 }}>
            <i className="ti ti-loader" aria-hidden="true" style={{ marginRight: 6 }} />Running checks...
          </div>
        )}
      </div>

      {/* Checklist */}
      {step !== 'intro' && (
        <div style={{
          background: 'var(--color-background-primary)',
          border: '0.5px solid var(--color-border-tertiary)',
          borderRadius: 10, padding: '4px 16px', marginBottom: 16,
        }}>
          <CheckRow label="Browser support"    desc="getUserMedia API available"     status={checks.browser  === null ? 'pending' : checks.browser  ? 'pass' : 'fail'} />
          <CheckRow label="Camera access"      desc="Permission granted for video"   status={checks.camera   === null ? 'pending' : checks.camera   ? 'pass' : 'fail'} />
          <CheckRow label="Microphone access"  desc="Permission granted for audio"   status={checks.mic      === null ? 'pending' : checks.mic      ? 'pass' : 'fail'} />
          <CheckRow label="Stream active"      desc="Camera feed is live"            status={checks.stream   === null ? 'pending' : checks.stream   ? 'pass' : 'fail'} />
          <CheckRow label="Screen sharing"     desc="Screen sharing is active"       status={checks.screenshare === null ? 'pending' : checks.screenshare ? 'pass' : 'fail'} />
          <CheckRow label="Lighting"           desc="Sufficient light detected"      status={checks.lighting === null ? 'pending' : checks.lighting ? 'pass' : 'fail'} />
          <CheckRow label="Face detected"      desc="Your face is visible in frame"  status={checks.face     === null ? 'pending' : checks.face     ? 'pass' : 'fail'} />
        </div>
      )}

      {/* Error message */}
      {errMsg && (
        <div style={{
          background: '#FCEBEB', border: '0.5px solid #F5BABA',
          borderRadius: 10, padding: '12px 16px', marginBottom: 16,
          fontSize: 13, color: '#791F1F', lineHeight: 1.6,
          display: 'flex', gap: 10,
        }}>
          <i className="ti ti-alert-circle" style={{ fontSize: 18, flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          {errMsg}
        </div>
      )}

      {/* CTA buttons */}
      {step === 'intro' && (
        <button onClick={runChecks} style={btnStyle('#378ADD')}>
          <i className="ti ti-camera" aria-hidden="true" style={{ marginRight: 6 }} />
          Allow camera & run setup checks
        </button>
      )}

      {step === 'checking' && (
        <div style={{ textAlign: 'center', padding: '12px 0', fontSize: 13, color: 'var(--color-text-secondary)' }}>
          <i className="ti ti-loader" aria-hidden="true" style={{ marginRight: 6 }} />
          Running checks... please wait
        </div>
      )}

      {questions.length === 0 && step !== 'intro' && (
        <div style={{
          background: '#FCEBEB', border: '0.5px solid #F5BABA',
          borderRadius: 10, padding: '12px 16px', marginBottom: 16,
          fontSize: 13, color: '#791F1F', textAlign: 'center'
        }}>
          <i className="ti ti-alert-circle" aria-hidden="true" style={{ marginRight: 6 }}/>
          {voiceError || "Loading interview questions from backend... Please wait."}
        </div>
      )}

      {step === 'ready' && (
        <button 
          onClick={beginCountdown} 
          disabled={questions.length === 0}
          style={btnStyle(questions.length > 0 ? '#1D9E75' : '#ccc', questions.length > 0 ? 'pointer' : 'not-allowed')}
        >
          <i className="ti ti-player-play" aria-hidden="true" style={{ marginRight: 6 }} />
          {questions.length > 0 ? 'All checks passed — start interview' : 'Waiting for questions...'}
        </button>
      )}

      {step === 'error' && (
        <button onClick={runChecks} style={btnStyle('#EF9F27')}>
          <i className="ti ti-refresh" aria-hidden="true" style={{ marginRight: 6 }} />
          Fix issues & try again
        </button>
      )}

      <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--color-text-tertiary)', marginTop: 12 }}>
        <i className="ti ti-lock" aria-hidden="true" style={{ marginRight: 4 }} />
        Your camera feed stays in your browser — nothing is uploaded or stored remotely
      </p>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const delay = ms => new Promise(res => setTimeout(res, ms));

const btnStyle = (bg, cursor = 'pointer') => ({
  width: '100%', background: bg, color: '#fff', border: 'none',
  padding: '13px 0', borderRadius: 10, fontSize: 14, fontWeight: 500,
  cursor, display: 'flex', alignItems: 'center', justifyContent: 'center',
});
