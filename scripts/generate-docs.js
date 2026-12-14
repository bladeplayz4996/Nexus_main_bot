import { writeFileSync } from 'node:fs';
import { PermissionFlagsBits } from 'discord.js';
import { manifestCommands, categories } from '../bot/command_registry.js';
import { registry, navigation } from '../bot/global_addons/config_registry.js';
import { variables } from '../bot/global_addons/variable_parser.js';

const args = (o) =>
  o
    .map((x) =>
      x.type === 1 || x.type === 2
        ? x.name + ' ' + args(x.options ?? [])
        : (x.required ? '<' : '[') + x.name + (x.required ? '>' : ']')
    )
    .join(' ');

const perm = (n) =>
  Object.entries(PermissionFlagsBits)
    .filter(([, b]) => b !== 0n && (n & b) === b)
    .map(([k]) => k)
    .join(', ') || 'Any member';

const commandLines = [];

for (const c of manifestCommands) {
  const paths = (opts, base, description) =>
    opts.some((o) => [1, 2].includes(o.type))
      ? opts.flatMap((o) => paths(o.options ?? [], base + ' ' + o.name, o.description))
      : [{ syntax: base + (opts.length ? ' ' + args(opts) : ''), opts, description }];
  for (const p of paths(c.options, '/' + c.name, c.description)) {
    commandLines.push({
      category: c.category,
      desc: p.description,
      permission: perm(c.childPermissions?.[p.syntax.split(' ')[1]] ?? c.permission),
      ...p
    });
  }
}

let commands =
  '# NEXUS command directory\n\nGenerated directly from the runtime manifest. ' +
  manifestCommands.length +
  ' top-level slash commands; ' +
  commandLines.length +
  (' invocations including nested subcommands. Angle brackets indicate required ' +
    'arguments; square brackets optional. All use the per-server default cooldown (3 ' +
    'seconds unless configured), with command manager overrides, and feature action ' +
    'cooldowns. /server manage requires Moderate Members for history/notes, Ban ' +
    'Members for tempban, Manage Nicknames for nickname, and Manage Messages for ' +
    'purge. Support tickets and giveaways are managed through authorized commands, dashboard and panels. /server rescue requires guild owner where applicable.\n\n' +
    'Canonical commands: /balance, /bank richlist, /rank, /leaderboard, /coinflip play. ' +
    'Basic text commands: configured prefix or bot mention + help, ping, serverinfo.\n');

for (const category of Object.keys(categories)) {
  commands += '\n## ' + category + '\n\n';
  if (category === 'Leveling') {
    commands += 'Presentation: /rank returns only its PNG attachment (existing custom card settings retained). /leaderboard shows the all-time top-ten image; /rankings weekly and /rankings monthly show period highlight images. Period XP is separate from lifetime level. Existing configuration switches apply.\n\n';
  }
  for (const x of commandLines.filter((v) => v.category === category)) {
    commands +=
      '- **`' +
      x.syntax.trim() +
      '`** — ' +
      x.desc.replace(/[.!?]+$/, '') +
      '. Permission: ' +
      x.permission +
      '.' +
      (x.opts.length
        ? ' Arguments: ' +
          x.opts
            .map(
              (o) =>
                o.name +
                ' (' +
                o.description +
                (o.choices ? '; choices ' + o.choices.map((c) => c.value).join(', ') : '') +
                ')'
            )
            .join('; ') +
          '.'
        : '') +
      '\n';
  }
}

commands +=
  '\nExamples: `/riddle`, `/hangman`, `/arcade game:snake`, `/server manage tempban ' +
  'user:@Member minutes:30 reason:Repeated abuse`, `/fun content kind:dadjoke`.\n';

commands += '\n## Command names moved in version 8.0\n\nDiscord permits 100 slash-command roots per application. Where a root has nested commands, Discord requires a subcommand. Examples: /ban add, /lock channel, /warn add, /timeout add, /timeout mute, /timeout unmute, /timeout untimeout, /meme random, /coinflip play, /colour show. Less common entertainment actions use /fun (including wanted, mixname, rate, ship, kill, complaint, praise, quote, lovecalc and pickteam). Bank actions use /bank; old custom commands use /trigger custom, temporary roles use /role temporary and server tag refresh uses /info server-tag. Companion commands were retired in 11.0. No fishing or hunting entry point remains. Historical configurations continue to be retained.\n';
commands +=
  '\n## Discord context menus\n\n- **NEXUS User Profile** (user menu): private account ' +
  'summary; any member when enabled.\n- **NEXUS Save Bookmark** (message menu): ' +
  'private bookmark of accessible message; requires View Channel and Read Message ' +
  'History.\nBoth use the configurable server command cooldown and context-menu ' +
  'module controls.\n';

writeFileSync('COMMANDS.md', commands);

const rows = Object.entries(registry)
  .map(
    ([id, s]) =>
      '## ' +
      s.title +
      ' (`' +
      id +
      '`)\n\n' +
      s.description +
      '\n\n| Field | Type | Default |\n|---|---|---|\n' +
      Object.entries(s.fields)
        .map(
          ([k, f]) =>
            '| ' +
            f.label +
            ' (`' +
            k +
            '`) | ' +
            f.type +
            (f.type === 'number'
              ? ' [' + f.min + '–' + f.max + ']'
              : f.type === 'select'
                ? ' ' + f.choices.join(', ')
                : '') +
            ' | `' +
            JSON.stringify(f.default).replaceAll('|', '\\|') +
            '` |'
        )
        .join('\n')
  )
  .join('\n\n');

writeFileSync(
  'CONFIGURATION.md',
  '# Configuration\n\nSee INSTALLATION_GUIDE.md for environment variables. Set ' +
    'BOT_OWNER_IDS to comma-separated user snowflakes to enable global presence ' +
    'management. Configure Twitch provider only if used; YouTube uses public feeds. ' +
    'The dashboard validates revision and live guild resources on save. For ' +
    'multi-selects, search and select each item, or remove a chip; missing resources ' +
    'are labeled and require correction. Settings are cached for at most five seconds ' +
    'and invalidated after save. Discord role IDs are retained for prior configs, and ' +
    'rules use guild-local resource IDs.\n\n' +
    rows +
    '\n'
);

const desc = {
  user: 'Display username',
  'user.mention': 'Explicit user mention; permits only the current user to be notified. Classic embeds also get a visible message-content mention.',
  'user.username': 'Discord username',
  'user.id': 'Discord user snowflake',
  'user.avatar': 'Discord avatar URL',
  'user.display_name': 'Global display name',
  'user.created_at': 'Account creation ISO datetime',
  'server.name': 'Guild name',
  'server.id': 'Guild ID',
  'server.icon': 'Guild icon URL',
  'server.member_count': 'Guild member count',
  'server.member_count.ordinal': 'Guild member count with English ordinal suffix (1st, 2nd, 3rd, 11th)',
  'server.member_count_ordinal': 'Alias of server.member_count.ordinal',
  server_count: 'Connected guild count',
  user_count: 'Sum of guild member counts (not distinct users)',
  date: 'UTC date',
  time: 'UTC time',
  balance: 'Balance if explicitly supplied by a caller',
  case_id: 'Case number if explicitly supplied',
  level: 'Level when event supplies it',
  xp: 'XP when event supplies it'
};

writeFileSync(
  'VARIABLES.md',
  '# Template variables\n\nEvery variable is replaced as literal text, with no code ' +
    'execution. Unknown and unavailable context resolves to empty text. The default ' +
    'renderer disables unsolicited pings; an explicit `{user.mention}` in visible template text allows only that context user. Embed URL fields require a valid HTTP(S) URL after ' +
    'substitution. The builder inserts supported names, but not all variables are ' +
    'populated in every event. Presence has a separate, two-variable owner-only ' +
    'renderer.\n\n| Variable | Description / availability |\n|---|---|\n' +
    variables
      .map(
        (v) =>
          '| `{' +
          v +
          '}` | ' +
          (desc[v] ??
            'Context-specific ' +
              v.replaceAll('.', ' ') +
              '; populated only if handler supplies it') +
          ' |'
      )
      .join('\n') +
    '\n\nExample: Welcome {user.username} to {server.name}! Progress: {level} ({xp} XP).\n\nExample: `Welcome {user.mention}! You are our {server.member_count.ordinal} member.` Mass mentions and raw IDs are never enabled automatically.\n'
);

console.log(
  JSON.stringify({
    topLevel: manifestCommands.length,
    invocations: commandLines.length,
    modules: Object.keys(registry).length,
    fields: Object.values(registry).reduce((n, s) => n + Object.keys(s.fields).length, 0),
    navigation: Object.values(navigation).flat().length
  })
);
