import {styleOutput} from '../features/owner_studio.js';
import {context} from './variable_parser.js';
import { MessageFlags } from 'discord.js';
import { richResponse } from './response_style.js';

// Public by default. These exceptions can expose personal information,
// staff-only records, secrets, private channels or consent preferences.
// The root command names also cover their subcommands.
const privateRoots = new Set([
  'privacy', 'note', 'reason', 'ignore', 'purne', 'remindme', 'announce', 'afk',
  'bookmark',
  'settings',
  'case',
  'warnings',
  'clearwarns',
  'warn',
  'ban',
  'softban',
  'kick',
  'timeout',
  'unmute',
  'unban',
  'backup',
  'servertag',
  'purge',
  'purgetype',
  'ticket',
  'ticketclose',
  'remind',
  'birthday',
  'birthday-remove',
  'verify',
  'rob-optin',
  'credit',
  'debit', 'coin', 'add', 'social', 'bond', 'manage', 'form', 'sticker', 'role'
]);

const privatePaths = new Set([
  'translate.setting',
  'invite.view', 'invite.oauth2', 'invite.vanity', 'info.server-tag', 'social.letter', 'social.propose', 'auto.roast.add', 'auto.roast.remove', 'auto.roast.list', 'auto.roast.on', 'auto.roast.off', 'trigger.add', 'trigger.view', 'trigger.remove',
  'lb.add-level',
  'server.rescue-issue',
  'server.rescue-use',
  'server.appeal',
  'server.report',
  'server.manage.amend',
  'server.manage.evidence',
  'server.manage.materials',
  'server.manage.note',
  'server.manage.history',
  'server.manage.tempban',
  'nexus.earn.trade-offer',
  'nexus.earn.trade-accept',
  'nexus.earn.trade-cancel',
  'server.auction.credits',
  'server.auction.claim'
]);

// These commands already post their real public output in the destination
// channel. Keep only the duplicate acknowledgement private.
const separatePublicPosts = new Set(['poll', 'giveaway', 'suggest']);

export function privateCommand(path) {
  const root = path.split('.')[0];
  return (
    privateRoots.has(root) ||
    privatePaths.has(path) ||
    path.startsWith('auto.wlcm.') || path.startsWith('auto.selfroast.') || path.startsWith('auto.roast.') || path.startsWith('suggest.') ||
    separatePublicPosts.has(path) ||
    path.startsWith('nexus.support.') ||
    path.startsWith('social.bonds.') || path.startsWith('colour.role.')
  );
}

export function privateContextCommand(name) {
  // Only the public profile viewer is intentionally shared.
  return name !== 'NEXUS User Profile';
}

export function deferVisibility(isPrivate) {
  return isPrivate ? { flags: MessageFlags.Ephemeral } : {};
}

// An already-deferred message cannot change its ephemeral flag. Resolve a
// public loading reply with a harmless notice BEFORE sending a private
// follow-up, otherwise Discord can treat the follow-up as the original reply.
// Never edit an existing public game or component message on failure.
export async function sendInteractionError(interaction, message, path=null) {
  const styledError=path?styleOutput('error:'+path,richResponse(message,true),context(interaction.guild,interaction.user,interaction.channel,{'command.name':path,'command.error':message})):richResponse(message,true);
  const privatePayload = {
    ...styledError,
    flags: MessageFlags.Ephemeral | (Number(styledError.flags)||0)
  };

  if (interaction.isAutocomplete?.()) {
    return;
  }

  if (!interaction.deferred && !interaction.replied) {
    return interaction.reply(privatePayload);
  }

  if (interaction.deferred && !interaction.replied && interaction.ephemeral === true) {
    return interaction.editReply({
      ...styledError,
      ...(!styledError.flags ? {content:styledError.content??'',components:styledError.components??[]} : {})
    });
  }

  if (interaction.deferred && !interaction.replied && interaction.ephemeral === false) {
    // If this edit fails, don't risk posting private details as the public
    // deferred reply through the follow-up endpoint.
    await interaction.editReply({
      ...richResponse('This command could not be completed. Check your private response.', true),
      content: '',
      components: []
    });
    await interaction.followUp(privatePayload);
    await interaction.deleteReply().catch(() => {});
    return;
  }

  // Already answered, or acknowledged via deferUpdate: a new private error
  // does not overwrite the public response or the shared game state.
  return interaction.followUp(privatePayload);
}
