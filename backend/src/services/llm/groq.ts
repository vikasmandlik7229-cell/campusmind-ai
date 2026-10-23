import type { ZodType } from "zod";
import { env } from "../../config/env";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

interface GroqResponse {
  choices: { message: { content: string } }[];
}

function extractJson(raw: string): unknown {
  // Strip ```json ... ``` fences in case the model wraps its output despite instructions.
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  return JSON.parse(cleaned);
}

/** Single-turn text completion used by the LangGraph node functions. No model is trained here —
 * this only calls Groq's hosted inference API (OpenAI-compatible) at request time. */
export async function complete(systemPrompt: string, userPrompt: string, maxTokens = 1024): Promise<string> {
  if (!env.groqApiKey) {
    throw new Error("GROQ_API_KEY is not set. Add it to backend/.env to enable the AI assistant.");
  }

  const res = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.groqApiKey}`,
    },
    body: JSON.stringify({
      model: env.groqModel,
      max_tokens: maxTokens,
      // gpt-oss is a reasoning model that spends tokens on hidden chain-of-thought before
      // answering; "low" keeps that overhead small relative to maxTokens.
      reasoning_effort: "low",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq chat completion failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as GroqResponse;
  return json.choices[0]?.message.content ?? "";
}

/** Like `complete`, but requests JSON-mode output and validates it against `schema`, for nodes
 * that need a structured decision (e.g. intent classification) rather than free text. */
export async function completeStructured<T>(
  systemPrompt: string,
  userPrompt: string,
  schema: ZodType<T>,
  maxTokens = 200,
): Promise<T> {
  if (!env.groqApiKey) {
    throw new Error("GROQ_API_KEY is not set. Add it to backend/.env to enable the AI assistant.");
  }

  const res = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.groqApiKey}`,
    },
    body: JSON.stringify({
      model: env.groqModel,
      max_tokens: maxTokens,
      reasoning_effort: "low",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Groq structured completion failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as GroqResponse;
  const raw = json.choices[0]?.message.content ?? "{}";
  return schema.parse(extractJson(raw));
}
