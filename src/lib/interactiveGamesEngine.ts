import { INTERACTIVE_GAME_IDS } from "./interactiveGamesCatalog";
export type InteractiveRoundState = {
  gameId: string; startedAt: number; endsAt: number; status: "playing" | "finished";
  message: string; score: number; lives: number; step: number; turn: number; value: number;
  board: number[]; selected: number[]; matched: number[]; players: Record<string, number>;
  winner: string; lastMove: number; seed: number;
};
const randomInt = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(items: T[]) => { const out=[...items]; for(let i=out.length-1;i>0;i--){const j=randomInt(i+1);[out[i],out[j]]=[out[j],out[i]];} return out; };
export const WORD_WALL = ["Mars","Venus","Saturn","Earth","Pear","Lime","Plum","Mango","Ruby","Opal","Jade","Topaz"];
export const MAZE_WALLS = [0,0,0,1,0,0,1,0,1,0,0,1,0,0,0,0,1,1,1,0,0,0,0,0,0];
export const dragonAwake = (s: InteractiveRoundState, now=Date.now()) => (now-s.startedAt+s.seed*330)%9000>6200;
export function createInteractiveRound(gameId: string, durationSec=120): InteractiveRoundState {
  if (!INTERACTIVE_GAME_IDS.has(gameId)) throw new Error("Unknown interactive game.");
  const now=Date.now();
  const s:InteractiveRoundState={gameId,startedAt:now,endsAt:now+Math.max(30,Math.min(600,durationSec))*1000,status:"playing",message:"The LIVE round is ready. Let the viewers play!",score:0,lives:3,step:0,turn:0,value:0,board:[],selected:[],matched:[],players:{},winner:"",lastMove:now,seed:randomInt(5)};
  if(gameId==="tug-of-war") s.value=50;
  if(gameId==="matching") s.board=shuffle([0,0,1,1,2,2,3,3]);
  if(gameId==="abyss") s.board=Array.from({length:5},()=>randomInt(2));
  if(gameId==="xo") s.board=Array(9).fill(0);
  if(gameId==="cups") s.value=randomInt(3);
  if(gameId==="wall") s.board=shuffle(Array.from({length:12},(_,i)=>i));
  if(gameId==="pearl-dive") s.value=100;
  if(gameId==="cup-maze") s.step=20;
  if(gameId==="lucky-number") s.board=[7,7,7];
  return s;
}
export function checkInteractiveTime(input:InteractiveRoundState,now=Date.now()):InteractiveRoundState {
  if(input.status==="playing"&&now>=input.endsAt){const leader=Object.entries(input.players).sort((a,b)=>b[1]-a[1])[0];return {...input,status:"finished",winner:leader?.[0]??"Time’s up",message:leader?("Time’s up! "+leader[0]+" led with "+leader[1]+" points."):"Time’s up! Start another round."};}
  if(input.gameId==="formula-one"&&input.status==="playing"&&now-input.startedAt>=60000)return {...input,status:"finished",winner:"Pace car",message:"The pace car crossed the finish line."};
  return input;
}
export function moveInteractiveGame(input:InteractiveRoundState,action:string,cell=-1,rawName="Viewer"):InteractiveRoundState {
  const s=structuredClone(checkInteractiveTime(input));
  if(s.status==="finished") return s;
  const name=rawName.replace(/[<>\u0000-\u001f]/g,"").trim().slice(0,32)||"Viewer";
  const add=(points:number)=>{s.score+=points;s.players[name]=(s.players[name]??0)+points;s.turn++;s.lastMove=Date.now();};
  const win=(message:string)=>{s.status="finished";s.winner=name;s.message=message;};
  const requireCell=(length:number)=>{if(!Number.isInteger(cell)||cell<0||cell>=length)throw new Error("Choose a valid board position.");};
  switch(s.gameId){
    case "tug-of-war": if(action!=="blue"&&action!=="red")throw new Error("Choose blue or red.");s.value=Math.max(0,Math.min(100,s.value+(action==="blue"?-7:7)));add(1);s.message=name+" pulled for "+(action==="blue"?"Blue":"Red")+".";if(s.value===0||s.value===100)win("Team "+(s.value===0?"Blue":"Red")+" wins!");break;
    case "luck-island": if(action!=="roll")throw new Error("Roll the dice.");{const die=1+randomInt(6);s.value=die;s.step=Math.min(24,s.step+die);if(s.step%6===5)s.step=Math.min(24,s.step+1);if(s.step%6===3)s.step=Math.max(0,s.step-2);add(die);s.message=name+" rolled "+die+".";if(s.step>=24)win("The island treasure is yours!");}break;
    case "formula-one": if(action!=="boost")throw new Error("Boost the car.");s.step=Math.min(100,s.step+12+randomInt(9));add(2);s.message=name+" activated a nitro boost.";if(s.step>=100)win("The finish line is yours!");break;
    case "matching": {requireCell(8);if(action!=="pick"||s.matched.includes(cell))throw new Error("Choose a covered card.");if(s.selected.length===2)s.selected=[];if(s.selected.includes(cell))throw new Error("Choose a second card.");s.selected.push(cell);s.message="Find its matching symbol.";if(s.selected.length===2){const [a,b]=s.selected;if(s.board[a]===s.board[b]){s.matched.push(a,b);s.selected=[];add(2);s.message="A perfect pair! Pick another card.";}else{s.message="Not a match. Pick a new card to continue.";}}if(s.matched.length===8)win("Perfect memory! All four pairs matched.");break;}
    case "abyss": if(action!=="left"&&action!=="right")throw new Error("Choose left or right.");{const choice=action==="left"?0:1;if(s.board[s.step]===choice){s.step++;add(2);s.message=name+" crossed safely.";if(s.step===5)win("The glass bridge is crossed!");}else{s.lives--;s.message="Wrong tile. The safe path is revealed.";if(s.lives<=0){s.status="finished";s.winner="The Abyss";}}}break;
    case "pearl-dive": if(action==="dive"){if(s.value<=0)throw new Error("Surface to refill oxygen.");s.step+=1+randomInt(3);s.value=Math.max(0,s.value-18-randomInt(16));add(1);s.message=name+" dove deeper.";}else if(action==="surface"){s.score+=s.step;s.players[name]=(s.players[name]??0)+s.step;s.step=0;s.value=100;s.turn++;s.lastMove=Date.now();s.message=name+" banked the pearls.";if(s.score>=12)win("Twelve pearls banked!");}else throw new Error("Dive or surface.");break;
    case "dragon-treasure": if(action!=="collect")throw new Error("Collect gold.");if(dragonAwake(s)){s.lives--;s.message="The dragon woke up!";if(s.lives<=0){s.status="finished";s.winner="The Dragon";}}else{const coins=1+randomInt(4);add(coins);s.message=name+" collected "+coins+" gold.";if(s.score>=25)win("The dragon’s treasure is yours!");}break;
    case "lucky-number": if(action!=="spin")throw new Error("Spin the reels.");s.board=Array.from({length:3},()=>1+randomInt(9));{const sevens=s.board.filter(n=>n===7).length;add(1+sevens*3);s.message="The reels show "+s.board.join(" · ")+".";if(sevens===3)win("Jackpot! Three sevens!");else if(s.score>=20)win("Twenty points reached!");}break;
    case "xo": requireCell(9);if(action!=="pick"||s.board[cell]!==0)throw new Error("Choose an empty square.");s.board[cell]=s.turn%2===0?1:2;{const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];const winner=lines.find(line=>s.board[line[0]]!==0&&s.board[line[0]]===s.board[line[1]]&&s.board[line[1]]===s.board[line[2]]);s.turn++;s.lastMove=Date.now();if(winner){s.status="finished";s.winner=s.board[winner[0]]===1?"X":"O";s.message=s.winner+" wins!";}else if(s.board.every(Boolean)){s.status="finished";s.winner="Draw";s.message="The board is full — a draw.";}else{s.score++;s.players[name]=(s.players[name]??0)+1;s.message="Move played by "+name+".";}}break;
    case "cups": requireCell(3);if(action!=="pick")throw new Error("Choose a cup.");if(cell===s.value){add(2);s.message="The pearl was under cup "+(cell+1)+"!";}else{s.lives--;s.message="The pearl was under cup "+(s.value+1)+".";}s.value=randomInt(3);if(s.score>=6)win("Three pearls found!");if(s.lives<=0){s.status="finished";s.winner="The cups";}break;
    case "wall": requireCell(12);if(action!=="pick"||s.matched.includes(cell))throw new Error("Choose an unsolved word.");s.selected=s.selected.includes(cell)?s.selected.filter(n=>n!==cell):[...s.selected,cell];s.message=s.selected.length+" of 4 words selected.";if(s.selected.length===4){const group=Math.floor(s.board[s.selected[0]]/4);if(s.selected.every(n=>Math.floor(s.board[n]/4)===group)){s.matched.push(...s.selected);add(4);s.message="A word group found!";}else{s.lives--;s.message="Not quite a group.";}s.selected=[];}if(s.matched.length===12)win("All word groups found!");if(s.lives<=0){s.status="finished";s.winner="Word Wall";}break;
    case "cup-maze": if(!["up","down","left","right"].includes(action))throw new Error("Choose a direction.");{const x=s.step%5+(action==="left"?-1:action==="right"?1:0);const y=Math.floor(s.step/5)+(action==="up"?-1:action==="down"?1:0);if(x<0||x>4||y<0||y>4)throw new Error("You reached the edge.");const next=y*5+x;if(MAZE_WALLS[next])throw new Error("A hedge blocks this path.");s.step=next;add(1);s.message=name+" moved "+action+".";if(next===4)win("The crown is yours!");}break;
    default: throw new Error("Unsupported game.");
  }
  return s;
}
export function actionForLiveEvent(state:InteractiveRoundState,event:{id:number;eventType:string;username:string;message:string|null;coins:number;likes:number}):{action:string;cell?:number}|null {
  const text=(event.message??"").trim().toLowerCase().replace(/^!/,"");
  const commands:Record<string,string[]>={"tug-of-war":["blue","red"],"luck-island":["roll"],"formula-one":["boost"],"matching":["pick"],"abyss":["left","right"],"pearl-dive":["dive","surface"],"dragon-treasure":["collect"],"lucky-number":["spin"],"xo":["pick"],"cups":["pick"],"wall":["pick"],"cup-maze":["up","down","left","right"]};
  const allowed=commands[state.gameId]??[];
  let action=allowed.find(a=>text===a||text.startsWith(a+" "));
  let cell:number|undefined;
  const pick=text.match(/^pick\s+(\d{1,2})$/);
  if(pick&&allowed.includes("pick")){action="pick";cell=Number(pick[1])-1;}
  if(!action){if(event.eventType==="chat")return null;const defaults:Record<string,string>={"tug-of-war":event.id%2?"blue":"red","luck-island":"roll","formula-one":"boost","matching":"pick","abyss":event.id%2?"left":"right","pearl-dive":"dive","dragon-treasure":"collect","lucky-number":"spin","xo":"pick","cups":"pick","wall":"pick","cup-maze":["up","right","down","left"][event.id%4]};action=defaults[state.gameId];if(!action)return null;if(action==="pick"){const size=state.gameId==="matching"?8:state.gameId==="xo"?9:state.gameId==="cups"?3:12;cell=event.id%size;}}
  if(action==="pick"&&cell===undefined){const size=state.gameId==="matching"?8:state.gameId==="xo"?9:state.gameId==="cups"?3:12;cell=event.id%size;}
  return action?{action,cell}:null;
}
