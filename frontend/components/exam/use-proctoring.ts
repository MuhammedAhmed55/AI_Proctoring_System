"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import {
  ProctoringSocket,
  captureFrame,
  type AnalysisFrame,
  type CalibrationState,
  type ProctoringConnectionState,
  type ProctoringViolation,
} from "@/lib/proctoring-websocket";

export interface ProctoringState {
  connection: ProctoringConnectionState;
  analysis: AnalysisFrame | null;
  violations: ProctoringViolation[];
  /** Which backend detectors actually loaded, reported at connect. */
  detectors: Record<string, boolean>;
  /** Baseline head position. Until READY, looking-away is measured from zero. */
  calibration: CalibrationState;
  calibrationSamples: number;
  error: string | null;
}

/**
 * Owns the proctoring connection and the frame sampling loop for one attempt.
 *
 * Sampling is driven by setTimeout at the rate the SERVER asks for, not
 * requestAnimationFrame: rAF stops in a background tab, which is exactly when
 * invigilation matters most.
 */
export function useProctoring({
  attemptId,
  stream,
  enabled,
}: {
  attemptId: string;
  stream: MediaStream | null;
  /** False when this test has camera proctoring switched off. */
  enabled: boolean;
}): ProctoringState & { videoRef: React.RefObject<HTMLVideoElement | null> } {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const socketRef = useRef<ProctoringSocket | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stoppedRef = useRef(false);

  const [connection, setConnection] = useState<ProctoringConnectionState>("idle");
  const [analysis, setAnalysis] = useState<AnalysisFrame | null>(null);
  const [violations, setViolations] = useState<ProctoringViolation[]>([]);
  const [detectors, setDetectors] = useState<Record<string, boolean>>({});
  const [calibration, setCalibration] = useState<CalibrationState>("PENDING");
  const [calibrationSamples, setCalibrationSamples] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const getToken = useCallback(async () => {
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!enabled || !stream || !attemptId) return;

    stoppedRef.current = false;
    // 127.0.0.1, not localhost, and the difference is not cosmetic.
    //
    // On Windows (and any dual-stack host) "localhost" resolves to ::1 before
    // 127.0.0.1. uvicorn binds IPv4 only by default, so the IPv6 attempt goes
    // nowhere. fetch() survives this because it falls back to the next address
    // — which is why the backend looks reachable over HTTP — but WebSocket has
    // no such fallback: it sits in CONNECTING until the OS gives up, which can
    // be the whole exam. Measured in Chrome against this backend:
    //   ws://localhost:8000  -> still CONNECTING after 5s
    //   ws://127.0.0.1:8000  -> open immediately
    // The symptom is a proctored exam that records nothing while the panel
    // reads "Connecting…" from start to finish.
    const base = process.env.NEXT_PUBLIC_PROCTORING_WS_URL ?? "ws://127.0.0.1:8000";
    const socket = new ProctoringSocket(
      `${base}/ws/proctoring/${attemptId}`,
      getToken,
      {
        onState: setConnection,
        onReady: ({ detectors: available }) => {
          setDetectors(available);
          setError(null);
          // Measure the neutral head position before judging anything against
          // it. The server only accepts this near the start of a session, so
          // it is asked for the moment the socket is usable rather than at
          // some later point the student controls.
          if (available.face_analysis !== false) socket.startCalibration();
        },
        onAnalysis: (frame) => {
          setAnalysis(frame);
          setCalibration(frame.calibration);
          setCalibrationSamples(frame.calibration_samples);
          // The server stops feeding the baseline once it has one; telling it
          // so releases the frames for normal analysis.
          if (frame.calibration === "READY" || frame.calibration === "FAILED") {
            socket.stopCalibration();
          }
        },
        onCalibration: ({ state }) => setCalibration(state),
        onViolation: (violation) =>
          // Newest first, and capped: an exam is not a log viewer, and an
          // unbounded list would grow all session.
          setViolations((prev) => [violation, ...prev].slice(0, 50)),
        onError: setError,
      },
    );
    socketRef.current = socket;
    void socket.connect();

    const canvas = document.createElement("canvas");
    canvasRef.current = canvas;

    // Self-rescheduling rather than setInterval: if a capture takes longer
    // than the interval, intervals would stack up and queue stale frames.
    const tick = async () => {
      if (stoppedRef.current) return;
      const video = videoRef.current;
      if (video && socket.isOpen) {
        try {
          const frame = await captureFrame(video, canvas);
          if (frame) socket.sendFrame(frame);
        } catch {
          // A single dropped frame is not worth surfacing to a student.
        }
      }
      if (!stoppedRef.current) {
        timerRef.current = setTimeout(tick, 1000 / Math.max(1, socket.sampleFps));
      }
    };
    timerRef.current = setTimeout(tick, 1000);

    return () => {
      stoppedRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      socket.close();
      socketRef.current = null;
    };
  }, [attemptId, stream, enabled, getToken]);

  // Keep the hidden sampling video wired to the stream.
  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  return {
    connection,
    analysis,
    violations,
    detectors,
    calibration,
    calibrationSamples,
    error,
    videoRef,
  };
}
