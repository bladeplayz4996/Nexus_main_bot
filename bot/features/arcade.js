import {gameAllowed} from '../../shared/social_game_settings.js';
import {recordGameStart} from './minigames_extra.js';
import { systemEdit, systemResponse } from '../global_addons/response_style.js';
import { AppError, logError } from '../global_addons/error_logger.js';
import { randomInt, randomUUID } from 'node:crypto';
import { getDatabase, sqlTx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { requireThat, reply } from '../commands/common.js';

export const arcadeTypes = ['2048', 'snake', 'battleship', 'reaction'];

const pick = (a) => a[randomInt(a.length)];

const empty = (b) => b.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);

function spawn(b) {
  const free = empty(b);
  if (free.length) {
    b[pick(free)] = randomInt(10) === 0 ? 4 : 2;
  }
}

export function mergeLine(line) {
  const a = line.filter(Boolean),
    r = [];
  let score = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === a[i + 1]) {
      r.push(a[i] * 2);
      score += a[i] * 2;
      i++;
    } else {
      r.push(a[i]);
    }
  }
  while (r.length < 4) {
    r.push(0);
  }
  return { line: r, score };
}

export function slide(board, dir) {
  const b = board.slice();
  let score = 0;
  for (let p = 0; p < 4; p++) {
    const ids = Array.from({ length: 4 }, (_, i) =>
      dir === 'left'
        ? p * 4 + i
        : dir === 'right'
          ? p * 4 + 3 - i
          : dir === 'up'
            ? i * 4 + p
            : (3 - i) * 4 + p
    );
    const r = mergeLine(ids.map((i) => b[i]));
    ids.forEach((id, i) => (b[id] = r.line[i]));
    score += r.score;
  }
  return { board: b, score, changed: b.some((v, i) => v !== board[i]) };
}

export function newArcade(game) {
  if (game === '2048') {
    const board = Array(16).fill(0);
    spawn(board);
    spawn(board);
    return { game, board, score: 0, status: 'active' };
  }
  if (game === 'snake') {
    return {
      game,
      body: [40, 39, 38],
      direction: 'right',
      food: pick(Array.from({ length: 81 }, (_, i) => i).filter((i) => ![40, 39, 38].includes(i))),
      score: 0,
      status: 'active'
    };
  }
  if (game === 'battleship') {
    const ships = [];
    while (ships.length < 6) {
      const n = randomInt(25);
      if (!ships.includes(n)) {
        ships.push(n);
      }
    }
    return { game, ships, shots: [], score: 0, remaining: 14, status: 'active' };
  }
  return {
    game: 'reaction',
    ready: Date.now() + randomInt(2500, 7000),
    score: 0,
    status: 'active'
  };
}

export function arcadeMove(state, move, now = Date.now()) {
  const s = structuredClone(state);
  if (s.status !== 'active') {
    return s;
  }
  if (s.game === '2048') {
    if (!['left', 'right', 'up', 'down'].includes(move)) {
      return s;
    }
    const r = slide(s.board, move);
    if (!r.changed) {
      return s;
    }
    s.board = r.board;
    s.score += r.score;
    if (s.board.includes(2048)) {
      s.status = 'won';
      return s;
    }
    spawn(s.board);
    if (!['left', 'right', 'up', 'down'].some((d) => slide(s.board, d).changed)) {
      s.status = 'lost';
    }
  } else if (s.game === 'snake') {
    const delta = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[move];
    if (!delta) {
      return s;
    }
    const opposite = { left: 'right', right: 'left', up: 'down', down: 'up' };
    if (move === opposite[s.direction]) {
      return s;
    }
    const head = s.body[0],
      x = (head % 9) + delta[0],
      y = Math.floor(head / 9) + delta[1],
      n = y * 9 + x;
    const eats = n === s.food;
    if (x < 0 || x > 8 || y < 0 || y > 8 || s.body.slice(0, eats ? undefined : -1).includes(n)) {
      s.status = 'lost';
      return s;
    }
    s.body.unshift(n);
    s.direction = move;
    if (eats) {
      s.score++;
      const free = Array.from({ length: 81 }, (_, i) => i).filter((i) => !s.body.includes(i));
      if (!free.length || s.score >= 15) {
        s.status = 'won';
      } else {
        s.food = pick(free);
      }
    } else {
      s.body.pop();
    }
  } else if (s.game === 'battleship') {
    if (!/^\d{1,2}$/.test(move)) {
      return s;
    }
    const n = Number(move);
    if (n > 24 || n < 0 || s.shots.includes(n)) {
      return s;
    }
    s.shots.push(n);
    s.remaining--;
    s.score = s.shots.filter((x) => s.ships.includes(x)).length;
    if (s.score === s.ships.length) {
      s.status = 'won';
    } else if (s.remaining === 0) {
      s.status = 'lost';
    }
  } else if (move === 'tap') {
    if (now < s.ready) {
      s.status = 'lost';
      s.score = 0;
    } else {
      s.status = 'won';
      s.score = 100000 - Math.min(99999, now - s.ready);
      s.ms = now - s.ready;
    }
  }
  return s;
}

const dirs = ['up', 'left', 'down', 'right'];

const button = (id, move, label, disabled = false, style = 1, revision = 1) => ({
  type: 2,
  style,
  label,
  custom_id: 'nx:arc:' + id + ':' + move + ':' + revision,
  disabled
});

export function arcadePayload(id, s, revision = 1, now = Date.now()) {
  let content,
    components = [];
  if (s.game === '2048') {
    content =
      '**2048** · ' +
      s.score +
      ' points\n```\n' +
      Array.from({ length: 4 }, (_, i) =>
        s.board
          .slice(i * 4, i * 4 + 4)
          .map((v) => String(v || '·').padStart(5))
          .join('')
      ).join('\n') +
      '\n```';
  } else if (s.game === 'snake') {
    content =
      '**Snake** · food ' +
      s.score +
      '/15\n' +
      Array.from({ length: 9 }, (_, y) =>
        Array.from({ length: 9 }, (_, x) => {
          const n = y * 9 + x;
          return n === s.body[0] ? '🐍' : s.body.includes(n) ? '🟩' : n === s.food ? '🍎' : '⬛';
        }).join('')
      ).join('\n');
  } else if (s.game === 'battleship') {
    content = '**Battleship — solo fleet hunt** · hits ' + s.score + '/6 · shots ' + s.remaining;
    for (let y = 0; y < 5; y++) {
      components.push({
        type: 1,
        components: Array.from({ length: 5 }, (_, x) => {
          const n = y * 5 + x,
            shot = s.shots.includes(n);
          return button(
            id,
            String(n),
            shot ? (s.ships.includes(n) ? '💥' : '🌊') : String.fromCharCode(65 + x) + (y + 1),
            shot,
            shot ? (s.ships.includes(n) ? 4 : 2) : 1,
            revision
          );
        })
      });
    }
  } else {
    content =
      s.status === 'active'
        ? now >= s.ready
          ? '**GO! Tap now!**'
          : 'Wait for GO!'
        : s.status === 'won'
          ? 'Reaction time: ' + s.ms + ' ms (includes network latency)'
          : 'Too early!';
    components = [{ type: 1, components: [button(id, 'tap', 'Tap!', false, 1, revision)] }];
  }
  if (['2048', 'snake'].includes(s.game)) {
    components = [
      {
        type: 1,
        components: dirs.map((d, i) => button(id, d, ['↑', '←', '↓', '→'][i], false, 1, revision))
      }
    ];
  }
  if (s.status !== 'active') {
    components = [];
    content += '\n' + (s.status === 'won' ? '🏆 Round complete!' : 'Round ended.');
  }
  return systemResponse(
    { content, components },
    {
      title:
        '◆ ' +
        { 2048: '2048', snake: 'Snake', battleship: 'Battleship', reaction: 'Reaction challenge' }[
          s.game
        ],
      tone: s.status === 'won' ? 'success' : s.status === 'lost' ? 'error' : 'game'
    }
  );
}

export async function startArcade(i, game) {
  const c = await config(i.guildId, 'social');
  requireThat(gameAllowed(await config(i.guildId,'games'),game,i.channelId),'Games disabled in this channel');
  requireThat(arcadeTypes.includes(game), 'Unknown arcade');
  const id = randomUUID(),
    state = newArcade(game),
    now = Date.now();
  await getDatabase()
    .collection('arcade_sessions')
    .insertOne({
      guild_id: i.guildId,
      id,
      user_id: i.user.id,
      channel: i.channelId,
      state,
      revision: 1,
      expires: new Date(now + c.gameMinutes * 60000)
    });
  const msg = await i.editReply(systemEdit(arcadePayload(id, state)));
  await recordGameStart(i,game);
  if (msg?.id) {
    await getDatabase()
      .collection('arcade_sessions')
      .updateOne({ guild_id: i.guildId, id }, { $set: { message: msg.id } });
  }
  if (game === 'reaction') {
    setTimeout(async () => {
      try {
        const r = await getDatabase()
          .collection('arcade_sessions')
          .findOne({ guild_id: i.guildId, id, revision: 1, 'state.status': 'active' });
        if (r) {
          await i.editReply(systemEdit(arcadePayload(id, r.state, r.revision)));
        }
      } catch {}
    }, state.ready - now).unref();
  }
}

export async function arcadeInteraction(i) {
  await i.deferUpdate();
  try {
    const [, kind, id, move, rev] = i.customId.split(':'),
      c = await config(i.guildId, 'social');
    const next = await sqlTx(async (db, session) => {
      const col = db.collection('arcade_sessions'),
        filter = { guild_id: i.guildId, id, user_id: i.user.id },
        row = await col.findOne(filter, { session });
      requireThat(
        row &&
          row.expires > new Date() &&
          row.state.status === 'active' &&
          (!row.channel || row.channel === i.channelId) &&
          (!row.message || row.message === i.message.id),
        'Arcade round expired or belongs to someone else'
      );
      if (rev) {
        requireThat(
          Number(rev) === row.revision,
          'This move is outdated; use the current controls'
        );
      }
      const state = arcadeMove(row.state, move);
      requireThat(
        JSON.stringify(state) !== JSON.stringify(row.state),
        'That move is not available'
      );
      const result = await col.updateOne(
        { ...filter, revision: row.revision },
        { $set: { state }, $inc: { revision: 1 } },
        { session }
      );
      requireThat(result.modifiedCount, 'Round changed; retry');
      if (state.status !== 'active') {
        await db.collection('legendary_scores').updateOne(
          { guild_id: i.guildId, user_id: i.user.id, game: state.game },
          {
            $inc: { played: 1, wins: state.status === 'won' ? 1 : 0 },
            $max: { best: state.score }
          },
          { upsert: true, session }
        );
      }
      return { state, revision: row.revision + 1 };
    });
    await i.editReply(systemEdit(arcadePayload(id, next.state, next.revision)));
  } catch (e) {
    logError('arcade', e);
    await i
      .followUp(
        systemResponse(
          { content: e instanceof AppError ? e.message : 'Move failed. Please retry.', flags: 64 },
          { tone: 'error' }
        )
      )
      .catch(() => {});
  }
}
