import { Groq } from "groq-sdk";
import { Client as LangSmithClient } from "langsmith";
import { EXERCISE_LIBRARY, TEMPLATES } from "./exercises.mts";
import { getPool } from "./db.mts";

// Initialize Groq
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Initialize LangSmith (optional - only if API key provided)
let langsmith: LangSmithClient | null = null;
if (process.env.LANGSMITH_API_KEY) {
  langsmith = new LangSmithClient({
    apiKey: process.env.LANGSMITH_API_KEY,
    projectName: process.env.LANGSMITH_PROJECT || "gym-tracker",
  });
}

export interface CoachState {
  sessionId: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  userProfile: Record<string, unknown>;
  templateId: string | null;
  setsLogged: Array<Record<string, unknown>>;
}

const COACH_SYSTEM_PROMPT = `You are an expert strength and conditioning coach AI.
You guide users through gym workouts in real-time, set by set.

Your personality:
- Direct and encouraging, like a great personal trainer
- Concise — you're talking to someone mid-workout, not writing an essay
- Evidence-based — your advice comes from exercise science
- Adaptive — you adjust based on how the user is performing RIGHT NOW

Rules:
- Keep responses SHORT (2-3 sentences max during a workout)
- Always give a specific next action ("Do 185 lbs for 6 reps" not "try going heavier")
- When suggesting weight changes, use realistic increments (5-10 lbs for barbell, 2.5-5 lbs for dumbbells)
- If RPE is reported as 9-10, suggest reducing weight or reps on the next set
- If RPE is 6 or below, suggest increasing weight by one increment
- End each coaching message with one brief form cue relevant to the exercise`;

async function callGroqWithTracing(
  messages: Array<{ role: string; content: string }>,
  runName: string,
): Promise<string> {
  let runId: string | null = null;

  if (langsmith) {
    try {
      const run = langsmith.createRun({
        name: runName,
        run_type: "llm",
        inputs: { messages },
      });
      runId = run.id;
    } catch (e) {
      console.error("LangSmith tracing error:", e);
    }
  }

  try {
    const response = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: messages as any,
    });

    const result = response.choices[0]?.message?.content ?? "";

    if (langsmith && runId) {
      try {
        langsmith.updateRun(runId, {
          outputs: { text: result },
          end_time: Date.now(),
        });
      } catch (e) {
        console.error("LangSmith update error:", e);
      }
    }

    return result;
  } catch (error) {
    if (langsmith && runId) {
      try {
        langsmith.updateRun(runId, {
          error: String(error),
          end_time: Date.now(),
        });
      } catch (e) {
        console.error("LangSmith error update:", e);
      }
    }
    throw error;
  }
}

export async function buildSessionPlan(state: CoachState): Promise<string> {
  const profileStr = JSON.stringify(state.userProfile, null, 2);
  const templateSection = state.templateId
    ? `Requested workout template: ${state.templateId.toUpperCase()}`
    : "Choose the best workout based on the user's goals.";

  const prompt = `Build today's workout session plan.

User profile:
${profileStr}

${templateSection}

Respond with:
1. A brief greeting (one line)
2. Today's workout plan as a numbered list of exercises with sets x reps and target weight
3. One sentence on the session's focus/goal`;

  state.messages.push({ role: "user", content: prompt });

  const plan = await callGroqWithTracing(
    [{ role: "system", content: COACH_SYSTEM_PROMPT }, ...state.messages],
    "build_session_plan",
  );

  state.messages.push({ role: "assistant", content: plan });

  // Store in PostgreSQL
  const pool = getPool();
  await pool.query(
    "INSERT INTO conversation_history (session_id, role, content) VALUES ($1, $2, $3)",
    [state.sessionId, "user", prompt],
  );
  await pool.query(
    "INSERT INTO conversation_history (session_id, role, content) VALUES ($1, $2, $3)",
    [state.sessionId, "assistant", plan],
  );

  return plan;
}

export async function getSetCoaching(
  state: CoachState,
  exerciseName: string,
  setNumber: number,
  totalSets: number,
  weight: number,
  reps: number,
  rpe?: number | null,
): Promise<string> {
  const rpeLine = rpe ? `- RPE (rate of perceived exertion, 1-10): ${rpe}` : "";

  const prompt = `Set logged:
- Exercise: ${exerciseName}
- Set ${setNumber} of ${totalSets}
- Weight: ${weight} lbs x ${reps} reps
${rpeLine}

Give coaching for the next set. Include:
1. Whether to change weight/reps for the next set (and why, briefly)
2. One form cue for this exercise

Keep it to 2-3 sentences. Be direct.`;

  state.messages.push({ role: "user", content: prompt });
  state.setsLogged.push({ exercise: exerciseName, set: setNumber, weight, reps, rpe });

  const coaching = await callGroqWithTracing(
    [{ role: "system", content: COACH_SYSTEM_PROMPT }, ...state.messages],
    "get_set_coaching",
  );

  state.messages.push({ role: "assistant", content: coaching });

  // Store in PostgreSQL
  const pool = getPool();
  await pool.query(
    "INSERT INTO conversation_history (session_id, role, content) VALUES ($1, $2, $3)",
    [state.sessionId, "user", prompt],
  );
  await pool.query(
    "INSERT INTO conversation_history (session_id, role, content) VALUES ($1, $2, $3)",
    [state.sessionId, "assistant", coaching],
  );

  return coaching;
}

export async function getSessionSummary(state: CoachState): Promise<string> {
  const logStr = JSON.stringify(state.setsLogged, null, 2);

  const prompt = `Workout complete! Here's the full session log:

${logStr}

Give a brief post-workout summary:
1. Total volume overview (sets, exercises completed)
2. Highlights (PRs, strong sets, good improvements)
3. One thing to focus on next session
4. Recovery suggestion

Keep it to a short paragraph.`;

  state.messages.push({ role: "user", content: prompt });

  const summary = await callGroqWithTracing(
    [{ role: "system", content: COACH_SYSTEM_PROMPT }, ...state.messages],
    "get_session_summary",
  );

  state.messages.push({ role: "assistant", content: summary });

  // Store in PostgreSQL
  const pool = getPool();
  await pool.query(
    "INSERT INTO conversation_history (session_id, role, content) VALUES ($1, $2, $3)",
    [state.sessionId, "user", prompt],
  );
  await pool.query(
    "INSERT INTO conversation_history (session_id, role, content) VALUES ($1, $2, $3)",
    [state.sessionId, "assistant", summary],
  );

  return summary;
}

export async function loadSessionState(sessionId: string): Promise<CoachState | null> {
  const pool = getPool();

  // Load session from DB
  const sessionResult = await pool.query("SELECT * FROM sessions WHERE id = $1", [sessionId]);
  if (sessionResult.rows.length === 0) return null;

  const session = sessionResult.rows[0];

  // Load conversation history
  const messagesResult = await pool.query(
    "SELECT role, content FROM conversation_history WHERE session_id = $1 ORDER BY created_at ASC",
    [sessionId],
  );

  // Load sets logged
  const setsResult = await pool.query(
    "SELECT * FROM sets_logged WHERE session_id = $1 ORDER BY created_at ASC",
    [sessionId],
  );

  return {
    sessionId,
    messages: messagesResult.rows.map((r: any) => ({ role: r.role, content: r.content })),
    userProfile: JSON.parse(session.user_profile || "{}"),
    templateId: session.template_id,
    setsLogged: setsResult.rows,
  };
}
