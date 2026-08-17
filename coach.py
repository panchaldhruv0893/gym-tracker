"""Coach agent — the session pilot.

Builds workout plans, gives real-time set-by-set coaching, and adapts mid-session.
Uses PhiData + Groq (gpt-oss-120b) to match the financial advisor pattern.
"""

import json
from phi.agent import Agent
from phi.model.groq import Groq

from exercises import EXERCISE_LIBRARY, TEMPLATES, build_workout_context

COACH_SYSTEM_PROMPT = """You are an expert strength and conditioning coach AI.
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
"""


def _build_exercise_list() -> str:
    lines = []
    for ex_id, ex in EXERCISE_LIBRARY.items():
        lines.append(f"- {ex_id}: {ex['name']} ({ex['category']}, {', '.join(ex['muscle_groups'])})")
    return "\n".join(lines)


def _build_template_list() -> str:
    lines = []
    for t_id, t in TEMPLATES.items():
        exercises = ", ".join(EXERCISE_LIBRARY[e]["name"] for e in t["exercises"])
        lines.append(f"- {t_id}: {t['name']} — {exercises}")
    return "\n".join(lines)


def create_coach_agent() -> Agent:
    """Create a fresh coach agent instance."""
    system_prompt = COACH_SYSTEM_PROMPT.format(
        exercise_list=_build_exercise_list(),
        template_list=_build_template_list(),
    )

    return Agent(
        name="Gym Coach",
        role="Real-time workout coach that adapts to your performance",
        model=Groq(id="openai/gpt-oss-120b"),
        instructions=system_prompt,
        markdown=True,
    )


def get_session_plan(agent: Agent, user_profile: dict, template_id: str | None = None) -> str:
    """Ask the coach to build today's workout plan."""
    workout_context = ""
    if template_id:
        workout_context = build_workout_context(template_id)

    profile_str = json.dumps(user_profile, indent=2)

    template_section = (
        "Requested workout template:\n" + workout_context
        if workout_context
        else "Choose the best workout based on the user's goals and what they haven't trained recently."
    )

    prompt = f"""Build today's workout session plan.

User profile:
{profile_str}

{template_section}

Respond with:
1. A brief greeting (one line)
2. Today's workout plan as a numbered list of exercises with sets x reps and target weight
3. One sentence on the session's focus/goal

Keep it concise — the user is about to start lifting."""

    response = agent.run(message=prompt, stream=False)
    return response.messages[-1].content if response.messages else "Let's get to work!"


def get_set_coaching(
    agent: Agent,
    exercise_name: str,
    set_number: int,
    total_sets: int,
    weight: float,
    reps: int,
    rpe: int | None = None,
    notes: str | None = None,
) -> str:
    """Get coaching feedback after logging a set."""
    rpe_line = f"- RPE (rate of perceived exertion, 1-10): {rpe}" if rpe else ""
    notes_line = f"- User note: {notes}" if notes else ""

    prompt = f"""Set logged:
- Exercise: {exercise_name}
- Set {set_number} of {total_sets}
- Weight: {weight} lbs x {reps} reps
{rpe_line}
{notes_line}

Give coaching for the next set. Include:
1. Whether to change weight/reps for the next set (and why, briefly)
2. One form cue for this exercise

Keep it to 2-3 sentences. Be direct."""

    response = agent.run(message=prompt, stream=False)
    return response.messages[-1].content if response.messages else "Good set. Keep it up!"


def get_session_summary(agent: Agent, session_log: list[dict]) -> str:
    """Get a summary after the workout is complete."""
    log_str = json.dumps(session_log, indent=2)

    prompt = f"""Workout complete! Here's the full session log:

{log_str}

Give a brief post-workout summary:
1. Total volume overview (sets, exercises completed)
2. Highlights (PRs, strong sets, good improvements)
3. One thing to focus on next session
4. Recovery suggestion (rest day? active recovery? nutrition tip?)

Keep it to a short paragraph — the user just finished training and wants the highlights."""

    response = agent.run(message=prompt, stream=False)
    return response.messages[-1].content if response.messages else "Solid session. Rest up!"
