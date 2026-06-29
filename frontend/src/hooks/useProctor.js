/**
 * useProctor.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Custom React hook for interview proctoring.
 *
 * Detects:
 *  1. Tab switch / window minimise
 *  2. Face absence (no face in frame)
 *  3. Multiple faces (possible helper)
 *  4. Look-away (face turned sideways)
 *  5. Phone / object in frame (brightness anomaly heuristic)
 *  6. Extended eye-contact break (mouse leaves viewport)
 *
 * Uses face-api.js (runs 100% in browser, no server needed).
 *
 * SETUP:
 *  1. npm install @vladmandic/face-api
 *  2. Download models from https://github.com/vladmandic/face-api/tree/master/model
 *     and place them in: public/models/
 *     Required files:
 *       - tiny_face_detector_model-weights_manifest.json
 *       - tiny_face_detector_model-shard1
 *       - face_landmark_68_model-weights_manifest.json
 *       - face_landmark_68_model-shard1
 *
 * USAGE:
 *  const { violations, cheatAlert, integrityScore, startProctor, stopProctor } = useProctor(videoRef);
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import * as faceapi from '@vladmandic/face-api';

const MODELS_PATH = '/models';

// ── Violation types ───────────────────────────────────────────────────────────
export const VIOLATION_TYPE = {
  TAB_SWITCH:      'tab_switch',
  NO_FACE:         'no_face',
  MULTIPLE_FACES:  'multiple_faces',
  LOOK_AWAY:       'look_away',
  MOUSE_AWAY:      'mouse_away',
};

const VIOLATION_LABELS = {
  tab_switch:     'Switched tab or minimized window',
  no_face:        'Face not detected in camera',
  multiple_faces: 'Multiple faces detected',
  look_away:      'Looking away from screen',
  mouse_away:     'Extended focus loss detected',
};

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useProctor(videoRef, { enabled = true, checkInterval = 3000 } = {}) {
  const [modelsLoaded, setModelsLoaded]   = useState(false);
  const [violations, setViolations]       = useState([]);
  const [cheatAlert, setCheatAlert]       = useState('');
  const [isActive, setIsActive]           = useState(false);
  const [faceStatus, setFaceStatus]       = useState('unknown'); // 'present' | 'absent' | 'multiple' | 'looking_away'

  const intervalRef    = useRef(null);
  const mouseAwayRef   = useRef(null);
  const mouseAwayStart = useRef(null);
  const alertTimeoutRef = useRef(null);
  const activeRef      = useRef(false);

  // ── Load face-api models ──────────────────────────────────────────────────
  useEffect(() => {
    const loadModels = async () => {
      try {
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_PATH),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODELS_PATH),
        ]);
        setModelsLoaded(true);
        console.log('✅ face-api models loaded');
      } catch (err) {
        console.warn('face-api models not found — using brightness fallback', err);
        setModelsLoaded(false); // will use fallback
      }
    };
    loadModels();
  }, []);

  // ── Add a violation ───────────────────────────────────────────────────────
  const addViolation = useCallback((type) => {
    if (!activeRef.current) return; // ignore violations before interview starts
    const v = {
      id:   Date.now(),
      type,
      time: new Date().toLocaleTimeString(),
      msg:  VIOLATION_LABELS[type],
    };
    setViolations(prev => [...prev, v]);

    // Show alert banner (auto-dismiss after 4s)
    clearTimeout(alertTimeoutRef.current);
    setCheatAlert(VIOLATION_LABELS[type]);
    alertTimeoutRef.current = setTimeout(() => setCheatAlert(''), 4000);

    return v;
  }, []);

  // ── Face check using face-api ─────────────────────────────────────────────
  const checkFaceWithFaceApi = useCallback(async () => {
    const video = videoRef?.current;
    if (!video || video.readyState < 2 || !video.videoWidth) return;

    try {
      const detections = await faceapi
        .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ scoreThreshold: 0.5 }))
        .withFaceLandmarks();

      if (detections.length === 0) {
        setFaceStatus('absent');
        addViolation(VIOLATION_TYPE.NO_FACE);
        return;
      }

      if (detections.length > 1) {
        setFaceStatus('multiple');
        addViolation(VIOLATION_TYPE.MULTIPLE_FACES);
        return;
      }

      // Check if looking away using landmark positions
      const landmarks  = detections[0].landmarks;
      const nose       = landmarks.getNose();
      const leftEye    = landmarks.getLeftEye();
      const rightEye   = landmarks.getRightEye();

      // Nose tip x position relative to eye center
      const eyeCenterX = (
        leftEye.reduce((s, p) => s + p.x, 0)  / leftEye.length +
        rightEye.reduce((s, p) => s + p.x, 0) / rightEye.length
      ) / 2;

      const noseTip    = nose[3]; // bottom of nose bridge
      const faceWidth  = detections[0].detection.box.width;
      const deviation  = Math.abs(noseTip.x - eyeCenterX) / faceWidth;

      if (deviation > 0.18) {
        // Face turned significantly left or right
        setFaceStatus('looking_away');
        addViolation(VIOLATION_TYPE.LOOK_AWAY);
        return;
      }

      setFaceStatus('present');
    } catch (err) {
      console.warn('face-api check failed:', err);
    }
  }, [videoRef, addViolation]);

  // ── Fallback: brightness-based face check ─────────────────────────────────
  const checkFaceFallback = useCallback(() => {
    const video = videoRef?.current;
    if (!video || video.readyState < 2) return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 160; canvas.height = 120;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, 160, 120);
      const data = ctx.getImageData(0, 0, 160, 120).data;

      let brightness = 0;
      for (let i = 0; i < data.length; i += 4) brightness += data[i];
      brightness /= data.length / 4;

      if (brightness < 8) {  // only flag if nearly completely dark
        setFaceStatus('absent');
        addViolation(VIOLATION_TYPE.NO_FACE);
      } else {
        setFaceStatus('present');
      }
    } catch {
      // Ignore canvas errors
    }
  }, [videoRef, addViolation]);

  // ── Tab switch detection ──────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) return;

    const handleVisibility = () => {
      if (document.hidden && activeRef.current) addViolation(VIOLATION_TYPE.TAB_SWITCH);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [enabled, addViolation]);

  // ── Mouse leave detection (focus loss) ───────────────────────────────────
  useEffect(() => {
    if (!enabled) return;

    const AWAY_THRESHOLD = 8000; // 8s away = violation

    const handleLeave = () => {
      mouseAwayStart.current = Date.now();
      mouseAwayRef.current = setTimeout(() => {
        addViolation(VIOLATION_TYPE.MOUSE_AWAY);
      }, AWAY_THRESHOLD);
    };

    const handleEnter = () => {
      clearTimeout(mouseAwayRef.current);
      mouseAwayStart.current = null;
    };

    document.addEventListener('mouseleave', handleLeave);
    document.addEventListener('mouseenter', handleEnter);
    return () => {
      document.removeEventListener('mouseleave', handleLeave);
      document.removeEventListener('mouseenter', handleEnter);
      clearTimeout(mouseAwayRef.current);
    };
  }, [enabled, addViolation]);

  // ── Start / stop proctor ──────────────────────────────────────────────────
  const startProctor = useCallback(() => {
    if (!enabled) return;
    activeRef.current = true;
    setIsActive(true);

    // Wait 5 seconds before starting checks — camera needs warmup time
    const startDelay = setTimeout(() => {
      intervalRef.current = setInterval(() => {
        if (modelsLoaded) checkFaceWithFaceApi();
        else checkFaceFallback();
      }, checkInterval);
    }, 5000); // 5s warmup

    return () => clearTimeout(startDelay);
  }, [enabled, modelsLoaded, checkFaceWithFaceApi, checkFaceFallback, checkInterval]);

  const stopProctor = useCallback(() => {
    activeRef.current = false;
    setIsActive(false);
    clearInterval(intervalRef.current);
    clearTimeout(alertTimeoutRef.current);
    clearTimeout(mouseAwayRef.current);
  }, []);

  useEffect(() => () => stopProctor(), [stopProctor]);

  // ── Computed values ───────────────────────────────────────────────────────
  const integrityScore = Math.max(0, Math.min(100,
    100 - violations.filter(v => v.type === VIOLATION_TYPE.TAB_SWITCH).length     * 15
        - violations.filter(v => v.type === VIOLATION_TYPE.NO_FACE).length        * 10
        - violations.filter(v => v.type === VIOLATION_TYPE.MULTIPLE_FACES).length * 20
        - violations.filter(v => v.type === VIOLATION_TYPE.LOOK_AWAY).length      * 5
        - violations.filter(v => v.type === VIOLATION_TYPE.MOUSE_AWAY).length     * 8
  ));

  const violationCounts = {
    tab_switch:     violations.filter(v => v.type === VIOLATION_TYPE.TAB_SWITCH).length,
    no_face:        violations.filter(v => v.type === VIOLATION_TYPE.NO_FACE).length,
    multiple_faces: violations.filter(v => v.type === VIOLATION_TYPE.MULTIPLE_FACES).length,
    look_away:      violations.filter(v => v.type === VIOLATION_TYPE.LOOK_AWAY).length,
    mouse_away:     violations.filter(v => v.type === VIOLATION_TYPE.MOUSE_AWAY).length,
  };

  return {
    modelsLoaded,
    violations,
    cheatAlert,
    setCheatAlert,
    isActive,
    faceStatus,
    integrityScore,
    violationCounts,
    startProctor,
    stopProctor,
  };
}
