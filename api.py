"""FastAPI backend — session endpoints for the gym tracker.

Endpoints:
  POST /api/session/start   — start a new workout, get the coach's plan
  POST /api/session/log-set — log a completed set, get coaching feedback
  POST /api/session/finish  — end the session, get summary
  GET  /api/templates       — list available workout templates
  GET  /api/exercises       — list available exercises
  GET  /                    — serve the UI
"""

import os
import uuid
from datetime import datetime

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from coach import create_coach_agent, get_session_plan, get_set_coaching, get_session_summary
from exercises import EXERCISE_LIBRARY, TEMPLATES

load_dotenv()

app = FastAPI(
    title="Agentic AI Gym Tracker",
    description="AI-powered workout coach using PhiData + Groq",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# In-memory session store (swap for a DB in production)
# ---------------------------------------------------------------------------
sessions: dict[str, dict] = {}


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------
class UserProfile(BaseModel):
    name: str = "Athlete"
    experience_level: str = Field(default="intermediate", description="beginner / intermediate / advanced")
    goals: list[str] = Field(default=["build muscle", "get stronger"])
    available_equipment: list[str] = Field(default=["barbell", "dumbbells", "cable", "machine"])


class StartSessionRequest(BaseModel):
    user_profile: UserProfile = Field(default_factory=UserProfile)
    template_id: str | None = Field(default=None, description="Workout template: push, pull, legs, upper, lower")


class LogSetRequest(BaseModel):
    session_id: str
    exercise_name: str
    set_number: int
    total_sets: int
    weight: float
    reps: int
    rpe: int | None = Field(default=None, ge=1, le=10, description="Rate of perceived exertion 1-10")
    notes: str | None = None


class FinishSessionRequest(BaseModel):
    session_id: str


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.get("/", response_class=HTMLResponse)
async def serve_ui():
    """Serve the frontend."""
    try:
        with open("index.html", "r") as f:
            return f.read()
    except FileNotFoundError:
        return "<h1>Gym Tracker</h1><p>UI not found — run from the project directory.</p>"


@app.get("/api/templates")
async def list_templates():
    """List available workout templates."""
    result = []
    for t_id, t in TEMPLATES.items():
        exercises = [EXERCISE_LIBRARY[e]["name"] for e in t["exercises"]]
        result.append({
            "id": t_id,
            "name": t["name"],
            "focus": t["focus"],
            "exercises": exercises,
        })
    return {"templates": result}


@app.get("/api/exercises")
async def list_exercises():
    """List all available exercises."""
    result = []
    for ex_id, ex in EXERCISE_LIBRARY.items():
        result.append({"id": ex_id, **ex})
    return {"exercises": result}


@app.post("/api/session/start")
async def start_session(request: StartSessionRequest):
    """Start a new workout session — coach builds the plan."""
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(status_code=500, detail="GROQ_API_KEY not set. Copy .env.example to .env and add your key.")

    session_id = str(uuid.uuid4())[:8]
    agent = create_coach_agent()

    user_profile = request.user_profile.model_dump()
    plan = get_session_plan(agent, user_profile, request.template_id)

    sessions[session_id] = {
        "id": session_id,
        "agent": agent,
        "user_profile": user_profile,
        "template_id": request.template_id,
        "started_at": datetime.now().isoformat(),
        "sets_logged": [],
    }

    return {
        "session_id": session_id,
        "plan": plan,
        "template": request.template_id,
    }


@app.post("/api/session/log-set")
async def log_set(request: LogSetRequest):
    """Log a completed set and get coaching feedback."""
    session = sessions.get(request.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found. Start a new session first.")

    # Record the set
    set_record = {
        "exercise": request.exercise_name,
        "set": request.set_number,
        "total_sets": request.total_sets,
        "weight": request.weight,
        "reps": request.reps,
        "rpe": request.rpe,
        "notes": request.notes,
    }
    session["sets_logged"].append(set_record)

    # Get coaching feedback
    coaching = get_set_coaching(
        agent=session["agent"],
        exercise_name=request.exercise_name,
        set_number=request.set_number,
        total_sets=request.total_sets,
        weight=request.weight,
        reps=request.reps,
        rpe=request.rpe,
        notes=request.notes,
    )

    return {
        "coaching": coaching,
        "sets_completed": len(session["sets_logged"]),
    }


@app.post("/api/session/finish")
async def finish_session(request: FinishSessionRequest):
    """End the session and get a summary from the coach."""
    session = sessions.get(request.session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")

    summary = get_session_summary(session["agent"], session["sets_logged"])

    # Keep the session data but mark it complete
    session["finished_at"] = datetime.now().isoformat()
    session["summary"] = summary

    return {
        "summary": summary,
        "total_sets": len(session["sets_logged"]),
        "duration_note": f"Started at {session['started_at']}",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=3000)
