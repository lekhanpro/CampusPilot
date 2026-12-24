"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/layout/page-header";
import { Field } from "@/components/ui/field";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NumberField } from "@/components/ui/number-field";
import { Select } from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-app-data";
import { upsertEntity } from "@/services/local-store";
import { nowIso } from "@/lib/time";

export default function SettingsPage() {
  const { localUserId } = useAuth();
  const preferences = usePreferences();
  const [saving, setSaving] = useState(false);
  const { theme, setTheme } = useTheme();

  const saveField = async (changes: Partial<typeof preferences>) => {
    setSaving(true);
    try {
      const next = {
        ...preferences,
        ...changes,
        user_id: localUserId,
        updated_at: nowIso()
      };
      await upsertEntity("userPreferences", next);
      if (changes.theme) {
        setTheme(changes.theme);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader title="Settings" description="Personalize thresholds, planner defaults, sync behavior, and theme preferences." />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>General</CardTitle>
                <CardDescription>Target for new subjects, appearance, and cloud sync.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <NumberField label="Default attendance target %" min={50} max={100} value={preferences.attendance_threshold} onCommit={(value) => void saveField({ attendance_threshold: value })} />
              <Field label="Theme mode">
                <Select value={theme ?? preferences.theme} onChange={(event) => void saveField({ theme: event.target.value as typeof preferences.theme })}>
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </Select>
              </Field>
              <Field label="Cloud sync">
                <Select value={preferences.sync_enabled ? "enabled" : "disabled"} onChange={(event) => void saveField({ sync_enabled: event.target.value === "enabled" })}>
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </Select>
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Pomodoro</CardTitle>
                <CardDescription>Work and break durations used by the timer.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <NumberField label="Work minutes" min={10} max={90} value={preferences.pomodoro_work_minutes} onCommit={(value) => void saveField({ pomodoro_work_minutes: value })} />
              <NumberField label="Short break" min={3} max={30} value={preferences.pomodoro_short_break_minutes} onCommit={(value) => void saveField({ pomodoro_short_break_minutes: value })} />
              <NumberField label="Long break" min={10} max={45} value={preferences.pomodoro_long_break_minutes} onCommit={(value) => void saveField({ pomodoro_long_break_minutes: value })} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>AI planner preferences</CardTitle>
                <CardDescription>Bias generated plans toward your routine and preferred intensity.</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <NumberField label="Study start hour" min={0} max={23} value={preferences.study_start_hour} onCommit={(value) => void saveField({ study_start_hour: value })} />
              <NumberField label="Study end hour" min={0} max={23} value={preferences.study_end_hour} onCommit={(value) => void saveField({ study_end_hour: value })} />
              <NumberField label="Preferred session length" min={15} max={180} value={preferences.preferred_session_minutes} onCommit={(value) => void saveField({ preferred_session_minutes: value })} />
              <Field label="Focus intensity" className="sm:col-span-3">
                <Select value={preferences.focus_intensity} onChange={(event) => void saveField({ focus_intensity: event.target.value as typeof preferences.focus_intensity })}>
                  <option value="light">Light</option>
                  <option value="balanced">Balanced</option>
                  <option value="deep">Deep</option>
                </Select>
              </Field>
            </CardContent>
          </Card>
        </div>

        <p role="status" className="text-sm text-muted-foreground">{saving ? "Saving..." : "Changes are saved automatically in this browser."}</p>
      </div>
    </AppShell>
  );
}
