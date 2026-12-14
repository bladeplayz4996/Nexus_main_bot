import {randomInt,randomUUID,createHash} from 'node:crypto';
import sharp from 'sharp';
import {q,getDatabase} from '../global_addons/db.js';
import {config} from '../global_addons/config_service.js';
import {requireThat,reply} from '../commands/common.js';
import {gameAllowed,animeSeries,gameCatalog} from '../../shared/social_game_settings.js';
import {providerJSON} from './next_content.js';
import {downloadAnimalImage} from './image_download.js';
import {wordBank} from './trivia_bank.js';
const pick=a=>a[randomInt(a.length)];
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const norm=x=>String(x??'').normalize('NFKC').trim().toLowerCase();
const noMentions={parse:[],repliedUser:false};
const dictionary=[...new Set([...wordBank.map(x=>norm(x[0])),...'planet orchid harbor quartz nebula lantern compass cascade crystal forest rocket saturn mirror velvet breeze summit pioneer glacier diamond comet dragon thunder sunrise island apple banana orange pineapple strawberry blueberry raspberry blackberry watermelon lemon lime mango coconut apricot grape peach pear cherry plum avocado bread butter coffee chocolate cucumber carrot tomato potato spinach mushroom cabbage broccoli onion garlic ginger pepper pumpkin elephant giraffe leopard tiger lion dolphin whale shark octopus penguin eagle falcon parrot sparrow pigeon rabbit badger beaver otter squirrel hamster monkey turtle lizard crocodile butterfly dragonfly grasshopper cricket beetle spider scorpion cricket keyboard computer monitor printer speaker microphone telescope microscope microscope laboratory chemistry physics biology geography mathematics history literature language orchestra guitar trumpet violin piano cello drums flute clarinet saxophone harmony melody rhythm ocean mountain valley river canyon desert jungle meadow rainforest sunset sunrise midnight morning afternoon twilight thunderstorm hurricane rainfall snowfall avalanche earthquake volcano waterfall rainbow cloud weather atmosphere astronaut astronautics galaxy universe asteroid satellite orbit meteor eclipse telescope constellation sapphire emerald ruby diamond aquamarine amethyst turquoise topaz opal garnet platinum silver copper bronze iron magnesium aluminium titanium oxygen hydrogen nitrogen carbon helium neon argon krypton bicycle motorcycle airplane train subway tram scooter helicopter sailboat submarine skateboard snowboarding football basketball baseball volleyball tennis badminton cricket hockey swimming running jumping cycling reading writing drawing painting singing dancing cooking baking gardening hiking camping fishing walking travelling library school college university classroom teacher student professor engineer architect physician nurse surgeon scientist programmer developer mechanic carpenter electrician plumber musician artist sculptor designer photographer builder athlete captain pilot sailor explorer mountain climber astronaut accountant journalist reporter activist historian philosopher encyclopedia dictionary adventure courage curiosity happiness kindness friendship patience gratitude harmony imagination creativity knowledge memory challenge puzzle riddle mystery question answer solution problem strategy competition tournament championship victory celebration festival holiday carnival birthday anniversary wedding parade lantern firework gemstone necklace bracelet bracelet ring necklace button zipper pocket jacket sweater hoodie trousers jeans shorts shirt dress skirt scarf glove boot shoe sandal backpack suitcase passport ticket station airport platform bridge tunnel highway railway road street avenue building skyscraper apartment mansion cottage cabin castle palace temple tower museum theater cinema stadium arena garden park playground fountain statue monument picture frame window curtain carpet blanket pillow mattress bedroom kitchen bathroom corridor ceiling floor wall doorway staircase balcony terrace basement roof chimney cellar'.split(' ')])].filter(x=>/^[a-z]{3,24}$/.test(x));
const names=['LUFFY','NAMI','ZORO','SANJI','ROBIN','BROOK','CHOPPER','JINBE','FRANKY','USOPP','SHANKS','BUGGY','ACE','SABO','VIVI','LAW','KID','KAIDO','DOFLAMINGO','SMOKER','TASHIGI','COBY','GARP','KUZAN','KIZARU','AKAINU','SENGOKU','SOGEKING','ENEL','CROCODILE','HANCOCK','MIHAWK','RAYLEIGH','ROGER','ODEN','YAMATO','CARROT','PERONA','BONNEY','KUMA','MORIA','REBECCA','SHIRAHOSHI','BARTOLOMEO','PUDDING','BEPPO','DRAKE','KOBRA','PEDRO','CARIBOU','PAGAYA','CONIS','KALIFA','KAKU','JABRA','BLUENO','KUMADORI','FUKURO','KAYA','GENZO','NOJIKO','ARLONG','HATCHAN','CHEW','KUINA','GIN','PEARL','ZEFF','DON','KRIEG','MOHJI','CABAJI','RICHIE','ALVIDA','MAKINO','WOOP','DADAN','DOGRA','MAGRA','BELLEMERE','WAPOL','DALTON','KUREHA','HILULUK','KOHZA','PELL','CHAKA','BELLAMY','SARQUISS','WYER','WIPER','SATORI','OHM','SHURA','GEDATSU','AISA','KAMAKIRI','HOTORI','KOTORI','NOLA','ICEBURG','PAULIE','TILÉSTONE','PEEPLEY','LUCCI','SPANDAM','SPANDINE','SAUL','OLVIA','TSURU','SADI','HANYABAL','MAGELLAN','DOMINO','IVANKOV','INAZUMA','JINBE','VISTA','JOZU','MARCO','THATCH','IZOU','DADAN','KIKU','RAIZO','KINEMON','HYO','KAWAMATSU','KING','QUEEN','JACK','UL TI','PAGEONE','SASAKI','BLACKMARIA','HOLD EM','BATMAN','GAZELLEMAN','TAMA','TOKO','OTAMA','SHINOBU','TSURU','HYORI','KOMURASAKI'];
const facts=[['Who is the captain of the Straw Hat Pirates?','LUFFY'],['Who is the Straw Hat swordsman?','ZORO'],['Who is the navigator of the Straw Hats?','NAMI'],['Who is the Straw Hat cook?','SANJI'],['Who is the Straw Hat archaeologist?','ROBIN'],['Who is the Straw Hat musician?','BROOK'],['Who is the Straw Hat doctor?','CHOPPER'],['Who is the Straw Hat shipwright?','FRANKY'],['Who is the Straw Hat helmsman?','JINBE'],['Who is the Straw Hat sniper?','USOPP'],['Which pirate gave Luffy his straw hat?','SHANKS'],['Who was known for the Bara Bara no Mi?','BUGGY'],['Who was known as Fire Fist?','ACE'],['Who was the Revolutionary Army chief of staff?','SABO'],['Who is the princess of Alabasta?','VIVI'],['Who captains the Heart Pirates?','LAW'],['Who captains the Kid Pirates?','KID'],['Who was called the King of the Pirates?','ROGER'],['Who used the Goro Goro no Mi?','ENEL'],['Who is known as the Pirate Empress?','HANCOCK'],['Who is known as Hawk Eyes?','MIHAWK'],['Who is known as the Dark King?','RAYLEIGH'],['Who is a Marine known as the Hero?','GARP'],['Who commanded Thriller Bark?','MORIA'],['Who is the daughter of King Neptune?','SHIRAHOSHI'],['Who is known as the Surgeon of Death?','LAW']];
export const extraGameKeys=['guess','album','wordle','onepiece-quiz','bombparty','spellrace','hangman','minesweeper','bingo','elimination'];
const versus=new Set(['guess','album','onepiece-quiz','bombparty','spellrace','hangman','bingo','elimination','rps']);
export async function assertGame(i,key){const c=await config(i.guildId,'games');requireThat(gameAllowed(c,key,i.channelId),'This game cannot be started in this channel.');return c}
export async function recordGameStart(i,game){try{await q('record.create',[i.guildId,'game_usage',i.id??randomUUID(),JSON.stringify({game,user:i.user.id,time:Date.now()}),i.user.id]);if(randomInt(100)===0){const col=getDatabase().collection('records');await col.deleteMany({guild_id:i.guildId,kind:'game_usage','data.time':{$lt:Date.now()-30*86400000}});await col.deleteMany({guild_id:i.guildId,kind:'minigame_round','data.expires':{$lt:Date.now()-86400000}});}}catch{}}
export async function gameUsage(g){const rows=(await q('record.list',[g.id,'game_usage'])).rows.filter(x=>x.data.time>Date.now()-30*86400000),counts={};for(const r of rows)counts[r.data.game]=(counts[r.data.game]??0)+1;return {counts,total:rows.length,members:new Set(rows.map(x=>x.data.user)).size}}
export function wordleFeedback(answer,guess){
 const out=Array(5).fill('⬛'),remaining={};for(let i=0;i<5;i++){if(answer[i]===guess[i])out[i]='🟩';else remaining[answer[i]]=(remaining[answer[i]]??0)+1;}
 for(let i=0;i<5;i++)if(out[i]!=='🟩'&&remaining[guess[i]]>0){out[i]='🟨';remaining[guess[i]]--;}return out.join('');
}
export function createExtraState(game,{seedDate=new Date(),opponent=false}={}){
 const s={game,status:'active',attempts:5,history:[],guesses:{},moves:{},winner:null};
 if(game==='minesweeper'){s.mines=shuffle(Array.from({length:16},(_,i)=>i)).slice(0,4);s.revealed=[];s.prompt='Reveal 12 safe squares. Avoid the four hidden mines.';}
 else if(game==='wordle'){const daily=seedDate.toISOString().slice(0,10),pool=names.filter(x=>x.length===5);s.answer=pool[createHash('sha256').update(daily).digest().readUInt32BE(0)%pool.length];s.attempts=6;s.prompt='Guess a five-letter One Piece character name. Green = correct position, yellow = wrong position.';}
 else if(game==='onepiece-quiz'){const [question,answer]=pick(facts);s.prompt=question;s.answer=answer;s.options=shuffle([answer,...shuffle(names.filter(n=>n!==answer)).slice(0,3)]);s.attempts=1;}
 else if(game==='spellrace'){s.answer=pick(dictionary.filter(x=>x.length>=6));s.prompt='Type this word exactly: **'+s.answer+'**';s.attempts=2;}
 else if(game==='bombparty'){const word=pick(dictionary),pos=randomInt(0,word.length-1);s.syllable=word.slice(pos,pos+2);s.prompt='Enter an English word containing **'+s.syllable.toUpperCase()+'**. You have 30 seconds.';s.attempts=2;}
 else if(game==='hangman'){s.answer=pick(dictionary);s.letters=[];s.attempts=6;s.prompt='Guess a letter or the entire word.';}
 else if(game==='bingo'){s.called=[];s.boards=[0,1].map(()=>shuffle(Array.from({length:25},(_,i)=>i+1)).slice(0,9));s.prompt='Call numbers until your 3 × 3 board completes a row, column, or diagonal.';}
 else if(game==='elimination'){s.prompt='A fictional knockout round. Press Ready to enter the random draw.';s.attempts=1;}
 else if(game==='rps'){s.prompt='Choose Rock, Paper or Scissors. Choices remain hidden until both players lock in.';}
 else if(!['guess','album'].includes(game))throw Error('Unknown game');
 if(opponent)s.status='pending';return s;
}
async function imageQuestion(game,c){
 if(process.env.FUN_EXTERNAL_CONTENT==='false')throw Error('External content is disabled by the bot owner.');
 if(game==='guess'){
  const pool=animeSeries.filter(([id])=>!c.animeSeries.length||c.animeSeries.includes(id)),[id,title]=pick(pool);
  const data=await providerJSON('https://api.jikan.moe/v4/anime/'+id+'/characters',3600000);
  const chars=[...new Map((data.data??[]).map(x=>x.character).filter(x=>x?.name&&x.images?.jpg?.image_url).map(x=>[x.mal_id,x])).values()];
  requireThat(chars.length>=4,'Character provider has insufficient results. Try another round.');
  const answer=pick(chars),opts=shuffle([answer,...shuffle(chars.filter(x=>x.mal_id!==answer.mal_id&&x.name!==answer.name)).slice(0,3)]);
  const raw=await downloadAnimalImage(answer.images.jpg.image_url,['cdn.myanimelist.net'],4500,{format:'png',maxSize:400});
  return {prompt:'Identify the blurred character from **'+title+'**.',answer:answer.name,options:opts.map(x=>x.name),image:await sharp(raw).blur(7).png().toBuffer(),source:'Jikan / MyAnimeList',attempts:1};
 }
 const artist=pick(['The Beatles','Queen','ABBA','Adele','Coldplay','Taylor Swift','Beyoncé','Linkin Park','Radiohead','Daft Punk','U2','The Weeknd','Pink Floyd','Kendrick Lamar','Fleetwood Mac','Nirvana','Rihanna','Bruno Mars','Eminem','Elton John','Metallica','David Bowie','Arctic Monkeys','Oasis','Alicia Keys','Dua Lipa','Paramore','Imagine Dragons','Sia','Shakira','BTS','Ed Sheeran']);
 const data=await providerJSON('https://musicbrainz.org/ws/2/release-group/?query='+encodeURIComponent('artist:"'+artist+'" AND primarytype:album')+'&fmt=json&limit=50',3600000);
 const albums=[...new Map((data['release-groups']??[]).filter(x=>x.title&&x['first-release-date']&&x['primary-type']==='Album').map(x=>[x.title,x])).values()];
 requireThat(albums.length>=4,'Album provider has insufficient results. Try again.');
 const answer=pick(albums),other=shuffle(albums.filter(x=>x.title!==answer.title)).slice(0,3),year=answer['first-release-date'].slice(0,4);
 let image=null;
 try{const raw=await downloadAnimalImage('https://coverartarchive.org/release-group/'+answer.id+'/front-250',['coverartarchive.org','archive.org','*.archive.org'],4000,{format:'png',maxSize:400});image=await sharp(raw).blur(8).png().toBuffer()}catch{}
 const titleClue=answer.title.split(/\s+/).map(w=>w[0]+'·'.repeat(Math.max(0,w.length-1))).join(' ');
 return {prompt:image?'Identify this blurred album cover by **'+artist+'**.':'Album by **'+artist+'** · released '+year+' · title clue: **'+titleClue+'**',answer:answer.title,options:shuffle([answer,...other]).map(x=>x.title),image,source:'MusicBrainz'+(image?' / Cover Art Archive':''),attempts:1};
}
async function animeQuizQuestion(){
 if(process.env.FUN_EXTERNAL_CONTENT==='false')return null;
 try{const result=await providerJSON('https://api.jikan.moe/v4/anime/21/characters',3600000);
 const chars=(result.data??[]).filter(x=>x.character?.name&&x.voice_actors?.some(v=>v.language==='Japanese'&&v.person?.name));
 if(chars.length<4)return null;const chosen=pick(chars),actor=chosen.voice_actors.find(v=>v.language==='Japanese').person;
 const other=shuffle(chars.filter(x=>x.character.name!==chosen.character.name&&!x.voice_actors.some(v=>v.language==='Japanese'&&v.person?.mal_id===actor.mal_id))).slice(0,3);
 if(other.length!==3)return null;return {prompt:'Which One Piece character is voiced by **'+actor.name+'** in Japanese?',answer:chosen.character.name,options:shuffle([chosen,...other]).map(x=>x.character.name),source:'Jikan / MyAnimeList'};
 }catch{return null}
}
const button=(label,id,disabled=false,style=2)=>({type:2,style,label:label.slice(0,80),custom_id:id,disabled});
const row=components=>({type:1,components});
function payload(r){
 const s=r.data.state,id=r.id,rev=r.data.turn,tag='nx:mini:'+id+':'+rev+':',players=r.data.players;
 const pending=s.status==='pending',active=s.status==='active';let description=s.prompt??'',components=[];
 if(pending){description='<@'+players[0]+'> challenges <@'+players[1]+'> to '+gameCatalog[s.game][0]+'. Accept or decline within two minutes.';components=[row([button('Accept',tag+'accept',false,3),button('Decline',tag+'decline',false,4)])];}
 else if(active){
  if(s.game==='minesweeper')components=Array.from({length:4},(_,y)=>row(Array.from({length:4},(_,x)=>{const n=y*4+x,shown=s.revealed.includes(n),adj=s.mines.filter(m=>Math.abs(m%4-x)<=1&&Math.abs(Math.floor(m/4)-y)<=1).length;return button(shown?String(adj):'▫',tag+'tile-'+n,shown,shown?1:2)})));
  else if(s.game==='rps')components=[row(['rock','paper','scissors'].map(x=>button(x,tag+x)))];
  else if(s.game==='bingo'){components=[row([button('Call next number',tag+'draw',false,1)])];description+='\nCalled: '+(s.called.join(', ')||'None');players.forEach((p,i)=>{description+='\n<@'+p+'>\n'+Array.from({length:3},(_,y)=>s.boards[i].slice(y*3,y*3+3).map(n=>s.called.includes(n)?'✅':String(n).padStart(2,'0')).join('  ')).join('\n')});}
  else if(s.game==='elimination')components=[row([button('Ready',tag+'ready')])];
  else if(s.options)components=[row(s.options.map((x,i)=>button(x,tag+'option-'+i)))];
  else components=[row([button('Enter answer',tag+'answer',false,1)])];
  if(s.game==='hangman')description+='\n\n'+[...s.answer].map(x=>s.letters.includes(x)?x.toUpperCase():'_').join(' ')+' · '+s.attempts+' mistakes left';
  if(s.game==='wordle')description+='\n'+s.history.map(x=>x.guess+' '+x.feedback).join('\n')+'\nAttempts left: '+s.attempts;
  if(s.game==='rps'||s.game==='elimination')description+='\nReady: '+Object.keys(s.moves).length+'/'+players.length;
  if(s.history.length&&s.game!=='wordle')description+='\n'+s.history.at(-1).feedback;
 }
 else{description=s.status==='declined'?'Challenge declined.':s.status==='expired'?'Round expired.':s.winner?'Winner: <@'+s.winner+'>':s.status==='draw'?'Draw.':'Round complete.';if(s.answer)description+='\nAnswer: **'+s.answer+'**';if(s.game==='rps')description+='\n'+Object.entries(s.moves).map(([u,m])=>'<@'+u+'>: '+m).join('\n');if(s.game==='minesweeper')description+='\n'+Array.from({length:4},(_,y)=>Array.from({length:4},(_,x)=>s.mines.includes(y*4+x)?'💣':'▫').join(' ')).join('\n');}
 return {content:pending?'<@'+players[1]+'>':'',embeds:[{title:gameCatalog[s.game][0],description:description.slice(0,3900),color:0x378bff,...(r.data.image?{image:{url:'attachment://challenge.png'}}:{}),footer:{text:(s.source??'NEXUS Games')+(active?' · '+(players.length===2?'Versus':'Solo'):'')}}],components,allowedMentions:pending?{parse:[],users:[players[1]]}:noMentions};
}
export function extraMove(s,players,actor,action,value){
 s=structuredClone(s);const opponent=players.find(x=>x!==actor),fail=(feedback)=>{s.history.push({feedback});s.guesses[actor]=(s.guesses[actor]??0)+1;if(s.guesses[actor]>=s.attempts){if(!opponent||s.guesses[opponent]>=s.attempts)s.status='lost'}};
 if(s.status!=='active'||!players.includes(actor))throw Error('Round unavailable.');
 if(s.game==='rps'||s.game==='elimination'){
  if(s.moves[actor])throw Error('Your choice is already locked.');
  const choices=s.game==='rps'?['rock','paper','scissors']:['ready'];if(!choices.includes(action))throw Error('Invalid move.');
  s.moves[actor]=action;
  if(players.length===1)s.moves.bot=pick(choices);
  if(Object.keys(s.moves).length===2){const [a,b]=players.length===1?[actor,'bot']:players,m=s.moves[a],n=s.moves[b];s.status='finished';if(s.game==='elimination')s.winner=pick([a,b]);else if(m===n)s.status='draw';else s.winner=({rock:'scissors',paper:'rock',scissors:'paper'}[m]===n?a:b);if(s.winner==='bot')s.winner=null;}return s;
 }
 if(s.game==='bingo'){if(action!=='draw')throw Error('Invalid move.');const remaining=Array.from({length:25},(_,i)=>i+1).filter(n=>!s.called.includes(n));if(!remaining.length)throw Error('All numbers have been called.');s.called.push(pick(remaining));const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]],winners=players.filter((_,i)=>lines.some(line=>line.every(n=>s.called.includes(s.boards[i][n]))));if(winners.length){s.status=winners.length>1?'draw':'finished';s.winner=winners.length===1?winners[0]:null;}return s;}
 if(s.game==='minesweeper'){const n=Number(action.replace('tile-',''));if(!/^tile-\d+$/.test(action)||n<0||n>15||s.revealed.includes(n))throw Error('Invalid tile.');if(s.mines.includes(n))s.status='lost';else{s.revealed.push(n);if(s.revealed.length===12){s.status='finished';s.winner=actor}}return s;}
 if(s.game!=='hangman'&&s.game!=='wordle'&&(s.guesses[actor]??0)>=s.attempts)throw Error('You have used all your attempts.');
 let v=norm(value??(action.startsWith('option-')?s.options?.[Number(action.slice(7))]:''));
 if(!v||v.length>100)throw Error('Enter a valid answer.');
 let correct=false;
 if(s.game==='wordle'){v=v.toUpperCase();if(!/^[A-Z]{5}$/.test(v))throw Error('Enter exactly five letters.');s.history.push({guess:v,feedback:wordleFeedback(s.answer,v)});s.attempts--;correct=v===s.answer;if(!correct&&!s.attempts)s.status='lost';}
 else if(s.game==='hangman'){
  if(v.length===1&&/^[a-z]$/.test(v)){if(s.letters.includes(v))throw Error('That letter was already guessed.');s.letters.push(v);correct=[...s.answer].every(c=>s.letters.includes(c));if(!s.answer.includes(v))s.attempts--;}
  else if(v===s.answer)correct=true;else s.attempts--;
  if(!correct&&!s.attempts)s.status='lost';
 }
 else if(s.game==='bombparty'){correct=dictionary.includes(v)&&v.includes(s.syllable);if(!correct)fail('Not a recognized word containing that syllable.');}
 else {correct=v===norm(s.answer);if(!correct)fail(s.game==='bingo'&&/^\d+$/.test(v)?(Number(v)<Number(s.answer)?'Higher!':'Lower!'):'Incorrect answer.');}
 if(correct){s.status='finished';s.winner=actor;}return s;
}
export async function startExtraGame(i,game){
 const c=await assertGame(i,game),opponent=versus.has(game)?i.options.getUser('user'):null;
 requireThat(!opponent||versus.has(game)&&!opponent.bot&&opponent.id!==i.user.id,'Choose a different human member for this game.');
 requireThat(game!=='elimination'||opponent,'Choose a member to challenge.');
 if(opponent)requireThat(await i.guild.members.fetch(opponent.id).catch(()=>null),'Choose a member of this server.');
 const s=createExtraState(game,{opponent:!!opponent});let image=null;
 if(game==='onepiece-quiz'&&randomInt(2)===0){const quiz=await animeQuizQuestion();if(quiz)Object.assign(s,quiz);}
 if(['guess','album'].includes(game)){try{const question=await imageQuestion(game,c);image=question.image;delete question.image;Object.assign(s,question);}catch{requireThat(false,'The image or album provider is currently unavailable. Try again later.');}}
 if(i.nexusPrefix)await i.editReply({content:'Preparing your game…',allowedMentions:noMentions});
 const id=game==='wordle'?createHash('sha256').update(i.user.id+':'+new Date().toISOString().slice(0,10)).digest('hex').slice(0,32):randomUUID(),msg=await i.fetchReply(),data={players:[i.user.id,...(opponent?[opponent.id]:[])],channel:i.channelId,message:msg.id,turn:0,state:s,expires:Date.now()+(opponent?120000:game==='bombparty'?30000:600000),image:!!image};
 try{await q('record.create',[i.guildId,'minigame_round',id,JSON.stringify(data),i.user.id])}catch(e){if(game==='wordle')throw Error('You already started today’s Wordle.');throw e}
 await i.editReply({...payload({id,data}),...(image?{files:[{attachment:image,name:'challenge.png'}]}:{})});await recordGameStart(i,game);
}
export async function miniInteraction(i){
 const [,kind,id,rev,action]=i.customId.split(':'),r=(await q('record.get',[i.guildId,'minigame_round',id])).rows[0];
 const error=content=>i.replied||i.deferred?i.followUp({content,flags:64}):i.reply({content,flags:64});
 try{
 requireThat(r&&r.data.players.includes(i.user.id)&&r.data.channel===i.channelId&&(!i.message?.id||r.data.message===i.message.id),'This round belongs to another player or message.');
 const d=r.data,s=d.state;await assertGame(i,s.game);
 requireThat(d.expires>Date.now()&&['pending','active'].includes(s.status),'This round has expired or ended.');
 requireThat(Number(rev)===d.turn,'Use the latest game controls.');
 if(action==='answer'&&i.isButton()){
  requireThat(s.status==='active','The challenge has not started.');
  return i.showModal({title:'Enter your answer',custom_id:'nx:minianswer:'+id+':'+rev+':submit',components:[{type:1,components:[{type:4,custom_id:'answer',label:'Your answer',style:1,required:true,max_length:100}]}]});
 }
 await i.deferUpdate();
 let next;
 if(s.status==='pending'){requireThat(i.user.id===d.players[1]&&['accept','decline'].includes(action),'Only the challenged member can respond.');next={...s,status:action==='accept'?'active':'declined'};d.expires=Date.now()+(s.game==='bombparty'?30000:600000);}
 else next=extraMove(s,d.players,i.user.id,action,kind==='minianswer'?i.fields.getTextInputValue('answer'):undefined);
 d.state=next;d.turn++;
 requireThat((await q('record.version_update',[i.guildId,'minigame_round',id,JSON.stringify(d),i.user.id,r.revision])).rowCount,'Another player moved first. Use the updated message.');
 await i.editReply(payload({id,data:d}));
 }catch(e){return error(e.message??'Unable to complete this move.')}
}
