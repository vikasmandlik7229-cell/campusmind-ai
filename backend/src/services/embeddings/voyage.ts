import { env } from "../../config/env";

const VOYAGE_API_URL = "https://api.voyageai.com/v1/embeddings";

interface VoyageResponse {
  data: { embedding: number[]; index: number }[];
}

/**
 * Embeds text via the Voyage AI hosted API. No model is trained or fine-tuned —
 * this only calls a pretrained embeddings endpoint at request time.
 */
async function embed(texts: string[], inputType: "document" | "query"): Promise<number[][]> {
  if (!env.voyageApiKey) {
    throw new Error("VOYAGE_API_KEY is not set. Add it to backend/.env to enable embeddings.");
  }

  const res = await fetch(VOYAGE_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.voyageApiKey}`,
    },
    body: JSON.stringify({
      input: texts,
      model: env.voyageModel,
      input_type: inputType,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Voyage embeddings request failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as VoyageResponse;
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

export function embedDocuments(texts: string[]): Promise<number[][]> {
  return embed(texts, "document");
}

export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embed([text], "query");
  return vector;
}
