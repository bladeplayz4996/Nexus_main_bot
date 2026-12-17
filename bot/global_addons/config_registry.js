import {nukeFilters} from '../../shared/security_response.js';
import {gateRules,gateActions} from '../../shared/security_settings.js';
import {inviteDefaults} from '../../shared/invite_settings.js';
import {autoModFields} from '../../shared/automod_next.js';
import {gifDefaults,colourDefaults} from '../../shared/social_game_settings.js';
import {birthdaySetupDefault} from '../../shared/engagement_panel_settings.js';
import {cardFonts} from "../../shared/card_fonts.js";
import { defaultCardPaint } from '../../shared/color_system.js';
import { nameFonts, nameEffects } from '../../shared/profile_styles.js';
import { systemTemplate } from './response_style.js';
import { messages } from '../../data/templates/messages.js';

const b = (label, d = false) => ({ label, type: 'boolean', default: d });

const t = (label, d = '', max = 2000) => ({ label, type: 'text', default: d, max });

const n = (label, d, min, max) => ({ label, type: 'number', default: d, min, max });

const r = (label, type = 'channel') => ({ label, type, default: '' });

const many = (label, type) => ({ label, type, default: [] });

const s = (label, d, choices) => ({ label, type: 'select', default: d, choices });

const m = (label, d) => ({ label, type: 'message', default: systemTemplate(d, '◈ ' + label) });

const descriptions = {
  "Settings": "Set command availability, the text prefix and default command cooldown.",
  "Join welcome": "Greet new members in your chosen channel with a reusable message or rich layout.",
  "Welcome Image": "Design a personalized welcome card, choose its destination and control how the image appears with your welcome message.",
  "Welcome DM": "Send a private greeting to new members, using the channel message or an independent message.",
  "Leave": "Create a farewell message, optional direct message and member card for departures.",
  "Ban announcements": "Publish a ban announcement and optionally notify the member before a NEXUS-issued ban.",
  "Boost announcements": "Celebrate new server boosts with a customized announcement and member card.",
  "Auto Responders": "Reply automatically to matching messages with channel filters and per-member cooldowns.",
  "Auto Threads": "Create discussion threads automatically from qualifying messages in a selected channel.",
  "Sticky Messages": "Keep an important message visible near the bottom of a channel.",
  "Ticketing": "Configure private support channels, staff permissions and ticket limits.",
  "Giveaways": "Manage eligibility and entry requirements for server giveaways.",
  "Server Calendar": "Enable scheduled announcements and recurring messages.",
  "Forms": "Collect member submissions and send them to a configured review channel.",
  "Polls": "Enable member polls with interactive voting.",
  "Suggestions": "Collect suggestions and route them to a dedicated community feedback channel.",
  "Actions": "Send event-based messages and configure automated action chains.",
  "Context Menus": "Choose which Discord application context commands are available.",
  "Rank Card": "Customize the appearance of rank cards, avatar and experience progress indicator.",
  "Levels": "Configure message experience, level progression and reward announcements.",
  "Temporary Voice": "Create temporary voice channels when members join a designated hub.",
  "Statistics Channels": "Display live server metrics in automatically updated channel names.",
  "Starboard": "Highlight popular public messages using configurable reaction thresholds, eligibility rules and message layouts.",
  "Birthdays": "Schedule birthday announcements, assign temporary birthday roles and let members manage their registered dates.",
  "Voice Text Linking": "Create a private temporary text channel for each member while they are connected to the selected voice channel.",
  "Temporary Roles": "Assign time-limited member roles with a configured duration.",
  "Factions": "Enable community factions with associated member roles.",
  "Auto Roles": "Assign roles to new members with optional delays and bot-specific rules.",
  "Reaction Roles": "Publish interactive role panels and let members manage eligible roles.",
  "Persistent Roles": "Restore configured member roles when eligible members rejoin.",
  "Auto Nicks": "Apply configurable nickname formatting to new members.",
  "Anti-Nuke & Quarantine": "Owner-only controls for destructive audit events and automatic quarantine.",
  "Counting": "Create an interactive counting channel with sequence and error-handling rules.",
  "Anti-Raid & Lockdowns": "Configure account screening and join-wave protection thresholds.",
  "Verification System": "Manage membership verification challenges and reward or pending roles.",
  "Content Filters": "Detect disallowed content and excessive mentions using configured rules.",
  "Permits, Rescue Key & Appeals": "Owner-only settings for appeals, member reports and emergency recovery.",
  "Honeypot": "Detect activity in designated trap channels and apply configured protections.",
  "Logs": "Route server activity to moderation channels, configure message privacy and customize event layouts.",
  "Auto Delete & Auto Purge": "Automatically remove eligible messages after a configured retention period.",
  "Slowmode": "Control message frequency in a selected channel.",
  "YouTube": "Notify your server when a configured YouTube creator publishes content.",
  "Twitch": "Notify your server about configured Twitch activity.",
  "Adaptive Protection": "Detect repeated or rapid messages with adjustable thresholds and exclusions.",
  "Moderation Settings": "Set moderator roles, immunity and moderation-related channel restrictions.",
  "Warning Points": "Define warning point defaults, expiry and notification messages.",
  "Punishment Policy": "Configure punishment notices, evidence retention and escalation.",
  "Progression Plus": "Configure voice experience, bonus multipliers, exclusions and progression rewards.",
  "Social & Puzzles": "Control social features, puzzle cooldowns and opt-in member interactions.",
  "Mini-Games": "Enable interactive games and optional free chance simulations.",
  "LoveCalc": "Enable the lighthearted compatibility command.",
  "Master Settings & Currency": "Manage Nexus Coins, initial balances, transfer limits and economy availability.",
  "Earning & Streaks": "Tune work rewards, claim intervals and streak milestones.",
  "Shop & Role Picker Builder": "Manage shop categories, stock and purchasing."
};

const module = (section, title, fields, description) => ({
  section,
  title,
  description: description ?? descriptions[title] ?? 'Manage this feature for your server.',
  fields
});

const enabled = b('Enable feature');
const imagePlacement = s('Card delivery', 'attachment', ['automatic', 'embed', 'attachment', 'separate']);

const cardFields = {
  backgroundMode: s('Background source', 'auto', ['auto','paint']),
  customDesign: t('Custom card layout','',28000),
  cardLayout: s('Layout', 'custom', ['classic','text','left','right','custom']),
  overlayColor: t('Overlay HEX', '#000000', 7),
  titleColor: t('Title HEX', '', 7),
  usernameColor: t('Username HEX', '', 7),
  messageColor: t('Message HEX', '', 7),
  avatarRingColor: t('Avatar ring HEX', '', 7),
  cardMessage: t('Image message', '', 100),
  backgroundPaint:{label:'Background paint',type:'card_paint',default:defaultCardPaint},
  imageId: r('Background from image library', 'image'),
  title: t('Card title', 'Welcome to {server.name}', 100),
  subtitle: t('Subtitle', '{user.username}', 150),
  background: t('Background HEX', '#102949', 7),
  foreground: t('Text HEX', '#F0F6FF', 7),
  accent: t('Accent HEX', '#378BFF', 7),
  template: s('Card artwork', 'diagonal', ['diagonal', 'orbit', 'minimal']),
  showAvatar: b('Show member avatar', true),
  avatarPosition: s('Avatar placement', 'left', ['left', 'right']),
  avatarShape: s('Avatar shape', 'circle', ['circle', 'square']),
  avatarSize: n('Avatar size', 164, 60, 210),
  avatarX: n('Avatar center X (0 = automatic)', 0, 0, 960),
  avatarY: n('Avatar center Y', 160, 40, 280),
  textX: n('Text X (0 = automatic)', 0, 0, 900),
  textY: n('Title Y', 130, 30, 250),
  font: s('Font family', 'sans-serif', cardFonts),
  fontSize: n('Title font size', 36, 16, 64),
  alignment: s('Text alignment', 'start', ['start', 'middle', 'end']),
  overlay: n('Background overlay percent', 30, 0, 90),
  shadow: b('Text shadow', true)
};

// A preview consumes appearance only, not announcement routing or delivery.
export const memberCardFieldKeys = Object.freeze(Object.keys(cardFields));

const announcement = (title, content, dm = false) =>
  module('Messaging', title, {
    enabled,
    ...(!dm ? { channel: r('Destination channel') } : {}),
    message: m('Message', content),
    skipBots: b('Ignore bots', true)
  });

export const registry = {
  settings: module('General', 'Settings', {
    commandCooldown: n('Default command cooldown (seconds)', 3, 0, 3600),
    slashEnabled: b('Enable slash commands', true),
    prefixEnabled: b('Enable text commands (hybrid)'),
    prefix: t('Text command prefix', '!', 8),
    ignoredRoles: many('Roles unable to use commands', 'roles'),
    ignoredChannels: many('Channels where commands are restricted', 'channels'),
    ignoredUsers: t('Restricted member IDs (comma separated)', '', 2000)
  }),
  profile: module('General', 'Custom Profile', {
    nicknameMode: s('Nickname action', 'keep', ['keep', 'custom', 'reset']),
    nickname: t('Server nickname', '', 32),
    avatarMode: s('Avatar action', 'keep', ['keep', 'custom', 'reset']),
    avatarId: r('Avatar from image library', 'image'),
    bannerMode: s('Banner action', 'keep', ['keep', 'custom', 'reset']),
    bannerId: r('Banner from image library', 'image'),
    bioMode: s('About Me action', 'keep', ['keep', 'custom', 'reset']),
    bio: t('About Me', '', 190),
    nameStyleMode: s('Display name style action', 'keep', ['keep', 'custom', 'reset']),
    nameStyleFont: s('Display name font', 'Default', Object.keys(nameFonts)),
    nameStyleEffect: s('Display name effect', 'Solid', Object.keys(nameEffects)),
    nameStyleColor: t('Display name primary HEX', '#5865F2', 7),
    nameStyleColor2: t('Display name secondary HEX', '#57F287', 7),
    nameStyleColor3: t('Prism color 3 HEX', '#FBBF24', 7),
    nameStyleColor4: t('Prism color 4 HEX', '#F472B6', 7),
    nameStyleColor5: t('Prism color 5 HEX', '#A78BFA', 7)
  }, 'Customize the bot’s server-specific profile. Keep leaves a field unchanged; custom applies your selection; reset restores the Discord default. No Nitro subscription required for supported bot fields.'),
  join: announcement('Join welcome', messages.join),
  role_reward: module('Messaging','Role Reward Announcement',{enabled,channel:r('Reward announcement channel'),message:m('Message','Congratulations {user.mention}! You unlocked {role.mention} at level {level}.'),skipBots:b('Ignore bots',true),image:b('Generate member card'),imagePlacement,...cardFields,title:t('Card title','Congratulations {user.username}!',100)}),
  welcome_image: module('Messaging', 'Welcome Image', {
    enabled,
    channel: r('Separate image channel (blank = welcome channel)'),
    attachToWelcome: b('Attach image to welcome message'),
    attachToDM: b('Attach image to welcome DM'),
    imagePlacement,
    ...cardFields
  }),
  welcome_dm: module('Messaging', 'Welcome DM', {
    enabled,
    shared: b('Use the channel welcome message'),
    message: m('Private welcome message', messages.welcome_dm),
    skipBots: b('Ignore bots', true),
    imageMode: s('Private image source', 'legacy', ['legacy','custom']),
    image: b('Generate private member card'),
    imagePlacement,
    ...cardFields
  }),
  leave: module('Messaging', 'Leave', {
    enabled,
    channel: r('Destination channel'),
    message: m('Channel message', messages.leave),
    dm: b('Send private message'),
    shared: b('Use channel message for DM', true),
    dmMessage: m('Private message', messages.leave),
    skipBots: b('Ignore bots', true),
    image: b('Generate member card'),
    imagePlacement,
    ...cardFields,
    title: t('Card title', 'Goodbye {user.username}', 100)
  }),
  ban: module('Messaging', 'Ban announcements', {
    enabled,
    channel: r('Destination channel'),
    message: m('Channel message', messages.ban),
    dm: b('Send private message before bot ban'),
    shared: b('Use channel message for DM', true),
    dmMessage: m('Private message', messages.ban),
    skipBots: b('Ignore bots', true),
    image: b('Generate member card'),
    imagePlacement,
    ...cardFields,
    title: t('Card title', 'Banned from {server.name}', 100)
  }),
  boost: module('Messaging', 'Boost announcements', {
    ...announcement('Boost announcements', messages.boost).fields,
    image: b('Generate member card'), imagePlacement, ...cardFields,
    title: t('Card title', 'Thank you for boosting!', 100)
  }),
  server_tag: module('Roles', 'Server Tag Rewards', {
    enabled, role: r('Server tag reward role', 'role'),
    sendAnnouncement:b('Send tag reward announcement',true),
    channel: r('Announcement channel (optional)'),
    message: m('Tag activation announcement', 'Thank you {user.mention} for representing {server.name} with the {server.tag} tag!'),
    image: b('Generate member card'), imagePlacement, ...cardFields,
    title: t('Card title', 'Thanks for representing {server.name}', 100),
    subtitle: t('Subtitle', '{user.username} · {server.tag}', 150)
  }, 'Reward members who display this server’s Discord tag. Only roles granted by NEXUS are removed when the tag is removed.'),
  command_triggers: module('Commands', 'Command Triggers', { enabled }, 'Legacy named trigger settings retained for existing slash/prefix responses. New message rules are configured only in Discord.'),
  autoresponders: module('Messaging', 'Auto Responders', {
    enabled,
    keyword: t('Keyword', '', 200),
    match: s('Match type', 'contains', ['contains', 'exact', 'starts', 'ends']),
    caseSensitive: b('Case sensitive'),
    channel: r('Only in channel'),
    cooldown: n('Per user cooldown (seconds)', 15, 0, 3600),
    message: m('Reply', 'Hello {user.mention}!')
  }),
  autothreads: module('Messaging', 'Auto Threads', {
    enabled,
    channel: r('Source channel'),
    name: t('Thread name', 'Discussion by {user.username}', 100),
    minimum: n('Minimum characters', 1, 0, 2000)
  }),
  sticky: module('Messaging', 'Sticky Messages', {
    enabled,
    channel: r('Channel'),
    interval: n('Minimum seconds between posts', 60, 30, 3600),
    message: m('Sticky message', 'Remember the server rules.')
  }),
  tickets: module('Messaging', 'Ticketing', {
    enabled,
    category: r('Ticket category', 'category'),
    supportRole: r('Support role', 'role'),
    maxOpen: n('Maximum panel tickets per member', 1, 1, 10),
    inactiveHours: n('Auto-close inactive panel tickets (0 off)', 0, 0, 720),
    blacklistRoles: many('Ticket blacklist roles', 'roles'),
    name: t('Panel ticket name template', 'ticket-{user.username}', 80),
    message: m('Opening message', 'Welcome {user.mention}! Describe your request.')
  }),
  giveaways: module('Messaging', 'Giveaways', {
    enabled,
    requiredRole: r('Required role', 'role'),
    minAccountAge: n('Minimum account age in days', 0, 0, 3650)
  }),
  calendar: module('Messaging', 'Server Calendar', { enabled }),
  forms: module('Messaging', 'Forms', {
    enabled,
    channel: r('Private review channel'),
    reviewRole: r('Reviewer role', 'role')
  }),
  polls: module('Messaging', 'Polls', { enabled }),
  suggestions: module('Messaging', 'Suggestions', { enabled, channel: r('Suggestion channel') }),
  actions: module('Messaging', 'Actions', {
    enabled,
    trigger: s('Trigger', 'join', ['join', 'leave', 'boost']),
    channel: r('Destination channel'),
    message: m('Action message', '{user.username} triggered an automation.')
  }),
  context_menu: module('General', 'Context Menus', {
    enabled: b('Enable context menus', true),
    profile: b('User Profile', true),
    bookmark: b('Save Bookmark', true)
  }),
  rank_card: module('Server Engagement', 'Rank Card', {
    ...cardFields,
    layoutMode: s('Rank preset','classic',['classic','left','right','custom']),
    rankColor: t('Rank HEX','#ffffff',7),
    layout: s('Rank card layout', 'compact', ['compact', 'legacy']),
    background: t('Background HEX', '#000000', 7),
    foreground: t('Primary text HEX', '#FFFFFF', 7),
    secondaryColor: t('Secondary text HEX', '#BBBBBB', 7),
    transparent: b('Transparent background'),
    avatarBorderColor: t('Avatar border HEX', '#FFFFFF', 7),
    avatarBorderWidth: n('Avatar border width', 4, 0, 12),
    trackColor: t('Progress track HEX', '#414549', 7),
    cornerRadius: n('Card corner radius', 0, 0, 48),
    title: t('Legacy title', '{user.username}', 100),
    subtitle: t('Legacy subtitle', 'Level {level} · {xp} XP · #{rank}', 150),
    progressColor: t('Progress bar HEX', '#FFFFFF', 7),
    barX: n('Legacy progress bar X', 300, 0, 850),
    barY: n('Legacy progress bar Y', 255, 0, 279),
    barWidth: n('Legacy progress bar width', 600, 80, 960),
    barHeight: n('Progress bar height', 30, 8, 40),
    avatarSize: n('Avatar size', 136, 60, 210)
  }),
  levels: module('Server Engagement', 'Levels', {
    enabled,
    min: n('Minimum XP', 5, 0, 100),
    max: n('Maximum XP', 15, 0, 100),
    cooldown: n('XP cooldown seconds', 60, 5, 3600),
    minimum: n('Minimum message length', 3, 0, 2000),
    announce: r('Level-up channel'),
    announcementMode: s('Level-up announcement destination','legacy',['legacy','off','source','custom','dm']),
    announcementMinimum: n('Minimum level for announcements',1,0,1000),
    announcementShowRewards: b('Show role rewards',true),
    announcementOnlyRewards: b('Only announce role rewards'),
    announcementMessage: m('Level-up message','{user.mention} reached level {level}!'),
    rewardPolicyConfigured: b('Unified reward policy configured'),
    rewardRole: r('Reward role', 'role'),
    rewardLevel: n('Reward level', 5, 1, 1000),
    leaderboard: b('Enable member XP rankings'),
    xpRate: s('Message XP rate', '1', ['0.25','0.5','0.75','1','1.5','2','2.5','3']),
    resetOnLeave: b('Reset experience when a member leaves')
  }),
  temporary_voice: module('Server Engagement', 'Temporary Voice', {
    enabled,
    hub: r('Join-to-create hub', 'voice'),
    category: r('Category', 'category'),
    limit: n('User limit', 0, 0, 99),
    name: t('Room name', '{user.username} room', 100)
  }),
  analytics: module(
    'Server Engagement',
    'Stats',
    { enabled, retentionDays: n('Activity history retention (days)', 90, 7, 365), recordMessages:b('Record messages',true),recordVoice:b('Record voice time',true),recordMembership:b('Record joins and leaves',true),excludeBots:b('Exclude bots',true),channelMode:s('Channel coverage','all',['all','except','only']),analyticsChannels:many('Selected channels and categories','channels'),roleMode:s('Member coverage','all',['all','except','only']),analyticsRoles:many('Selected member roles','roles'),timeZone:t('Reporting time zone','UTC',80),defaultPeriod:s('Default bot command period','7',['1','7','14','30','60','90']) },
    'Real message, voice minute and membership activity collected only while enabled. No message contents stored.'
  ),
  statistics_channels: module('Server Engagement', 'Statistics Channels', {
    enabled,
    channel: r('Counter channel', 'voice'),
    template: t('Channel name', 'Members: {member.count}', 100)
  }),
  starboard: module('Server Engagement', 'Starboard', {
    enabled,
    source: r('Source channel'),
    channel: r('Destination channel'),
    emoji: t('Unicode emoji', '⭐', 100),
    customEmoji: r('Custom server emoji', 'emoji'),
    threshold: n('Required stars', 3, 1, 1000)
  }),
  birthdays: module('Server Engagement', 'Birthdays', {
    enabled,
    channel: r('Birthday announcement channel'),
    role: r('Birthday role','role'),
    announcementHour: s('Announcement time','0',Array.from({length:24},(_,i)=>String(i))),
    allowYear: b('Allow birth year',true),
    requireYear: b('Require birth year'),
    cleanupAnnouncements: b('Remove previous birthday announcements'),
    privateUpcoming: b('Show upcoming birthdays privately'),
    message: m('Birthday announcement', 'Happy birthday {user.mention}!'),
    messageWithAge: m('Birthday announcement with age','Happy birthday {user.mention}! You are {age} today.'),
    setupChannel: r('Setup message channel'),
    setupMessage: {label:'Birthday setup message',type:'message',default:birthdaySetupDefault}
  }),
  voice_text: module('Server Engagement', 'Voice Text Linking', {
    enabled,
    voice: r('Linked voice channel', 'voice'),
    category: r('Text channel category', 'category')
  }),
  temporary_roles: module('Roles', 'Temporary Roles', {
    enabled,
    role: r('Temporary role', 'role'),
    duration: n('Duration in minutes', 60, 1, 43200)
  }),
  factions: module('Roles', 'Factions', { enabled, guildCooldown:n('Guild cooldown',0,0,86400) }),
  auto_roles: module('Roles', 'Auto Roles', {
    enabled,
    role: r('Join role', 'role'),
    skipBots: b('Ignore bots', true),
    extraRoles: many('Additional human roles', 'roles'),
    botRole: r('Bot-only role', 'role'),
    waitForScreening: b('Wait for membership screening', false),
    delay: n('Role assignment delay (seconds)', 0, 0, 86400)
  }),
  role_trigger_auto: module('Roles','Auto Roles',{
    enabled, triggerRole:r('When member receives this role','role'),
    roles:many('Assign these roles','roles')
  },'Assign extra safe roles when a member receives the selected role. On-join role assignment is in Security → General.'),
  reaction_roles: module('Roles', 'Reaction Roles', {
    enabled,
    messageId: t('Message ID', '', 22),
    channel: r('Channel'),
    emoji: t('Unicode reaction emoji', '✅', 100),
    customEmoji: r('Custom server emoji', 'emoji'),
    role: r('Role', 'role')
  }),
  persistent_roles: module('Roles', 'Persistent Roles', {
    enabled,
    role: r('Role to restore', 'role')
  }),
  auto_nicks: module('Moderation', 'Auto Nicks', {
    enabled,
    format: t('Nickname template', '{user.username}', 100)
  }),
  security_general: module('Security','General', {
    quarantineRole:r('Quarantine role','role'),
    mainUserRole:r('Main user role','role'), mainBotRole:r('Main bot role','role'),
    moderatorRoles:many('Moderator roles','roles'),
    joinRolesEnabled:b('Assign additional roles on admission'),
    joinRoles:many('Additional user roles','roles'), botJoinRoles:many('Additional bot roles','roles'),
    joinDelay:n('Role assignment delay',0,0,86400),
    reviewChannel:r('Private security review channel')
  },'Configure shared security resources. Main roles and on-join roles are assigned only after admission.'),
  security_permits: module('Security','Security permits',{
    trustedUsers:t('Trusted member IDs (comma separated)','',2000)
  },'Only the actual server owner can grant or revoke Security dashboard access; recipients must retain Manage Roles.'),
  join_gate: module('Security','Join Gate',{
    enabled, dmPunished:b('DM members when punished',true),
    ...Object.fromEntries(gateRules.flatMap(([key,label,description])=>[
      [key+'Enabled',{...b('Enable '+label.toLowerCase()),description}],
      [key+'Action',s('Trigger action','log',gateActions)],
      [key+'Timeout',n('Timeout duration',600,1,2419200)]
    ])),
    minimumAge:n('Minimum account age',604800,5,315360000),
    showMinimumAge:b('Include minimum age in member DM',true),
    usernamePostJoin:b('Also check username changes after joining',true),
    strictWords:t('Strict words','',4000),wildcardWords:t('Wildcard words','',4000)
  },'Inspect new accounts using independent rules. A log action holds access until a moderator reviews it.'),
  anti_nuke: module('Security', 'Anti-Nuke & Quarantine', {
    enabled, responsePolicy:b('Nexus response policy',true),
    detectPrunes:b('Detect member prunes'), guardVanity:b('Protect server vanity URL',true),
    autoQuarantine:{...b('Auto quarantine',true),description:'Apply quarantine and targeted permission repair when limits or strict rules trigger. Off means alerts only.'}, strictMode:b('Strict mode'),
    strictMemberRole:b('Strict member role addition',true), monitorPublicRoles:b('Monitor public roles',true),
    monitorChannelPermissions:b('Monitor channel permissions',true),
    ...Object.fromEntries(nukeFilters.flatMap(([k,label,minute,hour,heat,on])=>[
      [k+'Enabled',b('Monitor '+label.toLowerCase(),on)],
      [k+'Minute',n('Minute limit',minute,1,100)],
      [k+'Hour',n('Hour limit',hour,1,500)],
      [k+'Heat',n('Heat per action (%)',heat,0,100)]
    ])),
    channel: r('Security alert channel (legacy)'),
    threshold: n('Sensitive audit actions per detection window', 5, 2, 100),
    windowSeconds: n('Detection window (seconds)', 60, 10, 600),
    trustedRoles: many('Additional trusted roles', 'roles'),
    trustedUsers: t('Quarantine whitelist', '', 2000),
    action: s('Threshold response', 'alert', ['alert', 'quarantine']),
    quarantineRole: r('Quarantine role', 'role'),
    trustedRole: r('Exempt trusted role', 'role')
  }),
  emergency: module(
    'Security',
    'Emergency Lockdown',
    {
      enabled,
      channels: many('Text / announcement channels to lock', 'channels'),
      autoRaid: b('Lock selected channels on join wave')
    },
    'Owner-only emergency locks. Restores only the prior @everyone Send Messages setting; explicit role allows are not altered.'
  ),
  counting: module('Server Engagement', 'Counting', {
    enabled,
    channel: r('Counting channel'),
    start: n('Starting number', 1, 0, 1000000),
    alternate: b('Require different consecutive users', true),
    resetOnError: b('Reset on wrong number')
  }),
  anti_raid: module('Security', 'Anti-Raid & Lockdowns', {
    enabled, gateSplit:b('Join Gate split migration',true), responsePolicy:b('Nexus response policy',true),
    joinsPerMinute:n('Joins per minute',10,3,100), youngAgeDays:n('Young account age (days)',7,1,90),
    youngRatio:n('Young account ratio (%)',60,0,100), responseMinutes:n('Response duration (minutes)',10,5,120),
    respondAutomatically:b('Respond automatically'), pauseInvites:b('Pause invites'), forceVerification:b('Force verification'),
    kickYoung:b('Kick young accounts'), pauseCrediting:b('Pause invite crediting',true),
    minAge: n('Minimum account age in days', 7, 0, 3650),
    defaultAvatar: b('Check default avatars'),
    waveThreshold: n('Join wave count (0 off)', 8, 0, 100),
    waveWindow: n('Join wave window seconds', 30, 5, 120),
    waveAction: s('Join wave response', 'alert', ['alert', 'timeout', 'quarantine']),
    waveHold: n('Keep raid response active seconds', 60, 0, 3600),
    timeout: n('Raid timeout seconds', 600, 1, 2419200),
    quarantineRole: r('Raid quarantine role', 'role'),
    exemptRoles: many('Trusted roles', 'roles'),
    action: s('Action', 'alert', ['alert', 'timeout', 'kick', 'quarantine']),
    channel: r('Alert channel')
  }),
  verification: module('Security', 'Verification System', {
    enabled,
    quarantineOnJoin:b('Assign quarantine role while verifying',true),
    replaceRoles:b('Set admission roles instead of adding them'),
    targets:s('Verification targets','suspicious',['suspicious','all']),
    failAction:s('Fail action','keep_unverified',['keep_unverified','kick','ban']),
    mode:s('Verification mode','dm_captcha',['dm_captcha']),
    helpfulNotes:b('Display helpful notes alongside CAPTCHA',true),
    duration:n('Verification duration',300,30,1800),
    channel:r('Private verification status channel'),
    captchaHeight:n('CAPTCHA height',100,80,300),
    captchaWidth:n('CAPTCHA width',300,180,700),
    fontSize:n('CAPTCHA font size',40,20,70),
    fontColor:t('Font HEX','#F0F6FF',7),
    answerLength:n('CAPTCHA answer length',6,4,8),
    alphabet:s('CAPTCHA characters','AZ',['AZ','AZ09']),
    traceDecoy:b('Colored trace across the characters',true),
    characterDecoy:b('Mixed decoy characters below each answer',false),
    scatterDecoy:b('Small scattered decoy characters',true),
    decoyColor:t('Decoy HEX','#6B86A6',7),
    role: r('Verified role (legacy)', 'role'),
    pendingRole: r('Optional unverified role', 'role'),
    minAge: n('Minimum account age in days (0 off)', 0, 0, 3650),
    challengeMinutes: n('Challenge expiry / retry lock minutes', 5, 1, 30),
    maxAttempts: n('Maximum attempts per challenge', 5, 1, 10),
    challenge: b('Require short arithmetic challenge'),
    message: t('Challenge instructions', 'Solve the sum using /verify answer.', 200)
  }),
  automod: module('Moderation', 'Content Filters', {
    enabled,
    blacklist: t('Blocked words (comma separated)', '', 1000),
    maxMentions: n('Maximum mentions', 5, 0, 100),
    maxLength: n('Maximum characters', 2000, 1, 2000),
    blockInvites: b('Block invite links'),
    action: s('Action', 'delete', ['delete', 'timeout']),
    timeout: n('Timeout seconds', 60, 1, 2419200),
    channel: r('Log channel')
  }),
  automod_next: module('Moderation','AutoMod',autoModFields,'Configure the NEXUS heat engine, content filters, thresholds and exemptions.'),
  heat_system: module('Moderation', 'Heat System', {
    enabled,
    threshold: n('Heat percentage required for one warning', 100, 10, 1000),
    decay: n('Heat percentage cooled per minute (0 means no cooling)', 20, 0, 1000),
    points: n('Warning points per threshold crossing', 1, 1, 100),
    deleteMessage: b('Delete offending messages even below threshold', true),
    exemptRoles: many('Heat exempt roles', 'roles'),
    exemptChannels: many('Heat exempt channels', 'channels'),
    channel: r('Heat incident log channel'),
    lengthHeat: n('Excess length heat %', 20, 0, 1000),
    mentionsHeat: n('Mass mentions heat %', 70, 0, 1000),
    inviteHeat: n('Invite advertisement heat %', 100, 0, 1000),
    blacklistHeat: n('Blocked word heat %', 45, 0, 1000),
    linkHeat: n('Blocked link / domain heat %', 70, 0, 1000),
    floodHeat: n('Message flood heat %', 35, 0, 1000),
    duplicateHeat: n('Duplicate message heat %', 45, 0, 1000),
    capsHeat: n('Excessive capitals heat %', 20, 0, 1000),
    emojiHeat: n('Emoji spam heat %', 20, 0, 1000),
    customHeat: n('Custom rule match heat %', 50, 0, 1000)
  }, 'Uses enabled content, adaptive and custom rules. Heat cools over time. One warning is created for each threshold crossing; configured warning actions then apply. When enabled, heat replaces those filters’ immediate punishments.'),
  invite_tracker: module('Moderation', 'Invite Tracker', {
    enabled,
    channel: r('Legacy join / leave channel'),
    joinEnabled:b('Join messages'),leaveEnabled:b('Leave messages'),
    joinChannel:r('Join message channel'),leaveChannel:r('Leave message channel'),
    joinEmoji:t('Join reaction emoji','',100),
    joinMessages:{label:'Join templates',type:'invite_messages',default:inviteDefaults.join},
    leaveMessages:{label:'Leave templates',type:'invite_messages',default:inviteDefaults.leave},
    joinLabels:{label:'Join label messages',type:'invite_labels',default:[]},
    leaveLabels:{label:'Leave label messages',type:'invite_labels',default:[]},
    fakeAge:n('Fake delay',3,0,3650),excludeRejoins:b("Don't count rejoins",true),
    roleBlacklist:many('Role blacklist','roles'),
    inviteBlacklist:{label:'Invite blacklist',type:'invite_ids',default:[]},
    hiddenLeaderboard:{label:'Hidden from leaderboard',type:'invite_ids',default:[]},
    inviteLogChannel:r('Invite log channel'),logInviteCreate:b('Invite created'),logInviteDelete:b('Invite deleted'),
    retentionDays:n('Legacy history retention',90,1,365)
  }, 'Tracks observed invite changes and membership history.'),
  permits: module('Security', 'Permits, Rescue Key & Appeals', {
    enabled,
    reportEnabled: b('Member reports'),
    appealEnabled: b('Case appeals'),
    channel: r('Private staff notification channel')
  }),
  honeypot: module('Security', 'Honeypot', {
    enabled,
    channel: r('Trap channel'),
    singleTrap: b('Single trap configuration'),
    warningMessage: m('Trap warning', '**Do not post here.** This channel catches compromised accounts. Posting here may result in moderation action.\n\nAccounts caught at last update: {honeypot.count}'),
    action: s('Action', 'softban', ['alert','warn','timeout','kick','ban','softban']),
    timeout: n('Timeout duration', 600, 1, 2419200),
    warnDM: b('Warn member by DM', true),
    dmMessage: t('Direct message', 'Your account triggered the trap channel in {server.name}. Please secure your account and contact staff.'),
    ignoreBots: b('Ignore bots', true),
    exemptRoles: many('Exempt roles','roles'),
    log: r('Log channel')
  }),
  logs: module('Moderation', 'Logs', {
    enabled,
    routing: { label:'Category and event routing',type:'log_routing',default:{version:2,categories:{},events:{}} },
    channel: r('Default global log channel'),
    deliveryMode: s('Send through','bot',['bot','webhook','custom_webhook','route']),
    customWebhooks:{label:'Custom webhook destinations',type:'log_webhooks',default:{}},
    specificChannels:{label:'Specific channels',type:'log_specific',default:[]},
    ignoredRoles:many('Ignored roles','roles'),
    showFormerRoles:b('Show former roles',true),
    showIds:b('Show IDs',true),
    moderationLogChannel:r('Moderation log channel'),
    moderationLogActions:{label:'Moderation actions',type:'log_actions',default:['ban','kick','mute','timeout','softban','unban','unmute','untimeout','note']},
    economy: b('Economy and shop transactions'),
    joins: b('Member joins', true),
    leaves: b('Member leaves', true),
    messages: b('Message edits/deletes'),
    messageContent: b('Show actual message contents in private log channels'),
    retainMessageSnapshots: b('Keep message evidence for one day (private moderation logs)', true),
    commandResponseLogs: b('Log messages sent using commands',true),
    customDefault: b('Customize default log messages'),
    defaultMessage: m('Default log template', '{event.title}\n{event.description}\n{event.details}'),
    roles: b('Role changes'),
    channels: b('Channel changes'),
    voice: b('Voice changes'),
    nicknames: b('Nickname changes'),
    server: b('Server settings changes'),
    emoji: b('Emoji changes'),
    stickers: b('Sticker changes'),
    permissions: b('Permission updates'),
    exemptChannels: many('Exclude channels', 'channels'),
    retentionDays: n('Store event metadata days', 1, 1, 1),
    ...Object.fromEntries(
      [
        'joins',
        'leaves',
        'messages',
        'roles',
        'channels',
        'voice',
        'nicknames',
        'server',
        'emoji',
        'stickers',
        'permissions'
      ].map((k) => [k + 'Channel', r(k.charAt(0).toUpperCase() + k.slice(1) + ' log channel override')])
    )
  }),
  auto_delete: module('Moderation', 'Auto Delete & Auto Purge', {
    enabled,
    channel: r('Target channel'),
    seconds: n('Delete after seconds', 60, 10, 86400)
  }),
  slowmode: module('Moderation', 'Slowmode', {
    enabled,
    channel: r('Channel'),
    seconds: n('Slowmode seconds', 5, 0, 21600)
  }),
  subscriptions: module(
    'Social Feeds',
    'Subscriptions',
    { enabled },
    'Independent YouTube, Twitch, Reddit and owner-allowlisted RSS subscriptions.'
  ),
  youtube: module('Social Feeds', 'YouTube', {
    enabled,
    creator: t('YouTube channel ID', '', 40),
    channel: r('Notification channel'),
    message: m('Notification', 'New video: {title} — {url}')
  }),
  twitch: module('Social Feeds', 'Twitch', {
    enabled,
    creator: t('Twitch login', '', 40),
    channel: r('Notification channel'),
    message: m('Notification', '{creator.name} is live: {url}')
  }),
  custom_guard: module(
    'Moderation',
    'Custom Protection Rules',
    { enabled, channel: r('Security log channel') },
    'Independent safe regex or text rules with per-rule action, timeout and exemptions.'
  ),
  advanced_guard: module('Moderation', 'Adaptive Protection', {
    enabled,
    channel: r('Security log'),
    exemptRoles: many('Trusted roles', 'roles'),
    exemptChannels: many('Exempt channels', 'channels'),
    window: n('Flood window seconds', 10, 2, 60),
    flood: n('Messages within window (0 off)', 6, 0, 50),
    duplicates: n('Identical messages (0 off)', 3, 0, 20),
    caps: n('Uppercase percentage (0 off)', 80, 0, 100),
    emoji: n('Maximum emoji (0 off)', 12, 0, 100),
    blockLinks: b('Block all web links'),
    blockedDomains: t('Blocked domains, comma separated', '', 1000),
    action: s('Response', 'delete', ['delete', 'timeout', 'alert']),
    timeout: n('Timeout seconds', 60, 1, 2419200)
  }),
  moderation_plus: module('Moderation', 'Moderation Settings', {
    enabled,
    configured: b('Moderation configuration active'),
    deleteCommand: b('Delete moderator command message',true),
    respondReason: b('Respond with the reason',true),
    sendBeforeBan: b('Send reason before ban'),
    dmBan: s('Ban DM','none',['none','reason','notice']),
    dmKick: s('Kick DM','none',['none','reason','notice']),
    dmMute: s('Mute DM','none',['none','reason','notice']),
    dmTimeout: s('Timeout DM','none',['none','reason','notice']),
    dmWarn: s('Warn DM','reason',['none','reason','notice']),
    dmSoftban: s('Softban DM','none',['none','reason','notice']),
    administratorRoles: many('Administrators','roles'),
    ignoredRoles: many('Ignored roles','roles'),
    mutedRole: r('Muted role','role'),
    moderatorRoles: many('Moderator roles', 'roles'),
    immuneRoles: many('Immune roles', 'roles'),
    immuneUsers: t('Immune user IDs (comma-separated)', '', 1000),
    ignoredChannels: many('Ignored channels', 'channels'),
    imageOnly: many('Image-only channels', 'channels'),
    appeal: t('Appeal instructions', 'Contact server staff.', 500)
  }),
  warning_points: module('Moderation', 'Warning Points', {
    enabled,
    defaultPoints: n('Default points', 1, 1, 100),
    expireDays: n('Warning expiry days (0 never)', 0, 0, 365),
    dm: b('DM warning details', true),
    message: m('Warning message', 'Warning #{case_id} · {reason} · {points} active points')
  }),
  mod_policy: module('Moderation', 'Punishment Policy', {
    enabled,
    evidenceDays: n('Evidence retention days (0 off)', 90, 0, 365),
    dm: b('Notify users privately', true),
    notice: m('Punishment notification', 'Case {case_id}: {reason}'),
    log: r('Case log channel'),
    threshold: n('Warnings before escalation (0 off)', 3, 0, 15),
    timeout: n('Escalation timeout seconds', 600, 1, 2419200)
  }),
  engagement_plus: module('Server Engagement', 'Progression Plus', {
    enabled,
    roleMode: s('Role eligibility', 'except', ['except','only']),
    channelMode: s('Channel eligibility', 'except', ['except','only']),
    excludedRoles: many('XP roles', 'roles'),
    excludedChannels: many('XP channels', 'channels'),
    bonusRoles: many('Bonus XP roles', 'roles'),
    bonusChannels: many('Bonus XP channels', 'channels'),
    multiplier: n('Bonus XP percent', 150, 100, 500),
    voiceXP: n('Legacy XP per minute (0 disables)', 2, 0, 100),
    voiceEnabled: b('Earn voice XP', true),
    voiceMode: s('Voice progression mode','combined',['combined','separate']),
    voiceMin: n('Minimum voice XP per minute (-1 uses legacy amount)', -1, -1, 100),
    voiceMax: n('Maximum voice XP per minute (-1 uses legacy amount)', -1, -1, 100),
    voiceSkipMuted: b('Ignore muted members', true),
    voiceSkipDeaf: b('Ignore deafened members', true),
    voiceSkipAfk: b('Ignore AFK channel', true),
    voiceMinimum: n('Minimum active participants', 2, 1, 20),
    periodRankings: b('Track weekly and monthly XP rankings'),
    rewardRules: b('Enable additional level reward rules'),
    stackRewards: b('Stack reward roles', true),
    removeRewardsOnLevelDown: b('Remove reward roles on level down', true),
    prestigeLevel: n('Prestige eligibility level (0 off)', 0, 0, 1000),
    announcement: m('Level-up announcement', '{user.username} reached level {level}!')
  }),
  social: module('Utilities', 'Social & Puzzles', {
    enabled: b('Enabled', true),
    channels: many('Allowed text channels (empty means all)', 'channels'),
    cooldown: n('Social cooldown seconds', 15, 0, 3600),
    gameMinutes: n('Puzzle timeout minutes', 5, 1, 30),
    reputation: b('Allow reputation', true),
    requireOptIn: b('Require opt-in to friendly actions'),
    relationships: b('Enable consent-based community bonds')
  }),
  social_gifs: module('Utilities', 'Interaction GIFs', {
    interactions:{label:'Interaction GIFs',type:'social_gifs',default:gifDefaults()}
  },'Manage GIF pools for each friendly interaction.'),
  colours: module('Utilities','Colours',{
    enabled:b('Enable color roles'),
    anchor:r('Place color roles below','role'),
    palette:{label:'Color palette',type:'colour_palette',default:colourDefaults()},
    allowedRoles:many('Allowed roles','roles'),
    minLevel:n('Minimum level',0,0,1000)
  },'Let members select a permission-free color role from a curated palette.'),
  games: module('Utilities', 'Mini-Games', {
    enabled: b('Enable games', true),
    chance: b('Enable free chance simulations'),
    channelMode:s('Game channel access','all',['all','only']),
    gameChannels:many('Allowed game channels','channels'),
    disabledGames:{label:'Disabled games',type:'game_keys',default:[]},
    animeSeries:{label:'Anime series',type:'anime_series',default:[]}

  }),
  utility_plus: module(
    'Utilities',
    'External Lookups',
    {
      enabled,
      timezone: b('Time zone clock', true),
      weather: b('Open-Meteo weather'),
      dictionary: b('English dictionary'),
      github: b('GitHub public repository lookup'),
      steam: b('Steam public app lookup'),
      translate: b('Translation (sends requested or replied text to the configured external provider)')
    },
    'External lookups are opt-in. Public endpoints do not need credentials; provider limits apply. Optional translation API credentials are configured by the bot owner.'
  ),
  love: module('Utilities', 'LoveCalc', { enabled,scoreChange:s('Score change','never',['never','daily','weekly','monthly']),buttons:b('Buttons under result',true),theme:s('Background theme','rose',['rose','aurora','cosmic','sunset','midnight']),background:t('Background image','',2000) }),
  economy: module('Economy Engine', 'Master Settings & Currency', {
    wagersEnabled: b('Enable fictional Nexus Coin stakes', false),
    maxWager: n('Maximum stake per game', 1000, 1, 100000),
    enabled,
    currency: t('Currency name', 'Nexus Coins', 32),
    currencySymbol:t('Currency symbol','🪙',16),
    commandCoinsEnabled:b('Reward successful member commands',false),
    commandCoins:n('Nexus Coins per successful command',1,0,1000),
    commandCoinCooldown:n('Command reward cooldown (seconds)',300,60,86400),
    commandDailyCap:n('Daily command reward cap',20,0,100000),
    startingWallet: n('Starting wallet', 100, 0, 100000000),
    startingBank: n('Starting bank', 0, 0, 100000000),
    cap: n('Bank capacity', 1000000, 0, 100000000),
    walletCap: n('Wallet capacity', 1000000, 1, 100000000),
    chatCoinsEnabled: b('Reward eligible chat messages', true),
    chatCoins: n('Nexus Coins per eligible message', 2, 0, 1000),
    chatCoinCooldown: n('Chat coin cooldown (seconds)', 60, 30, 3600),
    chatDailyCap: n('Daily chat coin cap', 100, 0, 100000),
    chatExcludedChannels: many('Excluded chat channels','channels'),
    chatExcludedRoles: many('Excluded chat roles','roles'),
    voiceDailyCap: n('Daily voice coin cap', 120, 0, 100000),
    voiceCoinInterval: n('Voice reward interval seconds', 300, 60, 3600),
    voiceExcludedChannels: many('Excluded voice channels','channels'),
    voiceExcludedRoles: many('Excluded voice roles','roles'),
    chatCoinMinimum: n('Minimum message length', 8, 1, 1000),
    voiceCoinsEnabled: b('Reward active voice participation', true),
    voiceCoins: n('Nexus Coins per eligible voice interval', 2, 0, 1000),
    voiceCoinMinimum: n('Minimum human participants', 2, 1, 25),
    transfers: b('Enable transfers', true),
    leaderboard: b('Enable wealth rankings'),
    robEnabled: b('Enable fictional vault game'),
    robMax: n('Vault maximum reward (Nexus Coins)', 50, 1, 100000),
    robMin: n('Vault minimum reward', 1, 0, 100000),
    robSuccess: n('Vault success chance (%)', 50, 0, 100),
    robFine: n('Vault failure fine', 0, 0, 100000),
    robCooldown: n('Vault cooldown seconds', 3600, 60, 86400)
  }),
  earning: module('Economy Engine', 'Earning & Streaks', {
    workSuccess:n('Work success chance (%)',100,0,100),
    workFine:n('Work failure fine',0,0,100000),
    crimeEnabled: b('Enable fictional crime rewards', false),
    crimeCooldown: n('Fictional crime cooldown (seconds)', 3600, 60, 86400),
    crimeSuccess: n('Crime success chance (%)', 55, 0, 100),
    crimeMin: n('Crime minimum reward', 5, 0, 100000),
    crimeMax: n('Crime maximum reward', 30, 0, 100000),
    crimeFineMin: n('Crime minimum fine', 5, 0, 100000),
    crimeFineMax: n('Crime maximum fine', 20, 0, 100000),
    begEnabled: b('Enable begging rewards', true),
    begCooldown: n('Beg reward cooldown (seconds)',3600,60,86400),
    digEnabled: b('Enable digging rewards',true),
    digCooldown: n('Dig reward cooldown (seconds)',1800,60,86400),
    streakMilestone: n('Streak milestone days', 7, 2, 30),
    streakBonus: n('Streak milestone Nexus Coins', 25, 0, 5000),
    streakBoxes: b('Award rare loot box on milestone', true),
    ...Object.fromEntries(['daily','weekly','monthly'].map(a=>[a+'Amount',n(a[0].toUpperCase()+a.slice(1)+' reward amount',55,0,1000000)])),
    ...Object.fromEntries(
      ['work', 'daily', 'weekly', 'monthly'].flatMap((a) => [
        [
          a + 'Enabled',
          b(
            'Enable ' + a,
            ['work', 'daily', 'weekly', 'monthly'].includes(a)
          )
        ],
        [a + 'Min', n(a + ' minimum reward', 10, 0, 1000000)],
        [a + 'Max', n(a + ' maximum reward', 100, 0, 1000000)],
        [
          a + 'Cooldown',
          n(
            a + ' cooldown seconds',
            a === 'daily' ? 86400 : a === 'weekly' ? 604800 : a === 'monthly' ? 2592000 : 3600,
            1,
            2592000
          )
        ]
      ])
    )
  }),
  shop: module('Economy Engine', 'Shop & Role Picker Builder', {
    enabled
  })
};

export const defaults = (k) =>
  Object.fromEntries(
    Object.entries(registry[k]?.fields ?? {}).map(([key, f]) => [key, structuredClone(f.default)])
  );

export const navigation = {
  General: ['Main', 'Notifications', 'Settings', 'Dashboard Access', 'Members', 'Channels', 'Slash Commands', 'Context Menus'],
  Customization: ['Custom Profile', 'Image Library'],
  'Welcome & Goodbye': ['Welcome', 'Leave', 'Ban announcements', 'Boost announcements', 'Role Reward Announcement'],
  Messaging: ['Message Builder', 'Templates', 'Actions', 'Auto Responders', 'Auto Threads', 'Sticky Messages'],
  'Community Support': ['Ticketing', 'Giveaways', 'Forms', 'Server Calendar', 'Polls', 'Suggestions'],
  'Server Engagement': ['Leveling', 'Server Leaderboard', 'Stats', 'Statistics Channels', 'Counting', 'Temporary Voice', 'Voice Text Linking', 'Starboard', 'Birthdays'],
  Roles: ['Auto Roles', 'Reaction Roles', 'Temporary Roles', 'Persistent Roles', 'Server Tag Rewards', 'Factions'],
  Moderation: ['Auto Nicks', 'Invite Tracker', 'Auto Mod', 'Moderation', 'Reason Presets', 'Moderation Cases', 'Warnings', 'Logs'],
  Security: ['Security General', 'Honeypot', 'Verification', 'Raid Protection', 'Anti-Nuke', 'Lockdown', 'Join Gate', 'Backups & Restore','New Backup'],
  Logging: ['Audit Logs'],
  'Social Feeds': ['Subscriptions', 'YouTube', 'Twitch', 'Artist Release', 'Reddit'],
  'Economy Engine': ['Master Settings & Currency', 'Earning & Streaks', 'Shop & Role Picker Builder', 'Member Economy & Logs'],
  Utilities: [ 'LoveCalc', 'Social & Puzzles', 'Colours', 'Mini-Games', 'External Lookups', 'Misc']
};
