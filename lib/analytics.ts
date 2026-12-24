import { addDays, eachDayOfInterval, endOfWeek, format, startOfWeek } from "date-fns";
import { toDateKey } from "@/lib/time";
import type { Assignment, AttendanceRecord, Exam, PomodoroSession, Subject } from "@/types/entities";
import { getAttendanceMetrics } from "@/lib/attendance";

/** Minutes of completed focus work. Breaks are recorded as sessions too, but are not focus time. */
export function sumFocusMinutes(sessions: PomodoroSession[]) {
  return sessions
    .filter((session) => !session.deleted_at && session.completed && session.session_type === "work")
    .reduce((sum, session) => sum + session.duration_minutes, 0);
}

export function getFocusMinutesOn(sessions: PomodoroSession[], dateKey: string) {
  return sumFocusMinutes(sessions.filter((session) => toDateKey(session.started_at) === dateKey));
}

export function getWeeklyProductivity(assignments: Assignment[], sessions: PomodoroSession[]) {
  const end = endOfWeek(new Date(), { weekStartsOn: 1 });
  const start = startOfWeek(new Date(), { weekStartsOn: 1 });
  return eachDayOfInterval({ start, end }).map((day) => {
    const key = format(day, "yyyy-MM-dd");
    const completedTasks = assignments.filter(
      (assignment) => !assignment.deleted_at && assignment.status === "completed" && toDateKey(assignment.updated_at) === key
    ).length;

    return {
      day: format(day, "EEE"),
      completedTasks,
      focusMinutes: getFocusMinutesOn(sessions, key)
    };
  });
}

export function getSubjectProgress(subjects: Subject[], assignments: Assignment[], sessions: PomodoroSession[]) {
  return subjects.map((subject) => {
    const completedAssignments = assignments.filter(
      (assignment) => !assignment.deleted_at && assignment.subject_id === subject.id && assignment.status === "completed"
    ).length;
    const focusMinutes = sumFocusMinutes(sessions.filter((session) => session.subject_id === subject.id));
    return {
      subject: subject.name,
      completedAssignments,
      focusHours: Math.round((focusMinutes / 60) * 10) / 10
    };
  });
}

export function getAttendanceChart(subjects: Subject[], records: AttendanceRecord[]) {
  return subjects.map((subject) => {
    const metrics = getAttendanceMetrics(subject, records);
    return {
      subject: subject.name,
      attendance: metrics.percentage,
      threshold: metrics.threshold
    };
  });
}

export function getWorkloadOverview(assignments: Assignment[], exams: Exam[]) {
  return Array.from({ length: 14 }, (_, index) => {
    const day = addDays(new Date(), index);
    const date = format(day, "yyyy-MM-dd");
    return {
      date: format(day, "MMM d"),
      assignments: assignments.filter(
        (assignment) => !assignment.deleted_at && assignment.status !== "completed" && assignment.due_date === date
      ).length,
      exams: exams.filter((exam) => !exam.deleted_at && exam.exam_date === date).length
    };
  });
}
