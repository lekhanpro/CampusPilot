import type { Firestore } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFirebaseAdmin } from "@/services/firebase-admin";
import { POST as pull } from "@/app/api/sync/pull/route";
import { POST as push } from "@/app/api/sync/push/route";
import { note } from "./fixtures";

vi.mock("@/services/firebase-admin", () => ({ getFirebaseAdmin: vi.fn() }));

type Doc = Record<string, unknown>;
const store = new Map<string, Doc>();

const db = {
  collection: (name: string) => ({
    doc: (id: string) => ({ path: `${name}/${id}` }),
    where(field: string, operator: string, value: string) {
      const filters = [[field, operator, value]];
      const query = {
        where: (...filter: [string, string, string]) => (filters.push(filter), query),
        get: async () => ({
          docs: [...store]
            .filter(([path, doc]) => path.startsWith(`${name}/`) && filters.every(([key, op, wanted]) => (op === "==" ? doc[key] === wanted : String(doc[key]) > wanted)))
            .map(([, doc]) => ({ data: () => doc }))
        })
      };
      return query;
    }
  }),
  runTransaction: (run: (transaction: unknown) => unknown) =>
    run({
      getAll: async (...refs: Array<{ path: string }>) => refs.map((ref) => ({ data: () => store.get(ref.path) })),
      set: (ref: { path: string }, row: Doc) => store.set(ref.path, { ...store.get(ref.path), ...row })
    })
} as unknown as Firestore;

function call(handler: (request: Request) => Promise<Response>, body: unknown, token: string | null = "user_a") {
  return handler(
    new Request("http://localhost/api", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: typeof body === "string" ? body : JSON.stringify(body)
    })
  );
}
function change(payload: Doc, operation = "upsert", entity = "notes") {
  return { id: `sync_${String(payload.id)}`, entity, operation, payload, queued_at: "2026-03-01T08:00:00.000Z" };
}

beforeEach(() => {
  store.clear();
  vi.mocked(getFirebaseAdmin).mockReturnValue({
    db,
    auth: {
      verifyIdToken: async (token: string) => {
        if (token === "bad") throw new Error("expired");
        return { uid: token };
      }
    }
  } as unknown as ReturnType<typeof getFirebaseAdmin>);
});

describe("access", () => {
  it.each([["push", push], ["pull", pull]] as const)("%s needs a valid token", async (_, handler) => {
    expect((await call(handler, { items: [] }, null)).status).toBe(401);
    expect((await call(handler, { items: [] }, "bad")).status).toBe(401);
  });

  it("answers 503 when Firebase Admin is not configured", async () => {
    vi.mocked(getFirebaseAdmin).mockReturnValue(null);
    expect((await call(push, { items: [] })).status).toBe(503);
  });

  it("answers 400 to malformed requests", async () => {
    expect((await call(push, "not json")).status).toBe(400);
    expect((await call(pull, { since: "yesterday" })).status).toBe(400);
  });
});

describe("push", () => {
  it("stores rows under the signed-in user, whatever the payload claims", async () => {
    await call(push, { items: [change(note({ user_id: "someone_else" }))] });
    expect(store.get("notes/note_1")).toMatchObject({ user_id: "user_a", title: "Note" });
  });

  it("does not let one user overwrite another user's row", async () => {
    store.set("notes/note_1", note({ user_id: "victim", title: "private" }));
    const response = await call(push, { items: [change(note({ title: "stolen", updated_at: "2026-04-01T00:00:00.000Z" }))] });
    expect(await response.json()).toMatchObject({ pushed: 0, rejected: [{ id: "sync_note_1", reason: "forbidden" }] });
    expect(store.get("notes/note_1")).toMatchObject({ user_id: "victim", title: "private" });
  });

  it("rejects ids that would address another path, and rows that do not match the schema", async () => {
    const response = await call(push, { items: [change(note({ id: "x/private/y" })), change({ id: "note_2" })] });
    expect((await response.json()).rejected).toHaveLength(2);
    expect(store.size).toBe(0);
  });

  it("drops an edit that is older than the stored row", async () => {
    store.set("notes/note_1", note({ title: "newer", updated_at: "2026-03-09T00:00:00.000Z" }));
    const response = await call(push, { items: [change(note({ title: "older" }))] });
    expect(await response.json()).toMatchObject({ pushed: 0, rejected: [] });
    expect(store.get("notes/note_1")?.title).toBe("newer");
  });

  it("marks deleted rows and does not trust a clock that runs ahead", async () => {
    await call(push, { items: [change(note({ updated_at: "2999-01-01T00:00:00.000Z" }), "delete")] });
    const stored = store.get("notes/note_1");
    expect(stored?.deleted_at).toBeTruthy();
    expect(Date.parse(String(stored?.updated_at))).toBeLessThanOrEqual(Date.now());
  });
});

describe("pull", () => {
  it("returns only this user's rows, newer than the cursor", async () => {
    store.set("notes/old", note({ id: "old" }));
    store.set("notes/new", note({ id: "new", updated_at: "2026-03-09T00:00:00.000Z" }));
    store.set("notes/other", note({ id: "other", user_id: "user_b", updated_at: "2026-03-09T00:00:00.000Z" }));
    const all = await (await call(pull, {})).json();
    const recent = await (await call(pull, { since: "2026-03-05T00:00:00.000Z" })).json();
    expect(all.notes.map((row: Doc) => row.id)).toEqual(["old", "new"]);
    expect(recent.notes.map((row: Doc) => row.id)).toEqual(["new"]);
  });
});
