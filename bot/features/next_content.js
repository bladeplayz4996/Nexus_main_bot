import {interactions} from '../../shared/social_game_settings.js';
import {gifLibrary,selectInteractionGif} from './social_gifs.js';
import {config} from '../global_addons/config_service.js';
import {cooldown as socialCooldown} from '../global_addons/cooldown_manager.js';
import {xmlCardText,truncateCardText} from './card_text.js';
import { downloadAnimalImage } from './animal_pictures.js';
import { randomInt } from 'node:crypto';
import sharp from 'sharp';
import { fetchProvider } from '../global_addons/safe_url.js';
import { reply, requireThat, text, target } from '../commands/common.js';
import { socialAllowed } from './social_relationships.js';
import { getCompliment, getRoast, memeResponse } from './fun_content.js';
const cache = new Map(),
  pending = new Map(),
  cooldown = new Map();
export async function providerJSON(url, ttl = 300000) {
  const host = new URL(url).hostname,
    now = Date.now(),
    hit = cache.get(url);
  if (hit && hit.until > now) return hit.data;
  if (pending.has(url)) return pending.get(url);
  if ((cooldown.get(host) ?? 0) > now) {
    if (hit) return hit.data;
    throw new Error('Provider temporarily unavailable');
  }
  const run = (async () => {
    try {
      const data = JSON.parse(await fetchProvider(url, {
        timeoutMs: 4500,
        headers: {
          Accept: 'application/json',
          'User-Agent': host==='musicbrainz.org'?'NEXUS/17.1.0 ('+(process.env.MUSICBRAINZ_CONTACT||'NEXUS Discord bot')+')':'NEXUS/17.1.0'
        }
      }));
      if (cache.size >= 250) cache.delete(cache.keys().next().value);
      cache.set(url, {
        data,
        until: Date.now() + ttl
      });
      return data;
    } catch (e) {
      cooldown.set(host, Date.now() + 30000);
      if (hit) return hit.data;
      throw e;
    } finally {
      pending.delete(url);
    }
  })();
  pending.set(url, run);
  return run;
}
const clean = (v, max = 500) => String(v ?? '').replace(/[\x00-\x1f]/g, ' ').slice(0, max);
const https = (s, hosts) => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && hosts.includes(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
};
const esc = s => xmlCardText(truncateCardText(s,120));
export async function illustratedCard(title, subtitle, style = 'art') {
  const colors = {
    art: '#6d57aa',
    space: '#123b69',
    food: '#9c563a',
    tech: '#145f76',
    nature: '#226550',
    anime: '#763a7f',
    pokecard: '#bb8229',
    yugioh: '#7353aa'
  };
  const c = colors[style] ?? '#195c98';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="840" height="480"><defs><radialGradient id="a"><stop stop-color="' + c + '"/><stop offset="1" stop-color="#0a1324"/></radialGradient></defs><rect width="840" height="480" rx="24" fill="url(#a)"/><g fill="none" stroke="#79c9ff" opacity=".4" stroke-width="2"><circle cx="420" cy="215" r="135"/><circle cx="420" cy="215" r="170"/><path d="M60 200 L420 40 780 200 420 385Z"/></g><path fill="#79c9ff" opacity=".8" d="M420 110l90 105-90 105-90-105z"/><rect x="30" y="350" width="780" height="100" rx="16" fill="#0a1324"/><text x="420" y="393" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="bold" fill="white">' + esc(title) + '</text><text x="420" y="427" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#b8d4ec">' + esc(subtitle) + '</text></svg>';
  return {
    files: [{
      attachment: await sharp(Buffer.from(svg)).png().toBuffer(),
      name: 'nexus-card.png'
    }],
    embeds: [{
      title: clean(title, 256),
      color: 0x378bff,
      image: {
        url: 'attachment://nexus-card.png'
      }
    }]
  };
}
export async function interactionAction(i, action) {
 const u=target(i), c=await config(i.guildId,'social');
 requireThat(c.enabled&&(!c.channels.length||c.channels.includes(i.channelId)),'Social interactions are disabled in this channel.');
 requireThat(u.id===i.user.id||await socialAllowed(i.guildId,u.id),'This member has not opted into social interactions.');
 requireThat(!c.cooldown||await socialCooldown(i.guildId,'social:interaction',i.user.id,c.cooldown),'Please wait before sending another interaction.');
 const definition=interactions[action];requireThat(definition,'Unknown interaction');
 const embed={title:'Social · '+definition[1],description:'**'+clean(i.user.username,80)+'** '+definition[3]+' **'+clean(u.username,80)+'**.',color:0x9c83ed};
 const custom=(await config(i.guildId,'social_gifs')).interactions?.[action];
 const defaults=custom?.mode==='replace'?[]:await gifLibrary(action);
 const result=selectInteractionGif(custom,defaults);
 if(result){embed.image={url:result.url};embed.footer={text:result.provider+(result.title?' · '+result.title:'')}}
 return reply(i,{embeds:[embed],allowedMentions:{parse:[]}});
}
export async function mediaSearch(i, kind) {
  const query = encodeURIComponent(text(i, 'query').trim().slice(0, 100));
  let data,
    results = [];
  try {
    if (kind === 'anime') {
      data = await providerJSON('https://api.jikan.moe/v4/anime?q=' + query + '&sfw=true&limit=5');
      results = (data.data ?? []).filter(x => !['Rx - Hentai', 'R+ - Mild Nudity'].includes(x.rating)).map(x => ({
        title: x.title,
        desc: x.synopsis,
        url: https(x.url, ['myanimelist.net']),
        image: https(x.images?.jpg?.image_url, ['cdn.myanimelist.net'])
      }));
    } else {
      data = await providerJSON('https://itunes.apple.com/search?term=' + query + '&entity=' + {
        app: 'software',
        song: 'song',
        movie: 'movie'
      }[kind] + '&limit=5&explicit=No');
      results = (data.results ?? []).filter(x => x.trackExplicitness !== 'explicit' && !['R', 'NC-17', 'Explicit'].includes(x.contentAdvisoryRating)).map(x => ({
        title: x.trackName,
        desc: (x.longDescription ?? x.artistName ?? '') + ' · ' + (x.primaryGenreName ?? ''),
        url: https(x.trackViewUrl, ['apps.apple.com', 'music.apple.com', 'itunes.apple.com', 'tv.apple.com']),
        image: null
      }));
    }
  } catch {
    return reply(i, 'The search provider is temporarily unavailable. Try again in a minute.');
  }
  if (!results.length) return reply(i, 'No matching public results found.');
  return reply(i, {
    embeds: results.slice(0, 5).map(x => ({
      title: clean(x.title, 250),
      description: clean(x.desc, 700) || 'No description supplied.',
      ...(x.url ? {
        url: x.url
      } : {}),
      ...(x.image ? {
        thumbnail: {
          url: x.image
        }
      } : {}),
      color: 0x378bff
    }))
  });
}
export async function xkcd(i) {
  try {
    requireThat(process.env.FUN_EXTERNAL_CONTENT !== 'false','External content disabled');
    const latest = await providerJSON('https://xkcd.com/info.0.json', 3600000);
    const n = randomInt(1, Math.max(2, latest.num + 1));
    const r = await providerJSON('https://xkcd.com/' + (n === 404 ? 403 : n) + '/info.0.json', 86400000);
    const image = https(r.img, ['imgs.xkcd.com']);
    requireThat(image, 'Comic unavailable.');
    const attachment = await downloadAnimalImage(image,['imgs.xkcd.com']);
    return reply(i, {
      files:[{attachment,name:'nexus-xkcd.jpg'}],
      embeds: [{
        title: clean(r.title, 200),
        url: 'https://xkcd.com/' + r.num + '/',
        image: {
          url: 'attachment://nexus-xkcd.jpg'
        },
        description: clean(r.alt, 1000),
        footer: {
          text: 'xkcd · Randall Munroe'
        },
        color: 0x378bff
      }]
    });
  } catch {
    return reply(i, {
      embeds: [{
        title: 'xkcd',
        description: 'Comic feed is unavailable. [Browse a random comic](https://c.xkcd.com/random/comic/).',
        color: 0x378bff
      }]
    });
  }
}
const mediaCache=new Map(), mediaPending=new Map(), mediaRetry=new Map();
const pickMedia=items=>items?.length?items[randomInt(items.length)]:null;
export async function categoryCandidates(kind){
  if(kind==='art'){
    const topics=['landscape','flowers','portrait','ocean','mountains','abstract','architecture'];
    const topic=topics[randomInt(topics.length)];
    const res=await providerJSON('https://api.artic.edu/api/v1/artworks/search?q='+encodeURIComponent(topic)+'&query[term][is_public_domain]=true&limit=30&fields=id,title,artist_display,image_id,is_public_domain',600000);
    return (res.data??[]).filter(x=>x.is_public_domain===true&&/^[a-f0-9-]{36}$/i.test(x.image_id??'')).map(x=>({url:'https://www.artic.edu/iiif/2/'+x.image_id+'/full/843,/0/default.jpg',hosts:['www.artic.edu'],credit:clean(x.artist_display,180)+' · Art Institute of Chicago · Public domain',title:clean(x.title,200),source:'https://www.artic.edu/artworks/'+Number(x.id)}));
  }
  if(kind==='space'||kind==='tech'||kind==='nature'){
    const queries={
      space:['nebula','galaxy','planet','star cluster','moon'],
      tech:['spacecraft','robotics','satellite','telescope','space station'],
      nature:['earth mountains','ocean','glaciers','forest','desert','earth clouds']
    }[kind];
    const query=queries[randomInt(queries.length)];
    const res=await providerJSON('https://images-api.nasa.gov/search?media_type=image&page_size=25&q='+encodeURIComponent(query),600000);
    return (res.collection?.items??[]).flatMap(x=>{
      const item=x.data?.[0],url=x.links?.find(l=>l.rel==='preview')?.href;
      if(!item||!https(url,['images-assets.nasa.gov'])||!/^[A-Za-z0-9_.-]+$/.test(item.nasa_id??''))return [];
      return [{url,hosts:['images-assets.nasa.gov'],title:clean(item.title,180),credit:'NASA Image and Video Library'+(item.photographer?' · '+clean(item.photographer,120):''),source:'https://images.nasa.gov/details/'+item.nasa_id}];
    });
  }
  if(kind==='food'){
    const res=await providerJSON('https://www.themealdb.com/api/json/v1/1/random.php',7500);
    return (res.meals??[]).filter(x=>https(x.strMealThumb,['www.themealdb.com'])).map(x=>({url:x.strMealThumb,hosts:['www.themealdb.com'],title:clean(x.strMeal,180),credit:'TheMealDB · recipe photo',source:'https://www.themealdb.com/meal/'+Number(x.idMeal)}));
  }
  if(kind==='anime'){
    const res=await providerJSON('https://nekos.best/api/v2/neko?amount=8',60000);
    return (res.results??[]).filter(x=>https(x.url,['nekos.best','cdn.nekos.best'])).map(x=>({url:x.url,hosts:['nekos.best','cdn.nekos.best'],title:'Anime illustration',credit:clean(x.artist_name||'Artist not supplied',120)+' · nekos.best',source:'https://nekos.best/'}));
  }
  return [];
}
export async function categoryPicture(kind){
  if(process.env.FUN_EXTERNAL_CONTENT==='false')return null;
  const cached=mediaCache.get(kind)??[];
  if(mediaPending.has(kind))return mediaPending.get(kind);
  if(Date.now()<(mediaRetry.get(kind)??0))return pickMedia(cached);
  const run=(async()=>{
    try{
      const candidates=await categoryCandidates(kind);
      const unused=candidates.filter(c=>!cached.some(x=>x.url===c.url));
      const available=[...(unused.length?unused:candidates)];
      let result=null;
      // One invalid thumbnail must not block the entire photo category.
      for(let attempt=0; attempt<3 && available.length; attempt++){
        const selected=available.splice(randomInt(available.length),1)[0];
        try{
          const attachment=await downloadAnimalImage(selected.url,selected.hosts,3000);
          result={...selected,attachment};
          break;
        }catch{}
      }
      if(!result)throw Error('No usable source');
      mediaCache.set(kind,[result,...cached.filter(x=>x.url!==result.url)].slice(0,4));
      mediaRetry.set(kind,Date.now()+3000);
      return result;
    }catch{
      mediaRetry.set(kind,Date.now()+30000);return pickMedia(cached);
    }finally{mediaPending.delete(kind);}
  })();
  mediaPending.set(kind,run);return run;
}
export async function imageCategory(i,kind){
  const result=await categoryPicture(kind);
  if(result)return reply(i,{files:[{attachment:result.attachment,name:'nexus-image.jpg'}],embeds:[{title:result.title||kind,description:result.credit+' · [Source]('+result.source+')',image:{url:'attachment://nexus-image.jpg'},color:0x378BFF}],allowedMentions:{parse:[]}});
  return reply(i,await illustratedCard(kind[0].toUpperCase()+kind.slice(1),'Original Nexus illustration · provider unavailable',kind));
}
export async function colourChallenge(i) {
  const answer = randomInt(0x1000000);
  const values = [answer];
  while (values.length < 4) {
    const n = randomInt(0x1000000);
    if (!values.includes(n)) values.push(n);
  }
  for (let n = values.length - 1; n > 0; n--) {
    const j = randomInt(n + 1);
    [values[n], values[j]] = [values[j], values[n]];
  }
  const hex = n => n.toString(16).padStart(6, '0').toUpperCase();
  const expires = Date.now() + 60000;
  return reply(i, {
    embeds: [{
      title: 'Colour challenge',
      description: 'Which hexadecimal value matches this embed accent?',
      color: answer
    }],
    components: [{
      type: 1,
      components: values.map(n => ({
        type: 2,
        style: 2,
        label: '#' + hex(n),
        custom_id: 'nx:colour:' + i.user.id + ':' + expires + ':' + answer + ':' + n
      }))
    }]
  });
}
export async function colourInteraction(i) {
  const [,, owner, expires, answer, chosen] = i.customId.split(':');
  requireThat(owner === i.user.id, 'This challenge belongs to another member.');
  requireThat(Number(expires) > Date.now(), 'This challenge has expired.');
  const correct = answer === chosen;
  return i.update({
    embeds: [{
      title: correct ? 'Correct!' : 'Not quite!',
      description: 'The correct answer was **#' + Number(answer).toString(16).padStart(6, '0').toUpperCase() + '**.',
      color: Number(answer)
    }],
    components: [],
    allowedMentions: {
      parse: []
    }
  });
}
