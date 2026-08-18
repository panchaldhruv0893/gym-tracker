import { QdrantClient } from "qdrant-client";
import { EXERCISE_LIBRARY } from "./exercises.mts";

let client: QdrantClient | null = null;

export function getQdrantClient(): QdrantClient {
  if (!client) {
    client = new QdrantClient({
      url: process.env.QDRANT_URL,
      apiKey: process.env.QDRANT_API_KEY,
    });
  }
  return client;
}

export async function initializeCollections() {
  const qdrant = getQdrantClient();

  try {
    // Create exercises collection if it doesn't exist
    await qdrant.recreateCollection("exercises", {
      vectors: {
        size: 384, // Using smaller embedding size for cost efficiency
        distance: "Cosine",
      },
    });

    // Upsert exercise embeddings (simplified: using exercise name hash as vector)
    const exerciseVectors = Object.entries(EXERCISE_LIBRARY).map(([id, ex], idx) => ({
      id: idx,
      vector: generateSimpleVector(ex.name, 384),
      payload: {
        id,
        name: ex.name,
        muscle_groups: ex.muscle_groups,
        category: ex.category,
        equipment: ex.equipment,
      },
    }));

    await qdrant.upsert("exercises", {
      points: exerciseVectors,
    });

    // Create coaching context collection
    await qdrant.recreateCollection("coaching_context", {
      vectors: {
        size: 384,
        distance: "Cosine",
      },
    });

    console.log("✅ Qdrant collections initialized");
  } catch (error) {
    console.error("Error initializing Qdrant:", error);
  }
}

// Simplified embedding function (in production, use real embeddings like OpenAI)
function generateSimpleVector(text: string, size: number): number[] {
  const vector = new Array(size).fill(0);
  for (let i = 0; i < text.length; i++) {
    vector[i % size] += text.charCodeAt(i) / 256;
  }
  return vector.map((v) => v / text.length);
}

export async function searchExercises(query: string, limit: number = 5) {
  const qdrant = getQdrantClient();
  const queryVector = generateSimpleVector(query, 384);

  const results = await qdrant.search("exercises", {
    vector: queryVector,
    limit,
  });

  return results.map((r) => r.payload);
}

export async function storeCoachingContext(sessionId: string, context: string) {
  const qdrant = getQdrantClient();
  const vector = generateSimpleVector(context, 384);

  try {
    await qdrant.upsert("coaching_context", {
      points: [
        {
          id: Math.random() * 1000000,
          vector,
          payload: { sessionId, context, timestamp: new Date().toISOString() },
        },
      ],
    });
  } catch (error) {
    console.error("Error storing coaching context:", error);
  }
}
