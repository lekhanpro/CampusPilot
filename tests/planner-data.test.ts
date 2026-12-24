import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFocusMinutesOn, getWeeklyProductivity, getWorkloadOverview } from "@/lib/analytics";
import { getAttendanceMetrics } from "@/lib/attendance";
import { getAssignmentStatus, getOverdueAssignments, getUpcomingAssignments, sortExams } from "@/lib/schedule";
import { getMonthGrid } from "@/lib/time";
import { assignment, attendance, exam, focusSession, subject } from "./fixtures";

beforeEach(() => {
  vi.useFakeTimers();
  // 21:00 on Tuesday 10 March in Los Angeles, already Wednesday in UTC.
  vi.setSystemTime(new Date("2026-03-11T04:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("attendance", () => {
  it("is on track with no records", () => {
    expect(getAttendanceMetrics(subject(), [])).toMatchObject({ total: 0, warning: false, classesNeeded: 0 });
  });

  it("does not round a shortfall up to the target", () => {
    // 149 of 200 is 74.5%, which used to be shown as 75% and on track.
    expect(getAttendanceMetrics(subject(), attendance(149, 51))).toMatchObject({ percentage: 74.5, warning: true, classesNeeded: 4 });
  });

  it("reports classes needed that really reach the target", () => {
    const { attended, total, classesNeeded } = getAttendanceMetrics(subject(), attendance(5, 5));
    expect(classesNeeded).toBe(10);
    expect((attended + classesNeeded!) / (total + classesNeeded!)).toBe(0.75);
    expect((attended + classesNeeded! - 1) / (total + classesNeeded! - 1)).toBeLessThan(0.75);
  });

  it("says a 100% target is out of reach instead of dividing by zero", () => {
    expect(getAttendanceMetrics(subject({ attendance_target: 100 }), attendance(9, 1)).classesNeeded).toBeNull();
    expect(getAttendanceMetrics(subject({ attendance_target: 100 }), attendance(9, 0)).classesNeeded).toBe(0);
  });
});

describe("focus time", () => {
  it("belongs to the local day it started on", () => {
    const evening = focusSession({ started_at: "2026-03-11T03:00:00.000Z" });
    expect(getFocusMinutesOn([evening], "2026-03-10")).toBe(25);
    expect(getFocusMinutesOn([evening], "2026-03-11")).toBe(0);
  });

  it("does not count breaks", () => {
    const sessions = [focusSession(), focusSession({ id: "break", session_type: "short_break", duration_minutes: 5 })];
    expect(getFocusMinutesOn(sessions, "2026-03-10")).toBe(25);
    expect(getWeeklyProductivity([], sessions).map((day) => day.focusMinutes)).toEqual([0, 25, 0, 0, 0, 0, 0]);
  });
});

describe("schedule", () => {
  it("starts the workload on the local day", () => {
    const [today, tomorrow] = getWorkloadOverview([assignment(), assignment({ id: "done", status: "completed" })], [exam({ exam_date: "2026-03-11" })]);
    expect(today).toEqual({ date: "Mar 10", assignments: 1, exams: 0 });
    expect(tomorrow).toEqual({ date: "Mar 11", assignments: 0, exams: 1 });
  });

  it("splits open work into overdue and upcoming", () => {
    const items = [assignment({ id: "late", due_date: "2026-03-09" }), assignment({ id: "today" }), assignment({ id: "done", due_date: "2026-03-01", status: "completed" })];
    expect(getOverdueAssignments(items).map((item) => item.id)).toEqual(["late"]);
    expect(getUpcomingAssignments(items).map((item) => item.id)).toEqual(["today"]);
  });

  it("derives overdue from the due date", () => {
    expect(getAssignmentStatus(assignment({ due_date: "2026-03-09" }))).toBe("overdue");
    expect(getAssignmentStatus(assignment({ due_date: "2026-04-01", status: "overdue" }))).toBe("pending");
    expect(getAssignmentStatus(assignment({ due_date: "2026-03-09", status: "completed" }))).toBe("completed");
  });

  it("puts past exams after upcoming ones", () => {
    const dates = ["2026-02-01", "2026-04-01", "2026-03-10", "2026-03-01"];
    expect(sortExams(dates.map((exam_date) => exam({ exam_date }))).map((item) => item.exam_date)).toEqual(["2026-03-10", "2026-04-01", "2026-03-01", "2026-02-01"]);
  });

  it("lays the month out in whole weeks from Monday", () => {
    const days = getMonthGrid(new Date(2026, 2, 15));
    expect(days.length % 7).toBe(0);
    expect(days[0].getDay()).toBe(1);
  });
});
