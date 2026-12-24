import { NextResponse } from "next/server";
import type { z } from "zod";
import { createRateLimiter } from "@/lib/rate-limit";
import { generateGroqJson, PlannerNotConfiguredError } from "@/services/groq";

const MAX_BODY_CHARS = 1_000_000;

// The planner is open to guests, so the shared Groq quota needs some protection.
const isAllowed = createRateLimiter({ limit: 10, windowMs: 10 * 60 * 1000 });

function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
}

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export function createPlannerRoute<Input extends z.ZodType, Output extends z.ZodType>({
  input,
  output,
  buildPrompt
}: {
  input: Input;
  output: Output;
  buildPrompt: (body: z.infer<Input>) => string;
}) {
  return async function POST(request: Request) {
    if (!isAllowed(clientKey(request))) {
      return fail("Too many plans requested. Try again in a few minutes.", 429);
    }

    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) return fail("The request is too large.", 413);

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return fail("The request is not valid JSON.", 400);
    }

    const body = input.safeParse(json);
    if (!body.success) {
      const issue = body.error.issues[0];
      return fail(`Invalid planner input at ${issue.path.join(".") || "request"}: ${issue.message}`, 400);
    }

    try {
      return NextResponse.json(await generateGroqJson(buildPrompt(body.data), output));
    } catch (error) {
      if (error instanceof PlannerNotConfiguredError) {
        return fail("The AI planner is not configured on this server.", 503);
      }
      console.error("Planner request failed", error);
      return fail("The AI planner could not produce a plan right now. Try again shortly.", 502);
    }
  };
}
