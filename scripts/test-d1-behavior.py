#!/usr/bin/env python3
"""SQLite integration checks for the D1 data invariants.

These tests execute against the checked-in D1 schema and exercise the SQL
semantics intended for the D1 batch/transaction repository. They do not connect
to Neon, Cloudflare, or production services.
"""
from pathlib import Path
import sqlite3
import unittest

MIGRATION = Path("src/db/d1-migrations/0001_initial.sql")


def open_db():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(MIGRATION.read_text(encoding="utf-8"))
    conn.execute(
        """INSERT INTO streamer_profiles
           (display_name, tiktok_handle, connection_status, live_session_id)
           VALUES ('Tikley', '@aymenvoiceover', 'live', 'session-1')"""
    )
    return conn


def normalize_username(value: str) -> str:
    return value.strip().lstrip("@").lower()


def ingest_like(conn, *, event_id, username, likes, display_name="Viewer",
                avatar_url="/avatars/real.png", frame="sakura-fox",
                session_id="session-1"):
    """Reference SQL behavior for a D1 atomic batch; returns created/duplicate."""
    normalized = normalize_username(username)
    if not normalized or likes <= 0:
        raise ValueError("invalid like event")
    with conn:
        profile = conn.execute(
            "SELECT connection_status, live_session_id FROM streamer_profiles LIMIT 1"
        ).fetchone()
        if not profile or profile["connection_status"] != "live" or profile["live_session_id"] != session_id:
            return "inactive"

        cur = conn.execute(
            """INSERT INTO live_events
               (source_event_id, event_type, username, display_name, avatar_url, avatar_frame, likes)
               VALUES (?, 'like', ?, ?, ?, ?, ?)
               ON CONFLICT(source_event_id) DO NOTHING""",
            (event_id, normalized, display_name, avatar_url, frame, likes),
        )
        if cur.rowcount == 0:
            return "duplicate"

        conn.execute(
            "UPDATE streamer_profiles SET session_likes = session_likes + ?",
            (likes,),
        )
        preset = conn.execute(
            """SELECT id FROM avatar_presets
               WHERE lower(ltrim(trim(tiktok_username), '@')) = ?
               ORDER BY is_pinned DESC, created_at ASC, id ASC LIMIT 1""",
            (normalized,),
        ).fetchone()
        if preset:
            conn.execute(
                """UPDATE avatar_presets
                   SET display_name = ?, avatar_url = CASE
                     WHEN ? <> '' AND ? <> '/avatars/a1.png' THEN ? ELSE avatar_url END,
                     likes_total = COALESCE(likes_total, 0) + ?
                   WHERE id = ?""",
                (display_name, avatar_url, avatar_url, avatar_url, likes, preset["id"]),
            )
        else:
            conn.execute(
                """INSERT INTO avatar_presets
                   (display_name, tiktok_username, avatar_url, frame_slug,
                    likes_total, is_pinned)
                   VALUES (?, ?, ?, ?, ?, 0)""",
                (display_name, "@" + normalized, avatar_url, frame, likes),
            )
    return "created"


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
        row = self.db.execute(
            "SELECT likes_total FROM avatar_presets WHERE tiktok_username='@viewer'"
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
            "SELECT likes_total FROM avatar_presets WHERE lower(ltrim(tiktok_username, '@'))='duplicate' ORDER BY is_pinned DESC, created_at ASC, id ASC"
        ).fetchall()
        self.assertEqual([row[0] for row in rows], [35, 20, 10])

    def test_inactive_or_stale_session_rejects_event(self):
        result = ingest_like(
            self.db, event_id="evt-stale", username="viewer", likes=10,
            session_id="old-session",
        )
        self.assertEqual(result, "inactive")
        self.assertEqual(self.db.execute("SELECT count(*) FROM live_events").fetchone()[0], 0)

    def test_new_live_resets_session_metrics_but_preserves_weekly_and_all_time(self):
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
        # The live-only boards are likes_total and coins_total; weekly/all-time
        # columns are intentionally excluded from the reset statement.
        with self.db:
            self.db.execute(
                "UPDATE avatar_presets SET likes_total=0, coins_total=0"
            )
            self.db.execute(
                """UPDATE streamer_profiles SET session_coins=0, session_likes=0,
                   session_gifts=0, session_new_followers=0, session_peak_viewers=0"""
            )
        preset = self.db.execute("SELECT * FROM avatar_presets WHERE tiktok_username='@viewer'").fetchone()
        self.assertEqual((preset["likes_total"], preset["coins_total"]), (0, 0))
        self.assertEqual((preset["weekly_coins"], preset["all_time_coins"]), (900, 5000))
        profile = self.db.execute("SELECT * FROM streamer_profiles").fetchone()
        self.assertEqual((profile["session_coins"], profile["session_likes"],
                          profile["session_gifts"], profile["session_new_followers"],
                          profile["session_peak_viewers"]), (0, 0, 0, 0, 0))

    def test_music_request_event_id_is_idempotent_and_single_playing_slot(self):
        values = ("music-event-1", "viewer", "Viewer", "/Fairuz",
                  "video-1", "Fairuz song", "Channel", "playing")
        self.db.execute(
            """INSERT INTO music_requests
               (source_event_id,requester_username,requester_display_name,request_text,
                video_id,video_title,channel_title,status)
               VALUES (?,?,?,?,?,?,?,?)
               ON CONFLICT(source_event_id) DO NOTHING""", values
        )
        self.db.execute(
            """INSERT INTO music_requests
               (source_event_id,requester_username,requester_display_name,request_text,
                video_id,video_title,channel_title,status)
               VALUES (?,?,?,?,?,?,?,?)
               ON CONFLICT(source_event_id) DO NOTHING""", values
        )
        self.assertEqual(self.db.execute("SELECT count(*) FROM music_requests").fetchone()[0], 1)
        # Serialized queue-start logic: a second request can only be pending.
        playing = self.db.execute(
            "SELECT id FROM music_requests WHERE status='playing' LIMIT 1"
        ).fetchone()
        second_status = "pending" if playing else "playing"
        self.db.execute(
            """INSERT INTO music_requests
               (source_event_id,requester_username,requester_display_name,request_text,
                video_id,video_title,status)
               VALUES ('music-event-2','other','Other','/song','video-2','Song',?)""",
            (second_status,),
        )
        self.assertEqual(
            self.db.execute("SELECT count(*) FROM music_requests WHERE status='playing'").fetchone()[0],
            1,
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
