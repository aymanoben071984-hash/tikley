"use client";

import { DEFAULT_GAME_SETTINGS, GAME_SETTING_DEFINITIONS, type GameSettings } from "@/lib/interactiveGameSettings";

type Props = { gameId: string; value: GameSettings; onChange: (next: GameSettings) => void };

export function InteractiveGameSettingsPanel({ gameId, value, onChange }: Props) {
  const definitions = GAME_SETTING_DEFINITIONS[gameId] ?? [];
  if (!definitions.length) return null;
  const settings = { ...(DEFAULT_GAME_SETTINGS[gameId] ?? {}), ...value };
  return <section dir="rtl" className="rounded-2xl border border-cyan-500/25 bg-card p-5 text-right">
    <div className="mb-4">
      <div className="text-xs font-black text-cyan-500">إعدادات مخصصة لهذه اللعبة</div>
      <h2 className="mt-1 text-lg font-black text-foreground">اضبط طريقة اللعب والصعوبة</h2>
      <p className="mt-1 text-xs leading-6 text-muted-foreground">هذه الخيارات تختلف حسب قواعد اللعبة المختارة، ويتم حفظها مع الجولة الجديدة.</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      {definitions.map((field) => {
        const current = Number(settings[field.key] ?? field.min);
        return <label key={field.key} className="block rounded-xl border border-border bg-secondary/40 p-3">
          <span className="flex items-center justify-between gap-2 text-sm font-bold text-foreground">
            <span>{field.label}</span>
            <strong className="rounded-lg bg-background px-2 py-1 text-cyan-500 tabular-nums">{current}{field.unit ?? ""}</strong>
          </span>
          <input type="range" min={field.min} max={field.max} step={field.step ?? 1} value={current}
            onChange={(event) => onChange({ ...settings, [field.key]: Number(event.target.value) })}
            className="mt-3 w-full accent-cyan-500" />
          <span className="mt-2 block text-[11px] leading-5 text-muted-foreground">{field.help}</span>
        </label>;
      })}
    </div>
  </section>;
}
