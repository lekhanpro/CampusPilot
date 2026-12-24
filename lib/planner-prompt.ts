import { getAttendanceMetrics } from "@/lib/attendance";
import { weekDayLabels } from "@/lib/schedule";
import type { AiDailyPlanInput, AiPlanInput, Assignment, ClassSession, Exam, Subject } from "@/types/entities";

// The model only sees what planning needs: names instead of ids, open work, and future exams.
// That keeps prompts small and keeps account ids and timestamps out of a third-party service.

function subjectNames(subjects: Subject[]) {
  const names = new Map(subjects.map((subject) => [subject.id, subject.name]));
  return (id: string | null | undefined) => (id && names.get(id)) || "General";
}

function list(rows: string[]) {
  return rows.length ? rows.map((row) => `- ${row}`).join("\n") : "- none";
}

function describeAssignments(assignments: Assignment[], subjects: Subject[], today: string) {
  const name = subjectNames(subjects);
  return list(
    assignments
      .filter((item) => !item.deleted_at && item.status !== "completed")
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
      .slice(0, 40)
      .map(
        (item) =>
          `${item.title} (${name(item.subject_id)}), due ${item.due_date}${item.due_date < today ? " (overdue)" : ""}, ` +
          `${item.priority} priority, about ${item.estimated_minutes} min${item.description ? `: ${item.description.slice(0, 200)}` : ""}`
      )
  );
}

function describeExams(exams: Exam[], subjects: Subject[], today: string) {
  const name = subjectNames(subjects);
  return list(
    exams
      .filter((item) => !item.deleted_at && item.exam_date >= today)
      .sort((a, b) => a.exam_date.localeCompare(b.exam_date))
      .slice(0, 20)
      .map((item) => {
        const syllabus = item.syllabus ? `; syllabus: ${item.syllabus.slice(0, 300)}` : "";
        const status = item.prep_status ? `; preparation: ${item.prep_status.slice(0, 300)}` : "";
        return `${item.title} (${name(item.subject_id)}) on ${item.exam_date}${syllabus}${status}`;
      })
  );
}

function describeClasses(sessions: ClassSession[], subjects: Subject[]) {
  const name = subjectNames(subjects);
  return list(
    sessions
      .filter((item) => !item.deleted_at)
      .sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time))
      .map((item) => `${weekDayLabels[item.day_of_week]} ${item.start_time}-${item.end_time} ${name(item.subject_id)}`)
  );
}

function describePreferences(preferences: AiPlanInput["snapshot"]["preferences"]) {
  if (!preferences) return "none";
  return (
    `study between ${preferences.study_start_hour}:00 and ${preferences.study_end_hour}:00, ` +
    `${preferences.preferred_session_minutes} minute sessions, ${preferences.focus_intensity} intensity`
  );
}

function weekday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function buildStudyPlanPrompt({ mode, date, availableHours, weakSubjects, notes, snapshot }: AiPlanInput) {
  const attendance = snapshot.subjects
    .map((subject) => ({ subject, metrics: getAttendanceMetrics(subject, snapshot.attendanceRecords) }))
    .filter(({ metrics }) => metrics.total > 0)
    .map(
      ({ subject, metrics }) =>
        `${subject.name}: ${metrics.percentage}% of ${metrics.total} classes, target ${metrics.threshold}%${metrics.warning ? " (below target)" : ""}`
    );

  return `Generate a ${mode.replace("_", " ")} for a student.
Today: ${weekDayLabels[weekday(date)]} ${date}
Available study hours today: ${availableHours}
Weak subjects: ${weakSubjects.join(", ") || "none stated"}
Planner notes: ${notes || "none"}
Preferences: ${describePreferences(snapshot.preferences)}
Subjects: ${snapshot.subjects.map((subject) => subject.name).join(", ") || "none"}
Open assignments:
${describeAssignments(snapshot.assignments, snapshot.subjects, date)}
Upcoming exams:
${describeExams(snapshot.exams, snapshot.subjects, date)}
Attendance:
${list(attendance)}
Weekly timetable:
${describeClasses(snapshot.classSessions, snapshot.subjects)}
Return concise, actionable steps with realistic time blocks and reasons.`;
}

export function buildDailyPlanPrompt({ date, availableHours, snapshot }: AiDailyPlanInput) {
  const day = weekday(date);
  return `Generate a day plan for ${weekDayLabels[day]} ${date}.
Available hours: ${availableHours}
Preferences: ${describePreferences(snapshot.preferences)}
Subjects: ${snapshot.subjects.map((subject) => subject.name).join(", ") || "none"}
Open assignments:
${describeAssignments(snapshot.assignments, snapshot.subjects, date)}
Upcoming exams:
${describeExams(snapshot.exams, snapshot.subjects, date)}
Classes that day:
${describeClasses(snapshot.classSessions.filter((session) => session.day_of_week === day), snapshot.subjects)}
Ground the agenda in actual classes, deadlines, and exam urgency. Keep it compact.`;
}
