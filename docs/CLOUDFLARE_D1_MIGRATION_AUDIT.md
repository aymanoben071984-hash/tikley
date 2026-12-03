# Cloudflare D1 migration audit

Status: preparation only — PostgreSQL remains the production database.

## Verified repository parity

The current PostgreSQL Drizzle schema and the initial D1 schema both define these 15 tables:

- streamer_profiles
- widget_configs
- avatar_presets
- game_configs
- live_events
- link_scenes
- top_boards
- gift_actions
- action_queue
- overlay_displays
- overlay_heartbeats
- music_requests
- auth_users
- auth_sessions
- auth_login_attempts

The D1 schema is a separate SQLite schema. The production imports in `src/db/index.ts` and API routes still use the PostgreSQL schema/client. Do not switch these imports as part of schema preparation.

## Critical behavior that must be ported before runtime cutover

### 1. Like aggregation and avatar row identity

PostgreSQL migration `0007_prevent_avatar_preset_duplicates.sql` is authoritative for current behavior:

- Normalize usernames by trimming whitespace, removing leading @ signs, and lowercasing.
- For an existing username, update exactly one canonical row ordered by `is_pinned DESC, created_at ASC, id ASC`.
- If no row exists, create one row with the real name/avatar/frame.
- Increment `likes_total` only for a newly inserted `live_events` row.
- The old database had historical duplicate avatar rows; migration 0007 explicitly avoids destructive merging and a global unique index.

The D1 branch includes `0002_live_like_aggregation.sql` and `0003_live_event_aggregates.sql`. SQLite AFTER INSERT triggers mirror the PostgreSQL aggregation behavior: they normalize leading @ signs, select the canonical avatar row using the same pinned/oldest/id ordering, update or insert likes/gifts/shares, update session counters, and increment the configured gift goal for coin events. SQLite/D1 serializes writes, so PostgreSQL advisory-lock primitives are not copied. Trigger effects occur as part of the event insert transaction. The behavior tests execute these triggers instead of manually applying avatar or session increments. Do not add a unique username index until an exported backup has been inspected and duplicate reconciliation is approved.

### 2. Event idempotency and session gating

`/api/tiktok/ingest` validates the active LIVE session and a stable `sourceEventId`, then dispatches to `/api/events`. The event handler inserts the event with conflict-do-nothing and applies session counters and avatar/gift aggregates in the same PostgreSQL transaction. A D1 implementation must preserve:

- Reject events for inactive or stale session IDs.
- Treat duplicate source event IDs as successful no-ops.
- Apply event row + session counters + avatar likes/gifts/shares + gift-goal progress atomically through the D1 AFTER INSERT triggers.
- Do not run post-commit gift effects or song-request enqueueing before the event transaction succeeds.

### 3. Session lifecycle and leaderboard semantics

On a new LIVE session, the application marks pending/playing music requests as skipped, resets current-session counters and invokes `resetBoardsOnLive()`. Weekly and all-time values must remain intact. Port and test this as one well-defined D1 session transition; never clear historical aggregates.

### 4. Music requests

The chat path recognizes slash-prefixed requests and calls `enqueueSongRequest()` after event commit. The D1 port must retain `source_event_id` idempotency, request status transitions, and the single-currently-playing rule. The current PostgreSQL route checks for a playing row and then updates a pending row; D1 must make that operation atomic to avoid two concurrent starts.

### 5. Overlay reads and heartbeat writes

The overlay endpoint performs selective reads based on target type and throttles heartbeat writes. Preserve the response contract and the reduced query footprint. Replace the advisory heartbeat lock with an atomic D1 upsert/conditional batch, including stale-row cleanup and the 100-client cap. The SQLite behavior test now exercises the conditional INSERT/UPSERT that refreshes known clients, rejects a 101st active client, and reuses a slot after stale-row cleanup.

## Schema and migration validation gaps

The current CI validation proves that the SQL executes and that expected tables / selected indexes / the auth foreign key exist. It does not yet prove full column-by-column parity between PostgreSQL schema, Drizzle D1 schema, and SQL migration.

Before any data import:
1. Add automated column/default/nullability/index comparison checks.
2. Compare every D1 SQL migration column to `src/db/d1-schema.ts`.
3. Add SQLite integration tests for duplicate event IDs, username normalization, duplicate avatar rows, like increments, session reset preservation, music queue concurrency, and overlay heartbeat limits.
4. Export the production PostgreSQL database and inspect row counts, duplicates, foreign keys, and data types before designing the import. No production export/import has been completed yet.

## Safe deployment boundary

- Keep the production PostgreSQL runtime unchanged until the D1 runtime path and integration tests pass.
- Keep the TikTokLive Python worker on Railway during the first D1 rollout; only change its event destination after the D1 ingestion endpoint is verified.
- Do not apply migrations to Neon as part of a Vercel build.
- Do not cut over DNS, production aliases, secrets, or the production database connection until the imported D1 data is verified against the source backup.
