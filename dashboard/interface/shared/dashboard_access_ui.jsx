import NxSelect from './nx_select.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import React, { useEffect, useState, useRef } from 'react';
import ResourcePicker from './role_picker_ui.jsx';

export default function DashboardAccessPage({ api, setDirty, singleCard=false }) {
  const edited=useRef(false);
  const [data, setData] = useState(null);
  const [rules, setRules] = useState([]);
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await api('/dashboard-access');
      if(!Array.isArray(result.rules)||!Array.isArray(result.roles)||!Array.isArray(result.administratorRoles)||!Array.isArray(result.managerScopes)||!Array.isArray(result.grantableScopes)){setData(null);throw Error('Incomplete dashboard permissions response. Please retry.');}
      setData(result);
      setRules(result.rules);
      setSelected(result.rules[0]?.roleId ?? '');
      edited.current=false;setDirty(false);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  usePageRefresh(()=>!busy&&!edited.current&&load());
  useEffect(() => { load(); }, [api]);
  const change = next => { setRules(next); edited.current=true;setDirty(true); setStatus(''); };
  const add = id => {
    if (!id) return;
    if (!rules.some(r => r.roleId === id)) change([...rules, { roleId: id, allow: [], deny: [] }]);
    setSelected(id);
  };
  const current = rules.find(r => r.roleId === selected);
  const mode = scope => current?.deny.includes(scope) ? 'deny' : current?.allow.includes(scope) ? 'allow' : 'inherit';
  const edit = (scope, value) => {
    change(rules.map(r => r.roleId !== selected ? r : {
      ...r, allow: [...r.allow.filter(s => s !== scope), ...(value === 'allow' ? [scope] : [])],
      deny: [...r.deny.filter(s => s !== scope), ...(value === 'deny' ? [scope] : [])]
    }));
  };
  const save = async () => {
    if (!confirm('Apply these dashboard permissions? Trusted role members may receive privileged access.')) return;
    setBusy(true); setError('');
    try {
      const result = await api('/dashboard-access', { method: 'PUT', body: { rules, revision: data.revision, confirm: true } });
      setData({ ...data, ...result });
      setRules(result.rules);
      edited.current=false;setDirty(false);
      setStatus('Dashboard access saved. Changes apply to the next API request.');
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };
  const content=<>
    {singleCard?<div className="nx-plain-heading"><Lucide name="shield-check" size={21}/><div><h2>Dashboard Access</h2><p>Choose which Discord roles may manage your Nexus workspace.</p></div></div>:<div className="pageheading">
      <div><span className="eyebrow">NEXUS · ACCESS CONTROL</span><h1>Dashboard Access</h1>
        <p>Choose which Discord roles may manage each NEXUS workspace.</p></div>
      
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
    {status && <p className="notice" role="status">{status}</p>}
    {!data ? <p className="muted">{busy ? 'Loading permissions…' : 'Unable to load permissions.'}</p> : <>
      <div className={singleCard?"nx-setting-section":"panel"}>
        <h3>Built-in access</h3>
        <p>Only the current server owner can manage Dashboard Access. Discord Administrators have access to ordinary modules, but never to owner-only areas.</p>
        <div className="chips">{data.administratorRoles.map(r => <span key={r.id} className="chip"><span className="role-swatch" style={{ background: r.color }} />{r.name} · Administrator</span>)}</div>
        <h3>Server managers</h3>
        <p>A member must hold all three: Manage Server, Manage Roles and Manage Channels. Standard community modules are available automatically; protected modules are not.</p>
        <details><summary>Default manager modules</summary><div className="chips">{data.managerScopes.map(s => <span className="chip" key={s}>{s}</span>)}</div></details>
      </div>
      <div className={singleCard?"nx-setting-section":"panel"}>
        <div className="spread"><h2>Role permissions</h2><span className="badge">{rules.length}/50 roles</span></div>
        <p>Use only trusted staff roles, never public or self-assignable roles. A role with any Allow permission can enter the dashboard even without the three management permissions. Deny overrides Allow across roles; Administrators are exempt from role rules, but not owner-only restrictions.</p>
        <ResourcePicker type="role" label="Add role" value="" onChange={add} resources={{ roles: data.roles.filter(r => !rules.some(x => x.roleId === r.id)) }} />
        <div className="chips">{rules.map(r => {
          const role = data.roles.find(x => x.id === r.roleId);
          return <button key={r.roleId} className={'secondary ' + (selected === r.roleId ? 'active' : '')} onClick={() => setSelected(r.roleId)}>
            <span className="role-swatch" style={{ background: role?.color ?? '#8494ac' }} />{role?.name ?? 'Deleted / unavailable role'}</button>;
        })}</div>
        {current && <div className="inner">
          <div className="spread"><h3>{data.roles.find(r => r.id === selected)?.name ?? 'Unavailable role'}</h3>
            <button className="danger" onClick={() => { if (confirm('Remove this dashboard role rule?')) { const next = rules.filter(r => r.roleId !== selected); change(next); setSelected(next[0]?.roleId ?? ''); } }}>Remove rule</button></div>
          <div className="row"><button className="secondary" onClick={() => change(rules.map(r => r.roleId === selected ? { ...r, allow: [...data.grantableScopes], deny: [] } : r))}>Allow all delegable modules</button>
            <button className="secondary" onClick={() => change(rules.map(r => r.roleId === selected ? { ...r, allow: [], deny: [] } : r))}>Reset to inherited</button></div>
          <input aria-label="Search permission" placeholder="Search modules…" value={query} onChange={e => setQuery(e.target.value)} />
          {data.grantableScopes.filter(s => s.toLowerCase().includes(query.toLowerCase())).map(s => <div className="spread access-rule" key={s}>
            <div><strong>{s}</strong>{data.managerScopes.includes(s) && <small className="muted"> · manager default</small>}</div>
            <NxSelect aria-label={s + ' access'} value={mode(s)} onChange={e => edit(s, e.target.value)}>
              <option value="inherit">Inherit</option><option value="allow">Allow</option><option value="deny">Deny</option>
            </NxSelect>
          </div>)}
        </div>}
        <p className="notice">Owner only (never grantable): Dashboard Access, Audit Logs, Anti-Nuke, quarantine, emergency lockdown, Backups & Restore, recovery and permits. Custom Profile remains Administrator-only.</p>
        <div className="row nx-access-actions"><button type="button" className="secondary" disabled={busy||!edited.current} onClick={()=>{setRules(structuredClone(data.rules));setSelected(data.rules[0]?.roleId??'');edited.current=false;setDirty(false);setStatus('Changes reset');}}>Reset permissions</button><button disabled={busy||!edited.current} onClick={save}>{busy ? 'Saving…' : 'Save permissions'}</button></div>
      </div>
    </>}
  </>;
  return singleCard?<section className="panel nx-unified-settings-card">{content}</section>:content;
}
