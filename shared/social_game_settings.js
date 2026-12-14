export const interactions={
 kiss:['💋','Kiss','kiss','kisses'],hug:['🤗','Hug','hug','hugs'],pat:['✋','Pat','pat','pats'],cuddle:['🫂','Cuddle','cuddle','cuddles'],handholding:['🤝','Handholding','handhold','holds hands with'],highfive:['🙌','High five','highfive','high-fives'],slap:['👋','Slap','slap','playfully slaps'],punch:['👊','Punch','punch','playfully punches'],bite:['😬','Bite','bite','playfully bites'],poke:['👉','Poke','poke','pokes'],tickle:['😄','Tickle','tickle','tickles'],bang:['💥','Bang','shoot','starts a fictional action scene with'],blush:['😊','Blush','blush','blushes at'],cry:['😢','Cry','cry','cries with'],smile:['😁','Smile','smile','smiles at'],smug:['😏','Smug','smug','smirks at'],pout:['😤','Pout','pout','pouts at'],stare:['👀','Stare','stare','stares at'],dance:['💃','Dance','dance','dances with'],dab:['😎','Dab','dab','dabs with'],baka:['😅','Baka','baka','teases'],greet:['👋','Greet','wave','waves to'],wasted:['😵','Wasted','facepalm','shares a dramatic reaction with'],insult:['😜','Insult','baka','playfully teases'],wink:['😉','Wink','wink','winks at']
};
export const maxGifs=25;
export function gifURL(raw){
 try{const u=new URL(String(raw).trim());if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>1000)return null;
 const h=u.hostname;
 if(['giphy.com','www.giphy.com'].includes(h)&&u.pathname.startsWith('/gifs/')){const id=u.pathname.split('-').at(-1);if(/^[A-Za-z0-9]+$/.test(id))return 'https://media.giphy.com/media/'+id+'/giphy.gif';}
 const approved=/^(?:media\d*\.giphy\.com|media\.tenor\.com|c\.tenor\.com|cdn\.klipy\.com|media\.klipy\.com|nekos\.best|cdn\.nekos\.best|cdn\.discordapp\.com|media\.discordapp\.net)$/.test(h);
 return approved&&/\.gif$/i.test(u.pathname)?u.href:null;
 }catch{return null}
}
export const gifDefaults=()=>Object.fromEntries(Object.keys(interactions).map(k=>[k,{mode:'augment',urls:[]}]));
export function normalizeGifs(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!Object.hasOwn(interactions,k)))throw Error('Invalid interaction settings');
 const out=gifDefaults();for(const [k,v] of Object.entries(value)){
 if(!v||!['augment','replace'].includes(v.mode)||!Array.isArray(v.urls)||v.urls.length>maxGifs||Object.keys(v).some(k=>!['mode','urls'].includes(k)))throw Error('Each interaction allows up to 25 GIFs.');
 const urls=v.urls.map(gifURL);if(urls.some(x=>!x)||new Set(urls).size!==urls.length)throw Error('Use distinct supported HTTPS GIF links.');
 out[k]={mode:v.mode,urls};
 }return out;
}
export const colourDefaults=()=>[['red','#ED4245'],['orange','#F47B2B'],['yellow','#F1C40F'],['green','#57F287'],['teal','#1ABC9C'],['blue','#3498DB'],['purple','#9B59B6'],['pink','#EB459E'],['brown','#8B5A2B'],['black','#2C2F33'],['gray','#95A5A6'],['white','#ECF0F1']].map(([id,color])=>({id,name:id[0].toUpperCase()+id.slice(1),color,secondary:'#FFFFFF',style:'solid',enabled:true,allowedRoles:[],minLevel:0}));
export const colorHex=s=>typeof s==='string'&&/^#[0-9a-fA-F]{6}$/.test(s);
export function validatePalette(value,roleExists){
 if(!Array.isArray(value)||value.length>25||new Set(value.map(x=>x?.id)).size!==value.length||new Set(value.map(x=>String(x?.name??'').trim().toLowerCase())).size!==value.length)throw Error('Palette supports up to 25 distinct colors.');
 for(const x of value){if(!x||Object.keys(x).some(k=>!['id','name','color','secondary','style','enabled','allowedRoles','minLevel'].includes(k))||typeof x.id!=='string'||!/^[\w-]{1,40}$/.test(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>40||!colorHex(x.color)||!colorHex(x.secondary)||!['solid','gradient','holographic'].includes(x.style)||typeof x.enabled!=='boolean'||!Number.isInteger(x.minLevel)||x.minLevel<0||x.minLevel>1000||!Array.isArray(x.allowedRoles)||x.allowedRoles.length>25||new Set(x.allowedRoles).size!==x.allowedRoles.length||x.allowedRoles.some(id=>!roleExists(id)))throw Error('Invalid palette entry or role gate.');}
 return value;
}
export function colourGate(c,roles,level){return (!c.allowedRoles?.length||c.allowedRoles.some(id=>roles.includes(id)))&&level>=(c.minLevel??0)}
export const animeSeries=[[21,'One Piece'],[20,'Naruto'],[1735,'Naruto Shippuden'],[16498,'Attack on Titan'],[1535,'Death Note'],[5114,'Fullmetal Alchemist: Brotherhood'],[38000,'Demon Slayer'],[40748,'Jujutsu Kaisen'],[31964,'My Hero Academia'],[11061,'Hunter × Hunter'],[269,'Bleach'],[22319,'Tokyo Ghoul'],[30276,'One Punch Man'],[11757,'Sword Art Online'],[9253,'Steins;Gate'],[38691,'Dr. Stone'],[38680,'Fruits Basket'],[20583,'Haikyu!!'],[44511,'Chainsaw Man']];
export const gameCatalog={
 guess:['Guess the Character','Identify an anime character from a blurred image.','/game guess','Solo / versus'],
 album:['Guess the Album','Identify an album from its title clue or cover when available.','/game album','Solo / versus'],
 wordle:['One Piece Wordle','Find the daily five-letter character name.','/game wordle','Daily'],
 'onepiece-quiz':['One Piece Quiz','Test your knowledge of the series.','/game onepiece-quiz','Solo / versus'],
 bombparty:['Bomb Party','Find a valid word containing the displayed syllable.','/game bombparty','Solo / versus'],
 spellrace:['Spell Race','Type the displayed word before your opponent.','/game spellrace','Solo / versus'],
 hangman:['Hangman','Reveal a hidden word before running out of attempts.','/game hangman','Solo / versus'],
 connect4:['Connect Four','Connect four pieces on a shared board.','/game connect4','1 vs 1'],
 tictactoe:['Tic-Tac-Toe','Make three in a row against a member.','/game tictactoe','1 vs 1'],
 rps:['Rock Paper Scissors','Play a private-choice match against a member or NEXUS.','/game rps','Solo / versus'],
 minesweeper:['Minesweeper','Reveal safe tiles and avoid hidden mines.','/game minesweeper','Solo'],
 bingo:['Bingo','Complete a line on a randomly generated number board.','/game bingo','Solo / versus'],
 elimination:['Elimination','A fictional random elimination round with no weapons or stakes.','/game elimination','Versus'],
 trivia:['Trivia','Answer general knowledge questions.','/trivia','Solo'],
 wordguess:['Word Guess','Solve a word from a clue.','/wordguess','Solo'],
 riddle:['Riddles','Solve a riddle with limited attempts.','/riddle','Solo'],
 scramble:['Scramble','Unscramble a word.','/game puzzle','Solo'],
 number:['Number Guess','Find a number from 1 to 100.','/game puzzle','Solo'],
 math:['Math','Solve a generated calculation.','/game puzzle','Solo'],
 'higher-lower':['Higher or Lower','Predict a hidden number.','/game puzzle','Solo'],
 memory:['Memory','Memorize a sequence of digits.','/game puzzle','Solo'],
 typing:['Typing','Repeat a generated phrase.','/game puzzle','Solo'],
 daily:['Daily Trivia','Solve the daily knowledge question.','/game puzzle','Solo'],
 td:['Truth or Dare','Choose a community-safe truth or dare.','/td','Solo'],
 '2048':['2048','Merge number tiles.','/arcade game:2048','Arcade'],
 snake:['Snake','Guide the snake safely.','/arcade game:snake','Arcade'],
 battleship:['Battleship','Locate hidden ships.','/arcade game:battleship','Arcade'],
 reaction:['Reaction Test','Test reaction speed.','/arcade game:reaction','Arcade']
};
export function gameAllowed(c,game,channel){return c.enabled!==false&&!(c.disabledGames??[]).includes(game)&&(c.channelMode!=='only'||(c.gameChannels??[]).includes(channel))}
