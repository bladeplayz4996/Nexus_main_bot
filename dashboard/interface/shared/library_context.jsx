import NxSelect from './nx_select.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import {defaultImageCategories,imageCategories,imageCategoryLabel} from '../../../shared/image_categories.js';
import {externalImageURL,imagePreviewURL} from '../../../shared/image_sources.js';
import {gradientPresets} from '../../../shared/color_system.js';
import {PaletteBar,fullPrismPresets} from './color_picker.jsx';
import {OwnerDialog} from './owner_save_ui.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {canAccessPage} from '../../../shared/dashboard_access.js';
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

const C = createContext({ templates: [], images: [], categories:defaultImageCategories, refresh: () => {}, guildId: '' });

export const useLibrary = () => useContext(C);

export function LibraryProvider({ api, guildId, access, children }) {
  const [templates, setTemplates] = useState([]),
    [images, setImages] = useState([]),[categories,setCategories]=useState(defaultImageCategories);
  const templatesAllowed=!access||canAccessPage(access,'Templates');
  const imagesAllowed=!access||canAccessPage(access,'Image Library');
  const refresh=useCallback(()=>{
    if(templatesAllowed)api('/collections/templates').then(x=>setTemplates(x.items??[])).catch(()=>{});else setTemplates([]);
    if(imagesAllowed)api('/images').then(x=>{setImages(x.items??[]);setCategories(imageCategories(x.categories??[],(x.items??[]).map(i=>i.category)))}).catch(()=>{});else {setImages([]);setCategories(defaultImageCategories);}
  },[api,templatesAllowed,imagesAllowed]);
  usePageRefresh(refresh);
  useEffect(()=>{refresh()},[guildId,refresh]);
  return <C.Provider value={{ templates, images, categories, refresh, guildId, api }}>{children}</C.Provider>;
}

const base64File=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)});
const paintDefaults=mode=>({mode,stops:[...(mode==='prism'?fullPrismPresets:gradientPresets)[0]],angle:105});
const paintFill=p=>'linear-gradient('+p.angle+'deg,'+p.stops.join(',')+')';
function categoryOptions({categories,all=false}){return <>{all&&<option value="all">All images</option>}{categories.map(k=><option key={k} value={k}>{imageCategoryLabel(k)}</option>)}</>}
export function ImageLibrary({api,setDirty}){
 const {images,refresh,guildId,categories:stored}=useLibrary();
 const [source,setSource]=useState('storage'),[name,setName]=useState(''),[file,setFile]=useState(null),[fileKey,setFileKey]=useState(0),[url,setUrl]=useState(''),[category,setCategory]=useState('general'),[search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[count,setCount]=useState(24),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[modal,setModal]=useState(null),[newCategory,setNewCategory]=useState(''),[localCategories,setLocalCategories]=useState([]),[paint,setPaint]=useState(null),[paintName,setPaintName]=useState(''),[paintCategory,setPaintCategory]=useState('gradient');
 const dirty=!!(name.trim()||file||url.trim()||paint);
 useEffect(()=>{setDirty?.(dirty);return()=>setDirty?.(false)},[dirty,setDirty]);
 const categories=imageCategories(stored,localCategories,images.map(i=>i.category));
 const filtered=images.filter(i=>(filter==='all'||(i.category||'general')===filter)&&i.name.toLowerCase().includes(search.trim().toLowerCase()));
 const reset=()=>{setFile(null);setFileKey(k=>k+1);setUrl('');setName('');setCategory('general');setError('')};
 const run=async(fn)=>{setBusy(true);setError('');setNotice('');try{await fn()}catch(e){setError(e.message)}finally{setBusy(false)}};
 const upload=()=>run(async()=>{
  let payload;
  if(source==='url'){const link=externalImageURL(url.trim(),{fetchable:true});if(!link)throw Error('Use an approved public HTTPS image CDN');payload={url:link}}
  else{if(!file||file.size>3000000)throw Error('Choose PNG, JPEG or WebP under 3 MB');payload={base64:await base64File(file)}}
  await api('/images',{method:'POST',body:{name,category,...payload}});reset();setFilter(category);setCount(24);setSearch('');refresh();setNotice('Image added to the library.');
 });
 const openPaint=(mode,existing)=>{setPaint(existing?.paint??paintDefaults(mode));setPaintName(existing?existing.name.slice(0,70)+' copy':imageCategoryLabel(mode)+' artwork');setPaintCategory(existing?.category??mode)};
 const savePaint=()=>run(async()=>{await api('/images',{method:'POST',body:{name:paintName,category:paintCategory,paint}});setPaint(null);setFilter(paintCategory);setSearch('');setCount(24);refresh();setNotice('Palette artwork saved as a reusable PNG.')});
 const createCategory=()=>run(async()=>{const r=await api('/images/categories',{method:'POST',body:{name:newCategory}});setLocalCategories(old=>[...old,r.id]);setCategory(r.id);setFilter(r.id);setCount(24);setModal(null);setNewCategory('');refresh();setNotice('Category created.')});
 const rename=()=>run(async()=>{await api('/images/'+modal.image.id,{method:'PUT',body:{name:modal.name,category:modal.category}});setModal(null);refresh();setNotice('Image updated.')});
 const remove=()=>run(async()=>{await api('/images/'+modal.image.id,{method:'DELETE'});setModal(null);refresh();setNotice('Image deleted.')});
 return <div className="nx-library-workspace">
 <div className="pageheading"><div><h1>Image Library</h1><p>Upload, organize and reuse your server artwork.</p></div></div>
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
 <section className="panel nx-library-upload"><div className="nx-plain-heading"><Lucide name="image" size={21}/><h2>Upload image</h2></div><p className="muted">Import a supported image URL or select artwork from your device. Files are stored as optimized PNGs.</p>
 <div className="nx-source-tabs" role="group" aria-label="Upload source">{[['url','URL','arrow-up-right'],['storage','Storage','folder-open']].map(([k,t,i])=><button key={k} type="button" className="secondary" aria-pressed={source===k} disabled={busy} onClick={()=>{setSource(k);setError('')}}><Lucide name={i} size={16}/>{t}</button>)}</div>
 <label className="field">{source==='url'?'Image URL':'Choose image file'}{source==='url'?<input type="url" value={url} placeholder="https://cdn.discordapp.com/…" onChange={e=>setUrl(e.target.value)} disabled={busy}/>:<input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0]??null;setFile(f);if(f&&!name)setName(f.name.replace(/\.[^.]+$/,'').slice(0,80))}}/>}</label>
 <div className="nx-library-upload-fields"><label className="field">File name<input maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Name this image" disabled={busy}/></label><label className="field">Category<NxSelect value={category} onChange={e=>setCategory(e.target.value)} disabled={busy}>{categoryOptions({categories})}</NxSelect></label></div>
 <div className="nx-source-actions"><button type="button" className="secondary" disabled={busy} onClick={reset}>Discard</button><button type="button" disabled={busy||!name.trim()||!(source==='url'?url.trim():file)} onClick={upload}>{busy?'Working…':'Upload'}</button></div>
 </section>
 <section className="panel nx-library-gallery"><div className="spread"><div className="nx-plain-heading"><Lucide name="layers" size={21}/><h2>Gallery</h2></div><span className="badge">{images.length} images</span></div>
 <div className="nx-library-filter"><div className="nx-source-search"><Lucide name="search" size={16}/><input aria-label="Search images" value={search} placeholder="Search images…" onChange={e=>{setSearch(e.target.value);setCount(24)}}/></div><NxSelect aria-label="Filter image category" value={filter} onChange={e=>{setFilter(e.target.value);setCount(24)}}>{categoryOptions({categories,all:true})}</NxSelect></div>
 <div className="nx-library-tools"><button type="button" className="secondary compact-button" disabled={busy} onClick={()=>{setNewCategory('');setModal({type:'category'})}}><Lucide name="plus" size={15}/> Category</button><button type="button" className="secondary compact-button" disabled={busy} onClick={()=>openPaint('gradient')}>Create Gradient</button><button type="button" className="secondary compact-button" disabled={busy} onClick={()=>openPaint('prism')}>Create Prism</button></div>
 {paint&&<section className="nx-library-paint"><div className="spread"><div className="nx-plain-heading"><Lucide name="sliders-horizontal" size={19}/><h3>{imageCategoryLabel(paint.mode)} artwork</h3></div><button type="button" className="link" disabled={busy} onClick={()=>setPaint(null)}>Cancel</button></div><div className="nx-library-paint-preview" style={{background:paintFill(paint)}} role="img" aria-label="Artwork preview"/><PaletteBar value={paint} onChange={setPaint}/><div className="nx-library-upload-fields"><label className="field">Artwork name<input value={paintName} maxLength={80} onChange={e=>setPaintName(e.target.value)}/></label><label className="field">Save to category<NxSelect value={paintCategory} onChange={e=>setPaintCategory(e.target.value)}>{categoryOptions({categories})}</NxSelect></label></div><div className="nx-source-actions"><button type="button" disabled={busy||!paintName.trim()} onClick={savePaint}>Save artwork</button></div></section>}
 <hr className="nx-section-divider"/><div className="spread"><small className="muted">{filtered.length} matching images</small></div>
 <div className="nx-library-grid">{filtered.slice(0,count).map(x=><article className="nx-library-asset" key={x.id}><img loading="lazy" alt={x.name} src={imagePreviewURL(x.id,guildId)}/><div className="nx-library-asset-info"><b title={x.name}>{x.name}</b><small className="muted">{imageCategoryLabel(x.category||'general')}{x.paint?' · '+imageCategoryLabel(x.paint.mode):''}</small><div className="nx-library-asset-actions"><button type="button" className="secondary compact-button" disabled={busy} aria-label={'Edit '+x.name} onClick={()=>setModal({type:'rename',image:x,name:x.name,category:x.category||'general'})}><Lucide name="pencil" size={15}/><span>Edit</span></button>{x.paint&&<button type="button" className="secondary compact-button" disabled={busy} onClick={()=>openPaint(x.paint.mode,x)}>Colors</button>}<button type="button" className="danger compact-button" disabled={busy} onClick={()=>setModal({type:'delete',image:x})}>Delete</button></div></div></article>)}</div>
 {!filtered.length&&<p className="muted">No images in this view. Upload an image or create artwork above.</p>}{filtered.length>count&&<button type="button" className="secondary" onClick={()=>setCount(c=>c+24)}>Show more images</button>}
 </section>
 {modal&&<OwnerDialog title={modal.type==='category'?'Create image category':modal.type==='rename'?'Edit image':'Delete image?'} onClose={()=>!busy&&setModal(null)}>
 {error&&<p className="error" role="alert">{error}</p>}
 {modal.type==='category'?<label className="field">Category name<input autoFocus maxLength={32} value={newCategory} onChange={e=>setNewCategory(e.target.value)} placeholder="e.g. Landscapes"/></label>:modal.type==='rename'?<><label className="field">Image name<input value={modal.name} maxLength={80} onChange={e=>setModal(m=>({...m,name:e.target.value}))}/></label><label className="field">Category<NxSelect value={modal.category} onChange={e=>setModal(m=>({...m,category:e.target.value}))}>{categoryOptions({categories})}</NxSelect></label></>:<p>Delete {modal.image.name}? Linked messages and cards may no longer display this asset.</p>}
 <div className="nx-source-actions"><button className="secondary" disabled={busy} onClick={()=>setModal(null)}>Cancel</button><button className={modal.type==='delete'?'danger':''} disabled={busy||(modal.type==='category'?!newCategory.trim():modal.type==='rename'?!modal.name.trim():false)} onClick={modal.type==='category'?createCategory:modal.type==='rename'?rename:remove}>{modal.type==='delete'?'Delete image':modal.type==='category'?'Create category':'Save changes'}</button></div></OwnerDialog>}
 </div>;
}
