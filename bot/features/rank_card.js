import {renderCustomLayout} from './custom_card_layout.js';
import {cardFont,cardFonts} from "../../shared/card_fonts.js";
import "./card_font_config.js";
import {personalRankStyle} from './personal_rank.js';
import { cardBackground } from './card_paint.js';
import { renderWelcome, avatarPng } from './member_cards.js';
import { config } from '../global_addons/config_service.js';
import { defaults } from '../global_addons/config_registry.js';
import { context, parse } from '../global_addons/variable_parser.js';
import { getDatabase } from '../global_addons/db.js';
import { imageBytes } from '../global_addons/template_service.js';
import sharp from 'sharp';

import {xmlCardText as xml,cardText,truncateCardText,graphemes} from './card_text.js';

const color = (v, d) => (/^#[\da-f]{6}$/i.test(v) ? v : d);

const bound = (v, d, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? Math.round(v) : d));

export const xpProgress = (xp) => {
  const total = Math.max(0, Math.floor(Number(xp) || 0)),
    level = Math.floor(Math.sqrt(total / 100)),
    start = level * level * 100,
    required = (level + 1) * (level + 1) * 100 - start;
  return { level, earned: total - start, required, ratio: (total - start) / required };
};

const compact = (n) =>
  n >= 1e6
    ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'm'
    : n >= 1e3
      ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'
      : String(n);

export async function renderRankCard(
  user,
  settings = {},
  data = {},
  guildId = null,
  avatar = undefined,
  personalBackground = undefined
) {
  const c = { ...defaults('rank_card'), ...settings },
    stats = { ...xpProgress(data.xp ?? 0), ...data },
    rank = Math.max(1, Math.floor(stats.rank || 1)),
    level = Math.max(0, Math.floor(stats.level || 0)),
    earned = Math.max(0, Math.floor(stats.earned || 0)),
    required = Math.max(1, Math.floor(stats.required || 1));
  const W = 960,
    H = 260,
    fg = color(c.foreground, '#FFFFFF'),
    secondary = color(c.secondaryColor, '#BBBBBB'),
    bg = color(c.background, '#000000'),
    progress = color(c.progressColor, '#FFFFFF'),
    track = color(c.trackColor, '#414549'),
    border = color(c.avatarBorderColor, '#FFFFFF'),
    font = cardFont(c.font),
    size = bound(c.avatarSize, 136, 60, 164),
    ring = bound(c.avatarBorderWidth, 4, 0, 12),
    barH = bound(c.barHeight, 30, 8, 40),
    mode=c.layoutMode??'classic',
    custom=mode==='custom', side=mode==='left'||mode==='right',
    barX=custom?bound(c.barX,40,20,700):mode==='left'?250:40,
    barY=custom?bound(c.barY,202,45,H-barH-10):H-28-barH,
    barW=custom?Math.min(W-barX-20,bound(c.barWidth,880,100,920)):side?670:W-80,
    cy=custom?bound(c.avatarY,95,size/2+ring,H-size/2-ring):side?130:95,
    cx=custom?bound(c.avatarX,480,size/2+ring,W-size/2-ring):mode==='left'?130:mode==='right'?830:W/2,
    textX=custom?bound(c.textX,40,20,700):barX,
    statsX=custom?bound(c.statsX,920,160,940):barX+barW,
    statsY=custom?bound(c.statsY,65,35,230):65,
    radius = bound(c.cornerRadius, 0, 0, 48);
  const uploaded = personalBackground!==undefined?personalBackground:guildId && c.imageId ? await imageBytes(guildId, c.imageId) : null;
  const base = uploaded
    ? await sharp(uploaded).resize(W, H, { fit: 'cover' }).ensureAlpha().png().toBuffer()
    : await cardBackground(W,H,c,bg,c.transparent);
  const ratio = Math.max(0, Math.min(1, earned / required)),
    fill = Math.round(barW * ratio),
    username = truncateCardText(cardText(user.username ?? 'Member'),27),
    nameFont = Math.min(37, Math.floor(730 / Math.max(graphemes(username).length, 1))),
    labelY = custom?bound(c.textY,188,35,230):barY - 12;
  if(mode==='custom'&&c.customDesign)return renderCustomLayout(base,c.customDesign,'rank',{username:user.username,'user.username':user.username,rank,level,xp:compact(earned),'xp.required':compact(required)},async size=>avatar===undefined?avatarPng(user,size,'circle'):avatar,{overlay:uploaded?c.overlay:0,overlayColor:c.overlayColor,ratio});
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    W +
    '" height="' +
    H +
    '"><g font-family="' +
    font +
    '">' +
    (uploaded
      ? '<rect width="960" height="260" fill="'+color(c.overlayColor,'#000000')+'" opacity="' +
        bound(c.overlay, 30, 0, 90) / 100 +
        '"/>'
      : '') +
    '<text x="'+barX+'" y="'+statsY+'" fill="' +
    secondary +
    '" font-size="23">RANK <tspan font-size="36" font-weight="bold" fill="' +
    color(c.rankColor,fg) +
    '">#' +
    rank +
    '</tspan></text>' +
    '<text x="'+statsX+'" y="'+statsY+'" text-anchor="end" fill="' +
    secondary +
    '" font-size="23">LEVEL <tspan font-size="36" font-weight="bold" fill="' +
    color(c.rankColor,fg) +
    '">' +
    level +
    '</tspan></text>' +
    (c.showAvatar === false
      ? ''
      : '<circle cx="' +
        cx +
        '" cy="' +
        cy +
        '" r="' +
        (size / 2 + ring) +
        '" fill="' +
        border +
        '"/><circle cx="' +
        cx +
        '" cy="' +
        cy +
        '" r="' +
        size / 2 +
        '" fill="#253245"/><text x="' +
        cx +
        '" y="' +
        (cy + size * 0.17) +
        '" text-anchor="middle" font-size="' +
        Math.round(size * 0.55) +
        '" font-weight="bold" fill="#FFFFFF">' +
        xml(truncateCardText(username,1).toUpperCase()) +
        '</text>') +
    '<text x="'+textX+'" y="' +
    labelY +
    '" font-size="' +
    nameFont +
    '" font-weight="bold" fill="' +
    fg +
    '">' +
    xml(username) +
    '</text>' +
    '<text x="'+(barX+barW)+'" y="' +
    labelY +
    '" text-anchor="end" font-size="24" fill="' +
    secondary +
    '"><tspan fill="' +
    fg +
    '">' +
    compact(earned) +
    '</tspan> / ' +
    compact(required) +
    ' XP</text>' +
    '<rect x="' +
    barX +
    '" y="' +
    barY +
    '" width="' +
    barW +
    '" height="' +
    barH +
    '" rx="' +
    barH / 2 +
    '" fill="' +
    track +
    '"/>' +
    (fill > 0
      ? '<rect x="' +
        barX +
        '" y="' +
        barY +
        '" width="' +
        fill +
        '" height="' +
        barH +
        '" rx="' +
        Math.min(barH / 2, fill / 2) +
        '" fill="' +
        progress +
        '"/>'
      : '') +
    '</g></svg>';
  const parts = [{ input: Buffer.from(svg) }];
  if (c.showAvatar !== false) {
    const pic = avatar === undefined ? await avatarPng(user, size, 'circle') : avatar;
    if (pic) {
      const mask = Buffer.from(
        '<svg width="' +
          size +
          '" height="' +
          size +
          '"><circle cx="' +
          size / 2 +
          '" cy="' +
          size / 2 +
          '" r="' +
          size / 2 +
          '" fill="white"/></svg>'
      );
      const clipped = await sharp(pic)
        .resize(size, size, { fit: 'cover' })
        .ensureAlpha()
        .composite([{ input: mask, blend: 'dest-in' }])
        .png()
        .toBuffer();
      parts.push({
        input: clipped,
        left: Math.round(cx - size / 2),
        top: Math.round(cy - size / 2)
      });
    }
  }
  let output = await sharp(base).composite(parts).png().toBuffer();
  if (radius) {
    const mask = Buffer.from(
      '<svg width="' +
        W +
        '" height="' +
        H +
        '"><rect width="' +
        W +
        '" height="' +
        H +
        '" rx="' +
        radius +
        '" fill="white"/></svg>'
    );
    output = await sharp(output)
      .ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();
  }
  return output;
}

export async function rankCard(user, xp, guild = null) {
  const stats = xpProgress(xp),
    rank = guild
      ? 1 +
        (await getDatabase()
          .collection('xp_accounts')
          .countDocuments({ guild_id: guild.id, xp: { $gt: xp } }))
      : 1,
    c = guild ? await config(guild.id, 'rank_card') : defaults('rank_card');
  const personal=guild?await personalRankStyle(user.id,guild.id,c).catch(()=>null):null;
  if(personal)return renderRankCard(user,personal.settings,{...stats,rank},guild.id,undefined,personal.background);
  if (c.layout === 'legacy' && guild && !(c.layoutMode==='custom'&&c.customDesign)) {
    const ctx = context(guild, user, null, { level: stats.level, xp, rank });
    return renderWelcome(
      user,
      c,
      parse(c.title, ctx),
      parse(c.subtitle, ctx),
      undefined,
      guild.id,
      stats.ratio
    );
  }
  return renderRankCard(user, c, { ...stats, rank }, guild?.id);
}
