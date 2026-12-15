/**
 * 玩家存档（Profile）数据模型 + 本地存储 + 旧档无损升级 + 多设备智能合并
 */

import { GAME_CONFIG } from '../config/game-config.js';
import { DEFAULT_PACK_ID, getAllPacks, getPackById } from '../packs-registry.js';

export const PROFILE_VERSION = 4;
const LOCAL_PREFIX = 'prism-profile-v3:'; // 保持同一本地存储前缀以无缝继承 v3 存档
const LEGACY_V2_KEY = 'prism-archive-v2';
const LEGACY_V1_KEY = 'prism-frieren-binder-v1';

export function createEmptyProfile() {
  return {
    version: PROFILE_VERSION,
    updatedAt: 0,
    activePackId: DEFAULT_PACK_ID,
    tickets: 0,
    stardust: 0,
    welcomeGranted: false,
    giftLetterSeen: false,
    _dustMigrated: true,
    favoriteCard: null, // { packId, cardId } | null
    wishes: {}, // { [packId]: cardId }
    fortuneHistory: [], // [{ date, tier, seal, text, todo }]
    buffs: { luck: 0, regret: 0, selector: 0, god: 0 },
    daily: {
      lastLoginDate: null,
      loginStreak: 0,
      lastSupplyDate: null,
      lastNfcDate: null,
      lastFortuneDate: null,
      lastFortune: null,
    },
    stats: {
      loginDays: 0,
      maxLoginStreak: 0,
      nfcDays: 0,
      packsOpened: 0,
      highHits: 0,
      lastHighDate: null,
      highStreak: 0,
      maxHighStreak: 0,
      liveHits: 0,
      secretHits: 0,
      godPacks: 0,
      softPityCount: 0,
      hardPityCount: 0,
      regretUsed: 0,
      selectorUsed: 0,
      completedSets: 0,
      stardustEarned: 0,
      wishesFulfilled: 0,
      hasFavorite: 0,
      packsExplored: 0,
      foilUpgrades: 0,
    },
    achievements: {},
    packs: {},
  };
}

function createEmptyPackState() {
  return { packsOpened: 0, owned: {}, pity: { soft: 0, hard: 0 } };
}

function normalizeFortuneObj(f, fallbackDate = null) {
  if (!f) return null;
  if (typeof f === 'string') {
    return {
      date: fallbackDate || '',
      tier: 'good',
      seal: '晨星吉签',
      text: f,
      todo: '宜：保持好心情 · 享受当下的轻松时刻',
    };
  }
  return {
    date: f.date || fallbackDate || '',
    tier: f.tier || 'good',
    seal: f.seal || (f.tier === 'legend' ? '极光上上签' : f.tier === 'great' ? '晴风上吉签' : f.tier === 'calm' ? '蓄力安宁签' : '微光小吉签'),
    text: f.text || '今天也是充满希望的一天。',
    todo: f.todo || '宜：按自己的节奏稳步前行',
  };
}

/** 计算旧存档中历史重复卡应补发的初始星尘（仅在旧档首次升级到 v4 时执行一次） */
function computeRetroactiveStardust(packsMap) {
  const cardRarityById = new Map();
  for (const pack of getAllPacks()) {
    for (const c of pack.cards) cardRarityById.set(c.id, c.rarity);
  }
  let bonus = 0;
  for (const st of Object.values(packsMap || {})) {
    for (const [cardId, rec] of Object.entries(st?.owned || {})) {
      const dupes = Math.max(0, (Number(rec?.count) || 1) - 1);
      if (dupes > 0) {
        const rar = cardRarityById.get(cardId) || 'common';
        const unit = GAME_CONFIG.stardust.duplicateYield[rar] || 2;
        bonus += dupes * unit;
      }
    }
  }
  return bonus;
}

/** 补齐缺失字段，保证任意版本旧存档都能无损升级 */
export function normalizeProfile(raw) {
  const base = createEmptyProfile();
  if (!raw || typeof raw !== 'object') return base;

  const p = {
    ...base,
    ...raw,
    buffs: { ...base.buffs, ...(raw.buffs || {}) },
    daily: { ...base.daily, ...(raw.daily || {}) },
    stats: { ...base.stats, ...(raw.stats || {}) },
    achievements: { ...(raw.achievements || {}) },
    wishes: raw.wishes && typeof raw.wishes === 'object' ? { ...raw.wishes } : {},
    favoriteCard:
      raw.favoriteCard && raw.favoriteCard.packId && raw.favoriteCard.cardId
        ? { packId: raw.favoriteCard.packId, cardId: raw.favoriteCard.cardId }
        : null,
    fortuneHistory: Array.isArray(raw.fortuneHistory)
      ? raw.fortuneHistory.map((x) => normalizeFortuneObj(x)).filter(Boolean).slice(0, 16)
      : [],
    packs: {},
  };

  p.version = PROFILE_VERSION;
  p.activePackId = getPackById(raw.activePackId || DEFAULT_PACK_ID).id;
  p.tickets = Math.max(0, Number(raw.tickets) || 0);
  p.stardust = Math.max(0, Number(raw.stardust) || 0);
  p.giftLetterSeen = Boolean(raw.giftLetterSeen);

  for (const [id, st] of Object.entries(raw.packs || {})) {
    p.packs[id] = normalizePackState(st);
  }

  if (p.daily.lastFortune) {
    p.daily.lastFortune = normalizeFortuneObj(p.daily.lastFortune, p.daily.lastFortuneDate);
    if (
      p.daily.lastFortune.date &&
      !p.fortuneHistory.some((h) => h.date === p.daily.lastFortune.date)
    ) {
      p.fortuneHistory.unshift(p.daily.lastFortune);
    }
  }

  // 旧档首次升级：把之前抽到的重复卡温柔折算成初始星尘
  if (!raw._dustMigrated) {
    const retro = computeRetroactiveStardust(p.packs);
    if (retro > 0 && p.stardust === 0) {
      p.stardust += retro;
      p.stats.stardustEarned = Math.max(p.stats.stardustEarned || 0, retro);
    }
    p._dustMigrated = true;
  }

  return p;
}

function normalizePackState(st) {
  const s = createEmptyPackState();
  if (!st || typeof st !== 'object') return s;
  s.packsOpened = Number(st.packsOpened) || 0;
  s.owned = st.owned && typeof st.owned === 'object' ? st.owned : {};
  s.pity = {
    soft: Number(st.pity?.soft ?? st.pitySinceUltra) || 0,
    hard: Number(st.pity?.hard) || 0,
  };
  return s;
}

export function getPackState(profile, packId) {
  const id = getPackById(packId).id;
  if (!profile.packs[id]) profile.packs[id] = createEmptyPackState();
  return profile.packs[id];
}

/* ---------------- 本地存储（浏览器 localStorage） ---------------- */

export function localKeyFor(accountId) {
  return LOCAL_PREFIX + (accountId || 'guest');
}

export function loadLocalProfile(accountId) {
  try {
    const raw = JSON.parse(localStorage.getItem(localKeyFor(accountId)) || 'null');
    if (raw) return normalizeProfile(raw);
  } catch {}

  if (!accountId) {
    try {
      const v2 = JSON.parse(localStorage.getItem(LEGACY_V2_KEY) || 'null');
      if (v2?.packs) {
        return normalizeProfile({ activePackId: v2.activePackId, packs: v2.packs, _dustMigrated: false });
      }
      const v1 = JSON.parse(localStorage.getItem(LEGACY_V1_KEY) || 'null');
      if (v1?.owned) {
        return normalizeProfile({ packs: { [DEFAULT_PACK_ID]: v1 }, _dustMigrated: false });
      }
    } catch {}
  }
  return createEmptyProfile();
}

export function saveLocalProfile(accountId, profile) {
  try {
    localStorage.setItem(localKeyFor(accountId), JSON.stringify(profile));
  } catch {}
}

/* ---------------- 多设备智能合并（绝不丢卡、不丢签语、不丢成就） ---------------- */
export function mergeProfiles(a, b) {
  const A = normalizeProfile(a);
  const B = normalizeProfile(b);
  const newer = (A.updatedAt || 0) >= (B.updatedAt || 0) ? A : B;
  const older = newer === A ? B : A;
  const out = normalizeProfile(JSON.parse(JSON.stringify(newer)));

  for (const [k, v] of Object.entries(older.stats)) {
    if (typeof v === 'number') out.stats[k] = Math.max(out.stats[k] || 0, v);
  }
  for (const [k, v] of Object.entries(older.achievements)) {
    if (!out.achievements[k]) out.achievements[k] = v;
  }
  out.wishes = { ...older.wishes, ...newer.wishes };
  if (!out.favoriteCard && older.favoriteCard) {
    out.favoriteCard = { ...older.favoriteCard };
  }

  // 合并历史签语手札（按日期去重并倒序保留最近 16 条）
  const fortuneByDate = new Map();
  for (const item of [...older.fortuneHistory, ...newer.fortuneHistory]) {
    if (item?.date) fortuneByDate.set(item.date, item);
  }
  out.fortuneHistory = [...fortuneByDate.values()]
    .sort((x, y) => String(y.date).localeCompare(String(x.date)))
    .slice(0, 16);

  for (const [packId, st] of Object.entries(older.packs)) {
    const target = getPackState(out, packId);
    target.packsOpened = Math.max(target.packsOpened, st.packsOpened);
    for (const [cardId, rec] of Object.entries(st.owned)) {
      const cur = target.owned[cardId];
      if (!cur) {
        target.owned[cardId] = { count: rec.count, foils: [...(rec.foils || [])] };
      } else {
        cur.count = Math.max(cur.count, rec.count);
        cur.foils = [...new Set([...(cur.foils || []), ...(rec.foils || [])])];
      }
    }
  }

  out.welcomeGranted = A.welcomeGranted || B.welcomeGranted;
  out.giftLetterSeen = A.giftLetterSeen || B.giftLetterSeen;
  out.updatedAt = Math.max(A.updatedAt || 0, B.updatedAt || 0);
  return out;
}

export function isProfileEmpty(p) {
  return !p.stats.packsOpened && !Object.values(p.packs).some((s) => Object.keys(s.owned).length);
}
