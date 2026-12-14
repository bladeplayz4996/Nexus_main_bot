export const nickDefaults={nickname:'[NEXUS] {username}',format:'none',trigger:'join',role:'',enabled:true};
export const nickVariables=['username','displayname','user.username','user.display_name','user.id','server.name','role.name','role.id'];
export function renderNickname(panel,member,role){
 const values={username:member.user.username,displayname:member.displayName,'user.username':member.user.username,'user.display_name':member.displayName,'user.id':member.id,'server.name':member.guild.name,'role.name':role?.name??'','role.id':role?.id??''};
 let value=panel.nickname.replace(/\{([\w.]+)\}/g,(_,key)=>values[key]??'').trim();
 if(panel.format==='lowercase')value=value.toLowerCase();
 if(panel.format==='uppercase')value=value.toUpperCase();
 if(panel.format==='titlecase')value=value.toLowerCase().replace(/\b\p{L}/gu,x=>x.toUpperCase());
 return [...value].slice(0,32).join('').slice(0,32);
}
export function activeNicknamePanel(rows,member,old){
 return rows.filter(r=>r.data.enabled&&(old?r.data.trigger==='role'&&member.roles.cache.has(r.data.role)&&!old.roles.cache.has(r.data.role):r.data.trigger==='join')).sort((a,b)=>String(a.id).localeCompare(String(b.id)))[0]?.data;
}
