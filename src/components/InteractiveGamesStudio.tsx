"use client";

import Image from "next/image";
import { InteractiveGameArena } from "@/components/InteractiveGameArena";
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
            <InteractiveGameArena state={state} readOnly={overlayMode} onMove={move} busy={busy}/>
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
