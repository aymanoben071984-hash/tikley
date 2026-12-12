import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/db";
import { interactiveGameRounds, liveEvents, streamerProfiles } from "@/db/schema";
import { actionForLiveEvent, checkInteractiveTime, moveInteractiveGame, type InteractiveRoundState } from "@/lib/interactiveGamesEngine";

const LIVE_EVENT_TYPES = ["gift", "like", "chat", "follow", "join", "share"];

export class InteractiveGameError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function createLiveGameRound(gameSlug: string, durationSec: number, barnWarSettings?: import("@/lib/barnWarEngine").BarnWarSettings, gameSettings?: import("@/lib/interactiveGameSettings").GameSettings) {
  return db.transaction(async (tx) => {
    const [profile] = await tx.select().from(streamerProfiles).limit(1).for("update");
    if (!profile || profile.connectionStatus !== "live" || !profile.liveSessionId) {
      throw new InteractiveGameError(409, "Start a real TikTok LIVE before launching a game.");
    }
    const [latest] = await tx.select({ id: liveEvents.id }).from(liveEvents)
      .where(isNotNull(liveEvents.sourceEventId)).orderBy(desc(liveEvents.id)).limit(1);
    await tx.update(interactiveGameRounds)
      .set({ endedAt: new Date(), updatedAt: new Date() })
      .where(isNull(interactiveGameRounds.endedAt));
    const [round] = await tx.insert(interactiveGameRounds).values({
      gameSlug,
      overlayKey: randomUUID(),
      liveSessionId: profile.liveSessionId,
      stateJson: (await import("@/lib/interactiveGamesEngine")).createInteractiveRound(gameSlug, durationSec, barnWarSettings, gameSettings) as unknown as Record<string, unknown>,
      eventCursor: latest?.id ?? 0,
    }).returning();
    return round;
  });
}

export async function advanceLiveGameRound(overlayKey?: string) {
  return db.transaction(async (tx) => {
    const [profile] = await tx.select().from(streamerProfiles).limit(1);
    const whereRound = overlayKey
      ? eq(interactiveGameRounds.overlayKey, overlayKey)
      : isNull(interactiveGameRounds.endedAt);
    const [round] = await tx.select().from(interactiveGameRounds)
      .where(whereRound).orderBy(desc(interactiveGameRounds.createdAt)).limit(1).for("update");
    if (!round) return { round: null, live: profile?.connectionStatus === "live" };
    let state = round.stateJson as unknown as InteractiveRoundState;
    if (round.endedAt && state.status === "playing") {
      state = { ...state, status: "finished", winner: "Round closed", message: "This round was closed when another game started." };
      await tx.update(interactiveGameRounds).set({ stateJson: state as unknown as Record<string, unknown>, updatedAt: new Date() }).where(eq(interactiveGameRounds.id, round.id));
      return { round: { ...round, stateJson: state }, live: profile?.connectionStatus === "live" };
    }
    if (!profile || profile.connectionStatus !== "live" || profile.liveSessionId !== round.liveSessionId) {
      state = { ...checkInteractiveTime(state), status: "finished", winner: "LIVE ended", message: "This game ended because the TikTok LIVE session is no longer active." };
      await tx.update(interactiveGameRounds).set({ stateJson: state as unknown as Record<string, unknown>, endedAt: new Date(), updatedAt: new Date() }).where(eq(interactiveGameRounds.id, round.id));
      return { round: { ...round, stateJson: state }, live: false };
    }
    if (state.status === "finished") {
      if (!round.endedAt) await tx.update(interactiveGameRounds).set({ endedAt: new Date(), updatedAt: new Date() }).where(eq(interactiveGameRounds.id, round.id));
      return { round: { ...round, stateJson: state }, live: true };
    }
    const events = await tx.select().from(liveEvents)
      .where(and(gt(liveEvents.id, round.eventCursor), isNotNull(liveEvents.sourceEventId)))
      .orderBy(asc(liveEvents.id)).limit(200);
    let cursor = round.eventCursor;
    for (const event of events) {
      cursor = event.id;
      if (!LIVE_EVENT_TYPES.includes(event.eventType)) continue;
      const mapped = actionForLiveEvent(state, {
        id: event.id, eventType: event.eventType, username: event.username, displayName: event.displayName,
        message: event.message, coins: event.coins, likes: event.likes, giftId: event.giftId, giftName: event.giftName,
      });
      if (!mapped) continue;
      try { state = moveInteractiveGame(state, mapped.action, mapped.cell ?? -1, event.displayName || event.username); }
      catch { /* Invalid viewer commands never break the LIVE event pipeline. */ }
      if (state.status === "finished") break;
    }
    state = checkInteractiveTime(state);
    const endedAt = state.status === "finished" ? new Date() : null;
    const [updated] = await tx.update(interactiveGameRounds)
      .set({ stateJson: state as unknown as Record<string, unknown>, eventCursor: cursor, updatedAt: new Date(), ...(endedAt ? { endedAt } : {}) })
      .where(eq(interactiveGameRounds.id, round.id)).returning();
    return { round: updated, live: true };
  });
}

export async function submitLiveGameMove(action: string, cell: number, player: string) {
  return db.transaction(async (tx) => {
    const [profile] = await tx.select().from(streamerProfiles).limit(1);
    if (!profile || profile.connectionStatus !== "live" || !profile.liveSessionId) {
      throw new InteractiveGameError(409, "A real TikTok LIVE is required to play.");
    }
    const [round] = await tx.select().from(interactiveGameRounds)
      .where(isNull(interactiveGameRounds.endedAt)).orderBy(desc(interactiveGameRounds.createdAt)).limit(1).for("update");
    if (!round || round.liveSessionId !== profile.liveSessionId) throw new InteractiveGameError(409, "No active game exists for this LIVE session.");
    const state = moveInteractiveGame(round.stateJson as unknown as InteractiveRoundState, action, cell, player);
    const endedAt = state.status === "finished" ? new Date() : null;
    const [updated] = await tx.update(interactiveGameRounds)
      .set({ stateJson: state as unknown as Record<string, unknown>, updatedAt: new Date(), ...(endedAt ? { endedAt } : {}) })
      .where(eq(interactiveGameRounds.id, round.id)).returning();
    return updated;
  });
}
