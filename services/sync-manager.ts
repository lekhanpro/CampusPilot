import { LAST_SYNC_STORAGE_KEY } from "@/lib/constants";
import { db } from "@/db/indexed-db";
import { clearSyncQueue, getQueuedSyncItems, markQueueError } from "@/services/local-store";
import { localTableMap, syncTables, type SyncRow } from "@/services/table-map";
import type { SyncQueueItem } from "@/types/entities";

const PUSH_BATCH_SIZE = 100;
// Pulls filter on the time a row was edited, by the clock of the device that edited it.
// The overlap absorbs small clock differences; the periodic full pull picks up edits
// that another device made while offline and uploaded much later.
const PULL_OVERLAP_MS = 5 * 60 * 1000;
const FULL_PULL_INTERVAL_MS = 24 * 60 * 60 * 1000;

type PullCursor = { pulledAt: number; fullPullAt: number };
type PushResponse = { rejected?: Array<{ id: string; reason: string }> };

function cursorKey(userId: string) {
  return `${LAST_SYNC_STORAGE_KEY}.${userId}`;
}

function readCursor(userId: string): PullCursor | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(cursorKey(userId)) ?? "null");
    return typeof value?.pulledAt === "number" && typeof value?.fullPullAt === "number" ? value : null;
  } catch {
    return null;
  }
}

async function postJson(url: string, token: string, body: unknown) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`${url} failed with ${response.status}`);
  return response.json();
}

/** Queue items carry whole rows, so only the newest item for each row has to be sent. */
export function latestPerRow(items: SyncQueueItem[]) {
  const latest = new Map<string, SyncQueueItem>();
  for (const item of items) latest.set(`${item.entity}/${String(item.payload.id)}`, item);
  return [...latest.values()];
}

export async function pushLocalChanges(userId: string, token: string) {
  const queued = await getQueuedSyncItems(userId);
  const items = latestPerRow(queued);
  const sent = new Set(items.map((item) => item.id));
  await clearSyncQueue(queued.filter((item) => !sent.has(item.id)).map((item) => item.id));

  let rejected = 0;
  for (let start = 0; start < items.length; start += PUSH_BATCH_SIZE) {
    const batch = items.slice(start, start + PUSH_BATCH_SIZE);
    const ids = batch.map((item) => item.id);
    try {
      const result = (await postJson("/api/sync/push", token, { items: batch })) as PushResponse;
      // The server will never accept these, so retrying them would only block the queue.
      if (result.rejected?.length) {
        console.warn("Some changes could not be synced", result.rejected);
        rejected += result.rejected.length;
      }
      await clearSyncQueue(ids);
    } catch (error) {
      await markQueueError(ids, error instanceof Error ? error.message : "Push failed");
      throw error;
    }
  }

  return { pushed: items.length - rejected, rejected };
}

export async function pullRemoteChanges(userId: string, token: string, now = Date.now()) {
  const cursor = readCursor(userId);
  const full = !cursor || now - cursor.fullPullAt > FULL_PULL_INTERVAL_MS;
  const since = full ? null : new Date(cursor.pulledAt - PULL_OVERLAP_MS).toISOString();
  const data = (await postJson("/api/sync/pull", token, { since })) as Record<string, SyncRow[]>;

  await db.transaction("rw", Object.values(localTableMap), async () => {
    for (const [entity, table] of syncTables()) {
      const rows = (data[entity] ?? []).filter((row) => row.user_id === userId);
      if (!rows.length) continue;
      const local = await table.bulkGet(rows.map((row) => row.id));
      // Last write wins: never replace a local edit with an older remote row.
      await table.bulkPut(rows.filter((row, index) => !local[index] || row.updated_at >= local[index].updated_at));
    }
  });

  const next: PullCursor = { pulledAt: now, fullPullAt: full ? now : cursor.fullPullAt };
  window.localStorage.setItem(cursorKey(userId), JSON.stringify(next));
}
