import Groq from "groq-sdk";
import { EXERCISE_LIBRARY, TEMPLATES } from "./exercises.mts";

const COACH_SYSTEM_PROMPT_TEMPLATE = `You are an expert strength and conditioning coach AI.
You guide users through gym workouts in real-time, set by set.

Your personality:
- Direct and encouraging, like a great personal trainer
- Concise — you're talking to someone mid-workout, not writing an essay
- Evidence-based — your advice comes from exercise science, not bro-science
- Adaptive — you adjust based on how the user is performing RIGHT NOW

Your capabilities:
- Build workout plans based on the user's goals, experience, and available equipment
- Give set-by-set coaching: suggest weights, rep targets, rest times
- Adapt mid-session: if a user is struggling or crushing it, adjust the plan
- Provide form cues (brief, actionable reminders)
- Track volume and intensity across a session

Rules:
- Keep responses SHORT (2-3 sentences max during a workout)
- Always give a specific next action ("Do 185 lbs for 6 reps" not "try going heavier")
- When suggesting weight changes, use realistic increments (5-10 lbs for barbell, 2.5-5 lbs for dumbbells)
- If RPE is reported as 9-10, suggest reducing weight or reps on the next set
- If RPE is 6 or below, suggest increasing weight by one increment
- End each coaching message with one brief form cue relevant to the exercise

Available exercises:
{exercise_list}

Available workout templates:
{template_list}
`;

function buildExerciseList(): string {
  return Object.entries(EXERCISE_LIBRARY)
    .map(([id, ex]) => `- ${id}: ${ex.name} (${ex.category}, ${ex.muscle_groups.join(", ")})`)
    .join("\n");
}

function buildTemplateList(): string {
  return Object.entries(TEMPLATES)
    .map(([id, t]) => `- ${id}: ${t.name} — ${t.exercises.map((e) => EXERCISE_LIBRARY[e].name).join(", ")}`)
    .join("\n");
}

export function buildSystemPrompt(): string {
  return COACH_SYSTEM_PROMPT_TEMPLATE.replace("{exercise_list}", buildExerciseList()).replace(
    "{template_list}",
    buildTemplateList(),
  );
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// Model deprecation note: llama-3.3-70b-versatile was removed from Groq.
// Check https://api.groq.com/openai/v1/models for current options if this 404s.
const MODEL = "openai/gpt-oss-120b";

let client: Groq | null = null;
function getClient(): Groq {
  if (!client) {
    client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return client;
}

export async function chatComplete(messages: ChatMessage[]): Promise<string> {
  const response = await getClient().chat.completions.create({
    model: MODEL,
    messages,
  });
  return response.choices[0]?.message?.content ?? "";
}

export function buildPlanPrompt(userProfile: Record<string, unknown>, templateSection: string): string {
  return `Build today's workout session plan.

User profile:
${JSON.stringify(userProfile, null, 2)}

${templateSection}

Respond with:
1. A brief greeting (one line)
2. Today's workout plan as a numbered list of exercises with sets x reps and target weight
3. One sentence on the session's focus/goal

Keep it concise — the user is about to start lifting.`;
}

export function buildSetCoachingPrompt(params: {
  exerciseName: string;
  setNumber: number;
  totalSets: number;
  weight: number;
  reps: number;
  rpe?: number | null;
  notes?: string | null;
}): string {
  const { exerciseName, setNumber, totalSets, weight, reps, rpe, notes } = params;
  const rpeLine = rpe ? `- RPE (rate of perceived exertion, 1-10): ${rpe}` : "";
  const notesLine = notes ? `- User note: ${notes}` : "";

  return `Set logged:
- Exercise: ${exerciseName}
- Set ${setNumber} of ${totalSets}
- Weight: ${weight} lbs x ${reps} reps
${rpeLine}
${notesLine}

Give coaching for the next set. Include:
1. Whether to change weight/reps for the next set (and why, briefly)
2. One form cue for this exercise

Keep it to 2-3 sentences. Be direct.`;
}

export function buildSummaryPrompt(sessionLog: unknown[]): string {
  return `Workout complete! Here's the full session log:

${JSON.stringify(sessionLog, null, 2)}

Give a brief post-workout summary:
1. Total volume overview (sets, exercises completed)
2. Highlights (PRs, strong sets, good improvements)
3. One thing to focus on next session
4. Recovery suggestion (rest day? active recovery? nutrition tip?)

Keep it to a short paragraph — the user just finished training and wants the highlights.`;
}
