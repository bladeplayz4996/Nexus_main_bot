import { config } from '../global_addons/config_service.js';
import { q } from '../global_addons/db.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { fetchProvider as fetchSafe } from '../global_addons/safe_url.js';

const xmlText = (s, key) =>
  s
    .match(new RegExp('<' + key + '>([^<]*)</' + key + '>'))?.[1]
    ?.replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>') ?? '';

export async function feed(g, k) {
  const c = await config(g.id, k);
  if (!c.enabled) {
    return;
  }
  let entry;
  if (k === 'youtube') {
    if (!/^UC[A-Za-z0-9_-]{22}$/.test(c.creator)) {
      throw Error('Invalid YouTube channel ID');
    }
    const xml = await fetchSafe('https://www.youtube.com/feeds/videos.xml?channel_id=' + c.creator);
    const raw = xml.match(/<entry>[\s\S]*?<\/entry>/)?.[0];
    if (!raw) {
      return;
    }
    const video = xmlText(raw, 'yt:videoId');
    if (!/^[\w-]{11}$/.test(video)) {
      return;
    }
    entry = {
      id: video,
      title: xmlText(raw, 'title'),
      url: 'https://www.youtube.com/watch?v=' + video,
      name: c.creator
    };
  } else {
    if (!process.env.TWITCH_CLIENT_ID || !process.env.TWITCH_CLIENT_SECRET) {
      throw Error('Twitch credentials not configured');
    }
    if (!/^[a-zA-Z0-9_]{1,25}$/.test(c.creator)) {
      throw Error('Invalid Twitch login');
    }
    const token = JSON.parse(
      await fetchSafe('https://id.twitch.tv/oauth2/token', {
        method: 'POST',
        body: new URLSearchParams({
          client_id: process.env.TWITCH_CLIENT_ID,
          client_secret: process.env.TWITCH_CLIENT_SECRET,
          grant_type: 'client_credentials'
        })
      })
    ).access_token;
    const row = JSON.parse(
      await fetchSafe('https://api.twitch.tv/helix/streams?user_login=' + c.creator, {
        headers: { 'Client-ID': process.env.TWITCH_CLIENT_ID, Authorization: 'Bearer ' + token }
      })
    ).data[0];
    if (!row) {
      return;
    }
    entry = {
      id: row.id,
      title: row.title,
      url: 'https://www.twitch.tv/' + c.creator,
      name: row.user_name
    };
  }
  const id = k + ':' + c.creator;
  const last = (await q('record.feed_cursor.get', [g.id, id])).rows[0];
  if (last?.data.id === entry.id) {
    return;
  }
  if (last) {
    const ch = await g.channels.fetch(c.channel);
    if (!ch?.isSendable()) {
      throw Error('Destination unavailable');
    }
    await ch.send(
      await renderGuildMessage(
        c.message,
        context(g, null, ch, {
          platform: k,
          'creator.name': entry.name,
          title: entry.title,
          url: entry.url
        })
      )
    );
  }
  await q('record.feed_cursor.upsert', [
    g.id,
    id,
    JSON.stringify({ id: entry.id }),
    g.client.user.id
  ]);
}
