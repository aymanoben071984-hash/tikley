-- Tikley Cloudflare D1 initial schema.
-- Timestamp columns use Unix seconds; JSON values are stored as TEXT.
-- This creates an empty schema only. No production data is exported or imported here.

CREATE TABLE IF NOT EXISTS streamer_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL DEFAULT 'Ava Stone',
  tiktok_handle TEXT NOT NULL DEFAULT '@yourname',
  avatar_url TEXT NOT NULL DEFAULT '/avatars/a1.png',
  avatar_frame TEXT NOT NULL DEFAULT 'ember-dragon',
  bio TEXT NOT NULL DEFAULT 'Daily LIVE: games, music and chat with my community',
  connection_status TEXT NOT NULL DEFAULT 'test_mode',
  live_session_id TEXT,
  followers_count INTEGER NOT NULL DEFAULT 5453,
  following_count INTEGER NOT NULL DEFAULT 354,
  likes_count INTEGER NOT NULL DEFAULT 31900,
  videos_count INTEGER NOT NULL DEFAULT 79,
  coins_balance INTEGER NOT NULL DEFAULT 42,
  session_coins INTEGER NOT NULL DEFAULT 663,
  session_peak_viewers INTEGER NOT NULL DEFAULT 76,
  session_avg_viewers INTEGER NOT NULL DEFAULT 33,
  session_new_followers INTEGER NOT NULL DEFAULT 14,
  session_likes INTEGER NOT NULL DEFAULT 116900,
  session_gifts INTEGER NOT NULL DEFAULT 51,
  pro_plan_label TEXT NOT NULL DEFAULT 'Pro · ends Oct 24',
  locale TEXT NOT NULL DEFAULT 'en',
  accent_preset TEXT NOT NULL DEFAULT 'cyan',
  canvas_format TEXT NOT NULL DEFAULT '9:16',
  tts_enabled INTEGER NOT NULL DEFAULT 1,
  sound_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS widget_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  widget_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  theme TEXT NOT NULL DEFAULT 'ember-dragon',
  animation TEXT NOT NULL DEFAULT 'pop',
  avatar_frame TEXT NOT NULL DEFAULT 'ember-dragon',
  primary_color TEXT NOT NULL DEFAULT '#28c7fa',
  secondary_color TEXT NOT NULL DEFAULT '#ff8a2b',
  font_family TEXT NOT NULL DEFAULT 'Inter',
  scale INTEGER NOT NULL DEFAULT 100,
  sound_enabled INTEGER NOT NULL DEFAULT 1,
  volume INTEGER NOT NULL DEFAULT 80,
  custom_settings TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS avatar_presets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  display_name TEXT NOT NULL,
  tiktok_username TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  frame_slug TEXT NOT NULL DEFAULT 'ember-dragon',
  name_animation TEXT NOT NULL DEFAULT 'aurora',
  particle_fx TEXT NOT NULL DEFAULT 'sparkles',
  role TEXT NOT NULL DEFAULT 'vip',
  glow_color TEXT NOT NULL DEFAULT '#ff7a18',
  welcome_message TEXT NOT NULL DEFAULT 'entered the LIVE!',
  coins_total INTEGER NOT NULL DEFAULT 1000,
  likes_total INTEGER NOT NULL DEFAULT 4200,
  shares_total INTEGER NOT NULL DEFAULT 0,
  weekly_coins INTEGER NOT NULL DEFAULT 0,
  all_time_coins INTEGER NOT NULL DEFAULT 0,
  is_pinned INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS avatar_presets_username_idx ON avatar_presets(tiktok_username);

CREATE TABLE IF NOT EXISTS game_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  is_free INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  card_theme TEXT NOT NULL DEFAULT 'cyber-cyan',
  round_duration_sec INTEGER NOT NULL DEFAULT 60,
  state_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS live_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_event_id TEXT,
  event_type TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  avatar_frame TEXT NOT NULL DEFAULT 'ember-dragon',
  gift_id TEXT,
  gift_name TEXT,
  gift_icon TEXT,
  coins INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  effect_key TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS live_events_source_event_id_uidx ON live_events(source_event_id);
CREATE INDEX IF NOT EXISTS live_events_id_idx ON live_events(id);

CREATE TABLE IF NOT EXISTS link_scenes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'tiktok_studio',
  aspect_ratio TEXT NOT NULL DEFAULT '9:16',
  layers_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS top_boards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  settings TEXT NOT NULL DEFAULT '{}',
  last_reset_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS gift_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  screen INTEGER NOT NULL DEFAULT 1,
  trigger TEXT NOT NULL DEFAULT 'gift',
  gift_id TEXT,
  min_count INTEGER NOT NULL DEFAULT 1,
  threshold INTEGER NOT NULL DEFAULT 1000,
  progress INTEGER NOT NULL DEFAULT 0,
  media_type TEXT NOT NULL DEFAULT 'effect',
  media_url TEXT NOT NULL DEFAULT '',
  effect TEXT NOT NULL DEFAULT 'fireworks',
  sound_enabled INTEGER NOT NULL DEFAULT 1,
  sound_name TEXT NOT NULL DEFAULT 'fanfare',
  sound_url TEXT NOT NULL DEFAULT '',
  volume INTEGER NOT NULL DEFAULT 80,
  duration_sec INTEGER NOT NULL DEFAULT 6,
  size INTEGER NOT NULL DEFAULT 100,
  position TEXT NOT NULL DEFAULT 'center',
  fit TEXT NOT NULL DEFAULT 'contain',
  show_caption INTEGER NOT NULL DEFAULT 1,
  caption TEXT NOT NULL DEFAULT '{name} sent {gift}!',
  cooldown_sec INTEGER NOT NULL DEFAULT 0,
  last_fired_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS action_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action_id INTEGER NOT NULL,
  screen INTEGER NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  gift_name TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS action_queue_screen_id_idx ON action_queue(screen, id);

CREATE TABLE IF NOT EXISTS overlay_displays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  overlay_key TEXT NOT NULL UNIQUE,
  settings TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS overlay_heartbeats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id TEXT NOT NULL UNIQUE,
  overlay_target TEXT NOT NULL,
  platform_hint TEXT NOT NULL DEFAULT 'Browser / OBS',
  last_seen_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS overlay_heartbeats_last_seen_idx ON overlay_heartbeats(last_seen_at);

CREATE TABLE IF NOT EXISTS music_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_event_id TEXT NOT NULL UNIQUE,
  requester_username TEXT NOT NULL,
  requester_display_name TEXT NOT NULL,
  request_text TEXT NOT NULL,
  video_id TEXT NOT NULL,
  video_title TEXT NOT NULL,
  channel_title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'playing', 'played', 'skipped')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS music_requests_status_created_idx ON music_requests(status, created_at);
CREATE INDEX IF NOT EXISTS music_requests_requester_created_idx ON music_requests(requester_username, created_at);

CREATE TABLE IF NOT EXISTS auth_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES auth_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_id_idx ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS auth_login_attempts (
  key_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_ends_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS auth_login_attempts_window_ends_at_idx ON auth_login_attempts(window_ends_at);
