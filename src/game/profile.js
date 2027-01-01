/**
 * 玩家存档（Profile）数据模型 + 本地存储 + 旧档无损升级 + 多设备智能合并
 */

import { FOIL_VARIANTS, getCardCnName } from '../cards-config.js';
import { ACHIEVEMENTS, GAME_CONFIG } from '../config/game-config.js';
import { getFortuneTierMeta } from '../config/fortunes.js';
import { DEFAULT_PACK_ID, getAllPacks, getPackById } from '../packs-registry.js';
import {
  compactCopiesByCategory,
  createCardCopy,
  evaluateCardAppraisal,
  MAX_COPIES_PER_CARD,
  normalizeCardCopy,
  sortCopiesByRarityScore,
} from './card-grading.js';
import { todayKey } from './date-utils.js';

export const PROFILE_VERSION = 7;
const LOCAL_PREFIX = 'prism-profile-v3:'; // 保持同一本地存储前缀以无缝继承旧版存档
const LEGACY_V2_KEY = 'prism-archive-v2';
const LEGACY_V1_KEY = 'prism-frieren-binder-v1';

export function createEmptyProfile() {
  return {
    version: PROFILE_VERSION,
    updatedAt: 0,
    syncRev: 0,
    adminSavedAt: 0,
    adminRev: 0,
    activePackId: DEFAULT_PACK_ID,
    tickets: 0,
    stardust: 0,
    welcomeGranted: false,
    giftLetterSeen: false,
    _dustMigrated: true,
    favoriteCard: null, // { packId, cardId } | null
    showcaseCards: [], // [{ packId, cardId, copyId }]，最多 3 张镇馆展品
    wishes: {}, // { [packId]: cardId }
    fortuneHistory: [], // [{ date, tier, seal, text, todo }]
    buffs: { luck: 0, regret: 0, wish: 0, selector: 0, god: 0, boxExpand: 0 },
    packBoxUnlocked: false,
    packBoxes: {}, // { [ipId]: { slots: 2..5 } } 各 IP 独立卡盒槽位容量
    unlocks: {
      shake: false, // 老板提示后解锁：摇包听声验包 + 听声鉴卡玩法
      shakeParticles: false, // 达成成就奖励后解锁：摇包粒子光效提示
      grading: false, // 渐进解锁：品相评级 2.0 / 养护 / 鉴卡海报
      socialHub: false, // 渐进解锁：镇馆展柜 / 藏友展馆 / 趣味榜单
      guidedFeatures: [], // 已展示过新功能聚焦引导动画的模块 key
    },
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
      soundChallengeDate: null, // 听声鉴卡当日日期
      soundChallengeCount: 0, // 今日已挑战次数（上限 3）
      careDate: null, // 今日品相养护日期
      careCount: 0, // 今日品相养护次数（上限 3）
      masterCareWeek: null, // 店老板 Lv.3+ 本周免费大师精修 ISO 周标识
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
      soundQuizPlayed: 0,
      soundQuizCorrect: 0,
      soundQuizStreak: 0,
      soundQuizMaxStreak: 0,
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
      shopkeeperStrikes: 0,
      shopkeeperReopens: 0,
      boxExpansions: 0,
      sssCards: 0,
      blackGoldCards: 0,
      relicOrLuckyCards: 0,
      tradeUps: 0,
      cardPolishes: 0,
      cardsDismantled: 0,
      targetedCrafts: 0,
      socialInteractions: 0,
    },
    shopkeeper: {
      day3GiftClaimed: false,
      lastGreetDate: null,
      lastMoodGiftDate: null,
      lastSecretDate: null,
      closedDate: null,
      reopenedDate: null,
      reopenCount: 0,
      strikeCount: 0,
      affinity: 0,
      pullDays: 0,
      lastPullDayDate: null,
      shareDays: 0,
      lastShareDayDate: null,
      totalChats: 0,
      dailyGiftCount: 0,
      claimedPullDayMilestones: [],
      todayIntel: null,
      daily: null,
      dryStreak: 0,
      lastPull: null,
      todayFriendRef: null,
      recentLineIds: [],
    },
    festivalKeys: [],
    revealedHints: [],
    consumedCopyIds: [], // 已分解或合成消耗的副本短 ID 滚动墓碑（防多设备同步复活）
    achievements: {},
    claimedAchievements: {},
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
    unlocks: {
      shake: Boolean(raw.unlocks?.shake),
      shakeParticles: Boolean(raw.unlocks?.shakeParticles),
      grading: Boolean(raw.unlocks?.grading),
      socialHub: Boolean(raw.unlocks?.socialHub),
      guidedFeatures: Array.isArray(raw.unlocks?.guidedFeatures)
        ? [...new Set(raw.unlocks.guidedFeatures.filter(Boolean))]
        : [],
    },
    daily: {
      ...base.daily,
      ...(raw.daily || {}),
      soundChallengeCount: Math.max(0, Number(raw.daily?.soundChallengeCount) || 0),
      careDate: raw.daily?.careDate || null,
      careCount: Math.max(0, Number(raw.daily?.careCount) || 0),
      masterCareWeek: raw.daily?.masterCareWeek || null,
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
    shopkeeper: {
      ...base.shopkeeper,
      ...(raw.shopkeeper && typeof raw.shopkeeper === 'object' ? raw.shopkeeper : {}),
      day3GiftClaimed: Boolean(raw.shopkeeper?.day3GiftClaimed),
      reopenCount: Math.max(0, Number(raw.shopkeeper?.reopenCount) || 0),
      strikeCount: Math.max(0, Number(raw.shopkeeper?.strikeCount) || 0),
      affinity: Math.max(0, Math.round(Number(raw.shopkeeper?.affinity) || 0)),
      pullDays: Math.max(0, Math.round(Number(raw.shopkeeper?.pullDays) || 0)),
      lastPullDayDate: raw.shopkeeper?.lastPullDayDate || null,
      shareDays: Math.max(0, Math.round(Number(raw.shopkeeper?.shareDays) || 0)),
      lastShareDayDate: raw.shopkeeper?.lastShareDayDate || null,
      totalChats: Math.max(0, Math.round(Number(raw.shopkeeper?.totalChats) || 0)),
      dailyGiftCount: Math.max(0, Math.round(Number(raw.shopkeeper?.dailyGiftCount) || 0)),
      claimedPullDayMilestones: Array.isArray(raw.shopkeeper?.claimedPullDayMilestones)
        ? [...new Set(raw.shopkeeper.claimedPullDayMilestones.map((n) => Number(n)).filter((n) => n > 0))]
        : [],
      todayIntel: raw.shopkeeper?.todayIntel && typeof raw.shopkeeper.todayIntel === 'object' ? raw.shopkeeper.todayIntel : null,
      daily: raw.shopkeeper?.daily && typeof raw.shopkeeper.daily === 'object' ? { ...raw.shopkeeper.daily } : null,
      dryStreak: Math.max(0, Number(raw.shopkeeper?.dryStreak) || 0),
      recentLineIds: Array.isArray(raw.shopkeeper?.recentLineIds)
        ? raw.shopkeeper.recentLineIds.filter(Boolean).slice(0, 18)
        : [],
    },
    festivalKeys: Array.isArray(raw.festivalKeys) ? [...new Set(raw.festivalKeys.filter(Boolean))] : [],
    revealedHints: Array.isArray(raw.revealedHints) ? [...new Set(raw.revealedHints.filter(Boolean))] : [],
    consumedCopyIds: Array.isArray(raw.consumedCopyIds)
      ? [...new Set(raw.consumedCopyIds.filter((x) => typeof x === 'string' && x.length > 0))].slice(0, 160)
      : [],
    achievements: { ...(raw.achievements || {}) },
    claimedAchievements:
      raw.claimedAchievements && typeof raw.claimedAchievements === 'object'
        ? { ...raw.claimedAchievements }
        : { ...(raw.achievements || {}) },
    wishes: raw.wishes && typeof raw.wishes === 'object' ? { ...raw.wishes } : {},
    favoriteCard:
      raw.favoriteCard && raw.favoriteCard.packId && raw.favoriteCard.cardId
        ? { packId: raw.favoriteCard.packId, cardId: raw.favoriteCard.cardId }
        : null,
    showcaseCards: Array.isArray(raw.showcaseCards)
      ? raw.showcaseCards
          .filter((x) => x && x.packId && x.cardId)
          .map((x) => ({
            packId: String(x.packId),
            cardId: String(x.cardId),
            ...(x.copyId ? { copyId: String(x.copyId) } : {}),
          }))
          .slice(0, 3)
      : [],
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
  p.syncRev = Math.max(0, Number(raw.syncRev) || 0);
  p.adminSavedAt = Math.max(0, Number(raw.adminSavedAt) || 0);
  p.adminRev = Math.max(0, Number(raw.adminRev) || 0);
  p.activePackId = getPackById(raw.activePackId || DEFAULT_PACK_ID).id;
  p.tickets = Math.max(0, Number(raw.tickets) || 0);
  p.stardust = Math.max(0, Number(raw.stardust) || 0);
  p.giftLetterSeen = Boolean(raw.giftLetterSeen);

  // 旧档首次升级：先在副本归一化前按旧重复卡计数补发初始星尘，防止重复发放
  if (!raw._dustMigrated) {
    const retro = computeRetroactiveStardust(raw.packs);
    if (retro > 0 && p.stardust === 0) {
      p.stardust += retro;
      p.stats.stardustEarned = Math.max(p.stats.stardustEarned || 0, retro);
    }
    p._dustMigrated = true;
  }

  const consumedSet = new Set(p.consumedCopyIds);
  for (const [id, st] of Object.entries(raw.packs || {})) {
    p.packs[id] = normalizePackState(st, id, p.favoriteCard, consumedSet);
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

  return p;
}

function hashCardKey(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function normalizeFoilLabels(rawFoils, copies = []) {
  const validLabels = new Set();
  for (const item of Array.isArray(rawFoils) ? rawFoils : []) {
    if (!item || item === 'standard') continue;
    if (item === 'prism' || String(item).includes('棱镜')) {
      const v = FOIL_VARIANTS.find((f) => f.key === 'prism');
      if (v) validLabels.add(v.label);
    } else if (item === 'reverse' || String(item).includes('逆闪')) {
      const v = FOIL_VARIANTS.find((f) => f.key === 'reverse');
      if (v) validLabels.add(v.label);
    }
  }
  for (const c of copies) {
    if (c?.f === 2) {
      const v = FOIL_VARIANTS.find((f) => f.key === 'prism');
      if (v) validLabels.add(v.label);
    } else if (c?.f === 1) {
      const v = FOIL_VARIANTS.find((f) => f.key === 'reverse');
      if (v) validLabels.add(v.label);
    }
  }
  return [...validLabels];
}

export function normalizeOwnedCardRecord(
  cardId,
  rawRec,
  def,
  { isFavorite = false, consumedSet = null } = {}
) {
  const recObj = rawRec && typeof rawRec === 'object' ? rawRec : { count: 1, foils: [] };
  const preFoils = normalizeFoilLabels(recObj.foils, []);
  let copies = [];

  if (Array.isArray(recObj.copies) && recObj.copies.length > 0) {
    const byId = new Map();
    for (const rawCopy of recObj.copies) {
      if (!rawCopy || typeof rawCopy !== 'object') continue;
      const norm = normalizeCardCopy(rawCopy);
      byId.set(norm.i, norm);
    }
    const allValid = [...byId.values()];
    const unconsumed = consumedSet
      ? allValid.filter((c) => !consumedSet.has(c.i))
      : allValid;
    // 孤本保护：即便同步墓碑过滤后为空，已点亮图鉴卡也至少保留最优 1 张副本
    copies =
      unconsumed.length > 0
        ? unconsumed
        : allValid.length > 0
          ? [sortCopiesByRarityScore(def || 'common', allValid)[0]]
          : [];
  }

  // 旧档无损温柔迁移：若尚无实体副本，确定性生成 1 张崭新出厂（2.20%~7.39%）纪念主卡，本命守护卡保底 1.60%~2.79% SS 金标
  if (copies.length === 0) {
    const h = hashCardKey(cardId);
    const legacyWear = isFavorite ? 160 + (h % 120) : 220 + (h % 520);
    const legacyFoilCode = preFoils.some((x) => x.includes('棱镜'))
      ? 2
      : preFoils.some((x) => x.includes('逆闪'))
        ? 1
        : 0;
    // 选取居中度较高的确定性种子，确保老玩家藏品初始品相温润体面
    const legacySeed = ((h >>> 8) & 0x3fff) | 0x0100;
    copies = [
      createCardCopy({
        id: `lg_${(h % 1679616).toString(36)}`,
        wearBps: legacyWear,
        seed: legacySeed,
        foilCode: legacyFoilCode,
        locked: isFavorite ? true : null,
      }),
    ];
  }

  const sorted = compactCopiesByCategory(def || 'common', copies);
  const foils = normalizeFoilLabels(recObj.foils, sorted);
  const out = {
    count: Math.max(sorted.length, Number(recObj.count) || 1),
    foils,
    copies: sorted,
  };
  if (recObj.primaryId && sorted.some((c) => c.i === recObj.primaryId)) {
    out.primaryId = recObj.primaryId;
  }
  return out;
}

function normalizePackState(st, packId = DEFAULT_PACK_ID, favoriteCard = null, consumedSet = null) {
  const s = createEmptyPackState();
  if (!st || typeof st !== 'object') return s;
  s.packsOpened = Number(st.packsOpened) || 0;
  const packDef = getPackById(packId);
  const cardById = new Map((packDef?.cards || []).map((c) => [c.id, c]));
  const rawOwned = st.owned && typeof st.owned === 'object' ? st.owned : {};
  s.owned = {};
  for (const [cardId, rawRec] of Object.entries(rawOwned)) {
    if (!rawRec) continue;
    const isFav = Boolean(favoriteCard && favoriteCard.packId === packId && favoriteCard.cardId === cardId);
    s.owned[cardId] = normalizeOwnedCardRecord(cardId, rawRec, cardById.get(cardId), {
      isFavorite: isFav,
      consumedSet,
    });
  }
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
  for (const [k, v] of Object.entries(older.claimedAchievements || {})) {
    if (!out.claimedAchievements[k]) out.claimedAchievements[k] = v;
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
  out.unlocks = {
    shake: Boolean(older.unlocks?.shake || newer.unlocks?.shake),
    shakeParticles: Boolean(older.unlocks?.shakeParticles || newer.unlocks?.shakeParticles),
    grading: Boolean(older.unlocks?.grading || newer.unlocks?.grading),
    socialHub: Boolean(older.unlocks?.socialHub || newer.unlocks?.socialHub),
    guidedFeatures: [
      ...new Set([...(older.unlocks?.guidedFeatures || []), ...(newer.unlocks?.guidedFeatures || [])]),
    ],
  };
  if ((!Array.isArray(out.showcaseCards) || out.showcaseCards.length === 0) && Array.isArray(older.showcaseCards) && older.showcaseCards.length > 0) {
    out.showcaseCards = older.showcaseCards.slice(0, 3);
  }
  if (newer.daily?.soundChallengeDate && newer.daily.soundChallengeDate === older.daily?.soundChallengeDate) {
    out.daily.soundChallengeDate = newer.daily.soundChallengeDate;
    out.daily.soundChallengeCount = Math.max(
      Number(newer.daily.soundChallengeCount) || 0,
      Number(older.daily?.soundChallengeCount) || 0
    );
  } else if ((older.daily?.soundChallengeDate || '') > (newer.daily?.soundChallengeDate || '')) {
    out.daily.soundChallengeDate = older.daily.soundChallengeDate;
    out.daily.soundChallengeCount = Math.max(0, Number(older.daily?.soundChallengeCount) || 0);
  }
  if (newer.daily?.careDate && newer.daily.careDate === older.daily?.careDate) {
    out.daily.careDate = newer.daily.careDate;
    out.daily.careCount = Math.max(
      Number(newer.daily.careCount) || 0,
      Number(older.daily?.careCount) || 0
    );
  } else if ((older.daily?.careDate || '') > (newer.daily?.careDate || '')) {
    out.daily.careDate = older.daily.careDate;
    out.daily.careCount = Math.max(0, Number(older.daily?.careCount) || 0);
  }
  const mWeekA = newer.daily?.masterCareWeek || '';
  const mWeekB = older.daily?.masterCareWeek || '';
  out.daily.masterCareWeek = mWeekA >= mWeekB ? mWeekA || null : mWeekB || null;
  const allBoxIps = new Set([
    ...Object.keys(older.packBoxes || {}),
    ...Object.keys(newer.packBoxes || {}),
  ]);
  for (const ipId of allBoxIps) {
    const sA = Number(older.packBoxes?.[ipId]?.slots) || (GAME_CONFIG.packBox?.initialSlots || 2);
    const sB = Number(newer.packBoxes?.[ipId]?.slots) || (GAME_CONFIG.packBox?.initialSlots || 2);
    out.packBoxes[ipId] = { slots: Math.max(sA, sB) };
  }

  // 合并卡牌店老板互动状态（避免重复领第 3 天见面礼或丢好感度/打烊记录）
  const skNew = newer.shopkeeper || {};
  const skOld = older.shopkeeper || {};
  const dailyNew = skNew.daily && typeof skNew.daily === 'object' ? skNew.daily : null;
  const dailyOld = skOld.daily && typeof skOld.daily === 'object' ? skOld.daily : null;
  let mergedDaily = dailyNew || dailyOld || null;
  if (dailyNew && dailyOld && dailyNew.date && dailyNew.date === dailyOld.date) {
    mergedDaily = {
      date: dailyNew.date,
      earned: Math.min(24, Math.max(Number(dailyNew.earned) || 0, Number(dailyOld.earned) || 0)),
      greeted: Boolean(dailyNew.greeted || dailyOld.greeted),
      pulled: Boolean(dailyNew.pulled || dailyOld.pulled),
      chatCount: Math.max(Number(dailyNew.chatCount) || 0, Number(dailyOld.chatCount) || 0),
      shared: Boolean(dailyNew.shared || dailyOld.shared),
      receivedFriend: Boolean(dailyNew.receivedFriend || dailyOld.receivedFriend),
      intelUsed: Boolean(dailyNew.intelUsed || dailyOld.intelUsed),
      dailyGiftClaimed: Boolean(dailyNew.dailyGiftClaimed || dailyOld.dailyGiftClaimed),
      reopened: Boolean(dailyNew.reopened || dailyOld.reopened),
    };
  } else if (dailyNew && dailyOld && dailyOld.date > (dailyNew.date || '')) {
    mergedDaily = dailyOld;
  }

  out.shopkeeper = {
    ...out.shopkeeper,
    day3GiftClaimed: Boolean(skNew.day3GiftClaimed || skOld.day3GiftClaimed),
    lastGreetDate: [skNew.lastGreetDate, skOld.lastGreetDate].filter(Boolean).sort().pop() || null,
    lastMoodGiftDate: [skNew.lastMoodGiftDate, skOld.lastMoodGiftDate].filter(Boolean).sort().pop() || null,
    lastSecretDate: [skNew.lastSecretDate, skOld.lastSecretDate].filter(Boolean).sort().pop() || null,
    closedDate: skNew.closedDate || (skNew.reopenedDate === skOld.closedDate ? null : skOld.closedDate) || null,
    reopenedDate: [skNew.reopenedDate, skOld.reopenedDate].filter(Boolean).sort().pop() || null,
    reopenCount: Math.max(Number(skNew.reopenCount) || 0, Number(skOld.reopenCount) || 0),
    strikeCount: Math.max(Number(skNew.strikeCount) || 0, Number(skOld.strikeCount) || 0),
    affinity: Math.max(Number(skNew.affinity) || 0, Number(skOld.affinity) || 0),
    pullDays: Math.max(Number(skNew.pullDays) || 0, Number(skOld.pullDays) || 0),
    lastPullDayDate: [skNew.lastPullDayDate, skOld.lastPullDayDate].filter(Boolean).sort().pop() || null,
    shareDays: Math.max(Number(skNew.shareDays) || 0, Number(skOld.shareDays) || 0),
    lastShareDayDate: [skNew.lastShareDayDate, skOld.lastShareDayDate].filter(Boolean).sort().pop() || null,
    totalChats: Math.max(Number(skNew.totalChats) || 0, Number(skOld.totalChats) || 0),
    dailyGiftCount: Math.max(Number(skNew.dailyGiftCount) || 0, Number(skOld.dailyGiftCount) || 0),
    claimedPullDayMilestones: [
      ...new Set([
        ...(Array.isArray(skNew.claimedPullDayMilestones) ? skNew.claimedPullDayMilestones : []),
        ...(Array.isArray(skOld.claimedPullDayMilestones) ? skOld.claimedPullDayMilestones : []),
      ]),
    ],
    todayIntel: skNew.todayIntel || skOld.todayIntel || null,
    daily: mergedDaily,
    dryStreak: Number(skNew.dryStreak) || 0,
    lastPull: skNew.lastPull || skOld.lastPull || null,
    todayFriendRef: skNew.todayFriendRef || skOld.todayFriendRef || null,
    recentLineIds: [...new Set([...(skNew.recentLineIds || []), ...(skOld.recentLineIds || [])])].slice(0, 18),
  };

  out.consumedCopyIds = [
    ...new Set([...(newer.consumedCopyIds || []), ...(older.consumedCopyIds || [])]),
  ].slice(0, 160);
  const consumedSet = new Set(out.consumedCopyIds);

  for (const [packId, st] of Object.entries(older.packs)) {
    const target = getPackState(out, packId);
    const packDef = getPackById(packId);
    const cardById = new Map((packDef?.cards || []).map((c) => [c.id, c]));
    target.packsOpened = Math.max(target.packsOpened, st.packsOpened);
    for (const [cardId, rec] of Object.entries(st.owned)) {
      const def = cardById.get(cardId);
      const cur = target.owned[cardId];
      if (!cur) {
        target.owned[cardId] = normalizeOwnedCardRecord(cardId, rec, def, {
          isFavorite: Boolean(out.favoriteCard?.packId === packId && out.favoriteCard?.cardId === cardId),
          consumedSet,
        });
      } else {
        const mergedById = new Map();
        for (const c of [...(cur.copies || []), ...(rec.copies || [])]) {
          if (!c?.i) continue;
          const prev = mergedById.get(c.i);
          if (!prev) {
            mergedById.set(c.i, { ...c });
          } else {
            // 同一副本若在一端被擦卡/养护，取更低磨损度（除非遗物）
            const bestW = prev.w >= 9800 || c.w >= 9800 ? Math.max(prev.w, c.w) : Math.min(prev.w, c.w);
            mergedById.set(c.i, {
              ...prev,
              w: bestW,
              f: Math.max(prev.f || 0, c.f || 0),
              ...(prev.l || c.l ? { l: 1 } : {}),
            });
          }
        }
        const allMerged = [...mergedById.values()];
        const unconsumed = allMerged.filter((c) => !consumedSet.has(c.i));
        const finalCopies = compactCopiesByCategory(
          def || 'common',
          unconsumed.length > 0 ? unconsumed : allMerged.slice(0, 1)
        );
        cur.copies = finalCopies;
        cur.foils = normalizeFoilLabels([...(cur.foils || []), ...(rec.foils || [])], finalCopies);
        cur.count = Math.max(cur.count, rec.count, finalCopies.length);
        if (!cur.primaryId && rec.primaryId && finalCopies.some((c) => c.i === rec.primaryId)) {
          cur.primaryId = rec.primaryId;
        }
      }
    }
  }

  out.syncRev = Math.max(A.syncRev || 0, B.syncRev || 0);
  out.adminSavedAt = Math.max(A.adminSavedAt || 0, B.adminSavedAt || 0);
  out.adminRev = Math.max(A.adminRev || 0, B.adminRev || 0);
  out.updatedAt = Math.max(A.updatedAt || 0, B.updatedAt || 0, Date.now());
  return out;
}

export function isProfileEmpty(profile) {
  if (!profile) return true;
  if ((profile.stats?.packsOpened || 0) > 0) return false;
  return !Object.values(profile.packs || {}).some((st) => Object.keys(st.owned || {}).length > 0);
}

/**
 * 构建默认测试账号（admin / 112233）的全功能解锁测试档案
 * - 全部卡盒、摇包听声、摇包粒子光效、听声鉴卡、全系列图鉴精选卡与异画闪膜一步就绪
 * - 预置 0.05% SSS 神迹孤品、99.20% SP 千年遗物、8.88% 靓号磨损及各阶级充足多余副本，方便立即测试 5合1升阶 / 2合1精修 / 一键分解 / 定向锻造
 */
export function createAdminFullUnlockProfile() {
  const today = todayKey();
  const p = createEmptyProfile();
  const now = Date.now();
  p.updatedAt = now;
  p.welcomeGranted = true;
  p.giftLetterSeen = true;
  p.tickets = 30;
  p.stardust = 1280;
  p.buffs = { luck: 5, regret: 5, wish: 5, selector: 3, god: 3, boxExpand: 3 };
  p.packBoxUnlocked = true;
  p.packBoxes = {
    frieren: { slots: 5 },
    jjk: { slots: 4 },
    kny: { slots: 4 },
  };
  p.unlocks = {
    shake: true,
    shakeParticles: true,
    grading: true,
    socialHub: true,
    guidedFeatures: ['packBox', 'shake', 'soundChallenge', 'shakeParticles', 'grading', 'socialHub'],
  };
  p.daily = {
    ...p.daily,
    lastLoginDate: today,
    loginStreak: 15,
    lastSupplyDate: today,
    soundChallengeDate: today,
    soundChallengeCount: 0,
    todayBuffs: [
      { buff: 'luck', amount: 1, source: '管理员每日开运祝福', date: today, obtainedAt: now - 30000 },
      { buff: 'regret', amount: 1, source: '测试库存就绪', date: today, obtainedAt: now - 15000 },
    ],
  };
  p.stats = {
    ...p.stats,
    loginDays: 15,
    maxLoginStreak: 15,
    nfcDays: 5,
    packsOpened: 28,
    cardsFlipped: 140,
    holoHits: 14,
    ultraHits: 8,
    highHits: 12,
    secretHits: 4,
    liveHits: 3,
    foilHits: 12,
    prismHits: 6,
    godPacks: 1,
    stardustEarned: 1600,
    shakeCount: 18,
    soundQuizPlayed: 3,
    soundQuizCorrect: 3,
    soundQuizStreak: 3,
    soundQuizMaxStreak: 3,
    shopkeeperNags: 2,
    boxExpansions: 2,
    sssCards: 3,
    blackGoldCards: 1,
    relicOrLuckyCards: 3,
  };

  let favCard = null;
  let showcaseTopCardCn = '';
  let specialIdx = 0;
  const seededShowcase = [];

  for (const pack of getAllPacks()) {
    const st = getPackState(p, pack.id);
    st.packsOpened = 9;
    st.pity = { soft: 3, hard: 11 };
    for (const c of pack.cards) {
      const h = hashCardKey(`${pack.id}:${c.id}`);
      const hTag = h.toString(36);
      if (c.rarity === 'live' || c.rarity === 'secret' || c.rarity === 'ultra' || c.rarity === 'holo') {
        let copies;
        if (!favCard && (c.rarity === 'live' || c.rarity === 'secret')) {
          favCard = { packId: pack.id, cardId: c.id };
          showcaseTopCardCn = getCardCnName(c);
          // 镇馆本命卡：一次集齐全部五档品相（无瑕 10★ / 崭新 9 / 轻痕 7 / 战痕 5 / 遗物 R10），方便在 3D 展台直接切换对比五档光学质感
          copies = [
            createCardCopy({ id: `ad_${hTag}_pristine`, wearBps: 5, seed: 2, foilCode: 2, locked: true }),
            createCardCopy({ id: `ad_${hTag}_mint`, wearBps: 260, seed: 1024, foilCode: 2, locked: false }),
            createCardCopy({ id: `ad_${hTag}_light`, wearBps: 1580, seed: 2048, foilCode: 1, locked: false }),
            createCardCopy({ id: `ad_${hTag}_worn`, wearBps: 5240, seed: 4096, foilCode: 1, locked: false }),
            createCardCopy({ id: `ad_${hTag}_relic`, wearBps: 9935, seed: 7777, foilCode: 2, locked: true }),
          ];
          seededShowcase.push({ packId: pack.id, cardId: c.id, copyId: `ad_${hTag}_pristine` });
        } else if (specialIdx === 0 && c.rarity === 'secret') {
          specialIdx++;
          // 0.48% 10 璀璨金标 + 8.88% 翡翠靓号
          copies = [
            createCardCopy({ id: `ad_${hTag}_1`, wearBps: 48, seed: 18, foilCode: 2, locked: true }),
            createCardCopy({ id: `ad_${hTag}_2`, wearBps: 888, seed: 412, foilCode: 1, locked: true }),
            createCardCopy({ id: `ad_${hTag}_3`, wearBps: 240, seed: 920, foilCode: 1, locked: false }),
          ];
          seededShowcase.push({ packId: pack.id, cardId: c.id, copyId: `ad_${hTag}_1` });
        } else if (specialIdx === 1 && c.rarity === 'ultra') {
          specialIdx++;
          // 99.20% R10 千年遗物 + 5.20% 靓号崭新
          copies = [
            createCardCopy({ id: `ad_${hTag}_1`, wearBps: 9920, seed: 333, foilCode: 1, locked: true }),
            createCardCopy({ id: `ad_${hTag}_2`, wearBps: 520, seed: 880, foilCode: 0, locked: false }),
          ];
          seededShowcase.push({ packId: pack.id, cardId: c.id, copyId: `ad_${hTag}_1` });
        } else {
          // 其余高罕卡各配 1~2 档不同品相（便于体验日常养护与大师精修）
          const w1 = 140 + (h % 480);
          const w2 = 1050 + ((h >>> 5) % 1600);
          copies = [
            createCardCopy({ id: `ad_${hTag}_1`, wearBps: w1, seed: h & 0x1fff, foilCode: (h % 2) + 1, locked: false }),
            createCardCopy({ id: `ad_${hTag}_2`, wearBps: w2, seed: (h >>> 4) & 0xffff, foilCode: h % 2, locked: false }),
          ];
        }
        st.owned[c.id] = normalizeOwnedCardRecord(c.id, {
          count: copies.length,
          foils: ['逆闪异画', '棱镜星尘'],
          copies,
        }, c);
      } else if (Object.keys(st.owned).length < Math.min(18, pack.cards.length - 4)) {
        const wBest = 120 + (h % 360);
        const wSpare1 = 1100 + ((h >>> 3) % 1500);
        const wSpare2 = 3600 + ((h >>> 7) % 3200);
        const copies = [
          createCardCopy({ id: `ad_${hTag}_1`, wearBps: wBest, seed: h & 0x2fff, foilCode: h % 3 === 0 ? 1 : 0, locked: false }),
          createCardCopy({ id: `ad_${hTag}_2`, wearBps: wSpare1, seed: (h >>> 5) & 0xffff, foilCode: 0, locked: false }),
          ...(h % 2 === 0
            ? [createCardCopy({ id: `ad_${hTag}_3`, wearBps: wSpare2, seed: (h >>> 9) & 0xffff, foilCode: 0, locked: false })]
            : []),
        ];
        st.owned[c.id] = normalizeOwnedCardRecord(c.id, {
          count: copies.length,
          foils: [],
          copies,
        }, c);
      }
    }
  }
  p.favoriteCard = favCard;
  p.showcaseCards = seededShowcase.slice(0, 3);
  let totalUnique = 0;
  let explored = 0;
  let completed = 0;
  let sssCount = 0;
  let blackGoldCount = 0;
  let relicOrLuckyCount = 0;
  for (const pack of getAllPacks()) {
    const ownedMap = p.packs[pack.id]?.owned || {};
    const ownedIds = Object.keys(ownedMap);
    totalUnique += ownedIds.length;
    if (ownedIds.length > 0) explored += 1;
    if (pack.cards.length > 0 && pack.cards.every((c) => ownedIds.includes(c.id))) {
      completed += 1;
    }
    for (const c of pack.cards) {
      const rec = ownedMap[c.id];
      if (!rec?.copies) continue;
      for (const cp of rec.copies) {
        const app = evaluateCardAppraisal(c, cp);
        if (app.isGoldOrBetter) sssCount += 1;
        if (app.isBlackGold) blackGoldCount += 1;
        if (app.isRelic || app.isLuckyWear) relicOrLuckyCount += 1;
      }
    }
  }
  p.stats.totalUniqueCards = totalUnique;
  p.stats.packsExplored = explored;
  p.stats.completedSets = completed;
  p.stats.hasFavorite = favCard ? 1 : 0;
  p.stats.sssCards = Math.max(p.stats.sssCards || 0, sssCount);
  p.stats.blackGoldCards = Math.max(p.stats.blackGoldCards || 0, blackGoldCount);
  p.stats.relicOrLuckyCards = Math.max(p.stats.relicOrLuckyCards || 0, relicOrLuckyCount);

  p.shopkeeper = {
    ...p.shopkeeper,
    day3GiftClaimed: true,
    lastGreetDate: today,
    lastMoodGiftDate: null,
    lastSecretDate: null,
    affinity: 860,
    pullDays: 38,
    lastPullDayDate: null,
    shareDays: 14,
    lastShareDayDate: null,
    totalChats: 64,
    dailyGiftCount: 18,
    claimedPullDayMilestones: [7, 15, 30],
    todayIntel: null,
    daily: {
      date: today,
      earned: 4,
      greeted: true,
      pulled: false,
      chatCount: 0,
      shared: false,
      receivedFriend: false,
      intelUsed: false,
      dailyGiftClaimed: false,
      reopened: false,
    },
    dryStreak: 0,
    lastPull: {
      date: today,
      packId: p.activePackId,
      packName: '芙莉莲 · 旅途典藏',
      topRarity: 'live',
      topRank: 6,
      topCardCn: showcaseTopCardCn || '葬送的芙莉莲',
      isGod: false,
      isDoubleHigh: true,
    },
  };
  for (const ach of ACHIEVEMENTS) {
    const val = Number(p.stats[ach.stat]) || 0;
    if (val >= ach.goal) {
      p.achievements[ach.id] = now - 86400000;
      p.claimedAchievements[ach.id] = now - 86400000;
    }
  }
  p.achievements['shake-10'] = now - 86400000;
  p.claimedAchievements['shake-10'] = now - 86400000;
  p.achievements['sound-quiz-3'] = now - 43200000;
  p.claimedAchievements['sound-quiz-3'] = now - 43200000;
  // 预留 2 项已达成成就为「待手动领取」，方便测试红点提醒与手动领奖流程
  delete p.claimedAchievements['packs-10'];
  delete p.claimedAchievements['live-1'];
  return normalizeProfile(p);
}
