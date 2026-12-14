import { config } from '../global_addons/config_service.js';
import { reply, requireThat, text, num } from '../commands/common.js';

const get = async (url) => {
  let r;
  try {
    r = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      redirect: 'error',
      headers: { 'User-Agent': 'NEXUS-Discord-Bot/3.1', Accept: 'application/json' }
    });
  } catch {
    throw new Error('Provider unavailable');
  }
  requireThat(r.ok, 'Provider unavailable or result not found');
  const body = await r.text();
  requireThat(body.length < 1000000, 'Provider returned oversized result');
  return JSON.parse(body);
};

export async function lookup(i, op) {
  const c = await config(i.guildId, 'utility_plus');
  requireThat(c.enabled && c[op], 'This lookup is disabled');
  const value = (text(i, 'query') ?? '').trim().slice(0, 500);
  if (op === 'timezone') {
    requireThat(value.length <= 100, 'Invalid time zone');
    try {
      return reply(
        i,
        new Intl.DateTimeFormat('en-GB', {
          timeZone: value,
          dateStyle: 'full',
          timeStyle: 'long'
        }).format(new Date())
      );
    } catch {
      requireThat(false, 'Use an IANA time zone, for example Asia/Kolkata');
    }
  }
  if (op === 'weather') {
    const geo = await get(
      'https://geocoding-api.open-meteo.com/v1/search?' +
        new URLSearchParams({ name: value, count: '1', language: 'en' })
    );
    const loc = geo.results?.[0];
    requireThat(loc, 'City not found');
    const r = await get(
      'https://api.open-meteo.com/v1/forecast?' +
        new URLSearchParams({
          latitude: String(loc.latitude),
          longitude: String(loc.longitude),
          current: 'temperature_2m,relative_humidity_2m,wind_speed_10m',
          timezone: 'auto'
        })
    );
    return reply(
      i,
      loc.name +
        ', ' +
        (loc.country ?? '') +
        ' · ' +
        r.current.temperature_2m +
        '°C · humidity ' +
        r.current.relative_humidity_2m +
        '% · wind ' +
        r.current.wind_speed_10m +
        ' km/h · Open-Meteo'
    );
  }
  if (op === 'dictionary') {
    requireThat(/^[a-zA-Z-]{1,50}$/.test(value), 'Use one English word');
    const r = await get(
      'https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(value)
    );
    const e = r[0];
    return reply(
      i,
      e.word +
        ' — ' +
        e.meanings
          .slice(0, 3)
          .map((m) => m.partOfSpeech + ': ' + m.definitions[0].definition)
          .join('\n')
          .slice(0, 1800)
    );
  }
  if (op === 'github') {
    requireThat(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value), 'Enter owner/repository');
    const r = await get(
      'https://api.github.com/repos/' + value.split('/').map(encodeURIComponent).join('/')
    );
    return reply(
      i,
      r.full_name +
        ' · ' +
        (r.description ?? 'No description') +
        ' · ⭐ ' +
        r.stargazers_count +
        ' · ' +
        r.html_url
    );
  }
  if (op === 'steam') {
    requireThat(/^\d{1,10}$/.test(value), 'Enter Steam numeric app ID');
    const r = await get(
      'https://store.steampowered.com/api/appdetails?' +
        new URLSearchParams({ appids: value, filters: 'basic' })
    );
    const e = r[value];
    requireThat(e?.success, 'App not found');
    return reply(
      i,
      e.data.name +
        ' · ' +
        (e.data.is_free ? 'Free to play' : 'See store for pricing') +
        ' · https://store.steampowered.com/app/' +
        value
    );
  }
  if (op === 'translate') {
    const lang = text(i, 'language');
    requireThat(/^[a-z]{2}\|[a-z]{2}$/.test(lang), 'Use language pair like en|fr');
    const r = await get(
      'https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: value, langpair: lang })
    );
    requireThat(
      r.responseStatus === 200 && r.responseData?.translatedText,
      'Translation unavailable'
    );
    return reply(i, String(r.responseData.translatedText).slice(0, 1900) + '\nProvider: MyMemory');
  }
}
