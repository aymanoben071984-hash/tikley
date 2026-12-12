import { NextResponse } from "next/server";
import { advanceLiveGameRound } from "@/lib/interactiveGamesServer";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(key)) return NextResponse.json({ error: "Overlay not found." }, { status: 404 });
  try {
    const result = await advanceLiveGameRound(key);
    if (!result.round) return NextResponse.json({ round: null, live: result.live }, { headers: { "Cache-Control": "no-store, max-age=0" } });
    return NextResponse.json({ round: result.round, live: result.live }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("Interactive game overlay failed:", error);
    return NextResponse.json({ error: "Overlay temporarily unavailable." }, { status: 500 });
  }
}
