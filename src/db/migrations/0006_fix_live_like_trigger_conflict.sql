-- Fix the live-like trigger on databases where the expression index exists
-- but PostgreSQL cannot infer it from the trigger's explicit conflict target.
-- A targetless ON CONFLICT safely uses any applicable unique index.
CREATE OR REPLACE FUNCTION apply_live_like_to_avatar_preset()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  normalized_username text;
BEGIN
  IF NEW.event_type <> 'like' OR COALESCE(NEW.likes, 0) <= 0 THEN
    RETURN NEW;
  END IF;

  normalized_username := lower(ltrim(btrim(COALESCE(NEW.username, '')), '@'));
  IF normalized_username = '' THEN
    RETURN NEW;
  END IF;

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
  )
  ON CONFLICT DO NOTHING;

  IF NOT FOUND THEN
    UPDATE avatar_presets
    SET
      display_name = COALESCE(NULLIF(NEW.display_name, ''), normalized_username),
      avatar_url = CASE
        WHEN NULLIF(NEW.avatar_url, '') IS NOT NULL THEN NEW.avatar_url
        ELSE avatar_presets.avatar_url
      END,
      likes_total = avatar_presets.likes_total + NEW.likes
    WHERE lower(ltrim(tiktok_username, '@')) = normalized_username;
  END IF;

  RETURN NEW;
END;
$$;
