import sharp from 'sharp';
import {validCardPaint} from '../../shared/color_system.js';

// CSS angle: 0° points upward, 90° points right. Scale projection to cover the full card.
export function cardPaintSVG(width,height,p){
  if(!validCardPaint(p)||p.mode==='solid')return null;
  const rad=p.angle*Math.PI/180,dx=Math.sin(rad),dy=-Math.cos(rad);
  const extent=(Math.abs(dx)*width+Math.abs(dy)*height)/2;
  const [x1,y1,x2,y2]=[width/2-dx*extent,height/2-dy*extent,width/2+dx*extent,height/2+dy*extent].map(x=>x.toFixed(3));
  const stops=p.stops.map((c,i)=>'<stop offset="'+(i/(p.stops.length-1)*100)+'%" stop-color="'+c+'"/>').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><defs><linearGradient id="paint" gradientUnits="userSpaceOnUse" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'">'+stops+'</linearGradient></defs><rect width="100%" height="100%" fill="url(#paint)"/></svg>';
}
export async function cardBackground(width,height,settings,solid,transparent=false){
  const svg=transparent?null:cardPaintSVG(width,height,settings.backgroundPaint);
  return svg?sharp(Buffer.from(svg)).png().toBuffer():sharp({create:{width,height,channels:4,background:transparent?{r:0,g:0,b:0,alpha:0}:solid}}).png().toBuffer();
}
