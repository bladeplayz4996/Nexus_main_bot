import {saveBirthday} from './features/birthdays.js';
import {upgradeCommandSurface} from './commands/command_upgrade.js';
import { runStudioModule } from './features/owner_studio.js';
import { commandDescriptions, describeCommandOptions } from '../shared/command_descriptions.js';
import { upgradeCategories } from './commands/next_commands.js';
import { serverTagCommand } from './features/server_tag.js';
import { triggerCommand } from './features/command_triggers.js';
import { inviteCommand } from './features/invite_tracker.js';
import { legendaryRun, legendaryGroups } from './commands/legendary_cmds.js';
import { puzzleTypes } from './features/legendary_games.js';
import { arcadeTypes } from './features/arcade.js';
import platform from './commands/platform_cmds.js';
import mod from './commands/moderation_cmds.js';
import economy from './commands/economy_cmds.js';
import shop from './commands/shop_cmds.js';
import leveling from './commands/leveling_cmds.js';
import games from './commands/games_cmds.js';
import fun from './commands/fun_color_cmds.js';
import utility from './commands/utility_cmds.js';
import { communityCommands } from './features/community_feature.js';
import { messageCommands } from './features/messaging_events_feature.js';
import { verificationCommand } from './features/raid_verify_feature.js';
import { backupCommand } from './features/security_nuke_feature.js';
import { command, integer, reply } from './commands/common.js';
import { AppError } from './global_addons/error_logger.js';
import { q } from './global_addons/db.js';

const birthday = command(
  'birthday',
  'Save an opt-in birthday without year',
  [integer('month', 1, 12), integer('day', 1, 31)],
  async (i) => {
    const month = i.options.getInteger('month'),
      day = i.options.getInteger('day');
    await saveBirthday(i.guild,i.user.id,month,day);
    await reply(i, 'Birthday saved. No birth year stored.');
  },
  0n,
  'birthdays'
);

// Canonical member commands; legacy grouped handlers still own business logic.
const choices = (name, description, values) => ({
  type: 3, name, description, required: true, choices: values.map(value => ({ name: value, value }))
});
const grouped = (name, description, options, group, op, fixed = null) => {
  const c = command(name, description, options, i => {
    // Forward only the option lookup for fixed commands; preserve Discord interaction methods.
    const proxy = fixed ? new Proxy(i, { get(target, key) {
      if (key === 'options') return new Proxy(target.options, { get(opts, prop) {
        if (prop === 'getString') return n => n === 'game' ? fixed : opts.getString(n);
        const v = opts[prop]; return typeof v === 'function' ? v.bind(opts) : v;
      } });
      const v = target[key]; return typeof v === 'function' ? v.bind(target) : v;
    } }) : i;
    return legendaryRun(proxy, group, op);
  });
  c.legacyPath = 'nexus.' + group + '.' + op;
  if (name === 'hangman') c.previousCommand = 'game';
  return c;
};
const gamesExtra = [
  grouped('riddle', 'Solve a riddle with an interactive answer box and limited attempts', [], 'puzzle', 'play', 'riddle'),
  grouped('hangman', 'Guess letters to reveal the hidden word before your attempts run out', [], 'puzzle', 'play', 'hangman'),
  grouped('game', 'Choose a solo puzzle such as math, memory or the daily challenge', [choices('game','Select a puzzle',[...puzzleTypes.filter(x => !['trivia','wordguess','riddle','hangman'].includes(x))])], 'puzzle', 'play'),
  grouped('arcade', 'Play 2048, Snake, Battleship or a reaction challenge with interactive controls', [choices('game','Select an arcade game',arcadeTypes)], 'puzzle', 'arcade'),
  grouped('gamescores', 'View the top players and wins for a game in this server', [choices('game','Select a game leaderboard',[...puzzleTypes,...arcadeTypes,'rps'])], 'puzzle', 'scores')
];
const funValues = legendaryGroups.find(x => x.name === 'fun').options.find(x => x.name === 'content').options[0].choices.map(x => x.value).filter(x => !['joke','meme','roast','compliment','riddle'].includes(x));
const funExtra = grouped('fun', 'Discover a dad joke, pun, question, quote, fact or conversation starter', [choices('kind','Choose a kind of entertainment',funValues)], 'fun', 'content');
const removed = new Set(['bal','baltop','level','rankcard','levels','flip','bet','ticket','ticketclose','giveaway','settings','nexus','crime','fish','fishing','pet','pets','hunt','rob','rob-optin']);
const keep = list => list.filter(c => !removed.has(c.name));
export const categories = {
  Moderation: mod,
  Economy: keep([...economy, ...shop]),
  Leveling: keep(leveling),
  Games: [...keep(games), ...gamesExtra],
  Fun: [...fun, funExtra],
  Utilities: utility,
  Platform: [...keep(platform), command('studio','Open a message module published by the Nexus owner', [{type:3,name:'module',description:'Choose a published module',required:true,autocomplete:true},{type:3,name:'input',description:'Optional workflow input or member ID',required:false}], runStudioModule)],
  Messaging: [...keep(messageCommands), triggerCommand],
  Community: [...communityCommands, verificationCommand, backupCommand, birthday, inviteCommand, serverTagCommand]
};
const moved = upgradeCategories(categories, [ ...messageCommands ]);
const retiredXP=categories.Leveling.filter(c=>c.name!=='rank').map(c=>c.name);
categories.Leveling=categories.Leveling.filter(c=>c.name==='rank');
const retiredUpgrade=upgradeCommandSurface(categories);
export const retiredCommands = [...new Set([...removed, ...moved,...retiredXP,...retiredUpgrade,'rankings','addxp','removexp','resetxp','setlevel','xp','tag'])];

export const manifestCommands = Object.entries(categories).flatMap(([category, commands]) =>
  commands.map(c => {
    const description = ['reason','coin','leaderboard','add','meme','lookup','tools','announce','form','poll','server','manage','count','voice','suggest','backup','role','invite','emoji','sticker','social','bond'].includes(c.name)?c.description:commandDescriptions[c.name] ?? c.description;
    const options = describeCommandOptions(c.options,c.name);
    return { ...c, description, options, manifest: { ...c.manifest, description, options }, category };
  })
);
