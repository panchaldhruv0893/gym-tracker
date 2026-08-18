import type { Config } from "@netlify/functions";
import { EXERCISE_LIBRARY, TEMPLATES } from "./lib/exercises.mts";
import { json, preflight } from "./lib/http.mts";

export default async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();

  const result = Object.entries(TEMPLATES).map(([id, t]) => ({
    id,
    name: t.name,
    focus: t.focus,
    exercises: t.exercises.map((e) => EXERCISE_LIBRARY[e].name),
  }));

  return json({ templates: result });
};

export const config: Config = { path: "/api/templates" };
