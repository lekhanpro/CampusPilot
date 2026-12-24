import type { Assignment, AttendanceRecord, Exam, Note, PomodoroSession, Subject } from "@/types/entities";

const base = {
  user_id: "user_a",
  created_at: "2026-03-01T08:00:00.000Z",
  updated_at: "2026-03-01T08:00:00.000Z",
  deleted_at: null
};

export function subject(values: Partial<Subject> = {}): Subject {
  return { ...base, id: "subject_1", name: "Algorithms", teacher: "", color: "#2563eb", attendance_target: 75, ...values };
}

export function assignment(values: Partial<Assignment> = {}): Assignment {
  return {
    ...base,
    id: "assignment_1",
    subject_id: "subject_1",
    title: "Problem set",
    description: "",
    due_date: "2026-03-10",
    priority: "medium",
    status: "pending",
    estimated_minutes: 60,
    ...values
  };
}

export function exam(values: Partial<Exam> = {}): Exam {
  return { ...base, id: "exam_1", subject_id: "subject_1", title: "Mid-sem", exam_date: "2026-03-20", syllabus: "", prep_status: "", ...values };
}

export function note(values: Partial<Note> = {}): Note {
  return { ...base, id: "note_1", subject_id: null, title: "Note", content: "", tags: [], ...values };
}

export function focusSession(values: Partial<PomodoroSession> = {}): PomodoroSession {
  return {
    ...base,
    id: "pomodoro_1",
    subject_id: "subject_1",
    assignment_id: null,
    session_type: "work",
    duration_minutes: 25,
    completed: true,
    started_at: "2026-03-10T18:00:00.000Z",
    ended_at: null,
    ...values
  };
}

export function attendance(attended: number, missed: number): AttendanceRecord[] {
  return Array.from({ length: attended + missed }, (_, index) => ({
    ...base,
    id: `attendance_${index}`,
    subject_id: "subject_1",
    date: "2026-03-02",
    status: index < attended ? "attended" : "missed"
  }));
}
