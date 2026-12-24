import { buildStudyPlanPrompt } from "@/lib/planner-prompt";
import { aiPlanInputSchema } from "@/lib/validation";
import { createPlannerRoute } from "@/services/planner-route";
import { aiStudyPlanOutputSchema } from "@/types/ai";

export const maxDuration = 60;

export const POST = createPlannerRoute({
  input: aiPlanInputSchema,
  output: aiStudyPlanOutputSchema,
  buildPrompt: buildStudyPlanPrompt
});
