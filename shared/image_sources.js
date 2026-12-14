// Library IDs are stable references; external URLs are stored as URLs, not uploads.
// Backend byte fetching uses a fixed public CDN allow-list (see image_download.js).
export const imageCDNs=Object.freeze(['cdn.discordapp.com','media.discordapp.net','images.unsplash.com','i.imgur.com','cdn2.thecatapi.com','i.redd.it','images.pexels.com','upload.wikimedia.org']);
export const isAssetId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export const libraryRef=id=>'nexus-library:'+id;
export const libraryId=value=>typeof value==='string'&&value.startsWith('nexus-library:')&&isAssetId(value.slice(14))?value.slice(14):null;
export function externalImageURL(value,{fetchable=false}={}) {
 if(typeof value!=='string'||value.length>2000)return null;
 try{
  const u=new URL(value),h=u.hostname.toLowerCase();
  if(u.protocol!=='https:'||u.username||u.password||u.port||!h.includes('.')||h.endsWith('.local')||h.endsWith('.localhost')||h==='localhost'||/^[\d.]+$/.test(h)||h.includes(':'))return null;
  if(fetchable&&!imageCDNs.includes(h))return null;
  return u.href;
 }catch{return null;}
}
export const validImageSource=value=>value===''||isAssetId(value)||!!externalImageURL(value,{fetchable:true});
export const imagePreviewURL=(value,guildId)=>{const id=libraryId(value)|| (isAssetId(value)?value:null);return id&&guildId?'/api/v1/guilds/'+encodeURIComponent(guildId)+'/images/'+id:externalImageURL(value)||'';};
