import {cardFonts} from './card_fonts.js';
export const layoutTypes=['text','rect','circle','avatar','image','progress'];
const colors=/^#[0-9a-f]{6}$/i;
const hosts=['cdn.discordapp.com','media.discordapp.net','i.imgur.com','images.unsplash.com','raw.githubusercontent.com','cdn.jsdelivr.net'];
export function layoutImageURL(v){try{const u=new URL(v);return u.protocol==='https:'&&hosts.includes(u.hostname)&&!u.username&&!u.password&&!u.port}catch{return false}}
export function validateCardLayout(raw,kind){
 if(raw==='')return null;
 if(typeof raw!=='string'||raw.length>28000)throw Error('Invalid custom card layout');
 const d=JSON.parse(raw);
 if(!d||d.version!==1||!['rank','member'].includes(d.kind)||kind&&d.kind!==kind||!Array.isArray(d.elements)||d.elements.length>50||d.elements.filter(e=>e?.type==='image').length>5)throw Error('Invalid card layout');
 const H=d.kind==='rank'?260:320,ids=new Set();
 for(const e of d.elements){
  if(!e||typeof e.id!=='string'||!/^[-a-z0-9_]{1,70}$/i.test(e.id)||ids.has(e.id)||!layoutTypes.includes(e.type)||!['x','y','w','h'].every(k=>Number.isInteger(e[k]))||e.x<0||e.y<0||e.w<1||e.h<1||e.x+e.w>960||e.y+e.h>H||!colors.test(e.color)||!colors.test(e.track)||!Number.isInteger(e.size)||e.size<8||e.size>100||!cardFonts.includes(e.font)||!['start','middle','end'].includes(e.align)||typeof e.text!=='string'||e.text.length>300||typeof e.source!=='string'||e.source.length>1500||e.type==='image'&&e.source!==''&&!layoutImageURL(e.source))throw Error('Invalid custom card element');
  ids.add(e.id);
 }
 return d;
}
export function makeElement(type,kind,patch={}){
 return {id:Math.random().toString(36).slice(2)+Date.now().toString(36),type,x:40,y:40,w:type==='text'?340:120,h:type==='text'?48:120,color:'#ffffff',track:'#414549',size:32,font:'sans-serif',align:'start',text:'Text',source:'',...patch};
}
export function initialCardLayout(kind,c={}){
 const rank=kind==='rank', H=rank?260:320,mode=rank?(c.layoutMode??'classic'):(c.cardLayout??'classic'),right=mode==='right',side=right||mode==='left',custom=mode==='custom',font=c.font??'sans-serif',fg=c.foreground||'#ffffff', clean=v=>/^#[\da-f]{6}$/i.test(v??'')?v:fg;
 const e=(type,x,y,w,h,more={})=>makeElement(type,kind,{x:Math.max(0,Math.min(959,Math.round(x))),y:Math.max(0,Math.min(H-1,Math.round(y))),w:Math.max(1,Math.min(960-Math.max(0,Math.min(959,Math.round(x))),Math.round(w))),h:Math.max(1,Math.min(H-Math.max(0,Math.min(H-1,Math.round(y))),Math.round(h))),font,color:fg,...more});
 const size=rank?(c.avatarSize??136):(custom?c.avatarSize??164:side?164:112),cx=custom?(c.avatarX||(right?820:rank?480:140)):side?(right?830:130):480,cy=custom?(c.avatarY??(rank?95:160)):side?H/2:rank?95:85,ax=Math.max(0,Math.min(960-size,cx-size/2)),ay=Math.max(0,Math.min(H-size,cy-size/2));
 const elements=[];
 if(rank){
  const bx=custom?c.barX??40:mode==='left'?250:40,by=custom?c.barY??202:202,bw=custom?c.barWidth??880:side?670:880,th=c.barHeight??30;
  elements.push(e('text',bx,30,230,45,{text:'RANK #{rank}',color:clean(c.rankColor),size:28}),e('text',Math.min(740,bx+bw-200),30,200,45,{text:'LEVEL {level}',align:'end',color:clean(c.rankColor),size:28}));
  if(c.showAvatar!==false)elements.push(e('avatar',ax,ay,size,size,{color:clean(c.avatarBorderColor)}));
  elements.push(e('text',custom?c.textX??bx:bx,Math.max(0,(custom?c.textY??188:by-12)-39),Math.min(420,960-bx),40,{text:'{username}',size:34}),e('text',Math.max(bx,bx+bw-240),by-38,240,35,{text:'{xp} / {xp.required} XP',size:23,align:'end'}),e('progress',bx,by,bw,th,{color:clean(c.progressColor),track:clean(c.trackColor)}));
 }else{
  const x=custom?c.textX||(right?70:255):side?(right?70:255):40,cyText=custom?c.textY??130:side?120:188,align=custom?c.alignment??'start':side?'start':'middle',w=align==='middle'?Math.min(880,2*Math.min(x===40?480:x,960-(x===40?480:x))):Math.min(650,960-x),tx=align==='middle'?Math.max(0,(x===40?480:x)-w/2):x;
  if(mode!=='text'&&c.showAvatar!==false)elements.push(e('avatar',ax,ay,size,size,{color:clean(c.avatarRingColor||c.accent)}));
  elements.push(e('text',tx,cyText-42,w,48,{text:'{title}',size:c.fontSize??36,align,color:clean(c.titleColor)}),e('text',tx,cyText+7,w,36,{text:'{subtitle}',size:25,align,color:clean(c.usernameColor)}),e('text',tx,Math.min(H-38,cyText+48),w,32,{text:'{message}',size:20,align,color:clean(c.messageColor)}));
 }
 return {version:1,kind,elements};
}
export function cardLayoutText(text,values){return text.replace(/\{([\w.]+)\}/g,(m,k)=>Object.hasOwn(values,k)?String(values[k]??''):m);}
