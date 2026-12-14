import { q } from './db.js';

export async function cooldown(g, scope, user, seconds, query = q) {
  if (!seconds) {
    return true;
  }
  const r = await query('cooldown.claim', [g, scope, user, seconds]);
  return !!r.rowCount;
}

export function durationText(ms) {
  let seconds = Math.max(1, Math.ceil(ms / 1000));
  const parts = [];
  for (const [unit, size] of [['day',86400],['hour',3600],['minute',60],['second',1]]) {
    const count = Math.floor(seconds / size);
    seconds %= size;
    if (count) parts.push(count + ' ' + unit + (count === 1 ? '' : 's'));
  }
  return parts.join(', ').replace(/, ([^,]+)$/, ' and $1');
}
export async function remainingCooldown(g, scope, user, query = q) {
  const r = (await query('cooldown.remaining', [g, scope, user])).rows[0];
  return Math.max(1000, new Date(r?.expires_at ?? Date.now()).getTime() - Date.now());
}
export async function cooldownMessage(g, scope, user, action, query = q) {
  const duration = durationText(await remainingCooldown(g,scope,user,query));
  const reward = ['daily','weekly','monthly'].includes(action);
  return reward ? "You've already claimed your " + action + " reward. Come back in " + duration + " to claim it again."
    : action === 'work' ? 'Your shift is finished. You can work again in ' + duration + '.'
    : 'You can use /' + action.replaceAll('.', ' ') + ' again in ' + duration + '.';
}
