import {roastPayload} from '../features/roast_payload.js';
import { animalPicture } from '../features/animal_pictures.js';
import { jokeCategories, memeCategories } from '../features/fun_content_bank.js';
import { command, user, reply, target, string, text, requireThat } from './common.js';
import { randomInt } from 'node:crypto';
import { getJoke, getCompliment, getRoast, memeResponse } from '../features/fun_content.js';
import { socialAllowed } from '../features/social_relationships.js';
import { roleSafe, roleSafeForAssignment } from '../global_addons/permission_guard.js';

export default [
  command('joke', 'Enjoy a random joke or choose a favorite topic', [
    {
      type: 3,
      name: 'category',
      description: 'Choose a joke category (random by default)',
      required: false,
      choices: jokeCategories
    }
  ], async i => {
    const joke = await getJoke(i.guildId, undefined, text(i, 'category') ?? 'random');
    const category = jokeCategories.find(c => c.value === joke.category)?.name ?? 'Random';
    return reply(i, {
      embeds: [{
        ...(joke.title ? {title:joke.title} : {}),
        description: joke.text,
        color: 0xd9ae6a,
        footer: { text: 'NEXUS・Fun Media' }
      }]
    });
  }),
  command('meme', 'Get a random text or picture meme', [
    {
      type: 3,
      name: 'type',
      description: 'Choose a meme format (random by default)',
      required: false,
      choices: [
        { name: 'Random', value: 'random' },
        { name: 'Text meme', value: 'text' },
        { name: 'Picture meme', value: 'image' }
      ]
    },
    { type: 3, name: 'category', description: 'Choose a meme topic; omit for a random topic', required: false, choices: memeCategories }
  ], async (i) => reply(i, await memeResponse(i.guildId, text(i, 'type') ?? 'random', undefined, text(i,'category') ?? 'random'))),
  command('roast', 'A lighthearted fictional roast', [user('user', false)], async (i) => {
    const u = target(i);
    if (u.id !== i.user.id) {
      requireThat(await socialAllowed(i.guildId, u.id), 'Recipient has not opted in to friendly actions');
    }
    return reply(i, roastPayload(u.id,getRoast(i.guildId),0xd9ae6a));
  }),
  command('compliment', 'A kind compliment', [user('user', false)], (i) =>
    reply(i, {
      content: '<@'+target(i).id+'>', allowedMentions:{parse:[],users:[target(i).id],repliedUser:false},
      embeds: [{
        description: '**' + target(i).username + '** — ' + getCompliment(i.guildId),
        color: 0x35c98a
      }]
    })
  ),
  command('wanted', 'Fictional wanted poster', [user('user', false)], (i) =>
    reply(i, {
      embeds: [
        {
          title: 'WANTED: ' + target(i).username,
          description: 'For spreading good vibes. Reward: an imaginary high five.',
          image: { url: target(i).displayAvatarURL({ size: 512 }) },
          color: 0xffbc70
        }
      ]
    })
  ),
  command('color', 'Random RGB/HEX color', [], (i) => {
    const c = randomInt(0x1000000);
    return reply(i, {
      embeds: [
        {
          title: '#' + c.toString(16).padStart(6, '0').toUpperCase(),
          description: 'RGB ' + [(c >> 16) & 255, (c >> 8) & 255, c & 255].join(', '),
          color: c
        }
      ]
    });
  }),
  command('colorgrid', 'Color palette', [], (i) =>
    reply(i, {
      embeds: [
        {
          title: 'Nexus palette',
          description: '🟦 #378BFF\n🟩 #22C55E\n🟨 #FACC15\n🟥 #F87171\n🟪 #A78BFA',
          color: 0x378bff
        }
      ]
    })
  ),
  command('colorrole', 'Select an administrator-configured color role', [], async (i) => {
    const r = i.guild.roles.cache.find((x) => x.name === 'Nexus Blue');
    requireThat(
      roleSafe(i.guild, r) && r.color === 0x378bff,
      'Administrator must create a safe role named Nexus Blue with the exact Nexus blue color'
    );
    requireThat(r.permissions.bitfield === 0n, 'Color role must have no permissions');
    requireThat(await roleSafeForAssignment(i.guild, r), 'Role is reserved for dashboard access');
    await i.member.roles.add(r);
    await reply(i, 'Nexus Blue assigned');
  }),
  ...['dog', 'cat', 'fox', 'panda', 'bird'].map(name =>
    command(name, 'Get a random ' + name + ' picture with a reliable image attachment', [], async i =>
      reply(i, await animalPicture(name, i.guildId)))
  )
];
