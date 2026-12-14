import {OwnerDialog} from './owner_save_ui.jsx';
import NxSelect from './nx_select.jsx';
import React,{useState} from 'react';
import {Lucide} from '../design/lucide_subset.jsx';
import {imageCategories,imageCategoryLabel} from '../../../shared/image_categories.js';
import {useLibrary} from './library_context.jsx';
import {externalImageURL,imagePreviewURL,libraryId,libraryRef} from '../../../shared/image_sources.js';

function Picture({src,alt,onStatus,contain=false}){
 const [state,setState]=useState(src?'loading':'empty');
 const update=v=>{setState(v);onStatus?.(v)};
 return <div className={'nx-image-thumb '+(contain?'nx-image-contain':'')}>{src&&state!=='broken'?<img src={src} alt={alt} loading={onStatus?'eager':'lazy'} referrerPolicy="no-referrer" onLoad={()=>update('ready')} onError={()=>update('broken')}/>:<span>{state==='broken'?'Image unavailable':'No image'}</span>}{src&&state==='loading'&&<small>Loading preview…</small>}</div>;
}
export default function ImagePicker({value,onChange,label='Image',category='general',embed=false,directAttachment=false,variables=[],previewSrc='',inline=false,modal=false,assets,assetURL,onUseURL,validateURL,urlOnly=false,disabled=false}){
 const {images:libraryImages=[],categories:libraryCategories=[],guildId}=useLibrary(),images=assets??libraryImages;
 const [open,setOpen]=useState(inline),[source,setSource]=useState(urlOnly?'url':'library'),[query,setQuery]=useState(''),[url,setUrl]=useState(''),[filter,setFilter]=useState('all'),[page,setPage]=useState(0),[error,setError]=useState(''),[rendered,setRendered]=useState(null),[renderStatus,setRenderStatus]=useState(''),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
 const id=libraryId(value)||value,selected=images.find(x=>x.id===id),direct=externalImageURL(value),getURL=assetURL??(v=>imagePreviewURL(v,guildId)),preview=getURL(value)||previewSrc;
 const categories=['all',...imageCategories(assets?[]:libraryCategories,images.map(x=>x.category||'general'))];
 const imageVariables=variables.filter(v=>/(?:avatar|banner|icon|image|thumbnail)$/.test(v)||v.startsWith('custom.'));
 const start=()=>{setOpen(true);setSource(urlOnly||direct||value?.includes('{')?'url':'library');setUrl(direct||(!selected&&value?.includes('{')?value:''));setFilter('all');setPage(0);setError('');setRendered(null);setRenderStatus('')};
 const clearCandidate=()=>{setUrl('');setRendered(null);setRenderStatus('');setError('')};
 const renderURL=()=>{
  const input=url.trim(),parsed=(validateURL??(v=>externalImageURL(v,{fetchable:!embed&&!directAttachment&&!urlOnly})))(input),variable=embed&&imageVariables.some(v=>input==='{'+v+'}');
  setRendered(null);setRenderStatus('');setError('');
  if(!parsed&&!variable){setError(urlOnly?'Enter a public HTTPS image URL.':embed||directAttachment?'Enter a public HTTPS image URL or supported image variable.':'Use an approved HTTPS image CDN or choose a library image.');return;}
  setAttempt(a=>a+1);setRendered({value:parsed||input,variable});setRenderStatus(variable?'variable':'loading');
 };
 const chooseURL=async()=>{
  if(!rendered||!['ready','variable'].includes(renderStatus))return;
  setBusy(true);setError('');
  try{const next=onUseURL?await onUseURL(rendered.value):rendered.value;if(next!=null)onChange(next);setOpen(inline);clearCandidate();}
  catch(e){setError(e.message)}finally{setBusy(false)}
 };
 const shown=images.filter(x=>(filter==='all'||(x.category||'general')===filter)&&String(x.name).toLowerCase().includes(query.toLowerCase())),pages=Math.max(1,Math.ceil(shown.length/12)),currentPage=Math.min(page,pages-1);
 const gallery=<section className="nx-image-gallery nx-source-picker" aria-label={'Choose '+label}>
 <div className="nx-source-layout">
 <aside className="nx-source-current"><strong>Selected image</strong><Picture key={preview} src={preview} alt={selected?.name||label} contain/><small>{selected?.name||(direct?'External image':previewSrc?'Current profile image':'No library image selected')}</small></aside>
 <div className="nx-source-controls"><div className="nx-source-tabs" role="group" aria-label="Image source">{[['library','Library','image'],['url','URL','arrow-up-right']].filter(([k])=>!urlOnly||k==='url').map(([k,t,i])=><button type="button" className="secondary" key={k} aria-pressed={source===k} disabled={busy||disabled} onClick={()=>{setSource(k);setError('')}}><Lucide name={i} size={15}/>{t}</button>)}</div>
 {source==='library'?<><div className="nx-source-search"><Lucide name="search" size={16}/><input placeholder="Search images…" aria-label="Search gallery" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></div>
 <label className="nx-source-category"><span><b>Category</b><small>{shown.length} matching images</small></span><NxSelect aria-label="Image category" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}>{categories.map(c=><option key={c} value={c}>{imageCategoryLabel(c)}</option>)}</NxSelect></label>
 <div className="image-grid nx-gallery-grid nx-source-grid">{shown.slice(currentPage*12,currentPage*12+12).map(x=><button key={x.id} type="button" className="secondary" disabled={disabled||busy} aria-label={x.name} aria-pressed={id===x.id} onClick={()=>{onChange(embed?libraryRef(x.id):x.id);if(modal&&!inline)setOpen(false)}}><Picture src={getURL(x.id)} alt={x.name}/><span>{x.name}</span>{id===x.id&&<span className="nx-source-check"><Lucide name="check" size={14}/></span>}</button>)}</div>
 {!shown.length&&<p className="muted">No matching images in your library.</p>}{pages>1&&<div className="spread"><button type="button" className="secondary compact-button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</button><small>{currentPage+1} / {pages}</small><button type="button" className="secondary compact-button" disabled={currentPage>=pages-1} onClick={()=>setPage(currentPage+1)}>Next</button></div>}
 </>:<><label className="field">Image URL<input type="text" inputMode="url" value={url} disabled={busy||disabled} onChange={e=>{setUrl(e.target.value);setRendered(null);setRenderStatus('');setError('')}} placeholder="https://cdn.discordapp.com/…"/></label>
 {embed&&imageVariables.length>0&&<label className="field">Image variable <small className="muted">Resolve the image from the member or server when sent.</small><NxSelect aria-label="Image variable" value={imageVariables.find(v=>url==='{'+v+'}')??''} onChange={e=>{const v=e.target.value;setUrl(v?'{'+v+'}':'');setRendered(v?{value:'{'+v+'}',variable:true}:null);setRenderStatus(v?'variable':'');setError('')}}><option value="">Choose a variable</option>{imageVariables.map(v=><option key={v} value={v}>{'{'+v+'}'}</option>)}</NxSelect></label>}
 <div className="spread"><strong>Source preview</strong><button type="button" className="secondary compact-button" disabled={!url.trim()||busy||disabled} onClick={renderURL}>Render preview</button></div>
 <div className="nx-source-url-preview">{rendered?.variable?<p className="muted">Image variable will resolve when the message is sent.</p>:<Picture key={attempt+':'+(rendered?.value||'')} src={rendered?.value} alt="Unapplied URL preview" onStatus={setRenderStatus} contain/>}</div>
 <div className="nx-source-actions"><button type="button" className="secondary" disabled={busy||disabled||!url} onClick={clearCandidate}>Clear</button><button type="button" disabled={busy||disabled||!['ready','variable'].includes(renderStatus)} onClick={chooseURL}>{busy?'Applying…':'Use'}</button></div>
 <small className="muted">{onUseURL?'The image will be imported into your private library.':urlOnly?'Webhook avatars need a public HTTPS image URL.':'Source preview is separate from the applied image. Links may expire.'}</small>{renderStatus==='broken'&&<p className="error">The URL could not display an image. Check the link and try again.</p>}</>}
 {error&&<p className="error" role="alert">{error}</p>}
 </div></div>{!inline&&<button type="button" className="secondary nx-source-done" disabled={busy} onClick={()=>setOpen(false)}>Done</button>}
 </section>;
 return <div className="field nx-image-field"><div className="spread"><strong>{label}</strong>{value&&<button type="button" className="link" disabled={disabled||busy} onClick={()=>onChange('')}>Clear selection</button>}</div>
 {!open&&<div className="nx-image-selected">{preview&&<Picture key={preview} src={preview} alt={selected?.name||label}/>}<div className="nx-image-info"><b>{selected?.name||(direct?'External image':value?'Image variable or missing asset':previewSrc?'Current image':'Choose an image')}</b><small>{selected?'Library · '+(selected.category||'general'):direct?'External link':value?.startsWith('{')?value:previewSrc?'Current profile image':'Choose from your library or URL'}</small></div><button type="button" className="secondary compact-button" disabled={disabled} aria-label={(value||preview?'Change ':'Add ')+label.toLowerCase()} onClick={start}>{value||preview?'Change':modal?'+ Add image':'Choose'} <Lucide name="chevron-down" size={14}/></button></div>}
 {open&&(modal&&!inline?<OwnerDialog title={label} onClose={()=>{if(!busy)setOpen(false)}}>{gallery}</OwnerDialog>:gallery)}
 </div>;
}
