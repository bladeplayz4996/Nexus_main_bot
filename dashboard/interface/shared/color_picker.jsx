import NxSelect from './nx_select.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {Lucide} from '../design/lucide_subset.jsx';
import { hexToHsv, hsvToHex, normalizeHex, solidPresets, gradientPresets, prismPresets } from '../../../shared/color_system.js';

export function PencilIcon() {return <Lucide name="pencil" size={17}/>;}

export function ColorPicker({ label = 'Color', description = 'Choose the color used in the final Discord output.', value, onChange, optional = false, compact=false }) {
  const [open,setOpen] = useState(false);
  const [hex,setHex] = useState('');
  const [hsv,setHsv] = useState([0,0,0]);
  const [draftFormat,setDraftFormat]=useState('hex');
  const [copyStatus,setCopyStatus]=useState('');
  const dialog = useRef(null), opener=useRef(null), lastCustom=useRef(null);
  const current=normalizeHex(value);
  const begin=()=>{
    const initial=current||lastCustom.current||'#378BFF';
    setHex(initial);setHsv(hexToHsv(initial));setCopyStatus('');setOpen(true);
  };
  const close=()=>{setOpen(false);opener.current?.focus();};
  useEffect(()=>{
    if(open)dialog.current?.showModal();
  },[open]);
  const update=(next)=>{setHsv(next);setHex(hsvToHex(...next));};
  const rgb=[1,3,5].map(i=>parseInt(hsvToHex(...hsv).slice(i,i+2),16));
  const setRgb=(index,value)=>{const next=rgb.map((n,i)=>i===index?Math.max(0,Math.min(255,Math.round(value))):n);const color='#'+next.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();setHex(color);setHsv(hexToHsv(color));};
  const drag=e=>{
    const r=e.currentTarget.getBoundingClientRect();
    update([hsv[0],Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,1-(e.clientY-r.top)/r.height))]);
  };
  return <div className={"nx-color-field"+(compact?" compact-color":"")}>
    {!compact&&<><strong>{label.replace(/ HEX$/i,'')}</strong><small>{description}</small></>}
    <div className="nx-swatches" role="group" aria-label={label+' presets'}>
      {!compact&&solidPresets.map(c=><button type="button" key={c} title={c} aria-label={label+' '+c} aria-pressed={current===c} className="nx-swatch" style={{'--swatch':c}} onClick={()=>onChange(c)}>{current===c?'✓':''}</button>)}
      <button type="button" ref={opener} className="nx-swatch nx-custom-swatch" aria-label={'Custom '+label} title="Custom color" style={{'--swatch':current||'transparent'}} onClick={begin}><PencilIcon/></button>
      {optional&&<button type="button" className="secondary compact-button" onClick={()=>onChange('')}>Default</button>}
    </div>
    {!compact&&<span className="nx-color-value"><i style={{background:current||'transparent'}}/>{current|| (optional?'Use default':'Choose a color')}</span>}
    {open&&createPortal(<dialog ref={dialog} className="nx-color-dialog" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===dialog.current)close();}}>
      <div className="nx-dialog-content">
        <header className="spread"><h2>Custom color</h2><button type="button" className="secondary compact-button" aria-label="Close color picker" onClick={close}>×</button></header>
        <p>Fine-tune hue, saturation and brightness, or enter a HEX value.</p>
        <div className="nx-saturation" style={{backgroundColor:hsvToHex(hsv[0],1,1)}} role="slider" tabIndex={0} aria-label="Saturation and brightness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv[1]*100)} aria-valuetext={Math.round(hsv[1]*100)+'% saturation, '+Math.round(hsv[2]*100)+'% brightness'}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))drag(e);}}
          onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();let [h,s,v]=hsv;const clamp=x=>Math.max(0,Math.min(1,x));if(e.key==='ArrowLeft')s=clamp(s-.02);if(e.key==='ArrowRight')s=clamp(s+.02);if(e.key==='ArrowUp')v=clamp(v+.02);if(e.key==='ArrowDown')v=clamp(v-.02);update([h,s,v]);}}>
          <span style={{left:hsv[1]*100+'%',top:(1-hsv[2])*100+'%',background:hsvToHex(...hsv)}}/>
        </div>
        <label className="field">Hue<input className="nx-hue" style={{'--hue-thumb':hsvToHex(hsv[0],1,1)}} type="range" min="0" max="359" value={Math.round(hsv[0])} onChange={e=>update([Number(e.target.value),hsv[1],hsv[2]])}/></label>
        <div className="design-color-summary"><span className="design-color-before" style={{background:current||'#378BFF'}}/><span aria-hidden="true">→</span><span className="design-color-after" style={{background:normalizeHex(hex)||hsvToHex(...hsv)}}/><span><b>{current||'Default'}</b> → {normalizeHex(hex)||hsvToHex(...hsv)}</span></div>
        <details className="nx-color-code-details"><summary>Enter color codes (HEX, RGB, HSV)</summary><div className="module-tabs design-color-formats" aria-label="Color input format">{['hex','rgb','hsv'].map(f=><button type="button" className={'secondary '+(draftFormat===f?'active':'')} key={f} aria-pressed={draftFormat===f} onClick={()=>{setDraftFormat(f);if(!normalizeHex(hex))setHex(hsvToHex(...hsv));}}>{f.toUpperCase()}</button>)}</div>
        {draftFormat==='hex'&&<div className="nx-hex-row"><div className="nx-color-sample" style={{background:normalizeHex(hex)||hsvToHex(...hsv)}}/><label className="field">HEX<input value={hex} placeholder="#378BFF" maxLength={7} aria-invalid={!normalizeHex(hex)} onChange={e=>{setHex(e.target.value);const c=normalizeHex(e.target.value);if(c)setHsv(hexToHsv(c));}}/></label></div>}
        {draftFormat==='rgb'&&<div className="design-color-numbers">{['Red','Green','Blue'].map((name,i)=><label className="field" key={name}>{name}<input type="number" min="0" max="255" value={rgb[i]} onChange={e=>setRgb(i,Number(e.target.value))}/></label>)}</div>}
        {draftFormat==='hsv'&&<div className="design-color-numbers">{['Hue','Saturation %','Brightness %'].map((name,i)=><label className="field" key={name}>{name}<input type="number" min="0" max={i===0?359:100} value={Math.round(hsv[i]*(i===0?1:100))} onChange={e=>update(hsv.map((v,j)=>i===j?Math.max(0,Math.min(i===0?359:100,Number(e.target.value)))/(i===0?1:100):v))}/></label>)}</div>}
        <div className="spread"><small>{copyStatus||'Preview the color before applying.'}</small><button type="button" className="link" disabled={!normalizeHex(hex)} onClick={async()=>{try{await navigator.clipboard.writeText(normalizeHex(hex));setCopyStatus('HEX copied');}catch{setCopyStatus('Clipboard unavailable; copy the HEX field manually.');}}}>Copy HEX</button></div></details>
        {!normalizeHex(hex)&&<p className="error" role="alert">Enter a six-digit HEX color, for example #378BFF.</p>}
        <footer className="row"><button type="button" className="secondary" onClick={close}>Cancel</button><button type="button" disabled={!normalizeHex(hex)} onClick={()=>{lastCustom.current=normalizeHex(hex);onChange(lastCustom.current);close();}}>Apply color</button></footer>
      </div>
    </dialog>,document.body)}
  </div>;
}

// Nexus stores a five-stop Prism palette for its own preview. The Discord
// experimental name style remains a one/two-color payload, verified separately.
export const fullPrismPresets=[
 ['#FF7A59','#FBBF24','#34D399','#38BDF8','#A78BFA'],
 ['#FF4679','#F68C40','#F9DE57','#35CE8D','#6F63F4'],
 ['#72DDF7','#A78BFA','#F472B6','#FBCFE8','#93C5FD'],
 ['#7C3AED','#3B82F6','#22C55E','#F5D142','#EA5B69'],
 ['#F3B8E4','#FFD2A0','#D7F4AD','#9BEBF6','#A7A4F3'],
 ['#14B8A6','#06B6D4','#6366F1','#A855F7','#EC4899']
];
const paletteKeys=['nameStyleColor','nameStyleColor2','nameStyleColor3','nameStyleColor4','nameStyleColor5'];
export function NameColorStudio({draft,onChange}) {
 const mode=draft.nameStyleEffect==='Prism'?'prism':['Gradient','Glow','Gummy'].includes(draft.nameStyleEffect)?'gradient':'solid', size=mode==='prism'?5:mode==='gradient'?2:1;
 const colors=paletteKeys.slice(0,size).map((k,i)=>normalizeHex(draft[k])||fullPrismPresets[0][i]);
 const presets=mode==='prism'?fullPrismPresets:mode==='gradient'?gradientPresets:solidPresets.map(v=>[v]);
 const fill=values=>values.length===1?values[0]:'linear-gradient(105deg,'+values.join(',')+')';
 const select=values=>onChange(Object.fromEntries(values.map((v,i)=>[paletteKeys[i],v])));
 return <section className="nx-color-studio field">
 <div className="spread"><div className="nx-plain-heading"><Lucide name="sliders-horizontal" size={18}/><h3>Colour Studio</h3></div><span className="badge">{size===5?'Five-color Prism':size===2?'Two-color palette':'Solid color'}</span></div>
 <p className="muted">Choose a palette or edit individual circular stops. The selected effect above determines the palette size.</p>
 <div className="nx-palette-presets" role="group" aria-label="Profile color presets">{presets.map(p=><button type="button" key={p.join(',')} title={p.join(' / ')} aria-label={'Palette '+p.join(', ')} aria-pressed={p.join(',')===colors.join(',')} style={{background:fill(p)}} onClick={()=>select(p)}>{p.join(',')===colors.join(',')?'✓':''}</button>)}</div>
 <div className="nx-profile-palette" style={{background:fill(colors)}}>{colors.map((color,i)=><ColorPicker compact key={paletteKeys[i]} label={'Name color '+(i+1)} value={color} onChange={v=>onChange({[paletteKeys[i]]:v})}/>)}</div>
 <small>{size===5?'All five colors are saved for the Nexus preview. Discord native name styles support only two colors through the current integration; the first two are sent and read back.':'Discord controls final native effect rendering. Nexus saves the chosen colors and verifies the actual Discord update.'}</small>
 </section>;
}
export function PaletteBar({value,onChange,label='Color stop',allowResize=false}){
 const {mode,stops,angle}=value;
 const [removeIndex,setRemoveIndex]=useState(-1);
 const presets=mode==='prism'?fullPrismPresets:gradientPresets;
 const fill=colors=>'linear-gradient('+angle+'deg,'+colors.join(',')+')';
 return <div className="nx-palette-editor">
 <div className="nx-palette-presets" role="group" aria-label="Palette presets">{presets.map(colors=><button type="button" key={colors.join(',')} aria-label={'Palette '+colors.join(', ')} aria-pressed={stops.join(',')===colors.join(',')} style={{background:fill(colors)}} onClick={()=>onChange({...value,stops:[...colors]})}/>)}</div>
 <div className="nx-profile-palette nx-art-palette" style={{background:fill(stops)}}>{stops.map((c,i)=><ColorPicker compact key={i} label={label+' '+(i+1)} value={c} onChange={v=>onChange({...value,stops:stops.map((x,j)=>i===j?v:x)})}/>)}</div>
 <label className="field">Direction · {angle}°<input type="range" min="0" max="359" value={angle} onChange={e=>onChange({...value,angle:Number(e.target.value)})}/></label>
 {allowResize&&<div className="row"><button type="button" className="secondary" disabled={stops.length>=8} onClick={()=>onChange({...value,stops:[...stops,'#FFFFFF']})}>+ Add color stop</button><NxSelect aria-label="Color stop to remove" value={removeIndex>=0&&removeIndex<stops.length?removeIndex:stops.length-1} disabled={stops.length<=2} onChange={e=>setRemoveIndex(Number(e.target.value))}>{stops.map((_,i)=><option key={i} value={i}>Stop {i+1}</option>)}</NxSelect><button type="button" className="secondary" disabled={stops.length<=2} onClick={()=>{onChange({...value,stops:stops.filter((_,i)=>i!==(removeIndex>=0&&removeIndex<stops.length?removeIndex:stops.length-1))});setRemoveIndex(-1)}}>Remove stop</button></div>}
 </div>;
}
export function CardPaintStudio({value,onChange}){
  const p=value??{mode:'solid',stops:['#102949','#513C98'],angle:110};
  const set=patch=>onChange({...p,...patch});
  const mode=p.mode;
  return <div className="nx-color-studio field">
    <div className="nx-plain-heading"><Lucide name="image" size={18}/><h3>Card background fill</h3></div><small>Rendered into the actual PNG attachment, not just the dashboard. An uploaded background image or transparent rank background takes precedence.</small>
    <div className="module-tabs" role="tablist">{['solid','gradient','prism'].map(m=><button key={m} role="tab" aria-selected={mode===m} className={'secondary '+(mode===m?'active':'')} onClick={()=>set({mode:m,...(m==='prism'&&p.stops.length<3?{stops:[...fullPrismPresets[0]]}:{})})}>{m[0].toUpperCase()+m.slice(1)}</button>)}</div>
    {mode!=='solid'&&<>
      <PaletteBar value={p} onChange={onChange} allowResize/>
      <small>Static image output supports up to eight editable stops. Animation is not available in a PNG card.</small>
    </>}
  </div>;
}
