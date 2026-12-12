"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { INTERACTIVE_GAMES, getInteractiveGame } from "@/lib/interactiveGamesCatalog";
import type { InteractiveRoundState } from "@/lib/interactiveGamesEngine";

type RoundRecord = { id:number; gameSlug:string; overlayKey:string; stateJson:InteractiveRoundState; endedAt:string|null };
type Props = { overlayKey?: string };
const ACTIONS:Record<string,string[]> = {
  "tug-of-war":["blue","red"], "luck-island":["roll"], "formula-one":["boost"],
  "abyss":["left","right"], "pearl-dive":["dive","surface"], "dragon-treasure":["collect"],
  "lucky-number":["spin"], "cup-maze":["up","left","down","right"],
};
const ACTION_LABEL:Record<string,string> = {blue:"Pull Blue",red:"Pull Red",roll:"Roll Dice",boost:"Nitro Boost",left:"Left",right:"Right",dive:"Dive",surface:"Surface & Bank",collect:"Collect Gold",spin:"Spin Reels",up:"Up",down:"Down"};
const GRID_SIZE:Record<string,number> = {matching:8,xo:9,cups:3,wall:12};
const ORIGINAL_ARTWORK:Record<string,string> = {
  "tug-of-war":"tug-of-war","luck-island":"luck-island","formula-one":"formula-one",
  matching:"matching",abyss:"abyss","pearl-dive":"pearl-dive","dragon-treasure":"dragon-hero",
  "lucky-number":"lucky-number",xo:"xo",cups:"cups",wall:"wall","cup-maze":"cup-maze",
};

export function InteractiveGamesStudio({ overlayKey }:Props) {
  const overlayMode=Boolean(overlayKey);
  const [selected,setSelected]=useState("tug-of-war");
  const [hovered,setHovered]=useState<string|null>(null);
  const [duration,setDuration]=useState(120);
  const [round,setRound]=useState<RoundRecord|null>(null);
  const [live,setLive]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [now,setNow]=useState(Date.now());
  const endpoint=overlayMode?"/api/interactive-games/overlay/"+overlayKey:"/api/interactive-games";

  const refresh=useCallback(async()=>{
    try{
      const res=await fetch(endpoint,{cache:"no-store"});
      const json=await res.json();
      if(!res.ok)throw new Error(json.error||"Unable to load game.");
      setRound(json.round??null);setLive(Boolean(json.live));setError("");
    }catch(e){setError(e instanceof Error?e.message:"Connection error.");}
  },[endpoint]);

  useEffect(()=>{void refresh();const poll=window.setInterval(()=>void refresh(),1200);const clock=window.setInterval(()=>setNow(Date.now()),250);return()=>{window.clearInterval(poll);window.clearInterval(clock);};},[refresh]);

  const request=async(body:Record<string,unknown>)=>{
    setBusy(true);setError("");setNotice("");
    try{const res=await fetch("/api/interactive-games",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const json=await res.json();if(!res.ok)throw new Error(json.error||"Action failed.");if(json.round)setRound(json.round);if(json.overlayUrl){const url=window.location.origin+json.overlayUrl;await navigator.clipboard?.writeText(url).catch(()=>undefined);setNotice("Game started. Overlay URL copied.");}else setNotice("Game updated.");await refresh();}
    catch(e){setError(e instanceof Error?e.message:"Action failed.");}finally{setBusy(false);}
  };
  const game=round?getInteractiveGame(round.gameSlug):getInteractiveGame(selected);
  const state=round?.stateJson;
  const seconds=state?Math.max(0,Math.ceil((state.endsAt-now)/1000)):0;
  const timer=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
  const leaderboard=useMemo(()=>Object.entries(state?.players??{}).sort((a,b)=>b[1]-a[1]).slice(0,8),[state?.players]);
  const move=(action:string,cell?:number)=>void request({action:"move",move:action,cell,player:"Host"});
  const gridSize=state?GRID_SIZE[state.gameId]??0:0;
  const title=game?.title??"Interactive game";

  return <main className={overlayMode?"min-h-screen bg-transparent p-3 text-white":"space-y-5"}>
    {!overlayMode&&<div className="flex flex-wrap items-end justify-between gap-3"><div><div className="text-xs font-black uppercase tracking-[.22em] text-cyan-400">Tikley · Q Live</div><h1 className="mt-1 text-2xl font-black text-foreground">Interactive Games Studio</h1><p className="mt-1 text-sm text-muted-foreground">12 games powered by real TikTok LIVE events.</p></div><div className={"rounded-full px-3 py-1.5 text-xs font-bold "+(live?"bg-emerald-500/15 text-emerald-400":"bg-amber-500/15 text-amber-400")}>{live?"● Connected to LIVE":"● Waiting for real LIVE"}</div></div>}
    {!overlayMode&&!round&&<section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {INTERACTIVE_GAMES.map(g=><button key={g.id} type="button" onClick={()=>setSelected(g.id)} onMouseEnter={()=>setHovered(g.id)} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered(g.id)} onBlur={()=>setHovered(null)} className={"qlive-original-card rounded-2xl border p-4 text-left transition "+(selected===g.id?"border-cyan-400 bg-cyan-400/10 ring-1 ring-cyan-400/30":"border-border bg-card hover:border-cyan-400/50")}>
        <div className="qlive-artwork-frame relative mb-3 aspect-[2/1] overflow-hidden rounded-xl bg-slate-950">
          <Image src={`/q-live/media/artwork/${ORIGINAL_ARTWORK[g.id]}.webp`} alt={g.title} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition-transform duration-700 hover:scale-105" />
          {hovered===g.id&&<Image src={`/q-live/media/motion/${ORIGINAL_ARTWORK[g.id]}.gif`} alt="" fill sizes="(max-width: 768px) 100vw, 33vw" unoptimized className="object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
        </div>
        <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-black tracking-widest" style={{color:g.color}}>{g.genre}</span><span className="rounded-full bg-secondary px-2 py-1 text-[10px] text-muted-foreground">{g.category}</span></div>
        <h2 className="mt-3 text-lg font-black text-foreground">{g.title}</h2><p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">{g.description}</p>
        <div className="mt-3 border-t border-border pt-3 text-[11px] font-bold text-cyan-500">Command: {g.command}</div>
      </button>)}
    </section>}
    {!overlayMode&&!round&&<section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4"><div><div className="text-sm font-bold text-foreground">Selected: {game?.title}</div><p className="mt-1 text-xs text-muted-foreground">A real TikTok LIVE session is required. No demo events are accepted.</p></div><div className="flex items-center gap-2"><label className="text-xs text-muted-foreground" htmlFor="qlive-duration">Duration</label><select id="qlive-duration" value={duration} onChange={e=>setDuration(Number(e.target.value))} className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option><option value={600}>10 minutes</option></select><button disabled={!live||busy} onClick={()=>void request({action:"start",gameSlug:selected,durationSec:duration})} className="rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">Start game</button></div></section>}
    {round&&state&&<section className={"qlive-stage relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950 shadow-2xl "+(overlayMode?"mx-auto max-w-3xl":"")}>
      <video className="qlive-stage-video pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.13]" src={`/q-live/media/motion/${ORIGINAL_ARTWORK[game?.id??"tug-of-war"]}.mp4`} poster={`/q-live/media/artwork/${ORIGINAL_ARTWORK[game?.id??"tug-of-war"]}.webp`} autoPlay loop muted playsInline aria-hidden="true" />
      <div className="relative z-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4" style={{background:"linear-gradient(110deg,"+((game?.color)||"#155e75")+"55,transparent)"}}>
        <div><div className="text-[10px] font-black tracking-[.2em] text-cyan-300">{state.status==="playing"?"LIVE ROUND":"ROUND COMPLETE"} · {game?.genre}</div><h2 className="qlive-stage-title mt-1 text-2xl font-black text-white">{title}</h2></div>
        <div className="flex gap-2 text-xs font-bold"><span className="rounded-lg bg-white/10 px-3 py-2">◷ {timer}</span><span className="rounded-lg bg-white/10 px-3 py-2">★ {state.score}</span><span className="rounded-lg bg-white/10 px-3 py-2">♥ {state.lives}</span></div>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-[1fr_220px]">
        <div className="space-y-4">
          <div className="qlive-stage-panel rounded-xl border border-white/10 bg-white/[.04] p-4">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-300"><span>GAME BOARD</span><span>{Object.keys(state.players).length} players</span></div>
            {state.gameId==="tug-of-war"&&<div className="space-y-3"><div className="flex justify-between text-xs font-black"><span className="text-sky-300">BLUE</span><span className="text-rose-300">RED</span></div><div className="h-5 overflow-hidden rounded-full bg-rose-500/80"><div className="h-full rounded-full bg-sky-400 transition-all" style={{width:(100-state.value)+"%"}}/></div><div className="text-center text-sm text-white">Rope position {state.value}%</div></div>}
            {state.gameId==="formula-one"&&<div><div className="h-5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-orange-400 transition-all" style={{width:state.step+"%"}}/></div><div className="mt-2 text-center text-2xl font-black text-white">{state.step}%</div></div>}
            {state.gameId==="luck-island"&&<div className="grid grid-cols-6 gap-2">{Array.from({length:24},(_,i)=><div key={i} className={"flex aspect-square items-center justify-center rounded-lg text-xs font-black "+(state.step===i+1?"bg-amber-300 text-slate-950":state.step>i+1?"bg-emerald-500/30 text-emerald-200":"bg-white/10 text-slate-300")}>{state.step===i+1?"●":i===23?"♛":i+1}</div>)}</div>}
            {gridSize>0&&<div className={"grid gap-2 "+(gridSize===8?"grid-cols-4":gridSize===9?"grid-cols-3":gridSize===3?"grid-cols-3":"grid-cols-3")}>{Array.from({length:gridSize},(_,i)=>{const visible=state.gameId==="xo"?state.board[i]!==0:state.gameId==="matching"?state.selected.includes(i)||state.matched.includes(i):state.gameId==="wall"?state.matched.includes(i):false;const label=state.gameId==="xo"?(state.board[i]===1?"×":state.board[i]===2?"○":String(i+1)):state.gameId==="matching"?(visible?["◆","★","♥","♣"][state.board[i]]:String(i+1)):state.gameId==="wall"?["Mars","Venus","Saturn","Earth","Pear","Lime","Plum","Mango","Ruby","Opal","Jade","Topaz"][state.board[i]]:String(i+1);return <button key={i} disabled={overlayMode||busy||state.status!=="playing"||(state.gameId==="wall"&&state.matched.includes(i))} onClick={()=>move("pick",i)} className={"aspect-square rounded-xl border border-white/10 text-sm font-black text-white "+(visible?"bg-cyan-500/30":"bg-white/10 hover:bg-white/20")}>{label}</button>})}</div>}
            {state.gameId==="abyss"&&<div className="flex gap-3">{["left","right"].map((a,i)=><button key={a} disabled={overlayMode||busy||state.status!=="playing"} onClick={()=>move(a)} className="flex-1 rounded-xl bg-violet-500/20 p-5 font-black text-white">{i===0?"← LEFT":"RIGHT →"}</button>)}</div>}
            {state.gameId==="pearl-dive"&&<div className="space-y-3 text-center"><div className="text-3xl">🫧 {state.step} pearls</div><div className="h-3 rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan-400" style={{width:state.value+"%"}}/></div><div className="text-xs text-slate-300">Oxygen {state.value}% · Banked {state.score}/12</div></div>}
            {state.gameId==="dragon-treasure"&&<div className="py-6 text-center"><div className="text-5xl">🐉</div><div className="mt-2 text-lg font-black text-amber-300">{state.score}/25 GOLD</div><div className="text-xs text-slate-300">Dragon status changes during the round</div></div>}
            {state.gameId==="lucky-number"&&<div className="flex justify-center gap-3">{state.board.map((n,i)=><div key={i} className="qlive-reel rounded-xl bg-white/10 px-5 py-4 text-3xl font-black text-amber-300">{n}</div>)}</div>}
            {state.gameId==="cup-maze"&&<div className="grid grid-cols-5 gap-1">{Array.from({length:25},(_,i)=><div key={i} className={"flex aspect-square items-center justify-center rounded "+(i===state.step?"bg-cyan-400 text-slate-950":i===4?"bg-amber-300 text-slate-950": "bg-white/10 text-slate-300")}>{i===state.step?"●":i===4?"♛":""}</div>)}</div>}
            {state.status==="finished"&&<div className="mt-4 rounded-xl bg-amber-400/15 p-4 text-center"><div className="text-xs font-black text-amber-300">WINNER</div><div className="text-xl font-black text-white">{state.winner}</div></div>}
          </div>
          <div className="rounded-xl bg-white/[.06] p-3 text-sm text-slate-200">{state.message}</div>
          {!overlayMode&&state.status==="playing"&&<div className="flex flex-wrap gap-2">{(ACTIONS[state.gameId]??[]).map(a=><button key={a} disabled={busy} onClick={()=>move(a)} className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20">{ACTION_LABEL[a]??a}</button>)}<button disabled={busy} onClick={()=>void request({action:"end"})} className="ml-auto rounded-lg bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-200">End round</button></div>}
        </div>
        <aside className="rounded-xl border border-white/10 bg-white/[.04] p-3"><div className="text-xs font-black tracking-widest text-slate-300">LEADERBOARD</div>{leaderboard.length?leaderboard.map(([name,points],i)=><div key={name} className="mt-3 flex items-center justify-between gap-2 text-xs"><span className="truncate text-white">{i===0?"♛ ":""}{name}</span><b className="text-cyan-300">{points}</b></div>):<p className="mt-3 text-xs text-slate-400">Waiting for viewers to play…</p>}</aside>
      </div>
      {!overlayMode&&<div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-white/[.03] p-3"><span className="break-all text-[11px] text-slate-400">Overlay: {typeof window!=="undefined"?window.location.origin+"/interactive-games/overlay/"+round.overlayKey:""}</span><button onClick={()=>void navigator.clipboard?.writeText(window.location.origin+"/interactive-games/overlay/"+round.overlayKey)} className="rounded-lg bg-cyan-400 px-3 py-2 text-xs font-black text-slate-950">Copy OBS / TikTok Studio URL</button></div>}
      </div>
    </section>}
    {error&&<div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</div>}
    {notice&&<div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</div>}
  </main>;
}
