# Nexus Privacy Policy

**Release draft — 14 December 2026.** The hosting operator is responsible for identifying itself, providing a privacy contact, and reviewing this policy against its actual deployment and applicable law before publication.

## Information processed

When authorized through Discord, Nexus may process server, channel, role and account identifiers; names, avatars and guild permissions; dashboard OAuth state/session data; configuration; messages and metadata required by enabled functions; moderation and security cases; invite events and counts; leveling, economy, tickets and community activity; templates and uploaded images. LoveCalc stores aggregate calculation count, total score and latest calculation time per server; its interactive controls use short-lived process memory.

Access to messages depends on Discord gateway intents, channel permissions, feature configuration and availability. Do not use Nexus to collect data beyond what your server needs. Users should avoid supplying sensitive information in commands and forms.

## Purposes and sharing

Nexus processes data to provide requested server functions, protect communities, authenticate dashboard users, deliver notifications, and diagnose operational failures. The database and hosting provider store information under the operator's control. Discord and selected social providers receive requests necessary for their integrations; translation text may be sent to the configured translation provider. Provider terms and privacy policies apply separately. API credentials belong on the server, never in the dashboard.

## Retention

- General event logging and the local message-log cache use a fixed one-day expiry; cleanup jobs may run after expiry. Discord messages already delivered to configured log channels are separate Discord records and are not automatically deleted by database expiry.
- Invite analytics, moderation cases, configuration, economy and leveling are separate feature data and are retained according to their own storage logic; they are not erased by the general logging expiry.
- Security incident history, expiring sessions, and dashboard audit records use their respective cleanup policies. Dashboard audit retention is separate from event-log retention.
- Backups and exports may contain data that was retained when they were created. The operator must manage their retention and access separately.

## Choices and requests

Manage the bot's permissions, disable modules, configure exclusions, and remove the bot to stop ongoing access. Where available, built-in data export/deletion controls can assist requests. Contact the configured support server to request access, correction or deletion; the operator must verify identity and handle requests in accordance with applicable requirements. Deletion may be limited by legitimate security, legal, or backup obligations.

## Security and children

The operator should protect credentials, restrict database and dashboard access, encrypt transport, and rotate compromised secrets. Nexus is intended for eligible Discord users and does not intentionally target children below Discord's minimum age. Contact the operator if you believe data was collected improperly.

See [Security](SECURITY.md) and [Terms](TERMS.md).
