"use client";
import type { BarnWarState } from "@/lib/barnWarEngine";
const TEAM_STYLE: Record<string,string> = { A:"barn-pen-a", B:"barn-pen-b", C:"barn-pen-c", D:"barn-pen-d" };
export function BarnWarArena({state}:{state:BarnWarState}) {
 const available=state.chickens.filter(c=>c.team===null&&!c.carrier);
 return <div dir="rtl" lang="ar" className={"barn-war-arena barn-graphics-"+state.settings.graphics}>
 {!state.settings.hideUi&&<div className="barn-war-topbar"><div><b>🐔 حرب الحظائر</b><span>التقط الدجاج وأوصله إلى حظيرتك قبل الفرق المنافسة</span></div><div className="barn-war-player-count">اللاعبون <strong>{Object.keys(state.players).length}</strong> / {state.settings.maxPlayers}</div></div>}
 <div className="barn-war-world"><div className="barn-war-sky"><span>☀️</span><i>☁️</i><i>☁️</i></div><div className="barn-war-hills"/><div className="barn-war-fence barn-war-fence-back"/>
 <div className="barn-war-yard"><div className="barn-war-coop"><span>🐓</span><b>القنّ</b><small>منطقة خروج الدجاج</small></div><div className="barn-war-chicken-field">
 {available.map((chicken,index)=><div key={chicken.number} className={"barn-war-chicken "+(chicken.golden?"is-golden":"")} style={{"--chicken-index":index} as React.CSSProperties}><span>{chicken.golden?"🌟🐔":"🐔"}</span><b>{chicken.number}</b></div>)}
 {available.length===0&&<div className="barn-war-empty"><span>🐣</span>انتظر الدفعة القادمة…</div>}</div><div className="barn-war-path"/></div>
 <div className="barn-war-pens" style={{"--pen-count":state.teams.length} as React.CSSProperties}>{state.teams.map(team=><div key={team} className={"barn-war-pen "+TEAM_STYLE[team]}><div className="barn-war-barn-roof"/><div className="barn-war-barn-body"><span>🐔</span><b>حظيرة {team}</b></div>
 {!state.settings.hideUi&&<div className="barn-war-pen-score">{state.scores[team]??0}<small>نقطة</small></div>}
 <div className="barn-war-pen-chickens">{state.chickens.filter(c=>c.team===team&&!c.carrier).map(c=><span key={c.number} title={String(c.number)}>{c.golden?"🌟🐔":"🐔"}</span>)}</div>
 {!state.settings.hideUi&&<small className="barn-war-join-word">{state.settings.joinWords[state.teams.indexOf(team)]}</small>}</div>)}</div><div className="barn-war-ground-glow"/></div>
 {!state.settings.hideUi&&<div className="barn-war-bottom"><div className="barn-war-rule"><span>🥇</span> الدجاجة الذهبية = 5 نقاط</div><div className="barn-war-rule"><span>⏱️</span> آخر 30 ثانية: السرقة فقط</div><div className="barn-war-rule"><span>🚧</span> الرقم الخاطئ: انتظار 3 ثوانٍ</div></div>}
 {!state.settings.hideUi&&<div className="barn-war-roster">{Object.entries(state.players).slice(0,16).map(([name,player])=><div key={name}><span>{name}</span><b>الفريق {player.team}{player.carrying!==null?" · يحمل "+player.carrying:""}</b></div>)}</div>}
 </div>;
}