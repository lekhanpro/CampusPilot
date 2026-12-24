"use client";

import { Cloud, CloudAlert, CloudOff, HardDrive, RefreshCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useSync, type SyncStatus } from "@/hooks/use-sync";

const states = {
  local: { label: "Local", tone: "secondary", icon: HardDrive, hint: "Saved in this browser only. Sign in to sync." },
  off: { label: "Sync off", tone: "secondary", icon: CloudOff, hint: "Cloud sync is disabled in settings." },
  offline: { label: "Offline", tone: "warning", icon: CloudOff, hint: "Changes are saved in this browser." },
  syncing: { label: "Syncing", tone: "secondary", icon: RefreshCcw, hint: "Syncing with your account." },
  synced: { label: "Synced", tone: "success", icon: Cloud, hint: "Up to date with your account." },
  error: { label: "Sync failed", tone: "danger", icon: CloudAlert, hint: "Changes are saved in this browser and will be retried." }
} as const satisfies Record<SyncStatus, unknown>;

export function SyncIndicator() {
  const { status, error } = useSync();
  const { label, tone, icon: Icon, hint } = states[status];

  return (
    <span role="status" title={error ? `${hint} (${error})` : hint}>
      <Badge tone={tone} className="gap-1 whitespace-nowrap">
        <Icon className={`h-3.5 w-3.5 ${status === "syncing" ? "motion-safe:animate-spin" : ""}`} aria-hidden="true" />
        {label}
      </Badge>
    </span>
  );
}
