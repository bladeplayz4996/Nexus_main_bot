import {validateEngagementPanel} from '../features/engagement_panel_validation.js';
import {validateFormPanel,validateCalendarPanel,validateGiveawayPanel} from '../features/community_panel_validation.js';
import {auditFieldChanges} from '../../shared/audit_changes.js';
import { rolePanelModes, panelCapacity, buttonOptionRows } from '../features/role_panel_rules.js';
import { systemTemplate } from './response_style.js';
import { logEvents, invalidateLogRules } from '../features/log_rules.js';
import { validateFeed } from '../features/feed_subscriptions.js';
import { roleSafe, autoRoleSafe, assertUnreservedRoles } from './permission_guard.js';
import {validateTicketPanel} from '../features/ticket_panel_validation.js';
import {protectDelivery} from '../features/webhook_credentials.js';
import {validateMessagingPanel} from '../features/messaging_panels.js';
import { actionEvents, validateSteps } from '../features/action_rules.js';
import { validateDelivery, validZone } from '../features/delivery.js';
import { compilePattern } from './safe_regex.js';
import { q, audit, tx } from './db.js';
import { PermissionFlagsBits as P } from 'discord.js';
import { randomUUID } from 'node:crypto';
import { AppError } from './error_logger.js';
import { validateTemplate } from './embed_renderer.js';

import {panelDuration} from "../features/temporary_role_rules.js";
import {normalizeReasonPreset} from '../../shared/moderation_settings.js';
export const collections = {
  reason_presets:{key:'panel',reason:'panel',dm:'panel',duration:'panel'},
  auto_nick_panels:{nickname:'panel',format:'panel',trigger:'panel',role:'panel',enabled:'boolean'},
  persistent_role_panels: {role:"role",onRemoval:"panel"},
  temporary_role_panels: {role:"role",enabled:"boolean",mode:"panel",duration:"panel",reassign:"panel"},
  log_rules: {
    name: 'text',
    enabled: 'boolean',
    event: 'log_event',
    channel: 'log_destination',
    delivery: 'delivery_mode',
    webhookName: 'optional_text',
    webhookAvatar: 'optional_text',
    webhookUrl: 'optional_text',
    sourceChannels: 'log_channels',
    ignoredChannels: 'log_channels',
    ignoredRoles: 'staff_roles',
    premium: 'boolean',
    includeContent: 'boolean',
    ignoredUsers: 'optional_text',
    message: 'message'
  },
  feed_subscriptions: Object.fromEntries('version name enabled platform provider creator channel speed filter interval categories keywords roles message minScore minAge nsfw spoilers autoRefresh endAction publish requirements fastLane releaseTiming timezone releaseHour artistImage artistUrl'.split(' ').map(k=>[k,'panel'])),
  warning_presets: { name: 'text', enabled: 'boolean', points: 'number', reason: 'optional_text', expireDays: 'number' },
  invite_labels: { name: 'text', code: 'text', source: 'optional_text' },
  warning_thresholds: {
    name: 'text',
    enabled: 'boolean',
    points: 'number',
    metric: 'optional_text',
    action: 'warning_action',
    seconds: 'number',
    role: 'optional_role'
  },
  honeypots: {
    name: 'text',
    enabled: 'boolean',
    channel: 'channel',
    message: 'message',
    action: 'honeypot_action',
    seconds: 'number',
    reason: 'text',
    immuneRoles: 'staff_roles',
    immuneUsers: 'optional_text',
    logChannel: 'optional_channel',
    deleteMessage: 'boolean'
  },
  action_rules: {
    name: 'text',
    enabled: 'boolean',
    event: 'action_event',
    channelFilter: 'optional_channel',
    requiredRole: 'optional_role',
    excludedRoles: 'staff_roles',
    contains: 'optional_text',
    description:'optional_text', guildCooldown:'number', userCooldown:'number', allowedChannels:'log_channels', deniedChannels:'log_channels', allowedRoles:'staff_roles', deniedRoles:'staff_roles',
    steps: 'action_steps'
  },
  auto_responder_panels: Object.fromEntries('name enabled trigger match caseSensitive randomize responses message deleteAfter deleteTrigger allowBots allowSystem reactions allowedChannels deniedChannels allowedRoles deniedRoles guildCooldown userCooldown delivery webhookUrl channel'.split(' ').map(x=>[x,'panel'])),
  auto_thread_panels: Object.fromEntries('name enabled channel trigger threadName threadType archive slowmode allowedRoles deniedRoles deleteOnSourceDelete guildCooldown userCooldown reaction message delivery webhookUrl'.split(' ').map(x=>[x,'panel'])),
  sticky_panels: Object.fromEntries('name enabled channel interval message delivery webhookUrl'.split(' ').map(x=>[x,'panel'])),
  temporary_voice_panels:Object.fromEntries("name enabled hub category template limit".split(" ").map(k=>[k,"panel"])),
  starboard_panels:Object.fromEntries("name enabled channel emojis threshold selfReact includeRepost autoRemove stack botReact singleEmoji skipBots minAge maxAge roleMode roles channelMode channels message".split(" ").map(k=>[k,"panel"])),
  static_counters: {
    panelManaged:'boolean',
    name: 'text',
    enabled: 'boolean',
    channel: 'optional_voice',
    category: 'optional_category',
    autoCreate: 'boolean',
    createCategory: 'boolean',
    metric: 'counter_metric',
    role: 'optional_role',
    format: 'text',
    interval: 'number'
  },
  level_rewards: { name: 'text', level: 'number', role: 'role' },
  voice_level_rewards: { name:'text',level:'number',role:'role' },
  guard_rules: {
    name: 'text',
    keyword: 'text',
    match: 'match',
    channel: 'optional_channel',
    exemptRoles: 'roles',
    action: 'guard_action',
    timeout: 'number'
  },
  ticket_panels: {
    name: 'text',
    enabled: 'boolean',
    channel: 'channel',
    category: 'category',
    supportRole: 'staff_role',
    supportRoles: 'staff_roles',
    question: 'text',
    questions: 'ticket_questions',
    interface: 'panel_interface',
    buttonStyle: 'button_style',
    emoji: 'emoji_text',
    description: 'optional_text',
    message: 'message',
    openingMessage: 'message',
    closingMessage: 'message',
    ticketName: 'text',
    maxOpen: 'number',
    inactiveHours: 'number',
    blacklistRoles: 'staff_roles',
    logChannel: 'optional_channel',
    transcriptDM: 'boolean',
    closedCategory:'optional_category', panelRows:'panel', modalEnabled:'boolean',modalTitle:'text',askConfirmation:'boolean',closeOnLeave:'boolean',claiming:'boolean',transcriptEnabled:'boolean',transcriptChannel:'optional_channel',supportMessage:'message',confirmationMessage:'message',reopenedMessage:'message',deleteMessage:'message',claimMessage:'message',buttons:'panel'
  },
  role_panels: {
    name: 'text',
    enabled: 'boolean',
    channel: 'channel',
    role1: 'optional_role',
    role2: 'optional_role',
    mode: 'panel_mode',
    interface: 'role_interface',
    extraRoles: 'roles',
    options: 'role_options',
    requiredRole: 'optional_role',
    allowedRoles: 'staff_roles',
    blacklistRoles: 'staff_roles',
    maxRoles: 'number',
    temporaryMinutes: 'number',
    removeOnToggle: 'boolean',
    message: 'message'
  },
  forms: Object.fromEntries('name enabled type description questions question1 question2 membersOnly roleMode gateRoles once cooldown deniedDelay opens closes limit closedMessage channel mentionRoles reactions thread anonymous viewers managers reviewers requireReason'.split(' ').map(x=>[x,'panel'])),
  calendar_panels:Object.fromEntries('name enabled channel header button mode display day hour timezone update roles'.split(' ').map(x=>[x,'panel'])),
  giveaway_panels:Object.fromEntries('name prize description channel minutes winners requiredRoles restrictedRoles bonusRoles bonusWeight minAccountAge minMembership minLevel minMessages winnerDM entryLabel entryStyle emoji message announcement startMode startLocal endLocal timezone'.split(' ').map(x=>[x,'panel'])),
  factions: { name: 'text', role: 'role', description:'optional_text' },
  templates: { name: 'text', category: 'optional_text', message: 'message' },
  builder_messages: {name:'text',channel:'optional_channel',delivery:'delivery_mode',webhookName:'optional_text',webhookAvatar:'optional_text',webhookUrl:'optional_text',sendMode:'optional_text',replyTo:'optional_text',local:'optional_text',timezone:'timezone',repeat:'recurrence',message:'message'},
  command_triggers: { name: 'text', enabled: 'boolean', channel: 'optional_channel', requiredRoles: 'staff_roles', ignoredRoles: 'staff_roles', cooldown: 'number', message: 'message' },
  shop_categories: { name: 'text', description: 'optional_text', enabled: 'boolean', order: 'number' },
  shop: { name: 'text', description: 'text', price: 'number', stock: 'number', category: 'optional_text', type: 'shop_type', role: 'optional_role', emoji:'emoji_text', image:'optional_text', enabled:'boolean', unlimited:'boolean', limit:'number', requiredRole:'optional_role', refundable:'boolean', refundRate:'number', benefit:'optional_text', effect:'perk_effect', effectPercent:'number' },
  schedules: {
    name: 'text',
    channel: 'channel',
    time: 'date',
    repeat: 'recurrence',
    timezone: 'timezone',
    delivery: 'delivery_mode',
    webhookName: 'optional_text',
    webhookAvatar: 'optional_text',
    webhookUrl: 'optional_text',
    message: 'message'
  }
};

export async function list(g, kind) {
  return (await q('record.list', [g, kind])).rows;
}

export function validateRecord(g, k, d) {
  const spec = collections[k];
  if (
    !Object.hasOwn(collections, k) ||
    !spec ||
    !d ||
    typeof d !== 'object' ||
    Array.isArray(d) ||
    Object.keys(d).some((x) => !Object.hasOwn(spec, x))
  ) {
    throw new AppError('Unknown collection field');
  }
  if(k==='feed_subscriptions'){const value=validateFeed(d,g);if(value.version!==2){if(!g.channels.cache.has(value.channel)||typeof value.name!=='string'||!value.name.trim())throw new AppError('Invalid legacy feed');validateTemplate(value.message);}return value;}
  if(k==='reason_presets'){try{return normalizeReasonPreset(d)}catch(e){throw new AppError(e.message)}}
  if(k==='auto_nick_panels'){if(typeof d.nickname!=='string'||!d.nickname.trim()||d.nickname.length>200||!['none','lowercase','uppercase','titlecase'].includes(d.format)||!['join','role'].includes(d.trigger)||typeof d.enabled!=='boolean'||(d.trigger==='role'&&(!g.roles.cache.has(d.role)||d.role===g.id)))throw new AppError('Choose a valid nickname template, format and trigger role');return {...d,role:d.trigger==='role'?d.role:''};}
  if(k==='persistent_role_panels'){if(!autoRoleSafe(g,g.roles.cache.get(d.role))||!['keep','remove'].includes(d.onRemoval))throw new AppError('Choose a safe role and removal policy');return d;}
  if(k==='temporary_role_panels'){if(typeof d.enabled!=='boolean'||!autoRoleSafe(g,g.roles.cache.get(d.role))||!['remove','restore'].includes(d.mode)||!['reset','ignore','extend'].includes(d.reassign)||!panelDuration(d.duration))throw new AppError('Select a safe role, valid mode and duration');return d;}
  if(['temporary_voice_panels','starboard_panels'].includes(k))return validateEngagementPanel(g,k,d);
  if(k==='forms')return validateFormPanel(g,d);
  if(k==='calendar_panels')return validateCalendarPanel(g,d);
  if(k==='giveaway_panels')return validateGiveawayPanel(g,d);
  if(k==='ticket_panels')return validateTicketPanel(g,d);
  if(['auto_responder_panels','auto_thread_panels','sticky_panels'].includes(k))return validateMessagingPanel(g,k,d);
  if(k==='factions')d={description:'',...d};
  if(k==='templates'){d={category:'General',...d};if(typeof d.category!=='string'||d.category.length>80)throw new AppError('Category maximum 80 characters');}
  if(k==='builder_messages'){
   d={channel:'',delivery:'bot',webhookName:'',webhookAvatar:'',webhookUrl:'',sendMode:'now',replyTo:'',local:'',timezone:'UTC',repeat:'once',...d};
   if(!['now','reply','schedule'].includes(d.sendMode)||d.name?.length>100||d.replyTo&&!/^\d{17,22}$/.test(d.replyTo))throw new AppError('Invalid message metadata');
   validateDelivery(d);
  }
  if (k === 'shop_categories') d = {enabled:true,order:0,...d};
  if (k === 'shop') {
    const legacy=d.type==='refundable';
    d={category:'',type:'consumable',role:'',emoji:'',image:'',enabled:true,unlimited:false,limit:0,requiredRole:'',refundable:legacy,refundRate:legacy?100:70,benefit:'',effect:'none',effectPercent:0,...d};
    if(legacy)d.type='role';
    if(!['consumable','one-time','perk','role','collectible'].includes(d.type))throw new AppError('Invalid shop item type');
    if(d.type==='role'&&(!d.role||!roleSafe(g,g.roles.cache.get(d.role))))throw new AppError('Choose a safe assignable role');
    if(d.type!=='role')d.role='';
    if(d.refundRate>100)throw new AppError('Refund percent must be 0–100');
    if(d.image&&!/^https:\/\//i.test(d.image))throw new AppError('Image must be an HTTPS URL');
    if(d.type==='perk'&&(!d.benefit.trim()||!['work','chat','voice'].includes(d.effect)||d.effectPercent<1||d.effectPercent>50))throw new AppError('Specify a perk description and 1–50% work, chat or voice bonus');
    if(d.type!=='perk'){d.effect='none';d.effectPercent=0;}
  }
  if (k === 'command_triggers') {
    d = { enabled: true, channel: '', requiredRoles: [], ignoredRoles: [], cooldown: 10, ...d };
    if (!/^[a-z0-9_-]{1,32}$/i.test(d.name ?? '') || d.cooldown > 3600) throw new AppError('Use a command name (1–32 letters, digits, hyphens or underscores) and cooldown up to 3600 seconds');
    d.name = d.name.toLowerCase();
  }
  if (k === 'log_rules') {
    d = {
      enabled: true,
      delivery: 'bot',
      webhookName: '',
      webhookAvatar: '',webhookUrl:'',
      sourceChannels: [],
      ignoredChannels: [],
      ignoredRoles: [],
      premium: true,
      includeContent: false,
      ignoredUsers: '',
      ...d
    };
  }
  if (k === 'feed_subscriptions') {
    d = { enabled: true, platform: 'youtube', filter: '', interval: 5, ...d };
  }
  if (k === 'warning_presets') d = { enabled: true, reason: '', expireDays: 0, ...d };
  if (k === 'invite_labels' && (!/^[a-zA-Z0-9_-]{1,32}$/.test(d.code ?? '') || (d.source ?? '').length > 100)) throw new AppError('Use a valid Discord invite code and short source label');
  if (k === 'warning_thresholds') {
    d = { enabled: true, action: 'timeout', seconds: 600, role: '', metric: 'points', ...d };
    if (!['points','count'].includes(d.metric)||d.metric==='count'&&(!['timeout','kick','ban'].includes(d.action)||!Number.isInteger(d.points))) throw new AppError('Invalid warning panel');
  }
  if (k === 'honeypots') {
    d = {
      enabled: true,
      seconds: 600,
      immuneRoles: [],
      immuneUsers: '',
      logChannel: '',
      deleteMessage: true,
      ...d
    };
  }
  if (k === 'ticket_panels') {
    d = {
      enabled: true,
      supportRoles: [],
      questions: [],
      buttonStyle: 'primary',
      emoji: '',
      description: 'Open a private support ticket',
      openingMessage: systemTemplate(
        'Welcome {user.mention}! Please describe your request.',
        '◆ Ticket opened'
      ),
      closingMessage: systemTemplate('Ticket {ticket.id} closed.', '◆ Ticket closed'),
      ticketName: 'ticket-{user.username}',
      maxOpen: 1,
      inactiveHours: 0,
      blacklistRoles: [],
      logChannel: '',
      transcriptDM: false,
      ...d
    };
  }
  if (k === 'action_rules') {
    d = {
      enabled: true,
      event: 'join',description:'',guildCooldown:0,userCooldown:1,allowedChannels:[],deniedChannels:[],allowedRoles:[],deniedRoles:[],
      channelFilter: '',
      requiredRole: '',
      excludedRoles: [],
      contains: '',
      ...d
    };
  }
  if (k === 'static_counters') {
    d = {
      panelManaged:false,
      enabled: true,
      channel: '',
      category: '',
      autoCreate: false,
      createCategory: false,
      metric: 'members',
      role: '',
      format: 'Members: {stat.value}',
      interval: 10,
      ...d
    };
  }
  if (k === 'schedules') {
    d = {
      repeat: 'once',
      timezone: 'UTC',
      delivery: 'bot',
      webhookName: '',
      webhookAvatar: '',webhookUrl:'',
      ...d
    };
  }
  if (k === 'role_panels') {
    d = {
      enabled: true,
      interface: 'button',
      mode: 'multi',
      role1: '',
      role2: '',
      extraRoles: [],
      options: [],
      requiredRole: '',
      allowedRoles: [],
      blacklistRoles: [],
      maxRoles: 2,
      temporaryMinutes: 0,
      removeOnToggle: true,
      ...d
    };
  }
  for (const [key, type] of Object.entries(spec)) {
    const v = d[key];
    if (k === 'log_rules' && ['sourceChannels', 'ignoredChannels'].includes(key) && (!Array.isArray(v) || new Set(v).size !== v.length || v.some(x => !g.channels.cache.has(x)))) {
      throw new AppError('Choose distinct server channels or categories');
    }
    if (type === 'log_event' && !logEvents.includes(v)) {
      throw new AppError('Invalid log event');
    }
    if (type === 'feed_platform' && !['youtube', 'twitch', 'reddit', 'rss', 'artist'].includes(v)) {
      throw new AppError('Invalid platform');
    }
    if (type === 'warning_action' && !['timeout', 'kick', 'ban', 'role', 'role_remove', 'notify'].includes(v)) {
      throw new AppError('Invalid warning action');
    }
    if (type === 'honeypot_action' && !['alert', 'warn', 'timeout', 'kick', 'ban'].includes(v)) {
      throw new AppError('Invalid honeypot punishment');
    }
    if (
      ['warning_presets', 'warning_thresholds'].includes(k) &&
      key === 'points' &&
      (v < 1 || v > (k === 'warning_presets' ? 100 : 1000))
    ) {
      throw new AppError('Invalid points');
    }
    if (
      ['warning_thresholds', 'honeypots'].includes(k) &&
      key === 'seconds' &&
      (v < (k==='warning_thresholds'&&d.metric==='count'&&d.action!=='timeout'?0:1) || v > 2419200)
    ) {
      throw new AppError('Invalid duration');
    }
    if (k === 'warning_presets' && key === 'expireDays' && v > 365) throw new AppError('Expiry must be 0–365 days');
    if (type === 'button_style' && !['primary', 'secondary', 'success', 'danger'].includes(v)) {
      throw new AppError('Invalid button style');
    }
    if (
      type === 'staff_role' &&
      (!g.roles.cache.has(v) || v === g.id || g.roles.cache.get(v).managed)
    ) {
      throw new AppError('Choose a server role');
    }
    if (
      type === 'staff_roles' &&
      (!Array.isArray(v) ||
        v.length > 10 ||
        new Set(v).size !== v.length ||
        v.some((x) => !g.roles.cache.has(x) || x === g.id))
    ) {
      throw new AppError('Choose up to ten server roles');
    }
    if (
      type === 'ticket_questions' &&
      (!Array.isArray(v) ||
        v.length > 4 ||
        v.some(
          (q) =>
            typeof q.label !== 'string' ||
            !q.label.trim() ||
            q.label.length > 45 ||
            typeof q.required !== 'boolean'
        ))
    ) {
      throw new AppError('Choose up to four additional questions');
    }
    if (k === 'ticket_panels' && key === 'maxOpen' && (v < 1 || v > 10)) {
      throw new AppError('Ticket limit 1–10');
    }
    if (k === 'ticket_panels' && key === 'inactiveHours' && v > 720) {
      throw new AppError('Inactivity limit 720 hours');
    }
    if (type === 'action_event' && !actionEvents.includes(v)) {
      throw new AppError('Invalid event');
    }
    if (type === 'action_steps') {
      validateSteps(g, v);
    }
    if (
      type === 'emoji_text' &&
      (typeof v !== 'string' || v.length > 100 || (/^\d{17,22}$/.test(v) && !g.emojis.cache.has(v)))
    ) {
      throw new AppError('Choose a server emoji or Unicode emoji');
    }
    if (type === 'optional_text' && (typeof v !== 'string' || v.length > 1000)) {
      throw new AppError('Invalid ' + key);
    }
    if (type === 'timezone' && !validZone(v)) {
      throw new AppError('Invalid timezone');
    }
    if (type === 'delivery_mode' && !['bot', 'webhook','custom_webhook'].includes(v)) {
      throw new AppError('Invalid delivery mode');
    }
    if (type === 'boolean' && typeof v !== 'boolean') {
      throw new AppError('Invalid ' + key);
    }
    if (type === 'optional_voice' && v !== '' && g.channels.cache.get(v)?.type !== 2) {
      throw new AppError('Invalid voice channel');
    }
    if (type === 'optional_category' && v !== '' && g.channels.cache.get(v)?.type !== 4) {
      throw new AppError('Invalid category');
    }
    if (
      type === 'counter_metric' &&
      !['members', 'humans', 'bots', 'online', 'role', 'boosts', 'channels', 'roles'].includes(v)
    ) {
      throw new AppError('Invalid counter type');
    }
    if (k === 'static_counters' && key === 'interval' && (v < 10 || v > 1440)) {
      throw new AppError('Choose interval from 10–1440 minutes');
    }
    if (type === 'text' && (typeof v !== 'string' || !v.trim() || v.length > 1000)) {
      throw new AppError('Invalid ' + key);
    }
    if (type === 'number' && (!Number.isSafeInteger(v) || v < 0 || v > 100000000)) {
      throw new AppError('Invalid ' + key);
    }
    if (type === 'message') {
      validateTemplate(v);
      if (key === 'message' && k==='ticket_panels') validateTemplate(v, {classic:true});
    }
    if (type === 'role' && ['level_rewards','voice_level_rewards'].includes(k) && (!g.roles.cache.has(v) || v === g.id)) {
      throw new AppError('Role not found');
    }
    if (
      type === 'role' &&
      !['level_rewards','voice_level_rewards'].includes(k) &&
      (!g.roles.cache.has(v) ||
        g.roles.cache.get(v).managed ||
        g.roles.cache.get(v).permissions.bitfield !== 0n ||
        g.roles.cache.get(v).id === g.id)
    ) {
      throw new AppError('Use a role without server permissions');
    }
    if (['channel','log_destination'].includes(type) && !(type==='log_destination'&&v==='') && ![0, 5].includes(g.channels.cache.get(v)?.type)) {
      throw new AppError('Invalid channel');
    }
    if (
      type === 'roles' &&
      (!Array.isArray(v) ||
        v.length > 23 ||
        new Set(v).size !== v.length ||
        v.some(
          (x) =>
            !g.roles.cache.has(x) ||
            g.roles.cache.get(x).managed ||
            g.roles.cache.get(x).permissions.bitfield !== 0n ||
            x === g.id
        ))
    ) {
      throw new AppError('Use distinct roles without guild permissions');
    }
    if (type === 'panel_mode' && !Object.hasOwn(rolePanelModes, v)) {
      throw new AppError('Invalid reaction role type');
    }
    if (type === 'category' && g.channels.cache.get(v)?.type !== 4) {
      throw new AppError('Invalid category');
    }
    if (type === 'role_interface' && !['button', 'menu', 'reaction'].includes(v)) {
      throw new AppError('Choose button, menu or reaction');
    }
    if (type === 'role_options') {
      if (!Array.isArray(v) || v.length > panelCapacity(d.interface)) {
        throw new AppError('Role entry limit: ' + panelCapacity(d.interface));
      }
      if(d.interface==='button')try{buttonOptionRows(v)}catch(error){throw new AppError(error.message)}
      const ids = [];
      for (const a of v) {
        if (
          !a ||
          typeof (a.name ?? '') !== 'string' ||
          (a.name ?? '').length > 100 ||
          typeof a.label !== 'string' ||
          !a.label.trim() ||
          a.label.length > (d.interface === 'button' ? 80 : 100) ||
          typeof (a.description ?? '') !== 'string' ||
          (a.description ?? '').length > 100 ||
          typeof (a.emoji ?? '') !== 'string' ||
          (a.emoji ?? '').length > 100 ||
          !['primary', 'secondary', 'success', 'danger'].includes(a.style) ||
          !Array.isArray(a.roles) ||
          (!['message','ephemeral'].includes(a.action)&&!a.roles.length) ||
          a.roles.length > 5
        ) {
          throw new AppError('Invalid role option');
        }
        if(!['role','multiple','random','message','ephemeral'].includes(a.action??'multiple')||((a.action==='role')&&a.roles.length!==1)||(['message','ephemeral'].includes(a.action)&&(!a.message?.trim()||typeof a.message!=='string'||a.message.length>2000||a.roles.length))||(a.action==='ephemeral'&&d.interface==='reaction')||(a.disableEmoji!==undefined&&typeof a.disableEmoji!=='boolean')||(a.notify!==undefined&&typeof a.notify!=='boolean'))throw new AppError('Invalid option action or message');
        if (a.emoji && !g.emojis?.cache?.has(a.emoji)) {
          const graphemes = [...new Intl.Segmenter().segment(a.emoji)];
          if (
            graphemes.length !== 1 ||
            !/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(a.emoji) ||
            !/^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u200D\u20E3#*0-9\u{E0020}-\u{E007F}]+$/u.test(
              a.emoji
            )
          ) {
            throw new AppError('Choose a valid Unicode or server emoji');
          }
        }
        for (const id of a.roles) {
          const r = g.roles.cache.get(id);
          if (!r || r.managed || r.id === g.id || r.permissions.bitfield !== 0n) {
            throw new AppError('Role option must use unprivileged roles');
          }
          ids.push(id);
        }
      }
      if (ids.length !== new Set(ids).size || ids.length > 50) {
        throw new AppError('Do not repeat roles across options (max 50 roles)');
      }
    }
    if (k === 'role_panels' && key === 'temporaryMinutes' && v > 43200) {
      throw new AppError('Temporary roles: max 30 days');
    }
    if (type === 'panel_interface' && !['button', 'menu'].includes(v)) {
      throw new AppError('Choose button or menu');
    }
    if (k === 'ticket_panels' && key === 'question' && v.length > 45) {
      throw new AppError('Question limit 45 characters');
    }
    if (type === 'guard_action' && !['alert', 'delete', 'timeout'].includes(v)) {
      throw new AppError('Invalid guard action');
    }
    if (type === 'recurrence' && !['once', 'daily', 'weekly', 'monthly'].includes(v)) {
      throw new AppError('Invalid recurrence');
    }
    if (k === 'guard_rules' && key === 'timeout' && (v < 1 || v > 2419200)) {
      throw new AppError('Timeout must be 1–2419200 seconds');
    }
    if (
      type === 'match' &&
      !['exact', 'contains', 'starts', 'ends', 'wildcard', 'regex'].includes(v)
    ) {
      throw new AppError('Invalid match type');
    }
    if (
      type === 'optional_channel' &&
      v !== '' &&
      ![0, 5].includes(g.channels.cache.get(v)?.type)
    ) {
      throw new AppError('Invalid optional channel');
    }
    if (type === 'optional_role' && v !== '' && !g.roles.cache.has(v)) {
      throw new AppError('Invalid required role');
    }
    if (['level_rewards','voice_level_rewards'].includes(k) && key === 'level' && (v < 1 || v > 1000)) {
      throw new AppError('Level must be 1–1000');
    }
    if (type === 'date' && (!Number.isFinite(Date.parse(v)) || Date.parse(v) <= Date.now())) {
      throw new AppError('Schedule must be in the future');
    }
  }
  if (k === 'guard_rules') {
    if (d.keyword.length > 200) {
      throw new AppError('Maximum pattern length 200');
    }
    if (d.match === 'regex') {
      compilePattern(d.keyword);
    }
  }
  if (
    k === 'warning_thresholds' &&
    ['role', 'role_remove'].includes(d.action) &&
    !roleSafe(g, g.roles.cache.get(d.role))
  ) {
    throw new AppError('Select a safe manageable role');
  }
  if (['schedules', 'log_rules'].includes(k)) {
    validateDelivery(d);
    if (k === 'log_rules' && d.enabled !== false) {
      const destination = g.channels.cache.get(d.channel);
      const perms = destination?.permissionsFor?.(g.members.me);
      if (perms && !perms.has(P.ViewChannel | P.SendMessages | P.EmbedLinks | (d.delivery === 'webhook' ? P.ManageWebhooks : 0n))) {
        throw new AppError('Bot needs View Channel, Send Messages, Embed Links and (for webhook delivery) Manage Webhooks');
      }
    }
    if (k === 'log_rules' && d.enabled !== false && d.includeContent && d.channel && (!g.roles.everyone || g.channels.cache.get(d.channel)?.permissionsFor(g.roles.everyone)?.has(P.ViewChannel) !== false)) {
      throw new AppError('Choose a private log destination before enabling message text');
    }
  }
  if (k === 'feed_subscriptions') {
    validateFeed(d);
  }
  if (
    k === 'static_counters' &&
    ((!d.channel && !d.autoCreate) ||
      (d.metric === 'role' && !d.role) ||
      (!d.format.includes('{stat.value}') && !d.format.includes('{count}')) || d.format.length>100)
  ) {
    throw new AppError(
      'Counter requires a channel or automatic creation, a role when applicable, and {count} (or {stat.value})'
    );
  }
  if (k === 'role_panels') {
    const hasRows=blocks=>blocks?.some(b=>b.kind==='action'||hasRows(b.blocks));
    if(d.message?.templateId||d.message?.actionRows?.length||d.message?.buttons?.length||hasRows(d.message?.blocks))throw new AppError('Role controls are configured in Options, not in the message editor');
    if (['binding','remove'].includes(d.mode) && d.temporaryMinutes) {
      throw new AppError('Binding choices cannot expire; use a different mode for temporary roles');
    }
    d.options = d.options.map((o) => ({ ...o, name: o.name?.trim() || o.label }));
    const ids = d.options.length
      ? d.options.flatMap((x) => x.roles)
      : [d.role1, d.role2, ...d.extraRoles].filter(Boolean);
    if (
      (!ids.length&&!d.options.length) ||
      new Set(ids).size !== ids.length ||
      d.maxRoles < 1 ||
      d.maxRoles > 25 ||
      (!d.options.length && ids.length > panelCapacity(d.interface))
    ) {
      throw new AppError('Choose distinct role options and a valid limit');
    }
    if (
      d.interface === 'reaction' &&
      (!d.options.length ||
        d.options.some((x) => !x.emoji||x.disableEmoji) ||
        new Set(d.options.map((x) => x.emoji)).size !== d.options.length)
    ) {
      throw new AppError('Reaction panels require a unique emoji per option');
    }
  }
  return d;
}

function panelAssignments(d) {
  return [d.role1, d.role2, ...(d.extraRoles ?? []), ...(d.options ?? []).flatMap(option => option.roles ?? [])];
}
export async function writeRecord(g, k, d, actor, id, revision) {
  d = validateRecord(g, k, d);
  if(d.delivery)protectDelivery(d,g.id);
  if(k==='action_rules')for(const step of d.steps)protectDelivery(step,g.id);
  const assigned = k === 'role_panels' ? panelAssignments(d)
    : ['level_rewards','voice_level_rewards','warning_thresholds','factions','temporary_role_panels','persistent_role_panels'].includes(k) ? [d.role]
    : k === 'shop' && d.type === 'role' ? [d.role]
    : k === 'action_rules' ? (d.steps ?? []).filter(s => ['add_role','remove_role','toggle_role'].includes(s.type)).map(s => s.role) : [];
  if (assigned.some(Boolean)) await assertUnreservedRoles(g, assigned.filter(Boolean));
  const result = await tx(async (query) => {
    if(['level_rewards','voice_level_rewards'].includes(k)&&!id){
      await query('guild.transaction_lock',[g.id]);
      const rows=(await query('record.list',[g.id,k])).rows;
      if(rows.length>=10)throw new AppError('Maximum 10 reward roles per track');
      if(rows.some(row=>row.data.role===d.role))throw new AppError('This role already has a reward',409);
    }
    if(k==='reason_presets'){await query('guild.transaction_lock',[g.id]);if((await query('record.list',[g.id,k])).rows.some(r=>r.id!==id&&r.data.key.toLowerCase()===d.key.toLowerCase()))throw new AppError('Preset key already exists',409);}
    if(k==='persistent_role_panels'){await query('guild.transaction_lock',[g.id]);const rows=(await query('record.list',[g.id,k])).rows;if(rows.some(r=>r.id!==id&&r.data.role===d.role))throw new AppError('Only one persistent panel per role');if(id&&rows.find(r=>r.id===id)?.data.role!==d.role)throw new AppError('Create a new panel to change its role');}
    if(k==='temporary_role_panels'){await query('guild.transaction_lock',[g.id]);if((await query('record.list',[g.id,k])).rows.some(r=>r.id!==id&&r.data.role===d.role))throw new AppError('Only one temporary role panel per role');}
    if (k === 'shop' || k === 'shop_categories') {
      await query('guild.transaction_lock', [g.id]);
      const rows = (await query('record.list', [g.id, k])).rows;
      if (k === 'shop' && d.category && !(await query('record.get', [g.id, 'shop_categories', d.category])).rowCount) throw new AppError('Category no longer exists');
      if (k === 'shop' && d.type === 'role' && rows.some(row => row.id !== id && row.data.role === d.role && ['refundable','role'].includes(row.data.type))) throw new AppError('This role already has a shop item');
      if (k === 'shop' && id) {
        const old = rows.find(row => row.id === id)?.data;
        if(old && (old.type === 'refundable' ? 'role' : old.type??'consumable') !== d.type) throw new AppError('Create a new item to change its type');
        if (['refundable','role'].includes(old?.type) && (d.type !== 'role' || d.role !== old.role)) throw new AppError('Create a new item to change a refundable role; existing buyers retain their entitlement');
      }
    }
    if(['temporary_voice_panels','starboard_panels','sticky_panels','auto_thread_panels'].includes(k)){await query('guild.transaction_lock',[g.id]);if((await query('record.list',[g.id,k])).rows.some(r=>r.id!==id&&(k==='temporary_voice_panels'?r.data.hub===d.hub:r.data.channel===d.channel)))throw new AppError('Only one panel per channel');}
    if (['command_triggers','action_rules'].includes(k)) {
      await query('guild.transaction_lock', [g.id]);
      const rows = (await query('record.list', [g.id, k])).rows;
      if (rows.some(row => row.id !== id && row.data.name === d.name)) throw new AppError('A response with this name already exists', 409);
    }
    if(k==='warning_thresholds'&&d.metric==='count'){await query('guild.transaction_lock',[g.id]);const panels=(await query('record.list',[g.id,k])).rows.filter(r=>r.id!==id&&r.data.metric==='count');if(panels.length>=10)throw new AppError('Maximum 10 warning panels');}
    if(k==='feed_subscriptions'){await query('guild.transaction_lock',[g.id]);const rows=(await query('record.list',[g.id,k])).rows;if(rows.length>=100&&!id)throw new AppError('Maximum 100 feed panels per server');if(rows.some(r=>r.id!==id&&r.data.platform===d.platform&&(r.data.provider??'apple')===d.provider&&r.data.creator===d.creator&&r.data.channel===d.channel))throw new AppError('This source is already tracked in that channel',409);}
    const previous=id?(await query('record.get',[g.id,k,id])).rows[0]?.data:null;
    const creating=!id;
    if (id) {
      const r = await query('record.version_update', [
        g.id,
        k,
        id,
        JSON.stringify(d),
        actor,
        revision
      ]);
      if (!r.rowCount) {
        throw new AppError('Revision conflict or missing record', 409);
      }
    } else {
      id = randomUUID();
      await query('record.create', [g.id, k, id, JSON.stringify(d), actor]);
    }
    if(k==='persistent_role_panels'&&creating)await query('persistent.panel.migrate',[g.id,id,d.role,actor]);
    if (k === 'schedules') {
      const existing = (await query('job.get', [g.id, id])).rows[0];
      if (existing && !['pending', 'paused'].includes(existing.status)) {
        throw new AppError(
          'Completed or executing schedules cannot be edited; duplicate instead',
          409
        );
      }
      await query('job.message.upsert', [id, g.id, JSON.stringify(d), d.time]);
    }
    await audit(g.id, actor, 'collection.save', { kind: k, id, operation:creating?'created':'updated', changes:auditFieldChanges(previous??{},d) }, query);
    return { id };
  });
  if (k === 'log_rules') invalidateLogRules(g.id);
  return result;
}

export async function deleteRecord(g, k, id, actor, rev) {
  const result = await tx(async (query) => {
    if (k === 'shop' || k === 'shop_categories') await query('guild.transaction_lock', [g]);
    if (k === 'shop_categories' && (await query('record.list', [g, 'shop'])).rows.some(x => x.data.category === id)) throw new AppError('Move or delete items before deleting this category');
    const previous=(await query('record.get',[g,k,id])).rows[0]?.data;
    const r = await query('record.version_delete', [g, k, id, rev]);
    if (!r.rowCount) {
      throw new AppError('Revision conflict', 409);
    }
    if(k==='persistent_role_panels')await query('persistent.panel.clear',[g,id]);
    if (k === 'schedules') {
      await query('job.cancel', [g, id]);
    }
    await audit(g, actor, 'collection.delete', { kind: k, id, changes:auditFieldChanges(previous??{},{}) }, query);
  });
  if (k === 'log_rules') invalidateLogRules(g);
  return result;
}
