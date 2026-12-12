import { INTERACTIVE_GAME_IDS } from "./interactiveGamesCatalog";
import { normalizeGameSettings, type GameSettings } from "./interactiveGameSettings";
import { advanceBarnWar, applyBarnWarGift, barnWarActionFromChat, createBarnWarState, moveBarnWar, type BarnWarSettings, type BarnWarState } from "./barnWarEngine";
export type InteractiveRoundState = {
  gameId: string; startedAt: number; endsAt: number; status: "playing" | "finished";
  message: string; score: number; lives: number; step: number; turn: number; value: number;
  board: number[]; selected: number[]; matched: number[]; players: Record<string, number>;
  winner: string; lastMove: number; seed: number; gameSettings: GameSettings; barnWar?: BarnWarState;
};
const randomInt = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(items: T[]) => { const out=[...items]; for(let i=out.length-1;i>0;i--){const j=randomInt(i+1);[out[i],out[j]]=[out[j],out[i]];} return out; };
export const WORD_WALL = ["المريخ","الزهرة","زحل","الأرض","كمثرى","ليمون","برقوق","مانجو","ياقوت","أوبال","يشم","توباز","أسد","ذئب","ثعلب","دب"];
export const MAZE_WALLS = [0,0,0,1,0,0,1,0,1,0,0,1,0,0,0,0,1,1,1,0,0,0,0,0,0];
export const dragonAwake = (s: InteractiveRoundState, now=Date.now()) => (now-s.startedAt+s.seed*330)%9000>6200;
export function createInteractiveRound(gameId: string, durationSec=120, barnWarSettings?: Partial<BarnWarSettings>, gameSettingsInput?: GameSettings): InteractiveRoundState {
  if (!INTERACTIVE_GAME_IDS.has(gameId)) throw new Error("اللعبة التفاعلية غير معروفة.");
  const now=Date.now();
  const s:InteractiveRoundState={gameId,startedAt:now,endsAt:now+Math.max(30,Math.min(600,durationSec))*1000,status:"playing",message:"الجولة جاهزة! حان وقت مشاركة المشاهدين.",score:0,lives:3,step:0,turn:0,value:0,board:[],selected:[],matched:[],players:{},winner:"",lastMove:now,seed:randomInt(5),gameSettings:normalizeGameSettings(gameId,gameSettingsInput)};
  if(gameId==="tug-of-war") s.value=50;
  if(gameId==="matching") s.board=shuffle(Array.from({length:Number(s.gameSettings.pairs??4)},(_,i)=>[i,i]).flat());
  if(gameId==="abyss") { s.board=Array.from({length:Number(s.gameSettings.bridgeSteps??5)},()=>randomInt(2)); s.lives=Number(s.gameSettings.lives??3); }
  if(gameId==="dragon-treasure") s.lives=Number(s.gameSettings.lives??3);
  if(gameId==="cups") s.lives=Number(s.gameSettings.attempts??3);
  if(gameId==="wall") s.lives=Number(s.gameSettings.mistakesAllowed??3);
  if(gameId==="xo") s.board=Array(9).fill(0);
  if(gameId==="cups") s.value=randomInt(3);
  if(gameId==="wall") s.board=shuffle(Array.from({length:Number(s.gameSettings.groupCount??3)*4},(_,i)=>i));
  if(gameId==="pearl-dive") s.value=Number(s.gameSettings.oxygen??100);
  if(gameId==="cup-maze") s.step=20;
  if(gameId==="lucky-number") s.board=[7,7,7];
  if(gameId==="barn-war") s.barnWar=createBarnWarState(barnWarSettings,now);
  return s;
}
export function checkInteractiveTime(input:InteractiveRoundState,now=Date.now()):InteractiveRoundState {
  if(input.gameId==="barn-war"&&input.barnWar&&input.status==="playing"){
    const barnWar=advanceBarnWar(input.barnWar,input.startedAt,input.endsAt,now);
    const scores={...barnWar.scores};
    const leader=Object.entries(scores).sort((a,b)=>b[1]-a[1])[0];
    const updated={...input,barnWar,players:scores};
    if(now>=input.endsAt)return {...updated,status:"finished",winner:leader?.[0]??"لا يوجد فائز",message:leader?"انتهت الجولة! فاز الفريق "+leader[0]+" برصيد "+leader[1]+" نقطة.":"انتهى الوقت."};
    return updated;
  }
  if(input.status==="playing"&&now>=input.endsAt){const leader=Object.entries(input.players).sort((a,b)=>b[1]-a[1])[0];return {...input,status:"finished",winner:leader?.[0]??"انتهى الوقت",message:leader?("انتهى الوقت! تصدّر "+leader[0]+" برصيد "+leader[1]+" نقطة."):"انتهى الوقت! ابدأ جولة جديدة."};}
  if(input.gameId==="formula-one"&&input.status==="playing"&&now-input.startedAt>=60000)return {...input,status:"finished",winner:"سيارة الإيقاع",message:"وصلت سيارة الإيقاع إلى خط النهاية."};
  return input;
}
export function moveInteractiveGame(input:InteractiveRoundState,action:string,cell=-1,rawName="مشاهد"):InteractiveRoundState {
  const s=structuredClone(checkInteractiveTime(input));
  s.gameSettings ??= normalizeGameSettings(s.gameId);
  if(s.status==="finished") return s;
  const name=rawName.replace(/[<>\u0000-\u001f]/g,"").trim().slice(0,32)||"مشاهد";
  const add=(points:number)=>{s.score+=points;s.players[name]=(s.players[name]??0)+points;s.turn++;s.lastMove=Date.now();};
  const win=(message:string)=>{s.status="finished";s.winner=name;s.message=message;};
  const requireCell=(length:number)=>{if(!Number.isInteger(cell)||cell<0||cell>=length)throw new Error("اختر خانة صحيحة من اللوحة.");};
  switch(s.gameId){
    case "barn-war": {
      if(!s.barnWar) throw new Error("إعدادات حرب الحظائر غير متاحة.");
      if(action.startsWith("__barn-war-gift:")){
        s.barnWar=JSON.parse(action.slice("__barn-war-gift:".length)) as BarnWarState;
        s.message="تم استقبال هدية LIVE وتطبيق فترة منع التكرار.";
        break;
      }
      const result=moveBarnWar(s.barnWar,action,name,Date.now(),s.endsAt);
      s.barnWar=result.state;
      s.players={...s.barnWar.scores};
      s.message=result.message;
      break;
    }
    case "tug-of-war": if(action!=="blue"&&action!=="red")throw new Error("اختر الفريق الأزرق أو الأحمر.");s.value=Math.max(0,Math.min(100,s.value+(action==="blue"?-7:7)));add(1);s.message=name+" سحب الحبل لصالح الفريق "+(action==="blue"?"الأزرق":"الأحمر")+".";if(s.value===0||s.value===100)win("فاز الفريق "+(s.value===0?"الأزرق":"الأحمر")+"!");break;
    case "luck-island": if(action!=="roll")throw new Error("ارمِ النرد.");{const sides=Number(s.gameSettings.diceSides??6);const target=Number(s.gameSettings.finishTile??24);const die=1+randomInt(sides);s.value=die;s.step=Math.min(target,s.step+die);if(s.step%6===5)s.step=Math.min(target,s.step+1);if(s.step%6===3)s.step=Math.max(0,s.step-2);add(die);s.message=name+" حصل على "+die+" في رمية النرد.";if(s.step>=target)win("أصبحت كنوز الجزيرة من نصيبك!");}break;
    case "formula-one": if(action!=="boost")throw new Error("فعّل تعزيز السرعة.");const target=Number(s.gameSettings.finishDistance??100);s.step=Math.min(target,s.step+Number(s.gameSettings.boostPower??16));add(2);s.message=name+" فعّل دفعة السرعة.";if(s.step>=target)win("وصلت إلى خط النهاية وفزت!");break;
    case "matching": {requireCell(s.board.length);if(action!=="pick"||s.matched.includes(cell))throw new Error("اختر بطاقة غير مكشوفة.");if(s.selected.length===2)s.selected=[];if(s.selected.includes(cell))throw new Error("اختر بطاقة ثانية مختلفة.");s.selected.push(cell);s.message="ابحث عن الرمز المطابق.";if(s.selected.length===2){const [a,b]=s.selected;if(s.board[a]===s.board[b]){s.matched.push(a,b);s.selected=[];add(2);s.message="زوج متطابق! اختر بطاقتين أخريين.";}else{const penalty=Number(s.gameSettings.mismatchPenalty??0);s.score=Math.max(0,s.score-penalty);s.players[name]=Math.max(0,(s.players[name]??0)-penalty);s.message="البطاقتان غير متطابقتين. حاول مجدداً.";}}if(s.matched.length===s.board.length)win("ذاكرة رائعة! اكتشفت كل الأزواج.");break;}
    case "abyss": if(action!=="left"&&action!=="right")throw new Error("اختر اليمين أو اليسار.");{const choice=action==="left"?0:1;if(s.board[s.step]===choice){s.step++;add(2);s.message=name+" عبر بأمان.";if(s.step===s.board.length)win("نجحت في عبور الجسر الزجاجي!");}else{s.lives--;s.message="اختيار غير صحيح! تم كشف المسار الآمن.";if(s.lives<=0){s.status="finished";s.winner="الجسر الزجاجي";}}}break;
    case "pearl-dive": if(action==="dive"){if(s.value<=0)throw new Error("اصعد إلى السطح لاستعادة الأكسجين.");s.step+=1+randomInt(3);s.value=Math.max(0,s.value-18-randomInt(16));add(1);s.message=name+" غاص إلى عمق أكبر.";}else if(action==="surface"){s.score+=s.step;s.players[name]=(s.players[name]??0)+s.step;s.step=0;s.value=Number(s.gameSettings.oxygen??100);s.turn++;s.lastMove=Date.now();s.message=name+" أودع اللآلئ التي جمعها.";if(s.score>=Number(s.gameSettings.pearlTarget??12))win("تم إيداع هدف اللآلئ! فزت.");}else throw new Error("اختر الغوص أو الصعود إلى السطح.");break;
    case "dragon-treasure": if(action!=="collect")throw new Error("اجمع الذهب.");if(dragonAwake(s)){s.lives--;s.message="استيقظ التنين! توقّف عن جمع الذهب.";if(s.lives<=0){s.status="finished";s.winner="التنين";}}else{const coins=1+randomInt(4);add(coins);s.message=name+" جمع "+coins+" قطع ذهبية.";if(s.score>=Number(s.gameSettings.goldTarget??25))win("كنز التنين أصبح من نصيبك!");}break;
    case "lucky-number": if(action!=="spin")throw new Error("دوّر البكرات.");s.board=Array.from({length:3},()=>1+randomInt(9));{const sevens=s.board.filter(n=>n===7).length;add(1+sevens*Number(s.gameSettings.luckyBonus??7));s.message="نتيجة البكرات: "+s.board.join(" · ")+".";if(sevens===3)win("الجائزة الكبرى! ثلاثة أرقام 7!");else if(s.score>=Number(s.gameSettings.targetScore??20))win("وصلت إلى هدف النقاط! أحسنت.");}break;
    case "xo": requireCell(9);if(action!=="pick"||s.board[cell]!==0)throw new Error("اختر خانة فارغة.");s.board[cell]=s.turn%2===0?1:2;{const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];const winner=lines.find(line=>s.board[line[0]]!==0&&s.board[line[0]]===s.board[line[1]]&&s.board[line[1]]===s.board[line[2]]);s.turn++;s.lastMove=Date.now();if(winner){s.status="finished";s.winner=s.board[winner[0]]===1?"X":"O";s.message="فاز اللاعب "+s.winner+"!";}else if(s.board.every(Boolean)||s.turn>=Number(s.gameSettings.moveLimit??9)){s.status="finished";s.winner="تعادل";s.message="انتهت النقلات دون فائز؛ الجولة تعادل.";}else{s.score++;s.players[name]=(s.players[name]??0)+1;s.message="نفّذ "+name+" حركته.";}}break;
    case "cups": requireCell(3);if(action!=="pick")throw new Error("اختر كأساً.");if(cell===s.value){add(2);s.message="أحسنت! اللؤلؤة كانت تحت الكأس رقم "+(cell+1)+".";}else{s.lives--;s.message="لم تعثر عليها. كانت اللؤلؤة تحت الكأس رقم "+(s.value+1)+".";}s.value=randomInt(3);if(s.score>=6)win("عثرت على اللآلئ الثلاث! فزت.");if(s.lives<=0){s.status="finished";s.winner="الكؤوس";}break;
    case "wall": requireCell(s.board.length);if(action!=="pick"||s.matched.includes(cell))throw new Error("اختر كلمة لم تُحل بعد.");s.selected=s.selected.includes(cell)?s.selected.filter(n=>n!==cell):[...s.selected,cell];s.message="اخترت "+s.selected.length+" من 4 كلمات.";if(s.selected.length===4){const group=Math.floor(s.board[s.selected[0]]/4);if(s.selected.every(n=>Math.floor(s.board[n]/4)===group)){s.matched.push(...s.selected);add(4);s.message="رائع! اكتشفت مجموعة كلمات صحيحة.";}else{s.lives--;s.message="هذه الكلمات لا تنتمي إلى المجموعة نفسها.";}s.selected=[];}if(s.matched.length===s.board.length)win("اكتشفت كل مجموعات الكلمات! أحسنت.");if(s.lives<=0){s.status="finished";s.winner="جدار الكلمات";}break;
    case "cup-maze": if(!["up","down","left","right"].includes(action))throw new Error("اختر اتجاهاً للحركة.");{const x=s.step%5+(action==="left"?-1:action==="right"?1:0);const y=Math.floor(s.step/5)+(action==="up"?-1:action==="down"?1:0);if(x<0||x>4||y<0||y>4)throw new Error("وصلت إلى حافة المتاهة.");const next=y*5+x;if(MAZE_WALLS[next])throw new Error("هناك حاجز يمنع المرور من هذا الطريق.");s.step=next;add(1);s.message="تحرّك "+name+" إلى "+({up:"الأعلى",down:"الأسفل",left:"اليسار",right:"اليمين"}[action]??action)+".";if(next===4)win("وصلت إلى التاج وفزت!");else if(s.turn>=Number(s.gameSettings.moveLimit??25)){s.status="finished";s.winner="انتهت الحركات";s.message="انتهى حد الحركات قبل الوصول إلى التاج."; }}break;
    default: throw new Error("هذه اللعبة غير مدعومة.");
  }
  return s;
}
export function actionForLiveEvent(state:InteractiveRoundState,event:{id:number;eventType:string;username:string;displayName?:string;message:string|null;coins:number;likes:number;giftId?:string|null;giftName?:string|null}):{action:string;cell?:number}|null {
  let text=(event.message??"").trim().toLowerCase().replace(/^!/,"").replace(/[٠-٩]/g,d=>"٠١٢٣٤٥٦٧٨٩".indexOf(d).toString());
  const arabicPick=text.match(/^(?:(?:اختر|اختار)\s*)?(?:بطاقة|كأس(?:اً)?|كلمة|الكلمات|مربع|خانة)?\s*(?:رقم\s*)?(\d{1,2})$/);
  if(arabicPick) text="pick "+arabicPick[1];
  const arabicAliases:Record<string,string>={"أزرق":"blue","ازرق":"blue","الأزرق":"blue","أحمر":"red","احمر":"red","الأحمر":"red","ارم النرد":"roll","ارمِ النرد":"roll","عزز السرعة":"boost","عزّز السرعة":"boost","تعزيز السرعة":"boost","يسار":"left","اليسار":"left","يمين":"right","اليمين":"right","غوص":"dive","اصعد":"surface","الصعود":"surface","اجمع الذهب":"collect","جمع الذهب":"collect","دوّر":"spin","دور":"spin","أعلى":"up","الأعلى":"up","اعلى":"up","اسفل":"down","أسفل":"down","الأسفل":"down"};
  const alias=Object.entries(arabicAliases).find(([phrase])=>text===phrase||text.startsWith(phrase+" "));
  if(alias) text=alias[1]+text.slice(alias[0].length);
  const commands:Record<string,string[]>={"tug-of-war":["blue","red"],"luck-island":["roll"],"formula-one":["boost"],"matching":["pick"],"abyss":["left","right"],"pearl-dive":["dive","surface"],"dragon-treasure":["collect"],"lucky-number":["spin"],"xo":["pick"],"cups":["pick"],"wall":["pick"],"cup-maze":["up","down","left","right"]};
  if(state.gameId==="barn-war"&&state.barnWar){
    if(event.eventType==="gift"){
      const gift=applyBarnWarGift(state.barnWar,event.displayName||event.username,event.coins,event.giftId||event.giftName||"unknown");
      return {action:"__barn-war-gift:"+JSON.stringify(gift.state)};
    }
    if(event.eventType!=="chat")return null;
    const barnAction=barnWarActionFromChat(state.barnWar,event.message??"");
    return barnAction?{action:barnAction}:null;
  }
  const allowed=commands[state.gameId]??[];
  let action=allowed.find(a=>text===a||text.startsWith(a+" "));
  let cell:number|undefined;
  const pick=text.match(/^pick\s+(\d{1,2})$/);
  if(pick&&allowed.includes("pick")){action="pick";cell=Number(pick[1])-1;}
  if(!action){if(event.eventType==="chat")return null;const defaults:Record<string,string>={"tug-of-war":event.id%2?"blue":"red","luck-island":"roll","formula-one":"boost","matching":"pick","abyss":event.id%2?"left":"right","pearl-dive":"dive","dragon-treasure":"collect","lucky-number":"spin","xo":"pick","cups":"pick","wall":"pick","cup-maze":["up","right","down","left"][event.id%4]};action=defaults[state.gameId];if(!action)return null;if(action==="pick"){const size=state.gameId==="matching"||state.gameId==="wall"?state.board.length:state.gameId==="xo"?9:state.gameId==="cups"?3:12;cell=event.id%size;}}
  if(action==="pick"&&cell===undefined){const size=state.gameId==="matching"||state.gameId==="wall"?state.board.length:state.gameId==="xo"?9:state.gameId==="cups"?3:12;cell=event.id%size;}
  return action?{action,cell}:null;
}
