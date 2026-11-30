# TikTok Account Intelligence integration

The dashboard page is available at `/dashboard/account-intelligence`.

## Live data provider

The UI and server route are implemented with a server-side provider adapter. Live public lookups require a compliant provider that is permitted to return public TikTok profile data. Configure these server-only environment variables in Vercel and the deployment runtime:

- `TIKTOK_INTELLIGENCE_API_URL`: HTTPS endpoint accepting GET query parameters `username` and `mode`.
- `TIKTOK_INTELLIGENCE_API_KEY`: bearer token for that provider.

The provider should return JSON with an `account` object (or the account object at the root) using these optional fields: `username`, `displayName`, `avatarUrl`, `bio`, `tiktokId`, `followers`, `following`, `likes`, `videoCount`, `photoCount`, `createdAt`, `country`, `city`, `lastActiveAt`, `lastUsernameChangeAt`, `level`, `verified`, and `videos` (array of `id`, `coverUrl`, `title`, `url`, `type`).

The API key is only used on the server and is never returned to the browser. Requests require a signed-in Tikley session, validate the username, enforce a 12-second timeout, and normalize provider output.

## Important data limitations

TikTok's public developer APIs do not expose every requested attribute. Exact account creation time, last-online time, precise city, historical username changes and LIVE level must not be fabricated. A provider may omit these fields; Tikley then displays “Not publicly available”. Tikley can record changes prospectively after a first successful lookup, but cannot reconstruct earlier history without a legitimate historical source.

The “Owner-authorized account” selector is an explicit mode boundary. Before enabling it, implement TikTok's approved OAuth authorization flow and request only scopes actually granted by TikTok. Do not reuse the public lookup key as a substitute for OAuth or request account passwords.
