export type GameSettingValue = number | boolean;
export type GameSettings = Record<string, GameSettingValue>;

type SettingDefinition = { key: string; label: string; help: string; min: number; max: number; step?: number; unit?: string };

export const GAME_SETTING_DEFINITIONS: Record<string, SettingDefinition[]> = {
  "tug-of-war": [
    { key: "pullPower", label: "قوة السحب", help: "مقدار تقدم الحبل مع كل مشاركة.", min: 3, max: 15, unit: " نقاط" },
    { key: "finishPercent", label: "مسافة الفوز", help: "المسافة التي يجب أن يصل إليها الحبل لحسم الجولة.", min: 70, max: 100, unit: "%" },
  ],
  "luck-island": [
    { key: "diceSides", label: "عدد أوجه النرد", help: "عدد الاحتمالات في كل رمية.", min: 4, max: 8, step: 2 },
    { key: "finishTile", label: "خانة الوصول", help: "رقم الخانة المطلوبة للفوز.", min: 12, max: 36, unit: " خانة" },
  ],
  "formula-one": [
    { key: "boostPower", label: "قوة تعزيز السرعة", help: "مدى التقدم في كل دفعة.", min: 5, max: 25, unit: "%" },
    { key: "finishDistance", label: "مسافة السباق", help: "المسافة التي يجب قطعها للفوز.", min: 50, max: 150, unit: "%" },
  ],
  matching: [
    { key: "pairs", label: "عدد الأزواج", help: "عدد أزواج البطاقات التي يجب اكتشافها.", min: 3, max: 8, unit: " أزواج" },
    { key: "mismatchPenalty", label: "عقوبة عدم التطابق", help: "النقاط المخصومة عند اختيار بطاقتين مختلفتين.", min: 0, max: 5, unit: " نقاط" },
  ],
  abyss: [
    { key: "bridgeSteps", label: "عدد مراحل الجسر", help: "عدد الاختيارات الصحيحة لعبور الجسر.", min: 3, max: 8, unit: " مراحل" },
    { key: "lives", label: "عدد المحاولات", help: "عدد الأخطاء المسموح بها قبل الخروج.", min: 1, max: 5 },
  ],
  "pearl-dive": [
    { key: "oxygen", label: "مخزون الأكسجين", help: "كمية الأكسجين المتاحة قبل الصعود.", min: 60, max: 180 },
    { key: "pearlTarget", label: "هدف اللآلئ", help: "عدد اللآلئ المطلوب إيداعها للفوز.", min: 6, max: 30, unit: " لآلئ" },
  ],
  "dragon-treasure": [
    { key: "goldTarget", label: "هدف الذهب", help: "عدد العملات المطلوبة لإكمال التحدي.", min: 10, max: 50, unit: " قطعة" },
    { key: "lives", label: "عدد القلوب", help: "عدد فرص النجاة من التنين.", min: 1, max: 5 },
  ],
  "lucky-number": [
    { key: "targetScore", label: "هدف النقاط", help: "النقاط المطلوبة لإنهاء الجولة.", min: 10, max: 50, unit: " نقطة" },
    { key: "luckyBonus", label: "مكافأة الرقم 7", help: "النقاط الإضافية عند ظهور الرقم المحظوظ.", min: 3, max: 15, unit: " نقاط" },
  ],
  xo: [
    { key: "moveLimit", label: "عدد النقلات الأقصى", help: "عدد النقلات قبل إعلان التعادل تلقائياً.", min: 5, max: 9, unit: " نقلات" },
  ],
  cups: [
    { key: "shuffleCount", label: "عدد مرات الخلط", help: "عدد تبديلات الكؤوس قبل الاختيار.", min: 2, max: 12 },
    { key: "attempts", label: "عدد المحاولات", help: "عدد فرص العثور على اللؤلؤة.", min: 1, max: 5 },
  ],
  wall: [
    { key: "groupCount", label: "عدد المجموعات", help: "عدد مجموعات الكلمات المطلوب اكتشافها.", min: 2, max: 4 },
    { key: "mistakesAllowed", label: "الأخطاء المسموحة", help: "عدد الاختيارات الخاطئة قبل انتهاء اللغز.", min: 1, max: 6 },
  ],
  "cup-maze": [
    { key: "mazeSize", label: "حجم المتاهة", help: "عدد الخانات على طول ضلع المتاهة.", min: 5, max: 9, step: 2 },
    { key: "moveLimit", label: "حد الحركات", help: "أقصى عدد حركات للوصول إلى التاج.", min: 15, max: 60, unit: " حركة" },
  ],
};

export const DEFAULT_GAME_SETTINGS: Record<string, GameSettings> = {
  "tug-of-war": { pullPower: 7, finishPercent: 100 },
  "luck-island": { diceSides: 6, finishTile: 24 },
  "formula-one": { boostPower: 16, finishDistance: 100 },
  matching: { pairs: 4, mismatchPenalty: 0 },
  abyss: { bridgeSteps: 5, lives: 3 },
  "pearl-dive": { oxygen: 100, pearlTarget: 12 },
  "dragon-treasure": { goldTarget: 25, lives: 3 },
  "lucky-number": { targetScore: 20, luckyBonus: 7 },
  xo: { moveLimit: 9 },
  cups: { shuffleCount: 6, attempts: 3 },
  wall: { groupCount: 3, mistakesAllowed: 3 },
  "cup-maze": { mazeSize: 5, moveLimit: 25 },
};

export function normalizeGameSettings(gameId: string, input?: GameSettings): GameSettings {
  const defaults = DEFAULT_GAME_SETTINGS[gameId] ?? {};
  const definitions = GAME_SETTING_DEFINITIONS[gameId] ?? [];
  const result: GameSettings = { ...defaults };
  for (const field of definitions) {
    const raw = input?.[field.key];
    const value = typeof raw === "number" && Number.isFinite(raw) ? raw : Number(defaults[field.key] ?? field.min);
    const stepped = Math.round((value - field.min) / (field.step ?? 1)) * (field.step ?? 1) + field.min;
    result[field.key] = Math.max(field.min, Math.min(field.max, stepped));
  }
  return result;
}
