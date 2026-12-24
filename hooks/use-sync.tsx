"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/indexed-db";
import { useAuth } from "@/hooks/use-auth";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { pickPreferences } from "@/services/local-store";
import { pullRemoteChanges, pushLocalChanges } from "@/services/sync-manager";

const SYNC_INTERVAL_MS = 30_000;

/** `local`: guest workspace, nothing to sync. `off`: signed in, but sync is disabled in settings. */
export type SyncStatus = "local" | "off" | "offline" | "syncing" | "synced" | "error";

type SyncContextValue = { status: SyncStatus; error: string | null };
type SyncResult = { phase: "syncing" | "synced" | "error"; error: string | null };

const SyncContext = createContext<SyncContextValue>({ status: "local", error: null });

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, localUserId } = useAuth();
  // Undefined until the preference has been read, so a disabled sync never runs on load.
  const syncEnabled = useLiveQuery(
    async () => pickPreferences(await db.userPreferences.where("user_id").equals(localUserId).toArray())?.sync_enabled ?? true,
    [localUserId]
  );
  const isOnline = useOnlineStatus();
  const [result, setResult] = useState<SyncResult>({ phase: "syncing", error: null });
  const active = Boolean(user && user.uid === localUserId && syncEnabled && isOnline);

  useEffect(() => {
    if (!user || !active) return;
    let cancelled = false;
    let running = false;

    const runSync = async () => {
      if (running) return;
      running = true;
      try {
        // Firebase renews the token here when it is about to expire.
        const token = await user.getIdToken();
        const { rejected } = await pushLocalChanges(user.uid, token);
        await pullRemoteChanges(user.uid, token);
        if (!cancelled) {
          setResult(
            rejected
              ? { phase: "error", error: `${rejected} change(s) were not accepted by the server.` }
              : { phase: "synced", error: null }
          );
        }
      } catch (error) {
        if (!cancelled) setResult({ phase: "error", error: error instanceof Error ? error.message : "Sync failed" });
      } finally {
        running = false;
      }
    };

    const runIfVisible = () => {
      if (!document.hidden) void runSync();
    };

    void runSync();
    const interval = window.setInterval(runIfVisible, SYNC_INTERVAL_MS);
    document.addEventListener("visibilitychange", runIfVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", runIfVisible);
    };
  }, [active, user]);

  const status: SyncStatus = !isOnline ? "offline" : !user ? "local" : syncEnabled === false ? "off" : result.phase;
  const value = useMemo(() => ({ status, error: status === "error" ? result.error : null }), [result.error, status]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync() {
  return useContext(SyncContext);
}
