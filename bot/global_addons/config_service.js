import {migrateLegacyAdmission} from '../../shared/security_settings.js';
import {validInviteMessages,validInviteLabels} from '../../shared/invite_settings.js';
import {sealWebhook} from '../features/webhook_credentials.js';
import {moderationLogActions} from '../../shared/log_catalog.js';
import {categories as blockCategories,normalizeEntry as normalizeBlockEntry} from '../../shared/blocklist_library.js';
import {durationPolicy,parseDuration} from '../../shared/durations.js';
import {normalizeGifs,validatePalette,gameCatalog,animeSeries} from '../../shared/social_game_settings.js';
import {validateCardLayout} from '../../shared/card_layout.js';
import {auditFieldChanges} from '../../shared/audit_changes.js';
import {applyGlobalDefaults,checkGlobalLocks,globalDefaults,globalLogDefaults,checkLogLocks,preserveLockedLogValues} from '../features/owner_management.js';
import { defaultMessageOverride } from '../features/owner_studio.js';
import {validImageSource} from '../../shared/image_sources.js';
import { auditDisplayOptions } from '../../shared/log_design.js';
import { logSections,logGroups,activeLogEvents,normalizeLogRouting } from '../../shared/log_catalog.js';
import { normalizeHex,validCardPaint } from '../../shared/color_system.js';
import { verifyProfileImages } from '../features/bot_profile.js';
import { q, tx, audit } from './db.js';
import { registry, defaults } from './config_registry.js';
import { validateTemplate } from './embed_renderer.js';
import { AppError } from './error_logger.js';
import { ownerOnly, configScope } from '../../shared/dashboard_access.js';
import { roleSafe, autoRoleSafe, dashboardOnlyRoles, assertUnreservedRoles, assertOwner } from './permission_guard.js';
import { randomUUID } from 'node:crypto';

// Merge stored values with the module defaults.
export async function getConfig(g, k, query = q) {
  if (!Object.hasOwn(registry, k)) {
    throw new AppError('Unknown module', 404);
  }
  const row = (await query('config.get', [g, k])).rows[0];
  const value = k==='security_permits'?{...defaults(k),...row?.value}:applyGlobalDefaults(g,k,defaults(k),(['earning','shop'].includes(k)?Object.fromEntries(Object.entries(row?.value ?? {}).filter(([key])=>Object.hasOwn(registry[k].fields,key))):row?.value??{}));
  for(const [field,def] of Object.entries(registry[k].fields))if(def.type==='message'&&!Object.hasOwn(row?.value??{},field)&&!Object.hasOwn(globalDefaults(g,k),field)){const replacement=defaultMessageOverride(k,field,g);if(replacement)value[field]=structuredClone(replacement);}
  if(k==='logs'){if(value.deliveryMode==='route')value.deliveryMode='bot';value.retentionDays=1;value.customDefault=false;value.routing=globalLogDefaults(g,normalizeLogRouting(row?.value&&!row.value.routing?{...value,routing:{categories:{},events:{}}}:value));}
  if(k==='invite_tracker'){
    const raw=row?.value??{};
    if(!Object.hasOwn(raw,'joinEnabled')||!Object.hasOwn(raw,'leaveEnabled')||!Object.hasOwn(raw,'inviteLogChannel')){
      const logRow=(await query('config.get',[g,'logs'])).rows[0]?.value??{};
      const routing=normalizeLogRouting({...defaults('logs'),...logRow,routing:logRow.routing??{categories:{},events:{}}});
      const old=(key,cat)=>{
        const original=logRow.routing??{},item=original.events?.[key],category=original.categories?.[original.version===2?cat:key.startsWith('member_')?'members':'server'];
        if(original.version===2)return Object.hasOwn(routing.events[key]??{},'channel')?routing.events[key].channel:routing.categories[cat]?.channel??'';
        if(item?.mode==='off'||category?.mode==='off')return '';
        const group=key==='member_join'?'joins':key==='member_leave'?'leaves':'server';
        return item?.mode==='on'||category?.mode==='on'||item?.channel||logRow[group]?item?.channel||category?.channel||logRow[group+'Channel']||logRow.channel||'':'';
      };
      for(const [mode,event] of [['join','member_join'],['leave','member_leave']]){
        if(!Object.hasOwn(raw,mode+'Enabled')){const ch=raw.enabled&&raw.channel?raw.channel:logRow.enabled?old(event,'server'):'';value[mode+'Channel']=ch||'';value[mode+'Enabled']=!!ch;if(ch)value.enabled=true;}
      }
      if(!Object.hasOwn(raw,'inviteLogChannel')){const create=logRow.enabled?old('invite_create','invites'):'',del=logRow.enabled?old('invite_delete','invites'):'';value.inviteLogChannel=create||del||'';value.logInviteCreate=!!create;value.logInviteDelete=!!del;if(value.inviteLogChannel)value.enabled=true;}
    }
  }
  // The SQL migration snapshots existing guilds. Also support legacy data imported
  // later, without deriving new Join Gate settings from a newly-saved Raid config.
  if(k==='security_general'&&!row?.value){
    const legacy=async key=>(await query('config.get',[g,key])).rows[0]?.value??{};
    const [a,v,n,raid]=await Promise.all(['auto_roles','verification','anti_nuke','anti_raid'].map(legacy));
    Object.assign(value,migrateLegacyAdmission({auto_roles:a,verification:v,anti_nuke:n,anti_raid:raid}).general);
  }
  if(k==='join_gate'&&!row?.value){
    const a=(await query('config.get',[g,'anti_raid'])).rows[0]?.value;
    if(a&&!a.gateSplit)Object.assign(value,migrateLegacyAdmission({anti_raid:a}).gate);
  }
  if(k==='anti_raid'&&row?.value&&!row.value.responsePolicy){value.joinsPerMinute=Math.max(3,row.value.waveThreshold||10);value.responseMinutes=Math.max(5,Math.min(120,Math.ceil((row.value.waveHold||600)/60)));value.respondAutomatically=false;}
  if(k==='anti_nuke'&&row?.value&&!row.value.responsePolicy){value.responsePolicy=false;value.autoQuarantine=row.value.action==='quarantine';for(const key of ['kickBan','roleCreate','roleDelete','channelCreate','channelDelete','webhookCreate','webhookDelete']){value[key+'Minute']=Math.max(1,row.value.threshold||5);value[key+'Hour']=Math.max(value[key+'Minute'],value[key+'Hour']);}}
  if(k==='verification'&&row?.value&&!Object.hasOwn(row.value,'duration')){value.duration=(row.value.challengeMinutes??5)*60;value.targets='all';}
  if(k==='earning')for(const period of ['daily','weekly','monthly']) {
    if(!Object.hasOwn(row?.value??{},period+'Amount')) value[period+'Amount']=Math.round((value[period+'Min']+value[period+'Max'])/2);
  }
  // Preserve standalone legacy welcome-card delivery unless an administrator chooses a mode.
  if (k === 'welcome_image' && row?.value && !Object.hasOwn(row.value, 'imagePlacement') && !value.attachToWelcome && !value.attachToDM) value.imagePlacement = 'embed';
  // Preserve the intent of existing nickname-only configurations and pending jobs.
  if (k === 'profile' && row?.value && Object.hasOwn(row.value, 'nickname') && !Object.hasOwn(row.value, 'nicknameMode')) {
    value.nicknameMode = 'custom';
  }
  return { revision: row?.revision ?? 0, value };
}

const cache = new Map(),
  TTL = 5000;

// Read settings through the short-lived runtime cache.
export async function config(g, k) {
  const key = g + ':' + k,
    hit = cache.get(key);
  if (hit && hit.expires > Date.now()) {
    return structuredClone(hit.value);
  }
  const value = (await getConfig(g, k)).value;
  if (cache.size >= 10000) {
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { value, expires: Date.now() + TTL });
  return structuredClone(value);
}

export function invalidate(g, k) {
  cache.delete(g + ':' + k);
}

// Validate settings against the module registry and guild resources.
export function validate(k, value, g) {
  const spec = registry[k];
  if (
    !Object.hasOwn(registry, k) ||
    !spec ||
    !value ||
    Array.isArray(value) ||
    typeof value !== 'object' ||
    Object.keys(value).some((x) => !Object.hasOwn(spec.fields, x))
  ) {
    throw new AppError('Unknown configuration field');
  }
  const v = { ...defaults(k), ...value };
  for (const [key, f] of Object.entries(spec.fields)) {
    if(k==='verification'&&['role','pendingRole','minAge','challengeMinutes','challenge','message'].includes(key)||k==='anti_raid'&&['minAge','defaultAvatar','action','quarantineRole','waveThreshold','waveWindow','waveAction','waveHold','timeout','exemptRoles'].includes(key)||k==='anti_nuke'&&['quarantineRole','trustedRole','trustedRoles','channel','threshold','windowSeconds','action'].includes(key))continue;
    const a = v[key];
    if(k==='logs'&&v.routing?.version===2&&(key==='channel'||(key.endsWith('Channel')&&!['exemptChannels','moderationLogChannel'].includes(key))))continue;
    let ok = true;
    switch (f.type) {
      case 'social_gifs':try{v[key]=normalizeGifs(a)}catch(e){throw new AppError(e.message)}break;
      case 'colour_palette':try{validatePalette(a,id=>id!==g.id&&g.roles.cache.has(id))}catch(e){throw new AppError(e.message)}break;
      case 'game_keys':ok=Array.isArray(a)&&new Set(a).size===a.length&&a.every(x=>Object.hasOwn(gameCatalog,x));break;
      case 'anime_series':ok=Array.isArray(a)&&new Set(a).size===a.length&&a.every(x=>animeSeries.some(([id])=>id===x));break;
      case 'card_paint': ok=validCardPaint(a);break;
      case 'invite_messages':ok=validInviteMessages(a);break;
      case 'invite_labels':ok=validInviteLabels(a);break;
      case 'invite_ids':ok=Array.isArray(a)&&a.length<=250&&new Set(a).size===a.length&&a.every(x=>typeof x==='string'&&/^\d{17,22}$/.test(x));break;
      case 'log_webhooks': {
        ok=!!a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length<=100;
        if(ok){v[key]={};for(const [id,url] of Object.entries(a)){if(![0,5].includes(g.channels.cache.get(id)?.type)||typeof url!=='string'){ok=false;break;}v[key][id]=sealWebhook(url,g.id);}}break;
      }
      case 'log_specific':ok=Array.isArray(a)&&a.length<=25&&new Set(a.map(x=>x.source)).size===a.length&&a.every(x=>x&&Object.keys(x).length===2&&[0,2,4,5,10,11,12,13,15].includes(g.channels.cache.get(x.source)?.type)&&[0,5].includes(g.channels.cache.get(x.destination)?.type));break;
      case 'log_actions':ok=Array.isArray(a)&&new Set(a).size===a.length&&a.every(x=>moderationLogActions.includes(x));break;
      case 'log_routing': {
        const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
        ok=object(a)&&Object.keys(a).every(x=>['categories','events','version'].includes(x))&&object(a.categories)&&object(a.events)&&(a.version===undefined||a.version===2);
        if(ok)for(const [kind,entries] of Object.entries(a).filter(([key])=>key!=='version')){
          const keys=kind==='categories'?Object.keys(logSections):a.version===2?[...activeLogEvents,'member_join','member_leave','invite_create','invite_delete']:Object.values(logGroups).flat();
          for(const [id,row] of Object.entries(entries)){
            const permitted=kind==='categories'?['channel']:['channel','title','description','color','timestamp',...Object.keys(auditDisplayOptions)];if(a.version!==2)permitted.push('mode');
            if(!keys.includes(id)||!object(row)||Object.keys(row).some(x=>!permitted.includes(x))||
              (row.mode!==undefined&&!['inherit','on','off'].includes(row.mode))||
              (row.channel!==undefined&&row.channel!==''&&![0,5].includes(g.channels.cache.get(row.channel)?.type))||
              (row.title!==undefined&&(typeof row.title!=='string'||row.title.length>256))||
              (row.description!==undefined&&(typeof row.description!=='string'||row.description.length>1000))||
              (row.color!==undefined&&row.color!==''&&!normalizeHex(row.color))||
              (row.timestamp!==undefined&&typeof row.timestamp!=='boolean')||Object.keys(auditDisplayOptions).some(key=>row[key]!==undefined&&typeof row[key]!=='boolean'))ok=false;
          }
        }
        break;
      }
      case 'boolean':
        ok = typeof a === 'boolean';
        break;
      case 'decimal': ok=typeof a==='number'&&Number.isFinite(a)&&a>=f.min&&a<=f.max;break;
      case 'blocklist_categories': ok=Array.isArray(a)&&a.length<=Object.keys(blockCategories[f.kind]).length&&new Set(a).size===a.length&&a.every(x=>typeof x==='string'&&Object.hasOwn(blockCategories[f.kind],x));break;
      case 'blocklist_exclusions': ok=Array.isArray(a)&&a.length<=5000&&new Set(a).size===a.length&&a.every(x=>typeof x==='string'&&normalizeBlockEntry(f.kind,x)===x);break;
      case 'automod_list': {
        ok=Array.isArray(a)&&a.length<=(['words','domains'].includes(f.kind)?1000:100)&&new Set(a).size===a.length&&a.every(x=>typeof x==='string'&&x.length>0&&x.length<=253&& (f.kind==='words'?x.length<=100:f.kind==='domains'?/^(?:[a-z0-9-]+\.)+[a-z0-9-]+$/i.test(x):/^\d{17,22}$/.test(x)&&(f.kind==='roles'?x!==g.id&&g.roles.cache.has(x):f.kind==='channels'?[0,2,5,10,11,12,13,15].includes(g.channels.cache.get(x)?.type):f.kind==='categories'?g.channels.cache.get(x)?.type===4:true)));break;
      }
      case 'number':
        {const policy=durationPolicy(f.label,{...f,key});if(policy&&typeof a==='string')v[key]=parseDuration(a,policy);ok=Number.isSafeInteger(v[key])&&v[key]>=f.min&&v[key]<=f.max;}
        break;
      case 'select':
        ok = f.choices.includes(a);
        break;
      case 'message':
        if(!(k==='birthdays'&&['message','messageWithAge'].includes(key)&&a&&typeof a==='object'&&!a.content?.trim()&&!a.embeds?.length&&!a.blocks?.length&&!a.actionRows?.length&&!a.buttons?.length&&!a.imageId&&!a.templateId))validateTemplate(a);
        break;
      case 'text':
        ok = typeof a === 'string' && a.length <= f.max;
        break;
      case 'roles':
        ok =
          Array.isArray(a) &&
          a.length <= 25 &&
          new Set(a).size === a.length &&
          a.every(
            (x) =>
              typeof x === 'string' &&
              ([
                'moderatorRoles', 'administratorRoles', 'ignoredRoles', 'trustedRoles',
                'immuneRoles',
                'excludedRoles', 'chatExcludedRoles', 'voiceExcludedRoles',
                'bonusRoles', 'analyticsRoles',
                'exemptRoles',
                'blacklistRoles','roleBlacklist',
                'exemptRoles'
              ].includes(key)||k==='colours'&&key==='allowedRoles'
                ? g.roles.cache.has(x) && x !== g.id
                : roleSafe(g, g.roles.cache.get(x)))
          );
        break;
      case 'channels':
        ok =
          Array.isArray(a) &&
          a.length <= 25 &&
          new Set(a).size === a.length &&
          a.every(
            (x) =>
              typeof x === 'string' && [0, 5, 2, 13, 15,...(['analyticsChannels','exemptChannels'].includes(key)?[4,10,11,12]:[])].includes(g.channels.cache.get(x)?.type)
          );
        break;
      case 'image':
        ok = validImageSource(a);
        break;
      case 'emoji':
        ok = a === '' || (typeof a === 'string' && g.emojis.cache.has(a));
        break;
      case 'role':
        ok =
          a === '' ||
          ((k === 'levels' && key === 'rewardRole') || (k==='anti_nuke'&&key==='trustedRole') || (k==='role_trigger_auto'&&key==='triggerRole') || (k==='colours'&&key==='anchor'&&g.roles.cache.get(a)?.editable)
            ? g.roles.cache.has(a) && a !== g.id
            : roleSafe(g, g.roles.cache.get(a)));
        break;
      case 'channel':
        ok = a === '' || [0, 5].includes(g.channels.cache.get(a)?.type);
        break;
      case 'voice':
        ok = a === '' || g.channels.cache.get(a)?.type === 2;
        break;
      case 'category':
        ok = a === '' || g.channels.cache.get(a)?.type === 4;
        break;
    }
    if (!ok) {
      throw new AppError('Invalid ' + f.label);
    }
    if (
      v.enabled &&
      ['channel', 'role', 'voice', 'category'].includes(f.type) &&
      !a &&
      ['channel', 'role', 'hub', 'source', 'voice'].includes(key) &&
      ![
        'autoresponders',
        'logs',
        'anti_raid',
        'anti_nuke',
        'automod',
        'birthdays',
        'reaction_roles',
        'welcome_image',
        'leave',
        'ban',
        'server_tag',
        'levels',
        'statistics_channels',
        'honeypot',
        'actions',
        'heat_system',
        'invite_tracker',
        'anti_raid'
      ].includes(k)
    ) {
      throw new AppError(f.label + ' is required');
    }
  }
  if(v.customDesign){try{validateCardLayout(v.customDesign,k==='rank_card'?'rank':'member')}catch{throw new AppError('Invalid custom card layout')}}
  if(k==='engagement_plus' && ((v.voiceMin===-1)!==(v.voiceMax===-1)||v.voiceMin>v.voiceMax))throw new AppError('Set both voice XP bounds, with minimum no greater than maximum');
  if(k==='colours'&&v.anchor&&(!g.roles.cache.get(v.anchor)?.editable||v.anchor===g.id))throw new AppError('Select a role below the bot’s highest role');
  if(k==='games'&&v.channelMode==='only'&&!v.gameChannels.length)throw new AppError('Choose at least one game channel');
  if(k==='colours'&&v.enabled&&!v.anchor)throw new AppError('Choose a position anchor for color roles');
  if(k==='birthdays'&&v.requireYear&&!v.allowYear)throw new AppError('Allow birth years before requiring them');
  if(k==='birthdays'&&v.enabled&&!v.channel)throw new AppError('Choose a birthday announcement channel');
  if(k==='analytics'){try{new Intl.DateTimeFormat('en',{timeZone:v.timeZone});}catch{throw new AppError('Enter a valid IANA time zone');}}
  if (
    k === 'emergency' &&
    v.enabled &&
    (!v.channels.length || v.channels.some((x) => ![0, 5].includes(g.channels.cache.get(x)?.type)))
  ) {
    throw new AppError('Choose text or announcement channels');
  }
  if (k === 'logs' && v.routing?.version!==2 && v.enabled && v.messages && v.messageContent && !v.routing?.categories?.messages?.channel &&
      (!g.roles.everyone || g.channels.cache.get(v.messagesChannel || v.channel)?.permissionsFor(g.roles.everyone)?.has('ViewChannel') !== false)) {
    throw new AppError('Choose a private message log channel before enabling message contents');
  }
  if (k === 'settings' && v.prefixEnabled && (!v.prefix.trim() || /\s/.test(v.prefix))) {
    throw new AppError('Use a nonempty prefix without spaces');
  }
  if (
    k === 'reaction_roles' &&
    v.enabled &&
    (v.channel || v.role || v.messageId) &&
    (!v.channel || !v.role || !/^\d{17,22}$/.test(v.messageId))
  ) {
    throw new AppError(
      'Reaction binding requires a channel, message ID and role, or leave all three blank to use button panels only'
    );
  }
  
  if (
    ['welcome_image', 'welcome_dm', 'leave', 'ban', 'boost', 'server_tag', 'role_reward', 'rank_card'].includes(k) &&
    (!/^#[0-9a-f]{6}$/i.test(v.background) ||
      !/^#[0-9a-f]{6}$/i.test(v.foreground) ||
      !/^#[0-9a-f]{6}$/i.test(v.accent))
  ) {
    throw new AppError('Use valid six-digit HEX colors');
  }
  if (['welcome_image','welcome_dm','leave','ban','boost','server_tag','role_reward'].includes(k) &&
      ['overlayColor','titleColor','usernameColor','messageColor','avatarRingColor'].some(key=>v[key]&&!/^#[0-9a-f]{6}$/i.test(v[key]))) throw new AppError('Use valid six-digit HEX colors');
  if (
    k === 'rank_card' &&
    ['secondaryColor', 'avatarBorderColor', 'trackColor', 'progressColor'].some(
      (key) => !/^#[0-9a-f]{6}$/i.test(v[key])
    )
  ) {
    throw new AppError('Use valid rank card HEX colors');
  }
  if (k === 'youtube' && v.enabled && !/^UC[A-Za-z0-9_-]{22}$/.test(v.creator)) {
    throw new AppError('Valid YouTube channel ID required');
  }
  if (
    k === 'twitch' &&
    v.enabled &&
    (!/^[a-zA-Z0-9_]{1,25}$/.test(v.creator) ||
      !process.env.TWITCH_CLIENT_ID ||
      !process.env.TWITCH_CLIENT_SECRET)
  ) {
    throw new AppError('Twitch login and server credentials required');
  }
  if(k==='profile'&&['nameStyleColor','nameStyleColor2','nameStyleColor3','nameStyleColor4','nameStyleColor5'].some(key=>!normalizeHex(v[key]))) throw new AppError('Choose valid HEX colors for the profile');
  if(k==='levels'&&v.announcementMode==='custom'&&!v.announce)throw new AppError('Choose an announcement channel');
  if (k === 'levels' && v.min > v.max) {
    throw new AppError('Minimum XP exceeds maximum');
  }
  if (k === 'economy' && (v.robMin>v.robMax || v.startingWallet>v.walletCap || v.startingBank>v.cap)) throw new AppError('Check minimum/maximum robbery rewards and starting balance capacities');
  if (k === 'earning' && v.crimeFineMin>v.crimeFineMax) throw new AppError('Minimum crime fine exceeds maximum');
  if (k === 'earning') {
    for (const a of ['work', 'daily', 'weekly', 'monthly', 'crime']) {
      if (v[a + 'Min'] > v[a + 'Max']) {
        throw new AppError('Minimum exceeds maximum: ' + a);
      }
    }
  }
  if (k === 'anti_nuke' && v.trustedUsers.split(',').map(x=>x.trim()).filter(Boolean).some(x=>!/^\d{17,22}$/.test(x))) throw new AppError('Use valid trusted member IDs.');
  if (k === 'settings' && v.ignoredUsers.split(',').map(x=>x.trim()).filter(Boolean).some(x=>!/^\d{17,22}$/.test(x))) throw new AppError('Use valid Discord member IDs.');
  if(k==="auto_roles"&&[v.role,v.botRole,...v.extraRoles].filter(Boolean).some(id=>!autoRoleSafe(g,g.roles.cache.get(id))))throw new AppError("Auto Roles cannot assign moderation or administrative permissions");
  if(k==='security_general'){
    const ids=[v.quarantineRole,v.mainUserRole,v.mainBotRole,...v.joinRoles,...v.botJoinRoles].filter(Boolean);
    if(ids.some(id=>!autoRoleSafe(g,g.roles.cache.get(id))))throw new AppError('Admission roles must be safe and below Nexus in the role hierarchy');
    if(v.quarantineRole&&ids.filter(id=>id===v.quarantineRole).length>1)throw new AppError('Quarantine must be distinct from admission roles');
    if(v.mainUserRole&&v.mainUserRole===v.mainBotRole)throw new AppError('Select distinct main user and bot roles');
    if(v.moderatorRoles.some(id=>ids.includes(id)))throw new AppError('Moderator roles must not be admission roles');
    if(v.reviewChannel){
      const ch=g.channels.cache.get(v.reviewChannel);
      if(ch?.permissionsFor(g.roles.everyone)?.has('ViewChannel')!==false||ids.some(id=>ch?.permissionsFor(g.roles.cache.get(id))?.has('ViewChannel')))throw new AppError('Review channel must be invisible to @everyone and admission/quarantine roles');
      if(!ch?.permissionsFor(g.members.me)?.has(['ViewChannel','SendMessages','EmbedLinks']))throw new AppError('Nexus must be able to post embeds in the review channel');
    }
  }
  if(k==='love'&&!validImageSource(v.background))throw new AppError('Use a supported public HTTPS image CDN or private library image');
  if(k==='role_trigger_auto'&&v.enabled&&(!v.triggerRole||!v.roles.length||v.roles.includes(v.triggerRole)||v.roles.some(id=>!autoRoleSafe(g,g.roles.cache.get(id)))))throw new AppError('Choose a trigger and distinct, safe destination roles');
  if(k==='verification'&&(!/^#[0-9a-f]{6}$/i.test(v.fontColor)||!/^#[0-9a-f]{6}$/i.test(v.decoyColor)))throw new AppError('Select valid CAPTCHA colors');
  if(k==='verification'&&v.channel&&g.channels.cache.get(v.channel)?.permissionsFor(g.roles.everyone)?.has('ViewChannel')!==false)throw new AppError('Verification status channel must be private');
  if(k==='invite_tracker'){if(v.joinEnabled&&!v.joinChannel||v.leaveEnabled&&!v.leaveChannel||(v.logInviteCreate||v.logInviteDelete)&&!v.inviteLogChannel)throw new AppError('Choose a channel for each enabled invite message or log');if(v.joinEmoji&&!/^(?:<a?:[\w]+:\d{17,22}>|\d{17,22}|[^<>\w\s]{1,30})$/u.test(v.joinEmoji))throw new AppError('Choose a valid emoji');}
  return v;
}

// Persist validated settings with revision checking.
export async function save(g, k, value, revision, actor) {
  if (ownerOnly.has(configScope(k))||k==='auto_roles') assertOwner(g, actor);
  if(['security_general','auto_roles','join_gate','verification','honeypot','anti_raid','anti_nuke','emergency'].includes(k)&&actor!==g.ownerId){
    const permitted=(await getConfig(g.id,'security_permits')).value.trustedUsers.split(',').map(x=>x.trim());
    const member=await g.members.fetch({user:actor,force:true}).catch(()=>null);
    if(!permitted.includes(actor)||!member||member.user.bot||!member.permissions.has('ManageRoles'))throw new AppError('Owner-issued security permit and Manage Roles required',403);
  }
  if(k==='security_permits'){
    const ids=String(value.trustedUsers??'').split(',').map(x=>x.trim()).filter(Boolean);
    if(ids.length>25||new Set(ids).size!==ids.length||ids.some(x=>!/^\d{17,22}$/.test(x)||x===g.ownerId))throw new AppError('Choose up to 25 distinct server members (not the owner)');
    const old=(await getConfig(g.id,k)).value.trustedUsers.split(',');
    for(const id of ids.filter(x=>!old.includes(x))){const m=await g.members.fetch({user:id,force:true}).catch(()=>null);if(!m||m.user.bot||!m.permissions.has('ManageRoles'))throw new AppError('Permit recipients must be human members with Manage Roles');}
    value={...value,trustedUsers:ids.join(',')};
  }
  if(k==='automod_next')value={...value,configured:true};
  if(k==='anti_raid')value={...value,gateSplit:true,responsePolicy:true};
  if(k==='anti_nuke')value={...value,responsePolicy:true,trustedRole:'',trustedRoles:[]};
  if(k!=='security_permits')checkGlobalLocks(g.id,k,value);
  if(k==='logs'){value={...value,retentionDays:1,customDefault:false};checkLogLocks(g.id,value.routing);}
  const v = validate(k, {...value,...Object.fromEntries(Object.entries(k==='security_permits'?{}:globalDefaults(g.id,k)).filter(([,r])=>r.locked).map(([f,r])=>[f,r.value]))}, g);
  const roleKeys = {
    birthdays:['role'], role_trigger_auto:['roles'], security_general:['quarantineRole','mainUserRole','mainBotRole','joinRoles','botJoinRoles'], auto_roles: ['role', 'botRole', 'extraRoles'], persistent_roles: ['role'],
    reaction_roles: ['role'], temporary_roles: ['role'], levels: ['rewardRole'],
    server_tag: ['role']
  };
  if (Object.hasOwn(roleKeys, k)) {
    const roleIds = roleKeys[k].flatMap(key => Array.isArray(v[key]) ? v[key] : [v[key]]).filter(Boolean);
    if (k==="auto_roles" && roleIds.some(id=>!autoRoleSafe(g,g.roles.cache.get(id)))) throw new AppError("Auto Roles cannot assign moderation or administrative permissions");
    if(k==='security_general'){const reserved=await dashboardOnlyRoles(g.id);if(roleIds.some(id=>reserved.has(id)))throw new AppError('Dashboard access roles cannot be assigned through admission');}else if (roleIds.length) await assertUnreservedRoles(g, roleIds);
  }
  if (k === 'profile' && Object.hasOwn(value, 'nickname') && !Object.hasOwn(value, 'nicknameMode')) {
    v.nicknameMode = 'custom';
  }
  if (k === 'profile') await verifyProfileImages(g.id, v);
  if(k==='honeypot'&&v.singleTrap&&v.enabled){if(!v.channel||g.channels.cache.get(v.channel)?.type!==0)throw new AppError('Select a dedicated ordinary text trap channel');if(v.log&&v.log===v.channel)throw new AppError('Trap channel and staff log channel must be different');}
  if(k==='moderation_plus'&&v.mutedRole){if(!autoRoleSafe(g,g.roles.cache.get(v.mutedRole)))throw new AppError('Muted role must be safe and manageable');await assertUnreservedRoles(g,[v.mutedRole]);}
  if (k === 'server_tag' && v.enabled && !v.role) throw new AppError('Select a manageable reward role');
  if(k==='security_general'){
    const [gate,verify,nuke,raid]=await Promise.all(['join_gate','verification','anti_nuke','anti_raid'].map(async module=>(await getConfig(g.id,module)).value));
    if(gate.enabled&&(!v.mainUserRole||!v.quarantineRole||!v.reviewChannel||!v.moderatorRoles.length))throw new AppError('Enabled Join Gate requires a main user role, quarantine role, private review channel and moderator role');
    if(verify.enabled&&(!v.mainUserRole||verify.quarantineOnJoin&&!v.quarantineRole))throw new AppError('Enabled verification requires its admission roles');
    if(raid.enabled&&raid.forceVerification&&(!v.mainUserRole||!v.quarantineRole))throw new AppError('Raid force verification requires admission roles');
    if(nuke.enabled&&nuke.autoQuarantine&&!v.quarantineRole)throw new AppError('Enabled Anti-Nuke quarantine requires a quarantine role');
  }
  if(k==='verification'&&v.enabled){
    const general=(await getConfig(g.id,'security_general')).value;
    if(!general.mainUserRole||!autoRoleSafe(g,g.roles.cache.get(general.mainUserRole)))throw new AppError('Configure a safe Main user role in Security General first');
    if(v.quarantineOnJoin&&!general.quarantineRole)throw new AppError('Configure the quarantine role first or disable quarantine on join');
  }
  if(k==='join_gate'&&v.enabled){
    const general=(await getConfig(g.id,'security_general')).value;
    if(!general.reviewChannel)throw new AppError('Select a private security review channel in General before enabling Join Gate');
    if(!general.mainUserRole||!general.quarantineRole)throw new AppError('Set the Main user and Quarantine roles in General first');
    if(!general.moderatorRoles.length)throw new AppError('Select at least one moderator role in Security General for Join Gate review');
  }
  if(k==='anti_nuke'&&v.enabled){const general=(await getConfig(g.id,'security_general')).value;if(v.autoQuarantine&&!general.quarantineRole)throw new AppError('Set the quarantine role in Security General first');if(!general.reviewChannel)throw new AppError('Set the private review channel in Security General first');}
  if(k==='anti_raid'&&v.enabled){
    const general=(await getConfig(g.id,'security_general')).value,ch=g.channels.cache.get(v.channel);
    if(!ch||ch.permissionsFor(g.roles.everyone)?.has('ViewChannel')!==false||[general.mainUserRole,general.mainBotRole,general.quarantineRole,...general.joinRoles,...general.botJoinRoles].filter(Boolean).some(id=>ch.permissionsFor(g.roles.cache.get(id))?.has('ViewChannel'))||!ch.permissionsFor(g.members.me)?.has(['ViewChannel','SendMessages','EmbedLinks']))throw new AppError('Choose a private staff alert channel Nexus can post to');
    if(v.forceVerification&&(!general.mainUserRole||!general.quarantineRole))throw new AppError('Configure main and quarantine roles before forcing verification');
  }
  if(k==='anti_nuke'){
    for(const key of ['kickBan','roleCreate','roleDelete','channelCreate','channelDelete','webhookCreate','webhookDelete'])if(v[key+'Hour']<v[key+'Minute'])throw new AppError('Hour limit must be at least the minute limit');
    if(actor!==g.ownerId&&(await getConfig(g.id,k)).value.trustedUsers!==v.trustedUsers)throw new AppError('Only the owner can change the quarantine whitelist',403);
  }
  const result = await tx(async (query) => {
    await query('guild.transaction_lock', [g.id]);
    const old = await getConfig(g.id, k, query);
    if (old.revision !== revision) {
      throw new AppError('Revision conflict; reload before editing', 409);
    }
    const next = revision + 1,
      id = randomUUID();
    const stored={...v}, raw=(await query('config.get',[g.id,k])).rows[0]?.value??{};
    for(const [f,r] of Object.entries(k==='security_permits'?{}:globalDefaults(g.id,k)))if(r.locked){if(Object.hasOwn(raw,f))stored[f]=raw[f];else delete stored[f];}
    if(k==='logs')stored.routing=preserveLockedLogValues(g.id,structuredClone(stored.routing),raw.routing);
    await query('config.upsert', [g.id, k, next, JSON.stringify(stored)]);
    await query('revision.create', [g.id, k, next, JSON.stringify(stored), actor]);
    await audit(g.id, actor, 'config.save', { module: k, revision: next, changes: auditFieldChanges(old.value,v) }, query);
    await query('operation.create', [id, g.id, k, next, 'config', JSON.stringify({ actor })]);
    return { revision: next, value: v, operationId: id };
  });
  invalidate(g.id, k);
  return result;
}
