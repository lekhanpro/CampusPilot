import type { Table } from "dexie";
import { db } from "@/db/indexed-db";
import { createDefaultPreferences } from "@/db/defaults";
import { createId } from "@/lib/id";
import { nowIso } from "@/lib/time";
import type { SyncQueueItem, UserPreference } from "@/types/entities";
import { isGuestId } from "@/services/identity";
import { localTableMap, syncTables, type EntityMap, type SyncEntityKey, type SyncRow } from "@/services/table-map";

function getTable<K extends SyncEntityKey>(entity: K) {
  return localTableMap[entity] as unknown as Table<EntityMap[K], string>;
}

// Guest rows are only queued once they are adopted into an account.
async function enqueueSync(entity: SyncEntityKey, operation: SyncQueueItem["operation"], row: SyncRow) {
  if (isGuestId(row.user_id)) return;
  await db.syncQueue.put({
    id: createId("sync"),
    entity,
    operation,
    payload: { ...row },
    queued_at: nowIso(),
    attempt_count: 0,
    last_error: null
  });
}

export async function upsertEntity<K extends SyncEntityKey>(entity: K, value: EntityMap[K]) {
  const table = getTable(entity);
  return db.transaction("rw", [table, db.syncQueue], async () => {
    const existing = await table.get(value.id);
    const row = existing ? { ...value, created_at: existing.created_at } : value;
    await table.put(row);
    await enqueueSync(entity, "upsert", row);
    return row;
  });
}

export async function removeEntity<K extends SyncEntityKey>(entity: K, id: string) {
  const table = getTable(entity);
  await db.transaction("rw", [table, db.syncQueue], async () => {
    const existing = await table.get(id);
    if (!existing) return;
    const now = nowIso();
    const deleted = { ...existing, deleted_at: now, updated_at: now };
    await table.put(deleted);
    await enqueueSync(entity, "delete", deleted);
  });
}

export async function getQueuedSyncItems(userId: string) {
  const items = await db.syncQueue.orderBy("queued_at").toArray();
  return items.filter((item) => item.payload.user_id === userId);
}

export async function clearSyncQueue(ids: string[]) {
  await db.syncQueue.bulkDelete(ids);
}

export async function markQueueError(ids: string[], error: string) {
  await db.syncQueue
    .where("id")
    .anyOf(ids)
    .modify((item) => {
      item.attempt_count += 1;
      item.last_error = error;
    });
}

function isEdited(preferences: UserPreference) {
  return preferences.updated_at !== preferences.created_at;
}

/**
 * Each device creates its own default preferences row, so an account can hold several.
 * A row the user has edited always beats an untouched default; the newest edit wins.
 */
export function pickPreferences(rows: UserPreference[]): UserPreference | undefined {
  return rows
    .filter((row) => !row.deleted_at)
    .sort((a, b) => Number(isEdited(b)) - Number(isEdited(a)) || b.updated_at.localeCompare(a.updated_at))[0];
}

export async function ensurePreferences(userId: string) {
  await db.transaction("rw", db.userPreferences, async () => {
    const count = await db.userPreferences.where("user_id").equals(userId).count();
    if (count === 0) await db.userPreferences.put(createDefaultPreferences(userId));
  });
}

/** Moves everything a guest created into the account they just signed in to, and queues it for sync. */
export async function adoptGuestData(guestId: string, userId: string) {
  if (!isGuestId(guestId) || guestId === userId) return;

  await db.transaction("rw", [...Object.values(localTableMap), db.syncQueue], async () => {
    const updatedAt = nowIso();

    for (const [entity, table] of syncTables()) {
      const rows = await table.where("user_id").equals(guestId).toArray();
      for (const row of rows) {
        if (entity === "userPreferences" && !isEdited(row as UserPreference)) {
          await table.delete(row.id);
          continue;
        }
        const adopted = { ...row, user_id: userId, updated_at: updatedAt };
        await table.put(adopted);
        await enqueueSync(entity, adopted.deleted_at ? "delete" : "upsert", adopted);
      }
    }

    await db.syncQueue.filter((item) => item.payload.user_id === guestId).delete();
  });
}
