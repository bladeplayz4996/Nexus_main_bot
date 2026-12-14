// Default audit presentation. Stable event keys remain in log_catalog.js.
export const auditColors = Object.freeze({
  success: 0x43B581,
  destructive: 0xED4245,
  update: 0x3498DB,
  moderation: 0xFEE75C,
  security: 0xE67E22,
  info: 0x5865F2,
  unknown: 0x95A5A6
});

const groups = {
  success: {
    member_join:'User joined', member_unban:'User unbanned', member_role_add:'Roles added',
    member_boost_start:'Server boosted', role_create:'Role created', channel_create:'Channel created',
    thread_create:'Thread created', thread_member_add:'Thread member added', emoji_create:'Emoji created',
    sticker_create:'Sticker created', invite_create:'Invite created', webhook_create:'Webhook created',
    integration_create:'Application connected', application_add:'Application added', scheduled_event_create:'Scheduled event created',
    scheduled_event_subscribe:'Event subscription added', stage_create:'Stage created', moderation_unban:'Member unbanned',
    moderation_timeout_remove:'Timeout removed', member_timeout_remove:'Timeout removed', automod_rule_create:'AutoMod rule created',
    economy_reward:'Reward received', shop_purchase:'Shop purchase', shop_refund:'Shop refund',
    ticket_open:'Ticket opened', giveaway_start:'Giveaway started', voice_join:'Voice channel joined'
  },
  destructive: {
    member_leave:'User left', member_ban:'User banned', member_role_remove:'Roles removed', member_boost_end:'Boost ended',
    role_delete:'Role deleted', channel_delete:'Channel deleted', thread_delete:'Thread deleted', thread_member_remove:'Thread member removed',
    emoji_delete:'Emoji deleted', sticker_delete:'Sticker deleted', invite_delete:'Invite deleted', webhook_delete:'Webhook deleted',
    integration_delete:'Application removed', scheduled_event_delete:'Scheduled event deleted', scheduled_event_unsubscribe:'Event subscription removed',
    stage_delete:'Stage deleted', message_delete:'Message deleted', message_bulk_delete:'Messages bulk deleted',
    moderation_kick:'User kicked', moderation_ban:'Member banned', moderation_purge:'Messages purged', automod_rule_delete:'AutoMod rule deleted',
    ticket_close:'Ticket closed', voice_leave:'Voice channel left'
  },
  update: {
    message_edit:'Message edited', message_pin_update:'Message pins updated', nickname_update:'Nickname updated',
    member_avatar_update:'Server avatar updated', member_username_update:'Username updated', member_pending_update:'Membership screening updated',
    member_banner_update:'Server profile banner updated', member_account_avatar_update:'Account avatar updated',
    role_update:'Role updated', channel_update:'Channel updated', thread_update:'Thread updated',
    guild_update:'Server updated', guild_description_update:'Server description updated', guild_features_update:'Server features updated',
    guild_vanity_update:'Vanity code updated', guild_banner_update:'Server banner updated', guild_icon_update:'Server icon updated',
    webhook_update:'Webhook updated', webhook_avatar_update:'Webhook avatar updated', integration_update:'Application updated',
    scheduled_event_update:'Scheduled event updated', stage_update:'Stage updated', emoji_update:'Emoji updated', sticker_update:'Sticker updated',
    moderation_clearwarns:'Warnings cleared', automod_rule_update:'AutoMod rule updated', voice_move:'Voice channel switched',
    voice_mute:'Voice mute updated', voice_deafen:'Voice deafen updated', voice_stream:'Screen sharing updated',
    voice_video:'Camera updated', voice_stage:'Stage participation updated', dashboard_config_update:'Dashboard configuration updated',
    reaction_remove:'Reaction removed', reaction_clear:'Reactions cleared', reaction_emoji_clear:'Emoji reactions cleared'
  },
  moderation: {
    moderation_warn:'Warning issued', moderation_timeout:'Member timed out', member_timeout:'Member timed out',
    moderation_other:'Moderation action'
  },
  security: {
    role_permissions_update:'Role permissions updated', channel_permissions_update:'Channel permissions updated',
    moderation_automod:'AutoMod action', native_automod:'Discord AutoMod action'
  },
  info: {
    message_create:'Message sent', reaction_add:'Reaction added', economy_transfer:'Coin transfer',
    economy_adjustment:'Balance adjusted', giveaway_end:'Giveaway ended'
  }
};

Object.assign(groups.success,{"poll_create":"Poll create","poll_vote_add":"Poll vote add","guild_onboarding_question_add":"Server onboarding question add","soundboard_create":"Soundboard create","thread_unarchive":"Thread unarchive","thread_unlock":"Thread unlock"});
Object.assign(groups.destructive,{"poll_delete":"Poll delete","poll_vote_remove":"Poll vote remove","soundboard_delete":"Soundboard delete","voice_kick":"Voice user disconnected"});
Object.assign(groups.update,{"application_permissions_update":"Application permissions update","channel_name_update":"Channel name update","channel_topic_update":"Channel topic update","channel_nsfw_update":"Channel nsfw update","channel_parent_update":"Channel parent update","channel_type_update":"Channel type update","channel_bitrate_update":"Channel bitrate update","channel_user_limit_update":"Channel user limit update","channel_slowmode_update":"Channel slowmode update","channel_rtc_region_update":"Channel rtc region update","channel_video_quality_update":"Channel video quality update","channel_default_archive_update":"Channel default archive update","channel_default_thread_slowmode_update":"Channel default thread slowmode update","channel_default_reaction_update":"Channel default reaction update","channel_default_sort_update":"Channel default sort update","channel_forum_tags_update":"Channel forum tags update","channel_forum_layout_update":"Channel forum layout update","channel_voice_status_update":"Channel voice status update","automod_rule_toggle":"Automod rule toggle","automod_rule_name_update":"Automod rule name update","automod_rule_actions_update":"Automod rule actions update","automod_rule_content_update":"Automod rule content update","automod_rule_roles_update":"Automod rule roles update","automod_rule_channels_update":"Automod rule channels update","automod_rule_whitelist_update":"Automod rule whitelist update","emoji_name_update":"Emoji name update","emoji_roles_update":"Emoji roles update","scheduled_event_location_update":"Event location update","scheduled_event_description_update":"Event description update","scheduled_event_name_update":"Event name update","scheduled_event_privacy_update":"Event privacy update","scheduled_event_start_update":"Event start update","scheduled_event_end_update":"Event end update","scheduled_event_status_update":"Event status update","scheduled_event_image_update":"Event image update","role_color_update":"Role color update","role_hoist_update":"Role hoist updated","role_mentionable_update":"Role mentionable update","role_name_update":"Role name update","role_icon_update":"Role icon update","stage_topic_update":"Stage topic update","stage_privacy_update":"Stage privacy update","guild_afk_channel_update":"Server afk channel update","guild_afk_timeout_update":"Server afk timeout update","guild_notifications_update":"Server notifications update","guild_discovery_splash_update":"Server discovery splash update","guild_content_filter_update":"Server content filter update","guild_mfa_update":"Server mfa update","guild_name_update":"Server name update","guild_owner_update":"Server owner update","guild_partnered_update":"Server partnered update","guild_boost_level_update":"Server boost level update","guild_boost_bar_update":"Server boost bar update","guild_public_updates_channel_update":"Server public updates channel update","guild_rules_channel_update":"Server rules channel update","guild_splash_update":"Server splash update","guild_system_channel_update":"Server system channel update","guild_verification_update":"Server verification update","guild_verified_update":"Server verified update","guild_widget_update":"Server widget update","guild_locale_update":"Server locale update","guild_onboarding_toggle":"Server onboarding toggle","guild_onboarding_channels_update":"Server onboarding channels update","sticker_name_update":"Sticker name update","sticker_description_update":"Sticker description update","sticker_emoji_update":"Sticker emoji update","soundboard_name_update":"Soundboard name update","soundboard_volume_update":"Soundboard volume update","soundboard_emoji_update":"Soundboard emoji update","thread_name_update":"Thread name update","thread_slowmode_update":"Thread slowmode update","thread_archive_duration_update":"Thread archive duration update","webhook_name_update":"Webhook name update","webhook_channel_update":"Webhook channel update"});
Object.assign(groups.info,{"invite_post":"Invite posted","message_publish":"Message publish","message_command":"Message sent using command","poll_finalize":"Poll finalize","member_prune":"Members pruned","thread_archive":"Thread archive","thread_lock":"Thread lock","voice_full":"Voice full","voice_switch":"Voice channel switched"});
Object.assign(groups.moderation,{"moderation_case_update":"Case updated","moderation_warn_remove":"Warning removed","moderation_note_add":"Moderation note add","moderation_note_remove":"Moderation note remove"});

Object.assign(groups.moderation,{"moderation_report_create":"Moderation report create","moderation_report_ignore":"Moderation report ignore","moderation_report_accept":"Moderation report accept"});
export const auditDesign = Object.freeze(Object.fromEntries(
  Object.entries(groups).flatMap(([type, events]) => Object.entries(events).map(([event, title]) =>
    [event, Object.freeze({ title, color: auditColors[type] })]
  ))
));

// These switches are optional, so old saved records preserve their behavior.
// Media and attachment previews have stricter opt-in defaults.
export const auditDisplayOptions = Object.freeze({
  includeIds: { label:'Show entity IDs', default:true },
  includeActor: { label:'Show actor and avatar in footer', default:true },
  includeAvatar: { label:'Show subject thumbnail', default:true },
  includeBeforeAfter: { label:'Show previous values', default:true },
  includeLinks: { label:'Show relevant links', default:true },
  includeAttachmentMetadata: { label:'Show attachment names, types and sizes (private content only)', default:true },
  includeMedia: { label:'Preview eligible message attachment images (private content only)', default:false },
  jumpButton: { label:'Add a message jump button when available', default:false }
});
