# Discord command reference

**Published:** 1 December 2026 (01/12/2026)  
**Contact:** [ntgyt4996@gmail.com](mailto:ntgyt4996@gmail.com)

Generated from the V17 command manifest. Availability depends on enabled modules, permissions, and the Discord-side registered command tree. Required options are marked with an asterisk.


## Moderation

| Command | Description | Options |
|---|---|---|
| `/softban` | Clean up a member's recent messages with a ban and immediate unban. | `user*`, `reason*` |
| `/kick` | Kick a member and log the reason. | `user*`, `reason*` |
| `/unban` | Give a banned member another chance using their user ID. | `user_id*`, `reason*` |
| `/case` | Look up a moderation case by number. | `case_id*` |
| `/slowmode` | Give this chat a little breathing room. | `seconds*` |
| `/unlock` | Reopen a channel locked by Nexus. | `reason*` |
| `/ban add` | Ban a member and log why. | `user*`, `reason*` |
| `/ban list` | See who's banned from this server. |  |
| `/ban check` | Look up a ban, its reason and who issued it. | `user_id*` |
| `/warn add` | Give a member a warning. | `user*`, `reason*`, `points`, `preset` |
| `/warn list` | Check a member's active warnings. | `user*` |
| `/warn clear` | Clear all active warnings for a member. | `user*`, `reason*` |
| `/warn remove` | Remove one warning by case number. | `case_id*` |
| `/lock channel` | Stop members from chatting in this channel. | `reason*` |
| `/lock list` | See the channels Nexus has locked. |  |
| `/purne type` | Delete recent bot or human messages. | `type*`, `count`, `reason` |
| `/purne user` | Clear recent messages from a member or this channel. | `count`, `user`, `reason` |
| `/note add` | Leave a private note for the mod team. | `user*`, `reason*` |
| `/note list` | Read a member's private staff notes. | `user*` |
| `/note remove` | Remove a staff note by case number. | `case_id*` |
| `/reason` | Update a case reason and optionally attach private image evidence | `case_id*`, `reason*`, `evidence` |
| `/timeout add` | Give a member a temporary time-out. | `user*`, `seconds*`, `reason*` |
| `/timeout mute` | Temporarily stop a member from interacting. | `user*`, `seconds*`, `reason*` |
| `/timeout unmute` | Let a timed-out member chat again. | `user*`, `reason*` |
| `/timeout untimeout` | End a member's timeout early. | `user*`, `reason*` |
| `/manage amend` | Append a case amendment | `case*`, `note*` |
| `/manage evidence` | Attach private case evidence | `case*`, `file*` |
| `/manage materials` | List case material references | `case*` |
| `/manage lockdown` | Owner: lock selected emergency channels |  |
| `/manage unlockdown` | Owner: restore emergency channels |  |
| `/manage tempban` | Ban a member for a defined time | `user*`, `minutes*`, `reason*` |
| `/manage note` | Record a confidential staff note | `user*`, `reason*` |
| `/manage history` | Read a member case history | `user*` |
| `/manage nickname` | Set a member nickname | `user*`, `name*` |
| `/manage purge` | Purge by filter | `count*`, `filter*`, `user` |

## Economy

| Command | Description | Options |
|---|---|---|
| `/balance` | Check how many coins you or someone else has. | `user` |
| `/work` | Clock in, do some work and earn coins. |  |
| `/daily` | Grab your daily coins. Come back tomorrow for more! |  |
| `/weekly` | It's payday! Collect your weekly coins. |  |
| `/monthly` | Collect your big monthly payday. |  |
| `/give` | Send some coins to a friend. | `user*`, `amount*` |
| `/shop` | Go shopping for items, perks and roles. | `item` |
| `/inventory` | See all the stuff you've collected. |  |
| `/crime` | Try a fictional heist. Success pays; failure can cost you. |  |
| `/steal` | Try your luck stealing coins from the imaginary vault. |  |
| `/beg` | Ask a fictional stranger for spare change. |  |
| `/dig` | Grab a shovel and see what you dig up. |  |
| `/streak` | See how long you've kept your reward streak going. |  |
| `/bet dice` | Roll the dice and see if your coin wager pays off. | `stake*` |
| `/bet slots` | Spin the slots with virtual coins. | `stake*` |
| `/bet free-slots` | Spin for fun without risking any coins. |  |
| `/blackjack` | Try to beat the dealer without going over 21. | `stake*` |
| `/snakeeyes` | Bet virtual coins on rolling a pair of ones. | `stake*` |
| `/cups` | Find the prize hiding under a cup. | `stake*`, `cup*` |
| `/item buy` | Pick up something from the server shop. | `item*`, `amount` |
| `/item refund` | See what you can get back for an eligible item. | `item*`, `amount` |
| `/item use` | Use something from your inventory. | `item*` |
| `/item info` | Take a closer look at a shop item. | `item*` |
| `/bank deposit` | Stash your wallet coins in the bank. | `amount*` |
| `/bank withdraw` | Take some savings out of your bank. | `amount*` |
| `/bank richlist` | See who's sitting on the biggest fortune. |  |
| `/coin credit` | Add Nexus Coins to a member balance | `user*`, `amount*` |
| `/coin debit` | Remove Nexus Coins from a member balance | `user*`, `amount*` |

## Leveling

| Command | Description | Options |
|---|---|---|
| `/rank` | Check out your rank card or someone else's. | `user` |
| `/leaderboard` | View overall, weekly or monthly server XP rankings | `period` |
| `/add` | Owner only: add or remove experience or levels | `user*`, `type*`, `adjust*`, `amount*` |

## Games

| Command | Description | Options |
|---|---|---|
| `/8ball` | Ask the magic ball a question. It might know the answer. | `question*` |
| `/td` | Truth or dare? Pick your challenge. |  |
| `/trivia` | Think you know your stuff? Take a trivia question. | `answer` |
| `/wordguess` | Use the clue to figure out the hidden word. | `guess` |
| `/riddle` | Put your brain to work on a riddle. |  |
| `/hangman` | Guess the word before you run out of chances. |  |
| `/arcade` | Take a break and play an arcade game. | `game*` |
| `/game tictactoe` | Challenge a friend to three in a row. | `user*` |
| `/game rps` | Rock, paper or scissors? Make your move. | `choice`, `user` |
| `/game connect4` | Challenge a friend to connect four. | `user*` |
| `/game puzzle` | Give your brain a solo puzzle to solve. | `game*` |
| `/game guess` | Identify an anime character from a blurred image. | `user` |
| `/game album` | Identify an album from its title clue or cover when available. | `user` |
| `/game wordle` | Find the daily five-letter character name. |  |
| `/game onepiece-quiz` | Test your knowledge of the series. | `user` |
| `/game bombparty` | Find a valid word containing the displayed syllable. | `user` |
| `/game spellrace` | Type the displayed word before your opponent. | `user` |
| `/game hangman` | Reveal a hidden word before running out of attempts. | `user` |
| `/game minesweeper` | Reveal safe tiles and avoid hidden mines. |  |
| `/game bingo` | Complete a line on a randomly generated number board. | `user` |
| `/game elimination` | A fictional random elimination round with no weapons or stakes. | `user*` |
| `/game score` | View game scores and rankings | `game*` |

## Fun

| Command | Description | Options |
|---|---|---|
| `/joke` | Need a laugh? Get a joke or pick a topic. | `category` |
| `/roast` | Playfully roast a friend who opted in. | `user` |
| `/compliment` | Make someone's day with a nice compliment. | `user` |
| `/coinflip play` | Heads or tails? Leave it up to a coin. |  |
| `/coinflip bid` | Pick heads or tails and wager virtual coins. | `stake*`, `side*` |
| `/meme random` | Grab a random meme or choose a topic. | `type`, `category` |
| `/meme external` | Find a meme from an external community source. | `category` |
| `/meme meirl` | Find a meme that hits a little too close to home. |  |
| `/meme casual` | Get a laid-back community meme. |  |
| `/colour show` | Discover a random color and its values. |  |
| `/colour palette` | Find a little color inspiration. |  |
| `/colour role pick` | Choose an available color role | `color` |
| `/colour role list` | List available color roles |  |
| `/colour role remove` | Remove your Nexus color role |  |
| `/colour attack` | Think fast! Identify the color on screen. |  |
| `/dice` | Roll a die with as many sides as you choose. | `sides` |
| `/xkcd` | Read a random comic from xkcd. |  |
| `/text emoji` | Add a playful emoji to every word. | `text*` |
| `/text lenguage` | Say it in another language. | `query*`, `language*` |
| `/text symbol` | Turn ordinary letters into full-width symbols. | `text*` |
| `/text style` | Flip, reverse or space out your words. | `text*`, `style*` |
| `/text cowsay` | Let a cow do the talking for you. | `text*` |
| `/auto selfroast add` | Sign yourself up for an hourly roast. |  |
| `/auto selfroast remove` | Stop your hourly roasts. |  |
| `/auto selfroast view` | View your hourly roast preference |  |
| `/auto roast on` | Enable a personal keyword or mention roast trigger. | `name*`, `word*`, `match` |
| `/auto roast off` | Remove one of your roast triggers. | `name*` |
| `/auto roast list` | View your active roast triggers. | `page` |
| `/auto wlcm on` | Turn on casual welcomes in a channel. | `channel*`, `type*`, `gif` |
| `/auto wlcm off` | Turn off casual welcomes. |  |
| `/auto wlcm config` | Check your server's casual welcome settings privately. |  |
| `/fun content` | Get a fact, pun, quote, question or conversation starter. | `kind*` |
| `/fun mixname` | Mash two names together and see what you get. | `first*`, `second*` |
| `/fun rate` | Get a just-for-fun rating for something. | `subject*` |
| `/fun ship` | See how compatible two people are, just for fun. | `user*` |
| `/fun kill` | Create a fictional arcade defeat scene. | `user` |
| `/fun praise` | Show someone a little appreciation. | `user` |
| `/fun quote` | Find a thought to brighten your day. |  |
| `/fun lovecalc` | Calculate a fictional love score, just for laughs. | `user*` |
| `/fun pickteam` | Shuffle your group into two teams. | `names*` |
| `/fun wanted` | Make a fictional wanted poster for a friend. | `user` |
| `/fun choose` | Randomly choose from comma-separated options | `options*` |
| `/complaint` | Share a lighthearted complaint with an opted-in member | `user` |

## Utilities

| Command | Description | Options |
|---|---|---|
| `/ping` | Pong! See how quickly Nexus is responding. |  |
| `/banner` | Take a look at a member's profile banner. | `user` |
| `/help` | Not sure where to start? Find a command here. | `command` |
| `/afk set` | Tell everyone you're away for a bit. | `reason` |
| `/afk remove` | Clear your away status when you get back. |  |
| `/afk toggle` | Switch your away status on or off. |  |
| `/afk list` | See who's away right now. |  |
| `/birthday set` | Tell Nexus your birthday without sharing your birth year. | `month*`, `day*` |
| `/birthday remove` | Remove your saved birthday. |  |
| `/birthday show` | Check the birthday you've saved. |  |
| `/faction join` | Join a faction that's available in this server. | `name*` |
| `/faction leave` | Leave your current faction. | `name*` |
| `/faction list` | See all available factions. |  |
| `/giveaway start` | Start a giveaway for your server. | `prize*`, `minutes*`, `winners*` |
| `/giveaway end` | End a giveaway and choose its winners. | `id*` |
| `/giveaway reroll` | Pick new winners for a finished giveaway. | `id*` |
| `/giveaway delete` | Cancel an active giveaway. | `id*` |
| `/remindme add` | Ask Nexus to DM you a reminder later. | `minutes*`, `message*` |
| `/remindme list` | See your upcoming reminders. |  |
| `/maths` | Let Nexus do the math for you. | `expression*` |
| `/define` | Find out what an English word means. | `query*` |
| `/translate now` | Translate a word, phrase or message to a selected language. | `word*`, `language*` |
| `/translate setting` | Choose your preferred language for mention-reply translation. |  |
| `/search anime` | Find an anime by its name. | `query*` |
| `/search movie` | Find a movie by its title. | `query*` |
| `/search app` | Look up an app by name. | `query*` |
| `/search song` | Find a song by its title. | `query*` |
| `/tempvc lock` | Lock the voice room you own. |  |
| `/tempvc unlock` | Open your voice room to others again. |  |
| `/tempvc add` | Let a member into your voice room. | `user*` |
| `/ticket add` | Invite a member into this support ticket. | `user*` |
| `/ticket delete` | Close and delete this ticket after confirmation. | `confirm*` |
| `/starboard` | Browse the server's highlighted messages you can see. |  |
| `/lookup weather` | Look up weather | `query*` |
| `/lookup dictionary` | Look up dictionary | `query*` |
| `/lookup github` | Look up github | `query*` |
| `/lookup steam` | Look up steam | `query*` |
| `/lookup timezone` | Look up timezone | `query*` |

## Platform

| Command | Description | Options |
|---|---|---|
| `/server status` | Check whether Nexus is ready and responding. |  |
| `/server setup` | Open the Nexus dashboard for this server. |  |
| `/server rescue-issue` | Create a one-time owner rescue key. |  |
| `/server rescue-use` | Redeem your rescue key in this channel. | `key*` |
| `/server appeal` | Appeal a moderation case against you. | `case_id*`, `reason*` |
| `/server report` | Send a private report to the mod team. | `target*`, `reason*` |
| `/tools timestamp` | Convert unix seconds to Discord timestamp | `seconds*` |
| `/tools convert` | Convert common units | `value*`, `unit*` |
| `/bookmark save` | Save a message link for later. | `link*` |
| `/bookmark list` | See the messages you've bookmarked. |  |
| `/bookmark remove` | Remove a bookmark you no longer need. | `id*` |

## Messaging

| Command | Description | Options |
|---|---|---|
| `/trigger add` | Set up a response to a word, phrase or mention. | `name*`, `response*`, `word`, `mention`, `match`, `channel`, `cooldown` |
| `/trigger view` | See your server's triggers or inspect one. | `name`, `page` |
| `/trigger remove` | Delete a trigger by its name. | `name*` |

## Community

| Command | Description | Options |
|---|---|---|
| `/form` | Open an available application form | `choose*` |
| `/poll` | Create a poll with 2 to 10 choices and an optional image | `question*`, `option1*`, `option2*`, `option3`, `option4`, `option5`, `option6`, `option7`, `option8`, `option9`, `option10`, `image` |
| `/suggest give` | Submit a community suggestion | `idea*` |
| `/suggest view` | Staff: view submitted suggestions |  |
| `/backup` | Owner only: privately snapshot roles, channels and permission overwrites |  |
| `/count status` | View counting progress |  |
| `/count reset` | Reset counting progress |  |
| `/voice limit` | Set member limit | `limit*` |
| `/voice lock` | Lock the room for new members temporarily | `period` |
| `/voice unlock` | Restore original voice access |  |
| `/voice transfer` | Move a member to another voice channel | `user*`, `channel*` |

## Manager

| Command | Description | Options |
|---|---|---|
| `/role add` | Assign one or more roles to a member. | `user*`, `role*`, `role2`, `role3`, `role4`, `role5` |
| `/role remove` | Remove one or more roles from a member. | `user*`, `role*`, `role2`, `role3`, `role4`, `role5` |
| `/role temporary single` | Assign the configured temporary role | `user*`, `reason*` |
| `/role temporary mass` | Grant a temporary role to selected members | `members*`, `role*`, `minutes*` |
| `/role temporary view` | View pending temporary roles |  |
| `/role mass add` | Assign a role for selected or all members | `role*`, `scope*`, `members`, `confirm` |
| `/role mass remove` | Remove a role for selected or all members | `role*`, `scope*`, `members`, `confirm` |
| `/setnick` | Change a member's nickname on this server. | `user*`, `nickname*` |
| `/ignore list` | See who's restricted from using commands. |  |
| `/ignore role` | Toggle command access for a role. | `role*` |
| `/ignore channel` | Toggle command access in a channel. | `channel*` |
| `/ignore user` | Toggle command access for a member. | `user*` |
| `/announce` | Post an announcement using a saved template or a new message | `channel*`, `type*`, `source*`, `template` |

## Statistics

| Command | Description | Options |
|---|---|---|
| `/stats server` | Explore recorded server activity and trends. | `type` |
| `/stats member` | See a member's recorded activity and trends. | `type`, `user` |

## Information

| Command | Description | Options |
|---|---|---|
| `/info server` | Check this server's details and statistics. |  |
| `/info user` | Get details about a Discord member. | `user` |
| `/info role` | See what permissions a role has. | `role*` |
| `/info channel` | Get details about a channel. |  |
| `/info nexus` | See how long Nexus has been running. |  |
| `/info server-tag` | Refresh your server tag role reward. |  |
| `/avater` | Get a closer look at someone's avatar. | `user` |
| `/emoji add` | Upload a new emoji to this server. | `name*`, `image*` |
| `/emoji image` | Get the full image of a custom emoji. | `id*` |
| `/emoji rename` | Give a server emoji a new name. | `id*`, `name*` |
| `/emoji remove` | Remove a custom emoji from this server. | `id*` |
| `/emoji steal` | Import a custom emoji using its Discord markup. | `emoji*` |
| `/sticker add` | Upload a new sticker to this server. | `name*`, `image*` |
| `/sticker image` | Get the image of a server sticker. | `id*` |
| `/sticker rename` | Give a sticker a new name. | `id*`, `name*` |
| `/sticker remove` | Remove a sticker from this server. | `id*` |
| `/sticker steal` | Import stickers sent within the next two minutes |  |

## Images

| Command | Description | Options |
|---|---|---|
| `/image art` | Find an interesting piece of art. |  |
| `/image space` | Explore a little bit of the universe. |  |
| `/image food` | Find a tasty-looking food picture. |  |
| `/image tech` | See some cool technology imagery. |  |
| `/image nature` | Take a look at the natural world. |  |
| `/image anime` | Discover an anime-themed image. |  |
| `/animal cat` | Get a random kitty picture. |  |
| `/animal dog` | Find a very good dog. |  |
| `/animal panda` | Get a cute panda picture. |  |
| `/animal bird` | Find a random feathered friend. |  |
| `/animal fox` | Find an adorable little fox. |  |
| `/animal aww` | Get a random cute animal picture to brighten your day. |  |
| `/animal capybara` | Find a chill capybara picture. |  |
| `/animal insect` | Discover a random insect picture. |  |

## Social

| Command | Description | Options |
|---|---|---|
| `/interect kiss` | Send a playful kiss reaction. | `user` |
| `/interect hug` | Give a friend a virtual hug. | `user` |
| `/interect pat` | Share a playful pat reaction | `user` |
| `/interect cuddle` | Share a playful cuddle reaction | `user` |
| `/interect handholding` | Share a playful handholding reaction | `user` |
| `/interect highfive` | Share a playful highfive reaction | `user` |
| `/interect slap` | Send a playful fictional slap reaction. | `user` |
| `/interect punch` | Send a playful fictional punch reaction. | `user` |
| `/interect bite` | Share a playful bite reaction | `user` |
| `/interect poke` | Share a playful poke reaction | `user` |
| `/interect tickle` | Share a playful tickle reaction | `user` |
| `/interect bang` | Share a fictional action reaction. | `user` |
| `/interect blush` | Show a blushing reaction. | `user` |
| `/interect cry` | Share a dramatic crying reaction. | `user` |
| `/interect smile` | Share a playful smile reaction | `user` |
| `/interect smug` | Share a playful smug reaction | `user` |
| `/interect pout` | Share a playful pout reaction | `user` |
| `/interect stare` | Give a friend a dramatic stare. | `user` |
| `/interect dance` | Bust out a virtual dance. | `user` |
| `/interect dab` | Share a playful dab reaction | `user` |
| `/interect baka` | Call a friend a baka, playfully. | `user` |
| `/interect greet` | Say hello with a reaction. | `user` |
| `/interect wasted` | Share a dramatic wasted reaction. | `user` |
| `/interect insult` | Share a lighthearted insult reaction. | `user` |
| `/interect wink` | Share a playful wink reaction | `user` |
| `/social view` | See your friends and best friend privately. |  |
| `/social profile` | View your private social profile |  |
| `/social letter` | Send a private letter to a friend. | `user*`, `message*` |
| `/social bff` | Choose a consenting best friend | `user*` |
| `/social frnd list` | List friends |  |
| `/social frnd add` | Add a consenting friend | `user*` |
| `/bond purpose` | Propose or respond to a private mutual bond request | `user`, `action`, `id` |
| `/bond view` | View your bond |  |
| `/bond stats` | View bond duration |  |
| `/bond break` | End your bond |  |
| `/bond hug` | Send a private hug to your partner |  |
| `/bond letter` | Send your partner a private letter | `message*` |

## Invites

| Command | Description | Options |
|---|---|---|
| `/invite view` | Browse active server invites and their creators. |  |
| `/invite lb` | Rank members by total invites | `page`, `period` |
| `/invite vanity` | Check usage of the server's vanity invite. |  |
| `/invite oauth2` | View recent bot authorization audit events. |  |
