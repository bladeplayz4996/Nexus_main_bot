import React,{useEffect,useRef,useState} from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
import './section_navigation.css';

// Section = a dedicated directory of feature cards. Subsection = compact
// navigation in the selected settings workspace. No config or permission keys.
export function SectionDirectory({title,description,items,onOpen,category,dirty=false,children,hideHeading=false}){
 return <div className="nx-section-directory">{!hideHeading&&<div className="pageheading"><div>{category&&<span className="eyebrow">{category}</span>}<h1>{title}</h1><p>{description}</p></div>{dirty&&<span className="nx-section-state">Unsaved changes</span>}</div>}
 <div className="nx-section-grid">{items.map(({id,title,description,icon='settings',status})=><button type="button" className="panel nx-section-card" key={id} onClick={()=>onOpen(id)} aria-label={'Configure '+title}><span className="nx-section-icon"><Lucide name={icon} size={23}/></span><span className="nx-section-copy"><strong>{title}</strong><small>{description}</small>{status&&<span className="nx-section-state">{status}</span>}</span><Lucide name="chevron-right" size={19} className="nx-section-arrow"/></button>)}</div>{children}</div>
}
export function SectionHeading({parent,title,description,onBack,children}){
 return <div className="nx-section-heading"><button type="button" className="secondary nx-section-back" onClick={onBack}><Lucide name="chevron-left" size={16}/>{parent}</button><div className="pageheading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</div></div>
}
export function SubsectionCards({label='Settings subsections',items,active,onChange}){
 return <nav className="nx-subsection-grid" aria-label={label}>{items.map(v=>{const item=typeof v==='string'?{id:v,title:v}:v;return <button type="button" key={item.id} className={'nx-subsection-card '+(active===item.id?'active':'')} aria-current={active===item.id?'page':undefined} onClick={()=>active!==item.id&&onChange(item.id)}>{item.icon&&<Lucide name={item.icon} size={18}/>}<span><strong>{item.title}</strong>{item.description&&<small>{item.description}</small>}</span>{active===item.id&&<span className="nx-subsection-marker" aria-hidden="true"/>}</button>})}</nav>
}
// Local workspace history supports reload/back without adding virtual privilege
// scopes. When leaving a dirty editor, its caller may reject navigation.
export function useSectionRoute(param,allowed,initial=null,beforeChange){
 const read=()=>{if(typeof location==='undefined')return initial;const value=new URLSearchParams(location.search).get(param);return allowed.includes(value)?value:initial};
 const [active,setActive]=useState(read),current=useRef(active),guard=useRef(beforeChange),origin=useRef(null);current.current=active;guard.current=beforeChange;
 const url=value=>{const u=new URL(location.href);if(value==null||value===initial)u.searchParams.delete(param);else u.searchParams.set(param,value);return u.pathname+u.search+u.hash};
 useEffect(()=>{const u=new URL(location.href);origin.current=u.pathname+'?page='+(u.searchParams.get('page')??'Main');const pop=()=>{const nextURL=new URL(location.href);if(nextURL.pathname+'?page='+(nextURL.searchParams.get('page')??'Main')!==origin.current)return;const next=read();if(next===current.current)return;if(guard.current&&guard.current(next)===false){history.pushState(history.state,'',url(current.current));return}setActive(next)};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop)},[param]);
 const open=next=>{if(next!==null&&!allowed.includes(next)||next===current.current)return;if(guard.current&&guard.current(next)===false)return;history.pushState({...history.state,nexusSection:true},'',url(next));setActive(next);window.scrollTo({top:0,behavior:'auto'})};
 return [active,open];
}
