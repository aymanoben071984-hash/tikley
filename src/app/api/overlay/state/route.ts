import { db, LOCK_OVERLAY_HEARTBEATS, withAdvisoryLock } from "@/db";
import {
  avatarPresets,
  gameConfigs,
  linkScenes,
  liveEvents,
  overlayHeartbeats,
  streamerProfiles,
  widgetConfigs,
} from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { listTopBoards } from "@/lib/topBoardsServer";
import { overlayDisplays } from "@/db/schema";
import { normalizeDisplay } from "@/lib/overlayDisplay";
import { and, count, desc, eq, inArray, isNotNull, lt } from "drizzle-orm";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(request.url);
    const clientId = searchParams.get("clientId");
    const target = searchParams.get("target") || "scene";
    if (clientId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId)) {
      return NextResponse.json({ error: "Invalid clientId" }, { status: 400 });
    }
    if (!/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)?$/i.test(target)) {
      return NextResponse.json({ error: "Invalid overlay target" }, { status: 400 });
    }
    const ua = (request.headers.get("user-agent") || "").slice(0, 256);
    const platformHint = ua.includes("OBS")
      ? "OBS Studio"
      : ua.includes("TikTok") || ua.includes("Electron")
        ? "TikTok LIVE Studio"
        : "Browser Source";

    // Heartbeats are sent by the browser source at a much lower cadence than
    // state polling. Keep the existing cap and stale-row cleanup for safety.
    if (clientId) {
      await withAdvisoryLock(LOCK_OVERLAY_HEARTBEATS, async () => {
        const now = new Date();
        await db.delete(overlayHeartbeats).where(lt(overlayHeartbeats.lastSeenAt, new Date(now.getTime() - 24 * 60 * 60 * 1000)));
        const [existing] = await db.select({ clientId: overlayHeartbeats.clientId })
          .from(overlayHeartbeats).where(eq(overlayHeartbeats.clientId, clientId)).limit(1);
        if (!existing) {
          const [rowCount] = await db.select({ value: count() }).from(overlayHeartbeats);
          if (rowCount.value < 100) {
            await db.insert(overlayHeartbeats)
              .values({ clientId, overlayTarget: target, platformHint, lastSeenAt: now });
          }
        } else {
          await db.update(overlayHeartbeats)
            .set({ overlayTarget: target, platformHint, lastSeenAt: now })
            .where(eq(overlayHeartbeats.clientId, clientId));
        }
      });
    }

    const displayKey = (searchParams.get("displayKey") || target).slice(0, 120);
    const targetType = target.split("/")[0].toLowerCase();
    const subTarget = target.split("/")[1]?.toLowerCase() || "";
    const isScene = targetType === "scene";
    const isTop = targetType === "top";
    const isGame = targetType === "game";
    const isEffects = targetType === "effects";
    const specialTargets = new Set([
      "scene", "top", "game", "quran", "gift-video", "ticker", "feed",
      "social", "notes", "flag-hearts", "effects",
    ]);
    const isGenericWidget = !specialTargets.has(targetType);

    // Each browser source only receives the data its renderer consumes.
    // Previously every tiny overlay downloaded every avatar, event, scene,
    // widget and game row on every 2.2-second poll.
    const needsWidgets = isScene || isGenericWidget ||
      ["social", "notes", "flag-hearts", "effects"].includes(targetType);
    const needsAvatars = isScene || isTop || isGame || isGenericWidget;
    const needsGames = isGame;
    const needsScenes = isScene;
    const needsEvents = isScene || isGenericWidget || isEffects ||
      (isGame && subTarget === "breaking-news");
    const needsBoards = isTop;

    const [
      [profile],
      widgets,
      avatars,
      games,
      scenes,
      events,
      boards,
      [displayRow],
      participantRows,
    ] = await Promise.all([
      db.select().from(streamerProfiles).limit(1),
      needsWidgets ? db.select().from(widgetConfigs) : Promise.resolve([]),
      needsAvatars ? db.select().from(avatarPresets).orderBy(desc(avatarPresets.coinsTotal)) : Promise.resolve([]),
      needsGames ? db.select().from(gameConfigs) : Promise.resolve([]),
      needsScenes ? db.select().from(linkScenes) : Promise.resolve([]),
      needsEvents
        ? db.select().from(liveEvents)
            .where(and(isNotNull(liveEvents.sourceEventId), inArray(liveEvents.eventType, ["gift", "like", "join", "follow", "share", "chat"])))
            .orderBy(desc(liveEvents.id))
            .limit(20)
        : Promise.resolve([]),
      needsBoards ? listTopBoards() : Promise.resolve([]),
      db.select().from(overlayDisplays).where(eq(overlayDisplays.overlayKey, displayKey)).limit(1),
      needsAvatars ? db.select({ username: liveEvents.username }).from(liveEvents).where(and(isNotNull(liveEvents.sourceEventId), inArray(liveEvents.eventType, ["gift", "like", "join", "follow", "share", "chat"]))) : Promise.resolve([]),
    ]);

    // Only profiles with a provider-issued TikTok event ID are eligible for overlays.
    // This keeps legacy/demo rows (which have NULL source_event_id) out of all viewer surfaces.
    const verifiedHandles = new Set(participantRows.map((row) => row.username.trim().replace(/^@+/, "").toLowerCase()));
    const verifiedAvatars = avatars.filter((avatar) => verifiedHandles.has(avatar.tiktokUsername.trim().replace(/^@+/, "").toLowerCase()));
    // Top boards are scoped to the current LIVE counters; zero-score users stay hidden.
    const topListAvatars = verifiedAvatars.filter((avatar) => avatar.coinsTotal > 0 || avatar.likesTotal > 0);
    const display = normalizeDisplay(displayRow?.settings);

    return NextResponse.json({
      display,
      profile,
      widgets,
      avatars: profile?.connectionStatus === "live" ? verifiedAvatars : [],
      topListAvatars: profile?.connectionStatus === "live" ? topListAvatars : [],
      games,
      scenes,
      events: profile?.connectionStatus === "live" ? events : [],
      boards,
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("GET /api/overlay/state failed:", error);
    return NextResponse.json({ error: "Overlay sync failed" }, { status: 500 });
  }
}
