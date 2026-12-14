import {miniInteraction} from '../features/minigames_extra.js';
import {colourRoleInteraction} from '../features/colour_roles.js';
import {leaderboardInteraction} from '../features/leaderboard_card.js';
import {calendarInteraction} from '../features/calendar_panels.js';
import { statsInteraction } from '../features/stats_v11.js';
import { colourInteraction } from '../features/next_content.js';
import { helpInteraction } from '../features/help_directory.js';
import { marketInteraction } from '../features/shop_market.js';
import { ticketControl, ticketPanelInteraction } from '../features/support_panels.js';
import { arcadeInteraction } from '../features/arcade.js';
import { puzzleInteraction } from '../features/legendary_games.js';
import { rolePanelInteraction } from '../features/role_panels.js';
import { communityInteraction } from '../features/community_feature.js';
import { gameButton, c4Button } from '../commands/games_cmds.js';
import { giveawayButton } from '../features/messaging_events_feature.js';

// Route button, select-menu and modal custom IDs to their feature handlers.
export async function component(i) {
  if (/^nx:mini(?:answer)?:/.test(i.customId)) return miniInteraction(i);
  if (i.customId.startsWith('nx:colourrole:')) return colourRoleInteraction(i);
  if (i.customId.startsWith('nx:leaderboard:')) return leaderboardInteraction(i);
  if (i.customId.startsWith('nx:colour:')) return colourInteraction(i);
  if (i.customId.startsWith('nx:stats:')) return statsInteraction(i);
  if (i.customId.startsWith('nx:help:')) return helpInteraction(i);
  if (i.customId.startsWith('nx:shop:')) return marketInteraction(i);
  if (i.customId.startsWith('nx:pet:')) return i.reply({content:'This interaction is no longer available.',flags:64});
  if (i.customId.startsWith('nx:fish:')) return i.reply({content:'Fishing has been retired. Your existing records are preserved.',flags:64});
  if (/^nx:ticket(?:close|ctl):/.test(i.customId)) return ticketControl(i);
  if (/^nx:ticket(?:panel|answer):/.test(i.customId)) {
    return ticketPanelInteraction(i);
  }
  if (i.customId.startsWith('nx:arc:')) {
    return arcadeInteraction(i);
  }
  if (/^nx:lg(?:answer)?:/.test(i.customId)) {
    return puzzleInteraction(i);
  }
  if (i.customId.startsWith('nx:rolepanel:')) {
    return rolePanelInteraction(i);
  }
  if (i.customId.startsWith('nx:c4:')) {
    return c4Button(i);
  }
  if (i.customId.startsWith('nx:ttt:')) {
    return gameButton(i);
  }
  if(/^nx:calendar(?:select)?:/.test(i.customId))return calendarInteraction(i);
  if (i.customId.startsWith('nx:giveaway:')) {
    return giveawayButton(i);
  }
  return communityInteraction(i);
}
