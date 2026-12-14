import { displayLabel, deploymentStatus } from './dashboard_labels.js';
import React, { useState } from 'react';

export default function DataTable({ items = [] }) {
  const [query, setQuery] = useState('');
  if (!items.length) {
    return <div className="empty">No records yet.</div>;
  }
  const cols = [...new Set(items.flatMap((r) => Object.keys(r)))];
  const shown = items.filter((r) => JSON.stringify(r).toLowerCase().includes(query.toLowerCase()));
  return (
    <>
      <input
        aria-label="Search records"
        placeholder="Search records…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <small>
        {shown.length} / {items.length} displayed
      </small>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>{c === 'revision' ? 'Configuration version' : displayLabel(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.id ?? i}>
                {cols.map((c) => (
                  <td key={c}>
                    {r[c] == null
                      ? '—'
                      : typeof r[c] === 'object'
                        ? JSON.stringify(r[c])
                        : c === 'status' && r.module ? deploymentStatus(r[c]) : ['status','module','kind','event'].includes(c) ? displayLabel(r[c]) : String(r[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
