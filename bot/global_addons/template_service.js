import {defaultImageCategories,imageCategoryKey,imageCategories,validLibraryPaint} from '../../shared/image_categories.js';
import {cardBackground} from '../features/card_paint.js';
import {imageCDNs, externalImageURL, libraryId} from '../../shared/image_sources.js';
import { downloadAnimalImage } from '../features/image_download.js';
import { q, getDatabase, sqlTx } from './db.js';
import { renderMessage } from './embed_renderer.js';
import { AppError } from './error_logger.js';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export async function resolveTemplate(guildId, message) {
  if (!message?.templateId) {
    return message;
  }
  const row = (await q('record.get', [guildId, 'templates', message.templateId])).rows[0];
  // Snapshot fallback is retained when a template is deleted.
  const { templateId, ...fallback } = message;
  if (!row) {
    return fallback;
  }
  const { templateId: ignored, ...source } = row.data.message;
  return source;
}

export async function imageBytes(guildId, id) {
  if (!id) {
    return null;
  }
  if(externalImageURL(id,{fetchable:true})) {
    try { return await downloadAnimalImage(id,imageCDNs,5000,{format:'png',maxSize:2048}); } catch { return null; }
  }
  const row = await getDatabase().collection('image_library').findOne({ guild_id: guildId, id });
  return row
    ? Buffer.isBuffer(row.content)
      ? row.content
      : Buffer.from(row.content.buffer ?? row.content)
    : null;
}

export async function renderGuildMessage(message, ctx = {}, options = {}) {
  const resolved = ctx['server.id'] ? await resolveTemplate(ctx['server.id'], message) : message;
  const payload = renderMessage(resolved, ctx, options);
  const files=[], refs=new Map();
  // Replace internal media references with message-local attachments. Never
  // resolve a library reference outside the originating Discord guild.
  async function resolveMedia(node) {
    if(!node||typeof node!=='object')return;
    for(const [key,value] of Object.entries(node)){
      const id=libraryId(value);
      if(id&&['url','icon_url'].includes(key)){
        if(!ctx['server.id'])throw new AppError('Library images require a server context.');
        if(!refs.has(id)){
          const data=await imageBytes(ctx['server.id'],id);
          if(!data)throw new AppError('A selected image is no longer available. Replace it in the message editor.');
          const name='nexus-library-'+id+'.png';refs.set(id,name);files.push({attachment:data,name});
        }
        node[key]='attachment://'+refs.get(id);
      }else if(value&&typeof value==='object')await resolveMedia(value);
    }
  }
  await resolveMedia(payload.embeds);await resolveMedia(payload.components);
  if(resolved?.imageId){
    const direct=externalImageURL(resolved.imageId);
    if(direct){
      if(payload.flags===32768)payload.components.push({type:12,items:[{media:{url:direct}}]});
      else if((payload.embeds??[]).length<10)payload.embeds.push({image:{url:direct}});
      else throw new AppError('Remove an embed before attaching another external image.');
    }else {
      const data=await imageBytes(ctx['server.id'],resolved.imageId);
      if(data){files.push({attachment:data,name:'nexus-image.png'});if(payload.flags===32768)payload.components.push({type:12,items:[{media:{url:'attachment://nexus-image.png'}}]});}
    }
  }
  if(files.length>10)throw new AppError('A Discord message can include at most ten attached files.');
  if(files.length)payload.files=files;
  return payload;
}

export async function imageList(guildId) {
  return getDatabase()
    .collection('image_library')
    .find({ guild_id: guildId }, { projection: { _id: 0, content: 0 } })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function listImageCategories(guildId){
 const rows=await getDatabase().collection('image_categories').find({guild_id:guildId},{projection:{_id:0,id:1}}).toArray();
 return imageCategories(rows.map(r=>r.id));
}
export async function createImageCategory(guildId,name){
 const id=imageCategoryKey(name);
 if(!id||defaultImageCategories.includes(id))throw new AppError('Choose a unique category name (1–32 letters, digits, spaces or hyphens)');
 await sqlTx(async db=>{
  const col=db.collection('image_categories');
  if(await col.findOne({guild_id:guildId,id}))throw new AppError('Category already exists',409);
  if(await col.countDocuments({guild_id:guildId})>=50)throw new AppError('Maximum 50 custom image categories');
  await col.insertOne({guild_id:guildId,id,createdAt:new Date()});
 });
 return {id};
}
async function checkedCategory(guildId,category){
 const id=imageCategoryKey(category);
 if(!id||!defaultImageCategories.includes(id)&&!(await getDatabase().collection('image_categories').findOne({guild_id:guildId,id})))throw new AppError('Invalid image category');
 return id;
}
export async function uploadImage(guildId, name, base64, category = 'general', paint=null) {
  category=await checkedCategory(guildId,category);
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 80 ||
    typeof base64 !== 'string' ||
    base64.length > 4000000 ||
    !/^[a-zA-Z0-9+/]+={0,2}$/.test(base64)
  ) {
    throw new AppError('Invalid image or name');
  }
  let data;
  try {
    const input = Buffer.from(base64, 'base64'),
      img = sharp(input, { limitInputPixels: 12000000, failOn: 'error' });
    const meta = await img.metadata();
    if (!['png', 'jpeg', 'webp'].includes(meta.format)) {
      throw Error();
    }
    data = await img
      .rotate()
      .resize(1280, 720, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch {
    throw new AppError('Upload a valid PNG, JPEG or WebP image under 3 MB');
  }
  if (data.length > 1500000) {
    throw new AppError('Optimized image is too large; use a smaller image');
  }
  const id = randomUUID();
  await sqlTx(async (db, session) => {
    await db
      .collection('guilds')
      .updateOne({ id: guildId }, { $inc: { image_serial: 1 } }, { session });
    const col = db.collection('image_library');
    await col.insertOne(
      {
        guild_id: guildId,
        id,
        name: name.trim(),
        category,
        ...(paint?{paint}:{}),
        content: data,
        bytes: data.length,
        createdAt: new Date()
      },
      { session }
    );
  });
  return { id };
}

export async function editImage(guildId, id, name, category) {
  if(category!==undefined)category=await checkedCategory(guildId,category);
  if (typeof name !== 'string' || !name.trim() || name.length > 80) {
    throw new AppError('Invalid name');
  }
  const r = await getDatabase()
    .collection('image_library')
    .updateOne({ guild_id: guildId, id }, { $set: { name: name.trim(), ...(category?{category}:{}) } });
  if (!r.matchedCount) {
    throw new AppError('Image not found', 404);
  }
}

export async function removeImage(guildId, id) {
  await getDatabase().collection('image_library').deleteOne({ guild_id: guildId, id });
}

// Store validated snapshots from approved public image CDNs, never arbitrary URLs.
export async function uploadImageLink(guildId,name,url,category) {
  const hosts=imageCDNs;
  let data;
  try{data=await downloadAnimalImage(url,hosts,5000);}catch{throw new AppError('Image unavailable. Use a public HTTPS link on a supported image CDN or upload the file.');}
  return uploadImage(guildId,name,data.toString('base64'),category);
}

export async function createPaletteImage(guildId,name,category,paint){
 if(!validLibraryPaint(paint))throw new AppError('Choose two Gradient or five Prism colors and a valid angle');
 const png=await cardBackground(960,540,{backgroundPaint:paint},'#000000');
 return uploadImage(guildId,name,png.toString('base64'),category??paint.mode,paint);
}
