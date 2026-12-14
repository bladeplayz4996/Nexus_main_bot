import { canAccessPage } from '../../../shared/dashboard_access.js';
// Keep workspace navigation scoped to the signed-in user and validate every
// restored guild against the current authorized directory response.
export function restoredWorkspace(saved, guilds, navigation) {
  if (!saved || typeof saved !== 'object') return null;
  const guild = guilds.find((g) => g.id === saved.guildId && g.manageable);
  if (!guild) return null;
  const legacy = {
    'Protection & Verification': 'Auto Mod',
    'Moderation Settings': 'Moderation',
    'Punishment Policy': 'Moderation',
    'Permits, Rescue Key & Appeals': 'Security General',
    'Permits':'Security General',
    'Auto Delete & Auto Purge': 'Moderation',
    Slowmode: 'Moderation',
    'Anti-Nuke & Quarantine': 'Anti-Nuke',
    'Smart Backups & Restore': 'Backups & Restore',
    'Anti-Raid & Lockdowns': 'Raid Protection',
    'Emergency Lockdown': 'Lockdown',
    'Verification System': 'Verification',
    'Heat Automod & Filters': 'Auto Mod',
    'Adaptive Protection': 'Auto Mod',
    'Custom Protection Rules': 'Auto Mod',
  };
  const page = legacy[saved.page] ?? saved.page;
  return {
    guild,
    page: Object.values(navigation ?? {})
      .flat()
      .includes(page) && canAccessPage(guild.access, page)
      ? page
      : 'Main',
  };
}
