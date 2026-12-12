#!/usr/bin/env python3
"""Validate every checked-in Cloudflare D1 SQL migration with SQLite."""
from pathlib import Path
import sqlite3
import sys

migrations = sorted(Path("src/db/d1-migrations").glob("*.sql"))
if not migrations:
    sys.exit("No D1 SQL migrations found")

connection = sqlite3.connect(":memory:")
connection.execute("PRAGMA foreign_keys = ON")
try:
    for migration in migrations:
        connection.executescript(migration.read_text(encoding="utf-8"))

    tables = {
        row[0]
        for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        )
    }
    expected = {
        "streamer_profiles", "widget_configs", "avatar_presets", "game_configs",
        "live_events", "link_scenes", "top_boards", "gift_actions", "action_queue",
        "overlay_displays", "overlay_heartbeats", "music_requests", "auth_users",
        "auth_sessions", "auth_login_attempts", "interactive_game_rounds",
    }
    missing = expected - tables
    unexpected = tables - expected
    if missing or unexpected:
        raise RuntimeError(
            f"Table mismatch; missing={sorted(missing)}, unexpected={sorted(unexpected)}"
        )

    indexes = {
        row[0] for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type='index'"
        )
    }
    required_indexes = {
        "live_events_source_event_id_uidx",
        "music_requests_status_created_idx",
        "music_requests_requester_created_idx",
        "auth_sessions_user_id_idx",
        "auth_sessions_expires_at_idx",
        "interactive_game_rounds_created_idx",
        "interactive_game_rounds_active_idx",
    }
    if not required_indexes.issubset(indexes):
        raise RuntimeError(f"Missing indexes: {sorted(required_indexes - indexes)}")

    triggers = {
        row[0] for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type='trigger'"
        )
    }
    if "live_events_apply_like_to_avatar_preset" not in triggers:
        raise RuntimeError("Missing live-like aggregation trigger")

    connection.execute(
        "INSERT INTO auth_users(email,password_hash) VALUES('migration-test@example.invalid','hash')"
    )
    connection.execute(
        "INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES(1,'test-token',unixepoch()+60)"
    )
    try:
        connection.execute(
            "INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES(999,'bad-fk',unixepoch()+60)"
        )
    except sqlite3.IntegrityError:
        pass
    else:
        raise RuntimeError("auth_sessions foreign-key constraint is not enforced")

    print(
        f"D1 migrations valid: {len(expected)} tables, "
        f"{len(required_indexes)} required indexes, {len(triggers)} trigger(s)."
    )
finally:
    connection.close()
