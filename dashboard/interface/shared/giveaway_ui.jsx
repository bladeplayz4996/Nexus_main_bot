import {usePageRefresh} from './page_refresh.jsx';
import React, { useState, useEffect } from 'react';
import { ConfigPage } from './workspace.jsx';
import { Field } from './form_renderer_ui.jsx';

const initial = {
  prize: '',
  description: '',
  channel: '',
  minutes: 60,
  winners: 1,
  requiredRoles: [],
  restrictedRoles: [],
  bonusRoles: [],
  bonusWeight: 2,
  minAccountAge: 0,
  minMembership: 0,
  minLevel: 0,
  minMessages: 0,
  winnerDM: false,
  entryLabel: 'Enter giveaway',
  emoji: '🎉',
  message: {
    content: '',
    embeds: [
      {
        title: '✦ Giveaway',
        description: '**{prize}**\nEnds {ends_at}',
        color: 0x378bff,
        footer: { text: 'NEXUS' }
      }
    ]
  },
  announcement: {
    content: '',
    embeds: [
      {
        title: '✦ Giveaway ended',
        description: '**{prize}**\nWinners: {winners}',
        color: 0x378bff,
        footer: { text: 'NEXUS' }
      }
    ]
  },
  start: ''
};

const fields = {
  prize: 'text',
  description: 'text',
  channel: 'channel',
  minutes: 'number',
  winners: 'number',
  requiredRoles: 'roles',
  restrictedRoles: 'roles',
  bonusRoles: 'roles',
  bonusWeight: 'number',
  minAccountAge: 'number',
  minMembership: 'number',
  minLevel: 'number',
  minMessages: 'number',
  winnerDM: 'boolean',
  entryLabel: 'text',
  emoji: 'emoji_text',
  message: 'message',
  announcement: 'message'
};

export default function GiveawayPage({ api, catalog, resources, variables, setDirty }) {
  const [items, setItems] = useState([]),
    [draft, setDraft] = useState(null),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  const load = () =>
    api('/giveaways')
      .then((x) => setItems(x.items))
      .catch((e) => setStatus(e.message));
  usePageRefresh(load);
  useEffect(() => { load(); }, []);
  const save = async () => {
    if (!confirm('Create this giveaway?')) {
      return;
    }
    setBusy(true);
    try {
      const { start, ...data } = draft;
      await api('/giveaways', {
        method: 'POST',
        body: {
          data: { ...data, ...(start ? { start: new Date(start).toISOString() } : {}) },
          confirm: true
        }
      });
      setDraft(null);
      setStatus('Giveaway scheduled');
      load();
    } catch (e) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <ConfigPage
        moduleKey="giveaways"
        spec={catalog.registry.giveaways}
        api={api}
        resources={resources}
        variables={variables}
        setDirty={setDirty}
      />
      <div className="panel">
        <div className="spread">
          <h2>Giveaway campaigns</h2>
          <button onClick={() => setDraft(structuredClone(initial))}>+ Create giveaway</button>
        </div>
        {status && <p>{status}</p>}
        {draft && (
          <div className="inner">
            {Object.entries(fields).map(([k, t]) => (
              <Field
                key={k}
                label={k==='minutes'?'Duration (minutes)':k==='minAccountAge'?'Minimum account age (days)':k==='minMembership'?'Minimum membership age (days)':k}
                type={t}
                options={k==='minutes'?{min:1,max:525600}:k==='minAccountAge'||k==='minMembership'?{min:0,max:3650}:{}}
                value={draft[k]}
                onChange={(v) => setDraft((x) => ({ ...x, [k]: v }))}
                resources={resources}
                variables={variables}
              />
            ))}
            <label className="field">
              Schedule start (blank = now)
              <input
                type="datetime-local"
                value={draft.start}
                onChange={(e) => setDraft((x) => ({ ...x, start: e.target.value }))}
              />
            </label>
            <p className="muted">
              Message requirement counts retained analytics history, when enabled. Bonus role
              members receive weighted entries.
            </p>
            <button disabled={busy} onClick={save}>
              Create
            </button>
            <button className="secondary" onClick={() => setDraft(null)}>
              Cancel
            </button>
          </div>
        )}
        
        {items.map((x) => {
          const d = x.data,
            state = d.status ?? (d.result ? 'ended' : 'active');
          return (
            <div key={x.id} className="listrow">
              <div>
                <b>{d.prize}</b>
                <small>
                  {state} · {d.entries?.length ?? 0} participants · {d.winners} winners
                </small>
                <small>{d.end ? new Date(d.end).toLocaleString() : ''}</small>
              </div>
              {(state === 'active'
                ? ['pause', 'end', 'cancel']
                : state === 'paused'
                  ? ['resume', 'end', 'cancel']
                  : state === 'scheduled'
                    ? ['cancel']
                    : state === 'ended'
                      ? ['reroll']
                      : []
              ).map((a) => (
                <button
                  key={a}
                  className="secondary"
                  onClick={() => {
                    if (confirm(a + ' this giveaway?')) {
                      api('/giveaways/' + x.id + '/' + a, {
                        method: 'POST',
                        body: { confirm: true }
                      })
                        .then(load)
                        .catch((e) => setStatus(e.message));
                    }
                  }}
                >
                  {a}
                </button>
              ))}
              <button
                className="secondary"
                onClick={() =>
                  setDraft({
                    ...structuredClone(initial),
                    ...Object.fromEntries(
                      Object.keys(fields)
                        .filter((k) => d[k] !== undefined && k !== 'message')
                        .map((k) => [k, d[k]])
                    ),
                    message: d.entryMessage ?? initial.message,
                    start: ''
                  })
                }
              >
                Duplicate
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
