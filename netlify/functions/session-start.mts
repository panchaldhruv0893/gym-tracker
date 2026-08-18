import type { Config } from "@netlify/functions";
import { json, preflight } from "./lib/http.mts";
import { buildSessionPlan, type CoachState } from "./lib/coach-langgraph.mts";
import { getPool } from "./lib/db.mts";

interface StartBody {
  user_profile?: {
    name?: string;
    experience_level?: string;
    goals?: string[];
    available_equipment?: string[];
  };
  template_id?: string | null;
}

export default async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return json({ detail: "Method not allowed" }, { status: 405 });

  if (!process.env.GROQ_API_KEY || !process.env.DATABASE_URL) {
    return json(
      { detail: "Missing environment variables (GROQ_API_KEY, DATABASE_URL)" },
      { status: 500 },
    );
  }

  const body: StartBody = await req.json().catch(() => ({}));

  const userProfile = {
    name: "Athlete",
    experience_level: "intermediate",
    goals: ["build muscle", "get stronger"],
    available_equipment: ["barbell", "dumbbells", "cable", "machine"],
    ...body.user_profile,
  };
  const templateId = body.template_id ?? null;

  const sessionId = crypto.randomUUID().slice(0, 8);

  try {
    // Initialize session in PostgreSQL
    const pool = getPool();
    await pool.query(
      "INSERT INTO sessions (id, user_id, template_id, started_at) VALUES ($1, $2, $3, $4)",
      [sessionId, userProfile.name?.toLowerCase() || "athlete", templateId, new Date().toISOString()],
    );

    // Create initial state
    const state: CoachState = {
      sessionId,
      messages: [],
      userProfile,
      templateId,
      setsLogged: [],
    };

    // Generate plan with LangGraph + LangSmith tracing
    const plan = await buildSessionPlan(state);

    return json({ session_id: sessionId, plan, template: templateId });
  } catch (error) {
    console.error("Error starting session:", error);
    return json({ detail: String(error) }, { status: 500 });
  }
};

export const config: Config = { path: "/api/session/start" };
