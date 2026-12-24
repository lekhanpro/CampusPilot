"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_POMODORO, TIMER_STORAGE_KEY } from "@/lib/constants";
import { createId } from "@/lib/id";
import type { PomodoroSessionType } from "@/types/entities";

type TimerConfig = {
  mode: PomodoroSessionType;
  durationMinutes: number;
  linkedSubjectId: string | null;
  linkedAssignmentId: string | null;
};

type TimerProgress = {
  remainingSeconds: number;
  running: boolean;
  /** Wall-clock finish time while running. The countdown follows this, not the number of ticks. */
  endsAt: number | null;
  startedAt: string | null;
  sessionId: string | null;
};

type PomodoroState = TimerConfig &
  TimerProgress & {
    startTimer: (config: Partial<TimerConfig>) => void;
    linkTimer: (links: Partial<Pick<TimerConfig, "linkedSubjectId" | "linkedAssignmentId">>) => void;
    tick: () => void;
    pause: () => void;
    resume: () => void;
    reset: () => void;
  };

function secondsUntil(endsAt: number) {
  return Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
}

function idle(durationMinutes: number): TimerProgress {
  return { remainingSeconds: durationMinutes * 60, running: false, endsAt: null, startedAt: null, sessionId: null };
}

export const usePomodoroStore = create<PomodoroState>()(
  persist(
    (set, get) => ({
      mode: "work",
      durationMinutes: DEFAULT_POMODORO.work,
      linkedSubjectId: null,
      linkedAssignmentId: null,
      ...idle(DEFAULT_POMODORO.work),
      startTimer: (config) => {
        const durationMinutes = config.durationMinutes ?? get().durationMinutes;
        set({
          ...config,
          durationMinutes,
          remainingSeconds: durationMinutes * 60,
          running: true,
          endsAt: Date.now() + durationMinutes * 60_000,
          startedAt: new Date().toISOString(),
          sessionId: createId("pomodoro")
        });
      },
      linkTimer: (links) => set(links),
      tick: () => {
        const { running, endsAt, remainingSeconds } = get();
        if (!running || endsAt === null) return;
        const next = secondsUntil(endsAt);
        if (next !== remainingSeconds) set({ remainingSeconds: next });
      },
      pause: () => {
        const { endsAt } = get();
        if (endsAt === null) return;
        set({ running: false, endsAt: null, remainingSeconds: secondsUntil(endsAt) });
      },
      resume: () => {
        const { running, remainingSeconds, startedAt } = get();
        if (running || !startedAt) return;
        set({ running: true, endsAt: Date.now() + remainingSeconds * 1000 });
      },
      reset: () => set((state) => idle(state.durationMinutes))
    }),
    {
      name: TIMER_STORAGE_KEY,
      version: 1,
      // Version 0 had no finish time, so a timer stored by it cannot be continued.
      migrate: (stored) => {
        const previous = stored as Partial<TimerConfig>;
        const durationMinutes = previous.durationMinutes ?? DEFAULT_POMODORO.work;
        return {
          mode: previous.mode ?? "work",
          durationMinutes,
          linkedSubjectId: previous.linkedSubjectId ?? null,
          linkedAssignmentId: previous.linkedAssignmentId ?? null,
          ...idle(durationMinutes)
        } as PomodoroState;
      }
    }
  )
);
