import { beforeEach, describe, expect, it } from "vitest";
import { createDefaultPreferences } from "@/db/defaults";
import { db } from "@/db/indexed-db";
import { adoptGuestData, ensurePreferences, pickPreferences, removeEntity, upsertEntity } from "@/services/local-store";
import { note, subject } from "./fixtures";

beforeEach(async () => {
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("editing", () => {
  it("keeps the creation time of an existing row", async () => {
    await upsertEntity("notes", note());
    await upsertEntity("notes", note({ title: "Edited", created_at: "2026-05-01T00:00:00.000Z", updated_at: "2026-05-01T00:00:00.000Z" }));
    expect(await db.notes.get("note_1")).toMatchObject({ title: "Edited", created_at: "2026-03-01T08:00:00.000Z" });
  });

  it("queues account changes, but not guest changes", async () => {
    await upsertEntity("notes", note({ id: "guest_note", user_id: "guest_1" }));
    expect(await db.syncQueue.count()).toBe(0);

    await upsertEntity("notes", note());
    await removeEntity("notes", "note_1");
    const queued = await db.syncQueue.toArray();
    expect(queued.map((item) => item.operation).sort()).toEqual(["delete", "upsert"]);
    expect((await db.notes.get("note_1"))?.deleted_at).toBeTruthy();
  });
});

describe("signing in", () => {
  it("moves guest data into the account and queues it", async () => {
    // Every guest has a preferences row, and that alone used to make this throw.
    await ensurePreferences("guest_1");
    await upsertEntity("subjects", subject({ user_id: "guest_1" }));

    await adoptGuestData("guest_1", "user_a");

    expect((await db.subjects.toArray()).map((row) => row.user_id)).toEqual(["user_a"]);
    expect(await db.userPreferences.count()).toBe(0);
    expect(await db.syncQueue.toArray()).toMatchObject([{ entity: "subjects", operation: "upsert", payload: { id: "subject_1", user_id: "user_a" } }]);
  });

  it("keeps preferences the guest changed", async () => {
    await upsertEntity("userPreferences", { ...createDefaultPreferences("guest_1"), theme: "dark", updated_at: "2099-01-01T00:00:00.000Z" });
    await adoptGuestData("guest_1", "user_a");
    expect(await db.userPreferences.toArray()).toMatchObject([{ user_id: "user_a", theme: "dark" }]);
  });

  it("never takes over another account's data", async () => {
    await upsertEntity("notes", note({ user_id: "user_a" }));
    await adoptGuestData("user_a", "user_b");
    expect((await db.notes.get("note_1"))?.user_id).toBe("user_a");
  });
});

describe("preferences", () => {
  it("prefers an edited row over a newer untouched default", () => {
    const untouched = createDefaultPreferences("user_a");
    const edited = { ...createDefaultPreferences("user_a"), created_at: "2020-01-01T00:00:00.000Z", updated_at: "2020-01-02T00:00:00.000Z" };
    expect(pickPreferences([untouched, edited])).toBe(edited);
  });

  it("creates one default row even when asked twice at once", async () => {
    await Promise.all([ensurePreferences("user_a"), ensurePreferences("user_a")]);
    expect(await db.userPreferences.count()).toBe(1);
  });
});
