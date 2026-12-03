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

The D1 branch now includes `0002_live_like_aggregation.sql`, a SQLite AFTER INSERT trigger that mirrors the PostgreSQL trigger: it normalizes leading @ signs, selects the canonical row using the same pinned/oldest/id ordering, updates its display name/avatar/like total, or inserts one unpinned row if none exists. SQLite/D1 serializes writes, so the PostgreSQL advisory-lock primitive is not copied. The trigger runs as part of the event insert transaction. The behavior test now exercises this trigger rather than manually applying the avatar increment. Do not add a unique username index until an exported backup has been inspected and duplicate reconciliation is approved.

### 2. Event idempotency and session gating

`/api/tiktok/ingest` validates the active LIVE session and a stable `sourceEventId`, then dispatches to `/api/events`. The event handler inserts the event with conflict-do-nothing and applies session counters and avatar/gift aggregates in the same PostgreSQL transaction. A D1 implementation must preserve:

- Reject events for inactive or stale session IDs.
- Treat duplicate source event IDs as successful no-ops.
- Apply event row + counters + avatar totals atomically; the new D1 like trigger covers avatar like totals when the event row is inserted.
- Do not run post-commit gift effects or song-request enqueueing before the event transaction succeeds.

### 3. Session lifecycle and leaderboard semantics

On a new LIVE session, the application marks pending/playing music requests as skipped, resets current-session counters and invokes `resetBoardsOnLive()`. Weekly and all-time values must remain intact. Port and test this as one well-defined D1 session transition; never clear historical aggregates.

### 4. Music requests

The chat path recognizes slash-prefixed requests and calls `enqueueSongRequest()` after event commit. The D1 port must retain `source_event_id` idempotency, request status transitions, and the single-currently-playing rule. The current PostgreSQL route checks for a playing row and then updates a pending row; D1 must make that operation atomic to avoid two concurrent starts.

### 5. Overlay reads and heartbeat writes

The overlay endpoint performs selective reads based on target type and throttles heartbeat writes. Preserve the response contract and the reduced query footprint. Replace the advisory heartbeat lock with an atomic D1 upsert/conditional batch, including stale-row cleanup and the 100-client cap.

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
