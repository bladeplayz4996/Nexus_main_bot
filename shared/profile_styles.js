// Community-documented Discord guild-member name styles.
// These fields are not guaranteed by the public bot API contract.
export const nameFonts = Object.freeze({
  'Default': 11, Sakura: 3, Jellybean: 4, Modern: 6, Medieval: 7,
  '8Bit': 8, Vampyre: 10, Tempo: 12,
  'Monkey Bars': 13, Mainframe: 14, Headbang: 15, Journal: 16
});
export const nameEffects = Object.freeze({
  Solid: 1, Gradient: 2, Neon: 3, Toon: 4, Pop: 5, Glow: 6, Prism: 7, Gummy: 8
});
export const twoColors = effect => ['Gradient', 'Glow', 'Prism', 'Gummy'].includes(effect);
export const validStyleColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
