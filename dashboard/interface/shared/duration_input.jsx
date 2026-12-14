import React,{useState,useEffect,useRef} from 'react';
import {parseDuration,formatDuration,durationPlaceholder,cleanDurationLabel} from '../../../shared/durations.js';
export default function DurationInput({label,value,onChange,policy,description,disabled=false,allowEmpty=false}){
 const [raw,setRaw]=useState(()=>formatDuration(value,policy)),last=useRef(value);
 useEffect(()=>{if(value!==last.current){last.current=value;setRaw(formatDuration(value,policy))}},[value,policy.base,policy.units.join('')]);
 const parsed=parseDuration(raw,policy),empty=allowEmpty&&!raw.trim();
 const invalid=parsed===null&&!empty;
 return <label className="field">{cleanDurationLabel(label)}{description&&<small className="muted">{description}</small>}<input type="text" autoComplete="off" disabled={disabled} value={raw} placeholder={durationPlaceholder(policy)} aria-invalid={invalid} onChange={e=>{const v=e.target.value,n=parseDuration(v,policy);setRaw(v);const next=allowEmpty&&!v.trim()?0:n===null?v:n;last.current=next;onChange(next)}} onBlur={()=>{if(parsed!==null)setRaw(formatDuration(parsed,policy))}}/>{invalid&&<small className="error">Enter a valid duration within the permitted range.</small>}</label>;
}
