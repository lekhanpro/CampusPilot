import type { Table } from "dexie";
import { db } from "@/db/indexed-db";
import type {
  Assignment,
  AttendanceRecord,
  ClassSession,
  Exam,
  Note,
  PomodoroSession,
  StudyPlan,
  Subject,
  UserPreference
} from "@/types/entities";

export type EntityMap = {
  subjects: Subject;
  classSessions: ClassSession;
  assignments: Assignment;
  attendanceRecords: AttendanceRecord;
  notes: Note;
  pomodoroSessions: PomodoroSession;
  exams: Exam;
  studyPlans: StudyPlan;
  userPreferences: UserPreference;
};

export type SyncEntityKey = keyof EntityMap;
export type SyncRow = EntityMap[SyncEntityKey];

export const localTableMap: { [K in SyncEntityKey]: Table<EntityMap[K], string> } = {
  subjects: db.subjects,
  classSessions: db.classSessions,
  assignments: db.assignments,
  attendanceRecords: db.attendanceRecords,
  notes: db.notes,
  pomodoroSessions: db.pomodoroSessions,
  exams: db.exams,
  studyPlans: db.studyPlans,
  userPreferences: db.userPreferences
};

/** Every table seen through the fields all synced rows share. */
export function syncTables() {
  return Object.entries(localTableMap) as unknown as Array<[SyncEntityKey, Table<SyncRow, string>]>;
}
