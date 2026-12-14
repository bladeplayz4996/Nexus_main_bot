# Deployment and upgrade

Use the existing Discord application and database for an in-place upgrade. Back up both source and database before replacing files. Install Node.js 22+, configure the environment, install via `npm ci`, build with `npm run build`, and start with `npm start`. The Dockerfile and Compose/hosting configuration are included for deployments using containers. Do not use a public development server as production.

## Core settings

| Variable | Purpose |
|---|---|
| DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET | Existing Discord application |
| DISCORD_REDIRECT_URI, PUBLIC_URL, PORT | Exact OAuth callback, public origin and listening port |
| MYSQL_URL or MYSQL_HOST/PORT/USER/PASSWORD/DATABASE | Database connection; use the driver/TLS settings appropriate to your service |
| MEMBERS_INTENT, MESSAGE_CONTENT_INTENT, PRESENCE_INTENT | Enable only the applicable gateway intents both in Discord Developer Portal and application |
| BOT_OWNER_IDS | Trusted bot operator IDs |
| NEXUS_WEBHOOK_SECRET | Secret for authenticated webhook integration where enabled |
| BOT_INVITE_URL, SUPPORT_SERVER_URL, TERMS_URL, PRIVACY_URL, SECURITY_URL, FEATURES_URL | Public-facing navigation; HTTPS links |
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

## Upgrade and recovery

1. Stop Nexus; preserve its production environment and a verified database snapshot.
2. Extract the complete release into a fresh directory, copy the existing environment securely, install and build.
3. Start with the existing database and verify migrations; existing YouTube/Twitch legacy configuration is migrated to panel records where applicable.
4. Check permissions and provider configurations. Post a controlled test in an authorized test channel. Do not bulk re-register slash commands on every startup.
5. If rollback is required, stop the new process, restore the prior source and compatible DB snapshot, then restart. A source-only downgrade may not be compatible with a migrated database.
