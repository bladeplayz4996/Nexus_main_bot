// Short-lived moderation evidence only. No database writes, history scraping,
// permission changes or DM capture. A busy channel cannot consume the whole cache.
export function createMessageLogCache({ttl=60*60_000,maxEntries=2500,maxPerChannel=200,maxBytes=6*1024*1024,now=Date.now}={}){
  const entries=new Map(), channels=new Map(); let bytes=0;
  function remove(key){const e=entries.get(key);if(!e)return;entries.delete(key);bytes-=e.bytes;const set=channels.get(e.scope);set.delete(key);if(!set.size)channels.delete(e.scope);}
  const key=(guild,channel,id)=>`${guild}:${channel}:${id}`;
  function prune(){const time=now();for(const [k,e] of entries){if(e.until>time)break;remove(k);}}
  return {
    put(guild,channel,id,value){if(!guild||!channel||!id)return;prune();const k=key(guild,channel,id),scope=`${guild}:${channel}`;remove(k);
      const size=Buffer.byteLength(JSON.stringify(value),'utf8')+512;
      if(size>maxBytes)return;
      const group=channels.get(scope)??new Set();channels.set(scope,group);group.add(k);
      entries.set(k,{scope,value,bytes:size,until:now()+ttl});bytes+=size;
      while(group.size>maxPerChannel)remove(group.values().next().value);
      while(entries.size>maxEntries||bytes>maxBytes)remove(entries.keys().next().value);
    },
    get(guild,channel,id){prune();return entries.get(key(guild,channel,id))?.value;},
    delete(guild,channel,id){remove(key(guild,channel,id));},
    clearGuild(guild){for(const [k,e] of entries)if(e.scope.startsWith(`${guild}:`))remove(k);},
    clearChannel(guild,channel){for(const k of [...(channels.get(`${guild}:${channel}`)??[])])remove(k);},
    prune,
    stats(){prune();return {entries:entries.size,estimatedBytes:bytes};}
  };
}
