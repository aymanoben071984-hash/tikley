CREATE TABLE IF NOT EXISTS music_requests (
  id serial PRIMARY KEY,
  source_event_id varchar(128) NOT NULL UNIQUE,
  requester_username varchar(80) NOT NULL,
  requester_display_name varchar(120) NOT NULL,
  request_text varchar(160) NOT NULL,
  video_id varchar(24) NOT NULL,
  video_title varchar(240) NOT NULL,
  channel_title varchar(160) NOT NULL DEFAULT '',
  status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'playing', 'played', 'skipped')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS music_requests_status_created_idx
  ON music_requests (status, created_at);
CREATE INDEX IF NOT EXISTS music_requests_requester_created_idx
  ON music_requests (requester_username, created_at);
