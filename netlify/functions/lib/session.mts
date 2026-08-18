import { getStore } from "@netlify/blobs";
import type { ChatMessage } from "./coach.mts";

export interface LoggedSet {
  exercise: string;
  set: number;
  total_sets: number;
  weight: number;
  reps: number;
  rpe: number | null;
  notes: string | null;
}

export interface Session {
  id: string;
  user_profile: Record<string, unknown>;
  template_id: string | null;
  started_at: string;
  finished_at?: string;
  sets_logged: LoggedSet[];
  messages: ChatMessage[];
  summary?: string;
}

export function sessionsStore() {
  return getStore("sessions");
}

export async function getSession(sessionId: string): Promise<Session | null> {
  return sessionsStore().get(sessionId, { type: "json" });
}

export async function saveSession(session: Session): Promise<void> {
  await sessionsStore().setJSON(session.id, session);
}
