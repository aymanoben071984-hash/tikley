import { LOCK_SEED, db, withAdvisoryLock } from "@/db";
import {
  gameConfigs,
  linkScenes,
  streamerProfiles,
  widgetConfigs,
} from "@/db/schema";
import { FREE_GAMES_CATALOG } from "@/lib/catalog";
import { count, eq } from "drizzle-orm";
import { BREAKING_NEWS_DEFAULTS } from "@/lib/breakingNews";
import { FLAG_HEARTS_DEFAULTS } from "@/lib/flagHearts";
import { NOTES_STARTER } from "@/lib/streamNotes";
import { SOCIAL_DEFAULTS } from "@/lib/socialMedia";
import { QURAN_DEFAULTS, QURAN_STATE_DEFAULT } from "@/lib/quran";
import { NEWS_TICKER_DEFAULTS, STREAM_TIMER_DEFAULTS } from "@/lib/liveOverlays";

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

/** Default state for overlays added to the catalog after the first seed. */
function initialGameState(slug: string): Record<string, unknown> {
  if (slug === "breaking-news") {
    return { phase: "running", startedAt: null, config: BREAKING_NEWS_DEFAULTS };
  }
  if (slug === "news-ticker") {
    return { phase: "running", startedAt: Date.now(), config: NEWS_TICKER_DEFAULTS };
  }
  if (slug === "stream-timer") {
    return { phase: "running", startedAt: Date.now(), baseline: null, config: STREAM_TIMER_DEFAULTS };
  }
  if (slug === "mit-halay-party") return { status: "active", bpm: 105, dancers: [] };
  if (slug === "mit-avatar-arena") return { status: "active", players: [] };
  return { status: "idle", round: 1 };
}

/** Make sure every catalog overlay has a row (adds new ones to existing databases). */
async function ensureGameRows(): Promise<void> {
  await db
    .insert(gameConfigs)
    .values(
      FREE_GAMES_CATALOG.map((g) => ({
        gameSlug: g.slug,
        title: g.title,
        category: g.category,
        isFree: true,
        enabled: true,
        cardTheme: "cyber-cyan",
        roundDurationSec: 60,
        stateJson: initialGameState(g.slug),
      })),
    )
    .onConflictDoNothing();
}

/** Widgets added after the first seed. */
async function ensureExtraWidgets(): Promise<void> {
  await db
    .insert(widgetConfigs)
    .values([
      { widgetKey: "flag-hearts", title: "Flag Hearts", theme: "glossy", customSettings: { flagHearts: FLAG_HEARTS_DEFAULTS } },
      { widgetKey: "notes", title: "Stream Notes", theme: "sticky", customSettings: { notesConfig: NOTES_STARTER } },
      { widgetKey: "social", title: "Social Media", theme: "overlaylive-badge", customSettings: { social: SOCIAL_DEFAULTS } },
      { widgetKey: "quran", title: "Quran Recitation", theme: "minimal", customSettings: { config: QURAN_DEFAULTS, state: QURAN_STATE_DEFAULT } },
    ])
    .onConflictDoNothing();
}

async function runSeed(): Promise<void> {
  await withAdvisoryLock(LOCK_SEED, async () => {
    await runInitialSeed();
    await ensureGameRows();
    await ensureExtraWidgets();
    await ensureRealAccountDefaults();
  });
}

/** Replace only known template account values; never overwrite a user-configured handle. */
async function ensureRealAccountDefaults(): Promise<void> {
  const [profile] = await db.select().from(streamerProfiles).limit(1);
  const placeholderHandles = new Set(["@yourname", "@aymenvoiceover"]);
  if (profile && placeholderHandles.has(profile.tiktokHandle.trim().toLowerCase())) {
    await db.update(streamerProfiles).set({
      tiktokHandle: "@radiohawakom",
      ...(profile.displayName === "Ava Stone" ? { displayName: "🇹🇳 AyMen Ben 🇹🇳" } : {}),
      connectionStatus: "waiting",
      liveSessionId: null,
      updatedAt: new Date(),
    }).where(eq(streamerProfiles.id, profile.id));
  }

  const [branding] = await db.select().from(widgetConfigs)
    .where(eq(widgetConfigs.widgetKey, "branding"))
    .limit(1);
  const settings = (branding?.customSettings || {}) as Record<string, unknown>;
  const oldHandle = typeof settings.tiktok === "string" ? settings.tiktok.trim().toLowerCase() : "";
  if (branding && placeholderHandles.has(oldHandle)) {
    await db.update(widgetConfigs).set({
      customSettings: { ...settings, tiktok: "@radiohawakom" },
      updatedAt: new Date(),
    }).where(eq(widgetConfigs.id, branding.id));
  }
}

async function runInitialSeed(): Promise<void> {
  const [{ value: profileCount }] = await db
    .select({ value: count() })
    .from(streamerProfiles);

  if (profileCount > 0) {
    return;
  }

  await db.insert(streamerProfiles).values({
    displayName: "🇹🇳 AyMen Ben 🇹🇳",
    tiktokHandle: "@radiohawakom",
    avatarUrl: "",
    avatarFrame: "ember-dragon",
    bio: "TikTok LIVE creator",
    connectionStatus: "waiting",
    followersCount: 0,
    followingCount: 0,
    likesCount: 0,
    videosCount: 0,
    coinsBalance: 0,
    sessionCoins: 0,
    sessionPeakViewers: 0,
    sessionAvgViewers: 0,
    sessionNewFollowers: 0,
    sessionLikes: 0,
    sessionGifts: 0,
    proPlanLabel: "",
    locale: "en",
    accentPreset: "cyan",
    canvasFormat: "9:16",
    ttsEnabled: true,
    soundAlertsEnabled: true,
  });;

  await db
    .insert(widgetConfigs)
    .values([
      {
        widgetKey: "top-lists",
        title: "Top Gifters & Coin Leaderboard",
        enabled: true,
        theme: "ember-dragon",
        animation: "pop",
        avatarFrame: "ember-dragon",
        primaryColor: "#28c7fa",
        secondaryColor: "#ff8a2b",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: true,
        volume: 80,
        customSettings: {
          mode: "podium",
          metric: "coins",
          maxRows: 5,
          artworkTheme: "board-ember-dragon",
          showAvatars: true,
          showFrames: true,
        },
      },
      {
        widgetKey: "goals",
        title: "LIVE Coin & Heart Goal",
        enabled: true,
        theme: "goal-liquid-heart",
        animation: "float",
        avatarFrame: "sakura-fox",
        primaryColor: "#fb7185",
        secondaryColor: "#28c7fa",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: true,
        volume: 75,
        customSettings: {
          goalType: "coins",
          label: "Daily Coin Goal",
          current: 0,
          target: 1000,
          vesselStyle: "goal-liquid-heart",
        },
      },
      {
        widgetKey: "gift-alerts",
        title: "Real-Time Gift Alerts",
        enabled: true,
        theme: "royal-ember",
        animation: "zoom",
        avatarFrame: "ember-dragon",
        primaryColor: "#fb923c",
        secondaryColor: "#facc15",
        fontFamily: "Roadster",
        scale: 100,
        soundEnabled: true,
        volume: 85,
        customSettings: {
          minCoins: 1,
          template: "{user} sent {gift}!",
          durationSec: 5,
        },
      },
      {
        widgetKey: "gift-videos",
        title: "Gift Videos & Multi-Screen Actions",
        enabled: true,
        theme: "cinema-burst",
        animation: "bounce",
        avatarFrame: "stormfang-wolf",
        primaryColor: "#a855f7",
        secondaryColor: "#22d3ee",
        fontFamily: "Roadster",
        scale: 100,
        soundEnabled: true,
        volume: 90,
        customSettings: {
          screens: 2,
          lionTriggerEffect: "fireworks",
          roseTriggerEffect: "hearts",
        },
      },
      {
        widgetKey: "follow-join",
        title: "Follow & VIP Join Alerts",
        enabled: true,
        theme: "neon",
        animation: "rise",
        avatarFrame: "arcade-bunny",
        primaryColor: "#22d3ee",
        secondaryColor: "#f472b6",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: true,
        volume: 75,
        customSettings: {
          followStyle: "cyber",
          joinStyle: "vip-framed",
          welcomeText: "welcomed into the LIVE!",
          plateArtwork: "plate-night-owl",
        },
      },
      {
        widgetKey: "event-feed",
        title: "Latest Events Ticker",
        enabled: true,
        theme: "solar-orbit",
        animation: "slide",
        avatarFrame: "volt-fox",
        primaryColor: "#38bdf8",
        secondaryColor: "#fbbf24",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: false,
        volume: 60,
        customSettings: {
          direction: "ltr",
          showGifts: true,
          showFollows: true,
          showLikes: true,
          showShares: true,
        },
      },
      {
        widgetKey: "chat-box",
        title: "TikTok LIVE Chat Box (18+ Themes)",
        enabled: true,
        theme: "dynamic-island",
        animation: "pop",
        avatarFrame: "moonpaw-cat",
        primaryColor: "#28c7fa",
        secondaryColor: "#a855f7",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: false,
        volume: 50,
        customSettings: {
          showBadges: true,
          showAvatars: true,
          direction: "ltr",
          maxMessages: 6,
        },
      },
      {
        widgetKey: "effects",
        title: "15 Screen Effects & Rising Hearts",
        enabled: true,
        theme: "confetti",
        animation: "float",
        avatarFrame: "cloudwing-halo",
        primaryColor: "#fb7185",
        secondaryColor: "#38bdf8",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: true,
        volume: 80,
        customSettings: {
          risingAvatarHearts: true,
          autoEffectOnLion: true,
        },
      },
      {
        widgetKey: "tts-sound",
        title: "TTS Chat Reader & Sound Alerts",
        enabled: true,
        theme: "voice-pro",
        animation: "pulse",
        avatarFrame: "neon-headphones",
        primaryColor: "#22d3ee",
        secondaryColor: "#34d399",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: true,
        volume: 85,
        customSettings: {
          voicePitch: 1.05,
          voiceRate: 1.0,
          readAllChat: true,
          readPrefix: "!say",
          announceGifts: true,
        },
      },
      {
        widgetKey: "branding",
        title: "Social Media, Branding & Stream Notes",
        enabled: true,
        theme: "night-owl",
        animation: "shimmer",
        avatarFrame: "honeybee-royale",
        primaryColor: "#28c7fa",
        secondaryColor: "#ff8a2b",
        fontFamily: "Inter",
        scale: 100,
        soundEnabled: false,
        volume: 0,
        customSettings: {
          tiktok: "@radiohawakom",
          instagram: "",
          youtube: "",
          discord: "",
          noteText: "🎁 Top #1 Gifter picks the next game! Type !join in chat",
          waitingScreen: "none",
        },
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(gameConfigs)
    .values(
      FREE_GAMES_CATALOG.map((g) => ({
        gameSlug: g.slug,
        title: g.title,
        category: g.category,
        isFree: true,
        enabled: true,
        cardTheme: "cyber-cyan",
        roundDurationSec: 60,
        stateJson: initialGameState(g.slug),
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(linkScenes)
    .values([
      {
        slug: "tiktok-studio",
        name: "TikTok LIVE Studio Vertical (9:16)",
        platform: "tiktok_studio",
        aspectRatio: "9:16",
        isActive: true,
        layersJson: [
          {
            id: "layer-top",
            widgetKey: "top-lists",
            label: "Top Gifters Podium",
            x: 6,
            y: 4,
            width: 88,
            scale: 95,
            visible: true,
            zIndex: 10,
          },
          {
            id: "layer-goal",
            widgetKey: "goals",
            label: "Coin / Heart Goal",
            x: 8,
            y: 26,
            width: 84,
            scale: 95,
            visible: true,
            zIndex: 20,
          },
          {
            id: "layer-alerts",
            widgetKey: "gift-alerts",
            label: "Gift & VIP Join Alerts",
            x: 10,
            y: 41,
            width: 80,
            scale: 100,
            visible: true,
            zIndex: 40,
          },
          {
            id: "layer-chat",
            widgetKey: "chat-box",
            label: "Dynamic Island Chat",
            x: 6,
            y: 58,
            width: 88,
            scale: 95,
            visible: true,
            zIndex: 30,
          },
          {
            id: "layer-feed",
            widgetKey: "event-feed",
            label: "Latest Events Ticker",
            x: 4,
            y: 84,
            width: 92,
            scale: 90,
            visible: true,
            zIndex: 15,
          },
        ],
      },
      {
        slug: "obs-studio",
        name: "OBS Studio Widescreen (16:9)",
        platform: "obs",
        aspectRatio: "16:9",
        isActive: true,
        layersJson: [
          {
            id: "obs-top",
            widgetKey: "top-lists",
            label: "Top Gifters Podium",
            x: 3,
            y: 5,
            width: 38,
            scale: 95,
            visible: true,
            zIndex: 10,
          },
          {
            id: "obs-goal",
            widgetKey: "goals",
            label: "Liquid Heart Goal",
            x: 66,
            y: 5,
            width: 31,
            scale: 95,
            visible: true,
            zIndex: 20,
          },
          {
            id: "obs-alerts",
            widgetKey: "gift-alerts",
            label: "Center Gift & VIP Alerts",
            x: 32,
            y: 28,
            width: 36,
            scale: 100,
            visible: true,
            zIndex: 40,
          },
          {
            id: "obs-chat",
            widgetKey: "chat-box",
            label: "Stream Chat Box",
            x: 3,
            y: 52,
            width: 34,
            scale: 95,
            visible: true,
            zIndex: 30,
          },
          {
            id: "obs-feed",
            widgetKey: "event-feed",
            label: "Bottom Event Strip",
            x: 20,
            y: 87,
            width: 60,
            scale: 95,
            visible: true,
            zIndex: 15,
          },
        ],
      },
    ])
    .onConflictDoNothing();


}
