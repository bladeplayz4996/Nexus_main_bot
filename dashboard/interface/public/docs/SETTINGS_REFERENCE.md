# Configuration keys

**Published:** 1 December 2026 (01/12/2026)  
**Contact:** [ntgyt4996@gmail.com](mailto:ntgyt4996@gmail.com)

Generated from the actual configuration registry. Defaults and field types are defined in bot/global_addons/config_registry.js.

## settings

- `commandCooldown` — Default command cooldown (seconds)
- `slashEnabled` — Enable slash commands
- `prefixEnabled` — Enable text commands (hybrid)
- `prefix` — Text command prefix
- `ignoredRoles` — Roles unable to use commands
- `ignoredChannels` — Channels where commands are restricted
- `ignoredUsers` — Restricted member IDs (comma separated)

## profile

- `nicknameMode` — Nickname action
- `nickname` — Server nickname
- `avatarMode` — Avatar action
- `avatarId` — Avatar from image library
- `bannerMode` — Banner action
- `bannerId` — Banner from image library
- `bioMode` — About Me action
- `bio` — About Me
- `nameStyleMode` — Display name style action
- `nameStyleFont` — Display name font
- `nameStyleEffect` — Display name effect
- `nameStyleColor` — Display name primary HEX
- `nameStyleColor2` — Display name secondary HEX
- `nameStyleColor3` — Prism color 3 HEX
- `nameStyleColor4` — Prism color 4 HEX
- `nameStyleColor5` — Prism color 5 HEX

## join

- `enabled` — Enable feature
- `channel` — Destination channel
- `message` — Message
- `skipBots` — Ignore bots

## role_reward

- `enabled` — Enable feature
- `channel` — Reward announcement channel
- `message` — Message
- `skipBots` — Ignore bots
- `image` — Generate member card
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## welcome_image

- `enabled` — Enable feature
- `channel` — Separate image channel (blank = welcome channel)
- `attachToWelcome` — Attach image to welcome message
- `attachToDM` — Attach image to welcome DM
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## welcome_dm

- `enabled` — Enable feature
- `shared` — Use the channel welcome message
- `message` — Private welcome message
- `skipBots` — Ignore bots
- `imageMode` — Private image source
- `image` — Generate private member card
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## leave

- `enabled` — Enable feature
- `channel` — Destination channel
- `message` — Channel message
- `dm` — Send private message
- `shared` — Use channel message for DM
- `dmMessage` — Private message
- `skipBots` — Ignore bots
- `image` — Generate member card
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## ban

- `enabled` — Enable feature
- `channel` — Destination channel
- `message` — Channel message
- `dm` — Send private message before bot ban
- `shared` — Use channel message for DM
- `dmMessage` — Private message
- `skipBots` — Ignore bots
- `image` — Generate member card
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## boost

- `enabled` — Enable feature
- `channel` — Destination channel
- `message` — Message
- `skipBots` — Ignore bots
- `image` — Generate member card
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## server_tag

- `enabled` — Enable feature
- `role` — Server tag reward role
- `sendAnnouncement` — Send tag reward announcement
- `channel` — Announcement channel (optional)
- `message` — Tag activation announcement
- `image` — Generate member card
- `imagePlacement` — Card delivery
- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Card title
- `subtitle` — Subtitle
- `background` — Background HEX
- `foreground` — Text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow

## command_triggers

- `enabled` — Enable feature

## autoresponders

- `enabled` — Enable feature
- `keyword` — Keyword
- `match` — Match type
- `caseSensitive` — Case sensitive
- `channel` — Only in channel
- `cooldown` — Per user cooldown (seconds)
- `message` — Reply

## autothreads

- `enabled` — Enable feature
- `channel` — Source channel
- `name` — Thread name
- `minimum` — Minimum characters

## sticky

- `enabled` — Enable feature
- `channel` — Channel
- `interval` — Minimum seconds between posts
- `message` — Sticky message

## tickets

- `enabled` — Enable feature
- `category` — Ticket category
- `supportRole` — Support role
- `maxOpen` — Maximum panel tickets per member
- `inactiveHours` — Auto-close inactive panel tickets (0 off)
- `blacklistRoles` — Ticket blacklist roles
- `name` — Panel ticket name template
- `message` — Opening message

## giveaways

- `enabled` — Enable feature
- `requiredRole` — Required role
- `minAccountAge` — Minimum account age in days

## calendar

- `enabled` — Enable feature

## forms

- `enabled` — Enable feature
- `channel` — Private review channel
- `reviewRole` — Reviewer role

## polls

- `enabled` — Enable feature

## suggestions

- `enabled` — Enable feature
- `channel` — Suggestion channel

## actions

- `enabled` — Enable feature
- `trigger` — Trigger
- `channel` — Destination channel
- `message` — Action message

## context_menu

- `enabled` — Enable context menus
- `profile` — User Profile
- `bookmark` — Save Bookmark

## rank_card

- `backgroundMode` — Background source
- `customDesign` — Custom card layout
- `cardLayout` — Layout
- `overlayColor` — Overlay HEX
- `titleColor` — Title HEX
- `usernameColor` — Username HEX
- `messageColor` — Message HEX
- `avatarRingColor` — Avatar ring HEX
- `cardMessage` — Image message
- `backgroundPaint` — Background paint
- `imageId` — Background from image library
- `title` — Legacy title
- `subtitle` — Legacy subtitle
- `background` — Background HEX
- `foreground` — Primary text HEX
- `accent` — Accent HEX
- `template` — Card artwork
- `showAvatar` — Show member avatar
- `avatarPosition` — Avatar placement
- `avatarShape` — Avatar shape
- `avatarSize` — Avatar size
- `avatarX` — Avatar center X (0 = automatic)
- `avatarY` — Avatar center Y
- `textX` — Text X (0 = automatic)
- `textY` — Title Y
- `font` — Font family
- `fontSize` — Title font size
- `alignment` — Text alignment
- `overlay` — Background overlay percent
- `shadow` — Text shadow
- `layoutMode` — Rank preset
- `rankColor` — Rank HEX
- `layout` — Rank card layout
- `secondaryColor` — Secondary text HEX
- `transparent` — Transparent background
- `avatarBorderColor` — Avatar border HEX
- `avatarBorderWidth` — Avatar border width
- `trackColor` — Progress track HEX
- `cornerRadius` — Card corner radius
- `progressColor` — Progress bar HEX
- `barX` — Legacy progress bar X
- `barY` — Legacy progress bar Y
- `barWidth` — Legacy progress bar width
- `barHeight` — Progress bar height

## levels

- `enabled` — Enable feature
- `min` — Minimum XP
- `max` — Maximum XP
- `cooldown` — XP cooldown seconds
- `minimum` — Minimum message length
- `announce` — Level-up channel
- `rewardRole` — Reward role
- `rewardLevel` — Reward level
- `leaderboard` — Enable member XP rankings
- `xpRate` — Message XP rate
- `resetOnLeave` — Reset experience when a member leaves

## temporary_voice

- `enabled` — Enable feature
- `hub` — Join-to-create hub
- `category` — Category
- `limit` — User limit
- `name` — Room name

## analytics

- `enabled` — Enable feature
- `retentionDays` — Activity history retention (days)
- `recordMessages` — Record messages
- `recordVoice` — Record voice time
- `recordMembership` — Record joins and leaves
- `excludeBots` — Exclude bots
- `channelMode` — Channel coverage
- `analyticsChannels` — Selected channels and categories
- `roleMode` — Member coverage
- `analyticsRoles` — Selected member roles
- `timeZone` — Reporting time zone
- `defaultPeriod` — Default bot command period

## statistics_channels

- `enabled` — Enable feature
- `channel` — Counter channel
- `template` — Channel name

## starboard

- `enabled` — Enable feature
- `source` — Source channel
- `channel` — Destination channel
- `emoji` — Unicode emoji
- `customEmoji` — Custom server emoji
- `threshold` — Required stars

## birthdays

- `enabled` — Enable feature
- `channel` — Birthday announcement channel
- `role` — Birthday role
- `announcementHour` — Announcement time
- `allowYear` — Allow birth year
- `requireYear` — Require birth year
- `cleanupAnnouncements` — Remove previous birthday announcements
- `privateUpcoming` — Show upcoming birthdays privately
- `message` — Birthday announcement
- `messageWithAge` — Birthday announcement with age
- `setupChannel` — Setup message channel
- `setupMessage` — Birthday setup message

## voice_text

- `enabled` — Enable feature
- `voice` — Linked voice channel
- `category` — Text channel category

## temporary_roles

- `enabled` — Enable feature
- `role` — Temporary role
- `duration` — Duration in minutes

## factions

- `enabled` — Enable feature
- `guildCooldown` — Guild cooldown

## auto_roles

- `enabled` — Enable feature
- `role` — Join role
- `skipBots` — Ignore bots
- `extraRoles` — Additional human roles
- `botRole` — Bot-only role
- `waitForScreening` — Wait for membership screening
- `delay` — Role assignment delay (seconds)

## role_trigger_auto

- `enabled` — Enable feature
- `triggerRole` — When member receives this role
- `roles` — Assign these roles

## reaction_roles

- `enabled` — Enable feature
- `messageId` — Message ID
- `channel` — Channel
- `emoji` — Unicode reaction emoji
- `customEmoji` — Custom server emoji
- `role` — Role

## persistent_roles

- `enabled` — Enable feature
- `role` — Role to restore

## auto_nicks

- `enabled` — Enable feature
- `format` — Nickname template

## security_general

- `quarantineRole` — Quarantine role
- `mainUserRole` — Main user role
- `mainBotRole` — Main bot role
- `moderatorRoles` — Moderator roles
- `joinRolesEnabled` — Assign additional roles on admission
- `joinRoles` — Additional user roles
- `botJoinRoles` — Additional bot roles
- `joinDelay` — Role assignment delay
- `reviewChannel` — Private security review channel

## security_permits

- `trustedUsers` — Trusted member IDs (comma separated)

## join_gate

- `enabled` — Enable feature
- `dmPunished` — DM members when punished
- `botAdditionEnabled` — Enable bot additions
- `botAdditionAction` — Trigger action
- `botAdditionTimeout` — Timeout duration
- `unverifiedBotEnabled` — Enable unverified bot additions
- `unverifiedBotAction` — Trigger action
- `unverifiedBotTimeout` — Timeout duration
- `noAvatarEnabled` — Enable no avatar
- `noAvatarAction` — Trigger action
- `noAvatarTimeout` — Timeout duration
- `suspiciousEnabled` — Enable suspicious account
- `suspiciousAction` — Trigger action
- `suspiciousTimeout` — Timeout duration
- `advertisingEnabled` — Enable advertising name
- `advertisingAction` — Trigger action
- `advertisingTimeout` — Timeout duration
- `accountAgeEnabled` — Enable account age
- `accountAgeAction` — Trigger action
- `accountAgeTimeout` — Timeout duration
- `usernameEnabled` — Enable username
- `usernameAction` — Trigger action
- `usernameTimeout` — Timeout duration
- `minimumAge` — Minimum account age
- `showMinimumAge` — Include minimum age in member DM
- `usernamePostJoin` — Also check username changes after joining
- `strictWords` — Strict words
- `wildcardWords` — Wildcard words

## anti_nuke

- `enabled` — Enable feature
- `responsePolicy` — Nexus response policy
- `detectPrunes` — Detect member prunes
- `guardVanity` — Protect server vanity URL
- `autoQuarantine` — Auto quarantine
- `strictMode` — Strict mode
- `strictMemberRole` — Strict member role addition
- `monitorPublicRoles` — Monitor public roles
- `monitorChannelPermissions` — Monitor channel permissions
- `kickBanEnabled` — Monitor kicks & bans
- `kickBanMinute` — Minute limit
- `kickBanHour` — Hour limit
- `kickBanHeat` — Heat per action (%)
- `roleCreateEnabled` — Monitor role creations
- `roleCreateMinute` — Minute limit
- `roleCreateHour` — Hour limit
- `roleCreateHeat` — Heat per action (%)
- `roleDeleteEnabled` — Monitor role deletions
- `roleDeleteMinute` — Minute limit
- `roleDeleteHour` — Hour limit
- `roleDeleteHeat` — Heat per action (%)
- `channelCreateEnabled` — Monitor channel creations
- `channelCreateMinute` — Minute limit
- `channelCreateHour` — Hour limit
- `channelCreateHeat` — Heat per action (%)
- `channelDeleteEnabled` — Monitor channel deletions
- `channelDeleteMinute` — Minute limit
- `channelDeleteHour` — Hour limit
- `channelDeleteHeat` — Heat per action (%)
- `webhookCreateEnabled` — Monitor webhook creations
- `webhookCreateMinute` — Minute limit
- `webhookCreateHour` — Hour limit
- `webhookCreateHeat` — Heat per action (%)
- `webhookDeleteEnabled` — Monitor webhook deletions
- `webhookDeleteMinute` — Minute limit
- `webhookDeleteHour` — Hour limit
- `webhookDeleteHeat` — Heat per action (%)
- `channel` — Security alert channel (legacy)
- `threshold` — Sensitive audit actions per detection window
- `windowSeconds` — Detection window (seconds)
- `trustedRoles` — Additional trusted roles
- `trustedUsers` — Quarantine whitelist
- `action` — Threshold response
- `quarantineRole` — Quarantine role
- `trustedRole` — Exempt trusted role

## emergency

- `enabled` — Enable feature
- `channels` — Text / announcement channels to lock
- `autoRaid` — Lock selected channels on join wave

## counting

- `enabled` — Enable feature
- `channel` — Counting channel
- `start` — Starting number
- `alternate` — Require different consecutive users
- `resetOnError` — Reset on wrong number

## anti_raid

- `enabled` — Enable feature
- `gateSplit` — Join Gate split migration
- `responsePolicy` — Nexus response policy
- `joinsPerMinute` — Joins per minute
- `youngAgeDays` — Young account age (days)
- `youngRatio` — Young account ratio (%)
- `responseMinutes` — Response duration (minutes)
- `respondAutomatically` — Respond automatically
- `pauseInvites` — Pause invites
- `forceVerification` — Force verification
- `kickYoung` — Kick young accounts
- `pauseCrediting` — Pause invite crediting
- `minAge` — Minimum account age in days
- `defaultAvatar` — Check default avatars
- `waveThreshold` — Join wave count (0 off)
- `waveWindow` — Join wave window seconds
- `waveAction` — Join wave response
- `waveHold` — Keep raid response active seconds
- `timeout` — Raid timeout seconds
- `quarantineRole` — Raid quarantine role
- `exemptRoles` — Trusted roles
- `action` — Action
- `channel` — Alert channel

## verification

- `enabled` — Enable feature
- `quarantineOnJoin` — Assign quarantine role while verifying
- `replaceRoles` — Set admission roles instead of adding them
- `targets` — Verification targets
- `failAction` — Fail action
- `mode` — Verification mode
- `helpfulNotes` — Display helpful notes alongside CAPTCHA
- `duration` — Verification duration
- `channel` — Private verification status channel
- `captchaHeight` — CAPTCHA height
- `captchaWidth` — CAPTCHA width
- `fontSize` — CAPTCHA font size
- `fontColor` — Font HEX
- `answerLength` — CAPTCHA answer length
- `alphabet` — CAPTCHA characters
- `traceDecoy` — Colored trace across the characters
- `characterDecoy` — Mixed decoy characters below each answer
- `scatterDecoy` — Small scattered decoy characters
- `decoyColor` — Decoy HEX
- `role` — Verified role (legacy)
- `pendingRole` — Optional unverified role
- `minAge` — Minimum account age in days (0 off)
- `challengeMinutes` — Challenge expiry / retry lock minutes
- `maxAttempts` — Maximum attempts per challenge
- `challenge` — Require short arithmetic challenge
- `message` — Challenge instructions

## automod

- `enabled` — Enable feature
- `blacklist` — Blocked words (comma separated)
- `maxMentions` — Maximum mentions
- `maxLength` — Maximum characters
- `blockInvites` — Block invite links
- `action` — Action
- `timeout` — Timeout seconds
- `channel` — Log channel

## automod_next

- `configured` — Use new AutoMod
- `enabled` — Use the AutoMod module
- `antiSpam` — Use anti-spam
- `webhookMonitor` — Monitor unwhitelisted webhooks
- `autoTimeout` — Use automatic timeouts
- `regularDuration` — Action duration (0 uses default)
- `capDuration` — CAP strike duration
- `multiply` — Multiply timeouts
- `multiplier` — Timeout multiplier
- `threshold` — Max heat
- `decay` — Heat degradation per second
- `reset` — Reset heat after punishment
- `incidentChannel` — Incident log channel
- `regularEnabled` — Status
- `regularHeat` — Heat added (%)
- `regularAction` — Trigger action
- `similarEnabled` — Status
- `similarHeat` — Heat added (%)
- `similarRatio` — Similarity ratio
- `similarAction` — Trigger action
- `similarDuration` — Action duration (0 uses default)
- `emojiEnabled` — Status
- `emojiHeat` — Heat added (%)
- `emojiAction` — Trigger action
- `emojiDuration` — Action duration (0 uses default)
- `newlineEnabled` — Status
- `newlineHeat` — Heat added (%)
- `newlineAction` — Trigger action
- `newlineDuration` — Action duration (0 uses default)
- `zalgoEnabled` — Status
- `zalgoHeat` — Heat added (%)
- `zalgoAction` — Trigger action
- `zalgoDuration` — Action duration (0 uses default)
- `charactersEnabled` — Status
- `charactersHeat` — Heat added (lowercase %)
- `charactersUpperHeat` — Heat added (uppercase %)
- `charactersAction` — Trigger action
- `charactersDuration` — Action duration (0 uses default)
- `suspicionEnabled` — Status
- `suspicionHeat` — Heat added (%)
- `suspicionAction` — Trigger action
- `suspicionDuration` — Action duration (0 uses default)
- `inactiveEnabled` — Status
- `inactiveHeat` — Heat added (%)
- `inactiveWindow` — Inactivity threshold
- `inactiveAction` — Trigger action
- `inactiveDuration` — Action duration (0 uses default)
- `userMentionEnabled` — Status
- `userMentionHeat` — Heat added (%)
- `roleMentionEnabled` — Status
- `roleMentionHeat` — Heat added (%)
- `everyoneEnabled` — Status
- `everyoneHeat` — Heat added (%)
- `embedEnabled` — Status
- `embedHeat` — Heat added (%)
- `imageEnabled` — Status
- `imageHeat` — Heat added (%)
- `fileEnabled` — Status
- `fileHeat` — Heat added (%)
- `linkEnabled` — Status
- `linkHeat` — Heat added (%)
- `stickerEnabled` — Status
- `stickerHeat` — Heat added (%)
- `inviteEnabled` — Status
- `inviteHeat` — Heat added (%)
- `inviteAction` — Trigger action
- `inviteDuration` — Action duration (0 uses default)
- `maliciousEnabled` — Status
- `maliciousHeat` — Heat added (%)
- `maliciousScam` — Detect Nitro/Steam scam links
- `maliciousAction` — Trigger action
- `maliciousDuration` — Action duration (0 uses default)
- `nsfwEnabled` — Status
- `nsfwHeat` — Heat added (%)
- `nsfwShortener` — Inspect supported shortened links
- `nsfwAction` — Trigger action
- `nsfwDuration` — Action duration (0 uses default)
- `domainEnabled` — Status
- `domainHeat` — Heat added (%)
- `domainList` — Links
- `domainAction` — Trigger action
- `domainDuration` — Action duration (0 uses default)
- `wordEnabled` — Status
- `wordHeat` — Heat added (%)
- `wordProfane` — Use Nexus profanity list
- `wordVulgar` — Use Nexus vulgar word list
- `wordRacist` — Use Nexus discriminatory slur list
- `wordAction` — Trigger action
- `wordDuration` — Action duration (0 uses default)
- `wordLibraryEnabled` — Use Nexus built-in lib
- `domainLibraryEnabled` — Use Nexus built-in lib
- `wordLibraryCategories` — blocklist_categories
- `domainLibraryCategories` — blocklist_categories
- `wordLibraryExcluded` — blocklist_exclusions
- `domainLibraryExcluded` — blocklist_exclusions
- `mentionEnabled` — Status
- `mentionAction` — Trigger action
- `mentionDuration` — Action duration (0 uses default)
- `mentionCap` — Hour cap
- `attachmentEnabled` — Status
- `attachmentAction` — Trigger action
- `attachmentDuration` — Action duration (0 uses default)
- `strictWords` — Add word
- `wildcardWords` — Add wildcard word
- `allowspamMembers` — Members
- `allowspamRoles` — Roles
- `allowspamChannels` — Channels
- `allowspamCategories` — Categories
- `allowspamWebhooks` — Webhooks
- `allowinviteMembers` — Members
- `allowinviteRoles` — Roles
- `allowinviteChannels` — Channels
- `allowinviteCategories` — Categories
- `allowinviteWebhooks` — Webhooks
- `allowmentionsMembers` — Members
- `allowmentionsRoles` — Roles
- `allowmentionsChannels` — Channels
- `allowmentionsCategories` — Categories
- `allowmentionsWebhooks` — Webhooks
- `alloweveryoneMembers` — Members
- `alloweveryoneRoles` — Roles
- `alloweveryoneChannels` — Channels
- `alloweveryoneCategories` — Categories
- `alloweveryoneWebhooks` — Webhooks

## heat_system

- `enabled` — Enable feature
- `threshold` — Heat percentage required for one warning
- `decay` — Heat percentage cooled per minute (0 means no cooling)
- `points` — Warning points per threshold crossing
- `deleteMessage` — Delete offending messages even below threshold
- `exemptRoles` — Heat exempt roles
- `exemptChannels` — Heat exempt channels
- `channel` — Heat incident log channel
- `lengthHeat` — Excess length heat %
- `mentionsHeat` — Mass mentions heat %
- `inviteHeat` — Invite advertisement heat %
- `blacklistHeat` — Blocked word heat %
- `linkHeat` — Blocked link / domain heat %
- `floodHeat` — Message flood heat %
- `duplicateHeat` — Duplicate message heat %
- `capsHeat` — Excessive capitals heat %
- `emojiHeat` — Emoji spam heat %
- `customHeat` — Custom rule match heat %

## invite_tracker

- `enabled` — Enable feature
- `channel` — Legacy join / leave channel
- `joinEnabled` — Join messages
- `leaveEnabled` — Leave messages
- `joinChannel` — Join message channel
- `leaveChannel` — Leave message channel
- `joinEmoji` — Join reaction emoji
- `joinMessages` — Join templates
- `leaveMessages` — Leave templates
- `joinLabels` — Join label messages
- `leaveLabels` — Leave label messages
- `fakeAge` — Fake delay
- `excludeRejoins` — Don't count rejoins
- `roleBlacklist` — Role blacklist
- `inviteBlacklist` — Invite blacklist
- `hiddenLeaderboard` — Hidden from leaderboard
- `inviteLogChannel` — Invite log channel
- `logInviteCreate` — Invite created
- `logInviteDelete` — Invite deleted
- `retentionDays` — Legacy history retention

## permits

- `enabled` — Enable feature
- `reportEnabled` — Member reports
- `appealEnabled` — Case appeals
- `channel` — Private staff notification channel

## honeypot

- `enabled` — Enable feature
- `channel` — Trap channel
- `singleTrap` — Single trap configuration
- `warningMessage` — Trap warning
- `action` — Action
- `timeout` — Timeout duration
- `warnDM` — Warn member by DM
- `dmMessage` — Direct message
- `ignoreBots` — Ignore bots
- `exemptRoles` — Exempt roles
- `log` — Log channel

## logs

- `enabled` — Enable feature
- `routing` — Category and event routing
- `channel` — Default global log channel
- `deliveryMode` — Send through
- `customWebhooks` — Custom webhook destinations
- `specificChannels` — Specific channels
- `ignoredRoles` — Ignored roles
- `showFormerRoles` — Show former roles
- `showIds` — Show IDs
- `moderationLogChannel` — Moderation log channel
- `moderationLogActions` — Moderation actions
- `economy` — Economy and shop transactions
- `joins` — Member joins
- `leaves` — Member leaves
- `messages` — Message edits/deletes
- `messageContent` — Show actual message contents in private log channels
- `retainMessageSnapshots` — Keep message evidence for one day (private moderation logs)
- `commandResponseLogs` — Log messages sent using commands
- `customDefault` — Customize default log messages
- `defaultMessage` — Default log template
- `roles` — Role changes
- `channels` — Channel changes
- `voice` — Voice changes
- `nicknames` — Nickname changes
- `server` — Server settings changes
- `emoji` — Emoji changes
- `stickers` — Sticker changes
- `permissions` — Permission updates
- `exemptChannels` — Exclude channels
- `retentionDays` — Store event metadata days
- `joinsChannel` — Joins log channel override
- `leavesChannel` — Leaves log channel override
- `messagesChannel` — Messages log channel override
- `rolesChannel` — Roles log channel override
- `channelsChannel` — Channels log channel override
- `voiceChannel` — Voice log channel override
- `nicknamesChannel` — Nicknames log channel override
- `serverChannel` — Server log channel override
- `emojiChannel` — Emoji log channel override
- `stickersChannel` — Stickers log channel override
- `permissionsChannel` — Permissions log channel override

## auto_delete

- `enabled` — Enable feature
- `channel` — Target channel
- `seconds` — Delete after seconds

## slowmode

- `enabled` — Enable feature
- `channel` — Channel
- `seconds` — Slowmode seconds

## subscriptions

- `enabled` — Enable feature

## youtube

- `enabled` — Enable feature
- `creator` — YouTube channel ID
- `channel` — Notification channel
- `message` — Notification

## twitch

- `enabled` — Enable feature
- `creator` — Twitch login
- `channel` — Notification channel
- `message` — Notification

## custom_guard

- `enabled` — Enable feature
- `channel` — Security log channel

## advanced_guard

- `enabled` — Enable feature
- `channel` — Security log
- `exemptRoles` — Trusted roles
- `exemptChannels` — Exempt channels
- `window` — Flood window seconds
- `flood` — Messages within window (0 off)
- `duplicates` — Identical messages (0 off)
- `caps` — Uppercase percentage (0 off)
- `emoji` — Maximum emoji (0 off)
- `blockLinks` — Block all web links
- `blockedDomains` — Blocked domains, comma separated
- `action` — Response
- `timeout` — Timeout seconds

## moderation_plus

- `enabled` — Enable feature
- `configured` — Moderation configuration active
- `deleteCommand` — Delete moderator command message
- `respondReason` — Respond with the reason
- `sendBeforeBan` — Send reason before ban
- `dmBan` — Ban DM
- `dmKick` — Kick DM
- `dmMute` — Mute DM
- `dmTimeout` — Timeout DM
- `dmWarn` — Warn DM
- `dmSoftban` — Softban DM
- `administratorRoles` — Administrators
- `ignoredRoles` — Ignored roles
- `mutedRole` — Muted role
- `moderatorRoles` — Moderator roles
- `immuneRoles` — Immune roles
- `immuneUsers` — Immune user IDs (comma-separated)
- `ignoredChannels` — Ignored channels
- `imageOnly` — Image-only channels
- `appeal` — Appeal instructions

## warning_points

- `enabled` — Enable feature
- `defaultPoints` — Default points
- `expireDays` — Warning expiry days (0 never)
- `dm` — DM warning details
- `message` — Warning message

## mod_policy

- `enabled` — Enable feature
- `evidenceDays` — Evidence retention days (0 off)
- `dm` — Notify users privately
- `notice` — Punishment notification
- `log` — Case log channel
- `threshold` — Warnings before escalation (0 off)
- `timeout` — Escalation timeout seconds

## engagement_plus

- `enabled` — Enable feature
- `roleMode` — Role eligibility
- `channelMode` — Channel eligibility
- `excludedRoles` — XP roles
- `excludedChannels` — XP channels
- `bonusRoles` — Bonus XP roles
- `bonusChannels` — Bonus XP channels
- `multiplier` — Bonus XP percent
- `voiceXP` — Legacy XP per minute (0 disables)
- `voiceEnabled` — Earn voice XP
- `voiceMode` — Voice progression mode
- `voiceMin` — Minimum voice XP per minute (-1 uses legacy amount)
- `voiceMax` — Maximum voice XP per minute (-1 uses legacy amount)
- `voiceSkipMuted` — Ignore muted members
- `voiceSkipDeaf` — Ignore deafened members
- `voiceSkipAfk` — Ignore AFK channel
- `voiceMinimum` — Minimum active participants
- `periodRankings` — Track weekly and monthly XP rankings
- `rewardRules` — Enable additional level reward rules
- `stackRewards` — Stack reward roles
- `removeRewardsOnLevelDown` — Remove reward roles on level down
- `prestigeLevel` — Prestige eligibility level (0 off)
- `announcement` — Level-up announcement

## social

- `enabled` — Enabled
- `channels` — Allowed text channels (empty means all)
- `cooldown` — Social cooldown seconds
- `gameMinutes` — Puzzle timeout minutes
- `reputation` — Allow reputation
- `requireOptIn` — Require opt-in to friendly actions
- `relationships` — Enable consent-based community bonds

## social_gifs

- `interactions` — Interaction GIFs

## colours

- `enabled` — Enable color roles
- `anchor` — Place color roles below
- `palette` — Color palette
- `allowedRoles` — Allowed roles
- `minLevel` — Minimum level

## games

- `enabled` — Enable games
- `chance` — Enable free chance simulations
- `channelMode` — Game channel access
- `gameChannels` — Allowed game channels
- `disabledGames` — Disabled games
- `animeSeries` — Anime series

## utility_plus

- `enabled` — Enable feature
- `timezone` — Time zone clock
- `weather` — Open-Meteo weather
- `dictionary` — English dictionary
- `github` — GitHub public repository lookup
- `steam` — Steam public app lookup
- `translate` — Translation (sends requested or replied text to the configured external provider)

## love

- `enabled` — Enable feature
- `scoreChange` — Score change
- `buttons` — Buttons under result
- `theme` — Background theme
- `background` — Background image

## economy

- `wagersEnabled` — Enable fictional Nexus Coin stakes
- `maxWager` — Maximum stake per game
- `enabled` — Enable feature
- `currency` — Currency name
- `currencySymbol` — Currency symbol
- `commandCoinsEnabled` — Reward successful member commands
- `commandCoins` — Nexus Coins per successful command
- `commandCoinCooldown` — Command reward cooldown (seconds)
- `commandDailyCap` — Daily command reward cap
- `startingWallet` — Starting wallet
- `startingBank` — Starting bank
- `cap` — Bank capacity
- `walletCap` — Wallet capacity
- `chatCoinsEnabled` — Reward eligible chat messages
- `chatCoins` — Nexus Coins per eligible message
- `chatCoinCooldown` — Chat coin cooldown (seconds)
- `chatDailyCap` — Daily chat coin cap
- `chatExcludedChannels` — Excluded chat channels
- `chatExcludedRoles` — Excluded chat roles
- `voiceDailyCap` — Daily voice coin cap
- `voiceCoinInterval` — Voice reward interval seconds
- `voiceExcludedChannels` — Excluded voice channels
- `voiceExcludedRoles` — Excluded voice roles
- `chatCoinMinimum` — Minimum message length
- `voiceCoinsEnabled` — Reward active voice participation
- `voiceCoins` — Nexus Coins per eligible voice interval
- `voiceCoinMinimum` — Minimum human participants
- `transfers` — Enable transfers
- `leaderboard` — Enable wealth rankings
- `robEnabled` — Enable fictional vault game
- `robMax` — Vault maximum reward (Nexus Coins)
- `robMin` — Vault minimum reward
- `robSuccess` — Vault success chance (%)
- `robFine` — Vault failure fine
- `robCooldown` — Vault cooldown seconds

## earning

- `workSuccess` — Work success chance (%)
- `workFine` — Work failure fine
- `crimeEnabled` — Enable fictional crime rewards
- `crimeCooldown` — Fictional crime cooldown (seconds)
- `crimeSuccess` — Crime success chance (%)
- `crimeMin` — Crime minimum reward
- `crimeMax` — Crime maximum reward
- `crimeFineMin` — Crime minimum fine
- `crimeFineMax` — Crime maximum fine
- `begEnabled` — Enable begging rewards
- `begCooldown` — Beg reward cooldown (seconds)
- `digEnabled` — Enable digging rewards
- `digCooldown` — Dig reward cooldown (seconds)
- `streakMilestone` — Streak milestone days
- `streakBonus` — Streak milestone Nexus Coins
- `streakBoxes` — Award rare loot box on milestone
- `dailyAmount` — Daily reward amount
- `weeklyAmount` — Weekly reward amount
- `monthlyAmount` — Monthly reward amount
- `workEnabled` — Enable work
- `workMin` — work minimum reward
- `workMax` — work maximum reward
- `workCooldown` — work cooldown seconds
- `dailyEnabled` — Enable daily
- `dailyMin` — daily minimum reward
- `dailyMax` — daily maximum reward
- `dailyCooldown` — daily cooldown seconds
- `weeklyEnabled` — Enable weekly
- `weeklyMin` — weekly minimum reward
- `weeklyMax` — weekly maximum reward
- `weeklyCooldown` — weekly cooldown seconds
- `monthlyEnabled` — Enable monthly
- `monthlyMin` — monthly minimum reward
- `monthlyMax` — monthly maximum reward
- `monthlyCooldown` — monthly cooldown seconds

## shop

- `enabled` — Enable feature
