import NxSelect from './nx_select.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import React, { useEffect, useState } from 'react';

export default function TicketQueue({ api }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState('');
  const [action, setAction] = useState('close');
  const [input, setInput] = useState('');
  const load = () => api('/tickets').then(r => setItems(r.items)).catch(e => setError(e.message));
  usePageRefresh(load);
  useEffect(() => { load(); }, []);
  const row = items.find(x => x.id === selected);
  const actions = row?.panel ? (row.status === 'closed' ? ['reopen'] : ['claim','unclaim','transfer','rename','lock','unlock','priority','add','remove','transcript','close','resolve']) : ['close'];
  useEffect(() => { setAction(actions[0]); setInput(''); }, [selected, row?.status]);
  async function execute() {
    if (!row || !actions.includes(action) || !window.confirm('Apply ' + action + ' to this ticket?')) return;
    setBusy(true); setError('');
    try {
      const result = await api('/tickets/' + row.id + '/action', { method: 'POST', body: { confirm: true, action, input: {user: input, name: input, priority: input,reason: input} } });
      for (const f of result.files ?? []) {
        const a = document.createElement('a');
        const bytes = Uint8Array.from(atob(f.base64), c => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], {type: 'application/octet-stream'}));
        a.href = url; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setError(result.message ?? 'Transcript downloaded');
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <section className="panel">
    <div className="spread"><h2>◈ Support queue</h2></div>
    <p>Manage support tickets directly from the dashboard. No ticket slash commands needed.</p>
    <label className="field">Ticket<NxSelect value={selected} onChange={e => setSelected(e.target.value)}>
      <option value="">Select a ticket</option>
      {items.map(x => <option key={x.id} value={x.id}>{(x.status ?? 'legacy open') + ' · ' + (x.channel ?? x.data?.channel ?? x.id)}</option>)}
    </NxSelect></label>
    {row && <>
      <p>Opener: {row.opener ?? row.id} · Priority: {row.priority ?? row.data?.priority ?? 'normal'} · Claimed by: {row.claimedBy ?? 'Unclaimed'}</p>
      <label className="field">Action<NxSelect value={action} onChange={e => {setAction(e.target.value);setInput('');}}>{actions.map(x => <option key={x}>{x}</option>)}</NxSelect></label>
      {['transfer','add','remove','rename'].includes(action) && <label className="field">{action === 'rename' ? 'Channel name' : 'Discord member ID'}<input value={input} onChange={e => setInput(e.target.value)}/></label>}
      {['close','resolve'].includes(action)&&<label className="field">Closure reason (optional)<small className="muted">Recorded in the final ticket message and history.</small><textarea maxLength={1000} value={input} onChange={e=>setInput(e.target.value)}/></label>}
      {action === 'priority' && <label className="field">Priority<NxSelect value={input} onChange={e => setInput(e.target.value)}><option value="">Select</option>{['low','normal','high','urgent'].map(x => <option key={x}>{x}</option>)}</NxSelect></label>}
      <button disabled={busy} onClick={execute}>{busy ? 'Working…' : 'Apply action'}</button>
    </>}
    {error && <p className="notice">{error}</p>}
  </section>;
}
