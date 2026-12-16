import {providerRule} from './owner_controls.js';
// External fetches are limited to the provider hosts explicitly admitted here.
const allowed = new Set([
  'api.some-random-api.com',
  'api.artic.edu','images-api.nasa.gov','www.themealdb.com',
  'dog.ceo', 'random.dog', 'api.thecatapi.com', 'icanhazdadjoke.com',
  'randomfox.ca',
  'api.inaturalist.org',
  'www.youtube.com', 'www.googleapis.com', 'youtube.googleapis.com', 'accounts.spotify.com', 'api.spotify.com', 'secure.soundcloud.com', 'api.soundcloud.com', 'api.deezer.com', 'oauth.reddit.com',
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
  const { timeoutMs = 10000, maxTimeoutMs = 10000, includeErrorReason = false, ...requestOptions } = options;
  const response = await fetch(u, {
    ...requestOptions,
    redirect: 'error',
    signal: AbortSignal.timeout(Math.max(1000, Math.min(10000, maxTimeoutMs, rule.timeoutMs??timeoutMs)))
  });
  if (!response.ok) {
    const error = Object.assign(Error('Provider HTTP ' + response.status),{status:response.status});
    // Read only a bounded provider error and retain a machine-readable reason,
    // never the request URL, API key or provider error text.
    if(includeErrorReason && response.body) {
      const reader=response.body.getReader(),chunks=[];let size=0;
      try {
        while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>32768){await reader.cancel();break;}chunks.push(Buffer.from(value));}
        if(size<=32768){const envelope=JSON.parse(Buffer.concat(chunks).toString('utf8')).error;
          const reasons=[...(envelope?.details??[]).map(x=>x?.reason),...(envelope?.errors??[]).map(x=>x?.reason)];
          error.providerReasons=reasons.filter(x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x));
        }
      }catch{}
    } else await response.body?.cancel().catch(()=>{});
    throw error;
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
