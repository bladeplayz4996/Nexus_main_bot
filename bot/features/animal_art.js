import {xmlCardText} from './card_text.js';
import sharp from 'sharp';
import { randomInt } from 'node:crypto';

// Original vector illustrations; used only when a provider photo is unavailable.
const palettes = [
  ['#112841', '#57b9f5', '#bceaff'],
  ['#18392f', '#59d4b1', '#d0fff0'],
  ['#382840', '#c39af8', '#ffe3f9'],
  ['#3d2e1e', '#f7ba6b', '#fff1c6']
];

const eyes = '<ellipse cx="-43" cy="-10" rx="11" ry="16" fill="#202838"/><ellipse cx="43" cy="-10" rx="11" ry="16" fill="#202838"/><circle cx="-46" cy="-15" r="4" fill="#fff"/><circle cx="40" cy="-15" r="4" fill="#fff"/>';
const mouth = '<path d="M0 28 q -16 24 -32 7 M0 28 q 16 24 32 7" fill="none" stroke="#202838" stroke-width="5" stroke-linecap="round"/>';

const animals = {
  dog: `
    <ellipse cx="-103" cy="-29" rx="43" ry="92" transform="rotate(-15 -103 -29)" fill="#8f542c"/>
    <ellipse cx="103" cy="-29" rx="43" ry="92" transform="rotate(15 103 -29)" fill="#8f542c"/>
    <ellipse rx="112" ry="100" fill="#e7af70"/>
    <ellipse cy="39" rx="66" ry="48" fill="#f8dfbc"/>
    ${eyes}<ellipse cy="20" rx="18" ry="13" fill="#202838"/>${mouth}
  `,
  cat: `
    <path d="M-105 -40 L-115 -140 L-30 -85 M105 -40 L115 -140 L30 -85" fill="#d5a176" stroke="#a66a46" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-91 -76 L-100 -119 L-58 -88 M91 -76 L100 -119 L58 -88" fill="#f5aeaf"/>
    <ellipse rx="115" ry="94" fill="#e8bc91"/>
    <ellipse cy="40" rx="62" ry="37" fill="#fff0da"/>
    ${eyes}<path d="M-12 17 Q0 36 12 17Z" fill="#c57881"/>${mouth}
    <path d="M-75 25 l-55 -12 m57 24 l-58 10 M75 25 l55 -12 m-57 24 l58 10" stroke="#695246" stroke-width="3" stroke-linecap="round"/>
  `,
  fox: `
    <path d="M-105 -36 L-124 -140 L-20 -85 M105 -36 L124 -140 L20 -85" fill="#d9682d" stroke="#913b18" stroke-width="6" stroke-linejoin="round"/>
    <path d="M-93 -70 L-107 -115 L-46 -82 M93 -70 L107 -115 L46 -82" fill="#443646"/>
    <path d="M-114 -32 Q-95 -104 0 -100 Q95 -104 114 -32 Q126 39 0 101 Q-126 39 -114 -32" fill="#e98545"/>
    <path d="M-110 0 Q-48 -11 0 52 Q48 -11 110 0 Q107 50 0 101 Q-107 50 -110 0" fill="#fff0d8"/>
    ${eyes}<ellipse cy="34" rx="17" ry="11" fill="#202838"/>${mouth}
  `,
  panda: `
    <circle cx="-83" cy="-79" r="44" fill="#242a36"/><circle cx="83" cy="-79" r="44" fill="#242a36"/>
    <ellipse rx="116" ry="100" fill="#fff9eb"/>
    <ellipse cx="-43" cy="-10" rx="31" ry="40" transform="rotate(-22 -43 -10)" fill="#303642"/>
    <ellipse cx="43" cy="-10" rx="31" ry="40" transform="rotate(22 43 -10)" fill="#303642"/>
    <circle cx="-43" cy="-10" r="10" fill="#fff"/><circle cx="43" cy="-10" r="10" fill="#fff"/>
    <circle cx="-43" cy="-10" r="5" fill="#202838"/><circle cx="43" cy="-10" r="5" fill="#202838"/>
    <ellipse cy="31" rx="18" ry="12" fill="#202838"/>${mouth}
  `,
  capybara: `<circle cx="-80" cy="-76" r="28" fill="#936542"/><circle cx="80" cy="-76" r="28" fill="#936542"/><rect x="-105" y="-90" width="210" height="185" rx="65" fill="#b18a60"/>${eyes}<ellipse cy="25" rx="55" ry="34" fill="#d6b18a"/><ellipse cy="15" rx="20" ry="10" fill="#302920"/>${mouth}`,
  insect: `<ellipse cy="20" rx="90" ry="110" fill="#c45c65"/><path d="M0 -60v180" stroke="#252837" stroke-width="10"/><circle cx="-40" cy="0" r="15"/><circle cx="40" cy="0" r="15"/><circle cx="-40" cy="58" r="15"/><circle cx="40" cy="58" r="15"/><circle cy="-85" r="42" fill="#333b48"/><circle cx="-15" cy="-93" r="6" fill="white"/><circle cx="15" cy="-93" r="6" fill="white"/>`,
  bird: `
    <ellipse cy="34" rx="110" ry="93" fill="#619db7"/>
    <ellipse cx="-73" cy="47" rx="48" ry="64" transform="rotate(-24 -73 47)" fill="#397d9d"/>
    <ellipse cx="73" cy="47" rx="48" ry="64" transform="rotate(24 73 47)" fill="#397d9d"/>
    <ellipse cy="-33" rx="91" ry="80" fill="#9ad6d5"/>
    <path d="M-25 -104 Q-12 -146 14 -125 Q19 -111 27 -105" fill="#9ad6d5"/>
    ${eyes}<path d="M-24 14 Q0 4 24 14 L0 39Z" fill="#ffb14e" stroke="#cc7f32" stroke-width="3"/>
  `
};

export async function renderAnimalArt(species) {
  if (!Object.hasOwn(animals, species)) throw new Error('Unknown animal');
  const [background, accent, light] = palettes[randomInt(palettes.length)];
  const name = species[0].toUpperCase() + species.slice(1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <defs><radialGradient id="glow"><stop stop-color="${accent}" stop-opacity=".45"/><stop offset="1" stop-color="${background}"/></radialGradient></defs>
    <rect width="800" height="600" fill="${background}"/>
    <circle cx="400" cy="285" r="290" fill="url(#glow)"/>
    <circle cx="400" cy="285" r="200" fill="none" stroke="${accent}" stroke-opacity=".45" stroke-width="2"/>
    <path d="M94 112h64 M126 80v64 M650 415h54 M677 388v54" stroke="${light}" stroke-width="4" stroke-linecap="round" opacity=".55"/>
    <g transform="translate(400 286) scale(1.35)">${animals[species]}</g>
    <text x="400" y="520" text-anchor="middle" font-family="sans-serif" font-size="32" font-weight="bold" fill="${light}">${xmlCardText(name)}</text>
    <text x="400" y="551" text-anchor="middle" font-family="sans-serif" font-size="15" letter-spacing="3" fill="${light}">NEXUS • ANIMAL CLUB</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
