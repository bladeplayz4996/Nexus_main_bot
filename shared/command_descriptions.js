// Original Nexus voice: brief, lively and direct. Staff actions stay explicit.
// Each key is the stable full command path; no execution/routing data lives here.
const entries = `
studio|Explore a message module published by the Nexus owner.
softban|Clean up a member's recent messages with a ban and immediate unban.
kick|Kick a member and log the reason.
unban|Give a banned member another chance using their user ID.
case|Look up a moderation case by number.
slowmode|Give this chat a little breathing room.
unlock|Reopen a channel locked by Nexus.
ban|Manage server bans and look up banned members.
ban.add|Ban a member and log why.
ban.list|See who's banned from this server.
ban.check|Look up a ban, its reason and who issued it.
warn|Manage warnings and warning points.
warn.add|Give a member a warning.
warn.list|Check a member's active warnings.
warn.clear|Clear all active warnings for a member.
warn.remove|Remove one warning by case number.
lock|Lock a channel or see which ones are locked.
lock.channel|Stop members from chatting in this channel.
lock.list|See the channels Nexus has locked.
purne|Clean up recent messages in bulk.
purne.type|Delete recent bot or human messages.
purne.user|Clear recent messages from a member or this channel.
note|Keep private staff notes about members.
note.add|Leave a private note for the mod team.
note.list|Read a member's private staff notes.
note.remove|Remove a staff note by case number.
reason|Update the reason recorded on a case.
timeout|Put a member on a timeout or lift one.
timeout.add|Give a member a temporary time-out.
timeout.mute|Temporarily stop a member from interacting.
timeout.unmute|Let a timed-out member chat again.
timeout.untimeout|End a member's timeout early.
balance|Check how many coins you or someone else has.
work|Clock in, do some work and earn coins.
daily|Grab your daily coins. Come back tomorrow for more!
weekly|It's payday! Collect your weekly coins.
monthly|Collect your big monthly payday.
give|Send some coins to a friend.
credit|Add coins to a member's balance.
debit|Take coins out of a member's balance.
shop|Go shopping for items, perks and roles.
inventory|See all the stuff you've collected.
crime|Try a fictional heist. Success pays; failure can cost you.
steal|Try your luck stealing coins from the imaginary vault.
beg|Ask a fictional stranger for spare change.
dig|Grab a shovel and see what you dig up.
streak|See how long you've kept your reward streak going.
bet|Try your luck with virtual coins or a free game.
bet.dice|Roll the dice and see if your coin wager pays off.
bet.slots|Spin the slots with virtual coins.
bet.free-slots|Spin for fun without risking any coins.
blackjack|Try to beat the dealer without going over 21.
snakeeyes|Bet virtual coins on rolling a pair of ones.
cups|Find the prize hiding under a cup.
item|Buy, use, inspect or return something from the shop.
item.buy|Pick up something from the server shop.
item.refund|See what you can get back for an eligible item.
item.use|Use something from your inventory.
item.info|Take a closer look at a shop item.
bank|Put coins away, take them out or see who's richest.
bank.deposit|Stash your wallet coins in the bank.
bank.withdraw|Take some savings out of your bank.
bank.richlist|See who's sitting on the biggest fortune.
rank|Check out your rank card or someone else's.
setlevel|Set a member's level.
xp|Adjust how much XP a member has.
xp.add|Give a member extra XP.
xp.remove|Take XP away from a member.
xp.reset|Reset a member's XP to zero.
8ball|Ask the magic ball a question. It might know the answer.
td|Truth or dare? Pick your challenge.
trivia|Think you know your stuff? Take a trivia question.
wordguess|Use the clue to figure out the hidden word.
riddle|Put your brain to work on a riddle.
hangman|Guess the word before you run out of chances.
arcade|Take a break and play an arcade game.
game|Grab a friend or play a puzzle on your own.
game.tictactoe|Challenge a friend to three in a row.
game.rps|Rock, paper or scissors? Make your move.
game.connect4|Challenge a friend to connect four.
game.puzzle|Give your brain a solo puzzle to solve.
gamescore|See who has the best scores in your favorite game.
joke|Need a laugh? Get a joke or pick a topic.
roast|Playfully roast a friend who opted in.
compliment|Make someone's day with a nice compliment.
coinflip|Flip a coin just for fun or with virtual coins.
coinflip.play|Heads or tails? Leave it up to a coin.
coinflip.bid|Pick heads or tails and wager virtual coins.
meme|Find something funny or make your own collectible card.
meme.random|Grab a random meme or choose a topic.
meme.external|Find a meme from an external community source.
meme.meirl|Find a meme that hits a little too close to home.
meme.casual|Get a laid-back community meme.
meme.pokecard|Make an original creature-themed collectible card.
meme.yugioh|Make an original duelist-style collectible card.
colour|Play with colors, palettes and server color roles.
colour.show|Discover a random color and its values.
colour.palette|Find a little color inspiration.
colour.role|Pick an available server color role.
colour.attack|Think fast! Identify the color on screen.
dice|Roll a die with as many sides as you choose.
xkcd|Read a random comic from xkcd.
text|Give your words a little makeover.
text.emoji|Add a playful emoji to every word.
text.lenguage|Say it in another language.
text.symbol|Turn ordinary letters into full-width symbols.
text.style|Flip, reverse or space out your words.
text.cowsay|Let a cow do the talking for you.
auto|Set up automatic roasts or casual welcomes.
auto.roast|Manage your personal keyword and mention roast rules.
auto.selfroast.add|Sign yourself up for an hourly roast.
auto.selfroast.remove|Stop your hourly roasts.
auto.roast.on|Enable a personal keyword or mention roast trigger.
auto.roast.off|Remove one of your roast triggers.
auto.roast.list|View your active roast triggers.
auto.wlcm|Manage the separate casual welcome feature.
auto.wlcm.on|Turn on casual welcomes in a channel.
auto.wlcm.off|Turn off casual welcomes.
auto.wlcm.config|Check your server's casual welcome settings privately.
fun|Find random entertainment and share fun moments with friends.
fun.content|Get a fact, pun, quote, question or conversation starter.
fun.mixname|Mash two names together and see what you get.
fun.rate|Get a just-for-fun rating for something.
fun.ship|See how compatible two people are, just for fun.
fun.kill|Create a fictional arcade defeat scene.
fun.complaint|Send a silly complaint about a friend.
fun.praise|Show someone a little appreciation.
fun.quote|Find a thought to brighten your day.
fun.lovecalc|Calculate a fictional love score, just for laughs.
fun.pickteam|Shuffle your group into two teams.
fun.wanted|Make a fictional wanted poster for a friend.
ping|Pong! See how quickly Nexus is responding.
banner|Take a look at a member's profile banner.
help|Not sure where to start? Find a command here.
afk|Let people know when you're away.
afk.set|Tell everyone you're away for a bit.
afk.remove|Clear your away status when you get back.
afk.toggle|Switch your away status on or off.
afk.list|See who's away right now.
birthday|Save, check or remove your optional birthday.
birthday.set|Tell Nexus your birthday without sharing your birth year.
birthday.remove|Remove your saved birthday.
birthday.show|Check the birthday you've saved.
faction|Find a faction and join your community team.
faction.join|Join a faction that's available in this server.
faction.leave|Leave your current faction.
faction.list|See all available factions.
giveaway|Host a giveaway and manage the winners.
giveaway.start|Start a giveaway for your server.
giveaway.end|End a giveaway and choose its winners.
giveaway.reroll|Pick new winners for a finished giveaway.
giveaway.delete|Cancel an active giveaway.
remindme|Set a reminder for your future self.
remindme.add|Ask Nexus to DM you a reminder later.
remindme.list|See your upcoming reminders.
maths|Let Nexus do the math for you.
define|Find out what an English word means.
translate|Translate text or manage your preferred translation language.
translate.now|Translate a word, phrase or message to a selected language.
translate.setting|Choose your preferred language for mention-reply translation.
search|Look up anime, movies, apps or music.
search.anime|Find an anime by its name.
search.movie|Find a movie by its title.
search.app|Look up an app by name.
search.song|Find a song by its title.
tempvc|Make your temporary voice room your own.
tempvc.lock|Lock the voice room you own.
tempvc.unlock|Open your voice room to others again.
tempvc.add|Let a member into your voice room.
ticket|Manage who can join this ticket or close it.
ticket.add|Invite a member into this support ticket.
ticket.delete|Close and delete this ticket after confirmation.
starboard|Browse the server's highlighted messages you can see.
server|Manage the server and use additional Nexus tools.
server.status|Check whether Nexus is ready and responding.
server.setup|Open the Nexus dashboard for this server.
server.rescue-issue|Create a one-time owner rescue key.
server.rescue-use|Redeem your rescue key in this channel.
server.appeal|Appeal a moderation case against you.
server.report|Send a private report to the mod team.
server.manage|Manage cases, evidence and staff tools.
server.manage.amend|Add an amendment to a moderation case.
server.manage.evidence|Attach private evidence to a case.
server.manage.materials|See the saved references for a case.
server.manage.lockdown|Owner only: lock emergency channels.
server.manage.unlockdown|Owner only: restore emergency channel settings.
server.manage.tempban|Ban a member for a limited time.
server.manage.note|Write a confidential staff note.
server.manage.history|Check a member's moderation history.
server.manage.nickname|Change a member's server nickname.
server.manage.purge|Delete recent messages using a filter.
server.count-status|See how far the server has counted.
server.count-reset|Reset the server's counting progress.
server.voice-name|Rename the temporary room you own.
server.voice-limit|Choose how many people can join your room.
server.voice-lock|Lock your temporary voice room.
server.voice-unlock|Unlock your temporary voice room.
server.voice-transfer|Hand your voice room over to someone else.
lb|View server XP leaderboards and owner-only level adjustment.
lb.overall|See who is at the top of the all-time XP leaderboard.
lb.weekly|See who's earned the most XP this UTC week.
lb.monthly|See who's earned the most XP this UTC month.
lb.add-level|Server owner only: add member levels
tools|Find useful lookups and everyday utilities.
tools.lookup|Look something up using a public service.
tools.lookup.weather|Check the weather for a location.
tools.lookup.dictionary|Find the definition of a word.
tools.lookup.github|Look up a GitHub profile.
tools.lookup.steam|Find Steam information.
tools.lookup.timezone|Look up the time in a different timezone.
tools.lookup.translate|Translate text using a public service.
tools.tools|Convert units, format timestamps or make a choice.
tools.tools.timestamp|Turn Unix seconds into a Discord timestamp.
tools.tools.convert|Convert a value between supported units.
tools.tools.choose|Can't decide? Let Nexus pick from your options.
privacy|See and manage the personal data Nexus holds.
privacy.preferences|See which personal data Nexus stores.
privacy.export|Download a copy of your own current records.
privacy.delete|Remove your optional profile data.
bookmark|Keep your own private message bookmarks.
bookmark.save|Save a message link for later.
bookmark.list|See the messages you've bookmarked.
bookmark.remove|Remove a bookmark you no longer need.
trigger|Manage Discord-only keyword and mention triggers.
trigger.add|Set up a response to a word, phrase or mention.
trigger.view|See your server's triggers or inspect one.
trigger.remove|Delete a trigger by its name.
trigger.run|Run a previously saved legacy command trigger.
form|Open an application form configured for this server.
poll|Ask your server to vote between two choices.
suggest|Share a suggestion with the community.
verify|Complete verification to get access to the server.
backup|Owner only: save a private snapshot of server roles and channels.
role|Give, take or assign a temporary role.
role.add|Assign one or more roles to a member.
role.remove|Remove one or more roles from a member.
role.temporary|Manage time-limited role assignments.
setnick|Change a member's nickname on this server.
ignore|Choose who or where can use Nexus commands.
ignore.list|See who's restricted from using commands.
ignore.role|Toggle command access for a role.
ignore.channel|Toggle command access in a channel.
ignore.user|Toggle command access for a member.
announce|Send an announcement from scratch or from a saved template.
stats|See how active your server and members have been.
stats.server|Explore recorded server activity and trends.
stats.member|See a member's recorded activity and trends.
info|Get to know the server, a member, role, channel or Nexus.
info.server|Check this server's details and statistics.
info.user|Get details about a Discord member.
info.role|See what permissions a role has.
info.channel|Get details about a channel.
info.nexus|See how long Nexus has been running.
info.server-tag|Refresh your server tag role reward.
avater|Get a closer look at someone's avatar.
emoji|Add, inspect, rename or remove custom emojis.
emoji.add|Upload a new emoji to this server.
emoji.image|Get the full image of a custom emoji.
emoji.rename|Give a server emoji a new name.
emoji.remove|Remove a custom emoji from this server.
emoji.steal|Import a custom emoji using its Discord markup.
sticker|Manage this server's stickers or view an image.
sticker.add|Upload a new sticker to this server.
sticker.image|Get the image of a server sticker.
sticker.rename|Give a sticker a new name.
sticker.remove|Remove a sticker from this server.
image|Find art, space, food, tech, nature or anime images.
image.art|Find an interesting piece of art.
image.space|Explore a little bit of the universe.
image.food|Find a tasty-looking food picture.
image.tech|See some cool technology imagery.
image.nature|Take a look at the natural world.
image.anime|Discover an anime-themed image.
animal|Find your daily dose of cute animal pictures.
animal.cat|Get a random kitty picture.
animal.dog|Find a very good dog.
animal.panda|Get a cute panda picture.
animal.bird|Find a random feathered friend.
animal.fox|Find an adorable little fox.
animal.aww|Get a random cute animal picture to brighten your day.
animal.capybara|Find a chill capybara picture.
animal.insect|Discover a random insect picture.
interect|Share a social reaction with a friend who opted in.
interect.kiss|Send a playful kiss reaction.
interect.hug|Give a friend a virtual hug.
interect.baka|Call a friend a baka, playfully.
interect.bang|Share a fictional action reaction.
interect.blush|Show a blushing reaction.
interect.cry|Share a dramatic crying reaction.
interect.greet|Say hello with a reaction.
interect.slap|Send a playful fictional slap reaction.
interect.punch|Send a playful fictional punch reaction.
interect.wasted|Share a dramatic wasted reaction.
interect.insult|Share a lighthearted insult reaction.
interect.dance|Bust out a virtual dance.
interect.stare|Give a friend a dramatic stare.
social|Manage your social preferences, bonds and friendly notes.
social.fun|Share friendly actions and appreciation.
social.fun.social|Share a friendly social action.
social.fun.rep|Give someone a point of appreciation.
social.fun.profile|Check community reputation.
social.bonds|Manage your mutual community bonds.
social.bonds.preferences|Choose your social consent settings.
social.bonds.request|Ask someone to form a community bond.
social.bonds.accept|Accept a pending bond request.
social.bonds.decline|Decline a pending bond request.
social.bonds.status|See your current community bond.
social.bonds.end|End your current community bond.
social.view|See your friends and best friend privately.
social.stats|Check your bond and social preferences.
social.letter|Send a private letter to a friend.
social.propose|Ask someone to form a mutual bond.
invite|See invite counts, links and authorization history.
invite.count|See how many invites a member has.
invite.view|Browse active server invites and their creators.
invite.leaderboard|See who has the most valid invites.
invite.vanity|Check usage of the server's vanity invite.
invite.oauth2|View recent bot authorization audit events.
`.trim().split('\n');
export const commandDescriptions = Object.freeze(Object.fromEntries(entries.map(line=>{const split=line.indexOf('|');return [line.slice(0,split),line.slice(split+1)]})));
export const prefixDescriptions = Object.freeze({help:commandDescriptions.help,ping:commandDescriptions.ping,serverinfo:commandDescriptions['info.server']});
const argumentDescriptions = Object.freeze({
 user:'Who do you mean?', member:'Choose a member.', role:'Which role?', channel:'Which channel?', amount:'How many?', count:'How many messages or items?', reason:'Why are you doing this?', case_id:'Which moderation case?', user_id:'Enter the Discord user ID.', message:'What should the message say?', minutes:'How many minutes?', seconds:'How many seconds?', duration:'How long?', name:'What should it be called?', text:'What would you like to say?', query:'What are you looking for?', question:'What do you want to ask?', category:'Which topic?', game:'Which game?', stake:'How many virtual coins?', topic:'What topic?', item:'Which item?', emoji:'Choose an emoji.', color:'Which color?', sides:'How many sides?', expression:'What should Nexus calculate?', month:'Which month?', day:'Which day?', language:'Which language?', type:'Which type?', target:'Who or what should this target?', choice:'What is your choice?', url:'Paste the link here.'
});
export function describeCommandOptions(options, path) {
 return options.map(option=>{
  const next=path+'.'+option.name;
  let description = option.description;
  if(option.type===1||option.type===2) description=commandDescriptions[next]??description;
  else if(description===option.name.replaceAll('_',' ')||['Discord member','Discord role','Discord channel','Select a Discord member','Select a Discord role','Select a Discord channel'].includes(description)) description=argumentDescriptions[option.name]??(description.charAt(0).toUpperCase()+description.slice(1)+'.');
  else if(argumentDescriptions[option.name]&&['Enter the amount','Enter the number of items','Enter the duration in minutes','Select a user','Select a role','Select a channel'].includes(description)) description=argumentDescriptions[option.name];
  return {...option,description,...(option.options?{options:describeCommandOptions(option.options,next)}:{})};
 });
}
