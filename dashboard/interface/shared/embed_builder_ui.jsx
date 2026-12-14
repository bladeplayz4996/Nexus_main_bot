import NxSelect from './nx_select.jsx';
import {ownerContext} from '../../../bot/global_addons/owner_variables.js';
import PreviewText from './preview_text.jsx';
import {parse} from '../../../bot/global_addons/variable_parser.js';
import {imagePreviewURL} from '../../../shared/image_sources.js';
import ImagePicker from './image_picker.jsx';
import { validateTemplate } from '../../../bot/global_addons/embed_renderer.js';
import { ColorPicker } from './color_picker.jsx';
import VariableInput from './variable_input.jsx';
import { useLibrary } from './library_context.jsx';
import React, { useState,useRef } from 'react';
import {OwnerDialog} from './owner_save_ui.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {ActionRows,ActionRowPreview} from './action_row_editor.jsx';
import AllowedMentions from './allowed_mentions_ui.jsx';
import NativeComponentsEditor,{NativeComponentsPreview} from './native_components_ui.jsx';

function ToolIcon({kind}){return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={kind==='variables'?'M9 3H6v7l-3 2 3 2v7h3m6-18h3v7l3 2-3 2v7h-3':kind==='import'?'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6':'M12 16V4M7 9l5-5 5 5M4 15v6h16v-6'}/></svg>}
function OptionalImage({label,value,onChange,variables,embed=false,directAttachment=false}){
 return <div className="nx-optional-image"><ImagePicker modal label={label} value={value} onChange={onChange} variables={variables} embed={embed} directAttachment={directAttachment}/></div>
}
export default function EmbedBuilder({ value, onChange, variables = [], resources = {}, previewContext=null, global=false, generatedCard='',cardPlacement='automatic', mentionSettings=false, managedControls=false, previewOnly=false }) {
  const msg = value ?? { content: '', embeds: [] };
  const { templates, images, guildId } = useLibrary();
  const [json, setJson] = useState(false),
    [raw, setRaw] = useState(''),
    [err, setErr] = useState(''),
    [expanded, setExpanded] = useState(0),[showVariables,setShowVariables]=useState(false),[showPreview,setShowPreview]=useState(previewOnly),[transfer,setTransfer]=useState('export'),[copied,setCopied]=useState('');
  const list = msg.embeds ?? [];
  const variableAnchor=useRef(null),lastEditor=useRef(null),mainEditor=useRef(null);
  const [variableQuery,setVariableQuery]=useState('');
  const selectVariable=v=>{const markup='{'+v+'}';if(!lastEditor.current?.(markup)&&!mainEditor.current?.(markup)){const content=(msg.content??'')+markup;if(content.length<=2000)onChange({...msg,content});}setShowVariables(false);};
  const editorProps={emoji:true,mentions:true,resources,onEditorFocus:fn=>lastEditor.current=fn};
  const sample={...Object.fromEntries(variables.map(v=>[v,v])),user:'Alex','user.username':'Alex','user.display_name':'Alex','user.mention':'<@123456789012345678>','user.id':'123456789012345678','server.name':'Nexus Community','server.member_count':128,'server.memberCount':128,'member.count':128,'server.member_count.ordinal':'128th','server.member_count_ordinal':'128th','channel.name':'welcome','channel.mention':'#welcome','bot.name':'Nexus','user.avatar':'/nexus-logo.webp','server.icon':'/nexus-logo.webp','actor.avatar':'/nexus-logo.webp','target.avatar':'/nexus-logo.webp','bot.avatar':'/nexus-logo.webp',...previewContext};
  const resolved=global?ownerContext(sample):sample;
  const previewURL=v=>v==='{announcement.image}'?generatedCard:v?imagePreviewURL(parse(v,resolved),guildId)||(['{user.avatar}','{server.icon}','{actor.avatar}','{target.avatar}','{bot.avatar}'].includes(v)?'/nexus-logo.webp':''):'';
  const shownText=v=><PreviewText resources={{...resources,users:[...(resources.users??[]),{id:'123456789012345678',name:'Alex',username:'Alex'}]}} value={parse(v,resolved)}/>;
  const native=msg.layout==='components'&&Array.isArray(msg.blocks);
  const generatedInside=generatedCard&&(cardPlacement==='embed'||cardPlacement==='automatic'&&list.length);
  const generatedReferenced=generatedCard&&JSON.stringify(msg.blocks??[]).includes('{announcement.image}');
  const nativeContainer=native?msg.blocks.findIndex(b=>b.kind==='container'):-1;
  const nativeInside=native&&generatedCard&&!generatedReferenced&&(cardPlacement==='embed'||cardPlacement==='automatic'&&nativeContainer>=0);
  const generatedBlock={kind:'gallery',items:[{url:'{announcement.image}',description:'Generated card',spoiler:false}]};
  const previewBlocks=!native?[]:nativeInside?nativeContainer<0?[...msg.blocks,{kind:'container',color:'#378BFF',blocks:[generatedBlock]}]:msg.blocks.map((b,i)=>{if(i!==nativeContainer)return b;let j=b.blocks.findIndex(x=>x.kind==='text'&&x.text.startsWith('-# '));if(j<0)j=b.blocks.length;return {...b,blocks:[...b.blocks.slice(0,j),generatedBlock,...b.blocks.slice(j)]}}):msg.blocks;
  const toNative=()=>{
    if(global){onChange({...msg,layout:'components'});return;}
    try{
      const blocks=[];
      const text=value=>({kind:'text',text:value});
      const gallery=url=>({kind:'gallery',items:[{url,description:'',spoiler:false}]});
      const linkText=(value,url)=>url?'['+value+']('+url+')':value;
      for(const e of list){
        const children=[];
        if(e.author?.name){const name=linkText(e.author.name,e.author.url);children.push(e.author.icon_url?{kind:'section',text:name,image:e.author.icon_url}:text(name))}
        if(e.title)children.push(text('## '+linkText(e.title,e.url)));
        if(e.divider&&e.title)children.push({kind:'separator',divider:true,spacing:1});
        if(e.description){if(e.thumbnail?.url){children.push({kind:'section',text:e.description.slice(0,1000),image:e.thumbnail.url});if(e.description.length>1000)children.push(text(e.description.slice(1000)))}else{for(let i=0;i<e.description.length;i+=4000)children.push(text(e.description.slice(i,i+4000)))}}
        else if(e.thumbnail?.url)children.push(gallery(e.thumbnail.url));
        for(const section of e.sections??[]){if(section.button?.position==='side')children.push({kind:'section',text:section.text,button:{label:section.button.label,url:section.button.url}});else{children.push(text(section.text));if(section.button)children.push({kind:'action',buttons:[{label:section.button.label,url:section.button.url}]})}}
        for(const field of e.fields??[])children.push(text('**'+field.name+'**\n'+field.value));
        if(e.image?.url)children.push(gallery(e.image.url));
        if(e.footer?.text){const footer='-# '+e.footer.text;children.push(e.footer.icon_url?{kind:'section',text:footer,image:e.footer.icon_url}:text(footer))}
        if(e.timestamp)children.push(text('-# Timestamp: {date} {time}'));
        if(children.length)blocks.push({kind:'container',color:typeof e.color==='number'?'#'+e.color.toString(16).padStart(6,'0'):e.color||'#378BFF',blocks:children});
      }
      if(msg.buttons?.length)blocks.push({kind:'action',buttons:msg.buttons});
      blocks.push(...(msg.actionRows??[]));
      const next={...msg,layout:'components',blocks,embeds:[],buttons:[],actionRows:[]};
      if(blocks.length||msg.content||msg.imageId)validateTemplate(next,{owner:global,aliases:variables.filter(k=>k.startsWith('custom.'))});
      if((list.length||(msg.buttons??[]).length||(msg.actionRows??[]).length)&&!confirm('Convert this message to native Discord Components? Embed alignment and timestamp presentation may change.'))return;
      onChange(next);
    }catch(e){setErr(e.message)}
  };
  const source = onChange;
  onChange = (v) =>
    source(v.templateId && v.templateId === msg.templateId ? { ...v, templateId: '' } : v);
  const update = (i, k, v) =>
    onChange({ ...msg, embeds: list.map((e, j) => (i === j ? { ...e, [k]: v } : e)) });
  const help={'Author name':'Name displayed above the embed title.','Author URL':'Optional destination when a member clicks the author name.',Title:'A short heading for this embed.','Title URL':'Optional destination linked from the title.',Footer:'A short note shown below the embed content.'};
  const input = (label, v, set, max = 2048, type = 'text') => (
    <div className="field">
      <span>{label}</span>{help[label]&&<small className="muted">{help[label]}</small>}
      <VariableInput aria-label={label} placeholder={label==='Title'?'Welcome to the server!':label.includes('URL')?'https://…':'Enter '+label.toLowerCase()} type={type} value={v ?? ''} maxLength={max}
        variables={label === 'HEX' ? [] : variables} emoji={!/URL|^Label$|Button label/.test(label)} mentions={label==='Field value'||label==='Field title'} resources={resources} onEditorFocus={!/URL|^Label$|Button label/.test(label)?editorProps.onEditorFocus:undefined} onValueChange={set} />
    </div>
  );
  const exportMessage=()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(msg,null,2)],{type:'application/json'}));a.href=url;a.download='nexus-message.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return (
    <div className="builder nx-live-builder">
      {!previewOnly&&<div className="nx-message-toolbar">
        <div className="nx-message-modes" role="group" aria-label="Message layout">
          <button type="button" className="secondary" aria-pressed={msg.layout!=='components'} onClick={()=>{if(msg.layout==='components'){if(native&&msg.blocks.length&&!confirm('Switch format and discard native component blocks?'))return;const {blocks,...rest}=msg;onChange({...rest,layout:'classic',content:rest.content||'New message'});}}}>Message &amp; Embeds</button>
          <button type="button" className="secondary" aria-pressed={msg.layout==='components'} onClick={()=>{if(msg.layout!=='components')toNative()}}>Components</button>
        </div>
        <div className="builder-tools" aria-label="Message editing tools">
          <button type="button" className="secondary" aria-label={showPreview?'Edit message':'Preview message'} title={showPreview?'Edit message':'Preview message'} aria-pressed={showPreview} onClick={()=>setShowPreview(x=>!x)}><Lucide name={showPreview?'eye-off':'eye'}/></button>
          <button type="button" className="secondary" aria-label="Variables" title="Variables" onClick={()=>{setVariableQuery('');setShowVariables(true)}}><Lucide name="braces"/></button>
          <button type="button" className="secondary" aria-label="Import/Export JSON" title="Import or export" onClick={()=>{setRaw(JSON.stringify(msg,null,2));setErr('');setCopied('');setTransfer('export');setJson(true)}}><Lucide name="arrow-left-right"/></button>
        </div>
      </div>
      }
      {err&&!json&&<p className="error" role="alert">{err}<button type="button" className="secondary" onClick={()=>setErr('')}>Dismiss</button></p>}
      {showVariables&&<OwnerDialog title="Variables" onClose={()=>setShowVariables(false)}><input autoFocus aria-label="Search variables" placeholder="Search for a variable…" value={variableQuery} onChange={e=>setVariableQuery(e.target.value)}/><div className="nx-variable-dialog-list">{Object.entries(Object.groupBy?Object.groupBy(variables,v=>v.split('.')[0]):variables.reduce((acc,v)=>{const k=v.split('.')[0];(acc[k]??=[]).push(v);return acc},{})).map(([group,items])=>{const filtered=items.filter(v=>v.toLowerCase().includes(variableQuery.toLowerCase()));return filtered.length?<section key={group}><h4>{group}</h4>{filtered.map(v=><button key={v} type="button" className="secondary nx-variable-row" onClick={()=>{if(showPreview){setShowPreview(false);onChange({...msg,content:(msg.content??'')+'{'+v+'}'});setShowVariables(false)}else selectVariable(v)}}><code>{'{'+v+'}'}</code><small>{v==='announcement.image'?'Generated announcement image':v.replaceAll('.',' · ').replaceAll('_',' ')}</small></button>)}</section>:null})}{!variables.some(v=>v.toLowerCase().includes(variableQuery.toLowerCase()))&&<small>No matching variables.</small>}</div><button type="button" className="secondary" onClick={()=>setShowVariables(false)}>Close</button></OwnerDialog>}
      {json&&<OwnerDialog title="Import / Export message" onClose={()=>setJson(false)}><div className="row nx-message-modes">{['export','import'].map(mode=><button key={mode} type="button" className="secondary" aria-pressed={transfer===mode} onClick={()=>{setTransfer(mode);setErr('');setRaw(mode==='export'?JSON.stringify(msg,null,2):'')}}>{mode==='export'?'Export':'Import'}</button>)}</div><textarea aria-label="Raw message JSON" rows={12} value={raw} readOnly={transfer==='export'} onChange={e=>setRaw(e.target.value)}/>{transfer==='export'?<div className="row"><button className="secondary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText(raw);setCopied('Copied')}catch{setCopied('Select the JSON text and copy manually.')}}}><Lucide name="copy"/> Copy</button><button className="secondary" type="button" onClick={exportMessage}>Download JSON</button><small role="status">{copied}</small></div>:<button type="button" onClick={()=>{try{const v=JSON.parse(raw);validateTemplate(v,{owner:global,aliases:variables.filter(k=>k.startsWith('custom.'))});onChange(v);setJson(false);setErr('')}catch(e){setErr(e.message)}}}>Import JSON</button>}{err&&<p className="error" role="alert">{err}</p>}<button className="secondary" type="button" onClick={()=>setJson(false)}>Cancel</button></OwnerDialog>}
      {
        <div className="builder-grid nx-inline-message-editor">
          {!showPreview&&<div className="nx-builder-editor">
            <section className="nx-builder-card nx-message-content"><div className="nx-message-author"><img src="/nexus-logo.webp" alt=""/><b>Nexus</b><span className="badge">APP</span><small>Today</small></div>
            {!global&&<><label className="field">
              Saved template
              <NxSelect
                value={msg.templateId ?? ''}
                onChange={(e) => {
                  const t = templates.find((t) => t.id === e.target.value);
                  if (t) {
                    const { templateId, ...copy } = t.data.message;
                    onChange({ ...copy, templateId: t.id });
                  } else {
                    const { templateId, ...copy } = msg;
                    onChange(copy);
                  }
                }}
              >
                <option value="">Custom message</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.data.name}
                  </option>
                ))}
              </NxSelect>
            </label>
            {msg.templateId && (
              <p className="notice">
                Linked template. Select Custom message to detach and customize this snapshot.
              </p>
            )}
            <OptionalImage directAttachment label="Attach image" value={msg.imageId??''} onChange={imageId=>onChange({...msg,imageId})}/></>}
            <div className="field">
              <span>
                Message content <small>{(msg.content ?? '').length}/2000</small>
              </span>
              <VariableInput aria-label="Message content" {...editorProps} onEditorFocus={fn=>{mainEditor.current=fn;lastEditor.current=fn}} multiline maxLength={2000} rows={4} placeholder="Write a message…"
                variables={variables} value={msg.content ?? ''}
                onValueChange={v => onChange({ ...msg, content: v })} />
            </div>
            </section>
            {!native&&<div className="spread nx-embed-enable"><label className="switchline"><span>Send an embed with this message</span><input type="checkbox" role="switch" checked={list.length>0} onChange={e=>{if(!e.target.checked&&list.length&&!confirm('Remove these embeds?'))return;onChange({...msg,embeds:e.target.checked?[{title:'New embed',color:'#378BFF',fields:[]}]:[]});setExpanded(0)}}/></label><button type="button" className="secondary" disabled={list.length>=10} onClick={()=>{onChange({...msg,embeds:[...list,{title:'New embed',description:'',color:'#378BFF',fields:[]}]});setExpanded(list.length)}}>+ Embed</button></div>}
            {msg.layout==='components'&&!native&&<div className="notice spread"><small>Existing component format is retained. Start a native component layout to use ordered blocks.</small><button type="button" className="secondary" onClick={()=>{toNative()}}>Use native components</button></div>}
            {native?<NativeComponentsEditor managedControls={managedControls} blocks={msg.blocks} onChange={blocks=>onChange({...msg,blocks})} variables={variables} resources={resources} onEditorFocus={editorProps.onEditorFocus}/>:list.map((e, i) => (
              <div className="nx-builder-card nx-embed-edit" style={{borderInlineStartColor:typeof e.color==='number'?'#'+e.color.toString(16).padStart(6,'0'):e.color||'#378BFF'}} key={i}>
                <div className="spread">
                  <button type="button" className="secondary" onClick={() => setExpanded(i)}>
                    Embed {i + 1}
                  </button>
                  <button
                    type="button"
                    className="danger nx-glyph-button" aria-label={'Remove embed '+(i+1)} title="Remove embed"
                    onClick={() => onChange({ ...msg, embeds: list.filter((_, j) => j !== i) })}
                  >
                    <Lucide name="trash-2"/>
                  </button>
                </div>
                {expanded === i && (
                  <>
                    <ColorPicker label="Embed color" description="Set the accent stripe of this Discord embed. Embeds support a single solid color." value={typeof e.color==='number'?'#'+e.color.toString(16).padStart(6,'0'):e.color??'#378BFF'} onChange={v=>update(i,'color',v)}/>
                    {input(
                      'Author name',
                      e.author?.name,
                      (v) => update(i, 'author', { ...e.author, name: v }),
                      256
                    )}
                    <ImagePicker modal embed variables={variables} label="Author icon" value={e.author?.icon_url} onChange={v=>update(i,'author',{...e.author,icon_url:v})}/>
                    {input('Author URL', e.author?.url, (v) =>
                      update(i, 'author', { ...e.author, url: v })
                    )}
                    <OptionalImage key={i+"thumbnail"} embed variables={variables} label="Thumbnail" value={e.thumbnail?.url} onChange={v=>update(i,'thumbnail',{url:v})}/>
                    {input('Title', e.title, (v) => update(i, 'title', v), 256)}
                    {input('Title URL', e.url, (v) => update(i, 'url', v))}
                    <div className="field">
                      <span>
                        Description <small>{(e.description ?? '').length}/4096</small>
                      </span>
                      <VariableInput aria-label="Embed description" {...editorProps} multiline placeholder="Write the embed description…" rows={5} maxLength={4096} variables={variables}
                        value={e.description ?? ''} onValueChange={v => update(i, 'description', v)} />
                    </div>
                    {msg.layout === 'components' && <>
                      <label className="switchline"><span>Thin separators</span><input role="switch" type="checkbox" checked={!!e.divider} onChange={ev=>update(i,'divider',ev.target.checked)}/><span className="switchvisual"/></label>
                      {(e.sections ?? []).map((block, j) => {
                        const replace = value => update(i,'sections',e.sections.map((x,k)=>j===k?value:x));
                        return <div className="inner" key={j}>
                          <h4>Description block {j+1}</h4>
                          <VariableInput {...editorProps} multiline rows={3} maxLength={1000} variables={variables} value={block.text} onValueChange={text=>replace({...block,text})}/>
                          <label className="switchline"><span>Link button</span><input role="switch" type="checkbox" checked={!!block.button} onChange={ev=>replace({...block,button:ev.target.checked?{label:'Open link',url:'https://example.com',position:'side'}:undefined})}/><span className="switchvisual"/></label>
                          {block.button && <>
                            {input('Button label',block.button.label,label=>replace({...block,button:{...block.button,label}}),80)}
                            {input('Button URL',block.button.url,url=>replace({...block,button:{...block.button,url}}))}
                            <label className="field">Button placement<NxSelect value={block.button.position} onChange={ev=>replace({...block,button:{...block.button,position:ev.target.value}})}><option value="side">Beside text</option><option value="bottom">Below text</option></NxSelect></label>
                          </>}
                          <button className="danger" type="button" onClick={()=>update(i,'sections',e.sections.filter((_,k)=>j!==k))}>Remove block</button>
                        </div>;
                      })}
                      <button type="button" className="secondary" disabled={(e.sections??[]).length>=4} onClick={()=>update(i,'sections',[...(e.sections??[]),{text:'Additional description'}])}>+ Add description block</button>
                    </>}
                    {(e.fields ?? []).map((f, j) => (
                      <div className="inner" key={j}>
                        {input(
                          'Field title',
                          f.name,
                          (v) =>
                            update(
                              i,
                              'fields',
                              e.fields.map((x, y) => (y === j ? { ...x, name: v } : x))
                            ),
                          256
                        )}
                        {input(
                          'Field value',
                          f.value,
                          (v) =>
                            update(
                              i,
                              'fields',
                              e.fields.map((x, y) => (y === j ? { ...x, value: v } : x))
                            ),
                          1024
                        )}
                        <label className="check">
                          <input
                            role="switch" type="checkbox"
                            checked={!!f.inline}
                            onChange={(ev) =>
                              update(
                                i,
                                'fields',
                                e.fields.map((x, y) =>
                                  y === j ? { ...x, inline: ev.target.checked } : x
                                )
                              )
                            }
                          />
                          Inline
                        </label>
                        <button
                          type="button"
                          className="danger"
                          onClick={() =>
                            update(
                              i,
                              'fields',
                              e.fields.filter((_, y) => y !== j)
                            )
                          }
                        >
                          Remove field
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="secondary"
                      disabled={(e.fields ?? []).length >= 25}
                      onClick={() =>
                        update(i, 'fields', [
                          ...(e.fields ?? []),
                          { name: 'Field', value: 'Value', inline: false }
                        ])
                      }
                    >
                      + Add field
                    </button>
                    <OptionalImage key={i+"image"} embed variables={variables} label="Embed image" value={e.image?.url} onChange={v=>update(i,'image',{url:v})}/>
                    {input(
                      'Footer',
                      e.footer?.text,
                      (v) => update(i, 'footer', { ...e.footer, text: v }),
                      2048
                    )}
                    <ImagePicker modal embed variables={variables} label="Footer icon" value={e.footer?.icon_url} onChange={v=>update(i,'footer',{...e.footer,icon_url:v})}/>
                    <label className="check">
                      <input
                        role="switch" type="checkbox"
                        checked={!!e.timestamp}
                        onChange={(ev) => update(i, 'timestamp', ev.target.checked)}
                      />
                      {' Add timestamp'}
                    </label>

                  </>
                )}
              </div>
            ))}
            {!native&&!global&&!managedControls&&<ActionRows interactive rows={msg.actionRows??((msg.buttons??[]).length?[{kind:'action',buttons:msg.buttons}]:[])} max={5} onChange={actionRows=>onChange({...msg,buttons:[],actionRows})}/>}
            {!native&&global&&<section className="nx-builder-card"><h3>Link buttons</h3><p>Add optional URL buttons beneath the message. Interactive command controls are managed by Nexus.</p>
            {(msg.buttons ?? []).map((b, i) => (
              <div className="inner" key={i}>
                {input(
                  'Label',
                  b.label,
                  (v) =>
                    onChange({
                      ...msg,
                      buttons: msg.buttons.map((r, j) => (j === i ? { ...r, label: v } : r))
                    }),
                  80
                )}
                {input('URL', b.url, (v) =>
                  onChange({
                    ...msg,
                    buttons: msg.buttons.map((r, j) => (j === i ? { ...r, url: v } : r))
                  })
                )}
                <button
                  type="button"
                  className="danger"
                  onClick={() =>
                    onChange({ ...msg, buttons: msg.buttons.filter((_, j) => j !== i) })
                  }
                >
                  Remove button
                </button>
              </div>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={(msg.buttons ?? []).length >= 5}
              onClick={() =>
                onChange({
                  ...msg,
                  buttons: [
                    ...(msg.buttons ?? []),
                    { label: 'Open link', url: 'https://example.com' }
                  ]
                })
              }
            >
              + Link button
            </button>
            </section>}
            {mentionSettings&&<AllowedMentions value={msg.allowedMentions} onChange={allowedMentions=>onChange({...msg,allowedMentions})} resources={resources}/>}
          </div>}
          {showPreview&&<div className="nx-inline-preview" aria-label="Live embed preview"><small className="muted">Sample message · preview only</small>
            <div className="discord">
              <div className="row">
                <img className="logo tiny" src="/nexus-logo.webp" alt=""/>
                <strong>Nexus</strong>
                <span className="badge">APP</span>
              </div>
              <p className="prewrap">{shownText(msg.content)}</p>
              {msg.imageId && (
                <img
                  alt="Attached image preview"
                  style={{ width: '100%', borderRadius: 8 }}
                  src={previewURL(msg.imageId)}
                />
              )}
              {native?<NativeComponentsPreview blocks={previewBlocks} shownText={shownText} previewURL={previewURL}/>:list.map((e, i) => (
                <div
                  className="discord-embed"
                  key={i}
                  style={{
                    borderColor:
                      typeof e.color === 'number'
                        ? '#' + e.color.toString(16).padStart(6, '0')
                        : (e.color ?? '#378BFF')
                  }}
                >
                  {previewURL(e.thumbnail?.url)&&<img className="nx-preview-thumbnail" src={previewURL(e.thumbnail.url)} alt="Thumbnail preview"/>}
                  {e.author?.name && <small className="embed-preview-attribution">{previewURL(e.author.icon_url)&&<img src={previewURL(e.author.icon_url)} alt="Author icon"/>}{shownText(e.author.name)}</small>}
                  {e.title&&<h4>{shownText(e.title)}</h4>}
                  {msg.layout === 'components' && e.divider && e.title && <hr className="embed-divider"/>}
                  <p className="prewrap">{shownText(e.description)}</p>
                  {(e.sections??[]).map((block,j)=><div key={j}>
                    {msg.layout==='components' && e.divider && <hr className="embed-divider"/>}
                    <div className={msg.layout==='components' && block.button?.position==='side'?'preview-side':''}>
                      <p className="prewrap">{shownText(block.text)}</p>
                      {block.button && <span className="chip">{shownText(block.button.label)} ↗</span>}
                    </div>
                  </div>)}
                  <div className="preview-fields">
                    {e.fields?.map((f, j) => (
                      <div key={j} className={f.inline ? 'inline' : ''}>
                        <b>{shownText(f.name)}</b>
                        <p>{shownText(f.value)}</p>
                      </div>
                    ))}
                  </div>
                  {generatedInside&&i===list.length-1?<img className="nx-preview-image" src={generatedCard} alt="Generated card preview"/>:previewURL(e.image?.url)&&<img className="nx-preview-image" src={previewURL(e.image.url)} alt="Embed image preview"/>}
                  {msg.layout === 'components' && e.divider && e.footer?.text && <hr className="embed-divider"/>}
                  {e.footer?.text && <small className="embed-preview-attribution">{previewURL(e.footer.icon_url)&&<img src={previewURL(e.footer.icon_url)} alt="Footer icon"/>}{shownText(e.footer.text)}</small>}
                  {e.timestamp && <small> · {new Date().toLocaleString()}</small>}
                </div>
              ))}
              {generatedCard&&!generatedReferenced&&!nativeInside&&(!(generatedInside&&list.length))&&(cardPlacement==='embed'||cardPlacement==='automatic'&&native&&msg.blocks.some(b=>b.kind==='container')?<div className="discord-embed"><img className="nx-preview-image" src={generatedCard} alt="Generated card preview"/></div>:<img className="nx-preview-image" src={generatedCard} alt="Generated card attachment"/>)}
              {msg.actionRows?.map((row,i)=><ActionRowPreview key={i} row={row} shownText={shownText}/>)}
              <div className="row">
                {msg.buttons?.map((b, i) => (
                  <span className="chip" key={i}>
                    {shownText(b.label)} ↗
                  </span>
                ))}
              </div>
            </div>
          </div>}
        </div>
      }
    </div>
  );
}
