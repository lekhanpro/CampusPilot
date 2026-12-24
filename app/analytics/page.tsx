"use client";

import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useAppSnapshot } from "@/hooks/use-app-data";
import { getAttendanceChart, getSubjectProgress, getWeeklyProductivity, getWorkloadOverview } from "@/lib/analytics";

const colors = { focus: "#2563eb", tasks: "#10b981", exams: "#dc2626", attendance: "#f59e0b", target: "#94a3b8" };
const tick = { fontSize: 12, fill: "hsl(var(--muted-foreground))" };
const grid = { strokeDasharray: "3 3", stroke: "hsl(var(--border))" };
const tooltip = {
  cursor: { fill: "hsl(var(--muted) / 0.6)" },
  contentStyle: {
    background: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--foreground))",
    fontSize: 12
  }
};

function ChartCard({ title, description, children, className }: { title: string; description: string; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <div>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** One measure per chart: minutes, hours and counts would flatten each other on a shared axis. */
function MeasureChart({ data, label, dataKey, categoryKey, color, height }: { data: object[]; label: string; dataKey: string; categoryKey: string; color: string; height: number }) {
  return (
    <figure>
      <figcaption className="mb-2 text-xs font-medium text-muted-foreground">{label}</figcaption>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis dataKey={categoryKey} tick={tick} tickLine={false} />
          <YAxis tick={tick} width={36} tickLine={false} axisLine={false} allowDecimals={dataKey === "focusHours"} />
          <Tooltip {...tooltip} />
          <Bar dataKey={dataKey} name={label} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export default function AnalyticsPage() {
  const { subjects, assignments, attendanceRecords, exams, pomodoroSessions } = useAppSnapshot();
  const weeklyProductivity = getWeeklyProductivity(assignments, pomodoroSessions);
  const subjectProgress = getSubjectProgress(subjects, assignments, pomodoroSessions);
  const attendanceChart = getAttendanceChart(subjects, attendanceRecords);
  const workloadOverview = getWorkloadOverview(assignments, exams);
  const completed = assignments.filter((assignment) => assignment.status === "completed").length;
  const completionSplit = [
    { name: `Completed (${completed})`, value: completed, color: colors.tasks },
    { name: `Open (${assignments.length - completed})`, value: assignments.length - completed, color: colors.focus }
  ];

  const hasData = subjects.length || assignments.length || pomodoroSessions.length || exams.length;

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader title="Analytics" description="Weekly productivity, subject-wise progress, focus time, attendance, and workload trends." />

        {!hasData ? (
          <EmptyState title="Analytics unlock once data exists" description="Add timetable items, assignments, attendance, exams, and Pomodoro sessions to populate these charts." />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartCard title="Weekly productivity" description="Focus time and completed tasks over the current week.">
              <div className="space-y-4">
                <MeasureChart data={weeklyProductivity} categoryKey="day" label="Focus minutes" dataKey="focusMinutes" color={colors.focus} height={150} />
                <MeasureChart data={weeklyProductivity} categoryKey="day" label="Completed tasks" dataKey="completedTasks" color={colors.tasks} height={110} />
              </div>
            </ChartCard>

            <ChartCard title="Subject progress" description="Focus hours and completed assignments per subject.">
              {subjectProgress.length ? (
                <div className="space-y-4">
                  <MeasureChart data={subjectProgress} categoryKey="subject" label="Focus hours" dataKey="focusHours" color={colors.focus} height={150} />
                  <MeasureChart data={subjectProgress} categoryKey="subject" label="Completed assignments" dataKey="completedAssignments" color={colors.tasks} height={110} />
                </div>
              ) : (
                <EmptyState title="No subjects yet" description="Add subjects in the timetable to compare them here." />
              )}
            </ChartCard>

            <ChartCard title="Attendance by subject" description="Current attendance against each subject's target, in percent.">
              {attendanceChart.length ? (
                <ResponsiveContainer width="100%" height={Math.max(220, attendanceChart.length * 56 + 60)}>
                  <BarChart data={attendanceChart} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid {...grid} horizontal={false} />
                    <XAxis type="number" domain={[0, 100]} tick={tick} tickLine={false} />
                    <YAxis dataKey="subject" type="category" width={92} tick={tick} tickLine={false} />
                    <Tooltip {...tooltip} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="attendance" name="Attendance %" fill={colors.attendance} radius={[0, 4, 4, 0]} maxBarSize={18} />
                    <Bar dataKey="threshold" name="Target %" fill={colors.target} radius={[0, 4, 4, 0]} maxBarSize={8} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState title="No attendance yet" description="Log classes in Attendance to see how each subject is doing." />
              )}
            </ChartCard>

            <ChartCard title="Upcoming workload" description="Open assignments and exams over the next two weeks.">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={workloadOverview} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid {...grid} vertical={false} />
                  <XAxis dataKey="date" tick={tick} tickLine={false} minTickGap={16} />
                  <YAxis allowDecimals={false} tick={tick} width={28} tickLine={false} axisLine={false} />
                  <Tooltip {...tooltip} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="assignments" name="Assignments" stackId="due" fill={colors.focus} maxBarSize={24} />
                  <Bar dataKey="exams" name="Exams" stackId="due" fill={colors.exams} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Completion split" description="Quick view of completed versus open assignments." className="xl:col-span-2">
              {assignments.length ? (
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie data={completionSplit} dataKey="value" nameKey="name" outerRadius={100} innerRadius={64} stroke="hsl(var(--card))">
                      {completionSplit.map((slice) => <Cell key={slice.color} fill={slice.color} />)}
                    </Pie>
                    <Tooltip contentStyle={tooltip.contentStyle} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState title="No assignments yet" description="Completed and open work will be compared here." />
              )}
            </ChartCard>
          </div>
        )}
      </div>
    </AppShell>
  );
}
