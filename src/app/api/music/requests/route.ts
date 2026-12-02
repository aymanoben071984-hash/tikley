import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { musicRequests } from "@/db/schema";
import { getSessionUser, isSameOrigin } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function requireAdmin(request: Request, mutation = false) {
  const user = await getSessionUser(request);
  return user?.role === "admin" && (!mutation || isSameOrigin(request));
}

export async function GET(request: Request) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const requests = await db.select().from(musicRequests)
      .orderBy(desc(musicRequests.createdAt)).limit(60);
    return NextResponse.json({
      requests,
      youtubeConfigured: Boolean(process.env.YOUTUBE_API_KEY),
      obsUrl: `${new URL(request.url).origin}/overlay/music`,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/music/requests failed:", error);
    return NextResponse.json({ error: "Music queue is unavailable. Apply migration 0005 first." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!(await requireAdmin(request, true))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json() as { action?: string; id?: number };
    if (body.action === "start" && Number.isInteger(body.id)) {
      const [playing] = await db.select({ id: musicRequests.id }).from(musicRequests)
        .where(eq(musicRequests.status, "playing")).limit(1);
      if (playing) return NextResponse.json({ error: "A song is already playing. Skip it first." }, { status: 409 });
      const [started] = await db.update(musicRequests)
        .set({ status: "playing", updatedAt: new Date() })
        .where(and(eq(musicRequests.id, body.id!), eq(musicRequests.status, "pending")))
        .returning();
      if (!started) return NextResponse.json({ error: "Pending request not found" }, { status: 404 });
    } else if (body.action === "skip" && Number.isInteger(body.id)) {
      const [skipped] = await db.update(musicRequests)
        .set({ status: "skipped", updatedAt: new Date() })
        .where(and(eq(musicRequests.id, body.id!), eq(musicRequests.status, "playing")))
        .returning();
      if (!skipped) return NextResponse.json({ error: "Playing request not found" }, { status: 404 });
      const [next] = await db.select({ id: musicRequests.id }).from(musicRequests)
        .where(eq(musicRequests.status, "pending")).orderBy(asc(musicRequests.createdAt)).limit(1);
      if (next) await db.update(musicRequests).set({ status: "playing", updatedAt: new Date() })
        .where(and(eq(musicRequests.id, next.id), eq(musicRequests.status, "pending")));
    } else if (body.action === "delete" && Number.isInteger(body.id)) {
      await db.delete(musicRequests).where(and(eq(musicRequests.id, body.id!), eq(musicRequests.status, "pending")));
    } else if (body.action === "clear") {
      await db.delete(musicRequests).where(eq(musicRequests.status, "pending"));
    } else {
      return NextResponse.json({ error: "Invalid music action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/music/requests failed:", error);
    return NextResponse.json({ error: "Music queue action failed" }, { status: 500 });
  }
}
