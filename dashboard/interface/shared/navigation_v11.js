// Navigation labels and existing authorized route keys are deliberately distinct.
// The second and later routes are internal feature views, not sidebar entries.
export const navigationV11 = {
 General: [['Main','Main'],['Settings','Settings','Dashboard Access'],['Custom Profile','Custom Profile'],['Image Library','Image Library'],['Commands','Slash Commands','Context Menus']],
 Messaging: [['Announcement','Welcome','Leave','Ban announcements','Boost announcements','Role Reward Announcement'],['Message Builder','Message Builder'],['Templates','Templates'],['Actions','Actions'],['Auto Responder','Auto Responders'],['Auto Thread','Auto Threads'],['Sticky Message','Sticky Messages'],['Ticketing','Ticketing'],['Giveaway','Giveaways'],['Forms','Forms'],['Server Calendar','Server Calendar']],
 'Server Engagement': [['Levels','Leveling'],['Leaderboard','Server Leaderboard'],['Stats','Stats'],['Counting','Counting'],['Temporary Voice','Temporary Voice','Voice Text Linking'],['Statistics Channels','Statistics Channels'],['Starboard','Starboard'],['Birthdays','Birthdays'],['Social','Social & Puzzles'],['Colours','Colours'],['Minigames','Mini-Games']],
 Roles: [['Auto Roles','Auto Roles'],['Reaction Roles','Reaction Roles'],['Temporary Roles','Temporary Roles'],['Persistent Roles','Persistent Roles'],['Factions','Factions'],['Tag Role','Server Tag Rewards']],
 Moderation: [['Auto Nick','Auto Nicks'],['Invite Tracker','Invite Tracker'],['Auto Mod','Auto Mod'],['Moderation','Moderation','Reason Presets','Moderation Cases'],['Warnings','Warnings'],['Logs','Logs']],
 Security: [['General','Security General'],['Honeypot','Honeypot'],['Verification','Verification'],['Raid Protection','Raid Protection'],['Anti-Nuke','Anti-Nuke'],['Lockdown','Lockdown'],['Join Gate','Join Gate'],['Backup','Backups & Restore','New Backup']],
 Economy: [['Configuration','Master Settings & Currency','Earning & Streaks'],['Shop','Shop & Role Picker Builder'],['Transaction','Member Economy & Logs']],
 'Social Feeds': [['YouTube','YouTube'],['Twitch','Twitch'],['Artist Release','Artist Release'],['Reddit','Reddit']],
 Utilities: [['Lovecalc','LoveCalc'],['Misc','Misc','External Lookups','Polls','Suggestions','Subscriptions'],['Audit Logs','Audit Logs']]
};
export function visibleNavigation(routes) {
 const allowed = new Set(Object.values(routes??{}).flat());
 return Object.fromEntries(Object.entries(navigationV11).map(([group,entries])=>[group,entries.map(([label,...pages])=>({label,pages:pages.filter(p=>allowed.has(p))})).filter(e=>e.pages.length)]).filter(([,entries])=>entries.length));
}
