import React, { useEffect, useId, useRef, useState } from 'react';
import AnchoredPopover from './anchored_popover.jsx';
import {EmojiText} from './emoji_picker.jsx';

const icons = { 0: '#', 5: '◈', 2: '◖', 13: '◉', 4: '▱', 15: '▤', 10:'#',11:'#',12:'#' };

export default function ResourcePicker({
  type = 'role',
  value,
  onChange,
  resources = {},
  label = 'Resource',
  assignable = false,
  panelAssignable = false,
  sendable = false, compact = false, inherited = false
}) {
  const [query, setQuery] = useState(''),
    [open, setOpen] = useState(false),
    [members,setMembers]=useState([]),
    [loading,setLoading]=useState(false),
    [error,setError]=useState(''),
    [active,setActive]=useState(0),
    [retry,setRetry]=useState(0),
    trigger=useRef(null),
    wrap = useRef(null),
    id = useId();
  const multi = ['roles', 'channels', 'categories','log_channels','users','webhooks'].includes(type),
    roles = ['role', 'roles'].includes(type),
    emoji = type === 'emoji',
    users=type==='users',
    selected = multi ? (Array.isArray(value) ? value : []) : value ? [value] : [];
  const options = type==='webhooks'?(resources.webhooks??[]):users ? members : roles
    ? (resources.roles ?? [])
    : emoji
      ? (resources.emojis ?? [])
      : (resources.channels ?? []).filter((x) =>
          type === 'voice'
            ? [2, 13].includes(x.type)
            : ['category','categories'].includes(type)
              ? x.type === 4
              : type === 'forum'
                ? x.type === 15
                : type === 'log_destination'
                  ? [0,5].includes(x.type) && x.visible !== false && x.sendable !== false
                  : type === 'log_channels'
                  ? [0, 5, 2, 13, 15, 4, 10, 11, 12].includes(x.type)
                  : type === 'channels'
                    ? [0, 5, 2, 13, 15].includes(x.type)
                  : [0, 5].includes(x.type)
        );
  useEffect(()=>{
    if(!users||!open||query.trim().length<2||!resources.searchMembers){setLoading(false);setError('');return;}
    let current=true;setLoading(true);setError('');
    const timer=setTimeout(()=>resources.searchMembers(query.trim()).then(x=>{
      if(current)setMembers(last=>[...new Map([...last,...x.items].map(m=>[m.id,m])).values()].slice(-100));
    }).catch(e=>{if(current)setError(e.message);}).finally(()=>{if(current)setLoading(false);}),300);
    return()=>{current=false;clearTimeout(timer);};
  },[users,open,query,retry]);
  const byId = (x) => options.find((r) => r.id === x),
    category = (x) => resources.channels?.find((c) => c.id === x.parentId)?.name;
  const shown = options
    .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()) || x.username?.toLowerCase().includes(query.toLowerCase()) || x.id === query)
    .sort((a, b) =>
      roles
        ? b.position - a.position
        : (category(a) ?? '').localeCompare(category(b) ?? '') || a.name.localeCompare(b.name)
    );
  const blocked = x => roles ? (panelAssignable ? x.panelAssignable === false : assignable && x.assignable === false) : !emoji&&!users&&sendable&&(x.visible===false||x.sendable===false);
  const selectable=shown.filter(x=>!blocked(x)||selected.includes(x.id));
  const focused=selectable[Math.min(active,Math.max(0,selectable.length-1))];
  const choose = (x) => {
    if(blocked(byId(x)??{})&&!selected.includes(x))return;
    onChange(
      multi ? (selected.includes(x) ? selected.filter((y) => y !== x) : [...selected, x]) : x
    );
    if (!multi) {
      setOpen(false);
      trigger.current?.focus();
    }
    setQuery('');setActive(0);
  };
  const icon = (x) =>
    roles ? (
      <span
        className="role-swatch"
        style={{ color: x?.color && x.color !== '#000000' ? x.color : '#8494ac' }}>@</span>
    ) : users && x?.avatar ? <img className="emoji-thumb" src={x.avatar} alt="" /> : emoji && x ? (
      <img
        className="emoji-thumb"
        src={'https://cdn.discordapp.com/emojis/' + x.id + (x.animated?'.gif':'.webp')+'?size=32'}
        alt=""
      />
    ) : (
      <span className="resource-icon">{icons[x?.type] ?? '◇'}</span>
    );
  return (
    <div
      className={"resource-select"+(compact?" compact-resource":"")}
      ref={wrap}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();setOpen(false);trigger.current?.focus();
        }
      }}
    >
      <div className="resource-choice-card" data-open={open}>
        {selected.map(x=><span className={"resource-chip"+(inherited?" inherited-chip":"")} key={x}>
          <button className="resource-chip-name" type="button" onClick={()=>setOpen(v=>!v)} title={byId(x)?.name??x}>{icon(byId(x))}<span><EmojiText value={byId(x)?.name??'Missing '+x}/></span></button>
          {!inherited&&<button type="button" className="remove-chip" aria-label={'Remove '+(byId(x)?.name??x)} onClick={()=>onChange(multi?selected.filter(y=>y!==x):'')}>×</button>}
        </span>)}
        <button type="button" className="resource-trigger" ref={trigger} aria-haspopup="listbox" aria-label={label} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(x=>!x)}>
          {!selected.length?<span className="resource-trigger-value">{compact?'Set '+label.toLowerCase():'Choose '+label.toLowerCase()}</span>:multi?<span aria-hidden="true">+</span>:null}
          {(!multi||!selected.length)&&<span aria-hidden="true">{open?'⌃':'⌄'}</span>}
        </button>
      </div>
      {open && (
        <AnchoredPopover anchor={wrap} className="resource-menu" id={id} onDismiss={()=>setOpen(false)} autoFocus maxHeight={350}>
          <input
            autoFocus
            role="combobox" aria-expanded={true} aria-controls={id+'-options'} aria-autocomplete="list" aria-activedescendant={focused?id+'-'+focused.id:undefined}
            aria-label={'Search ' + label}
            placeholder={'Search ' + label.toLowerCase() + '…'}
            value={query}
            onChange={(e) => {setQuery(e.target.value);setActive(0);}}
            onKeyDown={e=>{if(['ArrowDown','ArrowUp'].includes(e.key)&&selectable.length){e.preventDefault();const next=(Math.min(active,selectable.length-1)+(e.key==='ArrowDown'?1:-1)+selectable.length)%selectable.length;setActive(next);document.getElementById(id+'-'+selectable[next].id)?.scrollIntoView?.({block:'nearest'});}else if(e.key==='Enter'&&focused){e.preventDefault();choose(focused.id);}}}
          />
          <div className="resource-options" role="listbox" id={id+'-options'} aria-label={label} aria-multiselectable={multi}>
            {users&&loading&&<p className="muted" role="status">Searching Discord…</p>}
            {users&&error&&<p role="alert">{error} <button type="button" className="link" onClick={()=>setRetry(x=>x+1)}>Retry</button></p>}
            {!shown.length && !loading && <p className="muted">{users&&query.trim().length<2?'Enter at least two characters or a Discord ID':!users&&!options.length?'No available resources. Use the sidebar refresh to retry.':'No matching resources'}</p>}
            {shown.map((x) => (
              <button
                className={'resource-option ' + (selected.includes(x.id) ? 'chosen' : '')+(focused?.id===x.id?' keyboard-active':'')}
                role="option" aria-selected={selected.includes(x.id)} id={id+'-'+x.id} disabled={blocked(x)&&!selected.includes(x.id)}
                type="button"
                key={x.id}
                onClick={() => choose(x.id)}
              >
                {icon(x)}
                <span className="resource-option-name">
                  <b><EmojiText value={x.name}/></b>
                  {blocked(x)&&<small>Unavailable: permissions or hierarchy</small>}
                </span>
                <span>{selected.includes(x.id) ? '✓' : blocked(x) ? 'Restricted' : '＋'}</span>
              </button>
            ))}
          </div>
        </AnchoredPopover>
      )}
    </div>
  );
}
