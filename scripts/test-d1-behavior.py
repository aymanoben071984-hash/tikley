#!/usr/bin/env python3
"""SQLite integration tests for the D1 migration's data invariants.

The tests execute the checked-in D1 migrations, including the production-like
AFTER INSERT trigger. They do not connect to Neon, Cloudflare, or production.
"""
from pathlib import Path
import sqlite3
import unittest

MIGRATIONS = Path("src/db/d1-migrations")


def open_db():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    for migration in sorted(MIGRATIONS.glob("*.sql")):
        conn.executescript(migration.read_text(encoding="utf-8"))
    conn.execute(
        """INSERT INTO streamer_profiles
           (display_name, tiktok_handle, connection_status, live_session_id,
            session_coins, session_likes, session_gifts, session_new_followers, session_peak_viewers)
           VALUES ('Tikley', '@aymenvoiceover', 'live', 'session-1', 0, 0, 0, 0, 0)"""
    )
    return conn


def ingest_like(conn, *, event_id, username, likes, display_name="Viewer",
                avatar_url="/avatars/real.png", frame="sakura-fox",
                session_id="session-1"):
    """Model the D1 event write: event + counters are committed together."""
    if not username.strip() or likes <= 0:
        raise ValueError("invalid like event")
    with conn:
        profile = conn.execute(
            "SELECT connection_status, live_session_id FROM streamer_profiles LIMIT 1"
        ).fetchone()
        if (not profile or profile["connection_status"] != "live"
                or profile["live_session_id"] != session_id):
            return "inactive"

        cur = conn.execute(
            """INSERT INTO live_events
               (source_event_id, event_type, username, display_name, avatar_url, avatar_frame, likes)
               VALUES (?, 'like', ?, ?, ?, ?, ?)
               ON CONFLICT(source_event_id) DO NOTHING""",
            (event_id, username, display_name, avatar_url, frame, likes),
        )
        if cur.rowcount == 0:
            return "duplicate"

        # SQLite AFTER INSERT triggers update avatar and session aggregates atomically.
    return "created"


def insert_song_request(conn, event_id, username, title, video_id):
    """One atomic INSERT chooses playing vs pending and deduplicates event IDs."""
    return conn.execute(
        """INSERT INTO music_requests
           (source_event_id, requester_username, requester_display_name,
            request_text, video_id, video_title, status)
           SELECT ?, ?, ?, ?, ?, ?,
             CASE WHEN EXISTS (
               SELECT 1 FROM music_requests WHERE status = 'playing'
             ) THEN 'pending' ELSE 'playing' END
           WHERE NOT EXISTS (
             SELECT 1 FROM music_requests WHERE source_event_id = ?
           )
             AND NOT EXISTS (
               SELECT 1 FROM music_requests
               WHERE requester_username = ?
                 AND status IN ('pending', 'playing')
                 AND created_at >= unixepoch() - 30
             )
           ON CONFLICT(source_event_id) DO NOTHING""",
        (event_id, username, username, "/" + title, video_id, title, event_id, username),
    ).rowcount


def heartbeat(conn, client_id, target, platform):
    """Atomic D1 upsert that refreshes known clients and enforces the 100-client cap."""
    with conn:
        conn.execute(
            "DELETE FROM overlay_heartbeats WHERE last_seen_at < unixepoch() - 86400"
        )
        return conn.execute(
            """INSERT INTO overlay_heartbeats
               (client_id, overlay_target, platform_hint, last_seen_at)
               SELECT ?, ?, ?, unixepoch()
               WHERE EXISTS (
                 SELECT 1 FROM overlay_heartbeats WHERE client_id = ?
               )
               OR (SELECT count(*) FROM overlay_heartbeats) < 100
               ON CONFLICT(client_id) DO UPDATE SET
                 overlay_target = excluded.overlay_target,
                 platform_hint = excluded.platform_hint,
                 last_seen_at = excluded.last_seen_at""",
            (client_id, target, platform, client_id),
        ).rowcount


class D1BehaviorTests(unittest.TestCase):
    def setUp(self):
        self.db = open_db()

    def tearDown(self):
        self.db.close()

    def test_duplicate_event_does_not_increment_likes_twice(self):
        self.assertEqual(
            ingest_like(self.db, event_id="evt-1", username="@Viewer", likes=25),
            "created",
        )
        self.assertEqual(
            ingest_like(self.db, event_id="evt-1", username="viewer", likes=25),
            "duplicate",
        )
        # First event is normalized by the SQLite trigger when it creates the row.
        row = self.db.execute(
            "SELECT likes_total FROM avatar_presets WHERE lower(ltrim(tiktok_username, '@'))='viewer'"
        ).fetchone()
        self.assertEqual(row["likes_total"], 25)
        self.assertEqual(
            self.db.execute("SELECT session_likes FROM streamer_profiles").fetchone()[0],
            25,
        )
        self.assertEqual(self.db.execute("SELECT count(*) FROM live_events").fetchone()[0], 1)

    def test_username_normalization_updates_existing_row_without_insert(self):
        self.db.execute(
            """INSERT INTO avatar_presets
               (display_name, tiktok_username, avatar_url, likes_total, is_pinned)
               VALUES ('Known Viewer', '@MiXeDUser', '/avatars/old.png', 100, 0)"""
        )
        self.assertEqual(
            ingest_like(self.db, event_id="evt-2", username="  @@MIXEDUSER ",
                        likes=7, display_name="New Name", avatar_url="/avatars/new.png"),
            "created",
        )
        rows = self.db.execute(
            "SELECT * FROM avatar_presets WHERE lower(ltrim(tiktok_username, '@'))='mixeduser'"
        ).fetchall()
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["likes_total"], 107)
        self.assertEqual(rows[0]["display_name"], "New Name")
        self.assertEqual(rows[0]["avatar_url"], "/avatars/new.png")

    def test_legacy_duplicates_choose_pinned_then_oldest_canonical_row(self):
        self.db.execute(
            """INSERT INTO avatar_presets
               (display_name,tiktok_username,avatar_url,likes_total,is_pinned,created_at)
               VALUES ('Old','@duplicate','/old.png',10,0,100)"""
        )
        self.db.execute(
            """INSERT INTO avatar_presets
               (display_name,tiktok_username,avatar_url,likes_total,is_pinned,created_at)
               VALUES ('Pinned','@@DUPLICATE','/pinned.png',20,1,200)"""
        )
        self.db.execute(
            """INSERT INTO avatar_presets
               (display_name,tiktok_username,avatar_url,likes_total,is_pinned,created_at)
               VALUES ('Pinned older','@duplicate','/pinned-old.png',30,1,100)"""
        )
        ingest_like(self.db, event_id="evt-3", username="duplicate", likes=5)
        rows = self.db.execute(
            """SELECT display_name, likes_total FROM avatar_presets
               WHERE lower(ltrim(tiktok_username, '@'))='duplicate'
               ORDER BY is_pinned DESC, created_at ASC, id ASC"""
        ).fetchall()
        self.assertEqual(
            [(row["display_name"], row["likes_total"]) for row in rows],
            [("Viewer", 35), ("Pinned", 20), ("Old", 10)],
        )

    def test_inactive_or_stale_session_rejects_event(self):
        result = ingest_like(
            self.db, event_id="evt-stale", username="viewer", likes=10,
            session_id="old-session",
        )
        self.assertEqual(result, "inactive")
        self.assertEqual(self.db.execute("SELECT count(*) FROM live_events").fetchone()[0], 0)
        self.assertEqual(self.db.execute("SELECT count(*) FROM avatar_presets").fetchone()[0], 0)

    def test_gift_share_and_follow_triggers_update_aggregates_and_goal(self):
        self.db.execute(
            """INSERT INTO widget_configs (widget_key, title, custom_settings)
               VALUES ('goals', 'Gift Goal', '{"current":10}')"""
        )
        self.db.execute(
            """INSERT INTO avatar_presets
               (display_name,tiktok_username,avatar_url,coins_total,likes_total,
                weekly_coins,all_time_coins,shares_total,is_pinned)
               VALUES ('Supporter','@supporter','/old.png',5,2,30,40,0,0)"""
        )
        with self.db:
            self.db.execute(
                """INSERT INTO live_events
                   (source_event_id,event_type,username,display_name,avatar_url,coins)
                   VALUES ('gift-1','gift','supporter','Supporter New','/new.png',15)"""
            )
            self.db.execute(
                """INSERT INTO live_events
                   (source_event_id,event_type,username,display_name,avatar_url)
                   VALUES ('share-1','share','supporter','Supporter New','/new.png')"""
            )
            self.db.execute(
                """INSERT INTO live_events
                   (source_event_id,event_type,username,display_name,avatar_url)
                   VALUES ('follow-1','follow','newviewer','New Viewer','/new-viewer.png')"""
            )
        preset = self.db.execute(
            "SELECT * FROM avatar_presets WHERE tiktok_username='@supporter'"
        ).fetchone()
        self.assertEqual((preset["coins_total"], preset["weekly_coins"],
                          preset["all_time_coins"], preset["shares_total"]),
                         (20, 45, 55, 1))
        self.assertEqual(preset["avatar_url"], "/new.png")
        profile = self.db.execute("SELECT * FROM streamer_profiles").fetchone()
        self.assertEqual((profile["session_coins"], profile["session_gifts"],
                          profile["session_new_followers"]), (15, 1, 1))
        goal = self.db.execute(
            "SELECT json_extract(custom_settings, '$.current') FROM widget_configs WHERE widget_key='goals'"
        ).fetchone()[0]
        self.assertEqual(goal, 25)

    def test_zero_coin_gift_counts_as_gift_without_creating_supporter(self):
        with self.db:
            self.db.execute(
                """INSERT INTO live_events
                   (source_event_id,event_type,username,display_name,avatar_url,coins)
                   VALUES ('free-gift','gift','freeviewer','Free Viewer','/free.png',0)"""
            )
        profile = self.db.execute("SELECT * FROM streamer_profiles").fetchone()
        self.assertEqual(profile["session_gifts"], 1)
        self.assertEqual(profile["session_coins"], 0)
        self.assertEqual(self.db.execute("SELECT count(*) FROM avatar_presets").fetchone()[0], 0)

    def test_overlay_heartbeat_upsert_enforces_cap_and_cleans_stale_rows(self):
        self.db.executemany(
            """INSERT INTO overlay_heartbeats (client_id, overlay_target, last_seen_at)
               VALUES (?, 'scene', unixepoch())""",
            [(f"client-{i}",) for i in range(100)],
        )
        self.assertEqual(heartbeat(self.db, "client-overflow", "top", "OBS Studio"), 0)
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM overlay_heartbeats").fetchone()[0],
            100,
        )
        self.assertEqual(heartbeat(self.db, "client-1", "top/2", "OBS Studio"), 1)
        refreshed = self.db.execute(
            "SELECT overlay_target, platform_hint FROM overlay_heartbeats WHERE client_id='client-1'"
        ).fetchone()
        self.assertEqual((refreshed["overlay_target"], refreshed["platform_hint"]),
                         ("top/2", "OBS Studio"))

        self.db.execute(
            "UPDATE overlay_heartbeats SET last_seen_at=unixepoch()-90000 WHERE client_id='client-0'"
        )
        self.assertEqual(heartbeat(self.db, "client-overflow", "scene", "Browser Source"), 1)
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM overlay_heartbeats").fetchone()[0],
            100,
        )
        self.assertIsNone(
            self.db.execute(
                "SELECT client_id FROM overlay_heartbeats WHERE client_id='client-0'"
            ).fetchone()
        )

    def test_new_live_resets_live_boards_but_preserves_weekly_and_all_time(self):
        self.db.execute(
            """INSERT INTO avatar_presets
               (display_name,tiktok_username,avatar_url,likes_total,coins_total,
                weekly_coins,all_time_coins,shares_total)
               VALUES ('Viewer','@viewer','/avatar.png',77,88,900,5000,6)"""
        )
        self.db.execute(
            """UPDATE streamer_profiles SET session_coins=120, session_likes=700,
               session_gifts=4, session_new_followers=3, session_peak_viewers=50"""
        )
        with self.db:
            # Mirrors resetBoardTypes for the default current-LIVE boards.
            self.db.execute(
                "UPDATE avatar_presets SET likes_total=0, coins_total=0"
            )
            self.db.execute(
                """UPDATE streamer_profiles SET session_coins=0, session_likes=0,
                   session_gifts=0, session_new_followers=0, session_peak_viewers=0"""
            )
        preset = self.db.execute(
            "SELECT * FROM avatar_presets WHERE tiktok_username='@viewer'"
        ).fetchone()
        self.assertEqual((preset["likes_total"], preset["coins_total"]), (0, 0))
        self.assertEqual((preset["weekly_coins"], preset["all_time_coins"]), (900, 5000))
        profile = self.db.execute("SELECT * FROM streamer_profiles").fetchone()
        self.assertEqual((profile["session_coins"], profile["session_likes"],
                          profile["session_gifts"], profile["session_new_followers"],
                          profile["session_peak_viewers"]), (0, 0, 0, 0, 0))

    def test_music_request_insert_is_idempotent_and_assigns_one_playing_song(self):
        self.assertEqual(insert_song_request(self.db, "music-1", "viewer1", "Fairuz", "v1"), 1)
        self.assertEqual(insert_song_request(self.db, "music-1", "viewer1", "Fairuz", "v1"), 0)
        self.assertEqual(insert_song_request(self.db, "music-2", "viewer2", "Warda", "v2"), 1)
        rows = self.db.execute(
            "SELECT source_event_id, status FROM music_requests ORDER BY id"
        ).fetchall()
        self.assertEqual(
            [(row["source_event_id"], row["status"]) for row in rows],
            [("music-1", "playing"), ("music-2", "pending")],
        )
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM music_requests WHERE status='playing'").fetchone()[0],
            1,
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
