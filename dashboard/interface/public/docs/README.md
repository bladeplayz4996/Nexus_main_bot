# Nexus V17.1.0

Nexus is a configurable Discord community-management bot and responsive web dashboard. This release is a complete source project, including the bot, dashboard API and interface, MySQL/TiDB storage, migrations, assets, and tests. Nexus Music is a separate service and is not replaced by this archive.

## Dashboard navigation

- **Section:** a dedicated landing page of large feature cards. Open a card to view its configuration.
- **Subsection:** compact navigation cards within the selected configuration page. Only the selected editor is rendered.
- Invite Tracker, AutoMod and Leveling now use this distinction. Announcements retain five feature cards; Join has Welcome settings and DM message subsections. Security pages use compact navigation where needed.
- Existing configuration keys, permissions and server isolation are retained. Save before leaving an independent editor; Invite Tracker retains its shared draft across local sections.
- Honeypot checks actual deployment readiness; a missing or unpinned warning cannot arm the single trap.

Read [configuration guidance](docs/CONFIGURATION.md) and [verification results](docs/TEST_REPORT.md) before deploying.

## Start here

1. Install Node.js 22 or newer and a compatible MySQL/TiDB database.
2. Extract the archive to a new directory. Preserve the existing deployment and take a database backup before upgrading.
3. Copy `.env.example` to `.env` and supply your existing deployment credentials. Never commit the populated file.
4. Run:

```sh
npm ci
npm run check
npm run build
npm start
```

The application runs the dashboard and Discord bot together. Keep the database and existing Discord application ID/token; startup applies supported schema migrations. Do not run two Nexus instances against the same application/database simultaneously. This release does not automatically register or replace Discord application commands. If the Discord-side command manifest is outdated, the operator must synchronize it separately through the existing authorized deployment process.

## Main areas

- Community: announcements, welcome and leave, roles, tickets, leveling, economy, suggestions, server statistics and games.
- Moderation: permissions, warnings, reason presets, cases and one-day event logging.
- Invite Tracker: join/leave message templates, invite counting and exclusions, growth analytics, leaderboard.
- Security: overview, role wiring, owner-managed permits, join gate, verification, raid detection, antinuke, lockdown, backup.
- Social: independently managed YouTube, Reddit, Twitch and artist-release panels.
- Utilities: translation with personal preferred language and configurable LoveCalc.
- Owner Studio: existing owner controls, templates and application configuration.
- Public home: Nexus-branded preview, feature navigation, server management and support/legal links.

## Documentation

- [Deployment](docs/DEPLOYMENT.md)
- [Configuration and features](docs/CONFIGURATION.md)
- [Command reference](docs/COMMANDS.md)
- [Message variables](docs/VARIABLES.md)
- [Release notes](CHANGELOG.md)
- [Terms of Service](TERMS.md)
- [Privacy Policy](PRIVACY.md)
- [Security](SECURITY.md)
- [Test report](docs/TEST_REPORT.md)

The historical `NEXUS_*_UPDATE.md` files record earlier changes; current behavior takes precedence. No production credentials or real user data are distributed.
