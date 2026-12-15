# Configuration guide

**Published:** 1 December 2026 (01/12/2026)  
**Contact:** [ntgyt4996@gmail.com](mailto:ntgyt4996@gmail.com)

## Section and subsection navigation

| Section landing page | Open a card | Compact subsections |
|---|---|---|
| Announcements | Join, Leave, Ban, Boost, Role reward | Welcome settings / DM message (Join) |
| Invite Tracker | Messages, Invite tracking, Analytics, Leaderboard | Join / Leave messages (Messages) |
| AutoMod | General, Filters, Discord AutoMod, Whitelist | Filter and whitelist groups |
| Leveling | Level settings, Reward roles, Rank card | Settings within each workspace |
| Anti-Nuke | Direct settings workspace | General / Filters |
| Lockdown | Direct settings workspace | Manage / Settings |
| Honeypot | Direct settings workspace | Trap setup / Response / Activity |

The sidebar opens the family directory or first authorized workspace. Section cards open dedicated settings views; compact subsection cards only change the selected editor. Local navigation supports browser back/reload. Settings, Dashboard Access and Economy editors load independently. Save before leaving a separate editor. Invite Tracker keeps its draft across local sections.


## Social panels

Open Social → a provider. Create a panel, search/select the source, choose the destination channel and configure options. Save opens the panel list; existing panels can be opened, enabled/disabled or deleted. Each panel has independent settings. Disabling a panel stops future delivery; deleting a panel does not remove old Discord notifications.

| Feed | Slow | Fast | Options |
|---|---|---|---|
| YouTube | 8 hours | 15 minutes | Videos, Shorts, live; notification editor, roles |
| Reddit | 60 minutes | 2 minutes | Keywords, minimum score and age, NSFW/spoiler filters, message editor, roles |
| Twitch | 60 minutes | 2 minutes | Message/embeds, roles, refresh, stream-end action, crosspost, requirements |
| Artist | 60 minutes | 10 minutes | Spotify, Apple Music, SoundCloud or Deezer; channel, roles, local timing |

New feeds establish a baseline to avoid posting old catalog entries. Check frequencies are targets; outages, rate limiting and restarts may delay delivery. Reddit positive score waits at least 15 minutes; minimum age accepts minutes up to 7 days. NSFW posts can only go to age-restricted Discord channels. Twitch can update an existing live notification every five minutes when enabled; end action can leave, mark ended or delete it. At most ten requirements are supported. Release timing uses an IANA zone (such as Asia/Kolkata) and local 24-hour time; the source's published date must be available.

## LoveCalc

Results can be stable forever or change daily, weekly or monthly (UTC). Enable optional Random, Change User and Propose controls. Proposal is a consent-based existing Nexus relationship request, not an automatic relationship. Pick a gallery theme or a supported background image/library reference, and use the preview. Stats count completed calculations, include average score and latest time. Scores are fictional.

## Moderation and logging

Use moderation settings for authorized staff, sanctions, reasons and warning thresholds. Logging routes categories and individual events to channels, with a remove control to switch off an event. Configure available bot/webhook delivery, exceptions and moderation logging. Event records expire after one day. Existing Discord log messages and separate moderation cases are not erased by that expiry.

## Invite Tracker

Configure independent join/leave messages and their source-specific types, counting rules and exclusions, invite create/delete log routing, growth analytics and leaderboard. Normal joins mention the joining member and use the inviter name; normal leaves use the departing username and mention the inviter. Attribution is not always possible, especially when invites are unavailable or multiple invites change at once. Fake and left totals depend on configured counting rules.

## Honeypot

Reserve an ordinary text channel for this feature; never choose a normal chat. Ensure members can see and post there, and Nexus can view, send, read history, and pin its warning. Use a different staff log channel. Edit the warning, select an action and exemptions, publish, then confirm the live readiness checklist. Select alert-only for initial review. No single-trap punishment is attempted when the deployment is stale, the warning cannot be fetched or is no longer pinned, or the channel fails readiness checks. A retry repairs/redeploys the saved warning. Activity shows recorded accounts, last catch and recent incidents. Discord permissions and role hierarchy still apply.

## Security

General contains the shared quarantine/main human/main bot/moderator roles and owner-managed security permits. Join Gate applies configured filters and actions; review-required users should not get main roles until approved and verification, if required, is complete. Verification uses Nexus DM flow where possible. Raid protection watches joins and young-account ratio and may activate configured responses. Antinuke limits destructive bursts and protects configured roles when permitted. Lockdown changes roles/channel overwrites and join actions; review saved states before restoring. Backups require suitable Discord permissions and cannot recreate every original ID or external integration.

The server dashboard uses existing Nexus permissions and authorization checks. Keep configuration scopes narrow. Nexus is not a substitute for platform-native safeguards or human moderation.
