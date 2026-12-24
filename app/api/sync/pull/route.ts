import { NextResponse } from "next/server";
import { z } from "zod";
import { SYNC_TABLES } from "@/lib/constants";
import { authenticate } from "@/services/sync-server";

const requestSchema = z.object({
  since: z.iso.datetime().nullable().optional()
});

export async function POST(request: Request) {
  const session = await authenticate(request);
  if (!session.ok) return session.response;

  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid sync request" }, { status: 400 });
  }

  const { db, uid } = session;
  const { since } = body.data;

  try {
    const collections = await Promise.all(
      SYNC_TABLES.map(async (name) => {
        const owned = db.collection(name).where("user_id", "==", uid);
        const snapshot = await (since ? owned.where("updated_at", ">", since) : owned).get();
        return [name, snapshot.docs.map((doc) => doc.data())] as const;
      })
    );
    return NextResponse.json(Object.fromEntries(collections));
  } catch (error) {
    console.error("Sync pull failed", error);
    return NextResponse.json({ error: "Sync pull failed" }, { status: 500 });
  }
}
