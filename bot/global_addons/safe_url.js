import {providerRule} from './owner_controls.js';
// External fetches are limited to the provider hosts explicitly admitted here.
const allowed = new Set([
  'api.some-random-api.com',
  'api.artic.edu','images-api.nasa.gov','www.themealdb.com',
  'dog.ceo', 'random.dog', 'api.thecatapi.com', 'icanhazdadjoke.com',
  'randomfox.ca',
  'api.inaturalist.org',
  'www.youtube.com', 'www.googleapis.com', 'accounts.spotify.com', 'api.spotify.com', 'secure.soundcloud.com', 'api.soundcloud.com', 'api.deezer.com', 'oauth.reddit.com',
  'id.twitch.tv',
  'api.twitch.tv',
  'www.reddit.com',
  'v2.jokeapi.dev',
  'opentdb.com',
  'meme-api.com', 'commons.wikimedia.org', 'nekos.best', 'api.jikan.moe', 'musicbrainz.org', 'api.tvmaze.com', 'itunes.apple.com', 'xkcd.com'
]);

export async function fetchProvider(url, options = {}) {
  const u = new URL(url);
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    u.port ||
    !(
      allowed.has(u.hostname) ||
      (process.env.RSS_ALLOWED_HOSTS ?? '')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .includes(u.hostname)
    )
  ) {
    throw Error('Unsupported provider URL');
  }
  const rule=providerRule(u.hostname);if(rule.enabled===false)throw Error('Provider disabled by bot owner');
  const { timeoutMs = 10000, ...requestOptions } = options;
  const response = await fetch(u, {
    ...requestOptions,
    redirect: 'error',
    signal: AbortSignal.timeout(Math.max(1000, Math.min(10000, rule.timeoutMs??timeoutMs)))
  });
  if (!response.ok) {
    throw Error('Provider HTTP ' + response.status);
  }
  const reader = response.body.getReader(),
    chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.length;
    if (size > 2000000) {
      await reader.cancel();
      throw Error('Provider response too large');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString('utf8');
}
