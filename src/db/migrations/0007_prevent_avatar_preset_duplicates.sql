-- Prevent duplicate avatar_presets rows for the same TikTok username.
-- This migration intentionally does NOT delete/merge historical rows or create a
-- unique index: the live database currently contains duplicates that need a
-- separately backed-up, user-approved reconciliation plan.
--
-- All application writers use the same transaction-scoped advisory lock key.
-- The trigger takes that lock before checking/updating/inserting, so concurrent
-- like events for one username cannot create parallel rows.

CREATE OR REPLACE FUNCTION apply_live_like_to_avatar_preset()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  normalized_username text;
  target_preset_id integer;
BEGIN
  IF NEW.event_type <> 'like' OR COALESCE(NEW.likes, 0) <= 0 THEN
    RETURN NEW;
  END IF;

  normalized_username := lower(regexp_replace(btrim(COALESCE(NEW.username, '')), '^@+', ''));
  IF normalized_username = '' THEN
    RETURN NEW;
  END IF;

  -- Must match hashtextextended(normalized_username, 0) in the TypeScript APIs.
  PERFORM pg_advisory_xact_lock(hashtextextended(normalized_username, 0));

  SELECT id
    INTO target_preset_id
  FROM avatar_presets
  WHERE lower(regexp_replace(btrim(tiktok_username), '^@+', '')) = normalized_username
  ORDER BY is_pinned DESC, created_at ASC, id ASC
  LIMIT 1
  FOR UPDATE;

  IF target_preset_id IS NULL THEN
    INSERT INTO avatar_presets (
      display_name, tiktok_username, avatar_url, frame_slug,
      coins_total, likes_total, shares_total, weekly_coins, all_time_coins, is_pinned
    )
    VALUES (
      COALESCE(NULLIF(NEW.display_name, ''), normalized_username),
      '@' || normalized_username,
      COALESCE(NULLIF(NEW.avatar_url, ''), '/avatars/a1.png'),
      COALESCE(NULLIF(NEW.avatar_frame, ''), 'ember-dragon'),
      0, NEW.likes, 0, 0, 0, false
    );
  ELSE
    UPDATE avatar_presets
    SET
      display_name = COALESCE(NULLIF(NEW.display_name, ''), display_name),
      avatar_url = CASE
        WHEN NULLIF(NEW.avatar_url, '') IS NOT NULL
          AND NEW.avatar_url <> '/avatars/a1.png'
        THEN NEW.avatar_url
        ELSE avatar_presets.avatar_url
      END,
      likes_total = COALESCE(avatar_presets.likes_total, 0) + NEW.likes
    WHERE id = target_preset_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS live_events_apply_like_to_avatar_preset ON live_events;
CREATE TRIGGER live_events_apply_like_to_avatar_preset
AFTER INSERT ON live_events
FOR EACH ROW
EXECUTE FUNCTION apply_live_like_to_avatar_preset();
