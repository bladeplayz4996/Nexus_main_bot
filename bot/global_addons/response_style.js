import {emoji} from '../../shared/emoji_registry.js';
// System output only. Administrator-authored templates always go through embed_renderer.js unchanged.
const colors = {
  info: 0x378bff,
  success: 0x35c98a,
  error: 0xf06a78,
  warning: 0xf6b95e,
  game: 0x9c83ed,
  log: 0x6e9cda,
  celebration: 0xd9ae6a
};

const titles = {info:'NEXUS',success:'Success',error:'Action unavailable',warning:'Attention',game:'Game',log:'Server activity',celebration:'Celebration'};
const systemTitle = tone=>emoji(tone==='celebration'?'fun':Object.hasOwn(titles,tone)?tone:'info')+' '+(titles[tone]??titles.info);

const footer = 'NEXUS';

const size = (e) =>
  String(e.title ?? '').length +
  String(e.description ?? '').length +
  String(e.author?.name ?? '').length +
  String(e.footer?.text ?? '').length +
  (e.fields ?? []).reduce(
    (n, f) => n + String(f.name ?? '').length + String(f.value ?? '').length,
    0
  );

export function systemResponse(input, options = {}) {
  const p = typeof input === 'string' ? { content: input } : { ...input },
    tone = options.tone ?? 'info';
  const mentions = p.allowedMentions ?? { parse: [], repliedUser: false };
  const retainContent =
    options.preserveContent === true ||
    Boolean(mentions.parse?.length || mentions.users?.length || mentions.roles?.length);
  const raw = typeof p.content === 'string' ? p.content : '',
    existing = (p.embeds ?? []).map((e) =>
      typeof e.toJSON === 'function' ? e.toJSON() : { ...e }
    );
  // Do not silently drop a text notification or change explicitly requested mentions.
  if (existing.length) {
    for (const e of existing) {
      if (e.color === undefined) {
        e.color = colors[tone] ?? colors.info;
      }
      if (options.timestamp === true && !e.timestamp) {
        e.timestamp = new Date().toISOString();
      }
    }
    return { ...p, embeds: existing, allowedMentions: mentions };
  }
  const title = String(options.title ?? systemTitle(tone)).slice(0, 256),
    description = raw || options.description || 'See the attached information.';
  const text = String(description),
    first = text.slice(0, 4096),
    remaining = text.slice(4096, 6000 - title.length - footer.length - 32);
  const embed = {
    title,
    description: first,
    color: colors[tone] ?? colors.info,
    ...(options.timestamp ? { timestamp: new Date().toISOString() } : {}),
    ...(options.footer ? { footer: { text: options.footer } } : {})
  };
  if (options.image) {
    embed.image = { url: options.image };
  }
  if (options.thumbnail) {
    embed.thumbnail = { url: options.thumbnail };
  }
  const embeds = [embed];
  if (remaining) {
    embeds.push({ description: remaining, color: embed.color });
  }
  const { content, ...rest } = p;
  return {
    ...rest,
    ...(retainContent && raw ? { content: raw } : {}),
    embeds,
    allowedMentions: mentions
  };
}

export function systemEdit(input, options = {}) {
  const p = systemResponse(input, options);
  return { ...p, ...(!Object.hasOwn(p, 'content') ? { content: null } : {}) };
}

export function richResponse(message, error = false) {
  return systemResponse(message, { tone: error ? 'error' : 'info' });
}

export function systemTemplate(description, title = '◈ NEXUS', color = colors.info) {
  return { content: '', embeds: [{ title, description, color, footer: { text: footer } }] };
}
