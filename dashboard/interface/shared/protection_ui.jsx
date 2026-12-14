import {RaidWorkspace,AntiNukeWorkspace,LockdownWorkspace} from './security_response_ui.jsx';
import SecurityGeneral from './security_general_ui.jsx';
import InviteTrackerWorkspace from './invite_tracker_ui.jsx';
import WarningPanels from './warning_panels_ui.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import React, { useEffect, useState } from 'react';
import { canAccessPage } from '../../../shared/dashboard_access.js';
import {
  ConfigPage,
  CollectionPage,
  TablePage,
  QuarantinePage,
  ReviewPage,
} from './workspace.jsx';
import DataTable from './data_table_ui.jsx';
import WarningPage from './warnings_ui.jsx';

function WorkspaceTabs({ title, category = "Moderation", description, sections, setDirty }) {
  const [active, setActive] = useState(null);
  const [dirty, setLocalDirty] = useState(false);
  const change = (value) => {
    setLocalDirty(value);
    setDirty(value);
  };
  return (
    <>
      {!active&&<div className="pageheading">
        <div>
          <span className="eyebrow">NEXUS · {category.toUpperCase()}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>}
      {!active&&<div className="announcement-grid">
        {sections.map(([label])=><section className="panel announcement-card" key={label}><h3>{label}</h3><button type="button" className="secondary" aria-label={label} onClick={()=>{setActive(label);change(false);}}>Open settings →</button></section>)}
      </div>}
      <div key={active}>{active&&<><button className="secondary" onClick={()=>{if(!dirty||confirm('Discard unsaved edits?')){setActive(null);change(false);}}}>← All sections</button>{sections.find(s=>s[0]===active)?.[1](change)}</>}</div>
    </>
  );
}

export function ModerationPage({ catalog, ...props }) {
  const conf = (key) => (dirty) => (
    <ConfigPage moduleKey={key} spec={catalog.registry[key]} {...props} setDirty={dirty} />
  );
  return <WorkspaceTabs title="Moderation" description="Manage moderation policies, punishment rules and channel maintenance."
    setDirty={props.setDirty} sections={[
      ['General settings', conf('moderation_plus')],
      ['Punishment policy', conf('mod_policy')],
      ['Auto purge', conf('auto_delete')],
      ['Slowmode', conf('slowmode')],
    ].filter(([label]) => label !== 'Auto purge' || catalog.registry.auto_delete)} />;
}

export function WarningsWorkspace(props) {
  return <WarningPanels {...props}/>;
}

function HeatHistory({ api }) {
  const [report, setReport] = useState(null),
    [error, setError] = useState('');
  const load = () =>
    api('/heat')
      .then((x) => {
        setReport(x);
        setError('');
      })
      .catch((e) => setError(e.message));
  usePageRefresh(()=>load());
  useEffect(() => {
    load();
  }, [api]);
  return (
    <div className="panel">
      <div className="spread">
        <h2>Live heat and recent incidents</h2>
        
      </div>
      {error && <p className="error">{error}</p>}
      {report && (
        <>
          <p className="notice">
            Threshold: {report.threshold}%. The displayed heat is cooled to current time. One
            threshold crossing creates one warning; warning threshold rules then apply.
          </p>
          <DataTable items={report.items} />
          <h3>Recent heat events</h3>
          <DataTable
            items={report.events.map((x) => ({
              member: x.user_id,
              factors: x.factors.map((f) => f.kind + ' +' + f.weight + '%').join(', '),
              gain: x.gain + '%',
              remaining: x.heat.toFixed(1) + '%',
              warning: x.caseId ?? '—',
              time: x.createdAt,
            }))}
          />
        </>
      )}
    </div>
  );
}

// Presentation-only split. Both anti-raid views edit their portion of the
// same revisioned configuration; the shared enable switch is intentionally shared.
export function ProtectionPage({ catalog, page, ...props }) {
  if (!canAccessPage(props.access, page)) return <p className="notice">You do not have access to this security workspace.</p>;
  const conf = (key) => (dirty) => (
    <ConfigPage moduleKey={key} spec={catalog.registry[key]} {...props} setDirty={dirty} />
  );
  const list = (key) => (dirty) => (
    <CollectionPage kind={key} schema={catalog.collections[key]} {...props} setDirty={dirty} />
  );
  const direct = (key, description, fieldKeys = null) => (
    <ConfigPage key={page} moduleKey={key} spec={{...catalog.registry[key],description}} {...props}
      headingCategory="Security" headingTitle={page} fieldKeys={fieldKeys}/>
  );
  if(page==='Security General')return <SecurityGeneral catalog={catalog} {...props}/>;
  if(page==='Raid Protection')return <RaidWorkspace catalog={catalog} {...props}/>;
  if(page==='Anti-Nuke')return <AntiNukeWorkspace catalog={catalog} {...props}/>;
  if(page==='Lockdown')return <LockdownWorkspace {...props}/>;
  if(page==='Join Gate')return direct('join_gate','Screen accounts against seven independent rules. Log keeps access withheld pending moderator review; timeout also requires approval.');
  if(page==='Verification')return direct('verification','Nexus sends a CAPTCHA by DM. Members receive the main role only after the required checks and Discord screening.',Object.keys(catalog.registry.verification.fields).filter(k=>!['role','pendingRole','minAge','challengeMinutes','challenge','message'].includes(k)));
  const groups = {
    'Auto Mod': {
      description:'Configure automated message moderation, heat detection and custom content rules.',
      sections:[
        ['Heat system',conf('heat_system')],
        ['Heat activity',() => <HeatHistory api={props.api}/>],
        ['Content filters',conf('automod')],
        ['Adaptive protection',conf('advanced_guard')],
        ['Custom protection settings',conf('custom_guard')],
        ['Custom rules',list('guard_rules')],
      ],
    },
    Honeypot:{
      description:'Configure trap channels and monitor prohibited activity.',
      sections:[['Honeypot settings',conf('honeypot')],['Honeypot traps',list('honeypots')]],
    },


  };
  const group = groups[page];
  return group ? <WorkspaceTabs title={page} category={page === 'Auto Mod' ? 'Moderation' : 'Security'}
    description={group.description} sections={group.sections} setDirty={props.setDirty}/> : null;
}

function InviteOverview({ api }) {
  const [report, setReport] = useState(null),
    [error, setError] = useState(''),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(0),
    [member, setMember] = useState(''),
    [memberDraft, setMemberDraft] = useState('');
  const load = (refresh = false) =>
    api(
      refresh
        ? '/invites/refresh'
        : '/invites?page=' + page + (member ? '&member=' + encodeURIComponent(member) : ''),
      refresh ? { method: 'POST', body: { confirm: true } } : {},
    )
      .then((x) => {
        setReport(x);
        setError(x.error || '');
      })
      .catch((e) => setError(e.message));
  usePageRefresh(()=>load());
  useEffect(() => {
    load();
  }, [api, page, member]);
  return (
    <div className="panel">
      <div className="spread">
        <h2>Invite activity</h2>
        
        <button
          className="secondary"
          onClick={() => {
            setPage(0);
            setMember('');
            setMemberDraft('');
            load(true);
          }}
        >
          Reset Discord invite baseline
        </button>
      </div>
      <p className="notice">
        Attribution is based on observable invite-use changes. Discord does not expose
        WhatsApp/email referrers, exact alternate-account identity or voluntary leave reasons.
        Source labels are assigned by staff. Ambiguous joins remain unknown. Kick/ban attribution
        requires a matching audit event and View Audit Log.
      </p>
      {error && <p className="error">{error}</p>}
      {report && (
        <>
          <p>
            Tracking baseline: {report.status} · {report.capturedAt ?? 'Not captured'}
          </p>
          <h3>Join / departure totals by source</h3>
          <DataTable
            items={report.totals.map((t) => ({
              type: t._id ?? 'unknown',
              joins: t.joins,
              departures: t.departures,
            }))}
          />
          <h3>Inviter rankings (retained, observed history)</h3>
          <DataTable items={report.stats} />
          <h3>Observed invite codes</h3>
          <DataTable items={report.codes} />
          <h3>Join and departure history</h3>
          <div className="row">
            <input
              placeholder="Find member or inviter Discord ID"
              value={memberDraft}
              onChange={(e) => setMemberDraft(e.target.value)}
            />
            <button
              className="secondary"
              disabled={!!memberDraft && !/^\d{17,22}$/.test(memberDraft)}
              onClick={() => {
                setPage(0);
                setMember(memberDraft);
              }}
            >
              Filter history
            </button>
            <button
              className="secondary"
              disabled={!page}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </button>
            <span>Page {page + 1}</span>
            <button
              className="secondary"
              disabled={!report.hasMore}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
          <input
            placeholder="Search member ID, inviter, code or label"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <DataTable
            items={report.history
              .filter((r) =>
                [r.user_id, r.inviter, r.code, r.label, r.distributionLabel].some((v) =>
                  String(v ?? '')
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                ),
              )
              .map((r) => ({
                member: r.user_id,
                inviter: r.inviter ?? 'Unknown',
                type: r.type,
                code: r.code ?? '—',
                label: r.distributionLabel ?? '—',
                suspicious: !!r.suspicious,
                rejoin: !!r.rejoin,
                joined: r.joinedAt ?? 'Unknown',
                left: r.leftAt ?? 'Not observed',
                departure: r.departure ?? '—',
              }))}
          />
        </>
      )}
    </div>
  );
}

export function InviteTrackerPage(props) {return <InviteTrackerWorkspace {...props}/>;}
