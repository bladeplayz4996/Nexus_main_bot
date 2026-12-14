import sharp from 'sharp';

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const maxImageBytes = 5 * 1024 * 1024;
const requestTimeout = 3000;

function validURL(raw, hosts) {
  if (typeof raw !== 'string' || raw.length > 2000) throw new Error('Invalid image URL');
  const u = new URL(raw);
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !(hosts.includes(u.hostname)||(hosts.includes('*.archive.org')&&u.hostname.endsWith('.archive.org')))) {
    throw new Error('Untrusted image host');
  }
  return u;
}

// Only load validated image bytes. Reject oversized data, HTML error pages, SVG,
// unsafe redirects, and compressed images that would decode into huge rasters.
export async function downloadAnimalImage(raw, hosts, timeoutMs = requestTimeout, { format = 'jpeg', maxSize = 1024 } = {}) {
  let url = validURL(raw, hosts);
  const signal = AbortSignal.timeout(timeoutMs);
  let response;
  for (let hop = 0; hop <= 2; hop++) {
    response = await fetch(url, {
      signal,
      redirect: 'manual',
      headers: { Accept: 'image/jpeg,image/png,image/webp,image/gif,image/avif', 'User-Agent': 'NEXUSBot/17.1.0' }
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location || hop === 2) throw new Error('Invalid image redirect');
    url = validURL(new URL(location, url).href, hosts);
  }
  if (!response.ok || !imageTypes.has((response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase())) {
    await response.body?.cancel();
    throw new Error('Provider did not return a supported image');
  }
  if (Number(response.headers.get('content-length')) > maxImageBytes || !response.body) {
    await response.body?.cancel();
    throw new Error('Image is too large');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let count = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.length;
    if (count > maxImageBytes) {
      await reader.cancel();
      throw new Error('Image is too large');
    }
    chunks.push(Buffer.from(value));
  }
  const image = sharp(Buffer.concat(chunks), { limitInputPixels: 20_000_000, failOn: 'error', animated: false });
  const metadata = await image.metadata();
  if (!['jpeg', 'png', 'webp', 'gif', 'heif'].includes(metadata.format)) throw new Error('Unsupported image format');
  const output=image.rotate().resize({ width:maxSize,height:maxSize,fit:'inside',withoutEnlargement:true });
  return format==='png' ? output.png().toBuffer() : output.flatten({background:'#ffffff'}).jpeg({quality:83,mozjpeg:true}).toBuffer();
}

