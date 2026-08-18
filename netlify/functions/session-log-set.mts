import type { Config } from "@netlify/functions";
import { json, preflight } from "./lib/http.mts";
import { getSetCoaching, loadSessionState } from "./lib/coach-langgraph.mts";
import { getPool } from "./lib/db.mts";

interface LogSetBody {
  session_id: string;
  exercise_name: string;
  set_number: number;
  total_sets: number;
  weight: number;
  reps: number;
  rpe?: number | null;
  notes?: string | null;
}

export default async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ detail: "Method not allowed" }, { status: 405 });

  const body: LogSetBody = await req.json().catch(() => ({}) as LogSetBody);

  try {
    // Load session state from PostgreSQL
    const state = await loadSessionState(body.session_id);
    if (!state) {
      return json({ detail: "Session not found. Start a new session first." }, { status: 404 });
    }

    // Store the set in PostgreSQL
    const pool = getPool();
    await pool.query(
      `INSERT INTO sets_logged (session_id, exercise_name, set_number, total_sets, weight, reps, rpe, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        body.session_id,
        body.exercise_name,
        body.set_number,
        body.total_sets,
        body.weight,
        body.reps,
        body.rpe ?? null,
        body.notes ?? null,
      ],
    );

    // Get coaching with LangGraph + LangSmith tracing
    const coaching = await getSetCoaching(
      state,
      body.exercise_name,
      body.set_number,
      body.total_sets,
      body.weight,
      body.reps,
      body.rpe,
    );

    return json({ coaching, sets_completed: state.setsLogged.length + 1 });
  } catch (error) {
    console.error("Error logging set:", error);
    return json({ detail: String(error) }, { status: 500 });
  }
};

export const config: Config = { path: "/api/session/log-set" };
