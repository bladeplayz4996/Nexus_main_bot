// Shared, deny-by-default privilege catalogue. UI labels are not trusted input.
// Actual guild ownership is separate from the Administrator permission.
export const ownerOnly = new Set(['Dashboard Access', 'Audit Logs', 'Critical Security', 'Recovery & Permits', 'Backups & Restore', 'Security Permits']);
export const nativeOnly = new Set([...ownerOnly, 'Custom Profile', 'Audit Cleanup', 'Security Settings']);
export const scopes = {
  'Settings': ['settings'],
  'Welcome': ['join', 'welcome_dm', 'welcome_image', 'role_trigger_auto', 'role_reward'],
  'Leave': ['leave'], 'Ban announcements': ['ban'], 'Boost announcements': ['boost'],
  'Message Builder': ['calendar'], 'Actions': ['actions'], 'Auto Responders': ['autoresponders'],
  'Auto Threads': ['autothreads'], 'Sticky Messages': ['sticky'], 'Ticketing': ['tickets'],
  'Giveaways': ['giveaways'], 'Forms': ['forms'], 'Polls': ['polls'], 'Suggestions': ['suggestions'],
  'Slash Commands': [], 'Context Menus': ['context_menu'],
  'Leveling': ['levels', 'rank_card', 'engagement_plus'], 'Counting': ['counting'], 'Stats': ['analytics'],
  'Temporary Voice': ['temporary_voice'], 'Statistics Channels': ['statistics_channels'], 'Starboard': ['starboard'],
  'Birthdays': ['birthdays'], 'Voice Text Linking': ['voice_text'], 'Invite Tracker': ['invite_tracker'],
  'Reaction Roles': ['reaction_roles'], 'Temporary Roles': ['temporary_roles'], 'Persistent Roles': ['persistent_roles'], 'Server Tag Rewards': ['server_tag'],
  'Factions': ['factions'], 'Moderation': ['moderation_plus', 'mod_policy', 'warning_points', 'auto_nicks', 'auto_delete', 'slowmode'],
  'Protection & Verification': ['automod_next', 'heat_system', 'automod', 'advanced_guard', 'custom_guard'],
  'Security Settings': ['security_general','auto_roles','join_gate','verification','honeypot','anti_raid','anti_nuke','emergency'], 'Security Permits':['security_permits'],
  'Critical Security': [], 'Recovery & Permits': ['permits'],
  'Logs': ['logs'], 'Subscriptions': ['subscriptions'], 'YouTube': ['youtube'], 'Twitch': ['twitch'],
  'LoveCalc': ['love'], 'Social & Puzzles': ['social','social_gifs'], 'Colours':['colours'], 'External Lookups': ['utility_plus'], 'Mini-Games': ['games'],
  'Master Settings & Currency': ['economy'], 'Earning & Streaks': ['earning'], 
  'Shop & Role Picker Builder': ['shop'], 'Member Economy & Logs': [],
  'Templates': [], 'Image Library': [], 'Misc': [],
  'Dashboard Access': [], 'Custom Profile': ['profile'], 'Audit Logs': [], 'Audit Cleanup': [], 'Backups & Restore': []
};
export const grantableScopes = Object.keys(scopes).filter(s => !nativeOnly.has(s));
export const managerScopes = [
  'Welcome', 'Leave', 'Boost announcements', 'Auto Responders', 'Auto Threads', 'Sticky Messages',
  'Giveaways', 'Forms', 'Polls', 'Suggestions', 'Leveling', 'Counting', 'Stats',
  'Temporary Voice', 'Statistics Channels', 'Starboard', 'Birthdays', 'Voice Text Linking', 'Invite Tracker',
  'Reaction Roles', 'Temporary Roles', 'Persistent Roles', 'Server Tag Rewards', 'Factions', 'Subscriptions', 'YouTube', 'Twitch',
  'LoveCalc', 'Misc', 'Social & Puzzles', 'External Lookups', 'Mini-Games', 'Message Builder',
  'Image Library'
];
const pageAliases = { 'New Backup':'Backups & Restore', 'Security General':'Security Settings', 'Members':'Settings','Channels':'Settings','Role Directory':'Settings', 'Auto Roles': 'Welcome', 'Role Reward Announcement':'Welcome', 'Server Calendar': 'Message Builder', 'Server Leaderboard':'Leveling', 'Auto Nicks':'Moderation', 'Warnings':'Moderation', 'Moderation Cases':'Moderation', 'Reason Presets':'Moderation', 'Honeypot':'Security Settings', 'Auto Mod':'Protection & Verification', 'Verification':'Security Settings', 'Raid Protection':'Security Settings', 'Join Gate':'Security Settings', 'Anti-Nuke':'Security Settings', 'Lockdown':'Security Settings', 'Permits':'Recovery & Permits',  'Artist Release':'Subscriptions', 'Reddit':'Subscriptions' };
export function pageScope(page) { return pageAliases[page] ?? page; }
export function canAccess(access, scope) {
  if (!access || !scope || scope === 'Command Triggers') return false;
  if (ownerOnly.has(scope)) return access.owner === true;
  if(scope==='Security Settings')return access.owner===true||access.security===true;
  if (access.admin === true) return true;
  if (scope === 'Main' || scope === 'Notifications' || scope === 'shared-read') return access.admitted === true;
  return !nativeOnly.has(scope) && (access.scopes ?? []).includes(scope);
}
export function canAccessPage(access, page) {
  return canAccess(access, pageScope(page));
}
export function allowedNavigation(navigation, access) {
  return Object.fromEntries(Object.entries(navigation ?? {}).map(([group, pages]) =>
    [group, pages.filter(page => canAccessPage(access, page))]).filter(([, pages]) => pages.length));
}
export function configScope(key) {
  return Object.keys(scopes).find(scope => scopes[scope].includes(key)) ?? null;
}
export const collectionScopes = {
  auto_nick_panels: 'Moderation', log_rules: 'Logs', feed_subscriptions: 'Subscriptions', warning_presets: 'Moderation', reason_presets: 'Moderation',
  warning_thresholds: 'Moderation', invite_labels: 'Invite Tracker', honeypots: 'Security Settings',
  action_rules: 'Actions', auto_responder_panels:'Auto Responders',auto_thread_panels:'Auto Threads',sticky_panels:'Sticky Messages', temporary_voice_panels:'Temporary Voice', starboard_panels:'Starboard', static_counters: 'Statistics Channels', level_rewards: 'Leveling', voice_level_rewards:'Leveling',
  guard_rules: 'Protection & Verification', 
  ticket_panels: 'Ticketing', role_panels: 'Reaction Roles', temporary_role_panels:'Temporary Roles', persistent_role_panels:'Persistent Roles',
  forms: 'Forms', calendar_panels:'Message Builder', giveaway_panels:'Giveaways', factions: 'Factions', templates: 'Templates', builder_messages: 'Message Builder',
  shop: 'Shop & Role Picker Builder', shop_categories: 'Shop & Role Picker Builder', schedules: 'Message Builder'
};
// A limited user can never use a generic endpoint to bypass a page's permission.
export function routeScope(method, path, body = {}) {
  const segments = path.split('/').filter(Boolean).map(x => decodeURIComponent(x));
  if (segments.some(x => x.includes('/') || x.includes('\\'))) return null;
  const [root, id] = segments;
  if (root === 'audit' && ['cleanup','retention'].includes(id)) return 'Audit Cleanup';
  if (root === 'config') return id === 'history' ? 'Audit Logs' : configScope(id);
  if (root === 'social-feeds') return id==='youtube'?'YouTube':id==='twitch'?'Twitch':['reddit','artist','rss'].includes(id)?'Subscriptions':null;
  if (root === 'love-stats') return 'LoveCalc';
  if (root === 'collections') return Object.hasOwn(collectionScopes, id) ? collectionScopes[id] : null;
  if (root === 'cards' && id === 'preview') return ['welcome_image', 'welcome_dm', 'rank_card', 'leave', 'ban', 'boost', 'server_tag', 'role_reward'].includes(body?.module) ? configScope(body.module) : null;
  if (root === 'images') return 'Image Library';
  if (root === 'operations') return 'operation';
  if (root === 'resources' && id === 'members') return 'Settings';
  if (root === 'sync' || ['overview', 'week', 'resources', 'capabilities', 'access','announcement-status','inbox','owner-workflows'].includes(root)) return 'Main';
  const routes = {
    'security-overview':'Security Settings','raid-status':'Security Settings','raid-action':'Security Settings','lockdown-state':'Security Settings','lockdown-action':'Security Settings','lockdown-settlement':'Security Settings',
    'dashboard-access': 'Dashboard Access', 'bot-profile': 'Custom Profile', analytics: 'Stats',
    'birthday-setup':'Birthdays','social-gifs':'Social & Puzzles','colour-roles':'Colours','game-usage':'Mini-Games', counters: 'Statistics Channels', giveaways: 'Giveaways', honeypots: 'Security Settings', 'honeypot-status':'Security Settings',
    'blocklist-library': 'Protection & Verification', 'native-automod': 'Protection & Verification', 'automod-resources': 'Protection & Verification', heat: 'Protection & Verification', invites: 'Invite Tracker', 'warning-actions': 'Moderation',
    warnings: 'Moderation', 'feed-status': 'Subscriptions', 'log-test': 'Logs', 'log-preview': 'Logs', 'log-status': 'Logs',
    'event-logs': 'Logs', audit: 'Audit Logs', tickets: 'Ticketing', cases: 'Moderation', bans:'Moderation', evidence: 'Moderation',
    'ticket-panels': 'Ticketing', 'role-panels': 'Reaction Roles', reviews: 'Recovery & Permits',
    quarantine: 'Security Settings', backups: 'Backups & Restore', leaderboard: 'Leveling',
    'xp-adjust':'Leveling','xp-import':'Leveling', commands: 'Slash Commands', messages: 'Message Builder', schedule: 'Message Builder', economy: 'Member Economy & Logs'
  };
  return Object.hasOwn(routes, root) ? routes[root] : null;
}
