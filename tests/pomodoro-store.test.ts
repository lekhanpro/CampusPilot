import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePomodoroStore } from "@/hooks/use-pomodoro-store";

const timer = () => usePomodoroStore.getState();

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-03-10T10:00:00Z") });
  timer().startTimer({ mode: "work", durationMinutes: 25 });
});
afterEach(() => vi.useRealTimers());

it("follows the clock rather than the number of ticks", () => {
  vi.advanceTimersByTime(10 * 60 * 1000);
  timer().tick();
  expect(timer().remainingSeconds).toBe(15 * 60);
});

it("resumes from where it was paused", () => {
  vi.advanceTimersByTime(60 * 1000);
  timer().pause();
  vi.advanceTimersByTime(5 * 60 * 1000);
  timer().resume();
  timer().tick();
  expect(timer()).toMatchObject({ running: true, remainingSeconds: 24 * 60, startedAt: "2026-03-10T10:00:00.000Z" });
});

it("stops at zero", () => {
  vi.advanceTimersByTime(60 * 60 * 1000);
  timer().tick();
  expect(timer().remainingSeconds).toBe(0);
});

it("returns to a full, unstarted timer on reset", () => {
  vi.advanceTimersByTime(60 * 1000);
  timer().reset();
  expect(timer()).toMatchObject({ running: false, remainingSeconds: 25 * 60, startedAt: null, endsAt: null });
  timer().resume();
  expect(timer().running).toBe(false);
});
