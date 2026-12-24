import { NextResponse } from "next/server";
import { z } from "zod";
import { syncQueueItemSchema } from "@/lib/validation";
import { applyChanges, authenticate } from "@/services/sync-server";

const payloadSchema = z.object({
  items: z.array(syncQueueItemSchema).max(500)
});

export async function POST(request: Request) {
  const session = await authenticate(request);
  if (!session.ok) return session.response;

  const body = payloadSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid sync payload" }, { status: 400 });
  }

  try {
    const { rejected, written } = await applyChanges(session.db, session.uid, body.data.items);
    return NextResponse.json({ ok: true, pushed: written, rejected });
  } catch (error) {
    console.error("Sync push failed", error);
    return NextResponse.json({ error: "Sync push failed" }, { status: 500 });
  }
}
