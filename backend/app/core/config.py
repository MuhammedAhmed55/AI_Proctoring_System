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
    # Frames are downscaled before inference. Larger buys little accuracy for
    # these detectors and costs latency on every frame.
    FRAME_MAX_WIDTH: int = 640
    MAX_FRAME_BYTES: int = 1_500_000

    # --- MediaPipe ----------------------------------------------------
    # mediapipe 1.x dropped the legacy mp.solutions API, so the Tasks API is
    # used and it needs a model file on disk. Downloaded once; see
    # AI_PROCTORING.md. Face analysis reports itself unavailable if absent
    # rather than silently reporting "no face".
    MEDIAPIPE_FACE_MODEL_PATH: str = "models/face_landmarker.task"
    FACE_MIN_DETECTION_CONFIDENCE: float = 0.5
    FACE_MIN_TRACKING_CONFIDENCE: float = 0.5
    # Yaw/pitch beyond these angles counts as looking away for that frame.
    # A frame is only an observation — the violation engine decides if a run of
    # them is an event.
    HEAD_YAW_LIMIT_DEGREES: float = 30.0
    HEAD_PITCH_LIMIT_DEGREES: float = 25.0

    # --- YOLO ---------------------------------------------------------
    # Downloaded on first use by ultralytics if absent. "n" is the nano model:
    # fast enough to keep up with several concurrent exams on CPU.
    YOLO_MODEL_PATH: str = "yolov8n.pt"
    YOLO_CONFIDENCE_THRESHOLD: float = 0.50
    PHONE_CONFIDENCE_THRESHOLD: float = 0.70
    BOOK_CONFIDENCE_THRESHOLD: float = 0.60
    PERSON_CONFIDENCE_THRESHOLD: float = 0.60
    # Object detection is the expensive half. Running it on every sampled frame
    # is wasteful when the objects it looks for do not appear and vanish in
    # 200ms, so it runs on every Nth frame.
    YOLO_FRAME_INTERVAL: int = 2

    # --- Violation engine (seconds a condition must persist) ----------
    # Per-test overrides come from test_proctoring_settings; these are the
    # fallbacks when a test has no row.
    LOOKING_AWAY_THRESHOLD: float = 2.0
    FACE_ABSENCE_THRESHOLD: float = 5.0
    OBJECT_PERSISTENCE_THRESHOLD: float = 1.0
    MULTIPLE_PERSON_THRESHOLD: float = 1.5
    # After an event closes, the same kind cannot open another for this long.
    # Without it a phone at the edge of detection produces a stream of events.
    EVENT_COOLDOWN_SECONDS: float = 8.0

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
