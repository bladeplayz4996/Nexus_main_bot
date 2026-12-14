import { emoji, funMedia } from '../../shared/emoji_registry.js';
import { systemEdit, richResponse } from '../global_addons/response_style.js';

export { richResponse };
import { AppError } from '../global_addons/error_logger.js';

export const string = (name, description, required = true) => ({
  type: 3,
  name,
  description,
  required,
  max_length: 2000
});

export const user = (name = 'user', required = true) => ({
  type: 6,
  name,
  description: 'Discord member',
  required
});

export const role = (name = 'role') => ({
  type: 8,
  name,
  description: 'Discord role',
  required: true
});

export const integer = (name, min = 1, max = 100000000, required = true) => ({
  type: 4,
  name,
  description: name.replaceAll('_', ' '),
  required,
  min_value: min,
  max_value: max
});

export function command(name, description, options, run, permission = 0n, module = null) {
  return {
    name,
    description,
    options,
    run,
    permission,
    module,
    manifest: {
      name,
      description,
      options,
      dm_permission: false,
      ...(permission ? { default_member_permissions: String(permission) } : {})
    }
  };
}

export const text = (i, n) => i.options.getString(n);

export const num = (i, n) => i.options.getInteger(n);

export const target = (i) => i.options.getUser('user') ?? i.user;

export const requireThat = (ok, message) => {
  if (!ok) {
    throw new AppError(message);
  }
};

export const reply = (i, message) => {
  const name = String(i.commandName ?? '')
    .replace(/[^a-z0-9_-]/gi, '')
    .slice(0, 32);
  let group = '';
  if (name === 'nexus' && i.options?.getSubcommandGroup) {
    try {
      group = i.options.getSubcommandGroup(false) ?? '';
    } catch {}
  }
  const fun =
      [
        'joke',
        'meme',
        'roast',
        'compliment',
        '8ball',
        'td',
        'fact',
        'rps',
        'trivia',
        'wordguess',
        'flip', 'fun', 'animal', 'image', 'interact', 'interect', 'xkcd', 'quote', 'praise', 'complaint', 'text', 'coinflip', 'dice', 'rate', 'mixname', 'ship'
      ].includes(name) || group === 'fun',
    game =
      ['tictactoe', 'connect4', 'rps', 'trivia', 'wordguess'].includes(name) || group === 'puzzle',
    mod =
      ['ban', 'kick', 'softban', 'unban', 'warn', 'timeout', 'purge', 'lock', 'unlock'].includes(
        name
      ) || group === 'manage';
  const display = (group || name).replaceAll('_', ' ').replaceAll('-', ' '),
    title = display
      ? (emoji(game?'game':fun?'fun':'info')+' ') +
        display.charAt(0).toUpperCase() +
        display.slice(1)
      : undefined;
  const payload = systemEdit(message, {
      title,
      tone: game ? 'game' : fun ? 'celebration' : mod ? 'success' : 'info'
    });
  return i.editReply(fun && !game ? funMedia(payload) : payload);
};
