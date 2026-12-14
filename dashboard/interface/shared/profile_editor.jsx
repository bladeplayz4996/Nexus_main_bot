import React from 'react';
import ImagePicker from './image_picker.jsx';
import VariableInput from './variable_input.jsx';
import {NameStylePicker} from './name_style_picker.jsx';
import {NameColorStudio} from './color_picker.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {nameFonts,nameEffects} from '../../../shared/profile_styles.js';

export default function ProfileEditor({draft,setDraft,live,resources,issues}){
 const patch=v=>setDraft(old=>({...old,...v}));
 const displayed=(key,mode,current,fallback='')=>draft[mode]==='custom'?draft[key]??'':draft[mode]==='reset'?fallback:current??'';
 const nickname=displayed('nickname','nicknameMode',live?.name||live?.username,live?.username||'NEXUS');
 const bio=displayed('bio','bioMode',live?.bio);
 const style=draft.nameStyleMode==='keep'&&live?.nameStyle?{...draft,...live.nameStyle}:draft.nameStyleMode==='reset'?{...draft,nameStyleFont:'Default',nameStyleEffect:'Solid'}:draft;
 const styled={...style,previewName:nickname||'NEXUS'};
 const changeText=(key,value)=>patch({[key]:value,[key+'Mode']:value.trim()?'custom':'reset'});
 const reset=(key)=>patch({[key+'Mode']:'reset',...(['avatar','banner'].includes(key)?{[key+'Id']:''}:{})});
 const changeStyle=v=>patch({...Object.fromEntries(Object.entries(style).filter(([k])=>k.startsWith('nameStyle')&&k!=='nameStyleMode')), ...v,nameStyleMode:'custom'});
 const surprise=()=>{const pick=a=>a[Math.floor(Math.random()*a.length)];const colors=pick([['#4DD4FF','#70E1A7'],['#F5A5D8','#A78BFA'],['#FBBF24','#F472B6']]);changeStyle({nameStyleFont:pick(Object.keys(nameFonts)),nameStyleEffect:pick(Object.keys(nameEffects)),nameStyleColor:colors[0],nameStyleColor2:colors[1]})};
 return <div className="nx-profile-direct">
 <div className="nx-plain-heading"><Lucide name="user-round" size={21}/><h2>Profile editor</h2></div>
 <p className="muted">Edit the profile directly. Untouched settings keep their current values; reset restores Discord defaults when saved.</p>
 <div className="nx-profile-text"><div className="spread"><b>Display name</b><button type="button" className="link" onClick={()=>reset('nickname')}>Reset name</button></div><input aria-label="Display name" maxLength={32} value={draft.nicknameMode==='reset'?'':nickname} placeholder={live?.username||'Nexus'} onChange={e=>changeText('nickname',e.target.value)}/>{issues.nickname&&<small className="error">{issues.nickname}</small>}
 <div className="spread"><b>Bio</b><small className="muted">{bio.length}/190</small></div>
 <VariableInput emoji multiline aria-label="Profile bio" maxLength={190} placeholder="Write a short bio…" resources={resources} value={bio} onValueChange={v=>changeText('bio',v)}/>
 <div className="spread"><small className="muted">Emoji browser available.</small><button type="button" className="link" onClick={()=>reset('bio')}>Reset bio</button></div>{issues.bio&&<small className="error">{issues.bio}</small>}</div>
 <hr className="nx-section-divider"/>
 <h3>Profile images</h3>
 {['avatar','banner'].map(k=><div key={k} className="nx-profile-image-editor"><ImagePicker label={k==='avatar'?'Avatar':'Banner'} category={k} value={draft[k+'Mode']==='custom'?draft[k+'Id']:''} previewSrc={draft[k+'Mode']==='custom'?'':draft[k+'Mode']==='reset'?live?.[k==='avatar'?'defaultAvatar':'defaultBanner']:live?.[k]} onChange={v=>patch({[k+'Id']:v,[k+'Mode']:v?'custom':'reset'})}/><button type="button" className="link" onClick={()=>reset(k)}>Restore default {k}</button></div>)}
 <hr className="nx-section-divider"/>
 <div className="spread"><h3>Name style <span className="badge">Experimental</span></h3><button type="button" className="secondary" onClick={surprise}>Surprise me</button></div>
 <NameStylePicker sample={nickname||"NEXUS"} name="nameStyleFont" value={style.nameStyleFont} draft={styled} onChange={v=>changeStyle({nameStyleFont:v})}/>
 <NameStylePicker sample="effect" name="nameStyleEffect" value={style.nameStyleEffect} draft={styled} onChange={v=>changeStyle({nameStyleEffect:v})}/>
 <NameColorStudio draft={style} onChange={changeStyle}/>
 {Object.entries(issues).filter(([k])=>k.startsWith('nameStyle')).map(([k,v])=><small key={k} className="error">{v}</small>)}
 <button type="button" className="link" onClick={()=>reset('nameStyle')}>Restore default name style</button>
 </div>;
}
