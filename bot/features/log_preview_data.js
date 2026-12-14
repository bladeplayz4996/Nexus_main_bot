// Fabricated examples ONLY, used by preview and explicitly marked test delivery.
// No example is written into audit history or treated as real moderation.
export function logExample(event) {
  const icon='https://cdn.discordapp.com/embed/avatars/0.png';
  const details={
    id:'123456789012345679',
    actorId:'987654321098765432',
    actorName:'Example moderator',
    actorAvatar:icon,
    avatar:icon,
    memberName:'Example member',
    fields:{},
    beforeContent:'The original example message.',
    content:'The edited example message.'
  };
  let user='987654321098765431',channel='123456789012345678';
  if(event.startsWith('channel_')||event.startsWith('thread_')){
    user=null;details.avatar=undefined;
    details.title=event==='channel_create'?'Text channel created':event==='channel_delete'?'Text channel deleted':undefined;
    details.fields={Name:'community-chat',Category:'Community',Topic:'Discuss community events',Position:3};
  }else if(event.startsWith('guild_')){
    user=channel=null;details.avatar=undefined;
    details.fields=({
      guild_description_update:{Description:'A welcoming community for everyone.','Previous description':'Community server'},
      guild_features_update:{'Added features':'`ANIMATED_ICON`, `VANITY_URL`','Removed features':'`INVITE_SPLASH`'},
      guild_vanity_update:{Code:'example-community','Previous code':'None'},
      guild_banner_update:{Current:'[View asset]('+icon+')',Previous:'None'},
      guild_icon_update:{Current:'[View asset]('+icon+')',Previous:'None'}
    })[event]??{Name:'Example community'};
    if(/(banner|icon)_update/.test(event))details.thumbnail=icon;
  }else if(event.startsWith('webhook_')){
    user=null;details.fields={Webhook:'Example webhook','Current avatar':'[View asset]('+icon+')','Previous avatar':'None'};
    details.thumbnail=icon;
  }else if(event.startsWith('integration_')||event==='application_add'){
    user=channel=null;details.fields={Application:'Example application','Application type':'Discord'};
  }else if(event==='member_join'||event==='member_leave'){
    channel=null;details.actorId=details.actorName=details.actorAvatar=undefined;
    details.fields=event==='member_join'?{Created:'<t:1700000000:R>',Members:125}:{Joined:'<t:1796000000:R>',Roles:'<@&123456789012345677>',Members:124};
  }else if(event==='nickname_update'){
    channel=null;details.fields={Nickname:'Explorer','Previous nickname':'Member',Reason:'Example policy'};
  }else if(event.startsWith('invite_')){
    user=null;details.fields={'Invite code':'`example`',Inviter:'<@987654321098765432>','Maximum uses':'Unlimited',Expiry:'Never'};
  }else if(event.startsWith('emoji_')||event.startsWith('sticker_')){
    user=channel=null;details.thumbnail=icon;
    details.fields={Name:'community_wave',...(event.endsWith('update')?{'Previous name':'hello'}:{Animated:'No'})};
    if(event==='emoji_update')details.title='Emoji name updated';
  }else if(event.startsWith('voice_')){
    details.fields={From:'<#123456789012345677>',To:'<#123456789012345678>',...(event==='voice_mute'?{'Self muted':'Yes','Previous self muted':'No'}:{})};
  }else if(event.startsWith('moderation_')||event.startsWith('member_timeout')||event.startsWith('member_ban')||event.startsWith('member_unban')){
    details.fields={Reason:'Example moderation reason','Case ID':42};
  }else if(event.startsWith('economy_')||event.startsWith('shop_')){
    details.fields={'Nexus Coins':50,...(event.startsWith('shop_')?{Item:'Example item'}:{})};
  }else if(event.startsWith('role_')){
    user=channel=null;details.fields=event==='role_permissions_update'?{'Permissions granted':'SendMessages','Permissions revoked':'ManageChannels'}:{Name:'Community member',Color:'#35a6df',Position:4};
  }else if(event.startsWith('message_')){
    details.fields={Attachments:1};
    details.messageLink=event==='message_delete'||event==='message_bulk_delete'?undefined:'https://discord.com/channels/123456789012345670/123456789012345678/123456789012345679';
    details.attachments=[{id:'example',name:'example.png',contentType:'image/png',size:2048,spoiler:false,url:icon}];
    if(event==='message_pin_update')details.title='Message pinned';
  }else{
    details.fields=event.startsWith('reaction_')?{Emoji:'👍'}:event.startsWith('scheduled_event_')?{Name:'Community gathering',Start:'<t:1797000000:F>'}:event.startsWith('giveaway_')?{Prize:'Community prize'}:event.startsWith('ticket_')?{'Ticket ID':'example-ticket'}:event.startsWith('automod_')||event==='native_automod'?{Rule:'Example rule',Action:'Block message'}:{'Changed setting':'Example configuration'};
  }
  const changes={
    channel_name_update:['Name','old-chat','new-chat'],channel_topic_update:['Topic','Old topic','New topic'],
    channel_permissions_update:['Changes',null,'<@&123456789012345677> · allow removed: SendMessages'],
    role_color_update:['Color','#112233','#35A6DF'],role_name_update:['Name','Newcomer','Community member'],
    role_hoist_update:['Displayed separately','No','Yes'],role_mentionable_update:['Mentionable','Yes','No'],
    emoji_name_update:['Name','old_wave','new_wave'],emoji_roles_update:['Roles','None','<@&123456789012345677>'],
    sticker_name_update:['Name','old_sticker','new_sticker'],sticker_description_update:['Description','Old text','New text'],
    sticker_emoji_update:['Emoji','🙂','✨'],soundboard_volume_update:['Volume','0.4','0.7'],
    webhook_name_update:['Name','Old webhook','New webhook'],webhook_channel_update:['Channel','<#123456789012345677>','<#123456789012345678>'],
    member_username_update:['Name','Explorer','Member']
  };
  if(changes[event]){const [name,previous,current]=changes[event];details.fields={[name]:current,...(previous===null?{}:{['Previous '+name.toLowerCase()]:previous})};}
  if(/(?:_avatar|_icon|_image|_banner|_splash)_update$/.test(event)){
    details.fields={'Previous image':'[View previous image]('+icon+')','Current image':'[View current image](https://cdn.discordapp.com/embed/avatars/1.png)'};details.thumbnail='https://cdn.discordapp.com/embed/avatars/1.png';
  }
  return {user,channel,details};
}
