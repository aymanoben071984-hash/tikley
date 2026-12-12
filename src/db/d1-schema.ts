import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * Cloudflare D1 schema.
 *
 * Kept separate from schema.ts while the production application still uses
 * PostgreSQL. Do not switch runtime imports until the D1 query/transaction
 * compatibility work and data verification are complete.
 *
 * Timestamps are Unix seconds (Date mode), booleans are SQLite 0/1, and JSON
 * values are stored as JSON text.
 */
const createdAt = (name: string) =>
  integer(name, { mode: "timestamp" }).notNull().default(sql`(unixepoch())`);
const nullableTimestamp = (name: string) =>
  integer(name, { mode: "timestamp" });
const updatedAt = (name = "updated_at") =>
  integer(name, { mode: "timestamp" }).notNull().default(sql`(unixepoch())`);
const jsonObject = (name: string) =>
  text(name, { mode: "json" }).$type<Record<string, unknown>>().notNull().default({});
const jsonArray = <T>(name: string) =>
  text(name, { mode: "json" }).$type<T[]>().notNull().default([]);

export interface SceneLayerItem {
  id: string;
  widgetKey: string;
  label: string;
  x: number;
  y: number;
  width: number;
  scale: number;
  visible: boolean;
  zIndex: number;
}

export const streamerProfiles = sqliteTable("streamer_profiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  displayName: text("display_name").notNull().default("Ava Stone"),
  tiktokHandle: text("tiktok_handle").notNull().default("@yourname"),
  avatarUrl: text("avatar_url").notNull().default("/avatars/a1.png"),
  avatarFrame: text("avatar_frame").notNull().default("ember-dragon"),
  bio: text("bio").notNull().default("Daily LIVE: games, music and chat with my community"),
  connectionStatus: text("connection_status").notNull().default("test_mode"),
  liveSessionId: text("live_session_id"),
  followersCount: integer("followers_count").notNull().default(5453),
  followingCount: integer("following_count").notNull().default(354),
  likesCount: integer("likes_count").notNull().default(31900),
  videosCount: integer("videos_count").notNull().default(79),
  coinsBalance: integer("coins_balance").notNull().default(42),
  sessionCoins: integer("session_coins").notNull().default(663),
  sessionPeakViewers: integer("session_peak_viewers").notNull().default(76),
  sessionAvgViewers: integer("session_avg_viewers").notNull().default(33),
  sessionNewFollowers: integer("session_new_followers").notNull().default(14),
  sessionLikes: integer("session_likes").notNull().default(116900),
  sessionGifts: integer("session_gifts").notNull().default(51),
  proPlanLabel: text("pro_plan_label").notNull().default("Pro · ends Oct 24"),
  locale: text("locale").notNull().default("en"),
  accentPreset: text("accent_preset").notNull().default("cyan"),
  canvasFormat: text("canvas_format").notNull().default("9:16"),
  ttsEnabled: integer("tts_enabled", { mode: "boolean" }).notNull().default(true),
  soundAlertsEnabled: integer("sound_alerts_enabled", { mode: "boolean" }).notNull().default(true),
  updatedAt: updatedAt(),
});

export const widgetConfigs = sqliteTable("widget_configs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  widgetKey: text("widget_key").notNull().unique(),
  title: text("title").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  theme: text("theme").notNull().default("ember-dragon"),
  animation: text("animation").notNull().default("pop"),
  avatarFrame: text("avatar_frame").notNull().default("ember-dragon"),
  primaryColor: text("primary_color").notNull().default("#28c7fa"),
  secondaryColor: text("secondary_color").notNull().default("#ff8a2b"),
  fontFamily: text("font_family").notNull().default("Inter"),
  scale: integer("scale").notNull().default(100),
  soundEnabled: integer("sound_enabled", { mode: "boolean" }).notNull().default(true),
  volume: integer("volume").notNull().default(80),
  customSettings: jsonObject("custom_settings"),
  updatedAt: updatedAt(),
});

export const avatarPresets = sqliteTable("avatar_presets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  displayName: text("display_name").notNull(),
  tiktokUsername: text("tiktok_username").notNull(),
  avatarUrl: text("avatar_url").notNull(),
  frameSlug: text("frame_slug").notNull().default("ember-dragon"),
  nameAnimation: text("name_animation").notNull().default("aurora"),
  particleFx: text("particle_fx").notNull().default("sparkles"),
  role: text("role").notNull().default("vip"),
  glowColor: text("glow_color").notNull().default("#ff7a18"),
  welcomeMessage: text("welcome_message").notNull().default("entered the LIVE!"),
  coinsTotal: integer("coins_total").notNull().default(1000),
  likesTotal: integer("likes_total").notNull().default(4200),
  sharesTotal: integer("shares_total").notNull().default(0),
  weeklyCoins: integer("weekly_coins").notNull().default(0),
  allTimeCoins: integer("all_time_coins").notNull().default(0),
  isPinned: integer("is_pinned", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt("created_at"),
});

export const gameConfigs = sqliteTable("game_configs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameSlug: text("game_slug").notNull().unique(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  isFree: integer("is_free", { mode: "boolean" }).notNull().default(true),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  cardTheme: text("card_theme").notNull().default("cyber-cyan"),
  roundDurationSec: integer("round_duration_sec").notNull().default(60),
  stateJson: jsonObject("state_json"),
  updatedAt: updatedAt(),
});

export const liveEvents = sqliteTable("live_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceEventId: text("source_event_id"),
  eventType: text("event_type").notNull(),
  username: text("username").notNull(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url").notNull(),
  avatarFrame: text("avatar_frame").notNull().default("ember-dragon"),
  giftId: text("gift_id"),
  giftName: text("gift_name"),
  giftIcon: text("gift_icon"),
  coins: integer("coins").notNull().default(0),
  likes: integer("likes").notNull().default(0),
  message: text("message"),
  effectKey: text("effect_key"),
  createdAt: createdAt("created_at"),
}, (table) => ({
  sourceEventIdUnique: uniqueIndex("live_events_source_event_id_uidx").on(table.sourceEventId),
  eventIdIdx: index("live_events_event_id_idx").on(table.id),
}));

export const linkScenes = sqliteTable("link_scenes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  platform: text("platform").notNull().default("tiktok_studio"),
  aspectRatio: text("aspect_ratio").notNull().default("9:16"),
  layersJson: text("layers_json", { mode: "json" }).$type<SceneLayerItem[]>().notNull().default([]),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  updatedAt: updatedAt(),
});

export const topBoards = sqliteTable("top_boards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  settings: jsonObject("settings"),
  lastResetAt: nullableTimestamp("last_reset_at"),
  createdAt: createdAt("created_at"),
  updatedAt: updatedAt(),
});

export const giftActions = sqliteTable("gift_actions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  screen: integer("screen").notNull().default(1),
  trigger: text("trigger").notNull().default("gift"),
  giftId: text("gift_id"),
  minCount: integer("min_count").notNull().default(1),
  threshold: integer("threshold").notNull().default(1000),
  progress: integer("progress").notNull().default(0),
  mediaType: text("media_type").notNull().default("effect"),
  mediaUrl: text("media_url").notNull().default(""),
  effect: text("effect").notNull().default("fireworks"),
  soundEnabled: integer("sound_enabled", { mode: "boolean" }).notNull().default(true),
  soundName: text("sound_name").notNull().default("fanfare"),
  soundUrl: text("sound_url").notNull().default(""),
  volume: integer("volume").notNull().default(80),
  durationSec: integer("duration_sec").notNull().default(6),
  size: integer("size").notNull().default(100),
  position: text("position").notNull().default("center"),
  fit: text("fit").notNull().default("contain"),
  showCaption: integer("show_caption", { mode: "boolean" }).notNull().default(true),
  caption: text("caption").notNull().default("{name} sent {gift}!"),
  cooldownSec: integer("cooldown_sec").notNull().default(0),
  lastFiredAt: nullableTimestamp("last_fired_at"),
  createdAt: createdAt("created_at"),
});

export const actionQueue = sqliteTable("action_queue", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actionId: integer("action_id").notNull(),
  screen: integer("screen").notNull(),
  displayName: text("display_name").notNull().default(""),
  avatarUrl: text("avatar_url").notNull().default(""),
  giftName: text("gift_name").notNull().default(""),
  amount: integer("amount").notNull().default(0),
  createdAt: createdAt("created_at"),
});

export const overlayDisplays = sqliteTable("overlay_displays", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  overlayKey: text("overlay_key").notNull().unique(),
  settings: jsonObject("settings"),
  updatedAt: updatedAt(),
});

export const overlayHeartbeats = sqliteTable("overlay_heartbeats", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  clientId: text("client_id").notNull().unique(),
  overlayTarget: text("overlay_target").notNull(),
  platformHint: text("platform_hint").notNull().default("Browser / OBS"),
  lastSeenAt: createdAt("last_seen_at"),
}, (table) => ({
  lastSeenIdx: index("overlay_heartbeats_last_seen_idx").on(table.lastSeenAt),
}));

export const musicRequests = sqliteTable("music_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceEventId: text("source_event_id").notNull().unique(),
  requesterUsername: text("requester_username").notNull(),
  requesterDisplayName: text("requester_display_name").notNull(),
  requestText: text("request_text").notNull(),
  videoId: text("video_id").notNull(),
  videoTitle: text("video_title").notNull(),
  channelTitle: text("channel_title").notNull().default(""),
  status: text("status", { enum: ["pending", "playing", "played", "skipped"] }).notNull().default("pending"),
  createdAt: createdAt("created_at"),
  updatedAt: updatedAt(),
}, (table) => ({
  statusCreatedIdx: index("music_requests_status_created_idx").on(table.status, table.createdAt),
  requesterCreatedIdx: index("music_requests_requester_created_idx").on(table.requesterUsername, table.createdAt),
}));

export const interactiveGameRounds = sqliteTable("interactive_game_rounds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  gameSlug: text("game_slug").notNull(),
  overlayKey: text("overlay_key").notNull().unique(),
  liveSessionId: text("live_session_id").notNull(),
  stateJson: jsonObject("state_json"),
  eventCursor: integer("event_cursor").notNull().default(0),
  createdAt: createdAt("created_at"),
  updatedAt: updatedAt(),
  endedAt: nullableTimestamp("ended_at"),
}, (table) => ({
  createdIdx: index("interactive_game_rounds_created_idx").on(table.createdAt),
  activeIdx: index("interactive_game_rounds_active_idx").on(table.endedAt, table.createdAt),
}));

export const authUsers = sqliteTable("auth_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("admin"),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt("created_at"),
  updatedAt: updatedAt(),
});

export const authSessions = sqliteTable("auth_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: createdAt("created_at"),
}, (table) => ({
  userIdIdx: index("auth_sessions_user_id_idx").on(table.userId),
  expiresAtIdx: index("auth_sessions_expires_at_idx").on(table.expiresAt),
}));

export const authLoginAttempts = sqliteTable("auth_login_attempts", {
  keyHash: text("key_hash").primaryKey(),
  attempts: integer("attempts").notNull().default(0),
  windowEndsAt: integer("window_ends_at", { mode: "timestamp" }).notNull(),
  updatedAt: updatedAt(),
}, (table) => ({
  windowEndsAtIdx: index("auth_login_attempts_window_ends_at_idx").on(table.windowEndsAt),
}));
