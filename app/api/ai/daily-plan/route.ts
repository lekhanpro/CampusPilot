import { buildDailyPlanPrompt } from "@/lib/planner-prompt";
import { aiDailyPlanInputSchema } from "@/lib/validation";
import { createPlannerRoute } from "@/services/planner-route";
import { aiDailyPlanOutputSchema } from "@/types/ai";

export const maxDuration = 60;

export const POST = createPlannerRoute({
  input: aiDailyPlanInputSchema,
  output: aiDailyPlanOutputSchema,
  buildPrompt: buildDailyPlanPrompt
});
