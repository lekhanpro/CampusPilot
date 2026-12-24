import type { Firestore } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { entitySchemas, type syncQueueItemSchema } from "@/lib/validation";
import { getFirebaseAdmin } from "@/services/firebase-admin";

type QueueItem = z.infer<typeof syncQueueItemSchema>;
type Rejection = { id: string; reason: string };

// Firestore treats "/" as a path separator, so an unchecked id could address another collection.
const DOCUMENT_ID = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

type Session =
  | { ok: true; db: Firestore; uid: string }
  | { ok: false; response: NextResponse };

export async function authenticate(request: Request): Promise<Session> {
  const firebase = getFirebaseAdmin();
  if (!firebase) {
    return { ok: false, response: NextResponse.json({ error: "Sync is not configured" }, { status: 503 }) };
  }

  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  try {
    if (!token) throw new Error("Missing token");
    const { uid } = await firebase.auth.verifyIdToken(token);
    return { ok: true, db: firebase.db, uid };
  } catch {
    return { ok: false, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
}

/** A device whose clock runs ahead must not win every future conflict. */
function editTime(value: string, now: number) {
  const time = Date.parse(value);
  return new Date(Number.isNaN(time) || time > now + MAX_CLOCK_SKEW_MS ? now : time).toISOString();
}

/**
 * Stores one user's changes. Rows that belong to someone else are rejected, and a row that is
 * older than the stored copy is dropped (last write wins by `updated_at`).
 */
export async function applyChanges(db: Firestore, uid: string, items: QueueItem[], now = Date.now()) {
  const rejected: Rejection[] = [];
  const rows = new Map<string, { item: QueueItem; row: { id: string; updated_at: string } & Record<string, unknown> }>();

  for (const item of items) {
    const parsed = entitySchemas[item.entity].safeParse(item.payload);
    if (!parsed.success || !DOCUMENT_ID.test(parsed.data.id)) {
      rejected.push({ id: item.id, reason: "invalid" });
      continue;
    }

    const updatedAt = editTime(parsed.data.updated_at, now);
    const row = {
      ...parsed.data,
      user_id: uid,
      updated_at: updatedAt,
      deleted_at: item.operation === "delete" ? (parsed.data.deleted_at ?? updatedAt) : (parsed.data.deleted_at ?? null)
    };
    const key = `${item.entity}/${row.id}`;
    const previous = rows.get(key);
    if (!previous || row.updated_at >= previous.row.updated_at) rows.set(key, { item, row });
  }

  const pending = [...rows.values()];
  if (!pending.length) return { rejected, written: 0 };

  return db.runTransaction(async (transaction) => {
    const notOwned: Rejection[] = [];
    let written = 0;
    const refs = pending.map(({ item, row }) => db.collection(item.entity).doc(row.id));
    const stored = await transaction.getAll(...refs);

    pending.forEach(({ item, row }, index) => {
      const current = stored[index].data();
      if (current && current.user_id !== uid) {
        notOwned.push({ id: item.id, reason: "forbidden" });
        return;
      }
      if (current && String(current.updated_at) > row.updated_at) return;
      transaction.set(refs[index], row, { merge: true });
      written += 1;
    });

    return { rejected: [...rejected, ...notOwned], written };
  });
}
