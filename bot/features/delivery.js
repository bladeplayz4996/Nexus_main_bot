import {builderMentions} from '../global_addons/builder_mentions.js';
import {builderInteractive} from '../global_addons/builder_actions.js';
import { renderGuildMessage } from '../global_addons/template_service.js';
import { context } from '../global_addons/variable_parser.js';
import { AppError } from '../global_addons/error_logger.js';
import {parseWebhook,openWebhook} from './webhook_credentials.js';
import { PermissionFlagsBits as P } from 'discord.js';

export function validateDelivery(d) {
  if (!['bot', 'webhook','custom_webhook'].includes(d.delivery ?? 'bot')) {
    throw new AppError('Invalid delivery method');
  }
  if(d.delivery==='custom_webhook'&&!(typeof d.webhookUrl==='string'&&d.webhookUrl.startsWith('nxwh1:')))parseWebhook(d.webhookUrl);
  if (typeof (d.webhookName ?? '') !== 'string' || (d.webhookName ?? '').length > 80) {
    throw new AppError('Webhook name too long');
  }
  if (d.webhookAvatar) {
    let u;
    try {
      u = new URL(d.webhookAvatar);
    } catch {
      throw new AppError('Invalid webhook avatar URL');
    }
    if (u.protocol !== 'https:' || u.username || u.password) {
      throw new AppError('Use an HTTPS avatar URL');
    }
  }
}

export async function deliver(g, d, u = null, extra = {}, actor = null) {
  validateDelivery(d);
  const ch = await g.channels.fetch(d.channel);
  if (!ch?.isSendable() || (actor && !ch.permissionsFor(actor)?.has(P.SendMessages))) {
    throw new AppError('Destination unavailable', 403);
  }
  const payload = await renderGuildMessage(d.message, context(g, u, ch, extra));
  if(actor&&d.message?.allowedMentions!==undefined){const mass=!!ch.permissionsFor(actor)?.has(P.MentionEveryone)&&!!ch.permissionsFor(g.members.me)?.has(P.MentionEveryone);if(!d.message.allowedMentions.disabled&&(d.message.allowedMentions.roles??[]).some(id=>!g.roles.cache.has(id)))throw new AppError('Select roles from this server');payload.allowedMentions=builderMentions(d.message.allowedMentions,{mass});}
  if(d.replyTo){if((d.delivery??'bot')!=='bot'||!/^\d{17,22}$/.test(d.replyTo))throw new AppError('Reply requires a valid message ID and bot delivery');const target=await ch.messages.fetch(d.replyTo).catch(()=>null);if(!target)throw new AppError('Reply target not found in this channel');payload.reply={messageReference:target.id,failIfNotExists:true};}
  return deliverPayload(g, d, payload, actor, ch);
}

const hookPending = new Map();

export async function deliverPayload(g, d, payload, actor = null, channel = null) {
  validateDelivery(d);
  const ch = channel ?? await g.channels.fetch(d.channel);
  if (!ch?.isSendable() || !ch.permissionsFor(g.members.me)?.has(P.ViewChannel | P.SendMessages | (payload.embeds?.length ? P.EmbedLinks : 0n) | (payload.files?.length ? P.AttachFiles : 0n)) || (actor && !ch.permissionsFor(actor)?.has(P.SendMessages))) {
    throw new AppError('Destination unavailable or missing Send Messages / Embed Links / Attach Files', 403);
  }
  if ((d.delivery??'bot') === 'bot') {
    return ch.send(payload);
  }
  if (
    ![0, 5].includes(ch.type) ||
    !ch.permissionsFor(g.members.me)?.has(P.ManageWebhooks) ||
    (actor && !ch.permissionsFor(actor)?.has(P.ManageWebhooks))
  ) {
    throw new AppError('Webhook delivery requires Manage Webhooks');
  }
  if(builderInteractive(payload.components??[]))throw new AppError('Interactive buttons/selects require Nexus bot delivery');
  if(d.delivery==='custom_webhook'){
    const {id,token}=parseWebhook(openWebhook(d.webhookUrl,g.id));
    try{const hook=await g.client.fetchWebhook(id,token);if(hook.channelId!==ch.id||(hook.guildId&&hook.guildId!==g.id))throw Error('Destination mismatch');return await hook.send({...payload,withComponents:true});}catch{throw new AppError('Custom webhook unavailable or does not match the selected channel');}
  }
  // Concurrent events share one webhook lookup/creation per channel.
  let pending = hookPending.get(ch.id);
  if (!pending) {
    pending = (async () => {
      const hooks = await ch.fetchWebhooks();
      return hooks.find(h => h.owner?.id === g.client.user.id && h.name === 'NEXUS Delivery' && h.token)
        ?? await ch.createWebhook({ name: 'NEXUS Delivery', reason: 'Nexus configured delivery' });
    })().finally(() => hookPending.delete(ch.id));
    hookPending.set(ch.id, pending);
  }
  const hook = await pending;
  // Incoming webhook messages cannot use non-link components.
  return hook.send({
    ...payload,
    withComponents: true,
    username: d.webhookName || (g.client.user.username||'Nexus'),
    avatarURL: d.webhookAvatar || g.client.user.displayAvatarURL?.()
  });
}

const fmt = (d, zone) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    })
      .formatToParts(d)
      .filter((x) => x.type !== 'literal')
      .map((x) => [x.type, Number(x.value)])
  );

export function validZone(zone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return typeof zone === 'string' && zone.length <= 80;
  } catch {
    return false;
  }
}

const naive = (p) => Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);

export function localToUtc(local, zone) {
  if (!validZone(zone)) {
    throw new AppError('Invalid time zone');
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(local)) {
    throw new AppError('Use date and local time');
  }
  const t = Date.parse(local + 'Z');
  if (!Number.isFinite(t)) {
    throw new AppError('Invalid date');
  }
  let guess = t;
  for (let n = 0; n < 5; n++) {
    const diff = t - naive(fmt(new Date(guess), zone));
    if (!diff) {
      return new Date(guess);
    }
    guess += diff;
  }
  throw new AppError('Local time does not exist in selected timezone (DST gap)');
}

export function nextZonedOccurrence(anchor, repeat, zone = 'UTC', now = new Date()) {
  if (!['daily', 'weekly', 'monthly'].includes(repeat)) {
    return null;
  }
  const p = fmt(new Date(anchor), zone);
  const make = (step) => {
    const day = new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second));
    if (repeat === 'monthly') {
      day.setUTCDate(1);
      day.setUTCMonth(day.getUTCMonth() + step);
      const max = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
      day.setUTCDate(Math.min(p.day, max));
    } else {
      day.setUTCDate(day.getUTCDate() + step * (repeat === 'weekly' ? 7 : 1));
    }
    return day.toISOString().slice(0, 19);
  };
  let start = 1;
  if (repeat !== 'monthly') {
    start = Math.max(
      1,
      Math.floor((now - new Date(anchor)) / ((repeat === 'weekly' ? 7 : 1) * 86400000)) - 2
    );
  }
  for (let n = start; n < start + 1200; n++) {
    try {
      const d = localToUtc(make(n), zone);
      if (d > now) {
        return d;
      }
    } catch {}
  }
  return null;
}
