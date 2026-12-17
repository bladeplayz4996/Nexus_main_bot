import NxSelect from './nx_select.jsx';
import {cardFonts} from "../../../shared/card_fonts.js";
import {FloatingSaveBar,savedFeedback} from './save_feedback.jsx';
import ModuleHeading from './module_heading.jsx';
import ServerRankEditor from './server_rank_editor.jsx';
import MemberImageEditor from './member_image_editor.jsx';
import {Lucide} from '../design/lucide_subset.jsx';
import BackupDesignPage from './backup_design_ui.jsx';
import {usePageRefresh} from './page_refresh.jsx';
import { NameColorStudio } from './color_picker.jsx';
import { nameFonts,nameEffects } from '../../../shared/profile_styles.js';
import { twoColors } from '../../../shared/profile_styles.js';
import { NameStylePicker } from './name_style_picker.jsx';
import { designCards, cardHelp, fieldIssue } from './design_layout.js';
import { displayLabel, deploymentStatus } from './dashboard_labels.js';
import ProfilePreview from './profile_preview_ui.jsx';
import ProfileEditor from './profile_editor.jsx';
import ImagePicker from './image_picker.jsx';
import { eventLabel } from '../../../shared/log_catalog.js';
import { LogPreview } from './log_preview_ui.jsx';
import { useLibrary } from './library_context.jsx';
import React, { useEffect, useState } from 'react';
import { Field } from './form_renderer_ui.jsx';
import DataTable from './data_table_ui.jsx';
import EmbedBuilder from './embed_builder_ui.jsx';
import ResourcePicker from './role_picker_ui.jsx';

const cardHeadingIcon=group=>/image|background|avatar|banner|appearance/i.test(group)?'image':/message|composition|about/i.test(group)?'message-square':/access|exclusion|permission/i.test(group)?'shield-check':/timing|duration|cooldown/i.test(group)?'clock':/typography|name|style/i.test(group)?'pencil':/progress|reward|economy/i.test(group)?'trophy':/log|rule|routing/i.test(group)?'list-checks':'sliders-horizontal';
function CardPreview({ api, moduleKey, value, onPreview }) {
  const [img, setImg] = useState(''),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () => {
        setBusy(true);
        setStatus('');
        api('/cards/preview', { method: 'POST', body: { module: moduleKey, value } })
          .then((x) => {
            if (active) {
              setImg('data:image/png;base64,' + x.image);onPreview?.('data:image/png;base64,'+x.image);
            }
          })
          .catch((e) => {
            if (active) {
              setStatus(e.message);
            }
          })
          .finally(() => {
            if (active) {
              setBusy(false);
            }
          });
      },
      moduleKey === 'rank_card' ? 700 : 1100
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, moduleKey, value, refresh]);
  return (
    <div className="inner">
      <div className="spread">
        <h3>Live card preview</h3>
        <button className="secondary" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>
          {busy ? 'Rendering…' : 'Render preview'}
        </button>
      </div>
      {moduleKey === 'rank_card' && (
        <p className="muted">Example rank, level and XP; actual commands use live member data.</p>
      )}
      {img && (
        <img style={{ width: '100%', borderRadius: 12 }} src={img} alt="Rendered card preview" />
      )}
      {status && <p className="error">{status}</p>}
    </div>
  );
}

export function ConfigPage({
  moduleKey,
  spec,
  api,
  resources,
  variables = [],
  setDirty,
  fieldKeys = null,
  preview = false,
  embedded = false,
  singleCard = false,
  announcement=false, headingCategory, headingTitle, onCategory, headerChildren, related, imageOnly=false, inlineSave=false, onImagePreview, hideModuleHeading=false
}) {
  const [baseline, setBaseline] = useState(null),
    [draft, setDraft] = useState(null),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false),
    [operation, setOperation] = useState(null),[liveProfileName,setLiveProfileName]=useState('NEXUS'),[liveProfile,setLiveProfile]=useState(null);
  const { images } = useLibrary();
  const [generatedImage,setGeneratedImage]=useState(''),[relatedCard,setRelatedCard]=useState(null);
  useEffect(()=>{if(onImagePreview)onImagePreview(draft?.enabled&&draft?.attachToWelcome&&generatedImage?{src:generatedImage,placement:draft.imagePlacement}:null)},[onImagePreview,generatedImage,draft?.enabled,draft?.attachToWelcome,draft?.imagePlacement]);
  const announcementKeys=['join','leave','ban','boost','role_reward','welcome_dm','welcome_image','server_tag'];
  const baseVariables=['user','user.display_name','user.created_at','user.mention','user.username','user.tag','user.id','user.avatar','server.icon','server.name','server.id','server.member_count','server.member_count.ordinal','server.member_count_ordinal','server.memberCount','member.count','server.boosts','server.tag','server_count','user_count','date','time','bot.name','bot.ping','channel.mention','channel.name'];
  const moduleVariables=announcementKeys.includes(moduleKey)?[...new Set([...variables.filter(v=>baseVariables.includes(v)||moduleKey==='role_reward'&&['level','role.mention','role.name'].includes(v)),'announcement.image'])]:variables;
  const dirty = baseline && JSON.stringify(baseline) !== JSON.stringify(draft);
  const issues = draft ? Object.fromEntries(Object.entries(spec.fields).filter(([k])=>!fieldKeys||fieldKeys.includes(k)).map(([k,f])=>[k,fieldIssue(f,draft[k])]).filter(([,message])=>message)) : {};
  if(draft&&moduleKey==='engagement_plus'&&((draft.voiceMin===-1)!==(draft.voiceMax===-1)||draft.voiceMin>draft.voiceMax))issues.voiceMax='Set both voice bounds and keep the minimum at or below the maximum.';
  useEffect(() => {
    setDirty(!!dirty);
    return () => setDirty(false);
  }, [dirty]);
  const load = () =>
    api('/config/' + moduleKey)
      .then((x) => {
        setBaseline(x.value);
        setDraft(structuredClone(x.value));
        setRevision(x.revision);
        setError('');
      })
      .catch((e) => setError(e.message));
  usePageRefresh(()=>!dirty&&!saving&&load());
  useEffect(() => {
    load();
  }, [moduleKey]);
  useEffect(() => {
    if (!operation?.id || operation.status !== 'pending') {
      return;
    }
    const iv = setInterval(
      () =>
        api('/operations/' + operation.id)
          .then(setOperation)
          .catch((e) => setError(e.message)),
      2500
    );
    return () => clearInterval(iv);
  }, [operation?.id, operation?.status]);
  useEffect(() => { if(operation?.status !== "applied")return; savedFeedback(); const id=setTimeout(()=>setOperation(null),3200);return()=>clearTimeout(id); }, [operation]);
  const save = async () => {
    if(Object.keys(issues).length)return;
    const submitted=structuredClone(draft);
    setSaving(true);
    setError('');
    try {
      const result = await api('/config/' + moduleKey, {
        method: 'PUT',
        feedback: false,
        body: { value: submitted, revision }
      });
      setBaseline(result.value);
      setDraft(previous=>JSON.stringify(previous)===JSON.stringify(submitted)?structuredClone(result.value):previous);
      setRevision(result.revision);
      setOperation(result.operationId ? { id: result.operationId, status: 'pending' } : { status: 'applied' });
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };
  const content = (
    <>
      {!imageOnly&&!hideModuleHeading&&(singleCard?<div className="nx-plain-heading"><Lucide name="settings" size={21}/><div><h2>Server preferences</h2></div></div>:<ModuleHeading category={headingCategory??displayLabel(spec.section)} title={headingTitle??displayLabel(spec.title)} description={spec.description} enabled={(!fieldKeys||fieldKeys.includes('enabled'))&&typeof draft?.enabled==='boolean'?draft.enabled:undefined} onToggle={v=>setDraft(x=>({...x,enabled:v}))} onBack={onCategory} disabled={saving}/>)}
      {headerChildren}
      {error && (
        <div className="error" role="alert">
          {error}{' '}
          {draft&&<button className="secondary" onClick={()=>setError('')}>Dismiss</button>}
          <button className="secondary" onClick={()=>{if(!dirty||confirm('Discard this draft and reload saved settings?'))load();}}>
            Retry
          </button>
        </div>
      )}
      {operation && operation.status!=='applied' && (
        <div
          className={operation.status==='applied'?'floating-feedback':operation.status==='failed'?'error':'notice'}
          aria-live="polite"
        >
          {operation.status==='applied'?'Changes saved successfully':operation.status==='pending'?'Saved. Applying to Discord…':deploymentStatus(operation.status)}
          {operation.error ? ' — ' + operation.error : ''}
          {operation.status !== 'pending' && <button className="secondary" onClick={()=>setOperation(null)}>Dismiss</button>}
          {operation.status === 'failed' && (
            <button
              onClick={() =>
                api('/operations/' + operation.id + '/retry', { method: 'POST' })
                  .then(() => setOperation({ ...operation, status: 'pending' }))
                  .catch((e) => setError(e.message))
              }
            >
              Retry
            </button>
          )}
        </div>
      )}
      {draft ? (announcement||imageOnly?<div className="nx-announcement-editor">
        {!imageOnly&&<><section className="panel settings-card"><div className="nx-plain-heading"><Lucide name="settings" size={21}/><div><h2>Normal settings</h2><p>Choose the destination and member filters.</p></div></div><div className="nx-announcement-normal">{['channel','role','sendAnnouncement','shared','skipBots','dm'].filter(k=>spec.fields[k]&&(moduleKey!=='server_tag'||k!=='channel'||draft.sendAnnouncement!==false)&&(k!=='shared'||moduleKey==='welcome_dm'||draft.dm)).sort((a,b)=>a==='dm'&&b==='shared'?-1:b==='dm'&&a==='shared'?1:0).map(k=><Field key={k} label={k==='shared'&&moduleKey==='welcome_dm'?'Use the channel welcome settings':spec.fields[k].label} type={spec.fields[k].type} options={spec.fields[k]} value={draft[k]} onChange={v=>setDraft(x=>({...x,[k]:v}))} resources={resources} variables={moduleVariables}/>)}</div></section>
        {!(moduleKey==='welcome_dm'&&draft.shared)&&!(moduleKey==='server_tag'&&draft.sendAnnouncement===false)&&<section className="panel settings-card nx-announcement-message"><div className="nx-plain-heading"><Lucide name="message-square" size={21}/><div><h2>Message</h2><p>Design the message, embeds or components that Nexus sends.</p></div></div><EmbedBuilder value={draft.message} onChange={v=>setDraft(x=>({...x,message:v}))} variables={moduleVariables} resources={resources} generatedCard={relatedCard?.src||(draft.image&&draft.imageMode!=='legacy'?generatedImage:undefined)} cardPlacement={relatedCard?.placement||draft.imagePlacement}/>{draft.dm&&!draft.shared&&spec.fields.dmMessage&&<><hr/><h3>Private message</h3><EmbedBuilder value={draft.dmMessage} onChange={v=>setDraft(x=>({...x,dmMessage:v}))} variables={moduleVariables} resources={resources}/></>}</section>}</>}
        {(imageOnly||spec.fields.image&&!(moduleKey==='welcome_dm'&&draft.shared)&&!(moduleKey==='server_tag'&&draft.sendAnnouncement===false))&&<MemberImageEditor moduleKey={moduleKey} spec={spec} draft={draft} setDraft={setDraft} resources={resources} variables={moduleVariables} issues={issues} images={images} preview={<CardPreview api={api} moduleKey={moduleKey} value={draft} onPreview={setGeneratedImage}/>}/>}
        {related&&React.cloneElement(related,{onImagePreview:setRelatedCard})}
        </div>:moduleKey==='rank_card'?<ServerRankEditor draft={draft} setDraft={setDraft} spec={spec} resources={resources} variables={moduleVariables} preview={<CardPreview api={api} moduleKey={moduleKey} value={draft}/>}/>:moduleKey==='profile'?<section className="panel nx-profile-config"><ProfilePreview api={api} value={draft} operationStatus={operation?.status} onLive={setLiveProfile}/><ProfileEditor draft={draft} setDraft={setDraft} live={liveProfile} resources={resources} issues={issues}/></section>:
        <div className={'design-config '+(preview||moduleKey==='profile'?'design-with-preview':'')}>
          <div className="design-config-main">
          <div className={singleCard?"design-editor-heading nx-single-editor-heading nx-hide-redundant":"design-editor-heading spread"}>
            <div><h2>Configuration</h2><small className="muted">Edit the settings below; changes are staged until saved.</small></div>
            { (preview || moduleKey==='profile') && <button type="button" className="secondary" onClick={()=>setDraft(x=>{
              const pick=a=>a[Math.floor(Math.random()*a.length)];
              const palettes=[['#16253F','#F9FAFB','#4DD4FF'],['#272044','#FFF1E8','#F5A5D8'],['#103B35','#F0FFF4','#70E1A7'],['#241B32','#FFF5D6','#FBBF24']];
              const [background,foreground,accent]=pick(palettes);
              if(moduleKey==='profile')return {...x,nameStyleMode:'custom',nameStyleFont:pick(Object.keys(nameFonts)),nameStyleEffect:pick(Object.keys(nameEffects)),nameStyleColor:accent,nameStyleColor2:foreground,...(images.length?{avatarMode:'custom',avatarId:pick(images).id,bannerMode:'custom',bannerId:pick(images).id}:{})};
              const patch={background,foreground,accent,backgroundPaint:{mode:pick(['solid','gradient','prism']),stops:[background,accent,foreground],angle:pick([45,90,135,180])},secondaryColor:foreground,progressColor:accent,trackColor:'#64748B',avatarBorderColor:accent,template:pick(['diagonal','orbit','minimal']),font:pick(cardFonts),overlay:pick([20,30,45]),...(images.length?{imageId:pick(images).id}:{})};
              return {...x,...Object.fromEntries(Object.entries(patch).filter(([k])=>Object.hasOwn(spec.fields,k)))};
            })}>✦ Surprise me</button>}

          </div>
          {designCards(moduleKey,Object.entries(spec.fields)
            .filter(
              ([k]) =>
                (!fieldKeys || fieldKeys.includes(k)) &&
                (singleCard || k!=='enabled') &&
                (moduleKey !== 'join_gate' || !k.endsWith('Timeout') || draft[k.replace(/Timeout$/,'Action')]==='timeout') &&
                (moduleKey !== 'security_general' || !['joinRoles','botJoinRoles','joinDelay'].includes(k) || draft.joinRolesEnabled) &&
                (moduleKey !== 'logs' || k !== 'defaultMessage' || draft.customDefault) &&
                (moduleKey !== 'engagement_plus' || k !== 'prestigeLevel') &&
                (moduleKey !== 'welcome_dm' || k !== 'message' || !draft.shared) &&
                (!['leave','ban'].includes(moduleKey) || !['shared','dmMessage'].includes(k) || (draft.dm && (k !== 'dmMessage' || !draft.shared))) &&
                (moduleKey !== 'profile' || !['nickname','avatarId','bannerId','bio'].includes(k) ||
                  draft[({ nickname: 'nicknameMode', avatarId: 'avatarMode', bannerId: 'bannerMode', bio: 'bioMode' })[k]] === 'custom') &&
                (moduleKey !== 'profile' || !['nameStyleColor','nameStyleColor2','nameStyleColor3','nameStyleColor4','nameStyleColor5'].includes(k)) &&
                (moduleKey !== 'profile' || !['nameStyleFont','nameStyleEffect'].includes(k) ||
                  (draft.nameStyleMode === 'custom' && (k !== 'nameStyleColor2' || twoColors(draft.nameStyleEffect)))) &&
                (moduleKey !== 'rank_card' ||
                  (draft.layout === 'legacy'
                    ? ![
                        'secondaryColor',
                        'transparent',
                        'avatarBorderColor',
                        'avatarBorderWidth',
                        'trackColor',
                        'cornerRadius'
                      ].includes(k)
                    : [
                        'layout',
                        'imageId',
                        'background',
                        'backgroundPaint',
                        'foreground',
                        'secondaryColor',
                        'transparent',
                        'progressColor',
                        'trackColor',
                        'showAvatar',
                        'avatarBorderColor',
                        'avatarBorderWidth',
                        'avatarSize',
                        'font',
                        'overlay',
                        'cornerRadius',
                        'barHeight'
                      ].includes(k)))
            )).map(([group, fields]) => (
              <section className={(singleCard?"nx-setting-section ":"panel settings-card ")+(group==="Enable feature"?"nx-enable-card":"")} key={group}>
                {group!=="Enable feature"&&<div className="design-card-heading"><Lucide name={cardHeadingIcon(group)} size={20}/><div><h3>{group}</h3><p>{cardHelp(group)}</p></div></div>}
                <div className="settings-stack-grid">
                {fields.map(([k, f]) => (
              <div className={'fieldrow ' + ((['message','roles','channels','card_paint','log_routing'].includes(f.type) || (moduleKey === 'profile' && ['nameStyleFont','nameStyleEffect'].includes(k))) ? 'wide-setting' : '')} key={k}>
                {moduleKey === 'profile' && ['nameStyleFont','nameStyleEffect'].includes(k) ?
                  <NameStylePicker name={k} value={draft[k]} draft={{...draft,previewName:draft.nicknameMode==='custom'?draft.nickname||liveProfileName:liveProfileName}}
                    onChange={v => setDraft(x => ({ ...x, [k]: v }))}/> :
                <Field
                  label={displayLabel(f.label)}
                  type={f.type}
                  value={draft[k]}
                  onChange={(v) => setDraft((x) => ({ ...x, [k]: v }))}
                  options={k==='enabled'?{...f,description:spec.description}:{...f,key:k,...(k==='inactiveHours'?{base:'h'}:k==='duration'&&moduleKey==='temporary_roles'?{base:'m',units:['d','h']}: {})}}
                  resources={resources}
                  variables={moduleKey === 'profile' ? [] : moduleVariables}
                />}
                {issues[k] && <small className="field-error" role="alert">{issues[k]}</small>}
              </div>
            ))}
                </div>
              </section>
            ))}
          {moduleKey==='profile' && draft.nameStyleMode==='custom' && <section className="panel settings-card"><NameColorStudio draft={draft} onChange={patch=>setDraft(x=>({...x,...patch}))}/></section>}
          </div>
          {(preview||moduleKey==='profile') && <aside className="design-preview-rail">
            {moduleKey==='profile' && <ProfilePreview api={api} value={draft} operationStatus={operation?.status} onLiveName={setLiveProfileName}/>}
            {preview && <CardPreview api={api} moduleKey={moduleKey} value={draft} />}
          </aside>}
        </div>
      ) : (
        !error && <div className={singleCard?"muted":"panel"}>Loading saved settings…</div>
      )}
      {dirty&&<FloatingSaveBar label={imageOnly?'Unsaved image changes':'Unsaved changes'} onReset={()=>setDraft(structuredClone(baseline))} onSave={save} saving={saving} disabled={operation?.status==='pending'||Object.keys(issues).length>0}/> }

    </>
  );
  return singleCard?<section className="panel nx-unified-settings-card">{content}</section>:content;
}

// Use the actual entity name rather than calling everything a panel.
const collectionNames = {
  log_rules: ['Event routes', 'event route'],
  feed_subscriptions: ['Subscriptions', 'subscription'],
  warning_presets: ['Warning types', 'warning type'],
  warning_thresholds: ['Punishment thresholds', 'threshold'],
  invite_labels: ['Invite source labels', 'invite label'],
  honeypots: ['Honeypot traps', 'trap'],
  action_rules: ['Automation actions', 'action'],
  static_counters: ['Server counters', 'counter'],
  level_rewards: ['Level reward roles', 'reward'],
  voice_level_rewards:['Voice level reward roles','reward'],
  guard_rules: ['Protection rules', 'rule'],
  ticket_panels: ['Ticket panels', 'panel'],
  role_panels: ['Role panels', 'panel'],
  forms: ['Forms', 'form'],
  factions: ['Factions', 'faction'],
  templates: ['Message templates', 'template'],
  shop: ['Shop items', 'item'],
  shop_categories: ['Shop categories', 'category'],
  schedules: ['Scheduled messages', 'schedule']
};

export function CollectionPage({ kind, schema, api, resources, variables, setDirty, fixedCategory, fixedPlatform, categories = [] }) {
  const { refresh } = useLibrary();
  const [heading, entity] = collectionNames[kind] ?? ['Records', 'record'];
  const [items, setItems] = useState([]),
    [edit, setEdit] = useState(null),
    [error, setError] = useState(''),
    [filter, setFilter] = useState(''),
    [loaded,setLoaded]=useState(false),[submitting,setSubmitting]=useState(false);
  const load = () =>
    api('/collections/' + kind)
      .then((x) => {setItems(x.items);setLoaded(true);})
      .catch((e) => setError(e.message));
  usePageRefresh(load);
  useEffect(() => {
    load();
  }, [kind]);
  useEffect(() => {
    setDirty(!!edit);
    return () => setDirty(false);
  }, [!!edit]);
  const empty = () =>
    Object.fromEntries(
      Object.entries(schema).map(([k, t]) => [
        k,
        ['ticket_questions', 'staff_roles', 'action_steps', 'role_options'].includes(t)
          ? []
          : t === 'log_event'
            ? 'joins'
            : t === 'feed_platform'
              ? 'youtube'
              : t === 'warning_action'
                ? 'timeout'
                : t === 'honeypot_action'
                  ? 'alert'
                  : t === 'button_style'
                    ? 'primary'
                    : t === 'action_event'
                      ? 'join'
                      : t === 'timezone'
                        ? 'UTC'
                        : t === 'delivery_mode'
                          ? 'bot'
                          : t === 'counter_metric'
                            ? 'members'
                            : t === 'boolean'
                              ? ['enabled', 'removeOnToggle', 'deleteMessage', 'premium'].includes(k)
                              : t === 'roles' || t === 'channels' || t === 'log_channels'
                                ? []
                                : t === 'number'
                                  ? k === 'points'
                                    ? 1
                                    : k === 'cooldown'
                                      ? 10
                                      : k === 'seconds'
                                      ? 600
                                      : k === 'maxOpen'
                                        ? 1
                                        : k === 'interval'
                                          ? 10
                                          : k === 'maxRoles'
                                            ? 2
                                            : k === 'timeout'
                                              ? 60
                                              : 0
                                  : t === 'recurrence'
                                    ? 'once'
                                    : t === 'guard_action'
                                      ? 'alert'
                                      : t === 'panel_mode'
                                        ? 'multi'
                                        : ['panel_interface', 'role_interface'].includes(t)
                                          ? 'button'
                                          : t === 'match'
                                            ? 'contains'
                                            : k === 'ticketName'
                                              ? 'ticket-{user.username}'
                                              : t === 'message'
                                                ? {
                                                    content: '',
                                                    embeds: [
                                                      {
                                                        title:
                                                          k === 'openingMessage'
                                                            ? '◆ Ticket opened'
                                                            : k === 'closingMessage'
                                                              ? '◆ Ticket closed'
                                                              : '◈ NEXUS',
                                                        description:
                                                          k === 'openingMessage'
                                                            ? 'Welcome {user.mention}!'
                                                            : k === 'closingMessage'
                                                              ? 'Ticket closed.'
                                                              : '',
                                                        color: 0x378bff,
                                                        footer: { text: 'NEXUS' }
                                                      }
                                                    ]
                                                  }
                                                : ''
      ])
    );
  const stored = (data) => ({ ...empty(), ...(fixedPlatform?{platform:fixedPlatform}:{}), ...(kind==='shop_categories'?{enabled:true,order:0}:{}), ...(kind === 'shop' ? { type: 'consumable', category: '', role: '', enabled:true, unlimited:false, limit:0, requiredRole:'', refundable:false, refundRate:70, benefit:'', effect:'none',effectPercent:0, emoji:'', image:'' } : {}), ...(kind === 'log_rules' ? { premium: false } : {}), ...data, ...(kind==='shop'&&data.type==='refundable'?{type:'role',refundable:data.refundable??true,refundRate:data.refundRate??100}:{}) });
  const submit = async () => {
    if(submitting)return;setSubmitting(true);
    try {
      await api('/collections/' + kind + (edit.id ? '/' + edit.id : ''), {
        method: edit.id ? 'PUT' : 'POST',
        body: {
          data: {
            ...edit.data,
            ...(schema.time
              ? {
                  time: new Date(
                    edit.data.time.length === 16 ? edit.data.time + 'Z' : edit.data.time
                  ).toISOString()
                }
              : {})
          },
          revision: edit.revision
        }
      });
      setEdit(null);
      setError('');
      load();
      if (kind === 'templates') {
        refresh();
      }
    } catch (e) {
      setError(e.message);
    } finally {setSubmitting(false);}
  };
  return (
    <div className="panel design-collection-list">
      <div className="spread">
        <div><h2>{heading}</h2><p className="muted">Manage saved {heading.toLowerCase()} and their settings.</p></div>
        <button type="button" disabled={!!edit||submitting||!loaded} onClick={() => setEdit({ data: { ...empty(), ...(fixedPlatform?{platform:fixedPlatform}:{}), ...(kind==='shop_categories'?{enabled:true,order:0}:{}), ...(kind === 'shop' ? { type: 'consumable', category: fixedCategory ?? '', role: '', enabled:true, unlimited:false, limit:0, requiredRole:'', refundable:false, refundRate:70, benefit:'', effect:'none',effectPercent:0, emoji:'', image:'' } : {}) } })}>+ Add {entity}</button>
      </div>
      {error && <p className="error">{error}</p>}
      {kind === 'log_rules' && <p className="notice">Enable the Logs master switch below. Choose an individual event or a whole category. Source channels restrict where the event originates; the destination is a separate channel. Default embeds include contextual details and actor attribution. Disable the default layout to customize the event template. Variables include actor.name, actor.avatar, actor.mention, target.name, event.details and event.type. Enable Show actual message contents and choose a private destination. Edits show Before / After; custom templates support <code>{'{before.content}'}</code>, <code>{'{after.content}'}</code>, and <code>{'{message.content}'}</code>. Webhook delivery requires Manage Webhooks.</p>}
      {edit && (
        <div className="inner design-collection-editor">
          <div className="design-card-heading"><Lucide name={edit.id?"pencil":"plus"} size={20}/><div><h3>{edit.id?'Edit '+entity:'New '+entity}</h3><p>Changes are saved only when you confirm this editor.</p></div></div>
          {Object.entries(schema).filter(([key])=>!fixedPlatform||key!=='platform').filter(([key]) => !(kind === 'shop' && key === 'role' && !['role','refundable'].includes(edit.data.type))).filter(([key])=>key!=='webhookUrl'||edit.data.delivery==='custom_webhook').filter(([key]) => kind !== 'log_rules' || !(key === 'message' && edit.data.premium) && !(['webhookName','webhookAvatar'].includes(key) && edit.data.delivery !== 'webhook')).map(([key, type]) => (
            kind === 'shop' && key === 'category' ? <label className="field" key={key}>Category
              <NxSelect value={edit.data.category ?? ''} onChange={e => setEdit(x => ({...x, data:{...x.data,category:e.target.value}}))}>
                <option value="">Uncategorized</option>
                {categories.map(c => <option value={c.id} key={c.id}>{c.data.name}</option>)}
              </NxSelect>
            </label> : key==='webhookUrl'?<label className="field" key={key}>Discord webhook URL<input type="password" autoComplete="new-password" placeholder={edit.data[key]?.startsWith('nxwh1:')?'Saved securely · enter replacement':'https://discord.com/api/webhooks/…'} value={edit.data[key]?.startsWith('nxwh1:')?'':edit.data[key]??''} onChange={e=>setEdit(x=>({...x,data:{...x.data,[key]:e.target.value}}))}/></label>:key==='webhookAvatar'?<ImagePicker key={key} urlOnly label="Webhook avatar" value={edit.data[key]??''} onChange={v=>setEdit(x=>({...x,data:{...x.data,[key]:v}}))}/>:<Field
              key={key}
              label={kind === 'warning_presets' && key === 'expireDays' ? 'Expiry days (0 = use default)' : kind === 'warning_thresholds' && key === 'points' ? 'Trigger at total warning points' : kind === 'log_rules' ? ({ name: 'Route name', event: 'Event type / category', channel: 'Destination log channel', sourceChannels: 'Only log these source channels / categories (empty = all)', ignoredChannels: 'Exclude source channels / categories', ignoredRoles: 'Ignore member roles', ignoredUsers: 'Ignore member IDs', premium: 'Use default event layout', includeContent: 'Show actual message contents (private destination)', delivery: 'Delivery via bot or webhook', webhookName: 'Webhook display name', webhookAvatar: 'Webhook avatar URL' })[key] ?? key : type === 'date' ? displayLabel(key) + ' (UTC)' : displayLabel(key)}
              type={type}
              options={key==='interval'?{base:'m',min:kind==='static_counters'?10:1,max:1440}:key==='seconds'||key==='timeout'?{base:'s',min:0,max:2419200}:key==='expireDays'?{base:'d',min:0,max:365}:key==='cooldown'?{base:'s',min:0,max:3600}:key==='guildCooldown'||key==='userCooldown'?{base:'s',min:0,max:86400}:{}}
              value={
                type === 'date' && edit.data[key]?.length > 16
                  ? edit.data[key].slice(0, 16)
                  : edit.data[key]
              }
              onChange={(v) => setEdit((x) => ({ ...x, data: { ...x.data, [key]: v } }))}
              resources={resources}
              variables={variables}
            />
          ))}
          {kind === 'log_rules' && edit.data.premium && <LogPreview api={api} event={edit.data.event} includeContent={edit.data.includeContent} />}
          <div className="row">
            <button type="button" disabled={submitting} onClick={submit}>{submitting?'Saving…':'Save '+entity}</button>
            <button className="secondary" disabled={submitting} onClick={() => {if(confirm('Discard this record draft?'))setEdit(null);}}> 
              Cancel
            </button>
          </div>
        </div>
      )}
      <input
        aria-label="Search saved records" placeholder="Search saved records"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      {!loaded&&!error&&<p role="status" className="empty">Loading saved records…</p>}{loaded&&!items.length && <p className="empty">No saved records. Create your first {entity}.</p>}
      {items
        .filter(x=>!fixedPlatform||x.data.platform===fixedPlatform)
        .filter(x => kind !== 'shop' || fixedCategory === undefined || (fixedCategory ? x.data.category === fixedCategory : !categories.some(c => c.id === x.data.category)))
        .filter((x) => (x.data.name + (kind === 'log_rules' ? ' ' + eventLabel(x.data.event) + ' ' + (resources.channels?.find(c => c.id === x.data.channel)?.name ?? '') : '')).toLowerCase().includes(filter.toLowerCase()))
        .map((x) => (
          <div className="listrow" key={x.id}>
            <div>
              <b>{x.data.name}</b>
              <small>
                {kind === 'warning_presets' ? x.data.points + ' pts · ' + (x.data.enabled === false ? 'Disabled' : 'Enabled') : kind === 'warning_thresholds' ? x.data.points + ' pts → ' + x.data.action : kind === 'log_rules' ? eventLabel(x.data.event) + ' · ' + (resources.channels?.find(c => c.id === x.data.channel)?.name ?? 'Missing channel') + ' · ' + (x.data.delivery ?? 'bot') : x.id} · version {x.revision}
              </small>
            </div>
            {'enabled' in schema && (
              <button
                className="secondary"
                onClick={() =>
                  api('/collections/' + kind + '/' + x.id, {
                    method: 'PUT',
                    body: {
                      data: { ...stored(x.data), enabled: x.data.enabled === false },
                      revision: x.revision
                    }
                  })
                    .then(load)
                    .catch((e) => setError(e.message))
                }
              >
                {x.data.enabled === false ? 'Enable' : 'Disable'}
              </button>
            )}
            {kind === 'honeypots' && (
              <button
                onClick={() => {
                  if (confirm('Publish the trap message and activate this configuration?')) {
                    api('/honeypots/' + x.id + '/publish', {
                      method: 'POST',
                      body: { confirm: true }
                    })
                      .then((y) => setError('Published ' + y.id))
                      .catch((e) => setError(e.message));
                  }
                }}
              >
                Publish trap
              </button>
            )}
            {kind === 'static_counters' && (
              <button
                onClick={() =>
                  api('/counters/' + x.id + '/update', { method: 'POST', body: { confirm: true } })
                    .then(() => setError('Counter update requested; refresh status.'))
                    .catch((e) => setError(e.message))
                }
              >
                Create / update
              </button>
            )}
            {['role_panels', 'ticket_panels'].includes(kind) && (
              <button
                onClick={() => {
                  if (confirm('Publish or update this Discord role panel?')) {
                    api(
                      '/' +
                        (kind === 'role_panels' ? 'role-panels' : 'ticket-panels') +
                        '/' +
                        x.id +
                        '/publish',
                      { method: 'POST', body: { confirm: true } }
                    )
                      .then((y) => setError('Published message ' + y.id))
                      .catch((e) => setError(e.message));
                  }
                }}
              >
                Publish
              </button>
            )}
            <button
              className="secondary"
              disabled={!!edit||submitting}
              onClick={() => setEdit({ ...x, data: stored(x.data) })}
            >
              Edit
            </button>
            <button
              className="secondary"
              disabled={!!edit||submitting}
              onClick={() =>
                setEdit({
                  data: { ...stored(structuredClone(x.data)), name: x.data.name + ' copy' }
                })
              }
            >
              Duplicate
            </button>
            <button
              className="danger"
              onClick={() => {
                if (confirm('Delete this ' + entity + '?')) {
                  api('/collections/' + kind + '/' + x.id + '?revision=' + x.revision, {
                    method: 'DELETE'
                  })
                    .then(() => {
                      load();
                      if (kind === 'templates') {
                        refresh();
                      }
                    })
                    .catch((e) => setError(e.message));
                }
              }}
            >
              Delete
            </button>
          </div>
        ))}
    </div>
  );
}

export function TablePage({ api, path, title }) {
  const [items, setItems] = useState([]),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true);
    return api(path)
      .then((x) => {
        setItems(x.items);
        setError('');
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  usePageRefresh(load);
  useEffect(() => { load(); }, [path, api]);
  return (
    <div className="panel">
      <div className="spread">
        <h2>{title}</h2>
        
      </div>
      {error && <div className="error">{error}</div>}
      {loading ? <p>Loading…</p> : <DataTable items={items} />}
    </div>
  );
}

export function MessagePage({ api, resources, variables }) {
  const [msg, setMsg] = useState({ content: '', embeds: [] }),
    [channel, setChannel] = useState(''),
    [status, setStatus] = useState('');
  return (
    <div className="panel">
      <h2>Compose message</h2>
      <EmbedBuilder value={msg} onChange={setMsg} variables={variables} resources={resources} />
      <label className="field">
        <span>Send to channel</span>
        <ResourcePicker
          type="channel"
          value={channel}
          onChange={setChannel}
          resources={resources}
        />
      </label>
      <button
        disabled={!channel}
        onClick={() => {
          if (
            confirm('Send this message to the selected Discord channel? Mentions will not ping.')
          ) {
            api('/messages/send', {
              method: 'POST',
              body: { message: msg, channel, confirm: true }
            })
              .then((x) => setStatus('Sent · message ' + x.id))
              .catch((e) => setStatus(e.message));
          }
        }}
      >
        Send message
      </button>
      <p aria-live="polite">{status}</p>
    </div>
  );
}

export {default as CommandPage} from "./command_manager.jsx";

export function BackupPage(props) {return <BackupDesignPage {...props}/>;}

export function QuarantinePage({ api }) {
  const [items, setItems] = useState([]),
    [status, setStatus] = useState('');
  const load = () =>
    api('/quarantine')
      .then((x) => setItems(x.items))
      .catch((e) => setStatus(e.message));
  usePageRefresh(load);
  useEffect(() => {
    load();
  }, []);
  return (
    <div className="panel">
      <div className="spread">
        <h2>Security quarantines</h2>
        
      </div>
      <p>
        Only the server owner may restore roles. Roles whose permissions changed after quarantine
        will not be restored automatically.
      </p>
      {!items.length && <p className="empty">No recorded quarantines.</p>}
      {items.map((x) => (
        <div className="listrow" key={x.id}>
          <div>
            <b>{x.id}</b>
            <small>
              {x.data.status} · {x.data.roles?.length ?? 0} role records
            </small>
          </div>
          {['partial', 'quarantined', 'release_partial'].includes(x.data.status) && (
            <button
              className="danger"
              onClick={() => {
                if (confirm('Restore this member’s recorded roles? Owner only.')) {
                  api('/quarantine/' + x.id + '/release', {
                    method: 'POST',
                    body: { confirm: true }
                  })
                    .then((x) => {
                      setStatus(x.status);
                      load();
                    })
                    .catch((e) => setStatus(e.message));
                }
              }}
            >
              Release
            </button>
          )}
        </div>
      ))}
      <p aria-live="polite">{status}</p>
    </div>
  );
}

export function ReviewPage({ api }) {
  const [kind, setKind] = useState('reports'),
    [items, setItems] = useState([]),
    [status, setStatus] = useState('');
  const load = () =>
    api('/reviews/' + kind)
      .then((x) => setItems(x.items))
      .catch((e) => setStatus(e.message));
  usePageRefresh(load);
  useEffect(() => {
    load();
  }, [kind]);
  return (
    <div className="panel">
      <h2>Restricted member reports & appeals</h2>
      <p>
        Reviewing marks the record; it does not automatically change a Discord sanction. Owner
        rescue keys are available via /nexus rescue-issue only for Nexus-managed locks.
      </p>
      <div className="row">
        <button
          className={kind === 'reports' ? '' : 'secondary'}
          onClick={() => setKind('reports')}
        >
          Reports
        </button>
        <button
          className={kind === 'appeals' ? '' : 'secondary'}
          onClick={() => setKind('appeals')}
        >
          Appeals
        </button>
        
      </div>
      {!items.length && <p className="empty">No records.</p>}
      {items.map((x) => (
        <div className="inner" key={x.id}>
          <b>
            {x.data.status} · {x.id}
          </b>
          <p className="prewrap">{x.data.reason}</p>
          <small>{x.data.target ? 'Target: ' + x.data.target : 'Case #' + x.data.caseId}</small>
          {x.data.status === 'pending' && (
            <div className="row">
              {['approved', 'declined'].map((s) => (
                <button
                  key={s}
                  className={s === 'declined' ? 'danger' : 'secondary'}
                  onClick={() => {
                    const reason = prompt('Required review reason');
                    if (reason) {
                      api('/reviews/' + kind + '/' + encodeURIComponent(x.id), {
                        method: 'POST',
                        body: { status: s, reason, revision: x.revision }
                      })
                        .then(() => load())
                        .catch((e) => setStatus(e.message));
                    }
                  }}
                >
                  {s === 'approved' ? 'Approve' : 'Decline'}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      <p aria-live="polite">{status}</p>
    </div>
  );
}
