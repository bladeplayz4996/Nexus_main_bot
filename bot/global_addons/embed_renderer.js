import {actionRow,builderInteractive} from './builder_actions.js';
import {validateMentionSettings} from './builder_mentions.js';
import {nativeComponents} from './native_components.js';
import {advancedVariables,ownerContext} from './owner_variables.js';
import {isAssetId,libraryId,externalImageURL} from '../../shared/image_sources.js';
import { parse, variables } from './variable_parser.js';
import { AppError } from './error_logger.js';

const fail = (m) => {
  throw new AppError(m);
};

const txt = (v, n, l) => {
  if (typeof v !== 'string' || v.length > n) {
    fail(l + ' must be text of at most ' + n + ' characters');
  }
  return v;
};

const url = (v, field = "link") => {
  try {
    const u = new URL(v);
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) {
      throw Error();
    }
    return u.href;
  } catch {
    fail('Invalid HTTP(S) URL (' + field + ')');
  }
};

// Media references may point to an owned guild library image. Links/buttons
// deliberately retain their separate HTTP(S) validation.
const mediaURL = v => {
 if(libraryId(v))return v;
 const valid=externalImageURL(v);
 if(!valid)fail('Use a public HTTPS image URL or a library image');
 return valid;
};

// Only an explicit user.mention token in human-visible template text can
// authorize a ping. Never permit arbitrary IDs from message content or args.
function authorizedUserMention(payload, ctx, enabled) {
  const id = String(ctx['user.id'] ?? '');
  if (!enabled || !/^\d{17,22}$/.test(id) || ctx['user.mention'] !== '<@' + id + '>') return null;
  const visible = [payload.content];
  for (const embed of payload.embeds ?? []) {
    if (!embed || typeof embed !== 'object') continue;
    visible.push(embed.title, embed.description, embed.author?.name, embed.footer?.text);
    if (Array.isArray(embed.fields)) for (const field of embed.fields) visible.push(field?.name, field?.value);
    if (Array.isArray(embed.sections)) for (const section of embed.sections) visible.push(section?.text);
  }
  return visible.some(value => typeof value === 'string' && value.includes('{user.mention}')) ? id : null;
}

export function renderMessage(payload, ctx = {}, { classic = false, mentions = true } = {}) {
  if (typeof payload === 'string') {
    payload = { content: payload };
  }
  if (!payload || !Array.isArray(payload.embeds ?? [])) {
    fail('Invalid message');
  }
  validateMentionSettings(payload.allowedMentions);
  if(payload.allowedMentions?.disabled)mentions=false;
  let content = txt(parse(payload.content ?? '', ctx), 2000, 'Content');
  const mentionId = authorizedUserMention(payload, ctx, mentions);
  const mention = mentionId ? '<@' + mentionId + '>' : '';
  const allowedMentions = { parse: [], repliedUser: false, ...(mentionId ? { users: [mentionId] } : {}) };
  let total = 0;
  if (
    Object.keys(payload).some(
      (k) => !['content', 'embeds', 'templateId', 'imageId', 'buttons', 'layout', 'blocks', 'actionRows', 'allowedMentions'].includes(k)
    )
  ) {
    fail('Unsupported message fields');
  }
  if (payload.layout !== undefined && !['classic', 'components'].includes(payload.layout)) fail('Invalid message layout');
  if(payload.blocks!==undefined&&payload.layout==='components'){
    // Validate shared attachment/template identifiers even with native blocks.
    for(const key of ['templateId','imageId'])if(payload[key]!==undefined&&payload[key]!==''&&!isAssetId(payload[key])&&!(key==='imageId'&&externalImageURL(payload[key])))fail('Invalid '+key);
    if((payload.embeds??[]).length||(payload.buttons??[]).length||(payload.actionRows??[]).length)fail('Native components cannot be mixed with legacy embeds or buttons');
    return nativeComponents(payload.blocks,ctx,{classic,mentions,content:payload.content??'',imageId:payload.imageId});
  }
  if(payload.blocks!==undefined)fail('Native blocks require Components layout');
  const advanced = payload.layout === 'components' && !classic;
  const sectionsByEmbed = [];
  const embeds = (payload.embeds ?? []).map((raw) => {
    if (
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw) ||
      Object.keys(raw).some(
        (k) =>
          ![
            'title',
            'description',
            'color',
            'url',
            'author',
            'footer',
            'image',
            'thumbnail',
            'timestamp',
            'fields', 'sections', 'divider'
          ].includes(k)
      )
    ) {
      fail('Invalid embed or unsupported fields');
    }
    const e = {};
    const text = (k, n) => {
      if (raw[k]) {
        e[k] = txt(parse(raw[k], ctx), n, k);
        total += e[k].length;
      }
    };
    text('title', 256);
    text('description', 4096);
    if (raw.divider !== undefined && typeof raw.divider !== 'boolean') fail('Invalid divider setting');
    const sections = raw.sections ?? [];
    if (!Array.isArray(sections) || sections.length > 4) fail('Maximum four additional description blocks per embed');
    const rendered = sections.map(section => {
      if (!section || Object.keys(section).some(k => !['text','button'].includes(k))) fail('Invalid description block');
      const value = txt(parse(section.text, ctx), 1000, 'Description block');
      if (!value.trim()) fail('Description blocks cannot be empty');
      total += value.length;
      let button;
      if (section.button) {
        const { label, url: address, position } = section.button;
        if (!['side','bottom'].includes(position)) fail('Invalid button position');
        button = { type: 2, style: 5, label: txt(parse(label, ctx), 80, 'Button label'), url: url(parse(address, ctx), 'section button link'), position };
        if (!button.label) fail('Button label required');
      }
      return { text: value, button };
    });
    sectionsByEmbed.push({ sections: rendered, divider: raw.divider === true });
    if (!advanced && rendered.length) e.description = txt([e.description, ...rendered.map(b => b.text)].filter(Boolean).join('\n\n'), 4096, 'Description');
    if (raw.color !== undefined) {
      if (typeof raw.color !== 'number' && !/^#?[0-9a-f]{6}$/i.test(raw.color)) {
        fail('Invalid color');
      }
      const n =
        typeof raw.color === 'number'
          ? raw.color
          : Number.parseInt(String(raw.color).replace(/^#/, ''), 16);
      if (!Number.isInteger(n) || n < 0 || n > 0xffffff) {
        fail('Invalid color');
      }
      e.color = n;
    }
    const titleLink = parse(raw.url ?? '', ctx).trim();
    if (titleLink) e.url = url(titleLink, 'embed title link');
    for (const k of ['image', 'thumbnail']) {
      if (raw[k]?.url && parse(raw[k].url, ctx)) {
        e[k] = { url: mediaURL(parse(raw[k].url, ctx)) };
      }
    }
    if (raw.author?.name) {
      e.author = { name: txt(parse(raw.author.name, ctx), 256, 'Author') };
      total += e.author.name.length;
      const authorLink = parse(raw.author.url ?? '', ctx).trim();
      if (authorLink) e.author.url = url(authorLink, 'embed author link');
      if (raw.author.icon_url && parse(raw.author.icon_url,ctx)) {
        e.author.icon_url = mediaURL(parse(raw.author.icon_url, ctx));
      }
    }
    if (raw.footer?.text) {
      e.footer = { text: txt(parse(raw.footer.text, ctx), 2048, 'Footer') };
      total += e.footer.text.length;
      if (raw.footer.icon_url && parse(raw.footer.icon_url,ctx)) {
        e.footer.icon_url = mediaURL(parse(raw.footer.icon_url, ctx));
      }
    }
    if (raw.timestamp) {
      e.timestamp = new Date(raw.timestamp === true ? Date.now() : raw.timestamp).toISOString();
    }
    if (raw.fields) {
      if (!Array.isArray(raw.fields) || raw.fields.length > 25) {
        fail('Maximum 25 fields');
      }
      e.fields = raw.fields.map((f) => {
        const name = txt(parse(f.name, ctx), 256, 'Field name'),
          value = txt(parse(f.value, ctx), 1024, 'Field value');
        if (!name || !value) {
          fail('Fields cannot be empty');
        }
        total += name.length + value.length;
        return { name, value, inline: !!f.inline };
      });
    }
    if (
      !e.title &&
      !e.description &&
      !e.fields?.length &&
      !e.image &&
      !e.author &&
      !e.footer &&
      !e.thumbnail && !rendered.length
    ) {
      fail('Empty embed');
    }
    return e;
  });
  if (embeds.length > 10 || total > 6000) {
    fail('Maximum 10 embeds and 6000 combined embed characters');
  }
  for (const key of ['templateId', 'imageId']) {
    if (
      payload[key] !== undefined &&
      payload[key] !== '' &&
      (!isAssetId(payload[key]) && !(key==='imageId' && externalImageURL(payload[key])))
    ) {
      fail('Invalid ' + key);
    }
  }
  const rows=payload.actionRows??[];
  if(!Array.isArray(rows)||rows.length>5)fail('Maximum five action rows');
  const actionRows=rows.map((row,i)=>actionRow(row,ctx,'classic'+i));
  if(classic&&builderInteractive(actionRows))fail('Interactive action rows are not supported in managed panels');
  const buttons = payload.buttons ?? [];
  if (!Array.isArray(buttons) || buttons.length > 5) {
    fail('Maximum five link buttons');
  }
  const links = buttons.map((b) => ({
    type: 2,
    style: 5,
    label: txt(parse(b.label, ctx), 80, 'Button label'),
    url: url(parse(b.url, ctx), 'button link')
  }));
  if (links.some((b) => !b.label)) {
    fail('Button label required');
  }
  if (!content && !embeds.length && !payload.imageId && !links.length && !actionRows.length) {
    fail('Message cannot be empty');
  }
  if (advanced) {
    const components = [];
    const display = content => ({ type: 10, content });
    const separator = () => ({ type: 14, divider: true, spacing: 1 });
    const media = address => ({ type: 12, items: [{ media: { url: address } }] });
    const row = button => ({ type: 1, components: [button] });
    const link = ({ position, ...button }) => button;
    if (content) components.push(display(content));
    for (const [i, e] of embeds.entries()) {
      const blocks = [], info = sectionsByEmbed[i];
      if (e.author) blocks.push(e.author.icon_url ? { type:9, components:[display(e.author.name)], accessory:{ type:11, media:{url:e.author.icon_url} } } : display(e.author.name));
      if (e.title) {
        blocks.push(display('## ' + (e.url ? '[' + e.title + '](' + e.url + ')' : e.title)));
        if (info.divider) blocks.push(separator());
      }
      if (e.description) {
        const text = display(e.description.slice(0, 4000));
        blocks.push(e.thumbnail ? { type: 9, components: [text], accessory: { type: 11, media: { url: e.thumbnail.url } } } : text);
        if (e.description.length > 4000) blocks.push(display(e.description.slice(4000)));
      } else if (e.thumbnail) blocks.push(media(e.thumbnail.url));
      for (const block of info.sections) {
        if (info.divider && blocks.length) blocks.push(separator());
        if (block.button?.position === 'side') blocks.push({ type: 9, components: [display(block.text)], accessory: link(block.button) });
        else {
          blocks.push(display(block.text));
          if (block.button) blocks.push(row(link(block.button)));
        }
      }
      for (const field of e.fields ?? []) blocks.push(display('**' + field.name + '**\n' + field.value));
      if (e.image) blocks.push(media(e.image.url));
      const foot = [e.footer?.text, e.timestamp ? '<t:' + Math.floor(new Date(e.timestamp).getTime() / 1000) + ':f>' : ''].filter(Boolean).join(' · ');
      if (foot) {
        if (info.divider && blocks.length) blocks.push(separator());
        blocks.push(e.footer?.icon_url ? {type:9,components:[display('-# '+foot)],accessory:{type:11,media:{url:e.footer.icon_url}}} : display('-# ' + foot));
      }
      if (blocks.length > 30) fail('Maximum 30 blocks per container');
      if (blocks.length) components.push({ type: 17, accent_color: e.color ?? 0x378bff, components: blocks });
    }
    if (links.length) components.push({ type: 1, components: links });
    const count = nodes => nodes.reduce((n, node) => n + 1 + count(node.components ?? []) + (node.accessory ? 1 : 0), 0);
    components.push(...actionRows);
    if (count(components) > 36) fail('Component layout exceeds component budget; remove blocks or buttons');
    // Components V2 text displays can notify directly. If a token was placed
    // in a non-text location, make it visible in a dedicated text display.
    const hasTextMention = nodes => nodes.some(node =>
      (node.type === 10 && node.content?.includes(mention)) || hasTextMention(node.components ?? []));
    if (mentionId && !hasTextMention(components)) components.unshift(display(mention));
    if (count(components) > 36) fail('Component layout exceeds component budget; remove blocks or buttons');
    return { flags: 32768, components, allowedMentions };
  }
  // Standard embeds cannot contain accessory buttons; preserve links underneath.
  for (const { sections } of sectionsByEmbed) for (const section of sections) if (section.button) {
    const { position, ...button } = section.button;
    links.push(button);
  }
  if (links.length > 5 || actionRows.length+(links.length?1:0)>5) fail('Standard messages allow at most five action rows');
  // Classic embeds do not produce mention notifications by themselves.
  // Keep the existing embed and add the actual mention outside it only once.
  if (mentionId && !content.includes(mention)) {
    content = txt([mention, content].filter(Boolean).join('\n'), 2000, 'Content with user mention');
  }
  return {
    content,
    embeds,
    ...(links.length||actionRows.length ? { components: [...(links.length?[{ type: 1, components: links }]:[]),...actionRows] } : {}),
    allowedMentions
  };
}

export function validateTemplate(payload, options = {}) {
  const sample = Object.fromEntries(
    (options.owner ? [...variables,...advancedVariables,...(options.aliases??[])] : variables).map((v) => [
      v,
      (/(?:avatar|banner|icon|jump_url|image|thumbnail|link)$/.test(v))
        ? 'https://cdn.discordapp.com/embed/avatars/0.png'
        : /(?:^|\.)url$/.test(v)
          ? 'https://example.com/'
          : 'x'
    ])
  );
  sample['announcement.image']='https://cdn.discordapp.com/embed/avatars/0.png';
  sample['server.id'] = '123456789012345678';
  sample['user.id'] = '123456789012345678';
  sample['user.mention'] = '<@' + sample['user.id'] + '>';
  sample['server.member_count'] = 123;
  sample['server.member_count.ordinal'] = '123rd';
  sample['server.member_count_ordinal'] = '123rd';
  return renderMessage(payload, options.owner?ownerContext(sample):sample, options);
}
