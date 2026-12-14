// Nexus-owned security policy. Publicly documented risk indicators, not a verdict of abuse.
export const gateRules = [
 ['botAddition','Bot additions','Bots added by users without an owner-issued security permit.'],
 ['unverifiedBot','Unverified bot additions','Bots without Discord verified-bot status. Unknown flags are not treated as verified.'],
 ['noAvatar','No avatar','Accounts using Discord’s default avatar.'],
 ['suspicious','Suspicious account','Multiple risk indicators (young account, default avatar, configured name match).'],
 ['advertising','Advertising name','Discord invite links in username, display name or nickname.'],
 ['accountAge','Account age','Accounts younger than your chosen minimum.'],
 ['username','Username','Configured whole words and wildcard fragments; optionally monitor name changes.']
];
export const gateActions=['log','kick','ban','timeout'];
export const normalizeName=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/[\p{Cf}\p{M}]/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const wordList=s=>String(s??'').split(/[,\n]/).map(s=>s.trim()).filter(Boolean);
export function nameMatch(names,strict,wildcard){
 const values=names.map(normalizeName).filter(Boolean);
 return wordList(strict).some(w=>{const n=normalizeName(w);return n&&values.some(v=>(' '+v+' ').includes(' '+n+' '))})||
 wordList(wildcard).some(w=>{const parts=w.split('*').map(x=>normalizeName(x).replaceAll(' ','')).filter(Boolean);return parts.length>0&&values.some(v=>{v=v.replaceAll(' ','');let pos=0;for(const part of parts){const i=v.indexOf(part,pos);if(i<0)return false;pos=i+part.length;}return true})});
}
export function riskSignals({names,avatar,ageMs},gate){
 const signals=[];
 if(!avatar)signals.push('Default avatar');
 if(ageMs<Math.max(86400,gate.minimumAge??604800)*1000)signals.push('Young account');
 if(/(?:discord\s*\.\s*gg|discord(?:app)?\s*\.\s*com\s*\/\s*invite)\s*[/\\]/i.test(names.join(' ')))signals.push('Advertising name');
 if(nameMatch(names,gate.strictWords,gate.wildcardWords))signals.push('Configured username match');
 return signals;
}
export function gateMatches(facts,c,{postJoin=false}={}){
 const risk=riskSignals(facts,c),hits=[];
 const match={botAddition:facts.bot&&facts.authorizedAdder!==true,unverifiedBot:facts.bot&&facts.verifiedBot!==true,
 noAvatar:!facts.bot&&!facts.avatar,suspicious:!facts.bot&&risk.length>=2,advertising:risk.includes('Advertising name'),
 accountAge:!facts.bot&&facts.ageMs<c.minimumAge*1000,username:risk.includes('Configured username match')};
 for(const [key,label] of gateRules)if(c[key+'Enabled']&&match[key]&&(!postJoin||key==='username'&&c.usernamePostJoin))hits.push({key,label,action:key==='botAddition'&&facts.authorizedAdder==null||key==='unverifiedBot'&&facts.verifiedBot==null?'log':c[key+'Action'],duration:c[key+'Timeout']});
 return {hits,risk};
}
export function strongestAction(hits){return [...hits].sort((a,b)=>({log:0,timeout:1,kick:2,ban:3}[b.action]-{log:0,timeout:1,kick:2,ban:3}[a.action])||b.duration-a.duration)[0]}
export const requiresVerification=(c,facts,gate)=>c.enabled&&!facts.bot&&(c.targets==='all'||riskSignals(facts,gate).length>=2);
export function scoreChecks(checks){const total=checks.reduce((n,x)=>n+x.weight,0);return Math.round(100*checks.reduce((n,x)=>n+(x.ok?x.weight:0),0)/Math.max(1,total))}
// Snapshot legacy values once during SQL migration. These are values only;
// registry defaults fill all new filters. No live role grants occur on upgrade.
export function migrateLegacyAdmission({auto_roles:a={},verification:v={},anti_nuke:n={},anti_raid:raid={}}={}){
 const mainUserRole=(v.enabled?v.role:'')||(a.enabled?a.role:'')||'';
 const legacyBot=a.enabled?(a.botRole||(!a.skipBots?a.role:'')||''):'';
 return {general:{
  quarantineRole:v.pendingRole||n.quarantineRole||raid.quarantineRole||'',
  mainUserRole,mainBotRole:legacyBot===mainUserRole?'':legacyBot,
  joinRolesEnabled:!!a.enabled,
  joinRoles:a.enabled?[...new Set([a.role,...(a.extraRoles??[])].filter(Boolean))].filter(id=>id!==mainUserRole):[],
  botJoinRoles:legacyBot&&legacyBot===mainUserRole?[legacyBot]:[],
  joinDelay:a.delay??0,reviewChannel:raid.channel||n.channel||''
 },gate:{
  enabled:!!raid.enabled,accountAgeEnabled:!!raid.enabled&&raid.minAge>0,noAvatarEnabled:!!raid.defaultAvatar,
  minimumAge:Math.max(5,(raid.minAge??7)*86400),
  accountAgeAction:['timeout','kick'].includes(raid.action)?raid.action:'log',
  noAvatarAction:['timeout','kick'].includes(raid.action)?raid.action:'log',
  accountAgeTimeout:raid.timeout??600,noAvatarTimeout:raid.timeout??600
 }};
}
