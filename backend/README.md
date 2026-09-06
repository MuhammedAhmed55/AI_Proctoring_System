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
├── main.py            # FastAPI app entrypoint
├── core/               # Settings and cross-cutting config
├── api/v1/              # Versioned API routes
│   └── endpoints/
├── models/             # Database models
├── schemas/             # Pydantic request/response schemas
├── services/            # Business logic
└── db/                # Database session/engine setup
```
