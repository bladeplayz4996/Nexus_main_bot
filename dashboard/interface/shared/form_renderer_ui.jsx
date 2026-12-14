import DurationInput from './duration_input.jsx';
import {durationPolicy} from '../../../shared/durations.js';
import NxSelect from './nx_select.jsx';
import {fieldHelp} from './setting_help.js';
import ImagePicker from './image_picker.jsx';
import { ColorPicker,CardPaintStudio } from './color_picker.jsx';
import VariableInput from './variable_input.jsx';
import { logGroups, logLabels, eventLabel } from '../../../shared/log_catalog.js';
import ActionEditor, { actionEvents } from './action_editor.jsx';
import { useLibrary } from './library_context.jsx';
import { displayLabel } from './dashboard_labels.js';
import React from 'react';
import EmbedBuilder from './embed_builder_ui.jsx';
import ResourcePicker from './role_picker_ui.jsx';

export function Field({ label, type, value, onChange, resources, variables, options = {} }) {
  const { images } = useLibrary();
  const helper=fieldHelp(label,type,options);
  const timing=type==='number'&&durationPolicy(label,options);
  if(timing)return <DurationInput label={label} value={value} onChange={onChange} policy={timing}/>;
  if(label==='Selected channels and categories')return <ResourcePicker type="log_channels" label={label} resources={resources} value={value} onChange={onChange}/>;
  if(label==='Message XP rate')return <label className="field">{label} · ×{value}<input type="range" min="0" max={options.choices.length-1} value={Math.max(0,options.choices.indexOf(value))} onChange={e=>onChange(options.choices[Number(e.target.value)])}/><small className="muted">×0.25 – ×3 · Multiplies base message experience.</small></label>;
  if(label==='Allowed voice channels'&&type==='channels')return <ResourcePicker type="channels" label={label} value={value} onChange={onChange} resources={{...resources,channels:(resources?.channels??[]).filter(c=>c.type===2)}}/>;
  if (type === 'text' && ['Restricted member IDs (comma separated)','Trusted member IDs (comma separated)','Quarantine whitelist'].includes(label)) {
    return <div className="field"><strong>{label==='Quarantine whitelist'?'Quarantine whitelist':label.startsWith('Trusted')?'Trusted members':'Restricted members'}</strong>
      <ResourcePicker type="users" label="Members" value={(value??'').split(',').map(x=>x.trim()).filter(Boolean)} onChange={ids=>onChange(ids.join(','))} resources={resources} />
      <small className="muted">Search by Discord username or exact ID.</small>
    </div>;
  }
  if(type==='text'&&['Strict words','Wildcard words'].includes(label))return <label className='field'>{label}<small className='muted'>{label==='Strict words'?'Whole words or phrases; comma or new line separated.':'Name fragments, even within longer names; comma or new line separated.'}</small><textarea value={value??''} maxLength={options.max} rows={4} onChange={e=>onChange(e.target.value)} placeholder={label==='Strict words'?'example, example phrase':'fragment, another fragment'}/></label>;
  if(type==='card_paint')return <CardPaintStudio value={value} onChange={onChange}/>;
  if ((type === 'text' || type === 'optional_text') && /HEX$/i.test(label)) {
    return <ColorPicker label={label} description={options.description} value={value} onChange={onChange} optional={type==='optional_text'}/>;
  }
  if (type === 'emoji_text') {
    return (
      <div className="field">
        <span>{label}</span>
        <div className="row">
          <input
            placeholder="Unicode emoji"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
          />
          <ResourcePicker
            label="Server emoji"
            type="emoji"
            value={value}
            onChange={onChange}
            resources={resources}
          />
        </div>
      </div>
    );
  }
  if(type==='perk_effect')return <label className="field">{label}<NxSelect value={value||'none'} onChange={e=>onChange(e.target.value)}>{['none','work','chat','voice'].map(x=><option key={x}>{x}</option>)}</NxSelect></label>;
  if(type==='log_destination')return <ResourcePicker type="channel" label={label+' (empty uses global channel)'} value={value} onChange={onChange} resources={resources} optional/>;
  if (type === 'shop_type') return <label className="field">{label}
    <NxSelect value={value || 'consumable'} onChange={e => onChange(e.target.value)}>
      <option value="consumable">Consumable item</option>
      <option value="one-time">One-time purchase</option>
      <option value="perk">Permanent perk</option>
      <option value="role">Discord role</option>
      <option value="collectible">Collectible</option>
    </NxSelect>
  </label>;
  if (type === 'log_event') {
    return <label className="field">{label}
      <NxSelect value={value || 'joins'} onChange={e => onChange(e.target.value)}>
        {Object.entries(logGroups).map(([group, events]) =>
          <optgroup key={group} label={logLabels[group]}>
            <option value={group}>All · {logLabels[group]}</option>
            {events.map(event => <option key={event} value={event}>{eventLabel(event)}</option>)}
          </optgroup>
        )}
      </NxSelect>
    </label>;
  }
  if (type === 'feed_platform') {
    return <label className="field">{label}
      <NxSelect value={value || 'youtube'} onChange={e => onChange(e.target.value)}>
        {['youtube', 'twitch', 'reddit', 'rss', 'artist'].map(x => <option key={x} value={x}>{displayLabel(x)}</option>)}
      </NxSelect>
    </label>;
  }
  if (['warning_action', 'honeypot_action'].includes(type)) {
    return (
      <label className="field">
        {label}
        <NxSelect
          value={value || (type === 'warning_action' ? 'timeout' : 'alert')}
          onChange={(e) => onChange(e.target.value)}
        >
          {(type === 'warning_action'
            ? ['timeout', 'kick', 'ban', 'role', 'role_remove', 'notify']
            : ['alert', 'warn', 'timeout', 'kick', 'ban']
          ).map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      </label>
    );
  }
  if (type === 'role_options') {
    const a = Array.isArray(value) ? value : [],
      update = (i, v) => onChange(a.map((x, j) => (j === i ? { ...x, ...v } : x)));
    return (
      <div className="field">
        <h3>Role options</h3>
        <p className="muted">
          Each entry may assign up to five unprivileged roles. Leave empty to use legacy role
          fields.
        </p>
        {a.map((x, i) => (
          <div className="inner" key={i}>
            <input
              placeholder="Label"
              value={x.label}
              onChange={(e) => update(i, { label: e.target.value })}
            />
            <input
              placeholder="Description"
              value={x.description}
              onChange={(e) => update(i, { description: e.target.value })}
            />
            <div className="row">
              <input
                placeholder="Unicode emoji"
                value={x.emoji}
                onChange={(e) => update(i, { emoji: e.target.value })}
              />
              <ResourcePicker
                type="emoji"
                value={x.emoji}
                onChange={(v) => update(i, { emoji: v })}
                resources={resources}
              />
            </div>
            <NxSelect value={x.style} onChange={(e) => update(i, { style: e.target.value })}>
              {['primary', 'secondary', 'success', 'danger'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </NxSelect>
            <ResourcePicker
              type="roles"
              value={x.roles}
              onChange={(v) => update(i, { roles: v })}
              resources={resources}
            />
            <button className="danger" onClick={() => onChange(a.filter((_, j) => i !== j))}>
              Remove option
            </button>
          </div>
        ))}
        <button
          disabled={a.length >= 25}
          onClick={() =>
            onChange([...a, { label: '', description: '', emoji: '', style: 'primary', roles: [] }])
          }
        >
          + Add role option
        </button>
      </div>
    );
  }
  if (type === 'role_interface') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'button'} onChange={(e) => onChange(e.target.value)}>
          {['button', 'menu', 'reaction'].map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      </label>
    );
  }
  if (type === 'ticket_questions') {
    const a = Array.isArray(value) ? value : [];
    return (
      <div className="field">
        <b>Additional questions</b>
        {a.map((q, i) => (
          <div className="row" key={i}>
            <input
              maxLength={45}
              placeholder="Question label"
              value={q.label}
              onChange={(e) =>
                onChange(a.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
              }
            />
            <label>
              <input
                type="checkbox"
                checked={q.required}
                onChange={(e) =>
                  onChange(a.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))
                }
              />
              {' Required'}
            </label>
            <button
              type="button"
              className="danger"
              onClick={() => onChange(a.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          disabled={a.length >= 4}
          onClick={() => onChange([...a, { label: '', required: true }])}
        >
          + Question
        </button>
      </div>
    );
  }
  if (type === 'button_style') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'primary'} onChange={(e) => onChange(e.target.value)}>
          {['primary', 'secondary', 'success', 'danger'].map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      </label>
    );
  }
  if (type === 'staff_role') {
    type = 'role';
  }
  if (type === 'staff_roles') {
    type = 'roles';
  }
  if (type === 'action_steps') {
    return (
      <ActionEditor value={value} onChange={onChange} resources={resources} variables={variables} />
    );
  }
  if (type === 'action_event') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'join'} onChange={(e) => onChange(e.target.value)}>
          {actionEvents.map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      </label>
    );
  }
  if (type === 'image') return <ImagePicker label={label} value={value} onChange={onChange} category={/avatar/i.test(label)?'avatar':/banner/i.test(label)?'banner':'background'}/>;
  if (type === 'delivery_mode') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'bot'} onChange={(e) => onChange(e.target.value)}>
          <option value="bot">Nexus bot</option>
          <option value="webhook">Bot webhook</option>
          <option value="custom_webhook">Custom webhook</option>
        </NxSelect>
      </label>
    );
  }
  if (type === 'counter_metric') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'members'} onChange={(e) => onChange(e.target.value)}>
          {['members', 'humans', 'bots', 'online', 'role', 'boosts', 'channels', 'roles'].map(
            (x) => (
              <option key={x} value={x}>{displayLabel(x)}</option>
            )
          )}
        </NxSelect>
      </label>
    );
  }
  if (type === 'panel_mode') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'multi'} onChange={(e) => onChange(e.target.value)}>
          <option>single</option>
          <option>multi</option>
        </NxSelect>
      </label>
    );
  }
  if (type === 'panel_interface') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'button'} onChange={(e) => onChange(e.target.value)}>
          <option>button</option>
          <option>menu</option>
        </NxSelect>
      </label>
    );
  }
  if (['guard_action', 'recurrence'].includes(type)) {
    return (
      <label className="field">
        {label}
        <NxSelect
          value={value || (type === 'recurrence' ? 'once' : 'alert')}
          onChange={(e) => onChange(e.target.value)}
        >
          {(type === 'recurrence'
            ? ['once', 'daily', 'weekly', 'monthly']
            : ['alert', 'delete', 'timeout']
          ).map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      </label>
    );
  }
  if (type === 'match') {
    return (
      <label className="field">
        {label}
        <NxSelect value={value || 'contains'} onChange={(e) => onChange(e.target.value)}>
          {['exact', 'contains', 'starts', 'ends', 'wildcard', 'regex'].map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      </label>
    );
  }
  if (['optional_channel', 'optional_role', 'optional_voice', 'optional_category'].includes(type)) {
    type = type.slice(9);
  }
  if (type === 'message') {
    return (
      <div className="field">
        <strong>{label}</strong>
        <small className="muted">{options.description || "Customize the message that Nexus sends for this feature. Use the available variables to include server and member details."}</small>
        <EmbedBuilder
          value={value}
          onChange={onChange}
          resources={resources}
          variables={variables}
        />
      </div>
    );
  }
  if (type === 'boolean') {
    return (
      <label className="switchline">
        <span>{label}<small className="muted field-help">{helper}</small></span>
        <input role="switch" type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        <span className="switchvisual" />
      </label>
    );
  }
  return (
    <div className="field">
      <span>{label}</span>
      <small className="muted">{helper}</small>
      {['channel', 'log_destination', 'voice', 'category', 'role', 'roles', 'channels', 'log_channels', 'forum', 'emoji'].includes(
        type
      ) ? (
        <ResourcePicker
          label={label}
          type={type}
          sendable={type==='log_destination'||(type==='channel'&&/destination|announcement channel|log channel/i.test(label))}
          assignable={type==='role'&&/reward role|quarantine role|verified role|main user role|bot role|automatic role/i.test(label)}
          value={value}
          onChange={onChange}
          resources={resources}
        />
      ) : type === 'select' ? (
        <NxSelect aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.choices.map((x) => (
            <option key={x} value={x}>{displayLabel(x)}</option>
          ))}
        </NxSelect>
      ) : ['text', 'optional_text'].includes(type) ? (
        <VariableInput aria-label={label} placeholder={options.placeholder || (typeof options.default==='string'&&options.default?options.default:'Enter '+label.toLowerCase())} value={value ?? ''} maxLength={options.max} resources={resources} emoji={/about me|bio|message|description|title|subtitle|welcome|goodbye|reason|footer/i.test(label)&&!/url|link|id$/i.test(label)} variables={/card title|subtitle|legacy title|nickname template|ticketname|ticket name|thread name|voice name|room name|channel name|name template|name format/i.test(label) ? variables : []} onValueChange={onChange} />
      ) : (
        <input
          aria-label={label}
          type={type === 'number' ? 'number' : type === 'date' ? 'datetime-local' : 'text'}
          value={value ?? ''}
          min={options.min}
          max={options.max}
          maxLength={type === 'text' ? options.max : undefined}
          onChange={(e) =>
            onChange(
              type === 'number'
                ? e.target.value === ''
                  ? null
                  : Number(e.target.value)
                : e.target.value
            )
          }
        />
      )}
    </div>
  );
}
