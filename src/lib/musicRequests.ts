import { and, eq, gte, inArray } from "drizzle-orm";
import { db, withAdvisoryLock } from "@/db";
import { musicRequests } from "@/db/schema";

type SongRequestInput = {
  sourceEventId: string;
  username: string;
  displayName: string;
  message: string;
};

type YouTubeSearchResponse = {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: { title?: string; channelTitle?: string };
  }>;
};

function parseSongQuery(message: string): string | null {
  const normalized = message
    .normalize("NFC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();

  // Preferred explicit command: /song <title> (also accepts /music <title>).
  const command = normalized.match(/^\/(?:song|music)\s+(.{2,120})$/iu);
  if (command?.[1]) return command[1].normalize("NFC").trim();

  // Backward-compatible command already used by viewers: /<artist or title>.
  const legacy = normalized.match(/^\/\s*(.{2,120})$/u);
  if (legacy?.[1]) {
    const query = legacy[1].normalize("NFC").trim();
    if (query && !/^(?:song|music)$/iu.test(query)) return query;
  }

  return null;
}

export async function enqueueSongRequest(input: SongRequestInput): Promise<void> {
  const requestText = parseSongQuery(input.message);
  if (!requestText) return;

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("YOUTUBE_API_KEY is not configured");

  // One request per viewer every 30 seconds; duplicate TikTok event IDs are
  // independently protected by the unique source_event_id constraint.
  const recent = await db.select({ id: musicRequests.id })
    .from(musicRequests)
    .where(and(
      eq(musicRequests.requesterUsername, input.username.toLowerCase()),
      gte(musicRequests.createdAt, new Date(Date.now() - 30_000)),
      inArray(musicRequests.status, ["pending", "playing"]),
    ))
    .limit(1);
  if (recent.length) {
    console.info("[music] request ignored by viewer cooldown", { username: input.username });
    return;
  }

  // Search multiple embeddable results. Some queries return an unusable first
  // item even though later results are playable in the OBS YouTube iframe.
  const params = new URLSearchParams({
    part: "snippet",
    q: requestText,
    type: "video",
    videoEmbeddable: "true",
    safeSearch: "moderate",
    maxResults: "5",
    key: apiKey,
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`YouTube search failed (${response.status}): ${detail.slice(0, 180)}`);
  }
  const result = await response.json() as YouTubeSearchResponse;
  const item = result.items?.find((candidate) =>
    typeof candidate.id?.videoId === "string" && Boolean(candidate.id.videoId),
  );
  const videoId = item?.id?.videoId;
  if (!videoId) {
    console.warn("[music] YouTube returned no embeddable video for request", {
      username: input.username,
      query: requestText,
      resultCount: result.items?.length ?? 0,
    });
    return;
  }

  await withAdvisoryLock(740_106, async () => {
    // Recheck the viewer cooldown under the same lock used to assign the first
    // active song, so simultaneous chat events cannot start two players.
    const [recentRequest] = await db.select({ id: musicRequests.id })
      .from(musicRequests)
      .where(and(
        eq(musicRequests.requesterUsername, input.username.toLowerCase()),
        gte(musicRequests.createdAt, new Date(Date.now() - 30_000)),
        inArray(musicRequests.status, ["pending", "playing"]),
      ))
      .limit(1);
    if (recentRequest) {
      console.info("[music] concurrent request ignored by viewer cooldown", { username: input.username });
      return;
    }

    const [activeSong] = await db.select({ id: musicRequests.id })
      .from(musicRequests).where(eq(musicRequests.status, "playing")).limit(1);
    const [inserted] = await db.insert(musicRequests).values({
      sourceEventId: input.sourceEventId,
      requesterUsername: input.username.toLowerCase().slice(0, 80),
      requesterDisplayName: input.displayName.slice(0, 120),
      requestText: requestText.slice(0, 160),
      videoId,
      videoTitle: (item.snippet?.title || requestText).slice(0, 240),
      channelTitle: (item.snippet?.channelTitle || "").slice(0, 160),
      status: activeSong ? "pending" : "playing",
    }).onConflictDoNothing({ target: musicRequests.sourceEventId }).returning({ id: musicRequests.id });

    if (inserted) {
      console.info("[music] song request queued", {
        requestId: inserted.id,
        username: input.username,
        videoId,
        status: activeSong ? "pending" : "playing",
      });
    } else {
      console.warn("[music] duplicate song request event ignored", { sourceEventId: input.sourceEventId });
    }
  });
}
