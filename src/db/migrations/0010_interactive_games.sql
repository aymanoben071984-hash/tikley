CREATE TABLE IF NOT EXISTS interactive_game_rounds (
  id serial PRIMARY KEY,
  game_slug varchar(64) NOT NULL,
  overlay_key varchar(120) NOT NULL UNIQUE,
  live_session_id varchar(64) NOT NULL,
  state_json jsonb NOT NULL,
  event_cursor integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX IF NOT EXISTS interactive_game_rounds_created_idx ON interactive_game_rounds (created_at DESC);
CREATE INDEX IF NOT EXISTS interactive_game_rounds_active_idx ON interactive_game_rounds (ended_at, created_at DESC);
