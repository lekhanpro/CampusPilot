"use client";

import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { usePomodoroStore } from "@/hooks/use-pomodoro-store";
import { nowIso } from "@/lib/time";
import { upsertEntity } from "@/services/local-store";

/** Keeps the timer going, and records finished sessions, whichever page is open. */
export function PomodoroRunner() {
  const { localUserId, ready } = useAuth();
  const running = usePomodoroStore((state) => state.running);

  useEffect(() => {
    if (!running || !ready) return;

    const advance = () => {
      const store = usePomodoroStore.getState();
      store.tick();
      const timer = usePomodoroStore.getState();
      if (!timer.running || timer.remainingSeconds > 0 || !timer.startedAt || !timer.sessionId || !timer.endsAt) return;

      store.reset();
      upsertEntity("pomodoroSessions", {
        id: timer.sessionId,
        user_id: localUserId,
        subject_id: timer.linkedSubjectId,
        assignment_id: timer.linkedAssignmentId,
        session_type: timer.mode,
        duration_minutes: timer.durationMinutes,
        completed: true,
        started_at: timer.startedAt,
        ended_at: new Date(timer.endsAt).toISOString(),
        created_at: timer.startedAt,
        updated_at: nowIso(),
        deleted_at: null
      }).catch((error) => console.error("Could not save the focus session", error));
    };

    advance();
    const interval = window.setInterval(advance, 1000);
    return () => window.clearInterval(interval);
  }, [localUserId, ready, running]);

  return null;
}
