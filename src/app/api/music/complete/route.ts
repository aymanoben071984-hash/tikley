import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { isSameOrigin } from "@/lib/auth";
import { musicRequests } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  try {
    const body = await request.json() as { id?: number };
    if (!Number.isInteger(body.id)) return NextResponse.json({ error: "Invalid request id" }, { status: 400 });
    const [completed] = await db.update(musicRequests)
      .set({ status: "played", updatedAt: new Date() })
      .where(and(eq(musicRequests.id, body.id!), eq(musicRequests.status, "playing")))
      .returning({ id: musicRequests.id });
    if (!completed) return NextResponse.json({ ok: true, unchanged: true });
    const [next] = await db.select({ id: musicRequests.id }).from(musicRequests)
      .where(eq(musicRequests.status, "pending")).orderBy(asc(musicRequests.createdAt)).limit(1);
    if (next) await db.update(musicRequests).set({ status: "playing", updatedAt: new Date() })
      .where(and(eq(musicRequests.id, next.id), eq(musicRequests.status, "pending")));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/music/complete failed:", error);
    return NextResponse.json({ error: "Could not advance music queue" }, { status: 500 });
  }
}
