CREATE TABLE IF NOT EXISTS interactive_game_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_slug TEXT NOT NULL,
  overlay_key TEXT NOT NULL UNIQUE,
  live_session_id TEXT NOT NULL,
  state_json TEXT NOT NULL DEFAULT '{}',
  event_cursor INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
  ended_at INTEGER
);
CREATE INDEX IF NOT EXISTS interactive_game_rounds_created_idx
  ON interactive_game_rounds (created_at DESC);
CREATE INDEX IF NOT EXISTS interactive_game_rounds_active_idx
  ON interactive_game_rounds (ended_at, created_at DESC);
