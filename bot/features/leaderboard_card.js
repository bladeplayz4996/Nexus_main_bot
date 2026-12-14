import sharp from 'sharp';
import { avatarPng } from './member_cards.js';
import { xpProgress } from './rank_card.js';
import {config} from '../global_addons/config_service.js';
import {AppError} from '../global_addons/error_logger.js';
import { getDatabase } from '../global_addons/db.js';

const WIDTH = 1000;
const ROW_HEIGHT = 83;
const ROW_START = 196;
const AVATAR_SIZE = 56;
const MAX_ROWS = 10;

const labels = {
  all: 'ALL-TIME LEADERBOARD',
  weekly: 'WEEKLY HIGHLIGHTS',
  monthly: 'MONTHLY HIGHLIGHTS'
};

import {xmlCardText as xml,cardText,graphemes} from './card_text.js';

// Keep dynamic Unicode names inside the name column, even on narrow previews.
function shorten(value, maxUnits) {
  const chars = graphemes(cardText(value));
  let used = 0;
  let output = '';
  for (const char of chars) {
    const units = /^[MW@%mw]$/.test(char) ? 1.7 : /^[\x20-\x7e]$/.test(char) ? 1 : 1.9;
    if (used + units > maxUnits) return output.trimEnd() + '…';
    output += char;
    used += units;
  }
  return output || 'Unknown member';
}

const number = value => Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
const formatted = value => number(value).toLocaleString('en-US');
const displayXP = value => number(value) >= 1e9
  ? Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(number(value))
  : formatted(value);

export function rankingPeriod(kind, now = new Date()) {
  if (kind === 'monthly') return now.toISOString().slice(0, 7);
  if (kind === 'weekly') {
    const monday = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - ((now.getUTCDay() + 6) % 7)
    ));
    return monday.toISOString().slice(0, 10);
  }
  if (kind === 'all') return null;
  throw new Error('Unknown ranking period');
}

function periodLabel(kind, period) {
  if (kind === 'weekly') {
    const first = new Date(period + 'T00:00:00Z');
    const last = new Date(first.getTime() + 6 * 86400000);
    return first.toISOString().slice(0, 10) + ' — ' + last.toISOString().slice(0, 10) + ' UTC';
  }
  if (kind === 'monthly') return period + ' · UTC month';
  return 'Lifetime experience · All ranked members';
}

// The Discord API already caches users. Bound the wait when a missing user
// needs a REST lookup, so disconnected/deleted accounts do not block rendering.
async function resolveUser(guild, id) {
  const member = guild.members?.cache?.get(id);
  if (member) return { name: member.displayName || member.user?.username, user: member };
  let user = guild.client?.users?.cache?.get(id);
  if (!user && guild.client?.users?.fetch) {
    let timer;
    try {
      user = await Promise.race([
        guild.client.users.fetch(id),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), 3500); })
      ]);
    } catch {
      user = null;
    } finally {
      clearTimeout(timer);
    }
  }
  return { name: user?.globalName || user?.username, user };
}

export async function resolveLeaderboardEntries(guild, rows) {
  const entries = [];
  const limited = rows.slice(0, MAX_ROWS);
  // Limit concurrent Discord REST and avatar CDN requests.
  for (let start = 0; start < limited.length; start += 5) {
    const batch = await Promise.all(limited.slice(start, start + 5).map(async row => {
      const { name, user } = await resolveUser(guild, row.user_id);
      return {
        name: name || 'Member ' + row.user_id,
        xp: row.xp,
        totalXP: row.totalXP ?? row.xp,
        avatar: user ? await avatarPng(user, AVATAR_SIZE, 'circle') : null
      };
    }));
    entries.push(...batch);
  }
  return entries;
}

// Keep lifetime level independent of weekly/monthly XP; period reset does not
// reset anyone's actual level. Both queries are scoped to the same guild.
export function leaderboardPage(rows,requested=0){
 const total=rows.length,pages=Math.max(1,Math.ceil(total/MAX_ROWS));
 const page=Math.min(pages-1,Math.max(0,Number.isSafeInteger(requested)?requested:0));
 return {rows:rows.slice(page*MAX_ROWS,(page+1)*MAX_ROWS),total,pages,page,offset:page*MAX_ROWS};
}
export async function leaderboardRows(guildId, kind = 'all', now = new Date(), requested=0) {
  const period = rankingPeriod(kind, now);
  if (kind === 'all') {
    const all=await getDatabase().collection('xp_accounts').find({guild_id:guildId}).sort({xp:-1,user_id:1}).project({user_id:1,xp:1,_id:0}).toArray();
    return {period,...leaderboardPage(all,requested)};
  }
  const db = getDatabase();
  const rows = await db.collection('xp_periods')
    .find({ guild_id: guildId, kind, period })
    .sort({ xp: -1, user_id: 1 })
    .limit(MAX_ROWS)
    .toArray();
  const totals = await db.collection('xp_accounts')
    .find({ guild_id: guildId, user_id: { $in: rows.map(row => row.user_id) } })
    .project({ user_id: 1, xp: 1, _id: 0 })
    .toArray();
  const byUser = new Map(totals.map(row => [row.user_id, row.xp]));
  return { period, rows: rows.map(row => ({ ...row, totalXP: byUser.get(row.user_id) ?? 0 })) };
}

export async function renderLeaderboardCard(entries, { guildName = 'Server', kind = 'all', period = null, offset=0, page=0, pages=1, total=entries.length, inviteMode=false, invitePeriodName='' } = {}) {
  if (!Object.hasOwn(labels, kind)) throw new Error('Unknown ranking period');
  const rows = entries.slice(0, MAX_ROWS);
  const height = ROW_START + Math.max(rows.length, 1) * ROW_HEIGHT + 58;
  const pagePeak=Math.max(1,...rows.map(row=>number(inviteMode?row.total:row.xp)));
  const svgRows = rows.map((row, index) => {
    const y = ROW_START + index * ROW_HEIGHT;
    const cy = y + 37;
    const rankIndex=offset+index;
    const accent = ['#e7ca8a', '#cbd5e1', '#dcb19d'][rankIndex] ?? '#aeb9cb';
    const first = rankIndex === 0;
    const name = shorten(row.name, inviteMode?20:25);
    const initial = graphemes(name)[0]?.toUpperCase() || '?';
    const level = xpProgress(row.totalXP ?? row.xp).level;
    return `
      <clipPath id="name-${index}"><rect x="191" y="${y+8}" width="${inviteMode?345:425}" height="58"/></clipPath>
      <rect x="29" y="${y}" width="942" height="74" rx="15"
        fill="${first ? '#26313c' : index % 2 ? '#171e29' : '#1c2430'}"
        stroke="${first ? '#756749' : '#293341'}" stroke-width="1"/>
      <rect x="29" y="${y}" width="${Math.max(0,Math.min(942,942*number(inviteMode?row.total:row.xp)/pagePeak))}" height="74" rx="15" fill="${kind==='weekly'?'#6ebf9c':kind==='monthly'?'#c18bdb':'#568dd7'}" opacity=".15"/>
      ${first ? `<rect x="29" y="${y+9}" width="4" height="56" rx="2" fill="#e7ca8a"/>` : ''}
      <text x="74" y="${cy+10}" text-anchor="middle" font-size="29" font-weight="700"
        fill="${accent}">${String(rankIndex+1).padStart(2, '0')}</text>
      <circle cx="147" cy="${cy}" r="30" fill="#2a3544" stroke="${accent}" stroke-width="1.5"/>
      <text x="147" y="${cy+9}" text-anchor="middle" fill="#f4f7fb" font-size="25" font-weight="700">${xml(initial)}</text>
      <text x="191" y="${cy+(rankIndex < 3 ? 3 : 9)}" fill="#f4f6fa" font-size="27" font-weight="700" clip-path="url(#name-${index})">${xml(name)}</text>
      ${rankIndex < 3 ? `<text x="192" y="${cy+23}" font-size="13" font-weight="700" letter-spacing="1.4" fill="${accent}">${['TOP MEMBER','RUNNER-UP','THIRD PLACE'][rankIndex]}</text>` : ''}
      ${inviteMode?`<text x="600" y="${cy+8}" text-anchor="middle" fill="#f5c8cc" font-size="24" font-weight="700">${xml(row.fake)}</text>
      <text x="738" y="${cy+8}" text-anchor="middle" fill="#f5c8cc" font-size="24" font-weight="700">${xml(row.left)}</text>
      <text x="941" y="${cy+8}" text-anchor="end" font-size="28" font-weight="700" fill="#ffffff">${xml(row.total)}</text>`:`
      <rect x="638" y="${cy-21}" width="108" height="42" rx="12" fill="#303b4a"/>
      <text x="692" y="${cy+8}" text-anchor="middle" fill="#eef3fa" font-size="24" font-weight="700">${xml(displayXP(level))}</text>
      <text x="941" y="${cy+8}" text-anchor="end" font-size="28" font-weight="700" fill="#ffffff">${xml(displayXP(row.xp))}</text>`}
    `;
  }).join('');
  const empty = rows.length ? '' : `
    <rect x="29" y="${ROW_START}" width="942" height="74" rx="15" fill="#1c2430"/>
    <text x="500" y="${ROW_START+45}" text-anchor="middle" font-size="25" fill="#cbd5e1">${inviteMode?'No invites recorded yet':'No XP recorded yet'}</text>`;
  const footerY = height - 23;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}">
    <defs><linearGradient id="bg" x2="100%" y2="100%"><stop stop-color="#0c111b"/><stop offset="1" stop-color="#1b232e"/></linearGradient></defs>
    <rect width="100%" height="100%" rx="20" fill="url(#bg)"/>
    <g font-family="sans-serif">
      <path d="M33 31h13l10 13-10 13H33l10-13z" fill="#8cbaff"/>
      <text x="65" y="49" font-size="17" font-weight="700" letter-spacing="3" fill="#a9caff">${inviteMode?'NEXUS / INVITES':'NEXUS / LEVELING'}</text>
      <text x="968" y="49" text-anchor="end" font-size="19" fill="#d7e0ee">${xml(shorten(guildName, 34))}</text>
      <text x="32" y="103" font-size="37" font-weight="800" fill="#ffffff">${inviteMode?'INVITE LEADERBOARD':labels[kind]}</text>
      <text x="33" y="136" fill="#bac6d6" font-size="19">${xml(inviteMode?invitePeriodName:periodLabel(kind, period))}</text>
      <path d="M33 155H967" stroke="#394452"/>
      <g fill="#bac6d6" font-size="15" font-weight="700" letter-spacing="1.3">
        <text x="74" y="181" text-anchor="middle">RANK</text>
        <text x="191" y="181">MEMBER</text>
        ${inviteMode?'<text x="600" y="181" text-anchor="middle">FAKE</text><text x="738" y="181" text-anchor="middle">LEFT</text>':'<text x="692" y="181" text-anchor="middle">LEVEL</text>'}
        <text x="941" y="181" text-anchor="end">${inviteMode?'TOTAL':kind === 'all' ? 'TOTAL XP' : 'PERIOD XP'}</text>
      </g>
      ${svgRows}${empty}
      <text x="32" y="${footerY}" fill="#bac6d6" font-size="17">${kind==='all'?'Page '+(page+1)+' / '+pages+' · '+total+' ranked':rows.length+' ranked '+(rows.length===1?'member':'members')}</text>
      <text x="968" y="${footerY}" text-anchor="end" fill="#bac6d6" font-size="17">${inviteMode?'Ranked by total invites':kind === 'all' ? 'Ranked by total XP' : 'Levels are lifetime · Ranked by period XP'}</text>
    </g></svg>`;
  const parts = [];
  const mask = Buffer.from('<svg width="56" height="56"><circle cx="28" cy="28" r="28" fill="white"/></svg>');
  await Promise.all(rows.map(async (row, index) => {
    if (!row.avatar) return;
    try {
      const avatar = await sharp(row.avatar, { limitInputPixels: 1000000 })
        .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover' }).ensureAlpha()
        .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
      parts.push({ input: avatar, left: 147 - AVATAR_SIZE / 2, top: ROW_START + index * ROW_HEIGHT + 37 - AVATAR_SIZE / 2 });
    } catch {
      // The visible initials remain when an avatar is unavailable.
    }
  }));
  const image = sharp(Buffer.from(svg));
  if (parts.length) image.composite(parts);
  return image.png().toBuffer();
}

export function leaderboardControls(owner,page,pages){
 if(!/^\d{17,22}$/.test(owner??''))return [];
 const button=(target,label,emoji,disabled)=>({type:2,style:2,custom_id:'nx:leaderboard:'+owner+':'+label.toLowerCase()+':'+target,label,...(emoji?{emoji:{name:emoji}}:{}),disabled});
 return [{type:1,components:[button(Math.max(0,page-1),'Previous','⬅️',page===0),{type:2,style:2,custom_id:'nx:leaderboard:indicator:'+owner,label:(page+1)+' / '+pages,disabled:true},button(Math.min(pages-1,page+1),'Next','➡️',page>=pages-1)]}];
}
export async function leaderboardResponse(guild, kind = 'all', {owner=null,page:requested=0}={}) {
  const { rows, period, page=0,pages=1,total=rows.length,offset=0 } = await leaderboardRows(guild.id, kind,new Date(),requested);
  const entries = await resolveLeaderboardEntries(guild, rows);
  const attachment = await renderLeaderboardCard(entries, { guildName: guild.name, kind, period,offset,page,pages,total });
  const name = 'nexus-leaderboard-' + kind + '.png';
  // Provide the equivalent text for screen readers without duplicating the
  // entire leaderboard as another visible embed or mention notification.
  const description = (labels[kind] + '. ' + entries.map((row, index) =>
    (offset+index + 1) + '. ' + shorten(row.name, 25) + ', level ' + xpProgress(row.totalXP).level + ', ' + formatted(row.xp) + ' XP'
  ).join('; ') + (entries.length ? '' : 'No XP recorded yet.')).slice(0, 1024);
  return {
    files: [{ attachment, name, description }],
    embeds: [{ color: 0x202936, image: { url: 'attachment://' + name } }],
    ...(kind==='all'&&owner?{components:leaderboardControls(owner,page,pages)}:{}),
    allowedMentions: { parse: [], repliedUser: false }
  };
}

export async function leaderboardInteraction(i){
 const match=/^nx:leaderboard:(\d{17,22}):(?:previous|next):(\d{1,12})$/.exec(i.customId);
 if(!match||!i.guild||!i.isButton())return false;
 if(i.user.id!==match[1])return i.reply({content:'Only the member who opened this leaderboard can change its page. Use /lb overall to open your own.',flags:64});
 await i.deferUpdate();
 const l=await config(i.guildId,'levels');
 if(!l.enabled||!l.leaderboard)throw new AppError('Member rankings disabled');
 const payload=await leaderboardResponse(i.guild,'all',{owner:match[1],page:Number(match[2])});
 await i.editReply({...payload,attachments:[]});
 return true;
}


export async function inviteLeaderboardResponse(guild,period='all',{owner,page:requested=0}={}){
 const {inviteRanking}=await import('./invite_analytics.js');
 const result=await inviteRanking(guild,period,requested);
 const {items,page,pages,total,periodLabel}=result;
 const entries=await Promise.all(items.map(async r=>{const {name,user}=await resolveUser(guild,r.user_id);return {...r,name:name??r.name,avatar:user?await avatarPng(user,AVATAR_SIZE,'circle').catch(()=>null):null};}));
 const attachment=await renderLeaderboardCard(entries,{guildName:guild.name,kind:'all',inviteMode:true,invitePeriodName:periodLabel,offset:page*MAX_ROWS,page,pages,total});
 const name='nexus-invite-leaderboard.png';
 const button=(label,target,disabled)=>({type:2,style:2,label,custom_id:'nx:invite-page:'+owner+':'+(target+1)+':'+result.period,disabled});
 return {files:[{attachment,name,description:('Invite leaderboard. '+entries.map((r,i)=>(page*MAX_ROWS+i+1)+'. '+r.name+', '+r.total+' total, '+r.fake+' fake, '+r.left+' left').join('; ')).slice(0,1024)}],embeds:[{color:0x202936,image:{url:'attachment://'+name}}],components:owner?[{type:1,components:[button('← Previous',Math.max(0,page-1),page===0),{type:2,style:2,label:(page+1)+' / '+pages,custom_id:'nx:invite-indicator:'+owner,disabled:true},button('Next →',Math.min(pages-1,page+1),page>=pages-1)]}]:[],allowedMentions:{parse:[],repliedUser:false}};
}
