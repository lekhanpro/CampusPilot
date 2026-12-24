import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { entitySchemas } from "@/lib/validation";
import { aiStudyPlanOutputSchema } from "@/types/ai";

type Collections = Record<keyof typeof entitySchemas, Array<{ id: string; data: Record<string, unknown> }>>;
const { collections } = JSON.parse(readFileSync("firebase/demo/campuspilot-demo-firestore.json", "utf8")) as { collections: Collections };

it.each(Object.keys(entitySchemas) as Array<keyof typeof entitySchemas>)("demo %s match the app's schema", (name) => {
  expect(collections[name].length).toBeGreaterThan(0);
  for (const { data } of collections[name]) expect(() => entitySchemas[name].parse(data)).not.toThrow();
});

it("demo study plans can be displayed", () => {
  for (const { data } of collections.studyPlans) {
    expect(aiStudyPlanOutputSchema.safeParse(JSON.parse(String(data.output_json))).success).toBe(true);
  }
});
