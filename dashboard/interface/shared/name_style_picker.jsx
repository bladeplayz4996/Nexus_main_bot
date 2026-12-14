import React from 'react';
import { nameFonts, nameEffects, validStyleColor } from '../../../shared/profile_styles.js';

// Every choice uses its own bundled licensed font; ID mapping stays independent.
const fonts = {
  Default: 'NX Font Default', Sakura: 'NX Font Sakura', Jellybean: 'NX Font Jellybean',
  Modern: 'NX Font Modern', Medieval: 'NX Font Medieval', '8Bit': 'NX Font 8Bit',
  Vampyre: 'NX Font Vampyre', Tempo: 'NX Font Tempo', 'Monkey Bars': 'NX Font Monkey Bars',
  Mainframe: 'NX Font Mainframe', Headbang: 'NX Font Headbang', Journal: 'NX Font Journal'
};
export function nameStylePreview(draft) {
  const primary = validStyleColor(draft.nameStyleColor) ? draft.nameStyleColor : '#5865F2';
  const secondary = validStyleColor(draft.nameStyleColor2) ? draft.nameStyleColor2 : '#57F287';
  const family = fonts[draft.nameStyleFont] ?? fonts.Default;
  const style = { fontFamily: '"' + family + '", sans-serif', fontWeight: 400, fontStyle: 'normal', fontSynthesis: 'none', color: primary };
  const effect = draft.nameStyleEffect;
  if (['Gradient', 'Glow', 'Prism', 'Gummy'].includes(effect)) {
    const colors = effect === 'Prism' ? [primary, secondary,...['nameStyleColor3','nameStyleColor4','nameStyleColor5'].map((key,index)=>validStyleColor(draft[key])?draft[key]:['#FBBF24','#F472B6','#A78BFA'][index])]
      : effect === 'Gummy' ? [primary, secondary, primary, secondary] : [primary, secondary];
    Object.assign(style, { backgroundImage: 'linear-gradient(100deg, ' + colors.join(', ') + ')',
      backgroundClip: 'text', WebkitBackgroundClip: 'text', color: 'transparent' });
    if (effect === 'Glow') style.filter = 'drop-shadow(0 0 5px ' + primary + ')';
    if (effect === 'Gummy') style.WebkitTextStroke = '0.5px ' + secondary;
  } else if (effect === 'Neon') {style.textShadow = '0 0 3px '+primary+', 0 0 12px '+primary;style.WebkitTextStroke='0.6px '+primary;}
  else if (effect === 'Toon') Object.assign(style,{WebkitTextStroke:'1px #191F30',paintOrder:'stroke fill',textShadow:'1px 2px #191F30'});
  else if (effect === 'Pop') style.textShadow = '2px 2px #808080';
  return style;
}
export function NameStylePicker({ name, value, draft, onChange, sample }) {
  const font = name === 'nameStyleFont';
  const [fontStatus,setFontStatus]=React.useState('');
  React.useEffect(()=>{
    if(!font||!document.fonts)return;
    let active=true;
    const samples=Object.values(fonts).map(f=>document.fonts.load('400 24px "'+f+'"',draft.previewName||draft.nickname||'NEXUS'));
    Promise.all(samples).then(results=>{if(active)setFontStatus(results.some(x=>!x.length)?'Some fonts could not load. Refresh the page and verify the font assets were deployed.':'');}).catch(()=>{if(active)setFontStatus('Font files could not load. Refresh the page and verify the font assets were deployed.');});
    return()=>{active=false;};
  },[font,draft.previewName,draft.nickname]);
  const choices = Object.keys(font ? nameFonts : nameEffects);
  return <div className="field">
    <strong>{font ? 'Display name font' : 'Display name effect'}</strong>
    <div className={'nx-name-options ' + (font ? 'nx-font-options' : '')}
      role="group" aria-label={font ? 'Display name font' : 'Display name effect'}>
      {choices.map(choice => <button key={choice} type="button" aria-pressed={value === choice}
        className={'nx-name-option ' + (value === choice ? 'selected' : '')}
        onClick={() => onChange(choice)}>
        <span style={font ? nameStylePreview({ ...draft, nameStyleFont: choice })
          : nameStylePreview({ ...draft, nameStyleEffect: choice })}>{sample==='effect'?choice:sample||draft.previewName || draft.nickname || 'NEXUS'}</span>
        {sample!=='effect'&&<small>{choice}</small>}
      </button>)}
    </div>
    {fontStatus&&<small role="alert" className="error">{fontStatus}</small>}
    <small className="muted">Live preview using locally bundled typefaces. Vampyre uses a distinct high-contrast display serif substitute. Discord controls the actual available fonts and may render them differently; saved Discord font IDs are unchanged.</small>
  </div>;
}
