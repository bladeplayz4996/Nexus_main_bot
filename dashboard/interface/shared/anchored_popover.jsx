import React,{useLayoutEffect,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';

import {popupPosition} from './popup_position.js';
export {popupPosition} from './popup_position.js';

// Portalled menus never push cards apart or get clipped by responsive layouts.
export default function AnchoredPopover({anchor,children,className='',id,onDismiss,preferred='below',width,maxHeight=320,align='start',role,ariaLabel,autoFocus=false}){
  const ref=useRef(null),[style,setStyle]=useState(null);
  const dismiss=useRef(onDismiss);dismiss.current=onDismiss;
  useLayoutEffect(()=>{
    const position=()=>{const node=anchor.current;if(!node?.isConnected){dismiss.current?.();return;}const rect=node.getBoundingClientRect(),vv=window.visualViewport;setStyle(popupPosition(rect,{width:vv?.width??window.innerWidth,height:vv?.height??window.innerHeight,left:vv?.offsetLeft??0,top:vv?.offsetTop??0,layoutHeight:window.innerHeight},{width,preferred,maxHeight,align}));};
    position();window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
    window.visualViewport?.addEventListener('resize',position);window.visualViewport?.addEventListener('scroll',position);
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(position):null;if(anchor.current)observer?.observe(anchor.current);
    return()=>{window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);window.visualViewport?.removeEventListener('resize',position);window.visualViewport?.removeEventListener('scroll',position);observer?.disconnect();};
  },[anchor,width,preferred,maxHeight,align]);
  useEffect(()=>{
    const outside=e=>{if(!anchor.current?.contains(e.target)&&!ref.current?.contains(e.target))dismiss.current?.();};
    const escape=e=>{if(e.key==='Escape'){e.preventDefault();dismiss.current?.();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    if(autoFocus)ref.current?.querySelector('input')?.focus({preventScroll:true});
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[anchor,autoFocus]);
  if(typeof document==='undefined')return null;
  return createPortal(<div ref={ref} id={id} className={'nx-anchored-popover '+className} role={role} aria-label={ariaLabel} style={style??{visibility:'hidden',position:'fixed'}}>{children}</div>,anchor.current?.closest('dialog')??document.body);
}
