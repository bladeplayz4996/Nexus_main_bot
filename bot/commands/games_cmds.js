import {
  startPuzzle,
  submitPuzzleText,
  makePuzzle,
  applyGuess
} from '../features/legendary_games.js';
import { systemResponse, systemEdit } from '../global_addons/response_style.js';
import { command, user, string, reply, text, target } from './common.js';
import { randomInt, randomUUID } from 'node:crypto';
import { q, tx } from '../global_addons/db.js';

const pick = (a) => a[randomInt(a.length)];

const buttons = (id, board, revision) =>
  Array.from({ length: 3 }, (_, r) => ({
    type: 1,
    components: board.slice(r * 3, r * 3 + 3).map((c, j) => ({
      type: 2,
      style: c === '.' ? 2 : c === 'X' ? 1 : 4,
      label: c === '.' ? '·' : c,
      custom_id: 'nx:ttt:' + id + ':' + (r * 3 + j) + (revision === undefined ? '' : ':' + revision),
      disabled: c !== '.'
    }))
  }));

const tttDisplay = (d) =>
  [0, 1, 2]
    .map((r) =>
      d.board
        .slice(r * 3, r * 3 + 3)
        .map((x) => (x === 'X' ? '❎' : x === 'O' ? '⭕' : '⬛'))
        .join(' ')
    )
    .join('\n');

const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];

const c4Display = (d) =>
  Array.from({ length: 6 }, (_, r) =>
    d.board
      .slice(r * 7, r * 7 + 7)
      .map((v) => (v === 'X' ? '🔴' : v === 'O' ? '🟡' : '⚫'))
      .join('')
  ).join('\n');

const c4Btns = (id, d) =>
  [0, 1].map((r) => ({
    type: 1,
    components: Array.from({ length: r === 0 ? 5 : 2 }, (_, j) => ({
      type: 2,
      style: 1,
      label: String(r * 5 + j + 1),
      custom_id: 'nx:c4:' + id + ':' + (r * 5 + j),
      disabled: d.board[r * 5 + j] !== '.'
    }))
  }));

function c4win(b, p) {
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 7; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, -1]
      ]) {
        if (
          x + dx * 3 < 7 &&
          y + dy * 3 >= 0 &&
          y + dy * 3 < 6 &&
          [0, 1, 2, 3].every((k) => b[(y + k * dy) * 7 + x + k * dx] === p)
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export async function c4Button(i) {
  const id = i.customId.split(':')[2],
    col = Number(i.customId.split(':')[3]);
  await i.deferUpdate();
  const result = await tx(async (query) => {
    const row = (await query('record.connect4.get', [i.guildId, id])).rows[0];
    if (!row || row.data.message !== i.message.id || row.data.expires < Date.now()) {
      return { error: 'Game expired' };
    }
    const d = row.data;
    if (
      d.done ||
      d.players[d.turn] !== i.user.id ||
      !Number.isInteger(col) ||
      col < 0 ||
      col > 6 ||
      d.board[col] !== '.'
    ) {
      return { error: 'Invalid move or not your turn' };
    }
    let r = 5;
    while (d.board[r * 7 + col] !== '.') {
      r--;
    }
    const p = d.turn === 0 ? 'X' : 'O';
    d.board[r * 7 + col] = p;
    const winner = c4win(d.board, p);
    d.done = winner || !d.board.includes('.');
    d.turn = 1 - d.turn;
    await query('record.connect4.update', [i.guildId, id, JSON.stringify(d)]);
    return { d, winner };
  });
  if (result.error) {
    return i.followUp(systemResponse({ content: result.error, flags: 64 }, { tone: 'error' }));
  }
  const { d, winner } = result;
  return i.editReply(
    systemEdit(
      {
        content:
          c4Display(d) +
          '\n' +
          (d.done
            ? winner
              ? 'Winner: <@' + i.user.id + '>'
              : 'Draw'
            : 'Turn: <@' + d.players[d.turn] + '>'),
        components: d.done ? [] : c4Btns(id, d),
        allowedMentions: { parse: [] }
      },
      { tone: 'game' }
    )
  );
}

const CHALLENGE_MS = 120_000;
const MATCH_MS = 900_000;

export function tttChallengePayload(id, d) {
  return systemEdit({
    content: '<@' + d.players[1] + '>',
    embeds: [{
      title: '◆ Tic-Tac-Toe Challenge',
      description: '<@' + d.players[0] + '> has challenged you to a match!\n\nAccept to start playing or decline to turn down the invitation.',
      fields: [
        { name: 'Challenger • X', value: '<@' + d.players[0] + '>', inline: true },
        { name: 'Opponent • O', value: '<@' + d.players[1] + '>', inline: true },
        { name: 'Invitation expires', value: '<t:' + Math.floor(d.expires / 1000) + ':R>' }
      ]
    }],
    components: [{ type: 1, components: [
      { type: 2, style: 3, label: 'Accept', custom_id: 'nx:ttt:' + id + ':accept' },
      { type: 2, style: 4, label: 'Decline', custom_id: 'nx:ttt:' + id + ':decline' }
    ] }],
    allowedMentions: { parse: [], users: [d.players[1]], repliedUser: false }
  }, { tone: 'game' });
}

// A single transactional transition prevents duplicate acceptance and stale board moves.
export function tttTransition(original, actor, action, revision, now = Date.now()) {
  const d = { ...original, board: [...original.board] };
  const status = d.status ?? (d.done ? 'finished' : 'active');
  if (!d.players.includes(actor)) return { error: 'Only the two players may interact with this match.' };
  if (d.done || !['pending', 'active'].includes(status)) return { error: 'This match has already ended.' };
  if (status === 'pending' && actor !== d.players[1]) return { error: 'Only the challenged opponent can accept or decline.' };
  if (d.expires <= now) {
    d.status = 'expired';
    d.done = true;
    return { d };
  }
  if (status === 'pending') {
    if (!['accept', 'decline'].includes(action)) return { error: 'The opponent must accept the challenge first.' };
    d.status = action === 'accept' ? 'active' : 'declined';
    d.done = action === 'decline';
    d.turn = 0;
    d.revision = 0;
    if (!d.done) d.expires = now + MATCH_MS;
    return { d };
  }
  if (!/^[0-8]$/.test(action ?? '') || (d.revision !== undefined && revision !== String(d.revision))) {
    return { error: 'This action is no longer available. Use the current board.' };
  }
  const index = Number(action);
  if (d.players[d.turn] !== actor || d.board[index] !== '.') return { error: 'Not your turn or that square is already occupied.' };
  d.board[index] = d.turn === 0 ? 'X' : 'O';
  const winner = lines.some(line => line.every(j => d.board[j] === d.board[index]));
  d.done = winner || !d.board.includes('.');
  d.status = d.done ? 'finished' : 'active';
  d.winner = winner ? actor : null;
  d.turn = 1 - d.turn;
  d.revision = (d.revision ?? 0) + 1;
  return { d };
}

function tttMatchPayload(id, d) {
  const ended = d.status === 'declined' || d.status === 'expired';
  const description = d.status === 'declined'
    ? '<@' + d.players[1] + '> declined the challenge.'
    : d.status === 'expired'
      ? 'This challenge or match has expired.'
      : tttDisplay(d) + '\n\n' + (d.done
        ? d.winner ? '🏆 Winner: <@' + d.winner + '>' : 'Draw! Both players played well.'
        : 'Turn: <@' + d.players[d.turn] + '> • ' + (d.turn === 0 ? 'X' : 'O'));
  return systemEdit({
    embeds: [{
      title: ended ? '◆ Tic-Tac-Toe • ' + (d.status === 'declined' ? 'Declined' : 'Expired') : '◆ Tic-Tac-Toe',
      description,
      fields: [
        { name: '❎ Player X', value: '<@' + d.players[0] + '>', inline: true },
        { name: '⭕ Player O', value: '<@' + d.players[1] + '>', inline: true }
      ]
    }],
    content: null,
    components: d.done ? [] : buttons(id, d.board, d.revision),
    allowedMentions: { parse: [], repliedUser: false }
  }, { tone: 'game' });
}

export async function gameButton(i) {
  const [, kind, id, action, revision] = i.customId.split(':');
  if (kind !== 'ttt') return false;
  await i.deferUpdate();
  const result = await tx(async (query) => {
    const row = (await query('record.games.get', [i.guildId, id])).rows[0];
    if (!row || row.data.message !== i.message.id) return { error: 'This match is no longer available.' };
    const result = tttTransition(row.data, i.user.id, action, revision);
    if (result.d) await query('record.games.update', [i.guildId, id, JSON.stringify(result.d)]);
    return result;
  });
  if (result.error) {
    await i.followUp(systemResponse({ content: result.error, flags: 64 }, { tone: 'error' }));
    return true;
  }
  await i.editReply(tttMatchPayload(id, result.d));
  return true;
}

export default [
  command('connect4', 'Challenge a member to Connect Four', [user()], async (i) => {
    const u = target(i);
    if (u.bot || u.id === i.user.id) {
      return reply(i, 'Choose a different human member.');
    }
    const id = randomUUID(),
      d = {
        board: Array(42).fill('.'),
        players: [i.user.id, u.id],
        turn: 1,
        expires: Date.now() + 900000,
        done: false
      };
    const msg = await i.editReply(
      systemEdit(
        {
          content: c4Display(d) + '\n' + u.username + ', choose a column to accept.',
          components: c4Btns(id, d),
          allowedMentions: { parse: [] }
        },
        { tone: 'game' }
      )
    );
    d.message = msg.id;
    await q('record.connect4.create', [i.guildId, id, JSON.stringify(d), i.user.id]);
  }),

  command('tictactoe', 'Challenge a member to Tic-Tac-Toe; they must accept before playing', [user()], async (i) => {
    const u = target(i);
    if (u.bot || u.id === i.user.id) {
      return reply(i, 'Choose a different human member.');
    }
    const id = randomUUID();
    const msg = await i.fetchReply();
    const d = {
      board: Array(9).fill('.'),
      players: [i.user.id, u.id],
      turn: 0,
      status: 'pending',
      expires: Date.now() + CHALLENGE_MS,
      done: false,
      message: msg.id
    };
    await q('record.games.create', [i.guildId, id, JSON.stringify(d), i.user.id]);
    await i.editReply(tttChallengePayload(id, d));
  }),
  command(
    'rps',
    'Play Rock Paper Scissors using buttons',
    [
      {
        type: 3,
        name: 'choice',
        description: 'Optional direct choice',
        required: false,
        choices: ['rock', 'paper', 'scissors'].map((x) => ({ name: x, value: x }))
      }
    ],
    async (i) => {
      const choice = text(i, 'choice');
      if (!choice) {
        return startPuzzle(i, 'rps');
      }
      const state = applyGuess(makePuzzle('rps'), choice);
      return reply(
        i,
        systemResponse(
          '**You:** ' +
            state.lastGuess +
            '\n**NEXUS:** ' +
            state.answer +
            '\n\n' +
            (state.status === 'won'
              ? '🏆 You win!'
              : state.status === 'draw'
                ? 'Draw!'
                : 'NEXUS wins.'),
          {
            title: '◆ Rock • Paper • Scissors',
            tone: state.status === 'won' ? 'success' : state.status === 'lost' ? 'error' : 'info'
          }
        )
      );
    }
  ),
  command('8ball', 'Ask the magic ball', [string('question', 'Question')], (i) =>
    reply(
      i,
      systemResponse(
        '**Question:** ' +
          text(i, 'question') +
          '\n\n**Answer:** ' +
          pick([
            'Outlook good',
            'Ask again later',
            'Possibly',
            'Not likely',
            'Only time will tell'
          ]),
        { title: '🎱 Magic 8-ball', tone: 'game' }
      )
    )
  ),
  command('td', 'Choose a community-safe Truth or Dare', [], (i) => startPuzzle(i, 'td')),
  command(
    'trivia',
    'Play interactive general knowledge trivia',
    [string('answer', 'Optional answer to an active trivia round', false)],
    (i) =>
      text(i, 'answer')
        ? submitPuzzleText(i, 'trivia', text(i, 'answer'))
        : startPuzzle(i, 'trivia')
  ),
  command(
    'wordguess',
    'Guess a word from a random clue',
    [string('guess', 'Optional guess for an active word round', false)],
    (i) =>
      text(i, 'guess')
        ? submitPuzzleText(i, 'wordguess', text(i, 'guess'))
        : startPuzzle(i, 'wordguess')
  ),
  ...['slots', 'flip', 'bet'].map((n) =>
    command(n, 'Free simulation; no wagering or value', [], (i) =>
      reply(
        i,
        n === 'slots'
          ? [pick(['🍎', '⭐', '🍒']), pick(['🍎', '⭐', '🍒']), pick(['🍎', '⭐', '🍒'])].join(' ')
          : pick(['Heads', 'Tails']) + ' · no points wagered'
      )
    )
  )
];
