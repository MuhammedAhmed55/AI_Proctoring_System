# Backend

FastAPI backend for the AI Proctoring System.

## Setup

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

## Run

```bash
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

## Structure

```text
app/
├── main.py                # App entrypoint: CORS, rate limiting, routers, boot log
├── core/
│   ├── config.py          # Every tunable, read from the environment
│   ├── logging.py
│   └── rate_limit.py      # In-process fixed-window limiter
├── api/v1/
│   ├── router.py
│   └── endpoints/
│       ├── health.py
│       ├── proctoring.py  # The WebSocket (mounted at the app root)
│       └── reports.py     # Report generation and the PDF
├── proctoring/            # The computer-vision pipeline
│   ├── opencv_processor.py
│   ├── face_detector.py   # MediaPipe Tasks; head pose
│   ├── object_detector.py # YOLO; phone, book, person
│   ├── violation_engine.py# Temporal logic, thresholds, cooldowns
│   ├── risk_engine.py
│   └── pipeline.py
├── ai/
│   ├── gemini_client.py
│   ├── report_generator.py
│   └── mcq_generator.py   # Separate from proctoring, deliberately
├── reports/
│   └── pdf_report.py      # reportlab rendering
└── database/
    └── supabase_client.py # The only door to the database (service role)
```

`models/`, `schemas/`, `services/` and `db/` are placeholders from the initial
scaffold; nothing lives in them. The database is reached exclusively through
`database/supabase_client.py`, which calls the SECURITY DEFINER functions in
the migrations rather than writing tables directly.

## Tests

```bash
.venv/Scripts/python -m pytest tests -q
```

No camera or database required — the clock is injected and Supabase is stubbed.
See [../AI_PROCTORING.md](../AI_PROCTORING.md#testing) for what the suite
covers.
