import {usePageRefresh} from './page_refresh.jsx';
import {imagePreviewURL} from '../../../shared/image_sources.js';
import {EmojiText} from './emoji_picker.jsx';
import { nameStylePreview } from './name_style_picker.jsx';
import React, { useEffect, useState } from 'react';
import { useLibrary } from './library_context.jsx';

export default function ProfilePreview({ api, value, operationStatus, onLiveName, onLive }) {
  const { guildId, images } = useLibrary();
  const [live, setLive] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewTheme,setPreviewTheme]=useState('auto'),[showProfile,setShowProfile]=useState(true);
  const load = () => {
    setBusy(true);
    return api('/bot-profile')
      .then((result) => {
        setLive(result);
        onLive?.(result);
        onLiveName?.(result.name||result.username||'NEXUS');
        setError('');
      })
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  };
  usePageRefresh(()=>!busy&&load());
  useEffect(() => {
    load();
  }, [api, operationStatus]);
  const draft = value ?? {};
  const libraryImage = id => imagePreviewURL(id,guildId)||null;
  const avatar =
    draft.avatarMode === 'custom'
      ? libraryImage(draft.avatarId)
      : draft.avatarMode === 'reset'
        ? live?.defaultAvatar
        : live?.avatar;
  const banner =
    draft.bannerMode === 'custom'
      ? libraryImage(draft.bannerId)
      : draft.bannerMode === 'reset'
        ? live?.defaultBanner
        : live?.banner;
  const name =
    draft.nicknameMode === 'custom'
      ? draft.nickname || live?.username
      : draft.nicknameMode === 'reset'
        ? live?.username
        : live?.name;
  const style = draft.nameStyleMode === 'custom' ? nameStylePreview(draft) : draft.nameStyleMode==='keep'&&live?.nameStyle ? nameStylePreview(live.nameStyle) : {};
  return (
    <>
      <div className="nx-profile-identity nx-pinned-name"><img src={avatar||'/nexus-logo.webp'} alt=""/><strong style={style}>{name||'NEXUS'}</strong><span className="badge">APP</span><button type="button" className="secondary" aria-expanded={showProfile} onClick={()=>setShowProfile(v=>!v)}>{showProfile?"Hide profile":"Show profile"}</button></div>
<section className="profile-editor-preview nx-direct-preview">
      <div className="spread">
        <h3>Server profile preview</h3>
        
      </div>
      {error && <p className="error">{error}</p>}

      {showProfile&&<><div className="row design-preview-themes" role="group" aria-label="Profile preview theme">{['auto','dark','light'].map(t=><button type="button" className="secondary" key={t} aria-pressed={previewTheme===t} onClick={()=>setPreviewTheme(t)}>{t==='auto'?'Dashboard':t[0].toUpperCase()+t.slice(1)}</button>)}</div>
      <div className="bot-profile-card" data-preview-theme={previewTheme}>
        <div className="bot-profile-banner">
          {banner && <img src={banner} alt="Banner preview" />}
        </div>
        <img
          className="bot-profile-avatar"
          src={avatar || '/nexus-logo.webp'}
          alt="Avatar preview"
        />
        <div className="bot-profile-details">
          <div className="row">
            <h2 style={style}>{name || 'NEXUS'}</h2>
            <span className="badge">APP</span>
          </div>
          <small>{live?.username || 'Bot username'} · Server profile</small>
          {draft.bioMode === 'custom' && (
            <div className="about-preview">
              <b>About Me</b>
              <p><EmojiText value={draft.bio}/></p>
            </div>
          )}
          {draft.bioMode === 'keep' && live?.bio && <div className="about-preview"><b>About Me</b><p><EmojiText value={live.bio}/></p></div>}
          {draft.bioMode === 'reset' && (
            <p className="muted">About Me will reset.</p>
          )}
        </div>
      </div>
      </>}<p className="muted">
        Preview of saved/draft choices. Actual Discord rendering may differ.
        Avatar and banner are cropped to fit. Current live nickname:{' '}
        {live?.nickname || '(no server nickname)'}.
      </p>
      {live && <p className="muted">Discord style readback: {live.styleStatus==='reported'?'Style reported by Discord':live.styleStatus==='default'?'Default style':live.styleStatus==='unrecognized'?'Discord reported an unrecognized style':'Style state unavailable'}.</p>}
      {live && !live.canChangeNickname && (
        <p className="notice">
          NEXUS lacks Change Nickname permission. Leave the name unchanged or grant the
          permission before changing the nickname.
        </p>
      )}
      <p className="muted">
        Display name styling is experimental: Discord's public bot documentation does not
        guarantee these name-style fields. The preview is approximate; Discord may
        render them differently or reject them. Change Nickname permission is required.
        Avatar decorations, full profile effects and Nitro themes remain unsupported.
      </p>
    </section></>
  );
}
