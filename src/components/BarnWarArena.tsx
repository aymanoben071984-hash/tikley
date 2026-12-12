"use client";

import type { BarnWarState } from "@/lib/barnWarEngine";

const TEAM_STYLE: Record<string, string> = {
  A: "border-sky-400 bg-sky-500/10 text-sky-200",
  B: "border-pink-400 bg-pink-500/10 text-pink-200",
  C: "border-amber-400 bg-amber-500/10 text-amber-200",
  D: "border-emerald-400 bg-emerald-500/10 text-emerald-200",
};

export function BarnWarArena({ state }: { state: BarnWarState }) {
  return <div dir="rtl" lang="ar" className="space-y-4">
    {!state.settings.hideUi&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3">
      <div><div className="text-xs font-black text-amber-200">🐔 ساحة حرب الحظائر</div><p className="mt-1 text-[11px] text-slate-300">اكتب رقم الدجاجة لجمعها، أو حرف حظيرة منافسة لسرقتها.</p></div>
      <div className="rounded-lg bg-amber-300/10 px-3 py-2 text-xs font-black text-amber-100">اللاعبون {Object.keys(state.players).length} / {state.settings.maxPlayers}</div>
    </div>}
    <div className="grid gap-3 sm:grid-cols-2">
      {state.teams.map((team) => <div key={team} className={"rounded-2xl border p-3 " + (TEAM_STYLE[team] ?? "border-white/20 bg-white/5 text-white")}>
        <div className="flex items-center justify-between"><div className="text-lg font-black">حظيرة {team}</div><div className="text-2xl">🏠</div></div>
        {!state.settings.hideUi&&<div className="mt-1 text-3xl font-black tabular-nums">{state.scores[team] ?? 0}<span className="mr-2 text-xs font-medium opacity-70">نقطة</span></div>}
        <div className="mt-3 flex min-h-14 flex-wrap items-center gap-2 rounded-xl bg-black/20 p-2">
          {state.chickens.filter((chicken) => chicken.team === team && !chicken.carrier).map((chicken) => <span key={chicken.number} title={chicken.golden ? "الدجاجة الذهبية" : "دجاجة"} className="rounded-lg bg-black/20 px-2 py-1 text-sm">{chicken.golden ? "🌟🐔" : "🐔"} {chicken.number}</span>)}
          {!state.chickens.some((chicken) => chicken.team === team && !chicken.carrier) && <span className="text-xs opacity-50">الحظيرة فارغة حالياً</span>}
        </div>
        {!state.settings.hideUi&&<div className="mt-2 text-[10px] opacity-70">كلمة الانضمام: {state.settings.joinWords[state.teams.indexOf(team)]}</div>}
      </div>)}
    </div>
    <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-3">
      <div className="mb-3 flex items-center justify-between"><b className="text-sm text-white">الدجاج المتاح في الساحة</b><span className="text-[10px] text-slate-400">الأرقام من 10 إلى 99</span></div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {state.chickens.filter((chicken) => chicken.team === null && !chicken.carrier).map((chicken) => <div key={chicken.number} className={"rounded-xl border p-2 text-center " + (chicken.golden ? "border-amber-300 bg-amber-300/10" : "border-white/10 bg-white/5")}>
          <div className="text-2xl">{chicken.golden ? "🌟🐔" : "🐔"}</div><div className="mt-1 text-lg font-black tabular-nums text-white">{chicken.number}</div>{chicken.golden && <div className="text-[9px] font-black text-amber-200">5 نقاط</div>}
        </div>)}
        {!state.chickens.some((chicken) => chicken.team === null && !chicken.carrier) && <p className="col-span-full py-4 text-center text-xs text-slate-400">انتظر خروج الدجاج من القن…</p>}
      </div>
    </div>
    {!state.settings.hideUi&&<div className="grid gap-2 sm:grid-cols-2">
      {Object.entries(state.players).slice(0, 12).map(([name, player]) => <div key={name} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs text-slate-200"><span className="truncate">{name}</span><span className="font-black">الفريق {player.team}{player.carrying !== null ? " · يحمل " + player.carrying : ""}</span></div>)}
    </div>}
    {!state.settings.hideUi&&<div className="text-center text-[10px] text-slate-400">آخر 30 ثانية: يتوقف خروج الدجاج وتبقى السرقة فقط.</div>}
  </div>;
}
