// Button commands run through the existing command policy as the clicking member.
// Only read-only, non-confidential Nexus commands are supported for reusable messages.
export const buttonCommandPaths=['ping','help','rank','leaderboard','balance','info.server','info.user','info.role','info.channel','info.nexus','tools.timestamp','tools.convert','text.cowsay'];
export function buttonCommandText(value){
 const text=String(value??'').trim().replace(/^\//,'');
 if(!text||/[\r\n\u0000-\u001f]/.test(text))return '';
 let encoded;try{encoded=encodeURIComponent(text)}catch{return ''}
 if(encoded.length>70)return '';
 const first=text.toLowerCase().split(/\s+/);
 if(!buttonCommandPaths.some(p=>p.split('.').every((x,i)=>first[i]===x)))return '';
 return text;
}
export const snowflake=id=>typeof id==='string'&&/^\d{17,22}$/.test(id);
export function buttonDestination(b,guildId){
 if(!['channel','message'].includes(b.target)||!snowflake(guildId)||!snowflake(b.channelId)||b.target==='message'&&!snowflake(b.messageId))return '';
 return 'https://discord.com/channels/'+guildId+'/'+b.channelId+(b.target==='message'?'/'+b.messageId:'');
}
