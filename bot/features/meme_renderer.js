import sharp from 'sharp';
import { randomInt } from 'node:crypto';

const themes = [
  ['#10192d', '#223e64', '#48baff', '#a1edff'],
  ['#1e162e', '#56347a', '#c28cff', '#f4baff'],
  ['#0b2928', '#1b5653', '#36deb2', '#abffdb'],
  ['#30201d', '#844a37', '#ffa967', '#ffe5ab'],
  ['#15253d', '#37446c', '#ecb8ff', '#ffdf9c']
];

import {xmlCardText as xml,graphemes} from './card_text.js';

function wrap(text, limit = 34) {
  const rows = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    if (line && graphemes(line + ' ' + word).length > limit) {
      rows.push(line);
      line = word;
    } else {
      line += (line ? ' ' : '') + word;
    }
  }
  if (line) rows.push(line);
  return rows.slice(0, 4);
}

function caption(text, x, y) {
  const rows = wrap(text);
  return '<text x="' + x + '" y="' + y + '" fill="#f7faff" font-family="sans-serif" font-size="30" font-weight="700">' +
    rows.map((row, i) => '<tspan x="' + x + '" dy="' + (i ? 37 : 0) + '">' + xml(row) + '</tspan>').join('') +
    '</text>';
}

// Original vector mascot, not downloaded artwork. Each expression has independent poses.
function mascot(x, y, accent, surprised, pose) {
  const eye = surprised
    ? '<circle cx="-29" cy="-9" r="11"/><circle cx="29" cy="-9" r="11"/>'
    : '<rect x="-38" y="-15" width="18" height="11" rx="5"/><rect x="20" y="-15" width="18" height="11" rx="5"/>';
  const mouth = surprised
    ? '<ellipse cy="22" rx="13" ry="17" fill="' + accent + '"/>'
    : '<path d="M -16 21 Q 0 34 16 21" fill="none" stroke="' + accent + '" stroke-width="6" stroke-linecap="round"/>';
  return '<g transform="translate(' + x + ' ' + y + ') rotate(' + pose + ')">' +
    '<path d="M0 -75 V-101" stroke="' + accent + '" stroke-width="7" stroke-linecap="round"/>' +
    '<circle cy="-105" r="10" fill="' + accent + '"/>' +
    '<rect x="-78" y="-68" width="156" height="124" rx="39" fill="#07121f" stroke="' + accent + '" stroke-width="6"/>' +
    '<rect x="-61" y="-48" width="122" height="85" rx="26" fill="#172a40"/>' +
    '<g fill="' + accent + '">' + eye + '</g>' + mouth +
    '<rect x="-47" y="63" width="94" height="56" rx="22" fill="#07121f" stroke="' + accent + '" stroke-width="5"/>' +
    '<path d="M-11 78 H11 L0 100 Z" fill="' + accent + '"/>' +
    '<path d="M-54 78 L-88 ' + (surprised ? '32' : '105') + ' M54 78 L88 ' + (surprised ? '32' : '105') + '" stroke="' + accent + '" stroke-width="10" stroke-linecap="round"/>' +
    '</g>';
}

export async function renderMeme(first, second, theme = randomInt(themes.length)) {
  const [background, panel, accent, highlight] = themes[theme % themes.length];
  const flip = randomInt(2) === 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="660" viewBox="0 0 960 660">
    <defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${background}"/><stop offset="1" stop-color="#060a13"/></linearGradient></defs>
    <rect width="960" height="660" rx="26" fill="url(#bg)"/>
    <rect x="24" y="24" width="912" height="280" rx="22" fill="${panel}"/>
    <rect x="24" y="324" width="912" height="280" rx="22" fill="${panel}"/>
    <rect x="24" y="24" width="8" height="280" rx="4" fill="${accent}"/>
    <rect x="24" y="324" width="8" height="280" rx="4" fill="${highlight}"/>
    <circle cx="172" cy="164" r="116" fill="${background}" opacity=".65"/>
    <circle cx="172" cy="464" r="116" fill="${background}" opacity=".65"/>
    ${mascot(172, 157, accent, false, flip ? -7 : 4)}
    ${mascot(172, 457, highlight, true, flip ? 8 : -5)}
    <text x="324" y="89" font-family="sans-serif" font-size="20" fill="${highlight}" letter-spacing="3">EXPECTATION</text>
    ${caption(first, 324, 152)}
    <text x="324" y="389" font-family="sans-serif" font-size="20" fill="${highlight}" letter-spacing="3">REALITY</text>
    ${caption(second, 324, 452)}
    <text x="44" y="640" fill="${highlight}" font-size="18" font-family="sans-serif" font-weight="700" letter-spacing="4">NEXUS • MEME LAB</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}
