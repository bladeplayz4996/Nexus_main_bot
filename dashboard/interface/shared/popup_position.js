export function popupPosition(rect, viewport, {width,preferred='below',maxHeight=320,align='start'}={}){
  const margin=8,gap=6,vLeft=viewport.left??0,vTop=viewport.top??0,vBottom=vTop+viewport.height;
  const available=Math.max(0,viewport.width-2*margin);
  const w=Math.min(Math.max(width??rect.width,Math.min(216,available)),available);
  const above=Math.max(0,rect.top-vTop-margin-gap),below=Math.max(0,vBottom-rect.bottom-margin-gap);
  const side=preferred==='above'?(above>=Math.min(maxHeight,180)||above>=below?'above':'below'):(below>=Math.min(maxHeight,180)||below>=above?'below':'above');
  const space=side==='above'?above:below;
  const left=Math.max(vLeft+margin,Math.min(align==='end'?rect.right-w:rect.left,vLeft+viewport.width-w-margin));
  return {position:'fixed',left,right:'auto',top:'auto',bottom:'auto',width:w,maxHeight:Math.min(maxHeight,space),...(side==='above'?{bottom:(viewport.layoutHeight??vBottom)-rect.top+gap}:{top:rect.bottom+gap})};
}

