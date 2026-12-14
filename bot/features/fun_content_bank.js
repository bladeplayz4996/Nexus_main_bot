import {moreCompliments,moreRoasts} from './social_content_expansion.js';
// Original and familiar clean wordplay. Each line is a separate selectable response.
// Keep these banks easy to edit; no runtime dependency or network connection is needed.
const lines = (text) => Object.freeze(text.trim().split('\n').map((line) => line.trim()).filter(Boolean));

// Each named bank is independently editable; all original jokes are retained.
const baseJokes = {
  programming: lines(`
Why did the computer get cold? It left its Windows open.
Why do circuits tell good jokes? They have perfect timing.
My keyboard started a band. It already had all the keys.
Why was the computer tired? It worked through the night shift.
The mouse joined a gym. It wanted better click speed.
Why did the spreadsheet blush? Someone noticed its cells.
A programmer walked into a library. They wanted better references.
Why was the router invited to every party? It made good connections.
My laptop asked for a holiday. It needed a little space.
Why did the monitor win the race? It had a higher refresh rate.
I tried to organize my files. They formed a folder club.
Why did the printer go to school? It wanted to make a good impression.
The USB drive was nervous. It never knew which way to turn.
Why did the code go to the doctor? It had a bug.
My Wi-Fi told me a joke. I didn't get the connection.
The programmer's favorite exercise? Running tests.
Why did the calculator feel confident? It could count on itself.
The database took a vacation. It needed some downtime.
Why did the pixel bring a friend? It wanted a bigger picture.
My autocorrect is a great comedian. Its jokes are occasionally intentional.
Why did the headphone become a detective? It liked listening for clues.
Which computer has a green thumb? A desktop with plenty of ports.
The clock app joined a choir. Its timing was impeccable.
Why did the battery buy a notebook? It wanted to keep a charge record.
The keyboard went on a diet. It cut out extra spaces.
The flashlight took a day off. It wanted to lighten its workload.
Why did the cable get an award? It held everything together.
My code is like a road trip. The interesting part is finding the wrong turn.
The cursor got a promotion. It really pointed people in the right direction.
Why did the microphone wear a tiny hat? It was ready for a sound check.
`),
  food: lines(`
Why did the tomato turn red? It saw the salad dressing.
What do you call a cheese that tells jokes? A pun-gent cheese.
The pancake applied for a job. It was ready to flip its career around.
What did the toast say to the butter? You're on a roll.
Why do bananas never feel lonely? They come in bunches.
What did the orange say after a workout? I'm feeling zestful.
The potato signed up for a quiz. It had plenty of eyes on the prize.
Why did the cookie see a doctor? It felt crummy.
What do you call an adventurous noodle? A pasta explorer.
Why did the mushroom get invited? It was a fun guy.
The onion wrote a novel. Every chapter had another layer.
What does a baker say before a big decision? Let me mull it over; I need the dough.
Why did the sandwich pass the exam? It was well bread.
The apple opened a bank account. It wanted to save its seeds.
Why did the melon schedule a wedding? It couldn't cantaloupe.
What did the cup say to the kettle? You're steaming ahead.
My soup wrote a letter. It started with a warm greeting.
Why was the popcorn confident? It knew how to pop under pressure.
The lemon became a teacher. It made every lesson zestier.
Why did the cereal win the marathon? It kept oats of energy.
What do you call a sleeping pizza? A pizzeria dozer.
The carrot went online. It wanted to get to the root of the problem.
Why did the rice join the choir? It had a grain voice.
The waffle had a hard time deciding. It kept going back and forth.
What did the grape say after being stepped on? Nothing; it just let out a little wine.
The blueberry booked a flight. It needed a berry nice break.
Why did the bread make a speech? It had a lot to prove.
Why was the ice cream such a good friend? It always kept cool.
The pretzel was a yoga instructor. It knew all the twists.
What did the dough say to the oven? I knead a little warmth.
`),
  animals: lines(`
Why did the cat sit on the computer? It was looking for the mouse.
What do you call a bear with no teeth? A gummy bear.
Why did the duck bring an umbrella? The forecast was quackers.
What do you call a sheep covered in chocolate? A candy baa-r.
The turtle started a delivery service. It promised shell-to-door shipping.
Why did the owl get a library card? It wanted to know who wrote everything.
The frog became a musician. It had a great ribbit section.
What do you call a deer with excellent manners? A gracious guest.
Why did the crab avoid the line? It preferred taking things sideways.
The bee opened a salon. Everyone wanted a buzz cut.
Why did the penguin carry a suitcase? It was going on an ice trip.
The octopus volunteered for the class project. It could lend eight hands.
Why did the elephant pack a suitcase? It already had a trunk.
The snail started a website. It specialized in slow loading.
What did the dog say after a long hike? That was pawsome.
The horse joined a theater company. It was a natural neigh-rrator.
Why did the squirrel love spreadsheets? It liked keeping track of its nuts.
The hedgehog became a barber. It already understood spikes.
The rabbit went on a diet of jokes. It wanted more hare-larity.
Why did the flamingo stand on one leg? Two legs would spoil the pose.
The fish became a lawyer. It was good at swimming through paperwork.
What do cats read at breakfast? The mews.
Why did the parrot win the spelling bee? It repeated every word.
The koala took a nap before its meeting. It was managing expectations.
Why don't ants get lost in a picnic? They follow their own trail.
The goat started a climbing school. It always aimed higher.
Why did the butterfly invite the caterpillar to lunch? It wanted to catch up on old times.
The cow opened a music shop. It specialized in moo-sic.
Why did the lobster get a medal? It was a claw-some team player.
The seal started a stamp collection. It appreciated official seals.
`),
  science: lines(`
Why did the moon skip dinner? It was already full.
What do planets read for fun? Orbit reviews.
The astronaut packed a pencil. They needed to draw some space.
Why did the comet arrive early? It had a head start.
The star joined a basketball team. It was great at shooting.
Why did Saturn buy a jewelry box? All those rings had to go somewhere.
The rocket made a joke. The punchline took off.
Why did the sun go to school? To get a little brighter.
The telescope joined a book club. It liked looking at things from a distance.
Why did the space station invite a plumber? It needed to improve its atmosphere.
My favorite constellation is the one I accidentally connect wrong.
Why did the asteroid never get a parking ticket? It had a rock-solid excuse.
The eclipse took a selfie. Everyone said it was a shadow of its former self.
Why don't planets like arguments? They'd rather orbit around the issue.
The astronaut opened a bakery. It sold space buns.
Why did the satellite enjoy networking? It was always in touch.
The black hole ordered a tiny snack. Things escalated.
Why was the astronomer so calm? They kept everything in perspective.
The moon got a job at the lighthouse. It worked the night shift.
Why did the alien bring a notebook? It was taking notes on our planet.
The meteorite got a warm welcome. It was a little too warm, actually.
My space-themed restaurant has great food but no atmosphere.
Why did the telescope need glasses? It couldn't focus.
The planet started a podcast. It had a world of topics.
Why did the astronaut bring a ladder? They wanted a step closer to the stars.
The galaxy opened a disco. It had more than enough stars.
`),
  math: lines(`
Why did the math book look sad? It had too many problems.
What do you call two angles that get along? Complementary friends.
Why did the equal sign refuse to argue? It knew its place.
The circle got a vote in the meeting. It was a well-rounded opinion.
Why did the triangle win an award? It had a point.
The ruler took a break. It had been measuring up all day.
Why did the fraction go to school? It wanted to become a whole number.
The decimal point applied for a job. It was precise.
Why did zero and eight get along? Eight had a nice belt.
The geometry teacher joined a dance class. They understood the steps and angles.
Why was the number six nervous? Seven was making a very odd impression.
The prime number refused to join a team. It liked being independent.
Why did the protractor bring a blanket? It wanted to stay at a comfortable degree.
The square went to a party. It insisted on taking the corner seat.
Why did the equation get a trophy? It found the right solution.
The graph was feeling optimistic. Things were looking up.
Why did the calculator become a referee? It knew the score.
The number line bought a map. It wanted to know where it stood.
Why did the polygon stop talking? It had too many sides to the story.
The logarithm opened a cafe. The conversation grew slowly.
Why did the pencil love math? Every mistake could be erased.
The rectangle opened a gallery. All its pictures were framed perfectly.
Why did the compass feel respected? It always knew its direction.
The fraction ordered pizza. It wanted a proper share.
Why did the equation bring a friend? To help balance things out.
`),
  school: lines(`
The teacher asked for a pun. The class gave a standing ovation to the chalk.
Why did the book join a gym? To strengthen its spine.
The pencil joined a band. It had a sharp point.
Why did the notebook go to the party? It had a lot of notes to share.
The library opened a cafe. Its best seller was a novel blend.
Why did the bookmark get promoted? It never lost its place.
The eraser ran a marathon. It rubbed out the competition.
Why did the backpack love school? It carried the whole team.
The chalkboard was delighted. Its future looked bright and clearly written.
The pen became a dancer. It had great ink-stincts.
Why did the calendar get nervous? Its days were numbered.
What do you call a dinosaur with a wide vocabulary? A thesaurus.
The dictionary went to the beach. It wanted to define its summer.
Why did the globe love geography? It had the whole world in its hands.
The stapler joined the band. It held the notes together.
Why was the scissors a good teammate? It knew when to cut in.
The chair passed the test. It had excellent support.
Why did the bell become a coach? It knew when to call time.
The paper joined a rock band. It wanted to roll.
Why did the pencil cross the road? To draw a line on the other side.
The paintbrush became famous. It made a splash.
Why was the school broom so popular? It swept everyone off their feet.
The highlighter opened a museum. Everything was worth noticing.
Why did the clock help with homework? It knew every second counted.
The textbook became a comedian. It had a chapter full of punchlines.
`),
  music: lines(`
Why did the guitar go to the doctor? It was feeling a little out of tune.
The drum applied for a job. It kept a steady beat.
Why did the piano host a party? It had plenty of keys to the house.
The flute took a vacation. It wanted a breath of fresh air.
Why did the trumpet get invited to the parade? It made everything sound grand.
The orchestra went shopping. Everyone stayed in harmony.
Why did the conductor bring a map? To keep the music on track.
My music playlist asked for a break. It was stuck on repeat.
The violin went to the beach. It needed to unwind its strings.
Why did the microphone win the contest? It had a strong voice.
The song became a gardener. It knew how to grow on people.
Why did the singer bring a ladder? To reach the high notes.
The bass guitar got a promotion. It was the foundation of the team.
The metronome never missed an appointment. It always kept time.
Why did the accordion buy a bigger bag? It needed room to expand.
The tambourine was a cheerful guest. It shook things up.
Why did the musician bring earplugs to practice? Their neighbor was rehearsing too.
The piano tuner loved puzzles. Every problem had a key.
Why was the dance floor so friendly? It gave everyone room to move.
The quiet song still made an impression. It spoke volumes.
`),
  sports: lines(`
Why did the football team go to the library? To check the playbook.
The basketball brought a parachute. It planned to bounce back.
Why did the runner bring a snack? They wanted a little extra fuel.
The tennis ball went on holiday. It needed a break from all the back and forth.
Why did the coach take a pencil? To draw up a winning plan.
The swimmer started a podcast. It made waves.
The soccer goal scored a new job. It was finally a target.
Why did the cyclist bring a bell? To keep up the ring of confidence.
The bowling ball was a good listener. It never went off on a tangent.
Why did the skateboard bring a camera? It wanted to capture every trick.
The hiking boots joined a club. They had a lot of ground to cover.
Why did the badminton shuttle start writing? It had a flight of imagination.
The goalkeeper brought a book. It was a save-worthy story.
Why did the chess player bring a ladder? To move up the rankings.
The skateboarder got a library card. They loved a good plot twist.
Why did the game controller take a rest? It needed time to recharge.
The puzzle piece joined a club. It wanted to find where it fit in.
Why did the dice love camping? It was always ready to roll.
My board game asked for a chair. It wanted a seat at the table.
The video game character went to bed. It needed a save point.
Why did the treasure chest tell jokes? It wanted to open up.
The chess knight took a dance class. It loved unusual steps.
My stopwatch has one hobby: making every moment count.
Why did the scoreboard smile? Things were looking up for its team.
The team mascot brought a mirror. It wanted to reflect good energy.
`),
  everyday: lines(`
The umbrella started a business. It had customers covered.
Why did the broom get promoted? It swept through the competition.
The couch wrote a novel. It was a comfortable read.
Why did the door go to school? To learn how to make an entrance.
The lightbulb had an idea. It was a bright one.
Why did the mirror win a prize? It reflected well on everyone.
The carpet started a travel blog. It wanted to cover more ground.
Why did the clock go to the dentist? It needed a little tick treatment.
The spoon signed up for a marathon. It wanted to stir up some excitement.
Why did the fridge tell a joke? It wanted to break the ice.
The vacuum got a new hobby. It was collecting dust.
Why did the lamp join a choir? It wanted to shine.
The towel became a motivational speaker. It helped everyone dry their doubts.
Why did the washing machine start a podcast? It had a spin on everything.
The elevator enjoyed its job. It had its ups and downs.
Why did the window start a journal? It liked a fresh perspective.
The pillow studied geography. It was always dreaming of new places.
Why did the curtain get an award? Its performance was a real showstopper.
The watering can became a coach. It helped everyone grow.
Why did the doorbell join a band? It had a nice ring to it.
The kettle started a newsletter. It was full of hot topics.
Why did the chair go to the museum? It wanted to sit for a portrait.
The sock joined a detective team. It was looking for its missing partner.
Why did the candle like birthdays? It made wishes brighter.
The rubber band joined a workout class. It was ready to stretch.
`),
  nature: lines(`
What do you call a snowman in summer? A puddle with a story.
The cloud wrote a novel. The ending was a bit misty.
Why did the mountain become a counselor? It helped people reach new heights.
The tree got a new job. It was branching out.
Why did the river have good manners? It went with the flow.
The rainbow opened a paint shop. It offered all the shades.
Why did the garden hire a comedian? It needed a little thyme to laugh.
The flower sent a thank-you note. It wanted to express its roots.
Why did the storm bring a drum? It was making thunderous music.
The hill became a writer. It always built to a climax.
Why did the ocean never worry about schedules? It had all the tides in the world.
The leaf went to the library. It wanted to turn over a new page.
Why did the cactus start a fashion line? It had a prickly sense of style.
The waterfall started a band. It had a flowing rhythm.
Why did the snowflake feel special? It was one of a kind.
The beach became a comedian. It delivered sandy punchlines.
Why did the wind love playing cards? It always shuffled the deck.
The acorn practiced patience. Great things grow with time.
Why did the mushroom open a hotel? It had plenty of room.
The rain bought a notebook. It wanted to jot down its drops.
Why did the river become a storyteller? It had a natural flow.
The fern liked online meetings. It could leaf whenever it wanted.
Why did the pebble like poetry? It appreciated smooth lines.
The mountain ordered a cup of tea. It preferred a high tea.
Why did the grass take a bow? The garden had a standing ovation.
`),
  dad: lines(`
I used to hate facial hair, but then it grew on me.
I only know 25 letters of the alphabet. I do not know Y.
I am reading a book about anti-gravity. It is impossible to put down.
A bicycle cannot stand on its own. It is two tired.
My electrician friend is delighted to be working in his current field.
I bought a pencil with two erasers. It was pointless.
What do you call cheese that is not yours? Nacho cheese.
I opened a store that sells only maps. Business is going places.
My friend started collecting clocks. They had too much time on their hands.
The magician got a job at the bakery. Every loaf disappeared.
I tried to catch some fog. I mist.
The photographer got married. The whole event was picture-perfect.
My friend sells invisible ink. Business is hard to see.
Why did the bicycle fall over? It was wheelie tired.
A broken clock has excellent timing twice a day.
The shoe salesperson had a lot of sole.
I was going to tell a joke about construction. I'm still working on it.
My friend invented a silent alarm clock. It didn't make much noise in the market.
The envelope went on a trip. It wanted to see where the post would take it.
The clock bought a lottery ticket. It figured it was about time.
A train of thought stopped at the wrong station.
I made a playlist for cleaning. It was quite a sweep hit.
The camera asked for space. It needed to focus on itself.
The balloon was a good negotiator. It knew when to let things go.
My bookmark is very reliable. It always holds my place.
The maze got a new job. It offered plenty of opportunities to get ahead.
The lamp was asked for advice. It shed some light on the matter.
My calendar doesn't need encouragement. It's got plenty of dates coming up.
The dictionary had the last word, as usual.
The elevator was feeling down. A friend lifted its spirits.
`),
  extra: lines(`
I told my laptop a joke. It needed a moment to process it.
Why did the calendar get promoted? It had a lot of dates lined up.
What do you call a musical spreadsheet? A cell-o.
Why was the broom late? It over-swept.
What is a computer’s favorite snack? Microchips.
`),
};

// The original all-jokes export remains available to other modules.
export const jokes = Object.freeze(Object.values(baseJokes).flat());

// Curated overlapping categories are intentional: a dad joke may also be a pun.
export const jokeBanks = Object.freeze({
  random: jokes,
  dad: Object.freeze([...baseJokes.dad, ...baseJokes.extra, ...baseJokes.animals.slice(0, 4)]),
  puns: Object.freeze([...baseJokes.dad, ...baseJokes.food.slice(0, 12), ...baseJokes.music.slice(0, 8)]),
  programming: Object.freeze([...baseJokes.programming, baseJokes.extra[0], baseJokes.extra[2], baseJokes.extra[4]]),
  animals: baseJokes.animals,
  food: baseJokes.food,
  science: baseJokes.science,
  math: baseJokes.math,
  school: baseJokes.school,
  music: baseJokes.music,
  sports: baseJokes.sports,
  everyday: Object.freeze([...baseJokes.everyday, baseJokes.extra[1], baseJokes.extra[3]]),
  nature: baseJokes.nature
});

export const jokeCategories = Object.freeze([
  { name: 'Random · all categories', value: 'random' },
  { name: 'Dad jokes', value: 'dad' },
  { name: 'Puns & wordplay', value: 'puns' },
  { name: 'Programming & technology', value: 'programming' },
  { name: 'Animals', value: 'animals' },
  { name: 'Food & drinks', value: 'food' },
  { name: 'Science & space', value: 'science' },
  { name: 'Math', value: 'math' },
  { name: 'School & books', value: 'school' },
  { name: 'Music', value: 'music' },
  { name: 'Sports', value: 'sports' },
  { name: 'Everyday life', value: 'everyday' },
  { name: 'Nature & weather', value: 'nature' }
]);


const baseCompliments = lines(`
Your kindness makes people feel welcome.
You have a wonderful way of making difficult things feel manageable.
Your curiosity is one of your best qualities.
You bring a little sunshine to every conversation.
Your creativity makes ordinary moments special.
You make teamwork feel effortless.
The way you listen is genuinely thoughtful.
Your patience is an underrated superpower.
You make room for other people's ideas.
You have a gift for explaining things clearly.
Your enthusiasm is contagious.
You make people feel comfortable being themselves.
Your positive energy makes this community brighter.
You approach challenges with a fresh perspective.
Your thoughtfulness shows in the little things.
You have a knack for noticing what matters.
Your persistence is inspiring.
You turn simple ideas into something memorable.
You are a wonderful teammate.
You make people feel heard.
You bring out the best in others.
Your ability to adapt is impressive.
You have a genuinely encouraging presence.
Your humor makes the day lighter.
Your imagination is a joy to see.
You give conversations a friendly spark.
You make learning something new look fun.
You are refreshingly genuine.
You have a great eye for detail.
Your effort deserves recognition.
You stay curious even when things get tricky.
You make collaboration feel natural.
Your calm approach is reassuring.
You have a talent for finding clever solutions.
Your good intentions shine through.
You add something unique to this group.
You make a great difference simply by showing up.
Your ideas are worth sharing.
You handle setbacks with admirable grace.
You have a wonderful sense of perspective.
Your encouragement can make someone's whole day.
Your sense of humor is a delight.
You make others feel included.
You turn awkward moments into friendly ones.
You are a source of good vibes.
You have a lovely way of putting people at ease.
Your willingness to learn is admirable.
Your confidence in others is uplifting.
Your dedication is noticeable.
You help create a space where people can grow.
You make small victories worth celebrating.
Your open-mindedness is refreshing.
You have a strong sense of fairness.
Your helpfulness is appreciated.
You can make a boring topic genuinely interesting.
Your voice adds color to conversations.
You have an excellent instinct for teamwork.
You make discovering new things exciting.
You bring warmth to this space.
Your originality is something to celebrate.
You give thoughtful feedback.
You have a quietly impressive determination.
Your generosity of spirit is wonderful.
You make others want to try their best.
You have a playful and welcoming spirit.
Your solutions are often surprisingly elegant.
You have a real knack for lifting the mood.
You make conversations more interesting.
You approach new ideas with admirable openness.
Your effort is making a difference.
You remind people that progress is possible.
You know how to keep things friendly.
Your good humor is a gift to the group.
You have a creative spark worth protecting.
You make community feel like community.
Your perspective is valuable.
You notice the little wins that others miss.
You are wonderfully considerate.
Your positive attitude is refreshing.
You have a knack for making people smile.
You give others the confidence to participate.
Your presence makes this place feel more alive.
You make it easier for people to work together.
Your ability to keep learning is impressive.
You bring a thoughtful balance to discussions.
Your enthusiasm for new ideas is inspiring.
You make challenges feel less intimidating.
Your kindness has a ripple effect.
You have a cheerful way of approaching problems.
You make the ordinary feel meaningful.
Your determination deserves applause.
You make good things happen through small actions.
You have a gift for building connections.
Your honesty is refreshing.
You have a wonderful sense of curiosity.
You make giving things a try feel worthwhile.
Your attention to detail makes a difference.
You have a talent for turning ideas into action.
You are an excellent source of encouragement.
You bring a sense of possibility to the room.
Your appreciation for others is lovely.
You help conversations move in a positive direction.
You are wonderfully inventive.
Your kindness is never wasted.
You bring a thoughtful touch to what you do.
You have a great capacity for growth.
You make people feel like they belong.
Your perspective can open new doors.
Your ability to laugh and keep going is admirable.
You help make this community a nicer place.
You have a lovely balance of curiosity and warmth.
You are a surprisingly good problem solver.
Your willingness to help speaks volumes.
Your energy makes shared activities more enjoyable.
You have a sharp mind and a kind approach.
You make a great conversation partner.
Your supportive attitude is appreciated.
You bring fresh ideas to familiar situations.
You are a reminder that little acts of kindness matter.
You have your own special way of making things better.
Your personality adds a wonderful touch to the group.
You make creative thinking look easy.
Your presence is appreciated more than you know.
You can turn a simple moment into a good memory.
You deserve credit for the progress you make.
You make this community a little more awesome.
`);

const baseRoasts = lines(`
Your loading screen has a loading screen.
Your Wi-Fi is faster than your decision-making, and that is saying something.
Your strategy guide is just the word improvise.
You could miss a tutorial button while clicking directly on it.
Your chess opening is called the unexpected vacation.
You take the scenic route even in a straight line.
Your keyboard probably asks you for directions.
Your calendar is confused about what day you think it is.
You have the energy of a laptop at one percent.
Your plans come with a surprise bonus plan called plan B.
Your inventory is organized by vibes.
Your brain's progress bar is mostly decorative today.
You could turn a coin flip into a three-hour debate.
Your navigation skills make a compass request backup.
You bring a plot twist to every instruction manual.
Your team calls you the wildcard because nobody knows what happens next.
Your cooking timer needs a timer.
Your jokes arrive with a delayed delivery notification.
You could get distracted during a loading screen.
Your map has started asking strangers for help.
Your idea of multitasking is opening another tab.
You have a talent for finding the only wrong button.
Your speedrun includes a sightseeing tour.
Your checklist has a checklist for its checklist.
Your sandwich recipe requires patch notes.
Your keyboard deserves overtime pay.
Your last-minute plans have a subscription service.
Your search history is probably just where did I put that.
Your superpower is making a five-minute task into an adventure.
Your puzzle piece is trying its best to blend in with the table.
Your desktop icons have formed their own civilization.
You could confuse a weather app about the season.
Your dramatic entrance comes with a rerun.
Your chess pieces are filing a request for better management.
Your game plan is mostly a collection of hopeful gestures.
Your favorite cardio is running late.
Your typing speed changes with the moon phases.
You are the reason the tutorial has a second tutorial.
Your inventory management looks like a yard sale.
Your reaction time has a loading animation.
Your calendar has booked itself a holiday from your schedule.
Your plans are impressively creative, especially the parts that go wrong.
Your GPS says recalculating with genuine affection.
You could forget a password while resetting the password.
Your cooking show would be classified as a mystery series.
You bring extra surprises to every predictable game.
Your to-do list is doing more than you are.
Your desktop wallpaper is the most organized part of your setup.
Your shortcut has two scenic detours.
Your strategy is so mysterious even you can't spoil it.
Your lock screen has better timing than your punchlines today.
You could teach a class in advanced procrastination.
Your alarm clock has filed an appeal.
Your notes app contains the entire history of your abandoned plans.
Your game controller needs a moment to process that move.
You make a simple recipe feel like a boss fight.
Your desk is an archaeological dig in progress.
Your group chat is waiting for the plot to develop.
Your snack break has a sequel.
Your backpack has a storage system known only to you.
Your imaginary assistant needs an assistant.
Your mouse cursor looks just as lost as you do.
Your playlist is a mood swing with shuffle enabled.
Your browser tabs are having a family reunion.
Your strategy is to surprise the opponent and yourself.
Your sense of direction deserves its own comedy special.
Your instruction manual is in a different universe.
You have turned accidental side quests into a lifestyle.
Your clock is a spectator sport.
Your game character has more patience than your loading screen.
Your study session was sponsored by distractions.
Your map marker is trying to locate your map marker.
Your game save file is probably called final_final_really_final.
Your snack choices have more consistency than your schedule.
Your plan for organizing things starts with a new pile.
Your calculator is double-checking itself after meeting you.
Your trophy shelf has a special place for participation.
Your superhero name would be Captain Almost Ready.
Your calendar notification is about to send another notification.
Your memory is selective enough to qualify as a premium filter.
Your adventure begins every time you look for your keys.
Your turn in a game is always a mystery episode.
Your recipe's secret ingredient is uncertainty.
Your phone's battery has a better work-life balance.
Your strategy board looks like modern art.
You could make a compass go for a walk.
Your motivation and your pillow are negotiating a treaty.
Your desk lamp is the brightest thing in your room's planning committee.
Your walk to the fridge takes a surprising number of turns.
Your task queue has a waiting room.
Your game tutorial probably needs a replay button.
Your reaction to deadlines deserves a dramatic soundtrack.
Your schedule is a work in progress since the first draft.
Your shopping list includes the things you forgot to buy yesterday.
Your shortcut is taking the long way to become a shortcut.
Your bookmark is waiting for you to return to page one.
Your mission objective seems to change every ten minutes.
Your five-minute break has an extended edition.
Your mouse pad has more direction than your current plan.
Your doorbell has better timing than you today.
Your organization method is called controlled mystery.
Your plans have a strong opening and a very flexible ending.
Your inbox is holding a reunion of unread messages.
Your clock understands the concept of time better than your weekend.
Your gaming chair has more hours logged than your character.
Your focus went out for snacks and never came back.
Your random button is starting to feel personally attacked.
Your alarm snooze button is your most committed teammate.
Your plans are so abstract they belong in a gallery.
Your thinking time has a commercial break.
Your desk calendar is waiting for the next season.
Your game soundtrack is doing most of the heavy lifting.
Your keyboard probably whispers good luck before every message.
Your favorite strategy is called let's see what happens.
Your bookmark has been enjoying a very long vacation.
Your pencil is ready to make edits to your life plan.
Your laptop is working hard to keep up with your tabs.
Your grand plan starts with a quick snack and a nap.
Your practice round has a practice round.
Your victory dance is ready long before the victory.
Your adventure log is filled with unexpected tasks.
Your schedule is still downloading the next update.
Your controller is asking for a strategy meeting.
Your puzzle solution is making an impressive entrance from the wrong direction.
Your game lobby knows more about your plans than you do.
Your notes are organized by the ancient art of maybe later.
`);

export const memes = lines(`
Me: one more game. | Also me: sees sunrise.
When the build works on the first try. | Suspicious.
Opened one browser tab. | Somehow running an entire archive.
When someone says quick meeting. | An hour later: still on slide two.
Me before the update: confident. | Me after the update: reading the changelog.
The game tutorial said easy. | The boss disagrees.
When the Wi-Fi returns. | The entire house celebrates.
I cleaned my desktop. | By moving everything into one folder called stuff.
My brain at 2 AM: ten great ideas. | My brain at 8 AM: none of the above.
The printer says paper jam. | The paper tray looks innocent.
Me: I will sleep early. | The recommendation algorithm: one more video.
Group project roles. | The planner, the doer, the snack provider.
When the playlist hits exactly the right song. | Main character moment.
The recipe says a pinch. | Me with the entire spice jar.
Me: I know the route. | GPS: please reconsider.
When the teacher says pick a partner. | Instant strategic planning.
Today's productivity: made a list. | Tomorrow's productivity: find the list.
My desk before cleaning. | My desk during cleaning: somehow worse.
When you finish a puzzle. | And discover the extra piece under the chair.
I am not procrastinating. | I am allowing ideas to marinate.
When the bot replies instantly. | Meanwhile the printer still loading.
Me buying a notebook. | Imagining a completely new organized life.
The first day of a new hobby. | Already researching professional equipment.
Me opening the fridge. | Hoping the options updated since five minutes ago.
When the group chat is finally quiet. | Someone types good morning.
The meeting is optional. | The curiosity is mandatory.
When the automatic save icon disappears. | Sudden trust issues.
Reading a book at night. | Just one more chapter is a dangerous sentence.
The tutorial: simple steps. | My screen: a completely different menu.
The coffee is ready. | The human is still booting.
My video game character: rich. | My inventory: full of rocks.
When a friend remembers your favorite snack. | Legendary friendship unlocked.
When the song ends right as you arrive. | Perfect cinematic timing.
Opened the calendar to plan. | Spent ten minutes choosing a theme.
Me: I will not overthink it. | My brain: let's examine every possible outcome.
When the weather finally matches your outfit. | Small victory.
The new charger works. | The old one suddenly works too.
Group chat says good night. | Five minutes later: a completely new conversation.
When the puzzle answer is obvious afterward. | Why was I like this?
Me trying to take a quick photo. | Seventeen photos of the same angle.
When an old game gets an update. | Time to revisit the entire universe.
The grocery list says three things. | The basket has twelve.
When a teammate saves the round. | Immediate appreciation mode.
Me before making tea. | Me forgetting the tea while making tea.
The search results know exactly what I meant. | Technology is impressive sometimes.
The download says one minute left. | Time becomes a philosophical question.
When a small bug takes all afternoon to fix. | The fix: one tiny typo.
Me attempting a simple drawing. | Accidentally inventing a new animal.
When the last snack is yours. | Carefully planned celebrations.
My favorite feature of a finished task. | The checkmark.
I had a clear plan. | Then someone suggested pizza.
When the internet goes down. | Remembering the offline hobbies.
When everyone chooses the same answer in trivia. | Collective confidence.
When you remember a forgotten password. | Secret achievement unlocked.
Me organizing my phone apps. | Opening the search bar anyway.
When the project finally compiles. | Do not touch anything.
The weather forecast says sunny. | The umbrella stays in my bag just in case.
My brain after a successful joke. | Replay button activated.
When a random teammate is unexpectedly helpful. | Faith in multiplayer restored.
Me: a quick break. | Also me: exploring the entire encyclopedia.
`).map((m) => m.split(' | '));

// Topic labels are independent of the text/image format. Assignment is explicit
// so a requested category never falls back to unrelated jokes.
const takeMemes = (...indices) => indices.map(index => memes[index]);
const original = (...rows) => rows.map(row => Object.freeze(row.split(' | ')));
const localTopics = {
  relatable: [...takeMemes(0,2,3,8,10,14,16,17,19,21,23,27,29,33,34,39,43,50,54,59)],
  wholesome: [...takeMemes(31,35,42,48,49,57,58), ...original(
    'When someone remembers a tiny detail about you. | Unexpected happiness unlocked.',
    'You helped a stranger understand something. | Today was not wasted.',
    'Friend: I saved you a seat. | The smallest things are the biggest things.',
    'When your pet finally trusts you. | Achievement unlocked: best friend.'
  )],
  gaming: [...takeMemes(0,5,18,30,38,40,42,52,58), ...original(
    'My strategy guide: plan every move. | My actual strategy: jump and hope.',
    'The inventory is full. | Suddenly every rock is emotionally important.'
  )],
  technology: [...takeMemes(1,2,4,6,7,9,20,26,28,36,44,45,46,51,53,54,55)],
  school: [...takeMemes(11,15,21,27), ...original(
    'The teacher says revision only. | The board fills with new equations.',
    'Me: I know this chapter. | The practice question: allow me to introduce myself.',
    'Group project due tomorrow. | Everyone becomes an expert in time management.',
    'The lecturer asks if there are questions. | The entire room becomes a library.',
    'My notebook looks neat. | The actual understanding is still loading.',
    'Exam ends in five minutes. | My handwriting unlocks its final form.'
  )],
  food: [...takeMemes(13,23,29,31,41,43,48,50), ...original(
    'Me: just a little snack. | The snack becomes a five-course adventure.',
    'The timer says dinner is ready. | The entire family teleports.'
  )],
  animals: original(
    'The kitten discovers a cardboard box. | Luxury apartment acquired.',
    'The puppy hears the word walk. | All operating systems activated.',
    'The rabbit has one piece of lettuce. | A five-star dining experience.',
    'The capybara has no opinion. | Inner peace level: legendary.',
    'The panda prepares for the day. | Step one: snacks. Step two: more snacks.',
    'My cat ignores the new toy. | The delivery box receives five stars.',
    'The tiny bird starts singing. | A concert with no ticket fees.',
    'The fox takes a nap in the sunshine. | Out of office until further notice.'
  ),
  casual: [...takeMemes(3,8,10,12,14,16,17,19,22,24,25,29,32,33,34,35,37,39,41,47,48,56,57,59)]
};
export const memeCategories = Object.freeze([
  {name:'Random · all topics', value:'random'},
  {name:'Relatable / Me IRL', value:'relatable'},
  {name:'Wholesome', value:'wholesome'},
  {name:'Gaming', value:'gaming'},
  {name:'Technology & programming', value:'technology'},
  {name:'School & studying', value:'school'},
  {name:'Food & snacks', value:'food'},
  {name:'Animals', value:'animals'},
  {name:'Casual & everyday', value:'casual'}
]);
export const memeBanks = Object.freeze({
  random: Object.freeze([...new Map([...memes, ...Object.values(localTopics).flat()].map(row=>[row.join('|'),row])).values()]),
  ...Object.fromEntries(Object.entries(localTopics).map(([k,v])=>[k,Object.freeze(v)]))
});

export const compliments=Object.freeze([...new Set([...baseCompliments,...moreCompliments])]);
export const roasts=Object.freeze([...new Set([...baseRoasts,...moreRoasts])]);
