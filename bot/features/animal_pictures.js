import { downloadAnimalImage } from './image_download.js';
export { downloadAnimalImage } from './image_download.js';
import { createHash, randomInt } from 'node:crypto';
import { fetchProvider } from '../global_addons/safe_url.js';
import { chooseContent } from './fun_content.js';
import { renderAnimalArt } from './animal_art.js';

const speciesList = ['dog', 'cat', 'fox', 'panda', 'bird', 'capybara', 'insect','aww'];
const maxCachePhotos = 4;
const requestTimeout = 3000;

// A provider may only return known HTTPS CDN domains; no arbitrary URL fetches.
const sraHosts = ['i.imgur.com', 'cdn.some-random-api.com', 'api.some-random-api.com', 'some-random-api.com'];
const sra = species => ({
  name: 'Some Random API',
  url: 'https://api.some-random-api.com/animal/' + species,
  hosts: sraHosts,
  image: data => data?.image
});

// Independent wildlife-photo fallback. Restrict to reusable photos with
// explicit licensing; credit and observation link are carried into the embed.
const wildlife = (taxon) => ({
  name: 'iNaturalist',
  url: 'https://api.inaturalist.org/v1/observations?' + new URLSearchParams({
    taxon_name: taxon, quality_grade: 'research', photos: 'true',
    photo_license: 'cc0,cc-by', per_page: '12', order_by: 'created_at'
  }),
  hosts: ['inaturalist-open-data.s3.amazonaws.com', 'static.inaturalist.org'],
  image: data => {
    const options = (Array.isArray(data?.results) ? data.results : []).flatMap(observation =>
      (Array.isArray(observation.photos) ? observation.photos : [])
        .filter(photo => ['cc0', 'cc-by'].includes(photo.license_code) &&
          typeof photo.url === 'string' && (photo.license_code === 'cc0' || typeof photo.attribution === 'string'))
        .map(photo => ({
          url: photo.url.replace(/\/square\.(jpg|jpeg|png|webp)$/i, '/medium.$1'),
          attribution: (photo.attribution || 'CC0 public-domain dedication').slice(0, 400),
          license: photo.license_code.toUpperCase(),
          link: /^\d+$/.test(String(observation.id)) ? 'https://www.inaturalist.org/observations/' + observation.id : null
        }))
    );
    return options.length ? options[randomInt(options.length)] : null;
  }
});

const providers = {
  aww: [
    { name: 'CATAAS · cute cats', url: 'https://cataas.com/cat/cute?width=960', hosts: ['cataas.com'], direct: true },
    { name: 'CATAAS · kittens', url: 'https://cataas.com/cat/kitten?width=960', hosts: ['cataas.com'], direct: true },
    ...['corgi/cardigan', 'pomeranian', 'shiba'].map(breed => ({
      name: 'Dog CEO · small dogs', url: 'https://dog.ceo/api/breed/' + breed + '/images/random',
      hosts: ['images.dog.ceo'], image: data => data?.status === 'success' ? data.message : null
    })),
    wildlife('Oryctolagus cuniculus'),
    wildlife('Ailurus fulgens'),
    wildlife('Hydrochoerus hydrochaeris')
  ],
  dog: [
    { name: 'Dog CEO', url: 'https://dog.ceo/api/breeds/image/random', hosts: ['images.dog.ceo'], image: data => data?.status === 'success' ? data.message : null },
    { name: 'Random Dog', url: 'https://random.dog/woof.json?include=jpg,jpeg,png', hosts: ['random.dog'], image: data => data?.url },
    sra('dog')
  ],
  cat: [
    { name: 'CATAAS', url: 'https://cataas.com/cat?width=960', hosts: ['cataas.com'], direct: true },
    { name: 'The Cat API', url: 'https://api.thecatapi.com/v1/images/search', hosts: ['cdn2.thecatapi.com'], image: data => data?.[0]?.url },
    sra('cat')
  ],
  fox: [
    { name: 'RandomFox', url: 'https://randomfox.ca/floof/', hosts: ['randomfox.ca'], image: data => data?.image },
    sra('fox')
  ],
  bird: [
    sra('bird'),
    wildlife('Aves')
  ],
  panda: [sra('panda'), wildlife('Ailuropoda melanoleuca')],
  capybara: [wildlife('Hydrochoerus hydrochaeris')],
  insect: [wildlife('Insecta')]
};

async function fromProvider(provider) {
  let url = provider.url;
  let attribution = null;
  if (!provider.direct) {
    const data = JSON.parse(await fetchProvider(provider.url, {
      timeoutMs: requestTimeout,
      headers: { Accept: 'application/json', 'User-Agent': 'NEXUSBot/17.1.0' }
    }));
    const image = provider.image(data);
    if (image && typeof image === 'object') {
      attribution = image;
      url = image.url;
    } else {
      url = image;
    }
  }
  const attachment = await downloadAnimalImage(url, provider.hosts);
  return { attachment, source: provider.name, attribution, id: createHash('sha256').update(attachment).digest('hex') };
}

// Bounded, per-species cache: no MySQL writes and at most 20 normalized photos.
// One shared in-flight request per animal prevents concurrent API bursts.
const cache = new Map();
function stateFor(species) {
  if (!cache.has(species)) cache.set(species, { photos: [], pending: null, retryAt: 0, nextAt: 0, cursor: species === 'aww' ? randomInt(providers[species].length) : 0 });
  return cache.get(species);
}
async function refresh(species, state) {
  if (state.pending) return state.pending;
  if (Date.now() < Math.max(state.retryAt, state.nextAt)) return null;
  state.pending = (async () => {
    const list = providers[species];
    const start = species === 'aww' ? state.cursor++ % list.length : 0;
    // Rotate cute animals instead of repeatedly returning a single species.
    for (let offset = 0; offset < Math.min(list.length, 3); offset++) {
      const provider = list[(start + offset) % list.length];
      try {
        const result = await fromProvider(provider);
        state.photos = [result, ...state.photos.filter(p => p.id !== result.id)].slice(0, maxCachePhotos);
        state.nextAt = Date.now() + 15000;
        state.retryAt = 0;
        return result;
      } catch {
        // Never publish a broken URL; try the next provider.
      }
    }
    state.retryAt = Date.now() + 30_000;
    return null;
  })().finally(() => { state.pending = null; });
  return state.pending;
}

export async function animalPicture(species, guildId) {
  if (!speciesList.includes(species)) throw new Error('Unknown animal');
  const state = stateFor(species);
  const enabled=process.env.FUN_EXTERNAL_CONTENT!=='false';
  const fresh = enabled?await refresh(species, state):null;
  const photo = enabled && state.photos.length ? chooseContent(state.photos, guildId + ':animal:' + species, p => p.id) : null;
  const name = species[0].toUpperCase() + species.slice(1);
  const filename = 'nexus-' + species + (photo ? '.jpg' : '.png');
  const fallback = species === 'aww' ? chooseContent(['cat','dog','fox','panda','capybara'], guildId + ':aww-art') : species;
  const attachment = photo?.attachment ?? await renderAnimalArt(fallback);
  return {
    embeds: [{
      title: (photo ? '✦ ' : '◇ ') + (species === 'aww' ? 'Aww · Little companions' : name + ' gallery'),
      description: photo ? (species==='aww'?'A little dose of wholesome animal cuteness.':'A random ' + species + ' picture for your day.') : 'An original Nexus ' + fallback + ' illustration while photo providers are unavailable.',
      ...(photo?.attribution ? { fields: [{ name: 'Photo credit', value: photo.attribution.attribution + ' · ' + photo.attribution.license + (photo.attribution.link ? ' · [Source](' + photo.attribution.link + ')' : '') }] } : {}),
      color: 0x378bff,
      image: { url: 'attachment://' + filename },
      footer: { text: 'NEXUS • ' + (photo ? photo.source + (fresh ? ' • Photo' : ' • Cached photo') : 'Original illustration • Offline fallback') }
    }],
    files: [{ attachment, name: filename }],
    allowedMentions: { parse: [], repliedUser: false }
  };
}
