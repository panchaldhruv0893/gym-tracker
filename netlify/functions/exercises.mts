import type { Config } from "@netlify/functions";
import { EXERCISE_LIBRARY } from "./lib/exercises.mts";
import { json, preflight } from "./lib/http.mts";

export default async (req: Request) => {
  if (req.method === "OPTIONS") return preflight();

  const result = Object.entries(EXERCISE_LIBRARY).map(([id, ex]) => ({ id, ...ex }));

  return json({ exercises: result });
};

export const config: Config = { path: "/api/exercises" };
