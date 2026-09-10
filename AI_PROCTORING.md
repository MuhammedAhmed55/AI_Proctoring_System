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

Rate limiting is on by default (60 requests per minute per client address,
health exempt). Turn it off with `RATE_LIMIT_ENABLED=false` where a load
balancer already limits upstream; see `app/core/rate_limit.py` for what it does
and does not protect against.

Then in `frontend/.env.local`:

```env
NEXT_PUBLIC_PROCTORING_WS_URL=ws://localhost:8000
PROCTORING_API_URL=http://localhost:8000
```

### 5. Migrations

Run in order, and **run 021 on its own** — Postgres refuses to use a new enum
label in the transaction that adds it, and the Supabase SQL editor wraps a
script in one transaction:

1. `021_add_proctoring_event_kinds.sql`  ← on its own
2. `022_ai_proctoring_pipeline.sql`
3. `023_fix_readonly_attempt_reads.sql`
4. `024_teacher_review_and_analytics.sql`
5. `025_add_review_notification_kinds.sql`  ← on its own
6. `026_proctoring_evidence_and_review_notifications.sql`

024 adds the decision table, per-exam analytics, exam-lifecycle audit entries,
and the policy that lets a teacher see the names of students they teach. Until
it is applied, the analytics page reports that the migration is missing and the
decision tab has nothing to save to.

025 and 026 add evidence capture. 026 creates the private storage bucket and
its policies, so until both are applied the pipeline logs one warning per
attempt and the teacher's Evidence tab says no images were stored — which is
accurate, rather than a failure. 026 also makes a teacher's decision notify the
student, in the same transaction as the decision itself.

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

## Detection accuracy

Two defects were reported from real use, and both were real. Neither was a
tuning problem; each was a specific bug with a specific cause.

### A visible phone was never reported

Three gates, all set as if this were a large-object problem, and a detection
had to clear all three:

| Gate | Was | Effect |
|---|---|---|
| `predict(conf=…)` | 0.50 | discarded every box below 0.50 **inside the model**, before any per-class threshold was consulted |
| `PHONE_CONFIDENCE_THRESHOLD` | 0.70 | applied on top of that |
| `imgsz` | unset (640) | a higher-resolution frame was letterboxed straight back down |

And the capture path worked against it too: `getUserMedia({video: true})` lets
the browser choose, and browsers commonly choose 640×480; frames were then
capped at 640px and encoded at JPEG quality 0.6, which destroys exactly the
edge detail a small object is detected by.

Measured on this model, a phone-sized object (32×70 px) scores **0.18** through
the old path and **0.29** through the new one; a partially occluded object —
the closest analogue to a phone in a hand — goes from **0.25** to **0.49**.
Nothing the model produced could reach 0.70, so phone detection was off in
practice while appearing to be on.

The fix is not simply a lower number. The model floor now sits *below* the
per-class floors so it can no longer veto them, the capture path sends 960px at
quality 0.82, and `imgsz` matches. A low floor is safe because **a detection is
still not a violation**: the object must persist for
`OBJECT_PERSISTENCE_THRESHOLD` seconds *and* appear in
`OBJECT_CONFIRMATION_FRAMES` separate frames before an event opens. Confidence
decides what is worth considering; time decides what counts.

### A student facing the screen was told they were looking away

`_euler_from_matrix` used the standard XYZ decomposition but labelled its
outputs wrongly:

| Real head motion | Should be | Was reported as |
|---|---|---|
| Turn left/right | yaw | **pitch** |
| Nod up/down | pitch | **0.0 — invisible** |
| Tilt head (roll) | *ignored* | **yaw** |

So leaning on one hand — a tilt — produced a large "yaw" and crossed the
looking-away threshold, while reading notes on the desk produced no signal at
all. `tests/test_head_pose.py` builds rotations about known axes and asserts
one axis moves while the others stay put, which is the only kind of test that
catches this.

Three further changes, because the corrected angle alone is still not a usable
signal:

**Calibration.** A laptop camera sits below eye level, so a student looking
straight at the screen has a real pitch of −15° to −25°. Measured against zero
they are permanently borderline. The pipeline now measures each student's own
neutral over the first few seconds and compares against that. A sample where
the student kept moving is rejected rather than accepted as a baseline, and a
neutral more than `CALIBRATION_MAX_OFFSET_DEGREES` off is refused — otherwise
sitting turned away during calibration would buy a whole exam facing elsewhere.
Calibration is only accepted within `CALIBRATION_WINDOW_SECONDS` of the socket
opening, so a modified client cannot re-baseline mid-exam.

**Smoothing.** A median over `HEAD_POSE_SMOOTHING_FRAMES`. A median rejects one
wild pose solve outright where a mean would only dilute it.

**Hysteresis.** Crossing `HEAD_YAW_LIMIT_DEGREES` starts the condition; it
clears only on returning inside `HEAD_YAW_RECOVER_DEGREES`. Without the gap, a
head resting near a single threshold makes the state flap several times a
second.

Roll is measured but never consulted for looking-away. A tilted head is looking
at the screen.

---

## Evidence

One frame is kept **when a violation is confirmed** — never one per video
frame, which at 5fps would be roughly 18,000 images per student per hour and
would make this a video recorder.

    detection -> confirmation -> ONE image uploaded -> event continues
                                        |
                              at most one more every
                              EVIDENCE_CAPTURE_COOLDOWN_SECONDS,
                              up to EVIDENCE_MAX_PER_EVENT

Images go to the private `proctoring-evidence` bucket; the database holds
metadata only. The object key is `<attempt_id>/<KIND>/<uuid>.jpg`, and the
leading attempt id is load-bearing: the storage policy parses it to decide who
may read the object.

**The image is uploaded when the event opens; its database row is written when
the event closes.** It has to be — the `proctoring_events` row it references
does not exist until then. Between those points the pipeline holds a path and a
few numbers, never image bytes. `finalise()` closes anything still open when a
socket drops, so an exam that ends mid-violation still writes the rows and
leaves no orphaned files.

Every image is traceable to student, test, attempt and event. Browser-reported
events — a tab switch, leaving fullscreen — have no image, because there is no
camera frame that shows a tab change; the Evidence tab says so rather than
showing an unrelated picture.

Reads never go through the backend. The teacher's own session mints a signed
URL that expires in five minutes, so the storage policy decides whether the
image is served at all. Students cannot read evidence, for the same reason they
cannot see their risk score: someone who can see exactly which frames were
flagged can learn precisely how far they may turn before the system notices.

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

### Confirmation and recovery

Object detection is the noisiest signal in the system, and it needs a gate in
both directions:

- **`OBJECT_CONFIRMATION_FRAMES`** — a condition must be seen in this many
  *separate* frames, not merely span the duration threshold. At 2.5 detections
  a second, one hit followed by a gap and another hit spans two seconds without
  the object having been reliably present.
- **`OBJECT_RECOVERY_FRAMES`** — an open event survives this many consecutive
  missed frames before closing. A phone held steadily still drops out of
  individual frames; without this, one phone becomes a string of short events.

A closed event's duration is stamped from the last frame that actually saw the
condition, so the recovery window we spent waiting does not inflate it.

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

## Review, decisions and the PDF

The pipeline stops at observations. What happens next is a person's job, and
migration 024 gives that job a place to live.

**`attempt_reviews`** holds one standing decision per attempt — `ACCEPTED`,
`REJECTED` or `FLAGGED` — with the examiner's comments and who recorded it.
Writes go only through `teacher_record_decision()`, which re-derives the
teacher from `auth.uid()`, refuses an attempt on someone else's test, refuses
one that has not been submitted, and writes an audit-log entry in the same
transaction. Changing a decision replaces the row; the audit log carries the
history. Students cannot read the table: a pending review is staff
deliberation.

**`teacher_exam_analytics(test_id)`** returns one exam's cohort. "Not started"
is derived from the same section+subject enrolment rule that decides
eligibility, so the totals cannot drift from who can actually sit the test.

**`teacher_attempt_review(attempt_id)`** returns a decision with the reviewer's
name resolved — an RPC because the reviewer may be an admin, and widening
`profiles` far enough to name them would expose every staff record to every
teacher.

The audit log also now covers the exam lifecycle: `student_start_attempt()` and
`grade_attempt()` record who started and who submitted, alongside the academic
CRUD entries that were already there.

### The PDF

`GET /api/v1/reports/attempts/{id}/pdf` renders the printable report with
reportlab. Two checks, both server-side: the Bearer token must resolve to an
approved teacher or admin, and a teacher must own the test. A teacher asking
for a colleague's attempt gets the same 404 as one asking for an id that does
not exist, so the endpoint cannot be used to discover attempts.

Next.js proxies it at `/api/teacher/attempts/{id}/report`, forwarding the
teacher's own Supabase access token. The proxy exists because the backend URL
is server-side only — it performs no authorisation of its own, deliberately, so
the backend endpoint is not left open to anyone who can reach it.

The document contains the attempt facts, the review-priority band, detection
counts, the report narrative, the full event timeline, the examiner's decision
with attribution, and an explicit statement that **no evidence images exist** —
frames are analysed in memory and discarded. That statement is present rather
than the section being silently absent: a report with no evidence section reads
as though none was needed.

---

## Testing

```bash
cd backend && .venv/Scripts/python -m pytest tests/ -q
```

132 tests, no camera required. They drive the engine with an explicit clock
rather than sleeping, so thresholds and cooldowns are exercised exactly.

The suite covers: one-frame suppression, flicker resets, one-event-per-
occurrence, real durations, peak confidence, cooldown, face absence vs looking
away, **unavailable detectors producing no events**, disabled detectors,
finalisation on disconnect, frame decoding against real JPEG bytes, oversized
frame rejection, risk weighting and capping, and the report's wording rules.

The report tests assert the output never contains "cheated", "guilty" or
"misconduct occurred" — that caught a real defect during development, where a
disclaimer of mine used the word in a negation. The PDF tests re-extract the
text from the finished document and apply the same rule there, so the wording
is checked on what a teacher actually receives rather than on the source.

`tests/test_reports_endpoint.py` drives the PDF endpoint through FastAPI with
the database stubbed, and asserts the authorisation matrix: the owning teacher
and admins get the document; another teacher, a student, a missing token and a
forged token do not.

`tests/test_head_pose.py` is the regression suite for the looking-away bug. It
builds rotations about known axes and asserts that turning moves yaw, nodding
moves pitch, and tilting moves roll and nothing else — the property the old
decomposition violated. It also covers calibration rejection, median smoothing
and hysteresis.

`tests/test_evidence.py` covers the restraint: one image at confirmation, a
cooldown before a second, caps per event and per attempt, and that a failed
upload or a failed metadata write costs a picture rather than the exam.

---

## Debugging a detection

Set `PROCTORING_DEBUG=true` and restart the backend. Every frame then logs:

```text
HEAD_POSE raw_yaw=2.1 raw_pitch=-21.4 neutral_yaw=1.8 neutral_pitch=-20.9
          yaw=0.3 pitch=-0.5 gate_yaw=32.0 gate_pitch=28.0
          calibration=READY looking_away=False

OBJECT_DETECTION frame=960x540 imgsz=960 model_floor=0.15
          raw=[('person', 0.91), ('cell phone', 0.24), ('remote', 0.19)]
          reported=[('person', 0.91)] persons=1
```

`raw` is everything the model saw **including detections below the reporting
floor**, which is what answers the question that matters when a phone is
missed: was it not seen, or seen weakly and filtered out? A `cell phone` at
0.24 against a floor of 0.28 is a threshold to lower; nothing in `raw` at all
is a resolution or lighting problem.

The same payload is attached to each analysis frame sent to the browser, so it
is visible in devtools. It is omitted entirely when the flag is off — a student
who can see the detector's confidences can learn its limits.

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
- **Evidence is moments, not a recording.** One frame is kept when a violation
  is confirmed, so an image shows what the camera saw at that instant and
  nothing either side of it. A phone in shot may not have been used. The
  Evidence tab says this on the page.
- **Head pose is not gaze.** The signal is where the head points, not where the
  eyes look. Glancing at the corner of the screen or down at the keyboard is
  deliberately not detected: making it so would flag ordinary behaviour, and a
  proctoring system that cries wolf is worse than one that misses something.
- **Calibration can fail.** A student who never holds still produces no usable
  baseline. The system then falls back to absolute angles and reports
  `FAILED`, which the student sees as a note that standard limits are in use.
- **Rate limiting is per process.** The limiter holds its counters in memory,
  so with several uvicorn workers the effective limit is the configured one
  multiplied by the worker count, and it offers nothing against a distributed
  attacker. It exists to stop one misbehaving caller exhausting the Gemini
  quota; a real limiter belongs at the edge.
