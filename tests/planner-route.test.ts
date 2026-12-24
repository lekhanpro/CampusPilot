import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildStudyPlanPrompt } from "@/lib/planner-prompt";
import { createRateLimiter } from "@/lib/rate-limit";
import { env } from "@/lib/env";
import { POST } from "@/app/api/ai/study-plan/route";
import { assignment, attendance, exam, subject } from "./fixtures";

const plan = {
  summary: "Start with the problem set.",
  priorities: [{ title: "Problem set", reason: "Due first", duration_minutes: 60 }],
  schedule: [{ start: "18:00", end: "19:00", focus: "Algorithms", action: "Solve two problems" }],
  risks: [],
  recovery_tips: []
};
const input = {
  mode: "study_plan" as const,
  date: "2026-03-10",
  availableHours: 3,
  weakSubjects: ["Algorithms"],
  notes: "",
  snapshot: { subjects: [subject()], assignments: [assignment()], exams: [exam()], attendanceRecords: attendance(1, 1), classSessions: [], preferences: null }
};

const fetchMock = vi.fn();
let client = 0;

function post(body: unknown, address = `10.0.0.${(client += 1)}`) {
  return POST(new Request("http://localhost/api/ai/study-plan", { method: "POST", headers: { "x-forwarded-for": address }, body: typeof body === "string" ? body : JSON.stringify(body) }));
}
function groqAnswers(content: string) {
  fetchMock.mockImplementationOnce(async () => Response.json({ choices: [{ message: { content } }] }));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  env.groqApiKey = "test-key";
});

describe("study plan route", () => {
  it("returns a validated plan and tells the model which schema to follow", async () => {
    groqAnswers(JSON.stringify(plan));
    const response = await post(input);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(plan);
    const prompt = JSON.parse(fetchMock.mock.calls[0][1].body).messages[1].content;
    expect(prompt).toContain("recovery_tips");
    expect(prompt).toContain("duration_minutes");
  });

  it("asks again when the model answers with the wrong shape", async () => {
    groqAnswers('{"summary":"incomplete"}');
    groqAnswers(JSON.stringify(plan));
    expect((await post(input)).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry or leak a rejected request", async () => {
    fetchMock.mockImplementation(async () => Response.json({ error: { message: "model_decommissioned secret-detail" } }, { status: 400 }));
    const response = await post(input);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("secret-detail");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("separates bad input from a missing configuration", async () => {
    expect((await post("{")).status).toBe(400);
    expect((await post({ ...input, availableHours: 40 })).status).toBe(400);
    env.groqApiKey = "";
    expect((await post(input)).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("limits one client without affecting another", async () => {
    const statuses = [];
    for (let index = 0; index < 11; index += 1) statuses.push((await post("{", "192.0.2.1")).status);
    expect(statuses).toEqual([...Array(10).fill(400), 429]);
    expect((await post("{", "192.0.2.2")).status).toBe(400);
  });
});

it("opens a new rate limit window after the old one ends", () => {
  const isAllowed = createRateLimiter({ limit: 1, windowMs: 1000 });
  expect([isAllowed("a", 0), isAllowed("a", 999), isAllowed("a", 1000)]).toEqual([true, false, true]);
});

describe("planner prompt", () => {
  it("describes open work by name and leaves out ids, finished work and past exams", () => {
    const prompt = buildStudyPlanPrompt({
      ...input,
      snapshot: {
        ...input.snapshot,
        assignments: [assignment(), assignment({ title: "Finished", status: "completed" }), assignment({ title: "Late", due_date: "2026-03-01" })],
        exams: [exam(), exam({ title: "Old quiz", exam_date: "2026-02-01" })]
      }
    });
    expect(prompt).toContain("Today: Tuesday 2026-03-10");
    expect(prompt).toContain("Problem set (Algorithms), due 2026-03-10");
    expect(prompt).toContain("Late (Algorithms), due 2026-03-01 (overdue)");
    expect(prompt).toContain("Algorithms: 50% of 2 classes, target 75% (below target)");
    expect(prompt).not.toMatch(/Finished|Old quiz|user_a|subject_1|assignment_1/);
  });
});
