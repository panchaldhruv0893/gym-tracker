export interface Exercise {
  name: string;
  muscle_groups: string[];
  category: "compound" | "accessory";
  equipment: string;
  default_sets: number;
  default_reps: string;
  rest_seconds: number;
}

export const EXERCISE_LIBRARY: Record<string, Exercise> = {
  // Compound lifts
  barbell_back_squat: {
    name: "Barbell back squat",
    muscle_groups: ["quads", "glutes", "hamstrings", "core"],
    category: "compound",
    equipment: "barbell",
    default_sets: 4,
    default_reps: "5-8",
    rest_seconds: 180,
  },
  barbell_bench_press: {
    name: "Barbell bench press",
    muscle_groups: ["chest", "shoulders", "triceps"],
    category: "compound",
    equipment: "barbell",
    default_sets: 4,
    default_reps: "5-8",
    rest_seconds: 180,
  },
  conventional_deadlift: {
    name: "Conventional deadlift",
    muscle_groups: ["hamstrings", "glutes", "back", "core"],
    category: "compound",
    equipment: "barbell",
    default_sets: 3,
    default_reps: "3-5",
    rest_seconds: 240,
  },
  overhead_press: {
    name: "Overhead press",
    muscle_groups: ["shoulders", "triceps", "core"],
    category: "compound",
    equipment: "barbell",
    default_sets: 4,
    default_reps: "5-8",
    rest_seconds: 150,
  },
  barbell_row: {
    name: "Barbell row",
    muscle_groups: ["back", "biceps", "core"],
    category: "compound",
    equipment: "barbell",
    default_sets: 4,
    default_reps: "6-10",
    rest_seconds: 150,
  },
  romanian_deadlift: {
    name: "Romanian deadlift",
    muscle_groups: ["hamstrings", "glutes", "back"],
    category: "compound",
    equipment: "barbell",
    default_sets: 4,
    default_reps: "6-10",
    rest_seconds: 120,
  },
  // Accessory movements
  dumbbell_lateral_raise: {
    name: "Dumbbell lateral raise",
    muscle_groups: ["shoulders"],
    category: "accessory",
    equipment: "dumbbells",
    default_sets: 3,
    default_reps: "12-15",
    rest_seconds: 60,
  },
  leg_curl: {
    name: "Leg curl",
    muscle_groups: ["hamstrings"],
    category: "accessory",
    equipment: "machine",
    default_sets: 3,
    default_reps: "10-12",
    rest_seconds: 60,
  },
  leg_extension: {
    name: "Leg extension",
    muscle_groups: ["quads"],
    category: "accessory",
    equipment: "machine",
    default_sets: 3,
    default_reps: "10-12",
    rest_seconds: 60,
  },
  cable_fly: {
    name: "Cable fly",
    muscle_groups: ["chest"],
    category: "accessory",
    equipment: "cable",
    default_sets: 3,
    default_reps: "12-15",
    rest_seconds: 60,
  },
  lat_pulldown: {
    name: "Lat pulldown",
    muscle_groups: ["back", "biceps"],
    category: "accessory",
    equipment: "cable",
    default_sets: 3,
    default_reps: "8-12",
    rest_seconds: 90,
  },
  tricep_pushdown: {
    name: "Tricep pushdown",
    muscle_groups: ["triceps"],
    category: "accessory",
    equipment: "cable",
    default_sets: 3,
    default_reps: "10-15",
    rest_seconds: 60,
  },
  barbell_curl: {
    name: "Barbell curl",
    muscle_groups: ["biceps"],
    category: "accessory",
    equipment: "barbell",
    default_sets: 3,
    default_reps: "8-12",
    rest_seconds: 60,
  },
  calf_raise: {
    name: "Calf raise",
    muscle_groups: ["calves"],
    category: "accessory",
    equipment: "machine",
    default_sets: 3,
    default_reps: "12-20",
    rest_seconds: 60,
  },
  face_pull: {
    name: "Face pull",
    muscle_groups: ["rear_delts", "upper_back"],
    category: "accessory",
    equipment: "cable",
    default_sets: 3,
    default_reps: "15-20",
    rest_seconds: 60,
  },
};

export interface WorkoutTemplate {
  name: string;
  focus: string[];
  exercises: string[];
}

// Workout templates — the coach uses these as starting points and adapts
export const TEMPLATES: Record<string, WorkoutTemplate> = {
  push: {
    name: "Push day",
    focus: ["chest", "shoulders", "triceps"],
    exercises: [
      "barbell_bench_press",
      "overhead_press",
      "cable_fly",
      "dumbbell_lateral_raise",
      "tricep_pushdown",
    ],
  },
  pull: {
    name: "Pull day",
    focus: ["back", "biceps"],
    exercises: ["barbell_row", "lat_pulldown", "face_pull", "barbell_curl"],
  },
  legs: {
    name: "Leg day",
    focus: ["quads", "hamstrings", "glutes", "calves"],
    exercises: [
      "barbell_back_squat",
      "romanian_deadlift",
      "leg_extension",
      "leg_curl",
      "calf_raise",
    ],
  },
  upper: {
    name: "Upper body",
    focus: ["chest", "back", "shoulders", "arms"],
    exercises: [
      "barbell_bench_press",
      "barbell_row",
      "overhead_press",
      "lat_pulldown",
      "barbell_curl",
      "tricep_pushdown",
    ],
  },
  lower: {
    name: "Lower body",
    focus: ["quads", "hamstrings", "glutes", "calves"],
    exercises: [
      "barbell_back_squat",
      "conventional_deadlift",
      "leg_extension",
      "leg_curl",
      "calf_raise",
    ],
  },
};

export function buildWorkoutContext(templateId: string): string {
  const template = TEMPLATES[templateId];
  if (!template) return "";

  const lines = [`Workout: ${template.name}`, `Focus: ${template.focus.join(", ")}`, ""];
  for (const exId of template.exercises) {
    const ex = EXERCISE_LIBRARY[exId];
    lines.push(
      `- ${ex.name}: ${ex.default_sets} sets x ${ex.default_reps} reps, ` +
        `${ex.rest_seconds}s rest (${ex.muscle_groups.join(", ")})`,
    );
  }
  return lines.join("\n");
}
