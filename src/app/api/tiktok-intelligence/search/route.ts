import { getSessionUser, isSameOrigin } from "@/lib/auth";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ProviderAccount = {
  username?: string; displayName?: string; avatarUrl?: string; bio?: string;
  tiktokId?: string | number | null; followers?: number | null; following?: number | null;
  likes?: number | null; videoCount?: number | null; photoCount?: number | null;
  createdAt?: string | null; country?: string | null; city?: string | null;
  lastActiveAt?: string | null; lastUsernameChangeAt?: string | null; level?: number | null;
  videos?: Array<{ id?: string; coverUrl?: string; title?: string; url?: string; type?: string }>;
  source?: string; verified?: boolean;
};

function safeString(value: unknown, max = 500): string | undefined {
  return typeof value === "string" ? value.slice(0, max) : undefined;
}
function safeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
function safeUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : undefined; } catch { return undefined; }
}
function safeDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function normalize(raw: Record<string, unknown>, username: string, source: string): ProviderAccount {
  const rawVideos = Array.isArray(raw.videos) ? raw.videos : [];
  const videos = rawVideos.slice(0, 30).map((entry) => {
    const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    return {
      id: safeString(item.id, 100),
      coverUrl: safeUrl(item.coverUrl ?? item.cover_url),
      title: safeString(item.title ?? item.desc, 300),
      url: safeUrl(item.url ?? item.shareUrl),
      type: safeString(item.type, 30),
    };
  });
  return {
    username: safeString(raw.username, 50) || username,
    displayName: safeString(raw.displayName ?? raw.nickname, 120),
    avatarUrl: safeUrl(raw.avatarUrl ?? raw.avatar_url),
    bio: safeString(raw.bio ?? raw.signature, 1000),
    tiktokId: typeof raw.tiktokId === "string" || typeof raw.tiktokId === "number" ? raw.tiktokId : null,
    followers: safeNumber(raw.followers ?? raw.followerCount),
    following: safeNumber(raw.following ?? raw.followingCount),
    likes: safeNumber(raw.likes ?? raw.heartCount),
    videoCount: safeNumber(raw.videoCount ?? raw.video_count),
    photoCount: safeNumber(raw.photoCount ?? raw.photo_count),
    createdAt: safeDate(raw.createdAt ?? raw.createTime),
    country: safeString(raw.country, 100) || null,
    city: safeString(raw.city, 100) || null,
    lastActiveAt: safeDate(raw.lastActiveAt),
    lastUsernameChangeAt: safeDate(raw.lastUsernameChangeAt),
    level: safeNumber(raw.level),
    videos,
    source: safeString(raw.source, 100) || source,
    verified: raw.verified === true,
  };
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Please sign in to use Account Intelligence." }, { status: 401 });
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }
  try {
    const body = await request.json() as { username?: unknown; mode?: unknown };
    const username = typeof body.username === "string" ? body.username.trim().replace(/^@/, "") : "";
    const mode = body.mode === "connected" ? "connected" : "public";
    if (!/^[a-zA-Z0-9._]{2,24}$/.test(username)) {
      return NextResponse.json({ error: "Enter a valid TikTok username." }, { status: 400 });
    }

    if (mode === "connected") {
      return NextResponse.json({ error: "Owner-authorized lookup is not enabled yet. Tikley must complete TikTok OAuth approval and receive the owner’s consent before this mode can return account data." }, { status: 501 });
    }

    const endpoint = process.env.TIKTOK_INTELLIGENCE_API_URL;
    const apiKey = process.env.TIKTOK_INTELLIGENCE_API_KEY;
    if (!endpoint || !apiKey) {
      return NextResponse.json({
        error: mode === "connected"
          ? "Owner-authorized TikTok lookup is not configured yet. Configure the approved TikTok OAuth integration before using this mode."
          : "The public lookup provider is not configured yet. Add TIKTOK_INTELLIGENCE_API_URL and TIKTOK_INTELLIGENCE_API_KEY in the server environment to enable live account searches.",
      }, { status: 503 });
    }

    const url = new URL(endpoint);
    url.searchParams.set("username", username);
    url.searchParams.set("mode", mode);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let providerResponse: Response;
    try {
      providerResponse = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
        cache: "no-store",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!providerResponse.ok) {
      return NextResponse.json({ error: providerResponse.status === 404 ? "TikTok account not found by the configured source." : "The account data provider is temporarily unavailable." }, { status: providerResponse.status === 404 ? 404 : 502 });
    }
    const payload = await providerResponse.json() as Record<string, unknown>;
    const raw = payload.account && typeof payload.account === "object" ? payload.account as Record<string, unknown> : payload;
    return NextResponse.json({ account: normalize(raw, username, mode === "connected" ? "Owner-authorized provider" : "Public profile provider") });
  } catch (error) {
    console.error("TikTok account intelligence lookup failed:", error);
    return NextResponse.json({ error: "Unable to complete the account lookup. Please try again later." }, { status: 502 });
  }
}
