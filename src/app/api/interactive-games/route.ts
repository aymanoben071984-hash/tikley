import { NextResponse } from "next/server";
import { getSessionUser, isSameOrigin } from "@/lib/auth";
import { INTERACTIVE_GAME_IDS } from "@/lib/interactiveGamesCatalog";
import { updateBarnWarSettings } from "@/lib/barnWarEngine";
import type { InteractiveRoundState } from "@/lib/interactiveGamesEngine";
import { advanceLiveGameRound, createLiveGameRound, InteractiveGameError, submitLiveGameMove } from "@/lib/interactiveGamesServer";
import { db } from "@/db";
import { interactiveGameRounds } from "@/db/schema";
import { desc, isNull, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function isAdmin(request: Request) {
  const user = await getSessionUser(request);
  return user?.role === "admin";
}

export async function GET(request: Request) {
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const result = await advanceLiveGameRound();
    return NextResponse.json({ round: result.round, live: result.live }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("GET /api/interactive-games failed:", error);
    return NextResponse.json({ error: "Unable to load the interactive game." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  if (!(await isAdmin(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action || "");
    if (action === "start") {
      const gameSlug = String(body.gameSlug || "");
      if (!INTERACTIVE_GAME_IDS.has(gameSlug)) return NextResponse.json({ error: "Unknown game." }, { status: 400 });
      const duration = Number(body.durationSec ?? 120);
      if (!Number.isFinite(duration) || duration < 30 || duration > 600) return NextResponse.json({ error: "Duration must be between 30 and 600 seconds." }, { status: 400 });
      const barnWarSettings = gameSlug === "barn-war" && body.barnWarSettings && typeof body.barnWarSettings === "object" ? body.barnWarSettings as import("@/lib/barnWarEngine").BarnWarSettings : undefined;
      if (gameSlug === "barn-war" && (![120, 180, 240, 300].includes(duration))) return NextResponse.json({ error: "Barn War duration must be 2–5 minutes." }, { status: 400 });
      const gameSettings = body.gameSettings && typeof body.gameSettings === "object" ? body.gameSettings as import("@/lib/interactiveGameSettings").GameSettings : undefined;
      const round = await createLiveGameRound(gameSlug, duration, barnWarSettings, gameSettings);
      return NextResponse.json({ round, overlayUrl: "/interactive-games/overlay/" + round.overlayKey });
    }
    if (action === "settings") {
      const [round] = await db.select().from(interactiveGameRounds).where(isNull(interactiveGameRounds.endedAt)).orderBy(desc(interactiveGameRounds.createdAt)).limit(1);
      if (!round || round.gameSlug !== "barn-war") return NextResponse.json({ error: "No active Barn War round." }, { status: 404 });
      const state = round.stateJson as unknown as InteractiveRoundState;
      if (!state.barnWar) return NextResponse.json({ error: "Barn War settings are unavailable." }, { status: 409 });
      const patch = body.settings && typeof body.settings === "object" ? body.settings as Partial<import("@/lib/barnWarEngine").BarnWarSettings> : {};
      const barnWar = updateBarnWarSettings(state.barnWar, patch);
      const nextState = { ...state, barnWar };
      const [updated] = await db.update(interactiveGameRounds).set({ stateJson: nextState as unknown as Record<string, unknown>, updatedAt: new Date() }).where(eq(interactiveGameRounds.id, round.id)).returning();
      return NextResponse.json({ round: updated });
    }
    if (action === "move") {
      const moveAction = String(body.move || "");
      const cell = Number.isInteger(body.cell) ? Number(body.cell) : -1;
      const player = typeof body.player === "string" ? body.player.slice(0, 32) : "Host";
      const round = await submitLiveGameMove(moveAction, cell, player);
      return NextResponse.json({ round });
    }
    if (action === "end") {
      const [round] = await db.select().from(interactiveGameRounds).where(isNull(interactiveGameRounds.endedAt)).orderBy(desc(interactiveGameRounds.createdAt)).limit(1);
      if (!round) return NextResponse.json({ error: "No active game." }, { status: 404 });
      const state = { ...(round.stateJson as Record<string, unknown>), status: "finished", winner: "Host", message: "The host ended this round." };
      const [updated] = await db.update(interactiveGameRounds).set({ stateJson: state, endedAt: new Date(), updatedAt: new Date() }).where(eq(interactiveGameRounds.id, round.id)).returning();
      return NextResponse.json({ round: updated });
    }
    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (error) {
    if (error instanceof InteractiveGameError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("POST /api/interactive-games failed:", error);
    return NextResponse.json({ error: "Unable to update the interactive game." }, { status: 500 });
  }
}
