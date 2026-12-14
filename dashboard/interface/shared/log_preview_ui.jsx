import {EmojiText} from './emoji_picker.jsx';
import React, { useEffect, useState } from 'react';

// Render the actual server-side audit payload, including optional fields and
// media. Preview records are isolated fictional examples, not live messages.
function TextLines({value}) {
  const lines=String(value??'').split('\n');
  return <div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>
    {lines.map((line,index)=>{
      const quoted=line.startsWith('> ');
      const parts=line.replace(/^> /,'').split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)]+\))/g);
      return <div key={index} style={quoted?{borderLeft:'3px solid #8590a033',paddingLeft:9}:undefined}>
        {parts.map((part,i)=>part.startsWith('**')&&part.endsWith('**')?<strong key={i}><EmojiText value={part.slice(2,-2)}/></strong>:part.startsWith('`')&&part.endsWith('`')?<code key={i}>{part.slice(1,-1)}</code>:/^\[[^\]]+\]\(https:\/\//.test(part)?<span key={i} style={{color:'#3498DB'}}>{part.slice(1,part.indexOf(']'))}</span>:<EmojiText key={i} value={part}/>)}
      </div>;
    })}
  </div>;
}

export function LogPreview({ api, event, includeContent, customization = {} }) {
  const [payload,setPayload]=useState(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const query=new URLSearchParams({event:event||'message_edit',content:String(Boolean(includeContent))});
  for(const [key,value] of Object.entries(customization))
    if(!['channel','mode'].includes(key)&&['string','boolean'].includes(typeof value))query.set(key,String(value));
  const endpoint='/log-preview?'+query.toString();
  useEffect(()=>{
    let active=true;
    setLoading(true);
    setError('');
    const timer=setTimeout(()=>{
      api(endpoint).then(r=>{if(active){setPayload(r);setLoading(false);}})
        .catch(e=>{if(active){setError(e.message);setLoading(false);}});
    },180);
    return ()=>{active=false;clearTimeout(timer);};
  },[api,endpoint]);
  const preview=payload?.embeds?.[0];
  return <div className="inner">
    <h3>Default log preview</h3>
    <p className="muted">Fictional example data. Actual fields depend on Discord access. Message content requires a private destination.</p>
    {loading&&<small role="status">Updating preview…</small>}
    {error&&<p className="error" role="alert">{error}</p>}
    {preview&&<div style={{borderLeft:'4px solid #'+preview.color.toString(16).padStart(6,'0'),padding:16,background:'rgba(127,127,127,.08)',borderRadius:6}}>
      <div style={{display:'flex',gap:12,alignItems:'flex-start'}}>
        <div style={{flex:1,minWidth:0}}><h3><EmojiText value={preview.title}/></h3><TextLines value={preview.description}/></div>
        {preview.thumbnail?.url&&<img src={preview.thumbnail.url} width="64" height="64" alt="Example event asset" style={{objectFit:'cover',borderRadius:10}}/>}
      </div>
      {(preview.fields??[]).map((f,i)=><div key={i} style={{marginTop:12}}><strong><EmojiText value={f.name}/></strong><TextLines value={f.value}/></div>)}
      {preview.image?.url&&<img src={preview.image.url} alt="Example attachment" style={{display:'block',maxWidth:'100%',maxHeight:260,borderRadius:6,marginTop:12}}/>}
      {(preview.footer||preview.timestamp)&&<div className="row" style={{marginTop:12}}>
        {preview.footer?.icon_url&&<img src={preview.footer.icon_url} width="24" height="24" alt="" style={{borderRadius:'50%'}}/>}
        <small>{[preview.footer?.text,preview.timestamp?new Date(preview.timestamp).toLocaleString():null].filter(Boolean).join(' · ')}</small>
      </div>}
      {payload.components?.flatMap(row=>row.components).map((button,i)=><span className="badge" key={i}>{button.label} ↗ (example)</span>)}
      {payload.files?.map(file=><p className="muted" key={file.name}>{file.name} · overflow details</p>)}
    </div>}
  </div>;
}
