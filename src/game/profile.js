/**
 * 玩家存档（Profile）数据模型 + 本地存储 + 旧档无损升级 + 多设备智能合并
 */

import { GAME_CONFIG } from '../config/game-config.js';
import { getFortuneTierMeta } from '../config/fortunes.js';
import { DEFAULT_PACK_ID, getAllPacks, getPackById } from '../packs-registry.js';

export const PROFILE_VERSION = 5;
const LOCAL_PREFIX = 'prism-profile-v3:'; // 保持同一本地存储前缀以无缝继承旧版存档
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
    buffs: { luck: 0, regret: 0, selector: 0, god: 0, boxExpand: 0 },
    packBoxUnlocked: false,
    packBoxes: {}, // { [ipId]: { slots: 2..5 } } 各 IP 独立卡盒槽位容量
    daily: {
      lastLoginDate: null,
      loginStreak: 0,
      lastSupplyDate: null,
      lastNfcDate: null,
      lastFortuneDate: null,
      lastFortune: null,
      lastOracleDate: null,
      oracleWeek: null, // ISO week key 'YYYY-Www'
      oracleWeekCount: 0, // 本周已占卜次数（上限 2）
      todayBuffs: [], // [{ buff, amount, source, date, obtainedAt }]
    },
    share: {
      lastSharedWeek: null, // ISO week key 'YYYY-Www'
      lastSharedAt: 0,
      lastSharedCard: null, // { tokenId, packId, cardId, foilKey, senderName, note, code, shareUrl, createdAt }
      lastRedeemedAt: 0, // 48 小时冷却锚点
      redeemedTokens: [], // 已使用的 tokenId 列表
      inbox: [], // 待拆开的收到好运卡
      sentHistory: [], // 最近发出的好运卡记录
    },
    stats: {
      loginDays: 0,
      maxLoginStreak: 0,
      nfcDays: 0,
      packsOpened: 0,
      cardsFlipped: 0,
      totalUniqueCards: 0,
      holoHits: 0,
      ultraHits: 0,
      highHits: 0,
      lastHighDate: null,
      highStreak: 0,
      maxHighStreak: 0,
      liveHits: 0,
      secretHits: 0,
      foilHits: 0,
      prismHits: 0,
      godPacks: 0,
      doubleHighPacks: 0,
      softPityCount: 0,
      hardPityCount: 0,
      regretUsed: 0,
      selectorUsed: 0,
      completedSets: 0,
      stardustEarned: 0,
      shopPurchases: 0,
      wishesFulfilled: 0,
      hasFavorite: 0,
      packsExplored: 0,
      foilUpgrades: 0,
      luckShared: 0,
      luckRedeemed: 0,
      luckHighRedeemed: 0,
      shakeCount: 0,
      galleryVisits: 0,
      galleryFlips: 0,
      themeSwitches: 0,
      nightPulls: 0,
      morningPulls: 0,
      festivalPulls: 0,
      festSpring: 0,
      festLove: 0,
      festMoon: 0,
      festWinter: 0,
      distinctFestivals: 0,
      oracleUsed: 0,
      shopkeeperNags: 0,
      boxExpansions: 0,
    },
    festivalKeys: [],
    revealedHints: [],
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
      id: '',
      date: fallbackDate || '',
      tier: 'good',
      seal: '晴空朗吉签',
      omen: '晴空蓝 · 稳步',
      text: f,
      todo: '宜：保持好心情 · 享受当下的轻松时刻',
    };
  }
  const tierMeta = getFortuneTierMeta(f.tier || 'good');
  return {
    id: f.id || '',
    date: f.date || fallbackDate || '',
    tier: tierMeta.key,
    seal: f.seal || tierMeta.label,
    omen: f.omen || tierMeta.desc,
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

  const rawShare = raw.share && typeof raw.share === 'object' ? raw.share : {};
  const p = {
    ...base,
    ...raw,
    buffs: { ...base.buffs, ...(raw.buffs || {}) },
    daily: {
      ...base.daily,
      ...(raw.daily || {}),
      todayBuffs: Array.isArray(raw.daily?.todayBuffs)
        ? raw.daily.todayBuffs.filter((x) => x && x.buff && x.date).slice(0, 12)
        : [],
    },
    share: {
      ...base.share,
      ...rawShare,
      lastSharedAt: Number(rawShare.lastSharedAt) || 0,
      lastRedeemedAt: Number(rawShare.lastRedeemedAt) || 0,
      redeemedTokens: Array.isArray(rawShare.redeemedTokens) ? [...rawShare.redeemedTokens].slice(0, 200) : [],
      inbox: Array.isArray(rawShare.inbox)
        ? rawShare.inbox.filter((x) => x?.tokenId && (x?.buff || x?.cardId)).slice(0, 30)
        : [],
      sentHistory: Array.isArray(rawShare.sentHistory) ? rawShare.sentHistory.filter((x) => x?.tokenId).slice(0, 20) : [],
    },
    stats: { ...base.stats, ...(raw.stats || {}) },
    festivalKeys: Array.isArray(raw.festivalKeys) ? [...new Set(raw.festivalKeys.filter(Boolean))] : [],
    revealedHints: Array.isArray(raw.revealedHints) ? [...new Set(raw.revealedHints.filter(Boolean))] : [],
    achievements: { ...(raw.achievements || {}) },
    wishes: raw.wishes && typeof raw.wishes === 'object' ? { ...raw.wishes } : {},
    favoriteCard:
      raw.favoriteCard && raw.favoriteCard.packId && raw.favoriteCard.cardId
        ? { packId: raw.favoriteCard.packId, cardId: raw.favoriteCard.cardId }
        : null,
    fortuneHistory: Array.isArray(raw.fortuneHistory)
      ? raw.fortuneHistory.map((x) => normalizeFortuneObj(x)).filter(Boolean).slice(0, 366)
      : [],
    packs: {},
    packBoxUnlocked: Boolean(raw.packBoxUnlocked),
    packBoxes: {},
  };

  const initSlots = GAME_CONFIG.packBox?.initialSlots || 2;
  const maxSlots = GAME_CONFIG.packBox?.maxSlots || 5;
  if (raw.packBoxes && typeof raw.packBoxes === 'object') {
    for (const [ipId, box] of Object.entries(raw.packBoxes)) {
      const s = Math.max(initSlots, Math.min(maxSlots, Number(box?.slots) || initSlots));
      p.packBoxes[ipId] = { slots: s };
    }
  }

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

/* ---------------- 多设备智能合并（绝不丢卡、不丢签语、不丢成就、不丢好运分享） ---------------- */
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
  out.revealedHints = [...new Set([...(newer.revealedHints || []), ...(older.revealedHints || [])])];
  out.festivalKeys = [...new Set([...(newer.festivalKeys || []), ...(older.festivalKeys || [])])];
  out.stats.distinctFestivals = Math.max(out.stats.distinctFestivals || 0, out.festivalKeys.length);

  // 合并今日获得的可分享 Buff 记录
  const buffSeen = new Set();
  const mergedTodayBuffs = [];
  for (const b of [...(newer.daily?.todayBuffs || []), ...(older.daily?.todayBuffs || [])]) {
    if (!b || !b.buff || !b.date) continue;
    const sig = `${b.date}:${b.buff}:${b.obtainedAt || 0}`;
    if (buffSeen.has(sig)) continue;
    buffSeen.add(sig);
    mergedTodayBuffs.push(b);
  }
  out.daily.todayBuffs = mergedTodayBuffs
    .sort((x, y) => (y.obtainedAt || 0) - (x.obtainedAt || 0))
    .slice(0, 12);

  // 合并本周占卜计数（同周取最大值，跨周保留较新周）
  const nWeek = newer.daily?.oracleWeek || '';
  const oWeek = older.daily?.oracleWeek || '';
  if (nWeek && nWeek === oWeek) {
    out.daily.oracleWeek = nWeek;
    out.daily.oracleWeekCount = Math.max(
      Number(newer.daily?.oracleWeekCount) || 0,
      Number(older.daily?.oracleWeekCount) || 0
    );
  } else if (oWeek > nWeek) {
    out.daily.oracleWeek = oWeek;
    out.daily.oracleWeekCount = Math.max(0, Number(older.daily?.oracleWeekCount) || 0);
  } else {
    out.daily.oracleWeek = nWeek || null;
    out.daily.oracleWeekCount = Math.max(0, Number(newer.daily?.oracleWeekCount) || 0);
  }

  out.wishes = { ...older.wishes, ...newer.wishes };
  if (!out.favoriteCard && older.favoriteCard) {
    out.favoriteCard = { ...older.favoriteCard };
  }

  // 合并好运分享冷却、已用口令与信箱
  const redeemedSet = new Set([...(older.share.redeemedTokens || []), ...(newer.share.redeemedTokens || [])]);
  out.share.redeemedTokens = [...redeemedSet].slice(0, 200);
  out.share.lastRedeemedAt = Math.max(older.share.lastRedeemedAt || 0, newer.share.lastRedeemedAt || 0);
  if ((older.share.lastSharedAt || 0) > (newer.share.lastSharedAt || 0)) {
    out.share.lastSharedAt = older.share.lastSharedAt;
    out.share.lastSharedWeek = older.share.lastSharedWeek;
    out.share.lastSharedCard = older.share.lastSharedCard;
  }
  const inboxMap = new Map();
  for (const item of [...(older.share.inbox || []), ...(newer.share.inbox || [])]) {
    if (item?.tokenId && (item?.buff || item?.cardId) && !redeemedSet.has(item.tokenId)) {
      inboxMap.set(item.tokenId, item);
    }
  }
  out.share.inbox = [...inboxMap.values()].slice(0, 30);
  const sentMap = new Map();
  for (const item of [...(older.share.sentHistory || []), ...(newer.share.sentHistory || [])]) {
    if (item?.tokenId) sentMap.set(item.tokenId, item);
  }
  out.share.sentHistory = [...sentMap.values()]
    .sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))
    .slice(0, 20);

  // 合并历史签语手札（按日期去重并倒序保留整年 366 条，支持日历完整回溯）
  const fortuneByDate = new Map();
  for (const item of [...older.fortuneHistory, ...newer.fortuneHistory]) {
    if (item?.date) fortuneByDate.set(item.date, item);
  }
  out.fortuneHistory = [...fortuneByDate.values()]
    .sort((x, y) => String(y.date).localeCompare(String(x.date)))
    .slice(0, 366);

  out.packBoxUnlocked = Boolean(older.packBoxUnlocked || newer.packBoxUnlocked);
  const allBoxIps = new Set([
    ...Object.keys(older.packBoxes || {}),
    ...Object.keys(newer.packBoxes || {}),
  ]);
  for (const ipId of allBoxIps) {
    const sA = Number(older.packBoxes?.[ipId]?.slots) || (GAME_CONFIG.packBox?.initialSlots || 2);
    const sB = Number(newer.packBoxes?.[ipId]?.slots) || (GAME_CONFIG.packBox?.initialSlots || 2);
    out.packBoxes[ipId] = { slots: Math.max(sA, sB) };
  }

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

  out.updatedAt = Math.max(A.updatedAt || 0, B.updatedAt || 0, Date.now());
  return out;
}

export function isProfileEmpty(profile) {
  if (!profile) return true;
  if ((profile.stats?.packsOpened || 0) > 0) return false;
  return !Object.values(profile.packs || {}).some((st) => Object.keys(st.owned || {}).length > 0);
}
