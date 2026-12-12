"use client";

import Image from "next/image";
import { InteractiveGameArena } from "@/components/InteractiveGameArena";
import { useCallback, useEffect, useMemo, useState } from "react";
import { INTERACTIVE_GAMES, getInteractiveGame } from "@/lib/interactiveGamesCatalog";
import { InteractiveGameSettingsPanel } from "@/components/InteractiveGameSettingsPanel";
import { DEFAULT_GAME_SETTINGS, type GameSettings } from "@/lib/interactiveGameSettings";
import type { InteractiveRoundState } from "@/lib/interactiveGamesEngine";

type RoundRecord = { id:number; gameSlug:string; overlayKey:string; stateJson:InteractiveRoundState; endedAt:string|null };
type Props = { overlayKey?: string };
const ACTIONS:Record<string,string[]> = {
  "tug-of-war":["blue","red"], "luck-island":["roll"], "formula-one":["boost"],
  "abyss":["left","right"], "pearl-dive":["dive","surface"], "dragon-treasure":["collect"],
  "lucky-number":["spin"], "cup-maze":["up","left","down","right"],
};
const CATEGORY_LABEL:Record<string,string> = {Competitive:"تنافسية",Party:"ترفيهية",Puzzle:"ألغاز",Survival:"بقاء"};
const ACTION_LABEL:Record<string,string> = {blue:"اسحب للأزرق",red:"اسحب للأحمر",roll:"ارمِ النرد",boost:"تعزيز السرعة",left:"يسار",right:"يمين",dive:"غوص",surface:"اصعد وأودع اللآلئ",collect:"اجمع الذهب",spin:"دوّر البكرات",up:"أعلى",down:"أسفل"};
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
  const [gameSettings,setGameSettings]=useState<GameSettings>(DEFAULT_GAME_SETTINGS["tug-of-war"]);
  const [barnWarTeamCount,setBarnWarTeamCount]=useState<2|3|4>(2);
  const [barnWarGiftsEnabled,setBarnWarGiftsEnabled]=useState(true);
  const [barnWarJoinWords,setBarnWarJoinWords]=useState(["فريق A","فريق B","فريق C","فريق D"]);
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
      if(!res.ok)throw new Error(json.error||"تعذّر تحميل اللعبة.");
      setRound(json.round??null);setLive(Boolean(json.live));setError("");
    }catch(e){setError(e instanceof Error?e.message:"حدث خطأ في الاتصال.");}
  },[endpoint]);

  useEffect(()=>{void refresh();const poll=window.setInterval(()=>void refresh(),1200);const clock=window.setInterval(()=>setNow(Date.now()),250);return()=>{window.clearInterval(poll);window.clearInterval(clock);};},[refresh]);

  const request=async(body:Record<string,unknown>)=>{
    setBusy(true);setError("");setNotice("");
    try{const res=await fetch("/api/interactive-games",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const json=await res.json();if(!res.ok)throw new Error(json.error||"تعذّر تنفيذ الإجراء.");if(json.round)setRound(json.round);if(json.overlayUrl){const url=window.location.origin+json.overlayUrl;await navigator.clipboard?.writeText(url).catch(()=>undefined);setNotice("بدأت اللعبة وتم نسخ رابط العرض.");}else setNotice("تم تحديث اللعبة.");await refresh();}
    catch(e){setError(e instanceof Error?e.message:"تعذّر تنفيذ الإجراء.");}finally{setBusy(false);}
  };
  const game=round?getInteractiveGame(round.gameSlug):getInteractiveGame(selected);
  const state=round?.stateJson;
  const seconds=state?Math.max(0,Math.ceil((state.endsAt-now)/1000)):0;
  const timer=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
  const leaderboard=useMemo(()=>Object.entries(state?.players??{}).sort((a,b)=>b[1]-a[1]).slice(0,8),[state?.players]);
  const move=(action:string,cell?:number)=>void request({action:"move",move:action,cell,player:"المضيف"});
  const title=game?.title??"لعبة تفاعلية";

  return <main dir="rtl" lang="ar" className={overlayMode?"min-h-screen bg-transparent p-3 text-white":"space-y-5"}>
    {!overlayMode&&<div className="flex flex-wrap items-end justify-between gap-3"><div><div className="text-xs font-black uppercase tracking-[.22em] text-cyan-400">Tikley · Q Live</div><h1 className="mt-1 text-2xl font-black text-foreground">استوديو الألعاب التفاعلية</h1><p className="mt-1 text-sm text-muted-foreground">13 لعبة تفاعلية مرتبطة بأحداث TikTok LIVE الحقيقية.</p></div><div className={"rounded-full px-3 py-1.5 text-xs font-bold "+(live?"bg-emerald-500/15 text-emerald-400":"bg-amber-500/15 text-amber-400")}>{live?"● متصل بالبث المباشر":"● بانتظار بدء بث LIVE حقيقي"}</div></div>}
    {!overlayMode&&!round&&<section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {INTERACTIVE_GAMES.map(g=><button key={g.id} type="button" onClick={()=>{setSelected(g.id);setGameSettings(DEFAULT_GAME_SETTINGS[g.id]??{});if(g.id==="barn-war")setDuration(180);}} onMouseEnter={()=>setHovered(g.id)} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered(g.id)} onBlur={()=>setHovered(null)} className={"qlive-original-card rounded-2xl border p-4 text-left transition "+(selected===g.id?"border-cyan-400 bg-cyan-400/10 ring-1 ring-cyan-400/30":"border-border bg-card hover:border-cyan-400/50")}>
        <div className="qlive-artwork-frame relative mb-3 aspect-[2/1] overflow-hidden rounded-xl bg-slate-950">
          <Image src={g.id==="barn-war"?"/q-live/media/artwork/barn-war.svg":`/q-live/media/artwork/${ORIGINAL_ARTWORK[g.id]}.webp`} alt={g.title} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition-transform duration-700 hover:scale-105" />
          {hovered===g.id&&g.id!=="barn-war"&&<Image src={`/q-live/media/motion/${ORIGINAL_ARTWORK[g.id]}.gif`} alt="" fill sizes="(max-width: 768px) 100vw, 33vw" unoptimized className="object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
        </div>
        <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-black tracking-widest" style={{color:g.color}}>{g.genre}</span><span className="rounded-full bg-secondary px-2 py-1 text-[10px] text-muted-foreground">{CATEGORY_LABEL[g.category]??g.category}</span></div>
        <h2 className="mt-3 text-lg font-black text-foreground">{g.title}</h2><p className="mt-1 min-h-10 text-xs leading-relaxed text-muted-foreground">{g.description}</p>
        <div className="mt-3 border-t border-border pt-3 text-[11px] font-bold text-cyan-500">طريقة المشاركة: {g.command}</div>
      </button>)}
    </section>}
    {!overlayMode&&!round&&game&&<section dir="rtl" className="rounded-2xl border border-cyan-500/25 bg-card p-5 text-right shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs font-black tracking-wide text-cyan-500">دليل اللعبة</div><h2 className="mt-1 text-xl font-black text-foreground">كيف تلعب {game.title}؟</h2></div><span className="rounded-full bg-secondary px-3 py-1 text-xs text-muted-foreground">{game.players} · {game.minutes}</span></div>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">{game.description}</p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2">{game.rules.map((rule,index)=><li key={index} className="flex gap-3 rounded-xl bg-secondary/50 p-3 text-sm leading-7 text-foreground"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cyan-500/15 text-xs font-black text-cyan-500">{index+1}</span><span>{rule}</span></li>)}</ol>
      <div className="mt-4 rounded-xl border border-border px-3 py-2 text-xs text-muted-foreground"><b className="text-foreground">طريقة التفاعل:</b> {game.command} — يمكن للمشاهدين المشاركة من خلال الأزرار أو أوامر اللعبة أثناء البث.</div>
    </section>}
    {!overlayMode&&!round&&selected==="barn-war"&&<section dir="rtl" className="rounded-2xl border border-amber-400/30 bg-card p-5 text-right">
      <div className="mb-4"><div className="text-xs font-black text-amber-500">إعدادات حرب الحظائر</div><h2 className="mt-1 text-lg font-black text-foreground">جهّز الفرق والجولة</h2></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-2 text-sm font-bold text-foreground">عدد الفرق<select value={barnWarTeamCount} onChange={e=>setBarnWarTeamCount(Number(e.target.value) as 2|3|4)} className="w-full rounded-lg border border-border bg-background px-3 py-2"><option value={2}>فريقان</option><option value={3}>3 فرق</option><option value={4}>4 فرق</option></select></label>
        <label className="space-y-2 text-sm font-bold text-foreground">مدة الجولة<select value={duration} onChange={e=>setDuration(Number(e.target.value))} className="w-full rounded-lg border border-border bg-background px-3 py-2"><option value={120}>دقيقتان</option><option value={180}>3 دقائق</option><option value={240}>4 دقائق</option><option value={300}>5 دقائق</option></select></label>
        <div className="rounded-lg bg-secondary/60 p-3 text-sm"><b>الحد الأقصى للاعبين</b><div className="mt-1 text-2xl font-black">200</div></div>
        <label className="flex items-center gap-3 rounded-lg bg-secondary/60 p-3 text-sm font-bold"><input type="checkbox" checked={barnWarGiftsEnabled} onChange={e=>setBarnWarGiftsEnabled(e.target.checked)}/> تفعيل هدايا البث المباشر</label>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {["A","B","C","D"].slice(0,barnWarTeamCount).map((team,index)=><label key={team} className="space-y-1 text-xs font-bold text-muted-foreground">كلمة انضمام الفريق {team}<input value={barnWarJoinWords[index]} onChange={e=>setBarnWarJoinWords(words=>words.map((word,i)=>i===index?e.target.value:word))} maxLength={32} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"/></label>)}
      </div>
      <p className="mt-3 text-xs leading-6 text-muted-foreground">تُقرأ الهدايا من أحداث TikTok LIVE الفعلية. لكل لاعب وفريق فترة انتظار مستقلة لمنع تكرار التفعيل. لم تُخترع تأثيرات خاصة بالهدايا غير الموثقة.</p>
    </section>}
    {!overlayMode&&!round&&selected!=="barn-war"&&<InteractiveGameSettingsPanel gameId={selected} value={gameSettings} onChange={setGameSettings}/>}
    {!overlayMode&&!round&&<section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4"><div><div className="text-sm font-bold text-foreground">اللعبة المختارة: {game?.title}</div><p className="mt-1 text-xs text-muted-foreground">يلزم بدء بث TikTok LIVE حقيقي لتشغيل اللعبة. لا تُقبل الأحداث التجريبية.</p></div><div className="flex items-center gap-2">{selected!=="barn-war"&&<><label className="text-xs text-muted-foreground" htmlFor="qlive-duration">مدة الجولة</label><select id="qlive-duration" value={duration} onChange={e=>setDuration(Number(e.target.value))} className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"><option value={60}>دقيقة واحدة</option><option value={120}>دقيقتان</option><option value={180}>3 دقائق</option><option value={300}>5 دقائق</option><option value={600}>10 دقائق</option></select></>}<button disabled={!live||busy} onClick={()=>void request({action:"start",gameSlug:selected,durationSec:duration,gameSettings,barnWarSettings:{teamCount:barnWarTeamCount,durationMinutes:duration/60,maxPlayers:200,giftsEnabled:barnWarGiftsEnabled,joinWords:barnWarJoinWords,graphics:"balanced",soundEffects:true,backgroundMusic:true,volume:70,hideUi:false,demoSolo:false}})} className="rounded-xl bg-cyan-400 px-4 py-2.5 text-sm font-black text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">ابدأ اللعبة</button></div></section>}
    {!overlayMode&&round?.gameSlug==="barn-war"&&state?.barnWar&&<section dir="rtl" className="rounded-2xl border border-white/10 bg-card p-4">
      <div className="mb-3 flex items-center justify-between"><b className="text-sm font-black text-foreground">لوحة تحكم حرب الحظائر</b><button disabled={busy} onClick={()=>void request({action:"start",gameSlug:"barn-war",durationSec:Math.round((state.endsAt-state.startedAt)/1000),barnWarSettings:state.barnWar?.settings})} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-black text-white">جولة جديدة</button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-bold text-muted-foreground">الرسوم<select value={state.barnWar.settings.graphics} onChange={e=>void request({action:"settings",settings:{graphics:e.target.value}})} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"><option value="low">خفيف</option><option value="balanced">متوازن</option><option value="high">عالٍ</option></select></label>
        <label className="flex items-center gap-2 rounded-lg bg-secondary/60 p-3 text-xs font-bold text-foreground"><input type="checkbox" checked={state.barnWar.settings.soundEffects} onChange={e=>void request({action:"settings",settings:{soundEffects:e.target.checked}})}/> مؤثرات اللعبة</label>
        <label className="flex items-center gap-2 rounded-lg bg-secondary/60 p-3 text-xs font-bold text-foreground"><input type="checkbox" checked={state.barnWar.settings.backgroundMusic} onChange={e=>void request({action:"settings",settings:{backgroundMusic:e.target.checked}})}/> الموسيقى الخلفية</label>
        <label className="flex items-center gap-2 rounded-lg bg-secondary/60 p-3 text-xs font-bold text-foreground"><input type="checkbox" checked={state.barnWar.settings.hideUi} onChange={e=>void request({action:"settings",settings:{hideUi:e.target.checked}})}/> إخفاء الواجهة</label>
        <label className="space-y-2 text-xs font-bold text-muted-foreground sm:col-span-2">مستوى الصوت: {state.barnWar.settings.volume}
          <input type="range" min="0" max="100" step="1" value={state.barnWar.settings.volume} onChange={e=>void request({action:"settings",settings:{volume:Number(e.target.value)}})} className="w-full"/>
        </label>
      </div>
    </section>}
    {round&&state&&<section className={"qlive-stage relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950 shadow-2xl "+(overlayMode?"mx-auto max-w-3xl":"")}>
      {game?.id!=="barn-war"&&<video className="qlive-stage-video pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.13]" src={`/q-live/media/motion/${ORIGINAL_ARTWORK[game?.id??"tug-of-war"]}.mp4`} poster={`/q-live/media/artwork/${ORIGINAL_ARTWORK[game?.id??"tug-of-war"]}.webp`} autoPlay loop muted playsInline aria-hidden="true" />}
      <div className="relative z-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4" style={{background:"linear-gradient(110deg,"+((game?.color)||"#155e75")+"55,transparent)"}}>
        <div><div className="text-[10px] font-black tracking-[.2em] text-cyan-300">{state.status==="playing"?"جولة مباشرة":"انتهت الجولة"} · {game?.genre}</div><h2 className="qlive-stage-title mt-1 text-2xl font-black text-white">{title}</h2></div>
        <div className="flex gap-2 text-xs font-bold"><span className="rounded-lg bg-white/10 px-3 py-2">◷ {timer}</span><span className="rounded-lg bg-white/10 px-3 py-2">★ {state.score}</span><span className="rounded-lg bg-white/10 px-3 py-2">♥ {state.lives}</span></div>
      </div>
      <div className="grid gap-4 p-4 md:grid-cols-[1fr_220px]">
        <div className="space-y-4">
          <div className="qlive-stage-panel rounded-xl border border-white/10 bg-white/[.04] p-4">
            <div className="mb-3 flex items-center justify-between text-xs text-slate-300"><span>لوحة اللعبة</span><span>{Object.keys(state.players).length} لاعبون</span></div>
            <InteractiveGameArena state={state} readOnly={overlayMode} onMove={move} busy={busy}/>
          </div>
          <div className="rounded-xl bg-white/[.06] p-3 text-sm text-slate-200">{state.message}</div>
          {!overlayMode&&state.status==="playing"&&<div className="flex flex-wrap gap-2">{(ACTIONS[state.gameId]??[]).map(a=><button key={a} disabled={busy} onClick={()=>move(a)} className="rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20">{ACTION_LABEL[a]??a}</button>)}<button disabled={busy} onClick={()=>void request({action:"end"})} className="ml-auto rounded-lg bg-rose-500/20 px-3 py-2 text-xs font-bold text-rose-200">إنهاء الجولة</button></div>}
        </div>
        <aside className="rounded-xl border border-white/10 bg-white/[.04] p-3"><div className="text-xs font-black tracking-widest text-slate-300">لوحة المتصدرين</div>{leaderboard.length?leaderboard.map(([name,points],i)=><div key={name} className="mt-3 flex items-center justify-between gap-2 text-xs"><span className="truncate text-white">{i===0?"♛ ":""}{name}</span><b className="text-cyan-300">{points}</b></div>):<p className="mt-3 text-xs text-slate-400">بانتظار مشاركة المشاهدين…</p>}</aside>
      </div>
      {!overlayMode&&<div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-white/[.03] p-3"><span className="break-all text-[11px] text-slate-400">رابط العرض: {typeof window!=="undefined"?window.location.origin+"/interactive-games/overlay/"+round.overlayKey:""}</span><button onClick={()=>void navigator.clipboard?.writeText(window.location.origin+"/interactive-games/overlay/"+round.overlayKey)} className="rounded-lg bg-cyan-400 px-3 py-2 text-xs font-black text-slate-950">نسخ رابط OBS / TikTok Studio</button></div>}
      </div>
    </section>}
    {error&&<div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</div>}
    {notice&&<div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</div>}
  </main>;
}
