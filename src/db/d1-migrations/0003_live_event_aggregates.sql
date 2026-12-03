-- Keep event aggregates atomic with the live_events insert on D1.
-- The ingestion endpoint must validate the active LIVE session before inserting.
-- These triggers then apply counters and gift/share totals only for inserted rows;
-- ON CONFLICT(source_event_id) DO NOTHING does not fire them for duplicates.

CREATE TRIGGER IF NOT EXISTS live_events_apply_session_counters
AFTER INSERT ON live_events
FOR EACH ROW
BEGIN
  UPDATE streamer_profiles
  SET
    session_coins = COALESCE(session_coins, 0) + COALESCE(NEW.coins, 0),
    session_gifts = COALESCE(session_gifts, 0) + CASE WHEN NEW.event_type = 'gift' THEN 1 ELSE 0 END,
    session_new_followers = COALESCE(session_new_followers, 0) + CASE WHEN NEW.event_type = 'follow' THEN 1 ELSE 0 END,
    session_likes = COALESCE(session_likes, 0) + COALESCE(NEW.likes, 0),
    updated_at = unixepoch()
  WHERE connection_status = 'live';
END;

CREATE TRIGGER IF NOT EXISTS live_events_apply_gift_share_to_avatar_preset
AFTER INSERT ON live_events
FOR EACH ROW
WHEN (COALESCE(NEW.coins, 0) > 0 OR NEW.event_type = 'share')
 AND lower(ltrim(trim(COALESCE(NEW.username, '')), '@')) <> ''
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
    coins_total = COALESCE(coins_total, 0) + COALESCE(NEW.coins, 0),
    weekly_coins = COALESCE(weekly_coins, 0) + COALESCE(NEW.coins, 0),
    all_time_coins = COALESCE(all_time_coins, 0) + COALESCE(NEW.coins, 0),
    shares_total = COALESCE(shares_total, 0) + CASE WHEN NEW.event_type = 'share' THEN 1 ELSE 0 END
  WHERE id = (
    SELECT id
    FROM avatar_presets
    WHERE lower(ltrim(trim(tiktok_username), '@')) =
      lower(ltrim(trim(COALESCE(NEW.username, '')), '@'))
    ORDER BY is_pinned DESC, created_at ASC, id ASC
    LIMIT 1
  );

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
    COALESCE(NEW.coins, 0),
    0,
    CASE WHEN NEW.event_type = 'share' THEN 1 ELSE 0 END,
    COALESCE(NEW.coins, 0),
    COALESCE(NEW.coins, 0),
    0
  WHERE NOT EXISTS (
    SELECT 1
    FROM avatar_presets
    WHERE lower(ltrim(trim(tiktok_username), '@')) =
      lower(ltrim(trim(COALESCE(NEW.username, '')), '@'))
  );

  UPDATE widget_configs
  SET
    custom_settings = json_set(
      CASE WHEN json_valid(custom_settings) THEN custom_settings ELSE '{}' END,
      '$.current',
      COALESCE(CAST(json_extract(custom_settings, '$.current') AS REAL), 0) + NEW.coins
    ),
    updated_at = unixepoch()
  WHERE widget_key = 'goals' AND COALESCE(NEW.coins, 0) > 0;
END;
