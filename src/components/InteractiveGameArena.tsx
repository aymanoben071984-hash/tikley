"use client";

import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Coins, Crown, Diamond, Dices,
  Eye, Gem, Heart, Leaf, Moon, Shell, Sparkles, Star, TreePine, UserRound, Waves, Zap
} from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { MAZE_WALLS, WORD_WALL, dragonAwake, type InteractiveRoundState } from "@/lib/interactiveGamesEngine";
import { BarnWarArena } from "@/components/BarnWarArena";

const SYMBOLS = [Diamond, Star, Heart, Leaf, Gem, Shell, Sparkles, Crown];

function Racer({ color }: { color: string }) {
  return <svg viewBox="0 0 66 30" width="57" height="26" fill="none" aria-hidden="true">
    <path className="qlive-exhaust" d="m10 13-9 2 9 3Z" fill="#ffc469"/>
    <g fill="#101317" stroke="#46505a" strokeWidth=".8"><rect x="13" y="1" rx="2" width="10" height="7"/><rect x="13" y="22" rx="2" width="10" height="7"/><rect x="44" y="3" rx="2" width="8" height="7"/><rect x="44" y="20" rx="2" width="8" height="7"/></g>
    <path d="M17 5v20m31-17v15" stroke="#b5bbc1" strokeWidth="2"/>
    <path d="M10 7h8l6 2 10-3 9 5 12 2 4 2-4 2-12 2-9 5-10-3-6 2h-8Z" fill={color}/>
    <path d="m20 12 9-2 4 1-5 6-8 2Z" fill="#ffffff4d"/><path d="M34 10c8 0 10 8 0 10l-4-3v-4Z" fill="#16242f"/>
    <path d="m34 11 4 2-2 5-4-1Z" fill="#88b2c4"/><path d="M11 4h5v22h-5zm44 4h4v14h-4Z" fill={color} stroke="#ffffff55" strokeWidth=".7"/><path d="M43 14h11v2H43Z" fill="#f2edd8"/>
  </svg>;
}

export function InteractiveGameArena({ state:s, readOnly=false, onMove, busy=false }: {
  state:InteractiveRoundState; readOnly?:boolean; onMove?:(action:string,cell?:number)=>void; busy?:boolean;
}) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),230);return()=>window.clearInterval(timer);},[]);
  const disabled=readOnly||busy||s.status==="finished";
  const act=(action:string,cell?:number)=>{if(!disabled)onMove?.(action,cell);};
  const awake=dragonAwake(s,now);
  if(s.gameId==="barn-war"&&s.barnWar) return <BarnWarArena state={s.barnWar}/>;
  return <div dir="rtl" lang="ar" className={"qlive-arena qlive-arena-"+s.gameId}>
    {s.gameId==="tug-of-war"&&<>
      <div className="qlive-tug-art"><img src="/q-live/media/artwork/tug-of-war.webp" alt="رسم لعبة شد الحبل"/><span className="qlive-team blue">◆ الفريق الأزرق</span><span className="qlive-team red">◆ الفريق الأحمر</span><strong>{s.value===50?"تعادل في القوة":s.value<50?"الفريق الأزرق متقدم":"الفريق الأحمر متقدم"}</strong></div>
      <div className="qlive-power-track"><span style={{width:(100-s.value)+"%"}}/><i style={{left:(100-s.value)+"%"}}/></div>
    </>}
    {s.gameId==="dragon-treasure"&&<>
      <div className={"qlive-dragon-status "+(awake?"awake":"")}>{awake?<Eye size={27}/>:<Moon size={27}/>}<div><small>حالة التنين</small><strong>{awake?"استيقظ! توقّف عن الحركة":"نائم — اجمع الذهب"}</strong></div></div>
      <div className="qlive-goal-meter"><span style={{width:Math.min(100,s.score/Number(s.gameSettings?.goldTarget??25)*100)+"%"}}/></div><div className="qlive-goal-label"><Coins size={14}/>{s.score} / {s.gameSettings?.goldTarget??25} قطعة ذهبية</div>
    </>}
    {s.gameId==="luck-island"&&<>
      <div className="qlive-island-board">{Array.from({length:Number(s.gameSettings?.finishTile??24)},(_,i)=><div key={i} className={"qlive-island-cell "+(s.step===i+1?"current ":"")+(s.step>i+1?"passed":"")}>{s.step===i+1?<UserRound size={15}/>:i===Number(s.gameSettings?.finishTile??24)-1?<Crown size={15}/>:i%6===5?<Gem size={14}/>:i+1}</div>)}</div>
      <div className="qlive-goal-label"><Dices size={14}/>{s.value?" آخر رمية: "+s.value:" ارمِ النرد للبدء"}</div>
    </>}
    {s.gameId==="formula-one"&&<>
      <div className="qlive-circuit-heading"><Zap size={13}/> سباق الجائزة الكبرى <b>اللفة 1 / 1</b></div>
      {[{name:"سيارتك",value:s.step/Number(s.gameSettings?.finishDistance??100)*100,color:"#ff716c"},{name:"سيارة الإيقاع",value:Math.min(100,Math.max(0,(now-s.startedAt)/600)),color:"#71b2ff"}].map(c=><div className="qlive-circuit-row" key={c.name}><div className="qlive-circuit-label"><span style={{color:c.color}}>{c.name}</span><b>{Math.round(c.value)}%</b></div><div className="qlive-circuit-lane"><i/><b/><div className="qlive-track-racer" style={{left:"calc("+c.value+"% - "+(c.value*.57)+"px)"}}><Racer color={c.color}/></div></div></div>)}
    </>}
    {s.gameId==="matching"&&<div className="qlive-memory-grid">{s.board.map((n,i)=>{const face=s.selected.includes(i)||s.matched.includes(i);const Icon=SYMBOLS[n];return <button type="button" key={i} aria-label={"اقلب البطاقة "+(i+1)} className={"qlive-memory-card "+(face?"flipped ":"")+(s.matched.includes(i)?"matched":"")} disabled={disabled||s.matched.includes(i)} onClick={()=>act("pick",i)}>{face?<Icon size={25}/>:<span>{i+1}</span>}</button>;})}</div>}
    {s.gameId==="abyss"&&<>
      <div className="qlive-bridge-view">{Array.from({length:5},(_,i)=><div key={i} className={"qlive-bridge-step "+(s.step===i?"next":"")}><i className={i<s.step&&s.board[i]===0?"safe":""}/><i className={i<s.step&&s.board[i]===1?"safe":""}/><small>{i+1}</small></div>)}</div><strong className="qlive-arena-caption">عبور المنصة {Math.min(s.step+1,s.board.length)} من {s.board.length}</strong>
    </>}
    {s.gameId==="pearl-dive"&&<>
      <div className="qlive-dive-info"><Shell size={39}/><strong>{s.step}<small> لؤلؤة معك</small></strong></div><div className="qlive-goal-meter ocean"><span style={{width:Math.max(0,Math.min(100,s.value/Number(s.gameSettings?.oxygen??100)*100))+"%"}}/></div><div className="qlive-goal-label"><Waves size={14}/> الأكسجين {s.value} · تم إيداع {s.score} / {s.gameSettings?.pearlTarget??12}</div><div className="qlive-bubbles"><i/><i/><i/><i/><i/></div>
    </>}
    {s.gameId==="lucky-number"&&<>
      <div className="qlive-reels" key={s.turn}>{s.board.map((n,i)=><span key={i}>{n}</span>)}</div><div className="qlive-goal-label"><Sparkles size={14}/>{s.score} / {s.gameSettings?.targetScore??20} نقطة</div>
    </>}
    {s.gameId==="xo"&&<div className="qlive-xo-board">{s.board.map((n,i)=><button type="button" key={i} className={"qlive-xo-cell xo-"+n} disabled={disabled||!!n} onClick={()=>act("pick",i)} aria-label={"اختر المربع "+(i+1)}>{n===1?"×":n===2?"○":<small>{i+1}</small>}</button>)}</div>}
    {s.gameId==="cups"&&<>
      <div className="qlive-cups-board" key={s.turn}>{[0,1,2].map(i=><button type="button" key={i} className={"qlive-shuffle-cup "+(i===s.value?"has-pearl":"")} disabled={disabled||now-s.lastMove<2600} onClick={()=>act("pick",i)} style={{"--offset":(((i+1+(s.turn%2))%3)-i)*117+"%"} as CSSProperties} aria-label={"اختر الكأس "+(i+1)}><i/><span>{i+1}</span></button>)}</div><div className="qlive-goal-label">{now-s.lastMove<2600?"تابع اللؤلؤة…":"في أي كأس توجد اللؤلؤة؟"} · {s.score/2} / 3 مرات صحيحة · فرص متبقية {s.lives}</div>
    </>}
    {s.gameId==="wall"&&<div className="qlive-word-grid">{s.board.map((n,i)=><button type="button" key={i} className={(s.selected.includes(i)?"selected ":"")+(s.matched.includes(i)?"matched":"")} disabled={disabled||s.matched.includes(i)} onClick={()=>act("pick",i)}>{WORD_WALL[n]}</button>)}</div>}
    {s.gameId==="cup-maze"&&<>
      <div className="qlive-maze-layout"><div className="qlive-maze-grid">{MAZE_WALLS.map((wall,i)=><div key={i} className={wall?"hedge":""}>{i===4?<Crown size={18}/>:s.step===i?<span className="qlive-maze-player"/>:wall?<TreePine size={17}/>:null}</div>)}</div>
      <div className="qlive-direction-pad">{[{a:"up",I:ArrowUp},{a:"left",I:ArrowLeft},{a:"down",I:ArrowDown},{a:"right",I:ArrowRight}].map(({a,I})=><button type="button" key={a} aria-label={"تحرّك "+(a==="up"?"للأعلى":a==="down"?"للأسفل":a==="left"?"لليسار":"لليمين")} className={"direction-"+a} disabled={disabled} onClick={()=>act(a)}><I size={18}/></button>)}</div></div>
    </>}
  </div>;
}
