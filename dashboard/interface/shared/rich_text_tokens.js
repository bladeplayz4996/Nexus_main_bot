export const richTokenPattern=/<(?:a?:[a-zA-Z0-9_]+:\d{17,22}|@&\d{17,22}|#\d{17,22})>/g;
export function parseRichToken(token,resources={}){
 const emoji=/^<(a?):([a-zA-Z0-9_]+):(\d{17,22})>$/.exec(token);
 if(emoji)return {kind:'emoji',label:':'+emoji[2]+':',url:'https://cdn.discordapp.com/emojis/'+emoji[3]+(emoji[1]?'.gif':'.webp')+'?size=48',token};
 const mention=/^<(@&|#)(\d{17,22})>$/.exec(token);
 if(!mention)return null;
 const role=mention[1]==='@&',item=(role?resources.roles:resources.channels)?.find(x=>x.id===mention[2]);
 if(!item)return null;
 return {kind:role?'role':'channel',label:(role?'@':'#')+item.name,token};
}
export function parseRichText(value,resources={}){
 const text=String(value??''),parts=[];let last=0;
 for(const m of text.matchAll(richTokenPattern)){
  if(m.index>last)parts.push({kind:'text',text:text.slice(last,m.index)});
  parts.push(parseRichToken(m[0],resources)??{kind:'text',text:m[0]});last=m.index+m[0].length;
 }
 if(last<text.length)parts.push({kind:'text',text:text.slice(last)});
 return parts;
}
