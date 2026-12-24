import { z } from "zod";
import { env, hasGroqEnv } from "@/lib/env";

const MAX_ATTEMPTS = 2;
const REQUEST_TIMEOUT_MS = 25_000;

type GroqResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
};

export class PlannerNotConfiguredError extends Error {}

function extractJsonBlock(content: string) {
  const firstBrace = content.indexOf("{");
  const lastBrace = content.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Model did not return JSON.");
  }
  return content.slice(firstBrace, lastBrace + 1);
}

/** Asks Groq for JSON and only returns it once it satisfies `schema`. */
export async function generateGroqJson<T extends z.ZodType>(prompt: string, schema: T): Promise<z.infer<T>> {
  if (!hasGroqEnv()) {
    throw new PlannerNotConfiguredError("GROQ_API_KEY is not configured.");
  }

  const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${env.groqApiKey}`
        },
        body: JSON.stringify({
          model: env.groqModel,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "You are CampusPilot's study planning engine. Return only strict JSON with practical time-aware planning. No markdown."
            },
            {
              role: "user",
              content: `${prompt}\nReturn one JSON object that matches this JSON Schema:\n${jsonSchema}`
            }
          ]
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
    } catch (error) {
      lastError = error;
      continue;
    }

    // A rejected key, unknown model or rate limit will not get better by asking again right away.
    // Groq answers 400 "json_validate_failed" when the model produced broken JSON; that can.
    if (!response.ok) {
      const detail = await response.text();
      lastError = new Error(`Groq request failed with ${response.status}: ${detail.slice(0, 300)}`);
      if (response.status < 500 && !detail.includes("json_validate_failed")) break;
      continue;
    }

    try {
      const data = (await response.json()) as GroqResponse;
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("Groq returned an empty response.");
      return schema.parse(JSON.parse(extractJsonBlock(content)));
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error("Groq generation failed.");
}
