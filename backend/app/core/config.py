from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Every tunable the proctoring pipeline uses, in one place.

    Nothing here is hardcoded at a call site: thresholds, model paths, sampling
    rate and risk weights are all read from the environment so a deployment can
    be retuned without a code change. Defaults are chosen to be conservative —
    a detector that fires too readily produces noise a teacher has to wade
    through, which is worse than one that occasionally misses.
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "AI Proctoring System API"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"
    CORS_ORIGINS: list[str] = ["http://localhost:3000"]

    # --- Supabase -----------------------------------------------------
    # The service-role key is what lets the backend write proctoring events for
    # a student without holding their session. It is server-side only and must
    # never be exposed to the browser.
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_ANON_KEY: str = ""

    # --- Frame sampling -----------------------------------------------
    # The browser samples at this rate; the backend enforces it as a ceiling so
    # a modified client cannot flood the pipeline.
    PROCTORING_FPS: int = 5

    # Working width for FACE analysis. MediaPipe locates a face that fills much
    # of the frame comfortably at this size, and it runs on every frame, so
    # this is the resolution that dominates CPU cost.
    FRAME_MAX_WIDTH: int = 640

    # Working width for OBJECT detection, which runs less often and needs the
    # detail. A hand-held phone is perhaps 40x80 px in a 640-wide frame - small
    # enough that yolov8n scores it around 0.2, and downscaling further is what
    # made it undetectable. Measured on a phone-sized object: 0.18 at 640px
    # versus 0.29 at 960px, and roughly double that for a partially occluded
    # one. Raise for accuracy, lower for CPU.
    # No larger than YOLO_IMAGE_SIZE is worth sending: the frame is letterboxed
    # down to that anyway, so the extra pixels cost a decode and a resize and
    # buy nothing. 640 leaves a little headroom above 512 for aspect ratios.
    OBJECT_FRAME_MAX_WIDTH: int = 640

    MAX_FRAME_BYTES: int = 3_000_000

    # --- MediaPipe ----------------------------------------------------
    # mediapipe 1.x dropped the legacy mp.solutions API, so the Tasks API is
    # used and it needs a model file on disk. Downloaded once; see
    # AI_PROCTORING.md. Face analysis reports itself unavailable if absent
    # rather than silently reporting "no face".
    MEDIAPIPE_FACE_MODEL_PATH: str = "models/face_landmarker.task"
    FACE_MIN_DETECTION_CONFIDENCE: float = 0.5
    FACE_MIN_TRACKING_CONFIDENCE: float = 0.5

    # --- Head pose ----------------------------------------------------
    # Angles are measured RELATIVE TO A CALIBRATED NEUTRAL, not to zero. A
    # laptop camera sits below eye level, so a student looking straight at the
    # screen has a real pitch of -15 to -25 degrees; comparing that against
    # zero is what produced a permanent "looking away" state.
    #
    # Two thresholds per axis, deliberately. Crossing LIMIT starts the
    # condition; it only clears once back inside RECOVER. Without that gap,
    # landmark noise around a single threshold makes the state flap on and off
    # several times a second.
    HEAD_YAW_LIMIT_DEGREES: float = 32.0
    HEAD_YAW_RECOVER_DEGREES: float = 22.0
    HEAD_PITCH_LIMIT_DEGREES: float = 28.0
    HEAD_PITCH_RECOVER_DEGREES: float = 19.0

    # Median window over recent frames. Odd, and small enough not to add
    # noticeable lag at 5fps. A median rejects a single wild frame outright,
    # which a mean would only dilute.
    HEAD_POSE_SMOOTHING_FRAMES: int = 5

    # Calibration: frames collected while the student is asked to look at the
    # screen, used as the neutral baseline for the rest of the exam.
    CALIBRATION_MIN_FRAMES: int = 12
    CALIBRATION_MAX_FRAMES: int = 45
    # A student who moved throughout calibration gives a useless baseline.
    # Beyond this spread the sample is rejected and calibration restarts.
    CALIBRATION_MAX_SPREAD_DEGREES: float = 12.0
    # Absolute sanity bound: a "neutral" this far off is a bad sample, not a
    # seating position, and must not licence a 40-degree turn as normal.
    CALIBRATION_MAX_OFFSET_DEGREES: float = 30.0
    # Calibration may only be requested within this long of the socket opening.
    # Without a window, a modified client could re-baseline mid-exam and make
    # whatever direction it was facing the new "forward".
    CALIBRATION_WINDOW_SECONDS: float = 90.0

    # --- YOLO ---------------------------------------------------------
    # Downloaded on first use by ultralytics if absent.
    #
    # yolo11n, NOT yolov8n. Measured on the exact frame from the bug report (a
    # student holding a phone at webcam distance), at imgsz=512 on CPU:
    #
    #     yolov8n   132 ms   phone 0.257   person 0.885
    #     yolo11n    84 ms   phone 0.359   person 0.887
    #     yolo11s   171 ms   phone 0.584   person 0.903
    #
    # yolo11n is both faster and more sensitive to the small objects that were
    # being missed, so it is strictly the better default. yolo11s sees phones
    # best of all and is the right choice on a GPU or a machine with CPU to
    # spare - set YOLO_MODEL_PATH=yolo11s.pt to use it, nothing else changes.
    YOLO_MODEL_PATH: str = "yolo11n.pt"

    # The floor passed to the model itself. Everything below this is discarded
    # before the per-class thresholds are applied, so it must sit BELOW the
    # lowest of them - at 0.50 it silently vetoed every phone threshold above
    # it, which is why a clearly visible phone was never reported.
    YOLO_CONFIDENCE_THRESHOLD: float = 0.15
    # NMS overlap. A phone held against a hand or torso overlaps the person
    # box; too low a value suppresses it as a duplicate.
    YOLO_IOU_THRESHOLD: float = 0.45
    # Inference resolution.
    #
    # 960 was chosen on the assumption that bigger is better for small objects.
    # Measured, it is the opposite: on the same phone frame yolov8n scored
    # 0.34 at 640, 0.257 at 512, and NOTHING AT ALL at 960. A webcam frame
    # upscaled past its true detail gives the model no extra information while
    # moving objects out of the scale band its anchors were trained on - and
    # 960 cost 232 ms/frame against 84 ms at 512.
    #
    # 512 is the measured sweet spot: ~12 fps of headroom on one CPU core, and
    # better small-object recall than 960 gave.
    YOLO_IMAGE_SIZE: int = 512
    YOLO_DEVICE: str = "cpu"
    YOLO_MAX_DETECTIONS: int = 50

    # Per-class floors. These are what a detection must reach to be REPORTED;
    # reaching one is not a violation on its own - the object must then persist
    # across several frames before an event opens, which is what makes a low
    # floor safe. Measured range for a hand-held phone on yolov8n at 960px is
    # roughly 0.25-0.60, so 0.70 was unreachable.
    PHONE_CONFIDENCE_THRESHOLD: float = 0.28
    # COCO's `remote` is aliased to cell_phone because a phone held in the hand
    # is often classed as one. The alias is useful and dangerous in equal
    # measure: notepads, diaries, calculators and actual remotes are all small
    # handheld rectangles. A real "cell phone" class hit is the model naming
    # the object; a "remote" hit is an inference on our side, so it has to be
    # much more confident before it is allowed to accuse anyone.
    REMOTE_AS_PHONE_CONFIDENCE_THRESHOLD: float = 0.65
    # Two boxes overlapping by at least this much are treated as one object,
    # and the lower-confidence phone is dropped in favour of the stronger
    # classification. Deliberately not 0.5: a notepad box and a book box over
    # the same notepad do not align perfectly.
    PHONE_OVERLAP_SUPPRESSION_IOU: float = 0.40
    BOOK_CONFIDENCE_THRESHOLD: float = 0.30
    LAPTOP_CONFIDENCE_THRESHOLD: float = 0.35
    # A whole person is large and easy - but only when fully in frame and
    # well lit. That assumption is what made "2 people" read as 1, and
    # sometimes 1 read as 0:
    #
    #   - a fourth person clearly visible in the reference image scores 0.487
    #   - a second person leaning into a webcam frame scores 0.30-0.45
    #   - a backlit or partly cropped student scores below 0.5 routinely
    #
    # Everything in that band was discarded, so the count was silently short.
    # 0.35 admits them. It is safe at this level because a person count is not
    # a violation by itself: MULTIPLE_PERSON_THRESHOLD seconds of persistence
    # and OBJECT_CONFIRMATION_FRAMES separate frames stand between a detection
    # and an event, so a single spurious box changes nothing.
    PERSON_CONFIDENCE_THRESHOLD: float = 0.35

    # Object detection is the expensive half, so it used to run on every
    # second sampled frame. At 84 ms/frame it no longer needs to skip: halving
    # the rate doubled the worst-case latency between a phone appearing and the
    # first frame that could see it, which is the opposite of what a real-time
    # system wants. Raise this only if profiling shows inference is the
    # bottleneck for the number of concurrent exams actually being served.
    YOLO_FRAME_INTERVAL: int = 1

    # Prohibited-object policy. Anything listed here that the model can
    # actually see becomes a reportable object; classes absent from the model
    # are ignored rather than assumed. A setting so an exam that permits a
    # laptop does not need a code change.
    PROHIBITED_OBJECTS: list[str] = ["cell_phone", "book"]

    # --- Violation engine (seconds a condition must persist) ----------
    # Per-test overrides come from test_proctoring_settings; these are the
    # fallbacks when a test has no row.
    LOOKING_AWAY_THRESHOLD: float = 2.5
    FACE_ABSENCE_THRESHOLD: float = 5.0
    OBJECT_PERSISTENCE_THRESHOLD: float = 1.2
    MULTIPLE_PERSON_THRESHOLD: float = 1.5
    # After an event closes, the same kind cannot open another for this long.
    # Without it a phone at the edge of detection produces a stream of events.
    EVENT_COOLDOWN_SECONDS: float = 8.0

    # A condition must also be seen in this many SEPARATE frames, not merely
    # span the duration above. At 2.5fps object detection, one detection
    # followed by a gap can otherwise satisfy a time threshold on its own.
    OBJECT_CONFIRMATION_FRAMES: int = 3
    # A condition already open survives this many consecutive absent frames
    # before it closes. Detection of a small object flickers frame to frame;
    # without this a phone held steadily produces a string of short events.
    OBJECT_RECOVERY_FRAMES: int = 3

    # --- Risk engine (points per event, capped at 100) ----------------
    RISK_PHONE_WEIGHT: float = 25.0
    RISK_MULTIPLE_PERSON_WEIGHT: float = 25.0
    RISK_FACE_ABSENT_WEIGHT: float = 15.0
    RISK_BOOK_WEIGHT: float = 12.0
    RISK_LOOKING_AWAY_WEIGHT: float = 6.0
    RISK_TAB_SWITCH_WEIGHT: float = 8.0
    RISK_FULLSCREEN_EXIT_WEIGHT: float = 8.0
    RISK_CAMERA_DISABLED_WEIGHT: float = 20.0
    # Longer events count for more, up to this multiplier.
    RISK_DURATION_BONUS_CAP: float = 2.0

    # --- Rate limiting ------------------------------------------------
    # In-process, per-client-address, fixed window. Guards the expensive
    # endpoints (report generation, PDF rendering) against a retry storm. Not a
    # substitute for a real limiter at the edge — see app/core/rate_limit.py.
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_REQUESTS: int = 60
    RATE_LIMIT_WINDOW_SECONDS: float = 60.0

    # --- Evidence -----------------------------------------------------
    # A frame is kept ONLY at the moment a violation is confirmed. Storing one
    # per frame would be 5 images a second per student and would make this a
    # video recorder, which it is deliberately not.
    EVIDENCE_CAPTURE_ENABLED: bool = True
    EVIDENCE_BUCKET: str = "proctoring-evidence"
    EVIDENCE_IMAGE_QUALITY: int = 80
    EVIDENCE_IMAGE_MAX_WIDTH: int = 800
    # A long-running violation may capture again after this long, up to the cap.
    EVIDENCE_CAPTURE_COOLDOWN_SECONDS: float = 20.0
    EVIDENCE_MAX_PER_EVENT: int = 3
    # Hard ceiling per attempt, so a pathological session cannot fill storage.
    EVIDENCE_MAX_PER_ATTEMPT: int = 60
    # Draws detection boxes onto the stored image. Off by default: the frame a
    # teacher reviews should be what the camera saw, not the model opinion
    # drawn over it.
    EVIDENCE_ANNOTATE: bool = False

    # --- Debug --------------------------------------------------------
    # Logs per-frame pose angles and every detection with its confidence,
    # including ones below the reporting floor. Verbose by design; for
    # diagnosing a miss on real hardware, never for production.
    PROCTORING_DEBUG: bool = False

    # --- Gemini -------------------------------------------------------
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"
    GEMINI_TIMEOUT_SECONDS: float = 30.0

    @property
    def supabase_configured(self) -> bool:
        return bool(self.SUPABASE_URL and self.SUPABASE_SERVICE_ROLE_KEY)

    @property
    def gemini_configured(self) -> bool:
        return bool(self.GEMINI_API_KEY)


settings = Settings()
