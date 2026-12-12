export type BarnWarSettings = {
  teamCount: 2 | 3 | 4;
  durationMinutes: 2 | 3 | 4 | 5;
  maxPlayers: 200;
  giftsEnabled: boolean;
  joinWords: string[];
  graphics: "low" | "balanced" | "high";
  soundEffects: boolean;
  backgroundMusic: boolean;
  volume: number;
  hideUi: boolean;
  demoSolo: boolean;
};

export type BarnWarPlayer = {
  team: string;
  carrying: number | null;
  cooldownUntil: number;
  joinedAt: number;
};

export type BarnWarChicken = {
  number: number;
  team: string | null;
  carrier: string | null;
  golden: boolean;
  deliverAt: number | null;
};

export type BarnWarState = {
  settings: BarnWarSettings;
  teams: string[];
  joinWords: Record<string, string>;
  players: Record<string, BarnWarPlayer>;
  chickens: BarnWarChicken[];
  scores: Record<string, number>;
  lastSpawnAt: number;
  goldenSpawned: boolean;
  lastGiftAt: Record<string, number>;
};

const TEAM_LETTERS = ["A", "B", "C", "D"];
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function normalizeBarnWarSettings(input: Partial<BarnWarSettings> = {}): BarnWarSettings {
  const teamCount = ([2, 3, 4].includes(Number(input.teamCount)) ? Number(input.teamCount) : 2) as 2 | 3 | 4;
  const durationMinutes = ([2, 3, 4, 5].includes(Number(input.durationMinutes)) ? Number(input.durationMinutes) : 3) as 2 | 3 | 4 | 5;
  return {
    teamCount,
    durationMinutes,
    maxPlayers: 200,
    giftsEnabled: input.giftsEnabled !== false,
    joinWords: Array.from({ length: teamCount }, (_, i) => String(input.joinWords?.[i] || "فريق " + TEAM_LETTERS[i]).trim().slice(0, 32)),
    graphics: input.graphics === "low" || input.graphics === "high" ? input.graphics : "balanced",
    soundEffects: input.soundEffects !== false,
    backgroundMusic: input.backgroundMusic !== false,
    volume: clamp(Number(input.volume ?? 70) || 0, 0, 100),
    hideUi: Boolean(input.hideUi),
    demoSolo: Boolean(input.demoSolo),
  };
}


export function updateBarnWarSettings(state: BarnWarState, patch: Partial<BarnWarSettings>): BarnWarState {
  const next = structuredClone(state);
  const settings = normalizeBarnWarSettings({ ...next.settings, ...patch, teamCount: next.settings.teamCount, durationMinutes: next.settings.durationMinutes, joinWords: patch.joinWords ?? next.settings.joinWords });
  next.settings = settings;
  next.joinWords = Object.fromEntries(next.teams.map((team, i) => [settings.joinWords[i].toLocaleLowerCase("ar"), team]));
  return next;
}

export function createBarnWarState(input: Partial<BarnWarSettings> = {}, now = Date.now()): BarnWarState {
  const settings = normalizeBarnWarSettings(input);
  const teams = TEAM_LETTERS.slice(0, settings.teamCount);
  const joinWords = Object.fromEntries(teams.map((team, i) => [settings.joinWords[i].toLocaleLowerCase("ar"), team]));
  const scores = Object.fromEntries(teams.map((team) => [team, 0]));
  return {
    settings, teams, joinWords, players: {}, scores,
    chickens: Array.from({ length: Math.min(teams.length * 2, 8) }, (_, i) => ({
      number: 10 + i * 7, team: null, carrier: null, golden: false, deliverAt: null,
    })),
    lastSpawnAt: now, goldenSpawned: false, lastGiftAt: {},
  };
}

function nextChickenNumber(chickens: BarnWarChicken[]): number {
  const used = new Set(chickens.map((chicken) => chicken.number));
  const available = Array.from({ length: 90 }, (_, i) => i + 10).filter((number) => !used.has(number));
  return available.length ? available[Math.floor(Math.random() * available.length)] : 10 + Math.floor(Math.random() * 90);
}

export function advanceBarnWar(state: BarnWarState, startedAt: number, endsAt: number, now = Date.now()): BarnWarState {
  const next: BarnWarState = structuredClone(state);
  for (const chicken of next.chickens) {
    if (chicken.carrier && chicken.deliverAt !== null && now >= chicken.deliverAt) {
      const player = next.players[chicken.carrier];
      if (player) {
        chicken.team = player.team;
        next.scores[player.team] = (next.scores[player.team] ?? 0) + (chicken.golden ? 5 : 1);
        player.carrying = null;
      }
      chicken.carrier = null;
      chicken.deliverAt = null;
    }
  }
  const remaining = endsAt - now;
  const elapsed = now - startedAt;
  if (!next.goldenSpawned && elapsed >= (endsAt - startedAt) / 2 && remaining > 30_000) {
    next.chickens.push({ number: nextChickenNumber(next.chickens), team: null, carrier: null, golden: true, deliverAt: null });
    next.goldenSpawned = true;
  }
  if (remaining > 30_000 && now - next.lastSpawnAt >= 4_000 && next.chickens.filter((c) => c.team === null && !c.carrier).length < 10) {
    next.chickens.push({ number: nextChickenNumber(next.chickens), team: null, carrier: null, golden: false, deliverAt: null });
    next.lastSpawnAt = now;
  }
  return next;
}

export function moveBarnWar(
  state: BarnWarState,
  action: string,
  playerName: string,
  now = Date.now(),
  endsAt = Number.POSITIVE_INFINITY,
): { state: BarnWarState; message: string } {
  const next: BarnWarState = structuredClone(state);
  const name = playerName.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 32) || "مشاهد";
  const player = next.players[name];
  if (action.startsWith("join:")) {
    const team = action.slice(5).toUpperCase();
    if (!next.teams.includes(team)) return { state: next, message: "هذا الفريق غير متاح." };
    if (!player && Object.keys(next.players).length >= next.settings.maxPlayers) return { state: next, message: "اكتمل الحد الأقصى للاعبين (200)." };
    if (player) return { state: next, message: player.team === team ? "أنت منضم بالفعل إلى الفريق " + team + "." : "لا يمكنك تغيير فريقك بعد الانضمام." };
    next.players[name] = { team, carrying: null, cooldownUntil: 0, joinedAt: now };
    return { state: next, message: name + " انضم إلى الفريق " + team + "." };
  }
  if (!player) return { state: next, message: "اكتب كلمة انضمام أحد الفرق أولاً." };
  if (now < player.cooldownUntil) return { state: next, message: "انتظر انتهاء عقوبة الجلوس." };
  if (action.startsWith("number:")) {
    if (endsAt - now <= 30_000) return { state: next, message: "أُغلق القن؛ السرقة فقط في آخر 30 ثانية." };
    const number = Number(action.slice(7));
    const numberedChicken = next.chickens.find((item) => item.number === number);
    if (numberedChicken?.carrier) return { state: next, message: "سبقك لاعب آخر إلى هذه الدجاجة؛ لا توجد عقوبة." };
    const chicken = numberedChicken && numberedChicken.team === null ? numberedChicken : undefined;
    if (!chicken) {
      player.cooldownUntil = now + 3_000;
      return { state: next, message: "رقم غير موجود! " + name + " يجلس 3 ثوانٍ." };
    }
    if (player.carrying !== null) return { state: next, message: "يمكنك حمل دجاجة واحدة فقط." };
    chicken.carrier = name;
    chicken.deliverAt = now + 2_600;
    player.carrying = number;
    return { state: next, message: name + " أخذ الدجاجة رقم " + number + " إلى حظيرة " + player.team + "." };
  }
  if (action.startsWith("steal:")) {
    const targetTeam = action.slice(6).toUpperCase();
    if (!next.teams.includes(targetTeam) || targetTeam === player.team) return { state: next, message: "اختر حرف حظيرة فريق منافس." };
    if (player.carrying !== null) return { state: next, message: "أوصل الدجاجة التي تحملها أولاً." };
    const chicken = next.chickens.find((item) => item.team === targetTeam && !item.carrier);
    if (!chicken) return { state: next, message: "لا توجد دجاجة متاحة في الحظيرة " + targetTeam + "." };
    next.scores[targetTeam] = Math.max(0, (next.scores[targetTeam] ?? 0) - (chicken.golden ? 5 : 1));
    chicken.team = null;
    chicken.carrier = name;
    chicken.deliverAt = now + 2_600;
    player.carrying = chicken.number;
    return { state: next, message: name + " سرق دجاجة من الحظيرة " + targetTeam + "!" };
  }
  return { state: next, message: "اكتب رقم دجاجة أو حرف حظيرة منافسة." };
}

export function barnWarActionFromChat(state: BarnWarState, message: string): string | null {
  const text = message.trim().toLocaleLowerCase("ar").replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  const team = state.joinWords[text];
  if (team) return "join:" + team;
  const number = text.match(/^\d{1,2}$/);
  if (number && Number(number[0]) >= 10 && Number(number[0]) <= 99) return "number:" + number[0];
  const letter = text.match(/^(?:حظيرة\s*)?([a-d])$/i);
  if (letter) return "steal:" + letter[1].toUpperCase();
  return null;
}

export function applyBarnWarGift(state: BarnWarState, username: string, coins: number, giftId = "unknown", now = Date.now()): { state: BarnWarState; message: string } {
  const next: BarnWarState = structuredClone(state);
  if (!next.settings.giftsEnabled) return { state: next, message: "الهدايا معطلة في إعدادات الجولة." };
  const player = next.players[username];
  if (!player) return { state: next, message: "يجب الانضمام إلى فريق قبل احتساب هديتك في اللعبة." };
  const playerKey = "player:" + username.toLowerCase();
  const teamKey = "team:" + player.team;
  const giftKey = String(giftId || "unknown");
  const playerGiftKey = "gift:" + giftKey + ":player:" + username.toLowerCase();
  const teamGiftKey = "gift:" + giftKey + ":team:" + player.team;
  if (now - (next.lastGiftAt[playerKey] ?? 0) < 5_000 || now - (next.lastGiftAt[teamKey] ?? 0) < 5_000 ||
      now - (next.lastGiftAt[playerGiftKey] ?? 0) < 5_000 || now - (next.lastGiftAt[teamGiftKey] ?? 0) < 5_000) {
    return { state: next, message: "هدية هذا اللاعب أو فريقه ما زالت ضمن فترة الانتظار." };
  }
  next.lastGiftAt[playerKey] = now;
  next.lastGiftAt[teamKey] = now;
  next.lastGiftAt[playerGiftKey] = now;
  next.lastGiftAt[teamGiftKey] = now;
  // The actual TikTok gift is preserved as an event; no gift-specific power is invented without Q Live's mapping.
  return { state: next, message: "تم تسجيل الهدية من بث LIVE وتطبيق فاصل منع التكرار." };
}
