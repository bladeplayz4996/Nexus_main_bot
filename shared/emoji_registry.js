// Central Nexus presentation registry. Unicode fallbacks are valid in every guild.
// Optional application emoji IDs can be configured here by the project owner.
export const emojiRegistry = Object.freeze({
  info: { fallback: '◈' }, success: { fallback: '✓' }, error: { fallback: '✕' },
  warning: { fallback: '⚠' }, game: { fallback: '◆' }, fun: { fallback: '✦' },
  meme: { fallback: '🖼️' }, help: { fallback: '📚' }, next: { fallback: '➡️' },
  previous: { fallback: '⬅️' }, message: { fallback: '💬' }, member: { fallback: '👤' },
  moderation: { fallback: '🛡️' }, role: { fallback: '🏷️' }, channel: { fallback: '#' },
  economy: { fallback: '🪙' }, stats: { fallback: '📊' }, voice: { fallback: '🎙️' },
  settings: { fallback: '⚙️' }, log: { fallback: '📋' },
  joke: { fallback: '😄' }, fact: { fallback: '💡' }, trivia: { fallback: '❔' },
  roast: { fallback: '🌶️' }, compliment: { fallback: '✨' }, complaint: { fallback: '📝' },
  join: { fallback: '👋' }, leave: { fallback: '🚪' }, ban: { fallback: '⛔' },
  boost: { fallback: '💎' }, role_reward: { fallback: '🏅' },
  message_edit: { fallback: '✏️' }, message_delete: { fallback: '🗑️' },
  role_update: { fallback: '🏷️' }, channel_update: { fallback: '🔧' },
  ticket: { fallback: '🎫' }, giveaway: { fallback: '🎁' }, shop: { fallback: '🛒' },
  invite: { fallback: '✉️' }, security: { fallback: '🔒' }, webhook: { fallback: '🔗' }
});
let verifiedEmojiIds=new Set(), applicationEmojis=[], aliases={};
export function setApplicationEmojis(items){applicationEmojis=[...items];setAvailableEmojiIds(items.map(e=>e.id));}
export function setEmojiAliases(value){aliases={...value};}
export function setAvailableEmojiIds(ids) { verifiedEmojiIds=new Set(ids??[]); }
export const validEmojiChoice=v=>typeof v==='string'&&(v==='default'||/^\d{17,22}$/.test(v)||v.length<=40&&/^(?:[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0e\ufe0f\u20e3#*0-9]+)$/u.test(v)&&/[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}\u20e3]/u.test(v));
export function explicitEmoji(key) {
  const v=Object.hasOwn(aliases,key)?aliases[key]:null;
  if(!v||v==='default')return null;
  if(/^\d{17,22}$/.test(v)){const e=applicationEmojis.find(e=>e.id===v);return e?'<'+(e.animated?'a':'')+':'+e.name+':'+e.id+'>':null;}
  return validEmojiChoice(v)?v:null;
}
export function emoji(key) {
  const entry = emojiRegistry[key];
  if (!entry) return '';
  if(aliases[key]==='default')return entry.fallback;
  const selected=explicitEmoji(key);if(selected)return selected;
  const custom=applicationEmojis.find(e=>[key,'nexus_'+key,'nx_'+key].includes(e.name));
  if(custom)return '<'+(custom.animated?'a':'')+':'+custom.name+':'+custom.id+'>';
  return /^\d{17,20}$/.test(entry.id ?? '') && verifiedEmojiIds.has(entry.id) ? '<'+(entry.animated?'a':'')+':'+(entry.name ?? key)+':'+entry.id+'>' : entry.fallback;
}
export const FUN_MEDIA_FOOTER = 'NEXUS・Fun Media';
export function funMedia(payload) {
  return { ...payload, embeds: (payload.embeds ?? []).map(embed => {
    const { timestamp, ...rest } = embed;
    const source = /^NEXUS • (.+(?:photo|illustration|fallback).*)$/i.exec(rest.footer?.text ?? '')?.[1];
    const description = source ? [rest.description, 'Source: ' + source].filter(Boolean).join('\n\n').slice(0,4096) : rest.description;
    return { ...rest, ...(description ? { description } : {}), footer: { text: FUN_MEDIA_FOOTER } };
  }) };
}

export function logEmoji(event) {
  const selected=explicitEmoji('log:'+event);if(selected)return selected;
  if (event === 'member_join') return emoji('join');
  if (event === 'member_leave') return emoji('leave');
  if (event.includes('ban')) return emoji('ban');
  if (event.includes('boost')) return emoji('boost');
  if (event === 'message_edit') return emoji('message_edit');
  if (event.includes('message') && event.includes('delete')) return emoji('message_delete');
  const family=event.split('_')[0];
  return emoji(({message:'message',role:'role_update',channel:'channel_update',moderation:'moderation',native:'security',automod:'security',economy:'economy',shop:'shop',voice:'voice',ticket:'ticket',invite:'invite',webhook:'webhook',giveaway:'giveaway',member:'member'})[family]??'log');
}
