// Presentation names only: keep stored module identifiers and authorization scopes stable.
const names = {
  'Economy Engine': 'Economy',
  Utilities: 'Miscellaneous',
  'Master Settings & Currency': 'Currency & Settings',
  'Earning & Streaks': 'Rewards & Cooldowns',
  'Shop & Role Picker Builder': 'Server Shop',
  'Member Economy & Logs': 'Balances & Transactions',
  'LoveCalc': 'Compatibility',
  'Ban announcements': 'Ban Messages',
  'Boost announcements': 'Boost Messages',
  'Leave': 'Farewell Messages',
  'Stats': 'Server Analytics',
  'Misc': 'Utility Directory',
  'Auto Responders': 'Auto Responses',
  'Auto Threads': 'Automatic Threads',
  'Auto Roles': 'Automatic Roles',
  'Server Engagement': 'Community Engagement',
  'Text XP': 'Message Experience',
  'HEX': 'Hex color',
  'imagePlacement': 'Card delivery',
  'requiredRoles': 'Required roles (any)',
  'ignoredRoles': 'Excluded roles',
  'cooldown': 'Cooldown (seconds)',
  'premium': 'Use default event layout',
  'attachment': 'Attachment below message',
  'embed': 'Inside the embed',
  'separate': 'Separate message',
  'classic': 'Standard embed',
  'components': 'Components'
};
export function displayLabel(value) {
  return names[value] ?? String(value ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
}
export function deploymentStatus(status) {
  return ({ pending: 'Saving… applying changes to Discord', applied: 'Changes saved successfully', failed: 'Settings stored, but Discord apply failed', superseded: 'Replaced by a newer configuration' })[status] ?? displayLabel(status);
}
export function groupFields(entries) {
  const groups = [
    ['Activation & delivery', /^(enabled|channel|dm|shared|skipBots|attachToWelcome|attachToDM|image|imagePlacement|role|botRole)$/],
    ['Message composition', /message|announcement|embed/i],
    ['Background & appearance', /^(imageId|background|foreground|secondaryColor|accent|template|overlay|transparent|cornerRadius)$/],
    ['Display name styling', /^nameStyle/],
    ['Member avatar', /^avatar|^showAvatar/],
    ['Typography & positioning', /^(title|subtitle|textX|textY|font|fontSize|alignment|shadow)$/],
    ['Progress indicator', /^(progress|track|bar)/],
    ['Access & exclusions', /roles?|channel|exempt|ignore|blacklist|required|immune/i],
    ['Timing & limits', /cooldown|duration|interval|time|seconds|minutes|days|limit|threshold|minimum|maximum|^min$|^max$/i]
  ];
  const buckets = new Map();
  for (const entry of entries) {
    const key = groups.find(([, regex]) => regex.test(entry[0]))?.[0] ?? 'Additional settings';
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(entry);
  }
  return [...groups.map(([name]) => name), 'Additional settings'].filter(name=>buckets.has(name)).map(name=>[name,buckets.get(name)]);
}
