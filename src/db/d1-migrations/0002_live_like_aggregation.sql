-- Preserve the PostgreSQL AFTER INSERT like aggregation semantics on SQLite/D1.
-- SQLite serializes writers; the trigger updates the same canonical row selected
-- by the production PostgreSQL trigger and never merges/deletes historical duplicates.

CREATE TRIGGER IF NOT EXISTS live_events_apply_like_to_avatar_preset
AFTER INSERT ON live_events
FOR EACH ROW
WHEN NEW.event_type = 'like' AND COALESCE(NEW.likes, 0) > 0
BEGIN
  UPDATE avatar_presets
  SET
    display_name = COALESCE(NULLIF(NEW.display_name, ''), display_name),
    avatar_url = CASE
      WHEN NULLIF(NEW.avatar_url, '') IS NOT NULL
        AND NEW.avatar_url <> '/avatars/a1.png'
      THEN NEW.avatar_url
      ELSE avatar_presets.avatar_url
    END,
    likes_total = COALESCE(likes_total, 0) + NEW.likes
  WHERE id = (
    SELECT id
    FROM avatar_presets
    WHERE lower(ltrim(trim(tiktok_username), '@')) =
      lower(ltrim(trim(COALESCE(NEW.username, '')), '@'))
    ORDER BY is_pinned DESC, created_at ASC, id ASC
    LIMIT 1
  )
  AND lower(ltrim(trim(COALESCE(NEW.username, '')), '@')) <> '';

  INSERT INTO avatar_presets (
    display_name,
    tiktok_username,
    avatar_url,
    frame_slug,
    coins_total,
    likes_total,
    shares_total,
    weekly_coins,
    all_time_coins,
    is_pinned
  )
  SELECT
    COALESCE(NULLIF(NEW.display_name, ''), lower(ltrim(trim(NEW.username), '@'))),
    '@' || lower(ltrim(trim(NEW.username), '@')),
    COALESCE(NULLIF(NEW.avatar_url, ''), '/avatars/a1.png'),
    COALESCE(NULLIF(NEW.avatar_frame, ''), 'ember-dragon'),
    0,
    NEW.likes,
    0,
    0,
    0,
    0
  WHERE lower(ltrim(trim(COALESCE(NEW.username, '')), '@')) <> ''
    AND NOT EXISTS (
      SELECT 1
      FROM avatar_presets
      WHERE lower(ltrim(trim(tiktok_username), '@')) =
        lower(ltrim(trim(COALESCE(NEW.username, '')), '@'))
    );
END;
