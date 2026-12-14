import sharp from 'sharp';
import {validateCardLayout,cardLayoutText} from '../../shared/card_layout.js';
import {cardFont} from '../../shared/card_fonts.js';
import {xmlCardText,truncateCardText} from './card_text.js';
import {downloadAnimalImage} from './image_download.js';
const hosts=['cdn.discordapp.com','media.discordapp.net','i.imgur.com','images.unsplash.com','raw.githubusercontent.com','cdn.jsdelivr.net'];
export async function renderCustomLayout(base,raw,kind,values,avatarLoader,{overlay=0,overlayColor='#000000',ratio=0}={}){
 const d=validateCardLayout(raw,kind),W=960,H=kind==='rank'?260:320;if(!d)return base;
 const imageSources=[...new Set(d.elements.filter(e=>e.type==='image'&&e.source).map(e=>e.source))];
 const images=new Map(await Promise.all(imageSources.map(async source=>[source,await downloadAnimalImage(source,hosts,4000,{format:'png',maxSize:960}).catch(()=>null)])));
 const avatar=d.elements.some(e=>e.type==='avatar')?await avatarLoader(256).catch(()=>null):null;
 const parts=[],svg=(content)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${content}</svg>`);
 if(overlay&&/^#[a-f0-9]{6}$/i.test(overlayColor))parts.push({input:svg(`<rect width="${W}" height="${H}" fill="${overlayColor}" opacity="${Math.max(0,Math.min(1,overlay/100))}"/>`)});
 for(const e of d.elements){
  const {x,y,w,h,color,track,size}=e;let content='';
  if(e.type==='text'){const anchor=e.align==='middle'?x+w/2:e.align==='end'?x+w:x;content=`<clipPath id="c"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><text clip-path="url(#c)" x="${anchor}" y="${y+Math.min(h-2,size)}" font-family="${cardFont(e.font)}" font-size="${size}" text-anchor="${e.align}" font-weight="600" fill="${color}">${xmlCardText(truncateCardText(cardLayoutText(e.text,values),150))}</text>`;}
  if(e.type==='rect')content=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${color}"/>`;
  if(e.type==='circle')content=`<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}" fill="${color}"/>`;
  if(e.type==='progress')content=`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h/2}" fill="${track}"/><rect x="${x}" y="${y}" width="${w*Math.max(0,Math.min(1,ratio))}" height="${h}" rx="${h/2}" fill="${color}"/>`;
  if(content)parts.push({input:svg(content)});
  if(e.type==='avatar'||e.type==='image'){
   if(e.type==='avatar')parts.push({input:svg(`<ellipse cx="${x+w/2}" cy="${y+h/2}" rx="${w/2}" ry="${h/2}" fill="${color}"/>`)});
   let bytes=null;
   try{bytes=e.type==='avatar'?avatar:images.get(e.source);if(bytes){let out=sharp(bytes,{limitInputPixels:12000000}).resize(w,h,{fit:'cover'}).ensureAlpha();if(e.type==='avatar')out=out.composite([{input:Buffer.from(`<svg width="${w}" height="${h}"><ellipse cx="${w/2}" cy="${h/2}" rx="${Math.max(1,w/2-3)}" ry="${Math.max(1,h/2-3)}" fill="white"/></svg>`),blend:'dest-in'}]);parts.push({input:await out.png().toBuffer(),left:x,top:y})}}catch{}
  }
 }
 return parts.length?sharp(base).composite(parts).png().toBuffer():base;
}
