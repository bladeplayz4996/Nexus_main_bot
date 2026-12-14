// Compatibility for saved settings from the retired command surface.
// No SQL deletion or automatic Discord registration is performed.
export function replacementPath(path){
 // Discard only retired feature references from in-memory settings; historical rows remain intact.
 if(/^(?:music|play)(?:\.|$)/.test(path))return null;
 const roast={'auto.roast.trigger-add':'auto.roast.on','auto.roast.trigger-remove':'auto.roast.off','auto.roast.trigger-list':'auto.roast.list'};if(roast[path])return roast[path];
 if(path==='leaderboard')return path;
 if(path==='rankings')return 'leaderboard';
 if(/^rankings\.(profile|prestige)(\.|$)/.test(path)||/^server\.auction(\.|$)/.test(path)||path==='server.community'||/^server\.community\.giveaway-reroll(\.|$)/.test(path))return null;
 if(path.startsWith('rankings.'))return 'lb'+path.slice('rankings'.length); // retain period-specific legacy restrictions
 if(path.startsWith('server.community.'))return 'server.'+path.slice('server.community.'.length);
 return path;
}
export function migrateCommandMap(map={},prefixed=false){
 const output={};
 for(const [key,value] of Object.entries(map??{})){
  const m=prefixed&&key.match(/^(command|error|followup):(.+)$/);
  const mapped=replacementPath(m?m[2]:key);
  if(mapped===null)continue;
  const target=m?m[1]+':'+mapped:mapped;
  if(target!==key&&Object.hasOwn(map,target))continue;
  Object.defineProperty(output,target,{value,enumerable:true,writable:true,configurable:true});
 }
 return output;
}
export function migrateManagement(value={}){
 const next={...value};
 for(const key of ['policies','deregistered','commandDescriptions','commandArgumentDescriptions'])if(next[key]&&typeof next[key]==='object'&&!Array.isArray(next[key]))next[key]=migrateCommandMap(next[key]);
 if(next.defaults&&typeof next.defaults==='object'&&!Array.isArray(next.defaults)){next.defaults={...next.defaults};delete next.defaults['engagement_plus.prestigeLevel'];for(const k of Object.keys(next.defaults))if(k.startsWith('music.'))delete next.defaults[k];}
 if(next.disabledModules&&typeof next.disabledModules==='object'){next.disabledModules={...next.disabledModules};delete next.disabledModules.music;}
 return next;
}
export function migrateStudio(value={}){
 const next={...value};
 for(const key of ['templates','targeting','emojiAliases'])if(next[key]&&typeof next[key]==='object'&&!Array.isArray(next[key]))next[key]=migrateCommandMap(next[key],true);
 if(next.descriptions&&typeof next.descriptions==='object'&&!Array.isArray(next.descriptions))next.descriptions=migrateCommandMap(next.descriptions);
 return next;
}
export function previousCommandPaths(path,period='overall'){
 const exact={'leaderboard':['lb','lb.'+period,'rankings','rankings.'+period,'nexus.rankings.'+period],'coin.credit':['credit'],'coin.debit':['debit'],'game.score':['gamescore'],'complaint':['fun.complaint'],'fun.choose':['tools.tools.choose'],'invite.lb':['invite.leaderboard'],'suggest.give':['suggest'],'role.temporary.single':['role.temporary'],'add':['nexus.rankings.adjust']};
 if(exact[path])return exact[path];
 const roast={'auto.roast.on':'auto.roast.trigger-add','auto.roast.off':'auto.roast.trigger-remove','auto.roast.list':'auto.roast.trigger-list'};if(roast[path])return [roast[path]];
 if(path.startsWith('lookup.'))return ['tools','tools.lookup.'+path.slice(7)];
 if(path.startsWith('tools.')&&!path.startsWith('tools.tools.'))return ['tools.tools.'+path.slice(6)];
 if(path.startsWith('manage.'))return ['server.manage.'+path.slice(7)];
 if(path.startsWith('count.'))return ['server.count-'+path.slice(6),'server.community.count-'+path.slice(6)];
 if(path.startsWith('voice.'))return ['server.voice-'+path.slice(6),'server.community.voice-'+path.slice(6)];
 if(path.startsWith('auto.selfroast.'))return ['auto.roast.'+path.slice(15).replace(/^view$/,'list')];

 if(path==='lb.overall')return ['rankings','leaderboard'];
 if(path.startsWith('lb.'))return ['rankings','rankings.'+path.slice(3),'nexus.rankings.'+path.slice(3)];
 if(/^server\.(count-|voice-)/.test(path))return ['server.community.'+path.slice(7),'nexus.community.'+path.slice(7)];
 return [];
}
