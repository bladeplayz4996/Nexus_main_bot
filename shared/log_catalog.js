import { auditDesign } from './log_design.js';
// Canonical screenshot-based selector catalog. Similar gateway and moderation
// actions share a route; legacy keys remain readable for historical records.
const section=(title,events)=>({title,description:'Select a channel for '+title.toLowerCase()+' events.',events});
export const logSections={
 applications:section('Applications',['application_add','integration_delete','application_permissions_update']),
 channels:section('Channels',['channel_create','channel_delete','message_pin_update','channel_name_update','channel_topic_update','channel_nsfw_update','channel_parent_update','channel_permissions_update','channel_type_update','channel_bitrate_update','channel_user_limit_update','channel_slowmode_update','channel_rtc_region_update','channel_video_quality_update','channel_default_archive_update','channel_default_thread_slowmode_update','channel_default_reaction_update','channel_default_sort_update','channel_forum_tags_update','channel_forum_layout_update','channel_voice_status_update']),
 automod:section('Discord AutoMod',['automod_rule_create','automod_rule_delete','automod_rule_toggle','automod_rule_name_update','automod_rule_actions_update','automod_rule_content_update','automod_rule_roles_update','automod_rule_channels_update','automod_rule_whitelist_update']),
 emojis:section('Emojis',['emoji_create','emoji_delete','emoji_name_update','emoji_roles_update']),
 events:section('Events',['scheduled_event_create','scheduled_event_delete','scheduled_event_location_update','scheduled_event_description_update','scheduled_event_name_update','scheduled_event_privacy_update','scheduled_event_start_update','scheduled_event_end_update','scheduled_event_status_update','scheduled_event_image_update','scheduled_event_subscribe','scheduled_event_unsubscribe']),
 invites:section('Invites',['invite_post']),
 messages:section('Messages',['message_delete','message_bulk_delete','message_edit','message_publish','message_command']),
 polls:section('Polls',['poll_create','poll_delete','poll_finalize','poll_vote_add','poll_vote_remove']),
 roles:section('Roles',['role_create','role_delete','role_color_update','role_hoist_update','role_mentionable_update','role_name_update','role_permissions_update','role_icon_update']),
 stage:section('Stage',['stage_create','stage_delete','stage_topic_update','stage_privacy_update']),
 server:section('Server',['member_prune','guild_afk_channel_update','guild_afk_timeout_update','guild_banner_update','guild_notifications_update','guild_discovery_splash_update','guild_content_filter_update','guild_features_update','guild_icon_update','guild_mfa_update','guild_name_update','guild_description_update','guild_owner_update','guild_partnered_update','guild_boost_level_update','guild_boost_bar_update','guild_public_updates_channel_update','guild_rules_channel_update','guild_splash_update','guild_system_channel_update','guild_vanity_update','guild_verification_update','guild_verified_update','guild_widget_update','guild_locale_update','guild_onboarding_toggle','guild_onboarding_channels_update','guild_onboarding_question_add']),
 stickers:section('Stickers',['sticker_create','sticker_delete','sticker_name_update','sticker_description_update','sticker_emoji_update']),
 soundboard:section('Soundboard',['soundboard_create','soundboard_name_update','soundboard_volume_update','soundboard_emoji_update','soundboard_delete']),
 threads:section('Threads',['thread_create','thread_delete','thread_name_update','thread_slowmode_update','thread_archive_duration_update','thread_archive','thread_unarchive','thread_lock','thread_unlock']),
 users:section('Users',['member_username_update','member_role_add','member_role_remove','member_avatar_update']),
 voice:section('Voice',['voice_full','voice_join','voice_switch','voice_leave','voice_move','voice_kick']),
 webhooks:section('Webhooks',['webhook_create','webhook_avatar_update','webhook_name_update','webhook_channel_update','webhook_delete']),
 moderation:section('Moderation',['moderation_automod','member_ban','member_unban','moderation_case_update','moderation_kick','member_timeout','member_timeout_remove','moderation_warn','moderation_warn_remove','moderation_report_create','moderation_report_ignore','moderation_report_accept','moderation_note_add','moderation_note_remove'])
};
export const sectionEvents=s=>logSections[s]?.events??[];
export const activeLogEvents=Object.values(logSections).flatMap(s=>s.events);
export const logSection=e=>Object.keys(logSections).find(s=>sectionEvents(s).includes(e));
// Compatibility groups retained for stored configs and API records only.
export const logGroups={
 messages:['message_create','message_edit','message_delete','message_bulk_delete','message_pin_update','reaction_add','reaction_remove','reaction_clear','reaction_emoji_clear'],
 joins:['member_join'],leaves:['member_leave'],
 nicknames:['nickname_update','member_avatar_update','member_username_update','member_boost_start','member_boost_end','member_pending_update','member_banner_update','member_account_avatar_update'],
 roles:['member_role_add','member_role_remove','role_create','role_delete','role_update'],
 channels:['channel_create','channel_delete','channel_update','thread_create','thread_delete','thread_update','thread_member_add','thread_member_remove'],
 permissions:['role_permissions_update','channel_permissions_update'],
 voice:['voice_join','voice_leave','voice_move','voice_mute','voice_deafen','voice_stream','voice_video','voice_stage'],
 server:['guild_update','guild_description_update','guild_features_update','guild_vanity_update','guild_banner_update','guild_icon_update','invite_create','invite_delete','webhook_create','webhook_update','webhook_delete','webhook_avatar_update','integration_create','integration_update','integration_delete','application_add','scheduled_event_create','scheduled_event_update','scheduled_event_delete','scheduled_event_subscribe','scheduled_event_unsubscribe','stage_create','stage_update','stage_delete'],
 emoji:['emoji_create','emoji_update','emoji_delete'],stickers:['sticker_create','sticker_update','sticker_delete'],
 moderation:['moderation_warn','moderation_kick','moderation_timeout','moderation_timeout_remove','moderation_automod','moderation_other','moderation_ban','moderation_unban','moderation_purge','moderation_clearwarns','native_automod','automod_rule_create','automod_rule_update','automod_rule_delete','member_timeout','member_timeout_remove'],
 economy:['economy_transfer','economy_reward','shop_purchase','shop_refund','economy_adjustment'],dashboard:['dashboard_config_update'],ticket:['ticket_open','ticket_close'],giveaway:['giveaway_start','giveaway_end'],ban:['member_ban'],unban:['member_unban']
};
for(const e of activeLogEvents)if(!Object.values(logGroups).some(a=>a.includes(e))) {
 const s=logSection(e);const key=({applications:'server',automod:'moderation',emojis:'emoji',events:'server',invites:'server',polls:'messages',stage:'server',soundboard:'server',threads:'channels',users:'nicknames',webhooks:'server'})[s]??s;
 (logGroups[key]??=[]).push(e);
}
export const logLabels=Object.fromEntries(Object.entries(logSections).map(([k,v])=>[k,v.title]));
export const logEvents=[...new Set([...Object.keys(logGroups),...Object.values(logGroups).flat()])];
export const eventGroup=e=>Object.keys(logGroups).find(k=>k===e||logGroups[k].includes(e));
const aliases={moderation_clearwarns:'moderation_warn_remove',moderation_ban:'member_ban',moderation_unban:'member_unban',moderation_timeout:'member_timeout',moderation_timeout_remove:'member_timeout_remove',native_automod:'moderation_automod',member_account_avatar_update:'member_avatar_update',nickname_update:'member_username_update',integration_create:'application_add'};
export const canonicalLogEvent=e=>aliases[e]??e;
const special={automod_rule_toggle:'Discord AutoMod rule toggled',channel_nsfw_update:'Channel NSFW updated',guild_mfa_update:'Server MFA level updated',guild_afk_channel_update:'Server AFK channel updated',guild_afk_timeout_update:'Server AFK timeout updated',channel_rtc_region_update:'Channel RTC region updated',message_pin_update:'Channel pins updated',integration_delete:'Application removed',voice_switch:'Voice channel switched',voice_move:'Voice user moved',voice_kick:'Voice user disconnected',member_prune:'Members pruned',message_command:'Message sent using command',invite_post:'Invite posted',role_hoist_update:'Role hoist updated',member_username_update:'User name updated',member_avatar_update:'User avatar updated',moderation_clearwarns:'Warnings cleared',moderation_case_update:'Case updated',moderation_warn_remove:'Warning removed'};
export const eventLabel=e=>special[e]??auditDesign[e]?.title??logLabels[e]??e.replace(/^guild_/,'server ').replace(/^scheduled_event_/,'event ').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase());
const legacyGeneric=e=>!(/_update$/.test(e)||/^(thread_(archive|unarchive|lock|unlock)|automod_rule_toggle)$/.test(e))?null:e.startsWith('guild_')?'guild_update':e.startsWith('channel_')?'channel_update':e.startsWith('role_')?'role_update':e.startsWith('thread_')?'thread_update':e.startsWith('emoji_')?'emoji_update':e.startsWith('sticker_')?'sticker_update':e.startsWith('scheduled_event_')?'scheduled_event_update':e.startsWith('automod_rule_')?'automod_rule_update':e.startsWith('stage_')?'stage_update':e.startsWith('webhook_')?'webhook_update':null;
export const legacyLogEvent=e=>legacyGeneric(e);
export const highVolumeEvents=new Set(['message_create','reaction_add','reaction_remove','reaction_clear','reaction_emoji_clear','message_pin_update','thread_member_add','thread_member_remove','scheduled_event_subscribe','scheduled_event_unsubscribe','poll_vote_add','poll_vote_remove']);
const oldSections={users:'members',applications:'server',automod:'moderation',emojis:'server',events:'server',invites:'server',polls:'messages',stage:'voice',stickers:'server',soundboard:'server',threads:'channels',webhooks:'server'};
const previousKeys=e=>[e,...Object.keys(aliases).filter(k=>aliases[k]===e),...(e==='voice_switch'?['voice_move']:[]),legacyGeneric(e)].filter(Boolean);
// Read-time migration only. No SQL records deleted. Freeze previous enabled
// destinations into explicit per-event assignments; no live global fallback.
export function normalizeLogRouting(config){
 const raw=config.routing??{},cats=raw.categories??{},items=raw.events??{};
 if(raw.version===2)return {version:2,categories:{...cats},events:{...items}};
 const categories={},events={};
 for(const s of Object.keys(logSections)){

  
  for(const e of sectionEvents(s)){
   const keys=previousKeys(e),entry=keys.map(k=>items[k]).find(Boolean)??{};
   const previousSection=e==='member_join'||e==='member_leave'||e.startsWith('member_role_')||e.startsWith('member_username')||e==='member_avatar_update'?'members':s==='channels'&&e==='message_pin_update'?'messages':oldSections[s]??s;
   const old=cats[previousSection];
   const group=eventGroup(e),legacy=keys.map(eventGroup).find(g=>config[g]&&config[g+'Channel'])??group;
   const explicit=entry.mode==='off'||old?.mode==='off'?false:entry.mode==='on'||old?.mode==='on'||!!entry.channel||(!highVolumeEvents.has(e)&&!!config[legacy]);
   const channel=explicit?(entry.channel||old?.channel||config[legacy+'Channel']||config.channel||''):'';
   const {mode,channel:oldChannel,...appearance}=entry;
   // Freeze legacy opt-in destinations explicitly; disabled events stay off.
   if(Object.keys(appearance).length||channel)events[e]={...appearance,...(channel?{channel}:{})};
  }
  const channels=sectionEvents(s).map(e=>events[e]?.channel??'');
  if(channels[0]&&channels.every(c=>c===channels[0])){
    categories[s]={channel:channels[0]};
    for(const e of sectionEvents(s)){delete events[e].channel;if(!Object.keys(events[e]).length)delete events[e];}
  }
 }
 return {version:2,categories,events};
}
export function resolveLogSettings(config,event){
 const section=logSection(event),routing=normalizeLogRouting(config);
 const category=routing.categories?.[section]??{},item=routing.events?.[event]??{};
 if(!section)return {active:false,channel:'',source:'none',item,category,legacy:false,section};
 if(event==='message_command'&&config.commandResponseLogs===false)return {active:false,channel:'',source:'none',item,category,legacy:false,section};
 const channel=Object.hasOwn(item,'channel')?item.channel:category.channel||'';
 return {active:!!channel,channel,source:!channel?'none':Object.hasOwn(item,'channel')?'event':'category',item,category,legacy:false,section};
}

export const moderationLogActions=['ban','kick','mute','timeout','softban','unban','unmute','untimeout','note'];
export function logDestination(config,event,source,parents=[]){const route=resolveLogSettings(config,event);if(!route.active)return '';return (config.specificChannels??[]).find(r=>[source,...parents].includes(r.source))?.destination||route.channel;}
