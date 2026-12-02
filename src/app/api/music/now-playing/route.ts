import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { musicRequests, streamerProfiles } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [profile] = await db.select({ connectionStatus: streamerProfiles.connectionStatus })
      .from(streamerProfiles).limit(1);
    if (profile?.connectionStatus !== "live") {
      return NextResponse.json({ live: false, current: null }, { headers: { "Cache-Control": "no-store" } });
    }
    const [current] = await db.select().from(musicRequests)
      .where(eq(musicRequests.status, "playing")).orderBy(asc(musicRequests.createdAt)).limit(1);
    return NextResponse.json({ live: true, current: current ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/music/now-playing failed:", error);
    return NextResponse.json({ live: false, current: null }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
