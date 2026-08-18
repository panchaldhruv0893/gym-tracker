import type { Config } from "@netlify/functions";
import { json, preflight } from "./lib/http.mts";
import { getSessionSummary, loadSessionState } from "./lib/coach-langgraph.mts";
import { getPool } from "./lib/db.mts";

interface FinishBody {
  session_id: string;
}

export default async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ detail: "Method not allowed" }, { status: 405 });

  const body: FinishBody = await req.json().catch(() => ({}) as FinishBody);

  try {
    // Load session state from PostgreSQL
    const state = await loadSessionState(body.session_id);
    if (!state) {
      return json({ detail: "Session not found." }, { status: 404 });
    }

    // Get summary with LangGraph + LangSmith tracing
    const summary = await getSessionSummary(state);

    // Update session as finished in PostgreSQL
    const pool = getPool();
    await pool.query(
      "UPDATE sessions SET finished_at = $1, summary = $2 WHERE id = $3",
      [new Date().toISOString(), summary, body.session_id],
    );

    return json({
      summary,
      total_sets: state.setsLogged.length,
      duration_note: `Started at ${new Date(state.setsLogged[0]?.created_at || Date.now()).toISOString()}`,
    });
  } catch (error) {
    console.error("Error finishing session:", error);
    return json({ detail: String(error) }, { status: 500 });
  }
};

export const config: Config = { path: "/api/session/finish" };
