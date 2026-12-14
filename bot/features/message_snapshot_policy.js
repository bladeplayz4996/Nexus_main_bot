import {logDestination} from '../../shared/log_catalog.js';
// Never infer access from @everyone visibility. A private source may be logged
// only while Nexus can actually see it and an opted-in private moderation route exists.
export function snapshotAllowed(guild,channel,cfg,permission,event){
 if(!cfg?.enabled||cfg.messageContent!==true||cfg.retainMessageSnapshots===false||!channel||!guild?.members?.me||!guild.roles?.everyone)return false;
 if(channel.permissionsFor?.(guild.members.me)?.has(permission)!==true)return false;
 const excluded=cfg.exemptChannels??[];
 if([channel.id,channel.parentId,guild.channels?.cache?.get(channel.parentId)?.parentId].some(id=>id&&excluded.includes(id)))return false;
 return (event?[event]:['message_delete','message_edit','message_bulk_delete']).some(key=>{
   const target=logDestination(cfg,key,channel.id,[channel.parentId,guild.channels?.cache?.get(channel.parentId)?.parentId]);if(!target)return false;
   const destination=guild.channels?.cache?.get(target);
   return destination?.permissionsFor?.(guild.roles.everyone)?.has(permission)===false&&destination?.permissionsFor?.(guild.members.me)?.has(permission)===true;
 });
}
