# AI Proctoring

The computer-vision pipeline: browser camera → FastAPI → OpenCV → MediaPipe +
YOLO → violation engine → database → risk score → Gemini report → teacher.

---

## What runs where, and why

| Layer | Responsibility |
|---|---|
| **Next.js** | Camera permission, preview, frame sampling, WebSocket client, student-facing status |
| **FastAPI** | WebSocket, authorisation, orchestration, persistence, report generation |
| **OpenCV** | Decode and downscale frames. Nothing else |
| **MediaPipe** | Face presence and head orientation, per frame |
| **YOLO** | Objects and person count, per frame |
| **Violation engine** | Turns per-frame observations into events. Owns all temporal logic |
| **Risk engine** | Weights stored events into a review-priority score |
| **Gemini** | Phrases stored events as a report. Never sees a frame, never queries the database |

The boundaries matter. The detectors report what a **single frame** shows and
have no memory; only the violation engine knows how long a condition has
persisted, so only it can decide something is an event. That separation is what
keeps a 5fps phone detection from becoming 25 database rows a second.

---

## Setup

### 1. Backend

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate          # Windows
# source .venv/bin/activate     # macOS/Linux
pip install -r requirements.txt
```

### 2. The MediaPipe model (required for face analysis)

`mediapipe` 1.x removed the old `mp.solutions` API. The Tasks API it replaced
it with needs a model file on disk:

```bash
mkdir -p backend/models
curl -L -o backend/models/face_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
```

Without it the backend still starts and the exam still runs — face analysis
reports itself **unavailable** and produces no events. It never reports "no
face" for a model it could not load.

### 3. YOLO (optional; enables phone, book and person detection)

Heavy — it pulls PyTorch, roughly 2GB.

```bash
pip install ultralytics
```

The weights download themselves on first use. Until it is installed, object
detection reports itself unavailable in the same way.

### 4. Environment

Copy `backend/.env.example` to `backend/.env` and set at minimum:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

`GEMINI_API_KEY` is optional — see [Reports](#reports).

Then in `frontend/.env.local`:

```env
NEXT_PUBLIC_PROCTORING_WS_URL=ws://localhost:8000
PROCTORING_API_URL=http://localhost:8000
```

### 5. Migrations

Run in order, and **run 021 on its own** — Postgres refuses to use a new enum
label in the transaction that adds it, and the Supabase SQL editor wraps a
script in one transaction:

1. `021_add_proctoring_event_kinds.sql`
2. `022_ai_proctoring_pipeline.sql`

### 6. Run

```bash
# backend
cd backend && .venv/Scripts/uvicorn app.main:app --reload --port 8000

# frontend
cd frontend && npm run dev
```

The backend logs what loaded at boot:

```
face analysis:    ready
object detection: UNAVAILABLE
supabase:         configured
gemini:           not configured (reports fall back)
```

---

## How a frame travels

```
video element
    │  every 1/PROCTORING_FPS seconds
    ▼
canvas ─ downscale to 640px ─ JPEG q=0.6      ~30KB, not ~2.7MB raw
    │
    ▼  one persistent WebSocket, not a request per frame
ws://host/ws/proctoring/{attempt_id}
    │
    ▼
cv2.imdecode ─ resize ─ BGR + RGB
    │
    ├──► MediaPipe FaceLandmarker ──► face present? head yaw/pitch?
    └──► YOLO (every Nth frame)   ──► person count, phone, book
                │
                ▼
        violation engine        ← the only stateful part
                │
     opened ────┤──── closed
        │            │
        ▼            ▼
   live warning   database row
   to the student  (one per occurrence)
```

### Authorisation

Happens once, at connect, before any session state exists:

```
first message: { "token": "<supabase access token>" }
        ↓
supabase.auth.get_user(token)          → who is this?
        ↓
test_attempts.student_id == user.id    → is this attempt theirs?
        ↓
status == IN_PROGRESS                  → is it still running?
```

Changing the `attempt_id` in the URL fails, because the attempt's own
`student_id` is what is compared. "Not found" and "not yours" return the same
message, so probing ids reveals nothing.

The token goes in the **first message, not the query string** — URLs end up in
server logs and browser history.

**The client never reports violations.** It has no message type for it. A
modified frontend can at most withhold frames, which shows up as an absent
face, not a clean exam.

---

## Temporal logic

The rule, per condition:

```
appears   → start a candidate. Record nothing
persists  → past its threshold, open ONE event
clears    → close it, stamp the real duration
returns   → refused until the cooldown expires
```

A phone visible from 14:32:10 to 14:32:14 is **one** event with
`duration_seconds = 4.0`, not twenty at 5fps.

| Condition | Default threshold | Source |
|---|---|---|
| Looking away | 2.0s | `test_proctoring_settings.looking_away_seconds` |
| Face absent | 5.0s | `test_proctoring_settings.face_absence_seconds` |
| Phone / book | 1.0s | `OBJECT_PERSISTENCE_THRESHOLD` |
| Multiple people | 1.5s | `MULTIPLE_PERSON_THRESHOLD` |
| Cooldown | 8.0s | `EVENT_COOLDOWN_SECONDS` |

Per-test values win, so a live exam uses the configuration it was published
with.

Three behaviours worth knowing:

- **A flicker resets the run.** One clean frame restarts the clock, so an
  object at the edge of detection cannot slowly accumulate towards a threshold.
- **An unavailable detector changes nothing.** If a model fails to load, its
  conditions are left untouched — not treated as absent. Otherwise a broken
  model would close every open event and report a clean exam.
- **Disabled detectors produce nothing.** A test with phone detection off
  discards phone observations before the engine sees them.

---

## Database

No new session table: `test_attempts` was already the exam session, and
`proctoring_events` was already the event log. Migration 022 extends them.

**`proctoring_events`** gains `confidence`, `duration_seconds`, `severity`,
`ended_at`. Browser-reported events (tab switch, fullscreen exit) leave the
confidence null — they are certainties, not predictions.

**`test_attempts`** gains `risk_score`, `looking_away_events`,
`face_absent_events`, `proctoring_active`.

**`proctoring_reports`** is new — one row per attempt, replaced on regeneration.

Writes go through `proctoring_record_event()`, which inserts the row **and**
moves the matching counter in one statement, so the log and the tallies a
teacher sees cannot drift apart.

RLS: reports are readable by the test's owner and admins — deliberately **not**
the student. Showing a student their own risk score is an invitation to tune
their behaviour against the detectors.

---

## Risk score

0–100, capped. **It is a review-priority ordering, not evidence.**

Each event contributes `weight × duration multiplier × confidence`. Longer
events count for more, up to a 2× cap — a phone visible for two minutes is
worse than two seconds, but not sixty times worse. Marginal detections
contribute proportionally less than certain ones.

| Event | Default weight |
|---|---|
| Phone, multiple people | 25 |
| Camera disabled | 20 |
| Face absent | 15 |
| Book | 12 |
| Tab switch, fullscreen exit | 8 |
| Looking away | 6 |

Unknown event kinds contribute **nothing** rather than a default guess — better
to under-score than to invent significance.

---

## Reports

Generated once, after submission. The student's submit request does **not**
wait on it: a language-model round trip must not delay someone finishing an
exam, and a proctoring outage must not make a successful submission look
failed.

Gemini receives a structured JSON payload built from stored events — no frames,
no database access, and no student answers or marks, none of which it needs to
describe invigilation.

The prompt forbids asserting misconduct and requires attributing every
detection to the system, stating confidence and duration, noting plausible
innocent explanations, and deferring the judgement to the teacher.

**Without `GEMINI_API_KEY` a report is still produced** — deterministically,
from the same data, under the same framing rules — and stored with
`ai_generated = false` so nobody mistakes one for the other.

---

## Testing

```bash
cd backend && .venv/Scripts/python -m pytest tests/ -q
```

48 tests, no camera required. They drive the engine with an explicit clock
rather than sleeping, so thresholds and cooldowns are exercised exactly.

The suite covers: one-frame suppression, flicker resets, one-event-per-
occurrence, real durations, peak confidence, cooldown, face absence vs looking
away, **unavailable detectors producing no events**, disabled detectors,
finalisation on disconnect, frame decoding against real JPEG bytes, oversized
frame rejection, risk weighting and capping, and the report's wording rules.

The report tests assert the output never contains "cheated", "guilty" or
"misconduct occurred" — that caught a real defect during development, where a
disclaimer of mine used the word in a negation.

### Without a camera

`tests/test_pipeline_stages.py` runs real JPEG bytes through the real OpenCV
and MediaPipe path. To try a file of your own:

```python
from app.proctoring.opencv_processor import decode_and_preprocess
from app.proctoring.face_detector import FaceDetector

frame = decode_and_preprocess(open("photo.jpg", "rb").read())
detector = FaceDetector()
print(detector.analyse(frame))
detector.close()
```

---

## Payloads

**Client → server**, first message only:

```json
{ "token": "<supabase access token>" }
```

Then raw JPEG bytes as binary frames.

**Server → client** on connect:

```json
{ "type": "ready",
  "data": { "attempt_id": "...", "fps": 5,
            "detectors": { "face_analysis": true, "object_detection": false } } }
```

Per frame:

```json
{ "type": "analysis",
  "data": { "face_detected": true, "looking_away": false, "direction": "forward",
            "person_count": 1, "objects": [],
            "face_available": true, "objects_available": true, "frame_index": 42 } }
```

On an event:

```json
{ "type": "violation",
  "data": { "type": "PHONE_DETECTED", "severity": "HIGH", "confidence": 0.93,
            "duration_seconds": 4.2, "state": "closed", "timestamp": 1788779219.4 } }
```

`state: "opened"` warns the student the moment a condition is confirmed;
`"closed"` means it ended and was stored with its duration.

---

## Troubleshooting

**`face analysis: UNAVAILABLE`** — the model file is missing. See step 2. This
is not a silent failure: no face events are produced, and the student's status
panel says some checks are not running.

**`object detection: UNAVAILABLE`** — `ultralytics` is not installed (step 3).
Face analysis is unaffected.

**Socket closes with code 1008** — authorisation failed. The attempt is not
yours, does not exist, is not `IN_PROGRESS`, or the token expired. The client
does not retry on 1008, because retrying cannot help.

**No events recorded** — check the test's proctoring settings. A detector
switched off for that test produces nothing by design.

**Report says "Generated without a language model"** — `GEMINI_API_KEY` is
unset or the call failed. The report is still complete and accurate.

**Frames not arriving** — `NEXT_PUBLIC_PROCTORING_WS_URL` must be reachable
from the *browser*, and over `wss://` in production.

---

## Known limits

- **Head pose is approximate.** It comes from a canonical face model, not
  per-person calibration. Thresholds are deliberately generous and no single
  frame is ever an event.
- **YOLO's COCO classes are generic.** "cell phone" catches phone-shaped
  objects; a dark remote or a calculator can trigger it. This is why phone
  detection carries a higher confidence floor and why reports are worded as
  detections rather than findings.
- **Sampling means gaps.** At 5fps, something visible for 150ms may not be
  captured. The system under-reports rather than guessing.
- **One frontend, one attempt.** Two tabs on the same attempt would open two
  sockets and double-count. The exam UI does not offer this, but it is not
  currently prevented server-side.
