import React, { useState } from 'react';

export default function CaseMaterial({ api, guildId }) {
  const [id, setId] = useState(''),
    [items, setItems] = useState([]),
    [status, setStatus] = useState('');
  const load = () =>
    api('/cases/' + id + '/material')
      .then((x) => {
        setItems(x.items);
        setStatus(x.items.length ? '' : 'No material for this case.');
      })
      .catch((e) => setStatus(e.message));
  return (
    <section className="panel">
      <h2>Private case material</h2>
      <label className="field">
        Case ID
        <input type="number" min="1" value={id} onChange={(e) => setId(e.target.value)} />
      </label>
      <button disabled={!id} onClick={load}>
        Load amendments and evidence
      </button>
      <p aria-live="polite">{status}</p>
      {items.map((x) => (
        <div className="inner" key={x.id}>
          <b>
            {x.kind} · {x.actor}
          </b>
          <p>{x.note ?? x.name}</p>
          {x.kind === 'evidence' && (
            <a
              className="button secondary"
              href={'/api/v1/guilds/' + guildId + '/evidence/' + x.id}
            >
              Download attachment
            </a>
          )}
        </div>
      ))}
    </section>
  );
}
