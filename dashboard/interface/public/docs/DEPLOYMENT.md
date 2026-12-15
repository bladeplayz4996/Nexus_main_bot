# Integration and service requirements

**Published:** 1 December 2026 (01/12/2026)  
**Contact:** [ntgyt4996@gmail.com](mailto:ntgyt4996@gmail.com)

Nexus operates as an independent Discord application with a web dashboard and a compatible MySQL/TiDB database. The service requires Node.js 22 or newer, a correctly configured Discord application, a secure hosting environment and database connectivity. Preserve the application identity and configuration when moving between supported hosting environments.

## Core settings

| Variable | Purpose |
|---|---|
| DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET | Existing Discord application |
| DISCORD_REDIRECT_URI, PUBLIC_URL, PORT | Exact OAuth callback, public origin and listening port |
| MYSQL_URL or MYSQL_HOST/PORT/USER/PASSWORD/DATABASE | Database connection; use the driver/TLS settings appropriate to your service |
| MEMBERS_INTENT, MESSAGE_CONTENT_INTENT, PRESENCE_INTENT | Enable only the applicable gateway intents both in Discord Developer Portal and application |
| BOT_OWNER_IDS | Trusted bot operator IDs |
| NEXUS_WEBHOOK_SECRET | Secret for authenticated webhook integration where enabled |
| BOT_INVITE_URL, SUPPORT_SERVER_URL | Optional public Discord invite and support links; HTTPS only |
| Documentation links | Served by Nexus at /docs/; no external document URL configuration needed |
| PUBLIC_SHOWCASE_JSON | Optional JSON array of operator-authorized server names, icon HTTPS URLs and member counts |

See `.env.example`. Provider credentials are optional; the corresponding search/poll feature needs access.

## Social provider setup

| Service | Required environment |
|---|---|
| YouTube | YOUTUBE_API_KEY for handle resolution and category metadata; channel-ID RSS may be available without it |
| Reddit | REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_AGENT; approved API access |
| Twitch | TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET |
| Spotify | SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET; API access and eligible catalog |
| Apple Music/iTunes | Public iTunes Search API, ARTIST_MARKET (default US) |
| SoundCloud | SOUNDCLOUD_CLIENT_ID, SOUNDCLOUD_CLIENT_SECRET; approved API access |
| Deezer | Accessible public artist/catalog API (availability may vary) |

Provider access, quotas, rate limits and catalog restrictions are administered by the provider. Configure owner provider controls to allow only the integrations in use. No provider restriction bypass is included. Notifications are polled, not guaranteed instant; YouTube Shorts classification is best-effort from metadata and explicit markers.

Official resources: [Discord developers](https://discord.com/developers/docs/intro), [YouTube Data API](https://developers.google.com/youtube/v3), [Reddit API](https://www.reddit.com/dev/api/), [Twitch](https://dev.twitch.tv/docs/api/), [Spotify](https://developer.spotify.com/documentation/web-api), [Apple iTunes Search](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/), [SoundCloud](https://developers.soundcloud.com/docs/api/guide), [Deezer](https://developers.deezer.com/api).

## Service continuity and recovery

Preserve a verified, access-controlled backup of server configuration and database records before maintenance. Use one active Nexus instance for each application and database deployment. Discord permission changes and external-provider availability may affect behavior. Verify any recovery or migration in an authorized test environment before applying it to production.

Nexus does not automatically replace the registered Discord application-command manifest. Service availability, rate limits and database connectivity depend on the configured hosting and integrations.
