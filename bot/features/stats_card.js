import sharp from 'sharp';
import {xmlCardText as esc,graphemes} from './card_text.js';
const short=(s,n)=>graphemes(s).slice(0,n).join('')+(graphemes(s).length>n?'…':'');
const fmt=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:1});
export async function statsCard({name,mode,windows=[],series=[],rows=[],retention=30,now=new Date()}){
 const width=960,height=580,blue='#65b5ff',violet='#b6a0ff',muted='#93a8bf',fg='#eef6ff';
 const rect=(x,y,w,h,fill,r=12)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'"/>';
 const t=(x,y,s,size=22,color=fg,weight=500)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-family="DejaVu Sans, sans-serif" font-size="'+size+'" font-weight="'+weight+'">'+esc(s)+'</text>';
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+rect(0,0,width,height,'#0c1725',22)+rect(22,22,6,58,blue,3)+t(44,50,short(name,36),29,fg,700)+t(44,78,mode+' · Nexus activity',18,muted)+t(710,49,now.toISOString().slice(0,10),18,muted);
 for(let j=0;j<3;j++){
  const v=windows[j]??{},x=22+j*308;
  svg+=rect(x,104,298,142,'#14263a')+t(x+16,135,['LAST 24 HOURS','LAST 7 DAYS','LAST 30 DAYS'][j],17,muted,700)+t(x+16,175,fmt(v.messages)+' messages',25,blue,700)+t(x+16,212,fmt((v.voice_minutes??0)/60)+' voice hours',23,violet,600);
 }
 svg+=rect(22,260,450,266,'#14263a')+rect(484,260,454,266,'#14263a')+t(38,291,'Activity highlights',19,fg,700)+t(500,291,'Recent activity · '+(series[0]?.values?.length??14)+' days',19,fg,700);
 if(!rows.length)svg+=t(38,340,'No recorded activity',20,muted);
 for(const [j,row] of rows.slice(0,5).entries()){
  const y=326+j*37;svg+=t(38,y,short(row.label,24),18,fg)+t(360,y,short(row.value,12),16,blue,700);
 }
 const colors=[blue,violet,'#54d6a0','#f4c16a'];
 for(let y=322;y<=470;y+=37)svg+='<path d="M506 '+y+'H916" stroke="#30465d" stroke-width="1"/>';
 if(series.length){
  const max=Math.max(1,...series.flatMap(s=>s.values.map(v=>Number(v)||0)));
  series.slice(0,4).forEach((s,j)=>{
   const pts=s.values.map((v,i)=>(506+i*410/Math.max(1,s.values.length-1))+','+(470-148*Math.max(0,Number(v)||0)/max)).join(' ');
   if(pts)svg+='<polyline fill="none" stroke="'+colors[j]+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="'+pts+'"/>';
   svg+=t(506+(j%2)*202,496+Math.floor(j/2)*18,short(s.label,17),15,colors[j],600);
  });
 }else svg+=t(506,360,'No trend data',20,muted);
 svg+=t(24,556,'Recorded data only · UTC · retention: '+retention+' days',17,muted)+t(808,556,'NEXUS V17.1.0',17,blue,700)+'</svg>';
 return sharp(Buffer.from(svg)).png().toBuffer();
}
