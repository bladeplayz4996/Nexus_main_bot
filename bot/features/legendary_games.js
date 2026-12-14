import {gameAllowed} from '../../shared/social_game_settings.js';
import {recordGameStart} from './minigames_extra.js';
import {contentPool} from '../global_addons/owner_controls.js';
import { randomInt, randomUUID } from 'node:crypto';
import { getDatabase, sqlTx } from '../global_addons/db.js';
import { config } from '../global_addons/config_service.js';
import { AppError } from '../global_addons/error_logger.js';
import { systemResponse, systemEdit } from '../global_addons/response_style.js';
import { requireThat } from '../commands/common.js';
import { getTrivia, getWord, getRiddle } from './fun_content.js';
import { triviaBank, riddleBank, wordBank, truthPrompts, darePrompts } from './trivia_bank.js';

const words = [
  'planet',
  'orchid',
  'harbor',
  'quartz',
  'nebula',
  'lantern',
  'compass',
  'cascade',
  'puzzle',
  'crystal',
  'forest',
  'rocket',
  'saturn',
  'mirror',
  'velvet',
  'breeze',
  'summit',
  'pioneer',
  'glacier',
  'diamond',
  'comet',
  'dragon',
  'thunder',
  'sunrise',
  'island'
];

const pick = (a) => a[randomInt(a.length)];

const titles = {
  trivia: 'Trivia challenge',
  daily: 'Daily trivia',
  wordguess: 'Word guess',
  riddle: 'Riddle challenge',
  hangman: 'Hangman',
  scramble: 'Word scramble',
  number: 'Number guess',
  math: 'Math challenge',
  'higher-lower': 'Higher or lower',
  memory: 'Memory challenge',
  typing: 'Typing challenge',
  rps: 'Rock • Paper • Scissors',
  td: 'Truth or Dare'
};

export const puzzleTypes = [
  'hangman',
  'scramble',
  'number',
  'math',
  'trivia',
  'higher-lower',
  'memory',
  'typing',
  'daily',
  'wordguess',
  'riddle'
];

const allTypes = [...puzzleTypes, 'rps', 'td'];

const shuffle = (a) => {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const norm = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase();

// Create the initial state for each game type.
export function makePuzzle(game, date = new Date(), selection = {}) {
  let answer,
    prompt,
    attempts = 3,
    extra = {};
  if (game === 'hangman') {
    answer = pick(words);
    prompt = 'Guess one letter or the entire word.';
    attempts = 6;
  } else if (game === 'wordguess') {
    [answer, prompt] = selection.word ?? pick(contentPool('words',wordBank));
    attempts = 4;
  } else if (game === 'riddle') {
    [answer, prompt] = selection.riddle ?? pick(contentPool('riddles',riddleBank));
    attempts = 3;
  } else if (game === 'scramble') {
    answer = pick(words);
    let mixed = shuffle(answer).join('');
    if (mixed === answer) {
      mixed = [...answer].reverse().join('');
    }
    prompt = 'Unscramble: **' + mixed.toUpperCase() + '**';
  } else if (game === 'number') {
    answer = String(randomInt(1, 101));
    prompt = 'Guess a number from 1 to 100.';
    attempts = 7;
  } else if (game === 'math') {
    const a = randomInt(2, 19),
      b = randomInt(2, 19);
    answer = String(a * b);
    prompt = 'Calculate **' + a + ' × ' + b + '**';
    attempts = 2;
  } else if (game === 'trivia' || game === 'daily') {
    const q =
      game === 'daily'
        ? contentPool('trivia',triviaBank)[Math.floor(date.getTime() / 86400000) % contentPool('trivia',triviaBank).length]
        : (selection.question ?? pick(contentPool('trivia',triviaBank)));
    answer = norm(q.correct);
    prompt = q.prompt;
    attempts = 1;
    extra = {
      options: shuffle(q.options),
      category: q.category,
      difficulty:q.difficulty??null,
      explanation: q.explanation,
      answerLabel: q.correct,
      ...(q.source ? { source: q.source } : {})
    };
  } else if (game === 'higher-lower') {
    const a = randomInt(1, 100),
      b = randomInt(1, 100);
    answer = b > a ? 'higher' : b < a ? 'lower' : 'equal';
    prompt = 'Current number: **' + a + '**. Is the hidden number higher, lower or equal?';
    attempts = 1;
    extra = {
      options: ['Higher', 'Lower', 'Equal'],
      answerLabel: answer,
      explanation: 'The hidden number was ' + b + '.'
    };
  } else if (game === 'memory') {
    answer = String(randomInt(100000, 1000000));
    prompt = 'Memorize **' + answer + '**. The digits will disappear after 10 seconds.';
    attempts = 1;
  } else if (game === 'typing') {
    answer = pick(words) + ' ' + pick(words) + ' ' + pick(words);
    prompt = 'Type exactly: **' + answer + '**';
    attempts = 1;
  } else if (game === 'rps') {
    answer = pick(['rock', 'paper', 'scissors']);
    prompt = 'Choose your move. NEXUS has already selected one.';
    attempts = 1;
    extra = { options: ['Rock', 'Paper', 'Scissors'] };
  } else if (game === 'td') {
    answer = 'truth';
    prompt = 'Choose a truth or a harmless dare. You may skip any prompt.';
    attempts = 1;
    extra = { options: ['Truth', 'Dare'] };
  } else {
    throw new AppError('Unknown puzzle');
  }
  return {
    game,
    answer,
    prompt,
    attempts,
    maxAttempts: attempts,
    letters: [],
    status: 'active',
    ...extra
  };
}

// Evaluate a move using a copy of the stored state.
export function applyGuess(state, input) {
  const s = structuredClone(state),
    guess = norm(input);
  if (s.status !== 'active') {
    return s;
  }
  if (!guess) {
    return s;
  }
  if (s.options?.length && !s.options.some((x) => norm(x) === guess)) {
    return s;
  }
  s.lastGuess = guess;
  if (s.game === 'rps') {
    const moves = ['rock', 'paper', 'scissors'],
      a = moves.indexOf(guess),
      b = moves.indexOf(s.answer);
    s.status = a === b ? 'draw' : (a - b + 3) % 3 === 1 ? 'won' : 'lost';
    return s;
  }
  if (s.game === 'td') {
    s.status = 'completed';
    s.prompt = pick(guess === 'truth' ? contentPool('truth',truthPrompts) : contentPool('dare',darePrompts));
    return s;
  }
  if (guess === norm(s.answer) || (s.game === 'riddle' && guess.replace(/^(?:a|an|the)\s+/, '') === norm(s.answer))) {
    s.status = 'won';
    return s;
  }
  if (s.game === 'hangman' && /^[a-z]$/.test(guess)) {
    if (s.letters.includes(guess)) {
      s.hint = 'That letter was already tried.';
      return s;
    }
    s.letters.push(guess);
    if ([...s.answer].every((x) => s.letters.includes(x))) {
      s.status = 'won';
    } else if (!s.answer.includes(guess)) {
      s.attempts--;
      s.hint = 'That letter is not in the word.';
    } else {
      s.hint = 'Good letter!';
    }
  } else {
    s.attempts--;
    s.hint =
      s.game === 'number' && /^\d+$/.test(guess)
        ? Number(guess) < Number(s.answer)
          ? 'Too low.'
          : 'Too high.'
        : s.game === 'wordguess'
          ? 'Not quite. The first letter is **' + s.answer[0].toUpperCase() + '**.'
          : 'Not quite. Try again.';
  }
  if (s.attempts <= 0) {
    s.status = 'lost';
  }
  return s;
}

const button = (id, revision, action, label, style = 1, disabled = false) => ({
  type: 2,
  style,
  label,
  custom_id: 'nx:lg:' + id + ':' + revision + ':' + action,
  disabled
});

// Render the current round and its available Discord components.
export function puzzlePayload(row, now = Date.now()) {
  const { id, state: s } = row,
    revision = row.revision ?? 1,
    active = s.status === 'active',
    ended = !active;
  const prompt =
    s.game === 'memory' && active && now >= Number(row.startedAt) + 10000
      ? 'Recall the six digits.'
      : s.prompt;
  let description = prompt,
    fields = [],
    components = [],
    tone = 'game';
  if (active) {
    if (s.game === 'hangman') {
      description +=
        '\n\n**' +
        [...s.answer].map((x) => (s.letters.includes(x) ? x.toUpperCase() : '▁')).join(' ') +
        '**';
    }
    if (s.options?.length) {
      description +=
        '\n\n' +
        s.options.map((x, j) => '**' + String.fromCharCode(65 + j) + '.** ' + x).join('\n');
      components = [
        {
          type: 1,
          components: s.options.map((x, j) =>
            button(id, revision, 'o' + j, String.fromCharCode(65 + j) + '. ' + x, 1)
          )
        }
      ];
    } else {
      components = [{ type: 1, components: [button(id, revision, 'answer', 'Submit answer', 1)] }];
    }
    fields.push(
      { name: 'Attempts left', value: String(s.attempts), inline: true },
      { name: 'Time limit', value: '<t:' + Math.floor(row.deadline / 1000) + ':R>', inline: true }
    );
    if (s.category) {
      fields.push({ name: 'Category', value: s.category, inline: true });
    }
    if (s.hint) {
      fields.push({ name: 'Feedback', value: s.hint });
    }
    components.push({ type: 1, components: [button(id, revision, 'quit', 'End round', 2)] });
  } else {
    tone = s.status === 'won' ? 'success' : s.status === 'lost' ? 'error' : 'info';
    if (s.status === 'abandoned') {
      description = 'Round ended. You can start a new one whenever you like.';
    } else if (s.game === 'rps') {
      description =
        (s.status === 'won' ? '🏆 You win!' : s.status === 'draw' ? '🤝 Draw!' : 'NEXUS wins.') +
        '\n\n**You:** ' +
        s.lastGuess +
        '\n**NEXUS:** ' +
        s.answer;
    } else if (s.game === 'td') {
      description =
        '**' +
        (s.lastGuess === 'truth' ? 'Truth' : 'Dare') +
        '**\n' +
        s.prompt +
        '\n\nYou can always skip.';
    } else {
      description = (s.status === 'won' ? '✓ Correct!' : '✕ Round over.') + '\n\n' + s.prompt;
      fields.push({ name: 'Correct answer', value: s.answerLabel ?? s.answer, inline: true });
      if (s.lastGuess && s.lastGuess !== norm(s.answer)) {
        fields.push({ name: 'Your answer', value: s.lastGuess.slice(0, 100), inline: true });
      }
      if (s.explanation) {
        fields.push({ name: 'Why?', value: s.explanation });
      }
      if (s.elapsedSeconds) {
        fields.push({
          name: 'Typing speed',
          value:
            Math.round((s.answer.length / 5 / s.elapsedSeconds) * 60) +
            ' WPM · ' +
            s.elapsedSeconds.toFixed(1) +
            ' s (includes form time)'
        });
      }
    }
    if (s.game !== 'daily' && !row.replayed) {
      components = [{ type: 1, components: [button(id, revision, 'again', 'Play again', 3)] }];
    }
  }
  if(['trivia','daily'].includes(s.game)&&s.options?.length){
    if(active){
      description=s.prompt+'\n*Answer before <t:'+Math.floor(row.deadline/1000)+':R>.*';
      fields=fields.filter(f=>f.name!=='Time limit'&&f.name!=='Attempts left');
      if(s.difficulty)fields.unshift({name:'Difficulty',value:s.difficulty[0].toUpperCase()+s.difficulty.slice(1),inline:true});
    }
    if(active||s.status==='won'||s.status==='lost'){
      const choices=s.options.map((x,j)=>button(id,revision,'o'+j,x.slice(0,80),active?2:norm(x)===norm(s.answer)?3:norm(x)===norm(s.lastGuess??'')?4:2,!active));
      components=[{type:1,components:choices.slice(0,2)},{type:1,components:choices.slice(2)},...(active?[{type:1,components:[button(id,revision,'quit','End round',2)]}]:s.game!=='daily'&&!row.replayed?[{type:1,components:[button(id,revision,'again','Play again',1)]}]:[])];
    }
  }
  if (s.source === 'Open Trivia DB') {
    fields.push({
      name: 'Question source',
      value: '[Open Trivia DB](https://opentdb.com/) • [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)'
    });
  }
  const color =
    tone === 'success'
      ? 0x35c98a
      : tone === 'error'
        ? 0xf06a78
        : tone === 'info'
          ? 0x378bff
          : 0x9c83ed;
  return {
    embeds: [
      {
        title: '◆ ' + titles[s.game],
        description,
        color,
        fields,
        footer: { text: 'NEXUS • ' + (active ? 'Interactive games' : 'Round complete') },
        timestamp: new Date().toISOString()
      }
    ],
    components,
    allowedMentions: { parse: [], repliedUser: false }
  };
}

async function gameConfig(i,game) {
  const c=await config(i.guildId,'social');
  requireThat(gameAllowed(await config(i.guildId,'games'),game,i.channelId),'Games are disabled in this channel');
  return c;
}

// Persist the new round and bind it to the Discord message.
export async function startPuzzle(i, game) {
  const c = await gameConfig(i,game);
  requireThat(allTypes.includes(game), 'Unknown game');
  const selections = {};
  if (game === 'trivia') {
    selections.question = await getTrivia(i.guildId);
  } else if (game === 'wordguess') {
    selections.word = getWord(i.guildId);
  } else if (game === 'riddle') {
    selections.riddle = getRiddle(i.guildId);
  }
  const id = randomUUID(),
    state = makePuzzle(game, new Date(), selections),
    now = Date.now();
  const row = {
    guild_id: i.guildId,
    user_id: i.user.id,
    channel: i.channelId,
    id,
    state,
    startedAt: now,
    revision: 1,
    deadline: now + c.gameMinutes * 60000,
    expires: new Date(now + (game === 'daily' ? 86400000 : c.gameMinutes * 60000)),
    ...(game === 'daily' ? { daily: new Date().toISOString().slice(0, 10) } : {})
  };
  try {
    await getDatabase().collection('legendary_games').insertOne(row);
  } catch (e) {
    if (e.code === 11000) {
      throw new AppError('Daily puzzle already started today');
    }
    throw e;
  }
  const msg = await i.editReply(systemEdit(puzzlePayload(row)));
  await recordGameStart(i,game);
  if (msg?.id) {
    await getDatabase()
      .collection('legendary_games')
      .updateOne({ guild_id: i.guildId, id }, { $set: { message: msg.id } });
  }
  if (game === 'memory') {
    setTimeout(async () => {
      try {
        const current = await getDatabase()
          .collection('legendary_games')
          .findOne({ guild_id: i.guildId, id, revision: 1, 'state.status': 'active' });
        if (current) {
          await i.editReply(systemEdit(puzzlePayload(current, Date.now())));
        }
      } catch {}
    }, 10000).unref();
  }
  return row;
}

// The score and completed state are committed in the same MySQL transaction.
export async function commitPuzzleMove({
  guildId,
  userId,
  id,
  revision,
  answer,
  quit = false,
  now = Date.now()
}) {
  return sqlTx(async (db, session) => {
    const col = db.collection('legendary_games'),
      filter = {
        guild_id: guildId,
        user_id: userId,
        id,
        revision,
        'state.status': 'active',
        deadline: { $gt: now }
      },
      row = await col.findOne(filter, { session });
    requireThat(row, 'Round expired, already answered, or belongs to another player');
    let state = quit ? { ...row.state, status: 'abandoned' } : applyGuess(row.state, answer);
    if (state.game === 'typing' && state.status === 'won') {
      state.elapsedSeconds = Math.max(0.1, (now - (row.startedAt ?? now)) / 1000);
    }
    if (!quit && state.game === 'memory' && now < row.startedAt + 10000) {
      throw new AppError('Wait until the digits are hidden');
    }
    requireThat(
      quit || JSON.stringify(state) !== JSON.stringify(row.state),
      'Choose one of the available answers'
    );
    const updated = await col.updateOne(
      filter,
      { $set: { state }, $inc: { revision: 1 } },
      { session }
    );
    requireThat(updated.modifiedCount, 'Round changed; try again');
    if (['won', 'lost', 'draw'].includes(state.status) && state.game !== 'td') {
      await db
        .collection('legendary_scores')
        .updateOne(
          { guild_id: guildId, user_id: userId, game: state.game },
          { $inc: { played: 1, wins: state.status === 'won' ? 1 : 0 } },
          { upsert: true, session }
        );
    }
    return { ...row, state, revision: revision + 1 };
  });
}

// Compatibility: old slash answer options submit only to an active owned round.
export async function submitPuzzleText(i, game, guess) {
  await gameConfig(i,game);
  const row = await getDatabase()
    .collection('legendary_games')
    .find({
      guild_id: i.guildId,
      user_id: i.user.id,
      'state.game': game,
      'state.status': 'active',
      deadline: { $gt: Date.now() },
      $or: [{ channel: i.channelId }, { channel: { $exists: false } }]
    })
    .sort({ startedAt: -1 })
    .limit(1)
    .next();
  requireThat(row, 'Start a new round with /' + game + ' first');
  const next = await commitPuzzleMove({
    guildId: i.guildId,
    userId: i.user.id,
    id: row.id,
    revision: row.revision,
    answer: guess
  });
  const msg = await i.editReply(systemEdit(puzzlePayload(next)));
  if (msg?.id) {
    await getDatabase()
      .collection('legendary_games')
      .updateOne(
        { guild_id: i.guildId, id: next.id, revision: next.revision },
        { $set: { message: msg.id } }
      );
  }
  return msg;
}

export async function puzzleInteraction(i) {
  try {
    const [, kind, id, rev, action = 'answer'] = i.customId.split(':'),
      col = getDatabase().collection('legendary_games');
    await gameConfig(i);
    const row = await col.findOne({ guild_id: i.guildId, id, user_id: i.user.id });
    requireThat(
      row &&
        (!row.channel || row.channel === i.channelId) &&
        (!row.message || !i.message?.id || row.message === i.message.id),
      'This round is not yours or the original message is unavailable'
    );
    const revision = rev ? Number(rev) : row.revision;
    requireThat(
      Number.isSafeInteger(revision) && revision === row.revision,
      'This button is outdated; use the current round'
    );
    if (action === 'again') {
      requireThat(
        row.state.status !== 'active' && row.state.game !== 'daily' && !row.replayed,
        'Replay is unavailable'
      );
      await i.deferUpdate();
      const r = await col.updateOne(
        { guild_id: i.guildId, id, user_id: i.user.id, revision, replayed: { $ne: true } },
        { $set: { replayed: true } }
      );
      requireThat(r.modifiedCount, 'Round already restarted');
      return startPuzzle(i, row.state.game);
    }
    requireThat(
      row.deadline > Date.now() && row.state.status === 'active',
      'Round expired or already completed'
    );
    if (i.isButton() && action === 'answer') {
      if (row.state.game === 'memory') {
        requireThat(Date.now() >= row.startedAt + 10000, 'Wait until the digits are hidden');
      }
      return i.showModal({
        custom_id: 'nx:lganswer:' + id + ':' + revision,
        title: titles[row.state.game],
        components: [
          {
            type: 1,
            components: [
              {
                type: 4,
                custom_id: 'answer',
                label: 'Your answer or letter',
                style: 1,
                max_length: 100,
                required: true
              }
            ]
          }
        ]
      });
    }
    let answer;
    if (kind === 'lganswer') {
      await i.deferUpdate();
      answer = i.fields.getTextInputValue('answer');
    } else {
      await i.deferUpdate();
      if (action !== 'quit') {
        requireThat(/^o[0-4]$/.test(action), 'Invalid answer button');
        answer = row.state.options?.[Number(action.slice(1))];
        requireThat(answer, 'Invalid answer button');
      }
    }
    const next = await commitPuzzleMove({
      guildId: i.guildId,
      userId: i.user.id,
      id,
      revision,
      answer,
      quit: action === 'quit'
    });
    return i.editReply(systemEdit(puzzlePayload(next)));
  } catch (e) {
    const payload = systemResponse(
      {
        content:
          e instanceof AppError ? e.message : 'Could not process that move. Please try again.',
        flags: 64
      },
      { tone: 'error' }
    );
    if (i.deferred || i.replied) {
      return i.followUp(payload).catch(() => {});
    }
    return i.reply(payload).catch(() => {});
  }
}
