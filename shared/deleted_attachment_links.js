// Only validated Discord CDN asset URLs may be rendered as audit evidence links.
export function deletedAttachmentLink(url,spoiler=false,enabled=true){
 if(!enabled||typeof url!=='string'||url.length>680||/[\s()<>]/.test(url))return '';
 try{const parsed=new URL(url);if(parsed.protocol!=='https:'||!['cdn.discordapp.com','media.discordapp.net'].includes(parsed.hostname)||parsed.username||parsed.password||parsed.port)return '';}catch{return ''}
 return ' · ['+(spoiler?'View spoiler file':'View file')+']('+url+')';
}
export function omitEmptyDeletedText(event,details,includeContent=true){
 return event==='message_delete'&&includeContent&&Boolean(details.attachments?.length)&&details.content==='';
}
