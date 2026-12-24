"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { BrainCircuit, RefreshCcw, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { PlanView } from "@/components/plan-view";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAppSnapshot, useStudyPlans } from "@/hooks/use-app-data";
import { useAuth } from "@/hooks/use-auth";
import { createId } from "@/lib/id";
import { getTodayKey, nowIso } from "@/lib/time";
import { removeEntity, upsertEntity } from "@/services/local-store";

type PlanMode = "study_plan" | "prioritization" | "recovery";

export default function AiPlannerPage() {
  const { localUserId } = useAuth();
  const snapshot = useAppSnapshot();
  const studyPlans = useStudyPlans();
  const [mode, setMode] = useState<PlanMode>("study_plan");
  const [availableHours, setAvailableHours] = useState(3);
  const [dailyDate, setDailyDate] = useState(getTodayKey());
  const [weakSubjects, setWeakSubjects] = useState("");
  const [notes, setNotes] = useState("");

  const planMutation = useMutation({
    mutationFn: async (kind: "study" | "daily") => {
      const { subjects, assignments, exams, attendanceRecords, classSessions, preferences } = snapshot;
      const shared = { subjects, assignments, exams, classSessions, preferences };
      const input =
        kind === "study"
          ? { mode, date: getTodayKey(), availableHours, weakSubjects: weakSubjects.split(",").map((item) => item.trim()).filter(Boolean), notes }
          : { date: dailyDate, availableHours };

      const response = await fetch(kind === "study" ? "/api/ai/study-plan" : "/api/ai/daily-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, snapshot: kind === "study" ? { ...shared, attendanceRecords } : shared })
      }).catch(() => {
        throw new Error("The AI planner needs an internet connection.");
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? `The AI planner failed with status ${response.status}.`);

      const now = nowIso();
      const plan = await upsertEntity("studyPlans", {
        id: createId("plan"),
        user_id: localUserId,
        title: kind === "study" ? `${mode.replace("_", " ")} ${new Date().toLocaleString()}` : `daily plan ${dailyDate}`,
        input_snapshot_json: JSON.stringify(input),
        output_json: JSON.stringify(data),
        created_at: now,
        updated_at: now,
        deleted_at: null
      });
      return plan.output_json;
    }
  });
  const pendingKind = planMutation.isPending ? planMutation.variables : null;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader title="AI Planner" description="Groq-powered study planning grounded in your actual timetable, deadlines, exams, and attendance risk." />

        <div className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Generate plan</CardTitle>
                <CardDescription>Choose a planning mode, set your available hours, and add any relevant context.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field label="Planning mode">
                <Select value={mode} onChange={(event) => setMode(event.target.value as PlanMode)}>
                  <option value="study_plan">Study plan</option>
                  <option value="prioritization">Smart prioritization</option>
                  <option value="recovery">Recovery plan</option>
                </Select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Available hours"><Input type="number" min={1} max={16} value={availableHours} onChange={(event) => setAvailableHours(Number(event.target.value))} /></Field>
                <Field label="Daily plan date"><Input type="date" value={dailyDate} onChange={(event) => setDailyDate(event.target.value)} /></Field>
              </div>
              <Field label="Weak subjects"><Input value={weakSubjects} onChange={(event) => setWeakSubjects(event.target.value)} placeholder="maths, dbms, physics" /></Field>
              <Field label="Additional context"><Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Mention energy level, backlog, upcoming viva, or attendance concerns." /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Button onClick={() => planMutation.mutate("study")} disabled={planMutation.isPending} className="gap-2"><BrainCircuit className="h-4 w-4" />{pendingKind === "study" ? "Generating..." : "Generate plan"}</Button>
                <Button variant="outline" onClick={() => planMutation.mutate("daily")} disabled={planMutation.isPending || !dailyDate} className="gap-2"><RefreshCcw className="h-4 w-4" />{pendingKind === "daily" ? "Building..." : "Generate daily plan"}</Button>
              </div>
              {planMutation.error ? <p role="alert" className="text-sm text-destructive">{planMutation.error.message}</p> : null}
              <p className="text-xs text-muted-foreground">Your subjects, open assignments, exams, timetable and attendance totals are sent to Groq to write the plan. Saved notes are not sent.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Generated output</CardTitle>
                <CardDescription>The latest plan. A copy is kept in the history below.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {planMutation.data ? (
                <PlanView json={planMutation.data} />
              ) : (
                <EmptyState title="No generated plan yet" description="Request a study plan, daily plan, prioritization, or recovery schedule." />
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Saved plan history</CardTitle>
              <CardDescription>Each generated plan is saved locally and synced when you are signed in.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {studyPlans.length === 0 ? (
              <EmptyState title="No saved plans" description="Generated plans will be stored here." />
            ) : (
              [...studyPlans].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((plan) => (
                <div key={plan.id} className="rounded-2xl border border-border/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">{plan.title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{new Date(plan.created_at).toLocaleString()}</p>
                    </div>
                    <Button variant="outline" size="icon" aria-label={`Delete ${plan.title}`} onClick={() => void removeEntity("studyPlans", plan.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <details className="mt-4 rounded-xl bg-muted/50 p-3 text-sm">
                    <summary className="font-medium">View plan</summary>
                    <div className="mt-3"><PlanView json={plan.output_json} /></div>
                  </details>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

