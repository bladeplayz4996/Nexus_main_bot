import {useEffect} from 'react';
// Responsive navigation owns scrolling only while a drawer is actually open.
export function useDrawer(open,close,id,openerId){
 useEffect(()=>{
  if(!open)return;
  const previous=document.activeElement,old=document.body.style.overflow;
  document.body.style.overflow='hidden';
  const drawer=document.getElementById(id);
  drawer?.querySelector('[data-drawer-close]')?.focus();
  let swiping=null;
  const touchStart=e=>{if(e.touches.length!==1||e.target.closest?.('input,select,textarea,[contenteditable=true]')){swiping=null;return;}const t=e.touches[0];swiping={x:t.clientX,y:t.clientY};};
  const touchEnd=e=>{if(!swiping||!e.changedTouches.length)return;const t=e.changedTouches[0],dx=t.clientX-swiping.x,dy=t.clientY-swiping.y;swiping=null;if(dx<-80&&Math.abs(dx)>Math.abs(dy)*1.5)close();};
  const touchCancel=()=>{swiping=null;};
  drawer?.addEventListener('touchstart',touchStart,{passive:true});
  drawer?.addEventListener('touchend',touchEnd,{passive:true});
  drawer?.addEventListener('touchcancel',touchCancel,{passive:true});
  const key=e=>{
   if(e.key==='Escape'){e.preventDefault();close();}
   if(e.key==='Tab'&&drawer&&!document.querySelector('.nx-anchored-popover')){
    const nodes=[...drawer.querySelectorAll('button:not(:disabled),input:not(:disabled),a[href],select:not(:disabled)')].filter(x=>x.getClientRects().length);
    if(!nodes.length)return;
    if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus();}
    else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus();}
   }
  };
  document.addEventListener('keydown',key);
  return()=>{drawer?.removeEventListener('touchstart',touchStart);drawer?.removeEventListener('touchend',touchEnd);drawer?.removeEventListener('touchcancel',touchCancel);document.removeEventListener('keydown',key);document.body.style.overflow=old;
   const target=document.getElementById(openerId)??previous;if(target?.isConnected)target.focus({preventScroll:true});
  };
 },[open,close,id,openerId]);
}
