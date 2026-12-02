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

export async function enqueueSongRequest(input: SongRequestInput): Promise<void> {
  // Preserve the original script: YouTube search accepts Arabic, French,
  // English, and mixed-language queries. Normalize equivalent Unicode input
  // without transliterating or translating the viewer's text.
  const normalizedMessage = input.message
    .normalize("NFC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
  const match = normalizedMessage.match(/^\/\s*(.{2,120})$/u);
  if (!match) return;

  // "Artist - Song title" and a song title by itself are both valid queries.
  const requestText = match[1].normalize("NFC").trim();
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
  if (recent.length) return;

  // No language filter: let YouTube match the supplied language and script.
  const params = new URLSearchParams({
    part: "snippet",
    q: requestText,
    type: "video",
    videoEmbeddable: "true",
    safeSearch: "moderate",
    maxResults: "1",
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
  const item = result.items?.[0];
  const videoId = item?.id?.videoId;
  if (!videoId) return;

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
    if (recentRequest) return;

    const [activeSong] = await db.select({ id: musicRequests.id })
      .from(musicRequests).where(eq(musicRequests.status, "playing")).limit(1);
    await db.insert(musicRequests).values({
      sourceEventId: input.sourceEventId,
      requesterUsername: input.username.toLowerCase().slice(0, 80),
      requesterDisplayName: input.displayName.slice(0, 120),
      requestText: requestText.slice(0, 160),
      videoId,
      videoTitle: (item.snippet?.title || requestText).slice(0, 240),
      channelTitle: (item.snippet?.channelTitle || "").slice(0, 160),
      status: activeSong ? "pending" : "playing",
    }).onConflictDoNothing({ target: musicRequests.sourceEventId });
  });
}
