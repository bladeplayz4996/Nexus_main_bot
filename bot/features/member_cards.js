import {renderCustomLayout} from './custom_card_layout.js';
import {cardFont,cardFonts} from "../../shared/card_fonts.js";
import "./card_font_config.js";
import { cardBackground } from './card_paint.js';
import sharp from 'sharp';
import { imageBytes } from '../global_addons/template_service.js';

import {xmlCardText as esc,truncateCardText} from './card_text.js';

const color = (v, def) => (/^#[0-9a-f]{6}$/i.test(v) ? v : def);

const bound = (v, d, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : d));

export async function avatarPng(user, size = 164, shape = 'circle') {
  try {
    const url = new URL(user.displayAvatarURL({ extension: 'png', size: 256 }));
    if (url.protocol !== 'https:' || url.hostname !== 'cdn.discordapp.com') {
      return null;
    }
    const r = await fetch(url, { signal: AbortSignal.timeout(4000), redirect: 'error' });
    if (!r.ok) {
      return null;
    }
    let bytes = 0,
      parts = [];
    for await (const chunk of r.body) {
      bytes += chunk.length;
      if (bytes > 2000000) {
        return null;
      }
      parts.push(Buffer.from(chunk));
    }
    let img = sharp(Buffer.concat(parts), { limitInputPixels: 1000000 }).resize(size, size);
    if (shape === 'circle') {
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
      img = img.composite([{ input: mask, blend: 'dest-in' }]);
    }
    return await img.png().toBuffer();
  } catch {
    return null;
  }
}

export async function renderWelcome(
  user,
  c,
  title,
  subtitle,
  avatar = undefined,
  guildId = null,
  progress = null
) {
  if(c.cardLayout&&c.cardLayout!=='custom'){
    const preset={classic:{showAvatar:true,avatarX:480,avatarY:85,avatarSize:112,textX:480,textY:188,alignment:'middle'},text:{showAvatar:false,textX:480,textY:125,alignment:'middle'},left:{showAvatar:true,avatarPosition:'left',avatarX:140,avatarY:160,textX:255,textY:120,alignment:'start'},right:{showAvatar:true,avatarPosition:'right',avatarX:820,avatarY:160,textX:70,textY:120,alignment:'start'}}[c.cardLayout];
    if(preset)c={...c,...preset};
  }
  const bg = color(c.background, '#102949'),
    fg = color(c.foreground, '#F0F6FF'),
    accent = color(c.accent, '#378BFF'),
    ringColor=color(c.avatarRingColor,accent),
    right = c.avatarPosition === 'right',
    size = bound(c.avatarSize, 164, 60, 210),
    cx = bound(
      c.avatarX || (right ? 820 : 140),
      140,
      Math.ceil(size / 2) + 5,
      960 - Math.ceil(size / 2) - 5
    ),
    cy = bound(c.avatarY, 160, Math.ceil(size / 2) + 5, 320 - Math.ceil(size / 2) - 5),
    tx = c.textX || (right ? 70 : 255),
    ty = bound(c.textY, 130, 30, 250),
    font = cardFont(c.font),
    fontSize = bound(c.fontSize, 36, 16, 64),
    align = ['start', 'middle', 'end'].includes(c.alignment) ? c.alignment : 'start';
  const hasAvatar = c.showAvatar !== false;
  const bgBytes = guildId && c.imageId && c.backgroundMode!=='paint' ? await imageBytes(guildId, c.imageId) : null;
  const background = bgBytes
    ? await sharp(bgBytes).resize(960, 320, { fit: 'cover' }).png().toBuffer()
    : await cardBackground(960,320,c,bg);
  if(c.cardLayout==='custom'&&c.customDesign)return renderCustomLayout(background,c.customDesign,'member',{title,subtitle,message:c.cardMessage,username:user.username,'user.username':user.username},async size=>avatar===undefined?avatarPng(user,size,c.avatarShape):avatar,{overlay:bgBytes?c.overlay:0,overlayColor:c.overlayColor,ratio:progress??0});
  const art =
    c.template === 'orbit'
      ? '<circle cx="900" cy="25" r="190" fill="' +
        accent +
        '" opacity=".19"/><circle cx="860" cy="25" r="135" stroke="' +
        accent +
        '" stroke-width="3" fill="none" opacity=".35"/>'
      : c.template === 'minimal'
        ? ''
        : '<path d="M870 0L960 0V320H600Z" fill="' + accent + '" opacity=".2"/>';
  const ring =
    c.avatarShape === 'square'
      ? '<rect x="' +
        (cx - size / 2 - 5) +
        '" y="' +
        (cy - size / 2 - 5) +
        '" width="' +
        (size + 10) +
        '" height="' +
        (size + 10) +
        '" fill="' +
        ringColor +
        '"/>'
      : '<circle cx="' +
        cx +
        '" cy="' +
        cy +
        '" r="' +
        (size / 2 + 5) +
        '" fill="' +
        ringColor +
        '"/>';
  const text = (x, y, str, sz, weight = 'normal', fill = fg) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    align +
    '" font-family="' +
    font +
    '" font-size="' +
    sz +
    '" font-weight="' +
    weight +
    '" fill="' +
    fill +
    '">' +
    esc(str) +
    '</text>';
  const x = hasAvatar ? tx : c.textX || 70,
    barX = bound(c.barX, 300, 0, 850),
    barY = bound(c.barY, 255, 0, 279),
    barWidth = bound(c.barWidth, 600, 80, 960 - barX),
    barHeight = bound(c.barHeight, 22, 8, 40);
  const bar =
    progress === null
      ? ''
      : '<rect x="' +
        barX +
        '" y="' +
        barY +
        '" width="' +
        barWidth +
        '" height="' +
        barHeight +
        '" rx="' +
        barHeight / 2 +
        '" fill="#7890a5" opacity=".5"/><rect x="' +
        barX +
        '" y="' +
        barY +
        '" width="' +
        Math.round(barWidth * Math.max(0, Math.min(1, progress))) +
        '" height="' +
        barHeight +
        '" rx="' +
        barHeight / 2 +
        '" fill="' +
        color(c.progressColor, '#55d9f2') +
        '"/>';
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="320">' +
    (bgBytes
      ? '<rect width="960" height="320" fill="'+color(c.overlayColor,'#000000')+'" opacity="' +
        bound(c.overlay, 30, 0, 90) / 100 +
        '"/>'
      : '') +
    art +
    (hasAvatar
      ? ring +
        '<text x="' +
        cx +
        '" y="' +
        (cy + size / 6) +
        '" text-anchor="middle" font-family="sans-serif" font-size="' +
        size / 2 +
        '" font-weight="bold" fill="#07101F">' +
        esc(truncateCardText(user.username,1).toUpperCase()) +
        '</text>'
      : '') +
    (c.shadow
      ? text(x + 2, ty + 2, truncateCardText(title,44), fontSize, 'bold', '#111827') +
        text(
          x + 2,
          ty + fontSize + 18,
          truncateCardText(subtitle,64),
          Math.round(fontSize * 0.69),
          'normal',
          '#111827'
        )
      : '') +
    text(x, ty, truncateCardText(title,44), fontSize, 'bold',color(c.titleColor,fg)) +
    text(x, ty + fontSize + 16, truncateCardText(subtitle,64), Math.round(fontSize * 0.69),'normal',color(c.usernameColor,fg)) +
    (c.cardMessage?text(x,Math.min(309,ty+fontSize+47),truncateCardText(c.cardMessage,100),Math.round(fontSize*.55),'normal',color(c.messageColor,fg)):'') +
    bar +
    '</svg>';
  const parts = [{ input: Buffer.from(svg) }];
  if (hasAvatar) {
    const pic = avatar === undefined ? await avatarPng(user, size, c.avatarShape) : avatar;
    if (pic) {
      parts.push({
        input: await sharp(pic).resize(size, size).png().toBuffer(),
        left: Math.round(cx - size / 2),
        top: Math.round(cy - size / 2)
      });
    }
  }
  return sharp(background).composite(parts).png().toBuffer();
}
