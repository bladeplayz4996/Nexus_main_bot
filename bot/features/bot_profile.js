import sharp from 'sharp';
import { nameFonts, nameEffects, twoColors, validStyleColor } from '../../shared/profile_styles.js';
import { Routes, PermissionFlagsBits as P } from 'discord.js';
import { AppError } from '../global_addons/error_logger.js';
import { imageBytes } from '../global_addons/template_service.js';

export const profileModes = ['keep', 'custom', 'reset'];

export function nameStylePatch(value) {
  if (!value.nameStyleMode || value.nameStyleMode === 'keep') return {};
  if (value.nameStyleMode === 'reset') return {
    display_name_font_id: null, display_name_effect_id: null, display_name_colors: null
  };
  if (value.nameStyleMode !== 'custom' ||
      !Object.hasOwn(nameFonts, value.nameStyleFont) ||
      !Object.hasOwn(nameEffects, value.nameStyleEffect) ||
      !validStyleColor(value.nameStyleColor) ||
      (twoColors(value.nameStyleEffect) && !validStyleColor(value.nameStyleColor2))) {
    throw new AppError('Choose a valid name font, effect and HEX color.');
  }
  const colors = [value.nameStyleColor];
  if (twoColors(value.nameStyleEffect)) colors.push(value.nameStyleColor2);
  return {
    display_name_font_id: nameFonts[value.nameStyleFont],
    display_name_effect_id: nameEffects[value.nameStyleEffect],
    display_name_colors: colors.map(c => Number.parseInt(c.slice(1), 16))
  };
}

function matchesStyle(result, style) {
  if (!Object.hasOwn(result ?? {}, 'display_name_styles')) return false;
  const current = result.display_name_styles;
  if (style.display_name_font_id === null) return current === null;
  return !!current && current.font_id === style.display_name_font_id &&
    current.effect_id === style.display_name_effect_id &&
    JSON.stringify(current.colors) === JSON.stringify(style.display_name_colors);
}

export function checkProfileSettings(value) {
  nameStylePatch(value);
  if (value.bioMode === 'custom' && !value.bio.trim()) {
    throw new AppError('Enter an About Me value or select reset');
  }
  for (const key of ['avatar', 'banner']) {
    if (value[key + 'Mode'] === 'custom' && !value[key + 'Id']) {
      throw new AppError('Choose an image for the custom ' + key);
    }
  }
}

export async function verifyProfileImages(guildId, value, find = imageBytes) {
  checkProfileSettings(value);
  for (const key of ['avatar', 'banner']) {
    if (
      value[key + 'Mode'] === 'custom' &&
      !(await find(guildId, value[key + 'Id']))
    ) {
      throw new AppError(
        'The selected ' + key + ' image is no longer available in this server',
      );
    }
  }
}

// Discord's documented Modify Current Member endpoint supports guild-specific
// nick, avatar, banner, and bio. Static library images and approved public image-CDN links are supported.
export async function profilePatch(guildId, value, find = imageBytes) {
  checkProfileSettings(value);
  const patch = {};
  const nicknameMode = value.nicknameMode ?? 'custom'; // legacy nickname-only configs
  if (nicknameMode !== 'keep')
    patch.nick = nicknameMode === 'reset' ? null : value.nickname || null;
  if (value.bioMode && value.bioMode !== 'keep') {
    patch.bio = value.bioMode === 'reset' ? null : value.bio;
  }
  for (const key of ['avatar', 'banner']) {
    const mode = value[key + 'Mode'] ?? 'keep';
    if (mode === 'reset') patch[key] = null;
    if (mode !== 'custom') continue;
    const bytes = await find(guildId, value[key + 'Id']);
    if (!bytes)
      throw new AppError(
        'Selected ' + key + ' image was deleted from the library',
      );
    const [width, height] = key === 'avatar' ? [512, 512] : [960, 340];
    patch[key] = await sharp(bytes, { limitInputPixels: 12000000 })
      .resize(width, height, { fit: 'cover', position: 'centre' })
      .png()
      .toBuffer();
  }
  return patch;
}

export async function applyGuildProfile(guild, value, find = imageBytes) {
  const patch = await profilePatch(guild.id, value, find);
  if (Object.hasOwn(patch, 'nick') && guild.members.me?.nickname === patch.nick)
    delete patch.nick;
  if (
    Object.hasOwn(patch, 'nick') &&
    !guild.members.me?.permissions.has(P.ChangeNickname)
  ) {
    throw new AppError(
      'The bot needs Change Nickname permission for this profile update',
      403,
    );
  }
  const style = nameStylePatch(value);
  if (Object.keys(style).length) {
    if (!guild.members.me?.permissions.has(P.ChangeNickname)) {
      throw new AppError('The bot needs Change Nickname permission to update the display name style.', 403);
    }
    // Use bot-authenticated REST, not a user token or a Discord client workaround.
    // Discord.js editMe omits unrecognized fields. Preserve image handling and
    // send the ordinary settings with the style in the same request.
    const body = { ...patch, ...style };
    for (const key of ['avatar', 'banner']) {
      if (Buffer.isBuffer(body[key])) body[key] = 'data:image/png;base64,' + body[key].toString('base64');
    }
    const route = '/guilds/' + guild.id + '/members/@me';
    const result = await guild.client.rest.patch(route, {
      body, reason: 'NEXUS dashboard: server-specific bot profile'
    });
    if (!matchesStyle(result, style)) {
      const live = await guild.client.rest.get(Routes.guildMember(guild.id, guild.client.user.id));
      if (!matchesStyle(live, style)) {
        const error = new AppError('Discord did not confirm the requested display name style. Use Keep or retry when supported.');
        error.code = 'PROFILE_STYLE_UNCONFIRMED';
        throw error;
      }
    }
    return;
  }
  if (Object.keys(patch).length) {
    await guild.members.editMe({
      ...patch,
      reason: 'NEXUS dashboard: server-specific bot profile',
    });
  }
}

export async function liveGuildProfile(guild) {
  const member = await guild.members.fetchMe({ force: true });
  // Discord.js does not expose every experimental member style field. Read the
  // bot's own member record, never a user account token. Failure is non-fatal.
  let raw=null;
  try{raw=await guild.client.rest.get(Routes.guildMember(guild.id,guild.client.user.id));}catch{}
  const actual=raw?.display_name_styles;
  const font=Object.keys(nameFonts).find(k=>nameFonts[k]===actual?.font_id);
  const effect=Object.keys(nameEffects).find(k=>nameEffects[k]===actual?.effect_id);
  const colors=Array.isArray(actual?.colors)?actual.colors.filter(c=>Number.isInteger(c)&&c>=0&&c<=0xFFFFFF).map(c=>'#'+c.toString(16).padStart(6,'0').toUpperCase()):[];
  return {
    styleStatus: raw&&Object.hasOwn(raw,'display_name_styles') ? actual===null?'default':font&&effect&&colors.length?'reported':'unrecognized':'unavailable',
    nameStyle:font&&effect&&colors.length?{nameStyleFont:font,nameStyleEffect:effect,nameStyleColor:colors[0],nameStyleColor2:colors[1]??colors[0]}:null,
    bio:typeof raw?.bio==='string'?raw.bio:null,
    name: member.displayName,
    username: member.user.username,
    nickname: member.nickname,
    avatar: member.displayAvatarURL({ size: 256 }),
    banner: member.displayBannerURL({ size: 1024 }),
    defaultAvatar: member.user.displayAvatarURL({ size: 256 }),
    defaultBanner: member.user.bannerURL({ size: 1024 }),
    canChangeNickname: member.permissions.has(P.ChangeNickname),
  };
}
