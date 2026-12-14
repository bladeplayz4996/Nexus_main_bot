import {contentPool,providerRule} from '../global_addons/owner_controls.js';
import { complaints } from './complaint_bank.js';
import { emoji, FUN_MEDIA_FOOTER } from '../../shared/emoji_registry.js';
import { randomInt } from 'node:crypto';
import { fetchProvider } from '../global_addons/safe_url.js';
import { jokeBanks, compliments, roasts, memeBanks, memeCategories } from './fun_content_bank.js';
import { triviaBank, riddleBank, wordBank } from './trivia_bank.js';
import { downloadAnimalImage } from './image_download.js';
import { renderMeme } from './meme_renderer.js';

// Bounded in-memory recent-history lists; never write entertainment history to MySQL.
const recent = new Map();
const maxScopes = 750;

export function chooseContent(pool, scope, key = (x) => String(x)) {
  if (!pool.length) {
    return null;
  }
  const previous = recent.get(scope) ?? [];
  let candidates = pool.filter((item) => !previous.includes(key(item)));
  if (!candidates.length) {
    // Preserve at least the last selection when a full cycle ends.
    candidates = pool.filter((item) => key(item) !== previous.at(-1));
  }
  const item = (candidates.length ? candidates : pool)[randomInt(candidates.length || pool.length)];
  const value = key(item);
  const limit = Math.min(80, Math.max(1, pool.length - 1));
  recent.delete(scope);
  recent.set(scope, [...previous.filter((x) => x !== value), value].slice(-limit));
  if (recent.size > maxScopes) {
    recent.delete(recent.keys().next().value);
  }
  return item;
}

// Reject unexpected text from public APIs; flags are helpful, not a guarantee.
const unsafe = /\b(?:nsfw|porn(?:ography)?|sex(?:ual|ually)?|nudes?|rape|racist|suicide|kill yourself|fucking|fuck|shit|bitch|cunt|slut|nazi|terrorist)\b/i;

function clean(value, max) {
  if (typeof value !== 'string') {
    return null;
  }
  const text = value.trim().replace(/\s+/g, ' ');
  if (!text || text.length > max || unsafe.test(text) ||
      /https?:\/\/|discord\.gg\/|<@|@everyone|@here|[\u0000-\u001f\u007f]/i.test(text)) {
    return null;
  }
  return text;
}

export function normalizeJoke(raw) {
  if (!raw || raw.error !== false || raw.safe !== true || raw.lang !== 'en' ||
      !['Programming', 'Misc', 'Pun'].includes(raw.category) ||
      !raw.flags || Object.values(raw.flags).some((flag) => flag !== false)) {
    return null;
  }
  if (raw.type === 'single') {
    return clean(raw.joke, 700);
  }
  if (raw.type === 'twopart') {
    const setup = clean(raw.setup, 500);
    const delivery = clean(raw.delivery, 500);
    return setup && delivery ? setup + '\n\n' + delivery : null;
  }
  return null;
}

function decode(value) {
  if (typeof value !== 'string') return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function normalizeTrivia(raw) {
  if (!raw || raw.type !== 'multiple' || !Array.isArray(raw.incorrect_answers) ||
      raw.incorrect_answers.length !== 3) {
    return null;
  }
  const prompt = clean(decode(raw.question), 300);
  const correct = clean(decode(raw.correct_answer), 70);
  const category = clean(decode(raw.category), 80);
  const wrong = raw.incorrect_answers.map((value) => clean(decode(value), 70));
  const options = [correct, ...wrong];
  if (!prompt || !category || options.some((x) => !x) ||
      new Set(options.map((x) => x.toLowerCase())).size !== 4) {
    return null;
  }
  return {
    prompt, correct, category, options, difficulty:['easy','medium','hard'].includes(raw.difficulty)?raw.difficulty:null,
    explanation: 'The provider lists ' + correct + ' as the correct answer.',
    source: 'Open Trivia DB'
  };
}

function httpsUrl(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      hosts.includes(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

// Only established, fixed communities can be queried. No arbitrary subreddit input.
const memeSources = Object.freeze({
  wholesome: 'wholesomememes',
  relatable: 'me_irl',
  technology: 'ProgrammerHumor',
  casual: 'cleanmemes'
});
export const externalMemeCategories = Object.freeze(memeCategories.filter(c => c.value === 'random' || Object.hasOwn(memeSources,c.value)));

export function normalizeMeme(raw, subreddit = 'wholesomememes') {
  if (!raw || raw.nsfw !== false || raw.spoiler !== false ||
      String(raw.subreddit).toLowerCase() !== subreddit.toLowerCase() ||
      !Object.values(memeSources).some(x => x.toLowerCase() === subreddit.toLowerCase())) {
    return null;
  }
  const image = httpsUrl(raw.url, ['i.redd.it']);
  const link = httpsUrl(raw.postLink, ['redd.it', 'www.reddit.com']);
  const title = clean(raw.title, 220);
  const author = clean(raw.author, 80);
  if (!image || !/\.(png|jpe?g|webp)$/i.test(image.pathname) || !link || !title || !author) {
    return null;
  }
  return { image: image.href, link: link.href, title, author, subreddit };
}

// Batch caching + a shared in-flight request prevents API hammering.
// Failures get a short backoff; stale batches are discarded.
const caches = new Map();
async function remoteBatch(key, load, scope, identify) {
  let entry = caches.get(key);
  if (!entry) {
    entry = { items: [], expires: 0, retry: 0, pending: null };
    caches.set(key, entry);
  }
  const now = Date.now();
  if (entry.expires <= now) {
    entry.items = [];
  }
  if (!entry.items.length && now >= entry.retry) {
    if (!entry.pending) {
      entry.retry = now + 30000;
      entry.pending = Promise.resolve()
        .then(load)
        .then((items) => {
          entry.items = items.filter(Boolean);
          entry.expires = Date.now() + 15 * 60000;
        })
        .catch(() => {
          entry.items = [];
          entry.retry = Date.now() + 60000;
        })
        .finally(() => { entry.pending = null; });
    }
    await entry.pending;
  } else if (entry.pending) {
    await entry.pending;
  }
  if (!entry.items.length) {
    return null;
  }
  return chooseContent(entry.items, scope, identify);
}

const enabled = () => process.env.FUN_EXTERNAL_CONTENT !== 'false';

const json = async (url) => JSON.parse(await fetchProvider(url, {
  timeoutMs: 3500,
  headers: { Accept: 'application/json', 'User-Agent': 'NEXUSBot/17.1.0 (community entertainment; https://nexus-bot.fadehost.app)' }
}));

// JokeAPI supports these specific categories; narrower local topics never
// fall back to an unrelated remote joke.
const remoteJokeCategories = {
  random: ['Programming', 'Misc', 'Pun'],
  programming: ['Programming'],
  puns: ['Pun']
};

export async function getJoke(scope, preferRemote = randomInt(100) < 40, category = 'random') {
  const selected = Object.hasOwn(jokeBanks, category) ? category : 'random';
  if (enabled() && providerRule('icanhazdadjoke.com').enabled!==false && preferRemote && selected === 'dad') {
    const result = await remoteBatch('dad-jokes', async () => {
      const raw = await json('https://icanhazdadjoke.com/search?limit=20&page=' + randomInt(1, 16));
      return raw.status === 200 && Array.isArray(raw.results)
        ? raw.results.map(joke => clean(joke.joke, 700))
        : [];
    }, scope + ':remote-dad', String);
    if (result) return {text: result, source: 'icanhazdadjoke', category: selected};
  }
  const remoteCategories = remoteJokeCategories[selected];
  if (enabled() && providerRule('v2.jokeapi.dev').enabled!==false && preferRemote && remoteCategories) {
    const result = await remoteBatch('jokes:' + selected, async () => {
      const raw = await json(
        'https://v2.jokeapi.dev/joke/' + remoteCategories.join(',') +
        '?safe-mode&lang=en&blacklistFlags=nsfw,religious,political,racist,sexist,explicit&amount=10'
      );
      if (raw.error !== false) {
        return [];
      }
      return (Array.isArray(raw.jokes) ? raw.jokes : [raw])
        .filter(joke => remoteCategories.includes(joke.category))
        .map(joke => normalizeJoke({ ...joke, error: false }));
    }, scope + ':remote-jokes:' + selected, String);
    if (result) {
      return { text: result, source: 'JokeAPI', category: selected };
    }
  }
  return {
    text: chooseContent(contentPool('jokes.'+selected,jokeBanks[selected]), scope + ':jokes:' + selected),
    source: 'NEXUS',
    category: selected
  };
}

export function getCompliment(scope) {
  return chooseContent(contentPool('compliments',compliments), scope + ':compliments');
}

export function getComplaint(scope) { return chooseContent(contentPool('complaints',complaints),scope+':complaints'); }

export function getRoast(scope) {
  return chooseContent(contentPool('roasts',roasts), scope + ':roasts');
}

export function getRiddle(scope) {
  return chooseContent(contentPool('riddles',riddleBank), scope + ':riddles', (row) => row[1]);
}

export function getWord(scope) {
  return chooseContent(contentPool('words',wordBank), scope + ':words', (row) => row[1]);
}

export async function getTrivia(scope, preferRemote = randomInt(100) < 45) {
  if (enabled() && providerRule('opentdb.com').enabled!==false && preferRemote) {
    const result = await remoteBatch('trivia', async () => {
      // Rotate across science, nature, geography and mathematics categories.
      // One batch per 30s minimum, respecting OpenTDB's per-IP rate limit.
      const categories = [17, 18, 19, 22, 27];
      const category = categories[randomInt(categories.length)];
      const raw = await json(
        'https://opentdb.com/api.php?amount=20&type=multiple&encode=url3986&category=' + category
      );
      return raw.response_code === 0 && Array.isArray(raw.results)
        ? raw.results.map(normalizeTrivia)
        : [];
    }, scope + ':remote-trivia', (q) => q.prompt);
    if (result) {
      return result;
    }
  }
  return chooseContent(contentPool('trivia',triviaBank), scope + ':trivia', (q) => q.prompt);
}

// Bounded cache for verified meme attachments. Concurrent callers share one
// download; malformed or unavailable images are suppressed for a short interval.
const memeImages = new Map();
const memeDownloads = new Map();
const failedMemeImages = new Map();
async function verifiedMemeImage(url) {
  const cached = memeImages.get(url);
  if (cached?.until > Date.now()) return cached.attachment;
  if ((failedMemeImages.get(url) ?? 0) > Date.now()) throw Error('Image temporarily unavailable');
  if (memeDownloads.has(url)) return memeDownloads.get(url);
  // Bound concurrent image work during bursts across guilds.
  if (memeDownloads.size >= 8) throw Error('Image service busy');
  const work = downloadAnimalImage(url, ['i.redd.it'], 3500)
    .then(attachment => {
      memeImages.delete(url);
      memeImages.set(url, { attachment, until: Date.now() + 15 * 60000 });
      if (memeImages.size > 24) memeImages.delete(memeImages.keys().next().value);
      return attachment;
    })
    .catch(error => {
      failedMemeImages.set(url, Date.now() + 60000);
      if (failedMemeImages.size > 64) failedMemeImages.delete(failedMemeImages.keys().next().value);
      throw error;
    })
    .finally(() => memeDownloads.delete(url));
  memeDownloads.set(url,work);
  return work;
}

// Forced external mode remains subject to the administrator's environment switch.
// On a provider failure, show a labeled local meme from the same topic.
export async function memeResponse(scope, mode = 'random', preferRemote = randomInt(100) < 60, category = 'random') {
  const selected = Object.hasOwn(memeBanks, category) ? category : 'random';
  const topic = mode === 'meirl' ? 'relatable' : mode === 'casual' ? 'casual' : selected;
  const label = memeCategories.find(c => c.value === topic)?.name ?? 'Random';
  const external = mode === 'external';
  const imageMode = ['image', 'meirl', 'external'].includes(mode) || (['random','casual'].includes(mode) && randomInt(2) === 0);
  const sources = topic === 'random' ? Object.values(memeSources) : [memeSources[topic]].filter(Boolean);
  const externalEnabled = enabled() && providerRule('meme-api.com').enabled!==false && process.env.FUN_EXTERNAL_MEMES === 'true';
  if (imageMode && preferRemote && externalEnabled && sources.length) {
    const primary = chooseContent(sources, scope + ':meme-sources:' + topic);
    const candidates = [primary, ...sources.filter(x => x !== primary)].slice(0,2);
    for (const subreddit of candidates) {
      const load = async () => {
        const raw = await json('https://meme-api.com/gimme/' + subreddit + '/12');
        return (Array.isArray(raw.memes) ? raw.memes : [raw]).map(item => normalizeMeme(item, subreddit));
      };
      // Try another candidate from the cached batch when one CDN image fails.
      const remoteScope = scope + ':remote-memes:' + subreddit;
      for (let attempt = 0; attempt < 2; attempt++) {
        const remote = await remoteBatch('memes:' + subreddit, load, remoteScope, m => m.image);
        if (!remote) break;
        try {
          const attachment = await verifiedMemeImage(remote.image);
          return {
            files: [{ attachment, name: 'nexus-external-meme.jpg' }],
            embeds: [{
              title: emoji('meme') + ' ' + remote.title,
              url: remote.link,
              image: { url: 'attachment://nexus-external-meme.jpg' },
              color: 0x378bff,
              description: 'r/' + remote.subreddit + ' · u/' + remote.author,
              footer: { text: FUN_MEDIA_FOOTER }
            }],
            allowedMentions: { parse: [] }
          };
        } catch {
          // A malformed image or broken CDN path must never appear in Discord.
        }
      }
    }
  }

  const [top, bottom] = chooseContent(contentPool('memes.'+topic,memeBanks[topic]), scope + ':memes:' + topic, row => row.join('|'));
  const footer = (external ? (externalEnabled ? 'External unavailable · local fallback' : 'External memes disabled · local fallback') : 'Original Nexus meme') + ' · ' + label;
  if (imageMode) {
    try {
      const attachment = await renderMeme(top, bottom);
      return {
        embeds: [{
          title: '✦ ' + label + ' meme',
          description: '**' + top + '**\n' + bottom + '\n\n' + footer,
          image: { url: 'attachment://nexus-meme.png' },
          color: 0x378bff,
          footer: { text: FUN_MEDIA_FOOTER }
        }],
        files: [{ attachment, name: 'nexus-meme.png' }],
        allowedMentions: { parse: [] }
      };
    } catch {
      // Text remains usable if native image rendering is unavailable.
    }
  }
  return {
    embeds: [{
      title: '✦ ' + label + ' meme',
      description: '**' + top + '**\n\n' + bottom + '\n\n' + footer,
      color: 0x378bff,
      footer: { text: FUN_MEDIA_FOOTER }
    }],
    allowedMentions: { parse: [] }
  };
}
