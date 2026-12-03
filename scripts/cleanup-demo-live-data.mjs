import { loadEnvConfig } from "@next/env";
import { Client } from "pg";

loadEnvConfig(process.cwd());

const demoHandles = [
  "@mira_lee",
  "@zeyad.gg",
  "@hoda.k",
  "@kairos_live",
  "@leoflame",
  "@luna.vibe",
];

const applyRequested = process.argv.includes("--apply");
const explicitlyAllowed = process.env.ALLOW_DEMO_DATA_CLEANUP === "1";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is missing. Run this script from the project root with .env.local configured.");
}
if (applyRequested && !explicitlyAllowed) {
  throw new Error("For safety, set ALLOW_DEMO_DATA_CLEANUP=1 as well as passing --apply.");
}

const client = new Client({ connectionString: process.env.DATABASE_URL });

try {
  await client.connect();

  const profileResult = await client.query(`
    SELECT id, display_name, tiktok_handle, connection_status
    FROM streamer_profiles
    WHERE display_name = 'Ava Stone'
      AND tiktok_handle = '@yourname'
      AND connection_status = 'test_mode'
    ORDER BY id
  `);

  const eventResult = await client.query(`
    SELECT id, event_type, username, display_name, source_event_id
    FROM live_events
    WHERE source_event_id IS NULL
      AND username = ANY($1::text[])
    ORDER BY id
  `, [demoHandles]);

  console.log("Exact placeholder profile candidates:");
  console.table(profileResult.rows);
  console.log("Exact seed-demo event candidates:");
  console.table(eventResult.rows);
  console.log(`Found ${profileResult.rowCount} placeholder profile(s) and ${eventResult.rowCount} demo event(s).`);

  if (!applyRequested) {
    console.log("DRY RUN ONLY. Nothing was changed.");
    console.log("To apply only these exact corrections, set ALLOW_DEMO_DATA_CLEANUP=1 and run with --apply.");
    process.exitCode = 0;
  } else {
    await client.query("BEGIN");
    const updated = await client.query(`
      UPDATE streamer_profiles
      SET display_name = '🇹🇳 AyMen Ben 🇹🇳',
          tiktok_handle = '@aymenvoiceover',
          avatar_url = '',
          bio = 'TikTok LIVE creator',
          connection_status = 'waiting',
          live_session_id = NULL,
          followers_count = 0,
          following_count = 0,
          likes_count = 0,
          videos_count = 0,
          coins_balance = 0,
          session_coins = 0,
          session_peak_viewers = 0,
          session_avg_viewers = 0,
          session_new_followers = 0,
          session_likes = 0,
          session_gifts = 0,
          pro_plan_label = '',
          updated_at = NOW()
      WHERE display_name = 'Ava Stone'
        AND tiktok_handle = '@yourname'
        AND connection_status = 'test_mode'
      RETURNING id
    `);

    const deleted = await client.query(`
      DELETE FROM live_events
      WHERE source_event_id IS NULL
        AND username = ANY($1::text[])
      RETURNING id
    `, [demoHandles]);

    await client.query("COMMIT");
    console.log(`Updated ${updated.rowCount} exact placeholder profile(s).`);
    console.log(`Deleted ${deleted.rowCount} exact seed-demo event(s).`);
    console.log("No game rows, admin accounts, or other viewer events were changed.");
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    // Ignore rollback errors when no transaction is active.
  }
  throw error;
} finally {
  await client.end();
}
