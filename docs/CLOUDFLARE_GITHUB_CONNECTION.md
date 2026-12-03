# GitHub ↔ Cloudflare connection for Tikley staging

This setup verifies that GitHub Actions can authenticate to the existing Cloudflare account and read the existing D1 staging database. It does **not** deploy a Worker, apply migrations, change production, or import/delete data.

## Repository configuration

- Cloudflare account ID: `416e60278d0f71d3263ea7bfb7d697fa`
- D1 database: `tikley-staging`
- D1 database ID: `e97edfe3-e70e-49c3-abba-29ac6cefd019`
- Wrangler configuration: `wrangler.jsonc`

The account ID and D1 database ID are identifiers, not credentials.

## Add the GitHub Actions secret

In the GitHub repository:

1. Open **Settings → Secrets and variables → Actions**.
2. Under **Repository secrets**, choose **New repository secret**.
3. Name it exactly `CLOUDFLARE_API_TOKEN`.
4. Paste a Cloudflare API token created in Cloudflare. Do not paste the token into a source file, commit, issue, or chat.

For this read-only connection check, grant only the Cloudflare **D1:Read** permission and restrict the token to the account that owns the `tikley-staging` database. Do not grant Workers deployment or D1 write permissions for this check.

## Run the connection check

1. Open the GitHub **Actions** tab.
2. Select **Cloudflare staging connection check**.
3. Choose **Run workflow** and select this setup branch.
4. Open the run and inspect the **Verify access to the configured staging database** step.

A successful `wrangler d1 info` confirms that GitHub Actions can authenticate and read the staging database. It does not mean the application has been migrated or deployed.

## Safety boundary

- This workflow is manual-only and read-only.
- It never deploys a Worker or applies D1 migrations.
- Neon remains untouched; no production database switch is performed.
- Do not add database passwords, API tokens, or other credentials to `wrangler.jsonc`.
- A separate, explicitly reviewed deployment workflow with narrowly scoped write permissions will be needed only after data export, import, and D1 runtime compatibility have been verified.
