import React,{useEffect,useId,useRef,useState} from 'react';
import EmojiVisualInput from './emoji_visual_input.jsx';
import EmojiPicker,{EmojiText} from './emoji_picker.jsx';
import AnchoredPopover from './anchored_popover.jsx';
import {variableToken,matchingVariables,mentionToken,matchingMentions,mentionMarkup,insertTextToken} from './variable_autocomplete.js';

export default function VariableInput({variables=[],value='',onValueChange,multiline=false,emoji=false,mentions=false,resources={},onEditorFocus,...props}){
 const id=useId(),field=useRef(null),anchor=useRef(null),selection=useRef(null),cursor=useRef(null),live=useRef(null);
 const [token,setToken]=useState(null),[index,setIndex]=useState(0),[error,setError]=useState(''),[focused,setFocused]=useState(false);
 const text=String(value??''),enabled=!props.disabled&&!props.readOnly,rich=enabled&&(emoji||mentions);
 const refresh=(v,caret)=>{const variable=variables.length?variableToken(v,caret):null;const mention=mentions?mentionToken(v,caret):null;setToken(variable?{...variable,kind:'variable'}:mention&&((mention.kind==='role'?resources.roles:resources.channels)?.length)?mention:null);setIndex(0);setError('');};
 const options=token?(token.kind==='variable'?matchingVariables(variables,token.query).map(v=>({id:v,label:'{'+v+'}',markup:'{'+v+'}'})):matchingMentions(resources,token.kind,token.query).map(x=>({id:x.id,label:(token.kind==='role'?'@':'#')+x.name,markup:mentionMarkup(token.kind,x.id)}))).filter(x=>insertTextToken(text,token,x.markup,props.maxLength)):[];
 const shown=focused&&!!token,selected=Math.min(index,Math.max(0,options.length-1));
 const apply=result=>{if(!result){setError('This insertion exceeds the character limit.');return;}cursor.current=result.caret;setToken(null);setError('');onValueChange(result.value);};
 live.current=markup=>{const el=field.current;if(!el||el.connected===false||el.isConnected===false||!enabled)return false;const [a,b]=selection.current??[text.length,text.length];const start=Math.min(a,text.length),end=Math.min(b,text.length);apply(insertTextToken(text,{start,end},markup,props.maxLength));return true;};
 const insert=markup=>live.current?.(markup);
 const start=(v,a,b=a)=>{setFocused(true);selection.current=[a,b];onEditorFocus?.(insert);refresh(v,a);};
 const change=(v,a,b=a)=>{selection.current=[a,b];onValueChange(v);refresh(v,a);};
 const blur=sel=>{selection.current=sel;setFocused(false);setToken(null);};
 const choose=x=>{if(token&&x)apply(insertTextToken(text,token,x.markup,props.maxLength));};
 useEffect(()=>{if(cursor.current!==null){const n=cursor.current;cursor.current=null;field.current?.focus();field.current?.setSelectionRange(n,n);selection.current=[n,n];setToken(null);}},[text]);
 useEffect(()=>{if(shown&&options.length)document.getElementById(id+'-'+selected)?.scrollIntoView?.({block:'nearest'});},[shown,selected,token?.query]);
 const keyDown=e=>{if(!shown||e.nativeEvent?.isComposing)return;if(e.key==='Escape'){e.preventDefault();setToken(null);}else if(['ArrowUp','ArrowDown'].includes(e.key)&&options.length){e.preventDefault();setIndex((selected+(e.key==='ArrowDown'?1:-1)+options.length)%options.length);}else if(['Enter','Tab'].includes(e.key)&&options.length){e.preventDefault();choose(options[selected]);}};
 const Component=multiline?'textarea':'input',Wrapper=rich?'div':'span';
 const sync=el=>{selection.current=[el.selectionStart??text.length,el.selectionEnd??text.length];refresh(el.value,selection.current[0]);};
 return <Wrapper ref={anchor} className={'variable-input-wrap '+(rich&&emoji?'has-emoji':'')} onClick={rich?e=>{if(e.target===e.currentTarget){e.preventDefault();field.current?.focus();}}:undefined}>
 {rich?<EmojiVisualInput ref={field} value={text} resources={resources} multiline={multiline} maxLength={props.maxLength} placeholder={props.placeholder} aria-label={props['aria-label']} onValue={change} onCaret={(v,a)=>{selection.current=[a,field.current?.selectionEnd??a];refresh(v,a);}} onFocus={()=>start(text,field.current?.selectionStart??text.length,field.current?.selectionEnd??text.length)} onBlur={blur} onKeyDown={keyDown}/>:<Component {...props} ref={field} value={text} onFocus={e=>start(e.target.value,e.target.selectionStart??text.length,e.target.selectionEnd??text.length)} onBlur={e=>blur([e.target.selectionStart??text.length,e.target.selectionEnd??text.length])} onClick={e=>sync(e.target)} onChange={e=>change(e.target.value,e.target.selectionStart??e.target.value.length)} onKeyUp={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))sync(e.target)}} onKeyDown={keyDown}/>}
 {rich&&emoji&&<EmojiPicker onPick={insert}/>}
 {error&&<small className="error" role="alert">{error}</small>}
 {shown&&<AnchoredPopover anchor={anchor} className="variable-popup" id={id} onDismiss={()=>setToken(null)} preferred={token.kind==='variable'?'below':'above'} maxHeight={260}>
 <span className="variable-popup-title">{token.kind==='variable'?'Available variables':token.kind==='role'?'Roles':'Channels'} · {options.length}</span>
 <div role="listbox" className="variable-results">{options.length?options.map((x,i)=><button type="button" key={x.id} id={id+'-'+i} role="option" aria-selected={i===selected} className={'variable-option '+(i===selected?'current':'')} onPointerDown={e=>e.preventDefault()} onClick={()=>choose(x)}><EmojiText value={x.label}/></button>):<small className="muted">No matching options.</small>}</div>
 <small>↑ ↓ select · Enter / Tab insert · Esc close</small>
 </AnchoredPopover>}
 </Wrapper>
}
