import DurationInput from './duration_input.jsx';
import NxSelect from './nx_select.jsx';
import OwnerSaveCard from './owner_save_ui.jsx';
import VariableInput from './variable_input.jsx';
import React, { useEffect, useState } from 'react';

export default function PresencePage({ request, onDirty }) {
  const [row, setRow] = useState(null),
    [draft, setDraft] = useState(null),
    [error, setError] = useState(''),[busy,setBusy]=useState(false);
  const load = () =>
    request('/api/v1/presence')
      .then((r) => {
        setRow(r);
        setDraft(r.value);
        setError('');
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);
  useEffect(()=>{onDirty?.(!!row&&JSON.stringify(row.value)!==JSON.stringify(draft))},[row,draft,onDirty]);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  return (
    <section className="panel">
      <h2>Global bot presence · owner only</h2>
      <p>
        Discord gateway presence is global to this bot account, not a server-specific profile. Changes affect all connected servers. Supported variables: {'{server_count}'}
        {' and '}
        {'{user_count}'}.
      </p>
      {error && (
        <p className="notice" role="status">
          {error}
        </p>
      )}
      {draft && (
        <>
          <label className="field">
            Status
            <NxSelect value={draft.status} onChange={(e) => set('status', e.target.value)}>
              {['online', 'idle', 'dnd', 'invisible'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </NxSelect>
          </label>
          <label className="field">
            Activity
            <NxSelect value={draft.activity} onChange={(e) => set('activity', e.target.value)}>
              {['Playing', 'Watching', 'Listening', 'Competing'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </NxSelect>
          </label>
          <label className="field">
            Rotating messages (one per line)
            <VariableInput multiline rows={4} variables={['server_count', 'user_count']}
              value={draft.messages.join('\n')} onValueChange={v => set('messages', v.split('\n'))} />
          </label>
          <DurationInput label="Rotation interval" value={draft.interval} onChange={v=>set('interval',v)} policy={{base:'s',units:['m','s'],min:60,max:3600}}/>
          {row?.dispatch?.at&&<small>Last gateway dispatch: {row.dispatch.status} · {new Date(row.dispatch.at).toLocaleString()}</small>}
          <OwnerSaveCard request={request} kind="presence" path="/api/v1/presence" value={draft} saved={row.value} revision={row.revision} onChange={setDraft} onSaved={r=>{setRow(r);setDraft(r.value)}}/>
        </>
      )}
    </section>
  );
}
