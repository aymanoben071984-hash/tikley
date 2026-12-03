#!/usr/bin/env python3
"""Validate the initial Cloudflare D1 migration with SQLite before deployment."""
from pathlib import Path
import sqlite3
import sys

migration = Path("src/db/d1-migrations/0001_initial.sql")
if not migration.is_file():
    sys.exit(f"Missing D1 migration: {migration}")

connection = sqlite3.connect(":memory:")
connection.execute("PRAGMA foreign_keys = ON")
try:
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
        "auth_sessions", "auth_login_attempts",
    }
    missing = expected - tables
    unexpected = tables - expected
    if missing or unexpected:
        raise RuntimeError(f"Table mismatch; missing={sorted(missing)}, unexpected={sorted(unexpected)}")

    indexes = {
        row[0]
        for row in connection.execute(
            "SELECT name FROM sqlite_master WHERE type='index'"
        )
    }
    required_indexes = {
        "live_events_source_event_id_uidx",
        "music_requests_status_created_idx",
        "music_requests_requester_created_idx",
        "auth_sessions_user_id_idx",
        "auth_sessions_expires_at_idx",
    }
    if not required_indexes.issubset(indexes):
        raise RuntimeError(f"Missing indexes: {sorted(required_indexes - indexes)}")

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

    print(f"D1 migration valid: {len(expected)} tables and required indexes created.")
finally:
    connection.close()
