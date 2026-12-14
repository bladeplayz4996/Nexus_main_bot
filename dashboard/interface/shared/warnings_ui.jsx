import NxSelect from './nx_select.jsx';
import React, { useEffect, useState } from 'react';

export default function WarningPage({ api, catalog, ...props }) {
  const [rows, setRows] = useState([]),
    [presets, setPresets] = useState([]),
    [target, setTarget] = useState(''),
    [reason, setReason] = useState(''),
    [preset, setPreset] = useState(''),
    [points, setPoints] = useState(''),
    [page, setPage] = useState(0),
    [memberFilter, setMemberFilter] = useState(''),
    [status, setStatus] = useState(''),
    [query, setQuery] = useState('');
  const load = () =>
    api('/warnings?page=' + page + (memberFilter ? '&target=' + encodeURIComponent(memberFilter) : ''))
      .then((x) => setRows(x.items))
      .catch((e) => setStatus(e.message));
  useEffect(() => { load(); }, [api, page, memberFilter]);
  useEffect(() => { api('/collections/warning_presets').then(x => setPresets(x.items.filter(r => r.data.enabled !== false))).catch(e => setStatus(e.message)); }, [api]);
  const act = (r, action) => {
    let points;
    if (action === 'points') {
      points = Number(prompt('New warning points', r.points ?? 1));
      if (!points) {
        return;
      }
    }
    if (!confirm('Update warning #' + r.id + '?')) {
      return;
    }
    api('/warnings/' + r.id + '/' + action, { method: 'POST', body: { points, confirm: true } })
      .then(load)
      .catch((e) => setStatus(e.message));
  };
  return (
    <>
      <div className="panel">
        <h2>Issue a warning</h2>
        <p className="muted">Select a saved type or assign custom points. Server role hierarchy and moderator policy are enforced.</p>
        <label className="field">Member Discord ID<input value={target} onChange={e => setTarget(e.target.value)} placeholder="Member ID" /></label>
        <label className="field">Warning type<NxSelect value={preset} onChange={e => { setPreset(e.target.value); setPoints(''); }}>
          <option value="">Default / custom points</option>
          {presets.map(r => <option key={r.id} value={r.id}>{r.data.name} · {r.data.points} points</option>)}
        </NxSelect></label>
        {!preset && <label className="field">Custom points (optional)<input type="number" min="1" max="100" value={points} onChange={e => setPoints(e.target.value)} /></label>}
        <label className="field">Reason<textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={1000} /></label>
        <button type="button" disabled={!target || !reason.trim()} onClick={async () => {
          if (!confirm('Issue this warning to member ' + target + '?')) return;
          try {
            const out = await api('/warnings', { method: 'POST', body: { target, reason, ...(preset ? { preset } : points ? { points: Number(points) } : {}), confirm: true } });
            setStatus('Warning #' + out.id + ' recorded.'); setReason(''); setPoints(''); load();
          } catch (e) { setStatus(e.message); }
        }}>Issue warning</button>
      </div>
      <div className="panel">
        <h2>Warning history</h2>
        <div className="row">
          <input placeholder="Filter by member ID" value={memberFilter} onChange={e => { setMemberFilter(e.target.value); setPage(0); }} />
          <button className="secondary" disabled={!page} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span>Page {page+1}</span>
          <button className="secondary" disabled={rows.length < 100} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
        <input
          placeholder="Search target, reason or case"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {status && <p className="error">{status}</p>}
        {rows
          .filter((r) =>
            [r.target, r.reason, String(r.id)].some((s) =>
              s?.toLowerCase().includes(query.toLowerCase())
            )
          )
          .map((r) => (
            <div className="listrow" key={r.id}>
              <div>
                <b>
                  #{r.id} · {r.points ?? 1} points · {r.active ? 'Active' : 'Inactive'}
                </b>
                <small>
                  {r.target} · {r.reason}
                </small>
              </div>
              <button className="secondary" onClick={() => act(r, 'points')}>
                Edit points
              </button>
              {r.active && (
                <button className="danger" onClick={() => act(r, 'forgive')}>
                  Forgive
                </button>
              )}
            </div>
          ))}
      </div>
    </>
  );
}
