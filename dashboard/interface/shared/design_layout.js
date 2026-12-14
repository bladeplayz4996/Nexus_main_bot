import {durationPolicy} from '../../../shared/durations.js';
// Presentation-only grouping from the NEXUS 10.0 raw visual specification.
// Never use these display groups as authorization scopes.
import cardSpec from './design_cards.json';

export function designCards(moduleKey, entries) {
  const remaining = new Map(entries);
  const result = [];
  if(remaining.has('enabled')){result.push(['Enable feature',[['enabled',remaining.get('enabled')]]]);remaining.delete('enabled');}
  for (const [title, keys] of cardSpec[moduleKey] ?? []) {
    const fields = keys.filter(key => remaining.has(key)).map(key => {
      const entry = [key, remaining.get(key)];
      remaining.delete(key);
      return entry;
    });
    if (fields.length) result.push([title==='Activation & delivery'?'Settings':title, fields]);
  }
  // Future registry fields must not vanish from the dashboard.
  if (remaining.size) result.push(['Additional settings', [...remaining]]);
  return result;
}

import { navigationV11, visibleNavigation } from './navigation_v11.js';
export const pageFamilies = Object.values(navigationV11).flat().map(([label,...pages])=>({label,pages}));
export const routeFamily = page => pageFamilies.find(f => f.pages.includes(page));
export function visiblePageFamilies(navigation) {return Object.values(visibleNavigation(navigation)).flat();}
export function fieldIssue(field, value) {
  if (field.type==='number' && (!Number.isSafeInteger(value) || value<field.min || value>field.max)) return durationPolicy(field.label,field)?'Enter a valid duration within the permitted range.':'Enter a whole number between '+field.min+' and '+field.max+'.';
  if (field.type==='select' && !field.choices.includes(value)) return 'Choose an available option.';
  if (['text','optional_text'].includes(field.type) && typeof value==='string' && value.length>field.max) return 'Maximum '+field.max+' characters.';
  if (/HEX$/i.test(field.label) && value && !/^#[0-9a-f]{6}$/i.test(value)) return 'Enter a six-digit HEX color.';
  return '';
}
export function cardHelp(title) {
  return ({
    'Settings':'Configure this feature’s behavior.',
    'Message composition':'Customize the Discord message, embed and supported variables.',
    'Background & appearance':'Choose image sources, colors and visual treatment for the actual rendered card.',
    'Member avatar':'Set avatar visibility, position and appearance.',
    'Display name styling':'Choose a font, effect and color palette independently. Discord controls the final rendering.',
    'Typography & positioning':'Adjust text layout and readability.',
    'Access & exclusions':'Choose eligible resources and exclusions using live server selections.',
    'Timing & limits':'Configure intervals, cooldowns and boundaries for this feature.',
    'Progress indicator':'Customize how progress is displayed on the rendered card.',
    'Additional settings':'Fine-tune the remaining feature behavior.',
    'Profile name':'Set the displayed Nexus name or restore the Discord default.',
    'Avatar':'Choose the bot profile image.',
    'Banner':'Customize the profile background image.',
    'About me':'Update the profile biography.',
    'Robbery':'Balance robbery success, losses and cooldowns.',
    'Successful command rewards':'Control payouts for successful economy actions.',
    'Crime reward balancing':'Set crime payouts, chances and penalties.',
    'Work outcomes':'Configure earnings from work actions.',
    'Fixed periodic rewards':'Set recurring reward amounts and claim intervals.',
  })[title] ?? 'Additional controls and defaults.';
}
