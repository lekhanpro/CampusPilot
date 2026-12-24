import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/indexed-db";
import { upsertEntity } from "@/services/local-store";
import { pullRemoteChanges, pushLocalChanges } from "@/services/sync-manager";
import { note } from "./fixtures";

const HOUR = 60 * 60 * 1000;
const fetchMock = vi.fn();

function respond(body: unknown, status = 200) {
  fetchMock.mockImplementationOnce(async () => Response.json(body, { status }));
}
function sentBody(call: number) {
  return JSON.parse(fetchMock.mock.calls[call][1].body);
}

beforeEach(async () => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
  await Promise.all(db.tables.map((table) => table.clear()));
});

describe("push", () => {
  it("sends only the newest version of each row, and only this user's rows", async () => {
    await upsertEntity("notes", note({ title: "first" }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await upsertEntity("notes", note({ title: "second" }));
    await upsertEntity("notes", note({ id: "note_b", user_id: "user_b" }));
    respond({ ok: true });

    expect(await pushLocalChanges("user_a", "token")).toEqual({ pushed: 1, rejected: 0 });

    expect(sentBody(0).items.map((item: { payload: unknown }) => item.payload)).toMatchObject([{ id: "note_1", title: "second" }]);
    expect((await db.syncQueue.toArray()).map((item) => item.payload.user_id)).toEqual(["user_b"]);
  });

  it("keeps the queue when the server fails", async () => {
    await upsertEntity("notes", note());
    respond({ error: "nope" }, 500);
    await expect(pushLocalChanges("user_a", "token")).rejects.toThrow("500");
    expect(await db.syncQueue.toArray()).toMatchObject([{ attempt_count: 1, last_error: expect.stringContaining("500") }]);
  });

  it("does not move the pull cursor, so changes from other devices are still fetched", async () => {
    await upsertEntity("notes", note());
    respond({ ok: true });
    respond({});
    await pushLocalChanges("user_a", "token");
    await pullRemoteChanges("user_a", "token");
    expect(sentBody(1).since).toBeNull();
  });
});

describe("pull", () => {
  it("keeps a local edit that is newer than the remote row, and takes newer remote rows", async () => {
    await upsertEntity("notes", note({ id: "local_newer", title: "local", updated_at: "2026-03-05T00:00:00.000Z" }));
    await upsertEntity("notes", note({ id: "remote_newer", title: "local", updated_at: "2026-03-05T00:00:00.000Z" }));
    respond({
      notes: [
        note({ id: "local_newer", title: "remote", updated_at: "2026-03-04T00:00:00.000Z" }),
        note({ id: "remote_newer", title: "remote", updated_at: "2026-03-06T00:00:00.000Z" })
      ]
    });
    await pullRemoteChanges("user_a", "token");
    expect((await db.notes.get("local_newer"))?.title).toBe("local");
    expect((await db.notes.get("remote_newer"))?.title).toBe("remote");
  });

  it("pulls increments with an overlap, and everything once a day", async () => {
    const start = Date.parse("2026-03-10T00:00:00.000Z");
    for (const now of [start, start + HOUR, start + 25 * HOUR]) {
      respond({});
      await pullRemoteChanges("user_a", "token", now);
    }
    expect([0, 1, 2].map((call) => sentBody(call).since)).toEqual([null, "2026-03-09T23:55:00.000Z", null]);
  });

  it("starts from the beginning for a different account", async () => {
    respond({});
    respond({});
    await pullRemoteChanges("user_a", "token");
    await pullRemoteChanges("user_b", "token");
    expect(sentBody(1).since).toBeNull();
  });
});
