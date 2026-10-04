/**
 * WebSocket client for the proctoring pipeline.
 *
 * One persistent connection per attempt, opened when the exam starts and
 * closed when it ends — not a request per frame.
 *
 * This client only ever SENDS frames. It has no vocabulary for reporting a
 * violation, by design: the backend pipeline is the source of truth, so a
 * modified frontend can at most withhold frames, which shows up as an absent
 * face rather than a clean exam.
 */

export type ProctoringConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "closed"
  | "unauthorised";

export type CalibrationState = "PENDING" | "COLLECTING" | "READY" | "FAILED";

export interface AnalysisFrame {
  face_detected: boolean;
  looking_away: boolean;
  direction: string;
  person_count: number;
  objects: { label: string; confidence: number; bbox: number[] }[];
  /** False when a model could not run — the UI must not read that as "clear". */
  face_available: boolean;
  objects_available: boolean;
  frame_index: number;
  /** Baseline head position. Until READY, angles are measured against zero. */
  calibration: CalibrationState;
  calibration_samples: number;
  /** Present only when the server runs with PROCTORING_DEBUG on. */
  debug?: Record<string, unknown>;
}

export interface ProctoringViolation {
  type: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  confidence: number | null;
  duration_seconds: number | null;
  /** "opened" the moment it is confirmed; "closed" once it ends and is stored. */
  state: "opened" | "closed";
  timestamp: number;
}

export interface ProctoringHandlers {
  onState?: (state: ProctoringConnectionState) => void;
  onReady?: (info: { fps: number; detectors: Record<string, boolean> }) => void;
  onAnalysis?: (frame: AnalysisFrame) => void;
  onViolation?: (violation: ProctoringViolation) => void;
  onCalibration?: (info: { state: CalibrationState; accepted: boolean }) => void;
  onError?: (message: string) => void;
}

// Backoff between reconnection attempts, in ms. Deliberately quick at first —
// a dropped frame or two matters less than a long unmonitored gap.
const RETRY_DELAYS = [1000, 2000, 4000, 8000, 15000];

/**
 * How long a socket may sit in CONNECTING before we give up on it.
 *
 * A refused connection fails fast and reconnects on its own. A connection to a
 * host that accepts the packet and never answers does not fail at all — it
 * stays in CONNECTING until the OS times out, which on Windows is over a
 * minute and in practice meant an entire exam proctored by a socket that never
 * opened, with the panel showing "Connecting…" the whole way through and no
 * retry ever scheduled, because onclose never fired.
 *
 * Eight seconds is far longer than a healthy local or LAN handshake needs, and
 * short enough that the retry loop starts doing its job while the exam still
 * has most of its time left.
 */
const CONNECT_TIMEOUT_MS = 8000;

export class ProctoringSocket {
  private socket: WebSocket | null = null;
  private retries = 0;
  private closedByUs = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  /** Cleared the moment the handshake completes, or the socket is discarded. */
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private fps = 5;
  /**
   * Incremented by close() and by each connect(). An async connect() that was
   * superseded while it awaited the token compares this against the value it
   * captured and abandons itself.
   *
   * Without it there is a live race: connect() awaits getToken(), the caller
   * unmounts and calls close(), and the suspended connect() then resumes and
   * opens a socket that nothing holds a reference to and nothing will ever
   * close. React re-runs the owning effect on a StrictMode remount and
   * whenever the stream or the enabled flag changes, so the window is hit in
   * normal use — each time leaking an authenticated proctoring session on the
   * server for the rest of the exam.
   */
  private epoch = 0;

  constructor(
    private readonly url: string,
    private readonly getToken: () => Promise<string | null>,
    private readonly handlers: ProctoringHandlers = {},
  ) {}

  /** Frames per second the server asked for; known only after "ready". */
  get sampleFps(): number {
    return this.fps;
  }

  get isOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  async connect(): Promise<void> {
    this.closedByUs = false;
    // A second connect() supersedes the first, and any socket still held is
    // abandoned rather than left running alongside the new one.
    const generation = ++this.epoch;
    this.discardSocket();
    this.handlers.onState?.(this.retries === 0 ? "connecting" : "reconnecting");

    const token = await this.getToken();
    // Everything from here is the other side of an await: close() or another
    // connect() may have happened in between, and opening a socket now would
    // orphan it.
    if (generation !== this.epoch || this.closedByUs) return;

    if (!token) {
      // Without a session there is nothing to authorise; retrying would just
      // fail identically.
      this.handlers.onState?.("unauthorised");
      this.handlers.onError?.("Your session has expired. Refresh and sign in again.");
      return;
    }

    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch {
      this.scheduleRetry();
      return;
    }
    socket.binaryType = "arraybuffer";
    this.socket = socket;

    /** True only while this socket is still the one the instance owns. */
    const current = () => this.socket === socket && generation === this.epoch;

    // A handshake that never completes is indistinguishable from a working
    // connection as far as the socket's own events are concerned, so it needs
    // its own clock.
    this.connectTimer = setTimeout(() => {
      if (!current() || socket.readyState === WebSocket.OPEN) return;
      this.handlers.onError?.(
        "The proctoring service did not respond. Retrying — your exam is not affected.",
      );
      this.discardSocket();
      this.scheduleRetry();
    }, CONNECT_TIMEOUT_MS);

    socket.onopen = () => {
      this.clearConnectTimer();
      // The token goes in the first message rather than the URL: URLs end up
      // in server logs and browser history, access tokens should not.
      socket.send(JSON.stringify({ token }));
    };

    socket.onmessage = (event) => {
      // A superseded socket must not keep driving the UI: its analysis frames
      // describe a session the component has already moved on from.
      if (!current()) return;
      if (typeof event.data !== "string") return;
      let message: { type?: string; data?: unknown };
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      switch (message.type) {
        case "ready": {
          const data = message.data as { fps?: number; detectors?: Record<string, boolean> };
          this.retries = 0;
          this.fps = data?.fps ?? this.fps;
          this.handlers.onState?.("connected");
          this.handlers.onReady?.({
            fps: this.fps,
            detectors: data?.detectors ?? {},
          });
          break;
        }
        case "analysis":
          this.handlers.onAnalysis?.(message.data as AnalysisFrame);
          break;
        case "violation":
          this.handlers.onViolation?.(message.data as ProctoringViolation);
          break;
        case "calibration":
          this.handlers.onCalibration?.(
            message.data as { state: CalibrationState; accepted: boolean },
          );
          break;
        case "error":
          this.handlers.onError?.(
            (message.data as { message?: string })?.message ?? "Proctoring error",
          );
          break;
        default:
          break;
      }
    };

    socket.onclose = (event) => {
      // Only the socket we still own may clear the reference or trigger a
      // retry — otherwise a late close from a discarded socket would null out
      // its replacement and start a second reconnection loop.
      if (!current()) return;
      this.socket = null;
      if (this.closedByUs) {
        this.handlers.onState?.("closed");
        return;
      }
      // 1008 is the server refusing us — retrying cannot help, and hammering a
      // rejected connection would look like an attack.
      if (event.code === 1008) {
        this.handlers.onState?.("unauthorised");
        this.handlers.onError?.(event.reason || "Proctoring session was refused.");
        return;
      }
      this.scheduleRetry();
    };

    socket.onerror = () => {
      // onclose always follows, which is where reconnection is handled.
    };
  }

  private scheduleRetry(): void {
    if (this.closedByUs) return;
    // Replacing the handle without clearing it left the previous timer to fire
    // as well, so two reconnection chains could run at once and each failure
    // would double the number of attempts.
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.handlers.onState?.("reconnecting");
    const delay = RETRY_DELAYS[Math.min(this.retries, RETRY_DELAYS.length - 1)];
    this.retries += 1;
    this.retryTimer = setTimeout(() => void this.connect(), delay);
  }

  /**
   * Detaches and closes whatever socket is currently held.
   *
   * The handlers are cleared first: a close() triggers onclose, and a socket
   * being deliberately discarded must not be allowed to report a state change
   * or schedule a reconnection on its way out.
   */
  private discardSocket(): void {
    this.clearConnectTimer();
    const socket = this.socket;
    if (!socket) return;
    this.socket = null;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
    try {
      socket.close(1000, "superseded");
    } catch {
      // Already closing or closed.
    }
  }

  /**
   * Ask the server to measure this student's neutral head position.
   *
   * The client cannot compute or supply the baseline — it only asks for one to
   * be taken, and the server refuses outside a window near the start of the
   * session. Otherwise a modified client could re-baseline mid-exam and make
   * whatever direction it was facing the new "forward".
   */
  startCalibration(): void {
    this.sendControl({ type: "calibrate_start" });
  }

  stopCalibration(): void {
    this.sendControl({ type: "calibrate_stop" });
  }

  private sendControl(message: Record<string, unknown>): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify(message));
  }

  /** Send one encoded frame. Dropped silently while the socket is down. */
  sendFrame(blob: ArrayBuffer): void {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    // Never queue: a backlog of stale frames is worse than a gap, because the
    // analysis would describe a moment that has passed.
    if (this.socket.bufferedAmount > 2_000_000) return;
    this.socket.send(blob);
  }

  private clearConnectTimer(): void {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = null;
  }

  close(): void {
    this.closedByUs = true;
    this.clearConnectTimer();
    // Bumping the epoch is what makes this safe against a connect() currently
    // suspended on its token fetch: when it resumes it sees a newer epoch and
    // returns without opening anything.
    this.epoch += 1;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      try {
        socket.close(1000, "exam ended");
      } catch {
        // Already gone.
      }
    }
    this.handlers.onState?.("closed");
  }
}

/**
 * Grabs one frame from a video element as encoded bytes.
 *
 * RESOLUTION AND QUALITY MATTER HERE, more than they look like they should.
 * A hand-held phone occupies a few dozen pixels, and both of the previous
 * defaults were working against detecting it:
 *
 *   - 640px capped the frame below what small-object detection needs. Measured
 *     on a phone-sized object, confidence rose from 0.18 at 640px to 0.29 at
 *     960px, and roughly doubled for a partially occluded one.
 *   - JPEG quality 0.6 destroys exactly the fine edge detail the detector
 *     keys on, before the frame is ever transmitted.
 *
 * 960px at quality 0.82 is around 90KB — a few times the old size, but this is
 * five frames a second on a local network, not a video upload, and it is the
 * difference between phone detection working and not.
 */
export async function captureFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxWidth = 960,
  quality = 0.82,
): Promise<ArrayBuffer | null> {
  if (!video.videoWidth || !video.videoHeight) return null;

  // Only ever shrinks. Upscaling a 640px webcam feed to 960 would add bytes
  // and invent no detail.
  const scale = Math.min(1, maxWidth / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);

  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  return blob ? await blob.arrayBuffer() : null;
}

/**
 * Camera constraints for proctoring.
 *
 * `{ video: true }` lets the browser pick, and browsers commonly pick 640x480.
 * Asking for 1280x720 costs nothing when the camera cannot provide it —
 * `ideal` degrades rather than failing — and is what gives object detection
 * something to work with.
 */
export const PROCTORING_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 15, max: 30 },
  facingMode: "user",
};
