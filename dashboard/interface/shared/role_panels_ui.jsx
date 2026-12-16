import DurationInput from './duration_input.jsx';
import {OwnerDialog} from './owner_save_ui.jsx';
import NxSelect from './nx_select.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import React, { useEffect, useState, useRef } from 'react';
import ResourcePicker from './role_picker_ui.jsx';
import EmbedBuilder from './embed_builder_ui.jsx';
import { Field } from './form_renderer_ui.jsx';
import {
  rolePanelModes,
  rolePanelDescriptions,
  rolePanelInterfaces,
  panelCapacity,
  panelOptions, buttonOptionRows
} from '../../../bot/features/role_panel_rules.js';

const path = '/collections/role_panels';
const styles = {
  primary: 'Primary (blue)',
  secondary: 'Secondary (grey)',
  success: 'Success (green)',
  danger: 'Danger (red)'
};
const blankRole = () => ({
  name: '',
  label: '',
  roles: [],
  emoji: '',
  style: 'primary',
  description: '',action:'role',disableEmoji:false,notify:true,message:''
});

function newPanel() {
  return {
    name: '',
    enabled: true,
    mode: 'normal',
    interface: 'button',
    channel: '',
    options: [],
    role1: '',
    role2: '',
    extraRoles: [],
    requiredRole: '',allowedRoles: [],
    blacklistRoles: [],
    maxRoles: 2,
    temporaryMinutes: 0,
    removeOnToggle: true,
    message: {
      content: '',
      embeds: [
        {
          title: 'Choose your roles',
          description: 'Select the roles you would like.',
          color: 0x378bff
        }
      ]
    }
  };
}

function toDraft(data, resources) {
  return {
    ...newPanel(),
    ...structuredClone(data),
    options: panelOptions(data, resources.roles ?? []).map((entry) => ({
      ...blankRole(),
      ...entry,
      name: entry.name || entry.label,action:entry.action??(entry.roles.length>1?'multiple':'role')
    })),
    role1: '',
    role2: '',
    extraRoles: []
  };
}

function EmojiInput({ value, onChange, resources }) {
  const custom = (resources.emojis ?? []).some((emoji) => emoji.id === value);
  return (
    <div className="field">
      <span>Emoji Picker</span>
      <div className="row">
        <input
          aria-label="Unicode emoji"
          placeholder="Type or paste a Unicode emoji"
          value={custom ? '' : (value ?? '')}
          maxLength={100}
          onChange={(event) => onChange(event.target.value)}
        />
        <NxSelect
          aria-label="Quick emoji"
          value=""
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">Quick emoji…</option>
          {[
            '✅',
            '🎮',
            '🎨',
            '🎵',
            '📢',
            '⭐',
            '💬',
            '🔔',
            '❤️',
            '💙',
            '💚',
            '⚡',
            '🌍',
            '📚',
            '🏆',
            '👋'
          ].map((emoji) => (
            <option key={emoji} value={emoji}>
              {emoji}
            </option>
          ))}
        </NxSelect>
      </div>
      <ResourcePicker
        type="emoji"
        label="Server emoji"
        value={custom ? value : ''}
        onChange={onChange}
        resources={resources}
      />
    </div>
  );
}

function OptionDialog({entry,interfaceType,resources,onClose,onSave}){
 const [draft,setDraft]=useState(entry),[error,setError]=useState('');
 const change=v=>setDraft(o=>({...o,...v})),message=['message','ephemeral'].includes(draft.action),single=draft.action==='role';
 const roleResources={...resources,roles:(resources.roles??[]).filter(r=>draft.roles.includes(r.id)||(r.panelAssignable??r.assignable)===true)};
 const pick=roles=>{const name=resources.roles?.find(r=>r.id===roles[0])?.name;change({roles,...(!draft.label&&name?{label:name.slice(0,80),name}: {})})};
 return <OwnerDialog title="Configure option" onClose={onClose}>
 <p className="muted">Choose what happens when a member selects this option.</p>
 <EmojiInput value={draft.emoji} onChange={emoji=>change({emoji})} resources={resources}/>
 <label className="field">Label<input value={draft.label} maxLength={interfaceType==='button'?80:100} onChange={e=>change({label:e.target.value,name:e.target.value})}/></label>
 {interfaceType==='button'&&<><label className="field">Button row<NxSelect value={draft.row??0} onChange={e=>change({row:Number(e.target.value)})}>{[0,1,2,3,4].map(n=><option key={n} value={n}>Row {n+1}</option>)}</NxSelect><small>Up to 5 buttons per row.</small></label><b>Button colour</b><div className="nx-role-colours">{Object.entries(styles).map(([value,label])=><button type="button" key={value} className={'nx-role-color '+value} aria-pressed={draft.style===value} onClick={()=>change({style:value})}>{label.split(' ')[0]}</button>)}</div></>}
 {interfaceType!=='reaction'&&<label className="switchline"><span>Disable emoji</span><input type="checkbox" role="switch" checked={draft.disableEmoji} onChange={e=>change({disableEmoji:e.target.checked})}/><span className="switchvisual"/></label>}
 {interfaceType==='menu'&&<label className="field">Dropdown description<input value={draft.description} maxLength={100} onChange={e=>change({description:e.target.value})}/></label>}
 <div className="inner"><small>Preview</small><div><span className={'nx-role-color '+draft.style}>{!draft.disableEmoji&&draft.emoji} {draft.label||'Option'}</span></div></div>
 <label className="field">Action<NxSelect value={draft.action} onChange={e=>change({action:e.target.value,roles:[]})}><option value="role">Add a role</option><option value="multiple">Add multiple roles</option><option value="random">Add a random role</option><option value="message">Send a message</option><option value="ephemeral" disabled={interfaceType==='reaction'}>Send an ephemeral message</option></NxSelect><small>{interfaceType==='reaction'?'Private interaction replies require a button or dropdown.':'Ephemeral replies are only visible to the member.'}</small></label>
 {message?<label className="field">Message<textarea maxLength={2000} value={draft.message} onChange={e=>change({message:e.target.value})}/></label>:<ResourcePicker type={single?'role':'roles'} label={single?'Role to assign':'Roles to choose from (up to 5)'} panelAssignable resources={roleResources} value={single?draft.roles[0]??'':draft.roles} onChange={v=>pick(single?(v?[v]:[]):v)}/>}
 <label className="switchline"><span>Notify member</span><input type="checkbox" role="switch" checked={draft.notify} onChange={e=>change({notify:e.target.checked})}/><span className="switchvisual"/></label>
 {error&&<p className="error">{error}</p>}
 <div className="row"><button className="secondary" onClick={onClose}>Cancel</button><button onClick={()=>{if(!draft.label.trim()||interfaceType==='reaction'&&!draft.emoji||message&&!draft.message.trim()||!message&&(!draft.roles.length||draft.roles.length>5)){setError('Complete the label, action and required emoji or roles.');return;}onSave({...draft,name:draft.label});}}>Save option</button></div>
 </OwnerDialog>;
}

function status(row) {
  if (row.data.enabled === false) {
    return 'Disabled';
  }
  if (!row.deployment) {
    return 'Not published';
  }
  return row.deployment.revision === row.revision ? 'Published' : 'Saved — Discord sync required';
}

export default function RolePanelsPage({ api, resources, variables, setDirty }) {
  const [items, setItems] = useState([]);
  const [module, setModule] = useState(null);
  const [edit, setEdit] = useState(null);
  const [legacyEdit, setLegacyEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [optionEdit,setOptionEdit]=useState(null);

  async function load() {
    const [records, settings] = await Promise.all([api(path), api('/config/reaction_roles')]);
    setItems(records.items);
    setModule(settings);
    return records.items;
  }

  usePageRefresh(()=>!edit&&!legacyEdit&&load().catch(e=>setError(e.message)));
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [api]);

  useEffect(() => {
    setDirty(!!edit || !!legacyEdit);
    return () => setDirty(false);
  }, [!!edit, !!legacyEdit, setDirty]);

  function modify(changes) {
    setEdit((current) => ({ ...current, data: { ...current.data, ...changes } }));
  }

  function modifyRole(index, changes) {
    setEdit((current) => ({
      ...current,
      data: {
        ...current.data,
        options: current.data.options.map((entry, i) =>
          i === index ? { ...entry, ...changes } : entry
        )
      }
    }));
  }

  async function updateModule(enabled) {
    const result = await api('/config/reaction_roles', {
      method: 'PUT',
      body: { value: { ...module.value, enabled }, revision: module.revision }
    });
    setModule({ value: result.value, revision: result.revision });
  }

  async function run(action) {
    if(running.current)return;
    running.current=true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      running.current=false;
      setBusy(false);
    }
  }

  async function save() {
    const data = edit.data;
    if (!data.name.trim() || !data.channel || !data.options.length) {
      throw new Error('Enter a panel name, channel and at least one role entry');
    }
    if(data.interface==='button')buttonOptionRows(data.options);
    if (data.options.length > panelCapacity(data.interface)) {
      throw new Error('Remove entries to meet the Discord limit');
    }
    if (
      data.options.some(
        (o) => !o.name.trim() || !o.label.trim() || (!['message','ephemeral'].includes(o.action)&&!o.roles.length) || o.roles.length > 5
      )
    ) {
      throw new Error('Every option needs a label and valid action');
    }
    const saved = await api(path + (edit.id ? '/' + edit.id : ''), {
      method: edit.id ? 'PUT' : 'POST', feedback:false,
      body: { data, revision: edit.revision }
    });
    if (data.enabled && !saved.published) {
      setEdit(current=>({...current,id:saved.id,revision:saved.revision}));
      setError('Saved in database, but Discord sync failed: '+(saved.publishError??'Unknown sync error')+'. Retry Save changes.');
      await load().catch(()=>{});
      return;
    }
    setEdit(null);
    setNotice(data.enabled?'Saved and synced to Discord · Message '+saved.messageId:'Panel disabled; existing roles were not removed.');
    await load().catch(e=>setError('Saved, but list refresh failed: '+e.message));
  }

  const data = edit?.data;
  const capacity = data ? panelCapacity(data.interface) : 25;

  return (
    <div className="panel">
      <div className="spread">
        <div>
          <h2>Reaction Roles</h2>
          <p className="muted">Create and manage role panels in one place.</p>
        </div>
        <button
          disabled={busy || !!edit || !!legacyEdit || !module}
          onClick={() => setEdit({ data: newPanel() })}
        >
          + New panel
        </button>
      </div>
      {module && (
        <label className="switchline">
          <span>Reaction roles enabled (all panels)</span>
          <input
            role="switch" type="checkbox"
            checked={module.value.enabled}
            disabled={busy || !!edit || !!legacyEdit}
            onChange={(e) => run(() => updateModule(e.target.checked))}
          />
          <span className="switchvisual" />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!module && !error && <p>Loading role panels…</p>}
      {data ? (
        <div className="inner">
          <h2>{edit.id ? 'Edit panel' : 'New panel'}</h2>
          <label className="switchline"><span>Temporary role grants</span><input type="checkbox" role="switch" disabled={['binding','remove'].includes(data.mode)} checked={!!data.temporaryMinutes} onChange={e=>modify({temporaryMinutes:e.target.checked?60:0})}/><span className="switchvisual"/></label>
          {!!data.temporaryMinutes&&<DurationInput label="Assignment duration" value={data.temporaryMinutes} onChange={v=>modify({temporaryMinutes:v})} policy={{base:'m',units:['d','h'],min:60,max:43200}} description="Roles granted through this panel expire automatically."/>}
          <label className="field">
            Panel Name
            <input
              value={data.name}
              maxLength={100}
              onChange={(e) => modify({ name: e.target.value })}
            />
          </label>
          <div className="field">
            <span>Destination channel</span>
            <ResourcePicker
              type="channel"
              label="Text channel" sendable
              value={data.channel}
              onChange={(channel) => modify({ channel })}
              resources={resources}
            />
          </div>
          <label className="field">
            Reaction Role Type
            <NxSelect
              value={data.mode}
              onChange={(e) =>
                modify({
                  mode: e.target.value,
                  ...(['binding','remove'].includes(e.target.value) ? { temporaryMinutes: 0 } : {})
                })
              }
            >
              {Object.entries(rolePanelModes).filter(([k])=>['normal','add','remove','unique','binding'].includes(k)||k===data.mode).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NxSelect>
            <small>{rolePanelDescriptions[data.mode]}</small>
          </label>
          <section className="inner"><h3>Message</h3><p className="muted">Design the published message using embeds or native components. Role controls are built from the options below.</p>
          <EmbedBuilder managedControls value={data.message} onChange={message=>modify({message})} variables={variables} resources={resources}/></section>
          <section className="inner"><h3>Options</h3><label className="field">Interaction method
          <NxSelect value={data.interface} onChange={e=>modify({interface:e.target.value})}>{Object.entries(rolePanelInterfaces).map(([value,label])=><option key={value} value={value}>{label}</option>)}</NxSelect></label>
          {data.interface==='reaction'&&<small>Each option requires a unique emoji.</small>}
          {data.mode==='multi'&&<Field label="Maximum selected options" type="number" value={data.maxRoles} options={{min:1,max:capacity}} onChange={maxRoles=>modify({maxRoles})}/>}
          <div className="spread"><b>{data.options.length}/{capacity} configured</b><button disabled={data.options.length>=capacity} onClick={()=>setOptionEdit({index:-1,entry:{...blankRole(),row:Math.min(4,Math.floor(data.options.length/5))}})}>+ Add option</button></div>
          {data.options.map((entry,index)=><div key={index} className="nx-role-option-row"><div><span className={'nx-role-color '+entry.style}>{!entry.disableEmoji&&entry.emoji} {entry.label||'Option'}</span><small>{data.interface==='button'?'Row '+((entry.row??Math.floor(index/5))+1)+' · ':''}{entry.action==='random'?'Random role':entry.action==='message'?'Public message':entry.action==='ephemeral'?'Private reply':(entry.roles??[]).map(id=>'@'+(resources.roles?.find(r=>r.id===id)?.name??'Unknown role')).join(', ')}</small></div><div className="row"><button className="secondary" onClick={()=>setOptionEdit({index,entry:{...structuredClone(entry),row:entry.row??Math.floor(index/5)}})}>Edit</button><button className="secondary" disabled={data.options.length>=capacity} onClick={()=>setOptionEdit({index:-1,entry:{...structuredClone(entry),roles:[],emoji:''}})}>Duplicate</button><button className="danger" onClick={()=>modify({options:data.options.filter((_,i)=>i!==index)})}>Remove</button></div></div>)}
          </section>
          {optionEdit&&<OptionDialog key={optionEdit.index} entry={optionEdit.entry} interfaceType={data.interface} resources={resources} onClose={()=>setOptionEdit(null)} onSave={entry=>{if(optionEdit.index<0)modify({options:[...data.options,entry]});else modifyRole(optionEdit.index,entry);setOptionEdit(null)}}/>}
          <details className="inner">
            <summary>Access and availability</summary>
            <Field label="Allowed roles (any)" type="roles" value={data.allowedRoles??[]} resources={resources} onChange={allowedRoles=>modify({allowedRoles})}/>
            {data.requiredRole&&<Field
              label="Legacy required role"
              type="role"
              value={data.requiredRole}
              resources={resources}
              onChange={(requiredRole) => modify({ requiredRole })}
            />}
            <Field
              label="Denied roles"
              type="roles"
              value={data.blacklistRoles}
              resources={resources}
              onChange={(blacklistRoles) => modify({ blacklistRoles })}
            />
            {['multi','single','sticky'].includes(data.mode) && (
              <Field
                label="Allow self-removal"
                type="boolean"
                value={data.removeOnToggle}
                onChange={(removeOnToggle) => modify({ removeOnToggle })}
              />
            )}
            <Field
              label="Panel enabled"
              type="boolean"
              value={data.enabled}
              onChange={(enabled) => modify({ enabled })}
            />
          </details>
          <div className="row">
            <button disabled={busy || !module} onClick={() => run(save)}>
              {busy
                ? 'Saving…'
                : data.enabled
                  ? module?.value.enabled
                    ? 'Save changes'
                    : 'Save changes & enable'
                  : 'Save disabled panel'}
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (confirm('Discard panel edits?')) setEdit(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <input
            placeholder="Search panels"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {module && !items.length && (
            <p className="empty">No panels yet. Select New panel to create one.</p>
          )}
          {items
            .filter((row) => row.data.name.toLowerCase().includes(query.toLowerCase()))
            .map((row) => (
              <div key={row.id} className="inner">
                <div className="spread">
                  <div>
                    <b>{row.data.name}</b>
                    <small>
                      {rolePanelModes[row.data.mode] ?? 'Multiple'} ·{' '}
                      {rolePanelInterfaces[row.data.interface ?? 'button']} ·{' '}
                      {panelOptions(row.data).length} entries · {status(row)}
                    </small>
                  </div>
                  {row.deployment && <small>Message {row.deployment.message}</small>}
                </div>
                <div className="row">
                  <button
                    disabled={busy || !!legacyEdit}
                    onClick={() => setEdit({ ...row, data: toDraft(row.data, resources) })}
                  >
                    Edit Panel
                  </button>
                  {row.data.enabled !== false && !legacyEdit && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          if (!module.value.enabled) {
                            if (!confirm('Enable all reaction roles and publish this panel?'))
                              return;
                            await updateModule(true);
                          }
                          const result = await api('/role-panels/' + row.id + '/publish', {
                            method: 'POST',
                            body: { confirm: true }
                          });
                          setNotice('Published message ' + result.id);
                          await load();
                        })
                      }
                    >
                      {status(row) === 'Published'
                        ? 'Update published message'
                        : 'Retry Discord sync'}
                    </button>
                  )}
                  <button
                    className="secondary"
                    disabled={busy || !!legacyEdit}
                    onClick={() =>
                      setEdit({
                        data: { ...toDraft(row.data, resources), name: row.data.name + ' copy' }
                      })
                    }
                  >
                    Duplicate
                  </button>
                  <button
                    className="secondary"
                    disabled={busy || !!legacyEdit}
                    onClick={() =>
                      setEdit({
                        ...row,
                        data: {
                          ...toDraft(row.data, resources),
                          enabled: row.data.enabled === false
                        }
                      })
                    }
                  >
                    {row.data.enabled === false ? 'Enable' : 'Disable'}
                  </button>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm('Delete this panel? Previously assigned roles remain on members.')
                      ) {
                        run(async () => {
                          await api(path + '/' + row.id + '?revision=' + row.revision, {
                            method: 'DELETE'
                          });
                          await load();
                        });
                      }
                    }}
                  >
                    Delete Panel
                  </button>
                </div>
              </div>
            ))}
          {(module?.value.messageId || legacyEdit) && (
            <details className="inner">
              <summary>Existing legacy reaction mapping (preserved)</summary>
              <p>
                The original mapping remains active according to the module switch. New panels use
                the editor above.
              </p>
              {legacyEdit ? (
                <>
                  <label className="field">
                    Message ID
                    <input
                      value={legacyEdit.messageId}
                      maxLength={22}
                      onChange={(e) => setLegacyEdit({ ...legacyEdit, messageId: e.target.value })}
                    />
                  </label>
                  <Field
                    label="Channel"
                    type="channel"
                    value={legacyEdit.channel}
                    resources={resources}
                    onChange={(channel) => setLegacyEdit({ ...legacyEdit, channel })}
                  />
                  <Field
                    label="Role"
                    type="role"
                    value={legacyEdit.role}
                    resources={resources}
                    onChange={(role) => setLegacyEdit({ ...legacyEdit, role })}
                  />
                  <EmojiInput
                    value={legacyEdit.customEmoji || legacyEdit.emoji}
                    resources={resources}
                    onChange={(emoji) => {
                      const custom = resources.emojis?.some((item) => item.id === emoji);
                      setLegacyEdit({
                        ...legacyEdit,
                        customEmoji: custom ? emoji : '',
                        emoji: custom ? legacyEdit.emoji : emoji
                      });
                    }}
                  />
                  <div className="row">
                    <button
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const result = await api('/config/reaction_roles', {
                            method: 'PUT',
                            body: { value: legacyEdit, revision: module.revision }
                          });
                          setModule({ value: result.value, revision: result.revision });
                          setLegacyEdit(null);
                          setNotice('Existing reaction mapping saved.');
                        })
                      }
                    >
                      Save existing mapping
                    </button>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => {
                        if (confirm('Discard mapping edits?')) setLegacyEdit(null);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Message: {module.value.messageId} · Channel: {module.value.channel} · Role:{' '}
                    {module.value.role}
                  </p>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => setLegacyEdit({ ...module.value })}
                  >
                    Edit existing mapping
                  </button>
                </>
              )}
            </details>
          )}
        </>
      )}
    </div>
  );
}
