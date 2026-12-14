export function roastPayload(userId, roast, color=0x9c83ed){
 const text=String(roast??'').replace(/\*/g,'\\*').slice(0,3800);
 return {embeds:[{title:'A friendly roast',description:'<@'+userId+'>\n\n**'+text+'**',color,footer:{text:'NEXUS • All in good fun'}}],allowedMentions:{parse:[],repliedUser:false}};
}
