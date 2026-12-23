/**
 * 轻松养成与情绪价值核心规则引擎：
 * - 每日登录连签 + 每日 1 包自动补给（可囤积至上限 20 包）
 * - 每日首次 NFC 碰一碰随机奖励 & 首次触碰专属赠礼纪念信笺
 * - 重复卡自动凝结「星尘」+ 星尘工坊兑换 + 3D 展台异画闪膜永久升华
 * - 典藏册「心愿单定轨（60% 定向 UP）」+ 3D 展台「本命守护卡」时段陪伴寄语
 * - 24 支鎏金命运签票手札 & 5 阶藏家头衔晋升 & 60 项隐藏探索式惊喜成就
 */

import { FOIL_VARIANTS, RARITY_META } from '../cards-config.js';
import {
  ACHIEVEMENTS,
  BUFF_META,
  getAchievementHint,
  COLLECTOR_RANKS,
  COMPANION_LINES,
  GAME_CONFIG,
} from '../config/game-config.js';
import { selectFortuneForPackRoll } from '../config/fortunes.js';
import { getAllPacks, getPackById } from '../packs-registry.js';
import { pickOne } from '../physics.js';
import { currentLocalHour, daysBetween, detectFestivalToday, todayKey, weekKey } from './date-utils.js';
import { getPackState } from './profile.js';
import { getPackTopRarity } from '../gacha.js';

/** 解析当前 URL 是否来自实体 NFC 贴纸触碰 */
export function detectAndConsumeNfcUrl() {
  try {
    const url = new URL(window.location.href);
    const sp = url.searchParams;
    const hasNfcParam =
      sp.get('src') === 'nfc' ||
      sp.get('from') === 'nfc' ||
      sp.get('nfc') === '1' ||
      sp.has('gift');

    if (!hasNfcParam) return { isNfc: false, giftTag: null, packParam: null };

    const keyList = GAME_CONFIG.nfc.tagKeys || [];
    const providedKey = sp.get('k') || sp.get('key') || '';
    if (keyList.length > 0 && !keyList.includes(providedKey)) {
      return { isNfc: false, giftTag: null, packParam: null };
    }

    const giftTag = sp.get('gift') || null;
    const packParam = sp.get('pack') || null;

    for (const k of ['src', 'from', 'nfc', 'k', 'key', 'gift', 'pack']) {
      sp.delete(k);
    }
    const cleanSearch = sp.toString();
    const cleanUrl = url.pathname + (cleanSearch ? `?${cleanSearch}` : '') + url.hash;
    window.history.replaceState({}, '', cleanUrl);

    return { isNfc: true, giftTag, packParam };
  } catch {
    return { isNfc: false, giftTag: null, packParam: null };
  }
}

function rollWeightedReward(rewards) {
  const total = rewards.reduce((sum, r) => sum + (r.weight || 1), 0);
  let roll = Math.random() * total;
  for (const item of rewards) {
    roll -= item.weight || 1;
    if (roll <= 0) return item;
  }
  return rewards[rewards.length - 1];
}

function applyReward(profile, reward) {
  if (reward.tickets) {
    profile.tickets = (profile.tickets || 0) + reward.tickets;
  }
  if (reward.type === 'ticket') {
    profile.tickets = (profile.tickets || 0) + reward.amount;
  }
  if (reward.stardust) {
    profile.stardust = (profile.stardust || 0) + reward.stardust;
    profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + reward.stardust;
  }
  if (reward.type === 'stardust') {
    profile.stardust = (profile.stardust || 0) + reward.amount;
    profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + reward.amount;
  }
  const buffKey = reward.type === 'buff' ? reward.buff : reward.buff;
  if (buffKey && BUFF_META[buffKey]) {
    profile.buffs[buffKey] = (profile.buffs[buffKey] || 0) + (reward.amount || 1);
    recordDailyBuffObtained(profile, buffKey, reward.amount || 1, reward.source || '奖励获得');
  }
}

export function formatRewardText(reward) {
  if (!reward) return '';
  if (reward.tickets) return `补充包 +${reward.tickets}`;
  if (reward.type === 'ticket') return `补充包 +${reward.amount}`;
  if (reward.stardust) return `星尘 +${reward.stardust}`;
  if (reward.type === 'stardust') return `星尘 +${reward.amount}`;
  const bKey = reward.buff;
  if (bKey && BUFF_META[bKey]) {
    return `${BUFF_META[bKey].name} ×${reward.amount || 1}`;
  }
  return '';
}

/** 刷新派生统计项（集齐套数、跨系列探索数、总收录独特卡数、本命绑定状态） */
export function refreshDerivedStats(profile) {
  let completed = 0;
  let explored = 0;
  let totalUnique = 0;
  for (const pack of getAllPacks()) {
    const st = profile.packs[pack.id];
    if (!st) continue;
    const ownedIds = Object.keys(st.owned);
    totalUnique += ownedIds.length;
    if (ownedIds.length > 0) explored += 1;
    if (pack.cards.length > 0 && pack.cards.every((c) => ownedIds.includes(c.id))) {
      completed += 1;
    }
  }
  profile.stats.completedSets = Math.max(profile.stats.completedSets || 0, completed);
  profile.stats.packsExplored = Math.max(profile.stats.packsExplored || 0, explored);
  profile.stats.totalUniqueCards = Math.max(profile.stats.totalUniqueCards || 0, totalUnique);
  profile.stats.hasFavorite = Math.max(
    profile.stats.hasFavorite || 0,
    profile.favoriteCard ? 1 : 0
  );
}

/** 检测新解锁成就并自动发放奖励（未解锁前在 UI 完全隐藏，达成即惊喜弹出） */
export function evaluateAchievements(profile) {
  refreshDerivedStats(profile);
  const newlyUnlocked = [];
  const now = Date.now();

  for (const ach of ACHIEVEMENTS) {
    if (profile.achievements[ach.id]) continue;
    const curVal = Number(profile.stats[ach.stat]) || 0;
    if (curVal >= ach.goal) {
      profile.achievements[ach.id] = now;
      if (ach.reward) {
        applyReward(profile, ach.reward, { allowExceedCap: true });
      }
      newlyUnlocked.push(ach);
    }
  }
  if (newlyUnlocked.length > 0) {
    profile.updatedAt = now;
  }
  return newlyUnlocked;
}

/** 记录交互/奇遇行为计数并检测是否触发隐藏成就 */
export function recordActivityStat(profile, statKey, delta = 1) {
  if (!profile?.stats || !statKey) return [];
  profile.stats[statKey] = (Number(profile.stats[statKey]) || 0) + delta;
  profile.updatedAt = Date.now();
  return evaluateAchievements(profile);
}

/** 计算当前藏家积分与 5 阶头衔晋升进度 */
export function getCollectorRankInfo(profile) {
  let totalUniqueCards = 0;
  let totalLiveCards = 0;
  for (const pack of getAllPacks()) {
    const st = profile.packs[pack.id];
    if (!st) continue;
    for (const card of pack.cards) {
      if (st.owned[card.id]) {
        totalUniqueCards += 1;
        if (card.rarity === 'live') totalLiveCards += 1;
      }
    }
  }
  const achCount = Object.keys(profile.achievements || {}).length;
  const score = totalUniqueCards * 2 + achCount * 4 + totalLiveCards * 4;

  let current = COLLECTOR_RANKS[0];
  let next = null;
  for (let i = 0; i < COLLECTOR_RANKS.length; i++) {
    if (score >= COLLECTOR_RANKS[i].minScore) {
      current = COLLECTOR_RANKS[i];
      next = COLLECTOR_RANKS[i + 1] || null;
    }
  }

  let progressPct = 100;
  if (next) {
    const span = Math.max(1, next.minScore - current.minScore);
    progressPct = Math.min(100, Math.round(((score - current.minScore) / span) * 100));
  }

  return {
    current,
    next,
    score,
    progressPct,
    totalUniqueCards,
    achCount,
  };
}

/** 获取本命守护卡与当前时段陪伴寄语 */
export function getCompanionGreeting(profile) {
  if (!profile.favoriteCard) return null;
  const pack = getPackById(profile.favoriteCard.packId);
  const card = pack?.cards.find((c) => c.id === profile.favoriteCard.cardId);
  if (!card) return null;

  const hour = currentLocalHour();
  let bucket = 'evening';
  let periodLabel = '夜幕星语';
  if (hour >= 5 && hour < 12) {
    bucket = 'morning';
    periodLabel = '晨光寄语';
  } else if (hour >= 12 && hour < 18) {
    bucket = 'afternoon';
    periodLabel = '午后小憩';
  }
  const lines = COMPANION_LINES[bucket] || COMPANION_LINES.evening;
  const daySeed = todayKey().split('-').reduce((s, n) => s + Number(n), 0);
  const line = lines[daySeed % lines.length];

  return {
    card,
    pack,
    periodLabel,
    line,
  };
}

/** 每日签到、自动补给（无库存上限）与每日首次 NFC 碰一碰随机奖励结算 */
export function settleDailyAndNfc(profile, { isNfc = false } = {}) {
  const today = todayKey();
  const dailySupply = GAME_CONFIG.tickets.dailySupply;
  const events = {
    welcomeAdded: 0,
    dailyAdded: 0,
    cappedAtMax: false,
    nfcReward: null,
    nfcAlreadyClaimedToday: false,
    shouldOpenGiftLetter: false,
    unlockedAchievements: [],
  };

  let dirty = false;

  if (!profile.welcomeGranted) {
    profile.welcomeGranted = true;
    const add = GAME_CONFIG.tickets.welcomeTickets;
    profile.tickets = (profile.tickets || 0) + add;
    events.welcomeAdded = add;
    dirty = true;
  }

  if (profile.daily.lastLoginDate !== today) {
    const gap = daysBetween(profile.daily.lastLoginDate, today);
    profile.daily.loginStreak = gap === 1 ? (profile.daily.loginStreak || 0) + 1 : 1;
    profile.daily.lastLoginDate = today;
    profile.stats.loginDays = (profile.stats.loginDays || 0) + 1;
    profile.stats.maxLoginStreak = Math.max(
      profile.stats.maxLoginStreak || 0,
      profile.daily.loginStreak
    );
    dirty = true;
  }

  if (profile.daily.lastSupplyDate !== today) {
    const missedDays = profile.daily.lastSupplyDate
      ? Math.max(1, daysBetween(profile.daily.lastSupplyDate, today))
      : 1;
    const rawSupply = GAME_CONFIG.tickets.backfillMissedDays
      ? missedDays * dailySupply
      : dailySupply;
    const before = profile.tickets || 0;
    profile.tickets = before + rawSupply;
    events.dailyAdded = rawSupply;
    events.cappedAtMax = false;
    profile.daily.lastSupplyDate = today;
    // 每日首次登录附赠今日开运 Buff（可自用，也可每周一次分享给好友）
    const rDaily = Math.random();
    const dailyBuffKey = rDaily < 0.72 ? 'luck' : rDaily < 0.94 ? 'regret' : 'selector';
    profile.buffs[dailyBuffKey] = (profile.buffs[dailyBuffKey] || 0) + 1;
    recordDailyBuffObtained(profile, dailyBuffKey, 1, '每日签到开运祝福');
    events.dailyBuffReward = { buff: dailyBuffKey, amount: 1 };
    dirty = true;
  }

  if (isNfc) {
    if (GAME_CONFIG.giftLetter?.enabled && !profile.giftLetterSeen) {
      profile.giftLetterSeen = true;
      events.shouldOpenGiftLetter = true;
      dirty = true;
    }
    if (profile.daily.lastNfcDate !== today) {
      const pool = GAME_CONFIG.nfc.rewards;
      const chosen = rollWeightedReward(pool);
      applyReward(profile, chosen);
      profile.daily.lastNfcDate = today;
      profile.stats.nfcDays = (profile.stats.nfcDays || 0) + 1;
      events.nfcReward = chosen;
      dirty = true;
    } else {
      events.nfcAlreadyClaimedToday = true;
    }
  }

  events.unlockedAchievements = evaluateAchievements(profile);
  if (dirty) {
    profile.updatedAt = Date.now();
  }
  return events;
}

/**
 * 生成拆包前完整原子快照（供「后悔卡」无损回退整包库存、幸运 Buff、星尘、心愿、保底、当日签语与成就）
 * 规则：欧皇全闪包与开发免费包不允许使用后悔卡（防止误毁全高罕包或刷取奇迹掉落）
 */
export function createPrePullSnapshot(
  profile,
  packId,
  { ticketCost = 1, consumedLuck = false, isGodPack = false, freeReroll = false } = {}
) {
  const st = getPackState(profile, packId);
  return {
    packId,
    ticketCost,
    consumedLuck: Boolean(consumedLuck),
    isGodPack: Boolean(isGodPack),
    freeReroll: Boolean(freeReroll),
    ticketsBefore: profile.tickets || 0,
    stardustBefore: profile.stardust || 0,
    buffsJson: JSON.stringify(profile.buffs || {}),
    wishesJson: JSON.stringify(profile.wishes || {}),
    packStateJson: JSON.stringify(st),
    statsJson: JSON.stringify(profile.stats || {}),
    dailyJson: JSON.stringify(profile.daily || {}),
    fortuneHistoryJson: JSON.stringify(profile.fortuneHistory || []),
    festivalKeysJson: JSON.stringify(profile.festivalKeys || []),
    achievementsJson: JSON.stringify(profile.achievements || {}),
  };
}

export function consumeRegretAndRollback(profile, snapshot) {
  if (!snapshot) return { ok: false, reason: '当前没有可回退的抽卡记录' };
  if (snapshot.isGodPack) {
    return { ok: false, reason: '欧皇全闪包已保底五张全高罕，不可使用后悔卡回退' };
  }
  if (snapshot.freeReroll) {
    return { ok: false, reason: '当前为免费试抽包，无需消耗后悔卡' };
  }
  const prevBuffs = JSON.parse(snapshot.buffsJson || '{}');
  if ((prevBuffs.regret || 0) <= 0 || (profile.buffs?.regret || 0) <= 0) {
    return { ok: false, reason: '当前没有可用的「时光后悔卡」' };
  }

  // 完整原子回滚至拆包前状态，并仅扣除 1 张后悔卡（若本包消耗了幸运加持，也同步无损返还）
  profile.tickets = snapshot.ticketsBefore ?? (profile.tickets + (snapshot.ticketCost ?? 1));
  profile.stardust = snapshot.stardustBefore ?? profile.stardust;
  profile.buffs = { ...prevBuffs, regret: Math.max(0, (prevBuffs.regret || 1) - 1) };
  profile.wishes = JSON.parse(snapshot.wishesJson || '{}');
  profile.packs[snapshot.packId] = JSON.parse(snapshot.packStateJson);
  profile.stats = JSON.parse(snapshot.statsJson || '{}');
  profile.daily = JSON.parse(snapshot.dailyJson || '{}');
  profile.fortuneHistory = JSON.parse(snapshot.fortuneHistoryJson || '[]');
  profile.festivalKeys = JSON.parse(snapshot.festivalKeysJson || '[]');
  profile.achievements = JSON.parse(snapshot.achievementsJson || '{}');

  profile.stats.regretUsed = (profile.stats.regretUsed || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return {
    ok: true,
    restoredLuck: Boolean(snapshot.consumedLuck),
    unlockedAchievements,
  };
}

/** 撕开卡包瞬间结算：扣减库存、推进大小保底、记录奇遇时段、生成当日鎏金签票并归档至手札 */
export function settlePackBurst(
  profile,
  packDef,
  packRoll,
  { freeReroll = false, consumeLuck = false, consumeGod = false } = {}
) {
  const today = todayKey();
  const packState = getPackState(profile, packDef.id);

  if (consumeGod && profile.buffs.god > 0) {
    profile.buffs.god -= 1;
  } else if (!freeReroll) {
    profile.tickets = Math.max(0, profile.tickets - 1);
  }
  if (consumeLuck && profile.buffs.luck > 0) {
    profile.buffs.luck -= 1;
  }

  packState.packsOpened += 1;
  profile.stats.packsOpened = (profile.stats.packsOpened || 0) + 1;

  // 时段奇遇统计（午夜 / 清晨拆包）与节日限定奇遇统计
  const hour = currentLocalHour();
  if (hour >= 0 && hour < 5) {
    profile.stats.nightPulls = (profile.stats.nightPulls || 0) + 1;
  } else if (hour >= 5 && hour < 9) {
    profile.stats.morningPulls = (profile.stats.morningPulls || 0) + 1;
  }

  const fest = detectFestivalToday();
  if (fest) {
    profile.stats.festivalPulls = (profile.stats.festivalPulls || 0) + 1;
    if (fest.category === 'spring') profile.stats.festSpring = (profile.stats.festSpring || 0) + 1;
    if (fest.category === 'love') profile.stats.festLove = (profile.stats.festLove || 0) + 1;
    if (fest.category === 'moon') profile.stats.festMoon = (profile.stats.festMoon || 0) + 1;
    if (fest.category === 'winter') profile.stats.festWinter = (profile.stats.festWinter || 0) + 1;
    if (!Array.isArray(profile.festivalKeys)) profile.festivalKeys = [];
    if (!profile.festivalKeys.includes(fest.key)) profile.festivalKeys.push(fest.key);
    profile.stats.distinctFestivals = profile.festivalKeys.length;
  }

  const topPackRarity = getPackTopRarity(packDef);
  const topPackRank = RARITY_META[topPackRarity]?.rank || 5;
  const hitSoftTier = packRoll.maxRank >= 4;
  const hitHardTier = packRoll.maxRank >= topPackRank;

  if (packRoll.triggeredSoftPity) {
    profile.stats.softPityCount = (profile.stats.softPityCount || 0) + 1;
  }
  if (packRoll.triggeredHardPity) {
    profile.stats.hardPityCount = (profile.stats.hardPityCount || 0) + 1;
  }

  packState.pity.soft = hitSoftTier ? 0 : (packState.pity.soft || 0) + 1;
  packState.pity.hard = hitHardTier ? 0 : (packState.pity.hard || 0) + 1;

  let godBonusBoxExpand = false;
  if (packRoll.isGodPack) {
    profile.stats.godPacks = (profile.stats.godPacks || 0) + 1;
    const dropRate = GAME_CONFIG.packBox?.godPackDropChance ?? 0.008;
    if (Math.random() < dropRate) {
      profile.buffs.boxExpand = (profile.buffs.boxExpand || 0) + 1;
      recordDailyBuffObtained(profile, 'boxExpand', 1, '欧皇全闪包天降奇迹');
      godBonusBoxExpand = true;
    }
  }

  let highCountInPack = 0;
  for (const { def, foilVariant } of packRoll.entries) {
    if (def.rarity === 'holo') profile.stats.holoHits = (profile.stats.holoHits || 0) + 1;
    if (def.rarity === 'ultra') profile.stats.ultraHits = (profile.stats.ultraHits || 0) + 1;
    if (def.rarity === 'secret') profile.stats.secretHits = (profile.stats.secretHits || 0) + 1;
    if (def.rarity === 'live') profile.stats.liveHits = (profile.stats.liveHits || 0) + 1;
    if ((RARITY_META[def.rarity]?.rank || 1) >= 4) highCountInPack += 1;
    if (foilVariant) {
      profile.stats.foilHits = (profile.stats.foilHits || 0) + 1;
      if (foilVariant.key === 'prism') {
        profile.stats.prismHits = (profile.stats.prismHits || 0) + 1;
      }
    }
  }
  if (highCountInPack >= 2) {
    profile.stats.doubleHighPacks = (profile.stats.doubleHighPacks || 0) + 1;
  }

  if (hitSoftTier) {
    profile.stats.highHits = (profile.stats.highHits || 0) + 1;
    if (profile.stats.lastHighDate !== today) {
      const gap = daysBetween(profile.stats.lastHighDate, today);
      profile.stats.highStreak = gap === 1 ? (profile.stats.highStreak || 0) + 1 : 1;
      profile.stats.lastHighDate = today;
      profile.stats.maxHighStreak = Math.max(
        profile.stats.maxHighStreak || 0,
        profile.stats.highStreak
      );
    }
  }

  let firstPullFortune = null;
  if (profile.daily.lastFortuneDate !== today) {
    const wishId = profile.wishes?.[packDef.id] || null;
    const wishTriggered = Boolean(wishId && packRoll.entries?.some((e) => e?.def?.id === wishId));
    const picked = selectFortuneForPackRoll(packRoll, {
      wishTriggered,
      isFestival: Boolean(fest),
      hadLuckBuff: Boolean(consumeLuck),
    });
    firstPullFortune = {
      date: today,
      ...picked,
    };
    profile.daily.lastFortuneDate = today;
    profile.daily.lastFortune = firstPullFortune;

    profile.fortuneHistory = [
      firstPullFortune,
      ...(profile.fortuneHistory || []).filter((h) => h.date !== today),
    ].slice(0, 366);
  }

  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { firstPullFortune, unlockedAchievements, godBonusBoxExpand };
}

/** 典藏卡包盒：是否已达到累计签到解锁条件（或已显式解锁） */
export function isPackBoxUnlocked(profile) {
  const reqDays = GAME_CONFIG.packBox?.unlockLoginDays ?? 3;
  return Boolean(profile?.packBoxUnlocked) || (Number(profile?.stats?.loginDays) || 0) >= reqDays;
}

/** 获取指定 IP 卡包盒当前可选卡包槽位数（各 IP 独立，初始 2，上限 5） */
export function getIpBoxSlots(profile, ipId) {
  const initSlots = GAME_CONFIG.packBox?.initialSlots ?? 2;
  const maxSlots = GAME_CONFIG.packBox?.maxSlots ?? 5;
  if (!ipId) return initSlots;
  const raw = Number(profile?.packBoxes?.[ipId]?.slots);
  if (!Number.isFinite(raw)) return initSlots;
  return Math.max(initSlots, Math.min(maxSlots, Math.floor(raw)));
}

/** 使用 1 枚「典藏扩盒令」为指定 IP 卡盒永久增加 1 个可选卡包槽位（上限 5 包） */
export function expandIpPackBox(profile, ipId) {
  if (!ipId) return { ok: false, reason: '请先选择需要扩容的 IP 卡盒' };
  const maxSlots = GAME_CONFIG.packBox?.maxSlots ?? 5;
  if ((profile.buffs?.boxExpand || 0) <= 0) {
    return { ok: false, reason: '当前没有可用的「典藏扩盒令」' };
  }
  const curSlots = getIpBoxSlots(profile, ipId);
  if (curSlots >= maxSlots) {
    return { ok: false, reason: `该 IP 卡包盒已达到最大容量（${maxSlots} / ${maxSlots} 包）` };
  }
  if (!profile.packBoxes || typeof profile.packBoxes !== 'object') {
    profile.packBoxes = {};
  }
  profile.buffs.boxExpand -= 1;
  profile.packBoxes[ipId] = { slots: curSlots + 1 };
  profile.stats.boxExpansions = (profile.stats.boxExpansions || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { ok: true, ipId, slots: curSlots + 1, maxSlots, unlockedAchievements };
}

/** 翻开单张卡：新卡点亮图鉴 / 心愿达成结算 / 重复卡自动凝结星尘 */
export function unlockCardInProfile(profile, packId, def, foilVariant) {
  const state = getPackState(profile, packId);
  const prev = state.owned[def.id];
  const isNew = !prev;
  const entry = prev || { count: 0, foils: [] };
  entry.count += 1;
  if (foilVariant && !entry.foils.includes(foilVariant.label)) {
    entry.foils.push(foilVariant.label);
  }
  state.owned[def.id] = entry;
  profile.stats.cardsFlipped = (profile.stats.cardsFlipped || 0) + 1;

  // 心愿单达成判定
  let wishFulfilled = false;
  if (profile.wishes?.[packId] === def.id) {
    wishFulfilled = true;
    delete profile.wishes[packId];
    profile.stats.wishesFulfilled = (profile.stats.wishesFulfilled || 0) + 1;
  }

  // 重复卡自动凝结为璀璨星尘
  let stardustGain = 0;
  if (!isNew) {
    const baseDust = GAME_CONFIG.stardust.duplicateYield[def.rarity] || 2;
    stardustGain = foilVariant
      ? Math.round(baseDust * GAME_CONFIG.stardust.foilBonusMultiplier)
      : baseDust;
    profile.stardust = (profile.stardust || 0) + stardustGain;
    profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + stardustGain;
  }

  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { isNew, stardustGain, wishFulfilled, unlockedAchievements };
}

/** 典藏册：设置或取消当前卡包的心愿定轨卡 */
export function toggleWishCard(profile, packId, cardId) {
  if (!profile.wishes) profile.wishes = {};
  if (profile.wishes[packId] === cardId) {
    delete profile.wishes[packId];
    profile.updatedAt = Date.now();
    return { activeWishId: null };
  }
  profile.wishes[packId] = cardId;
  profile.updatedAt = Date.now();
  return { activeWishId: cardId };
}

/** 3D 赏卡展台：设置或取消本命守护卡 */
export function toggleFavoriteCard(profile, packId, cardId) {
  const cur = profile.favoriteCard;
  if (cur && cur.packId === packId && cur.cardId === cardId) {
    profile.favoriteCard = null;
    profile.updatedAt = Date.now();
    return { isFavorite: false, unlockedAchievements: [] };
  }
  profile.favoriteCard = { packId, cardId };
  profile.stats.hasFavorite = 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { isFavorite: true, unlockedAchievements };
}

/** 星尘工坊：使用星尘兑换卡包或道具 */
export function exchangeStardustItem(profile, shopItemId) {
  const item = GAME_CONFIG.stardust.shopItems.find((x) => x.id === shopItemId);
  if (!item) return { ok: false, reason: '未找到该工坊配方' };
  if ((profile.stardust || 0) < item.cost) {
    return { ok: false, reason: `星尘不足（需要 ${item.cost} 星尘，当前 ${profile.stardust || 0}）` };
  }
  profile.stardust -= item.cost;
  applyReward(profile, item, { allowExceedCap: true });
  profile.stats.shopPurchases = (profile.stats.shopPurchases || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { ok: true, item, unlockedAchievements };
}

/** 3D 赏卡展台：消耗星尘为已拥有卡牌永久点亮指定异画闪膜工艺 */
export function sublimateCardFoil(profile, packId, cardId, variantKey) {
  const variant = FOIL_VARIANTS.find((v) => v.key === variantKey);
  if (!variant) return { ok: false, reason: '请选择逆闪或棱镜工艺' };

  const state = getPackState(profile, packId);
  const rec = state.owned[cardId];
  if (!rec) return { ok: false, reason: '尚未拥有该卡牌' };
  if (rec.foils?.includes(variant.label)) {
    return { ok: false, reason: `该卡已永久拥有【${variant.label}】工艺` };
  }

  const cost = GAME_CONFIG.stardust.foilUpgradeCost;
  if ((profile.stardust || 0) < cost) {
    return { ok: false, reason: `星尘不足（升华异画需 ${cost} 星尘，当前 ${profile.stardust || 0}）` };
  }

  profile.stardust -= cost;
  if (!rec.foils) rec.foils = [];
  rec.foils.push(variant.label);
  profile.stats.foilUpgrades = (profile.stats.foilUpgrades || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { ok: true, variant, unlockedAchievements };
}

/** 使用 1 张「自选契约」直接解锁指定未拥有卡牌 */
export function redeemSelectorForCard(profile, packId, cardId) {
  if ((profile.buffs.selector || 0) <= 0) {
    return { ok: false, reason: '没有可用的自选契约' };
  }
  const pack = getPackById(packId);
  const def = pack.cards.find((c) => c.id === cardId);
  if (!def) return { ok: false, reason: '未找到该卡牌' };

  const rank = RARITY_META[def.rarity]?.rank || 1;
  if (rank > GAME_CONFIG.selectorMaxRank) {
    return { ok: false, reason: `${def.rarityLabel} 超出自选上限，留给拆包惊喜吧` };
  }
  const state = getPackState(profile, pack.id);
  if (state.owned[def.id]) {
    return { ok: false, reason: '这张卡已经收录在册啦' };
  }

  profile.buffs.selector -= 1;
  profile.stats.selectorUsed = (profile.stats.selectorUsed || 0) + 1;
  const { unlockedAchievements, wishFulfilled } = unlockCardInProfile(profile, pack.id, def, null);
  return { ok: true, def, wishFulfilled, unlockedAchievements };
}

/** 记录今日获得的 Buff（供每周一次的「分享今日好运 Buff」功能使用） */
export function recordDailyBuffObtained(profile, buffKey, amount = 1, source = '今日开运祝福') {
  if (!buffKey || !BUFF_META[buffKey]) return;
  const today = todayKey();
  if (!profile.daily) profile.daily = {};
  const list = Array.isArray(profile.daily.todayBuffs)
    ? profile.daily.todayBuffs.filter((item) => item && item.date === today)
    : [];
  list.unshift({
    buff: buffKey,
    amount: Math.max(1, Number(amount) || 1),
    source,
    date: today,
    obtainedAt: Date.now(),
  });
  profile.daily.todayBuffs = list.slice(0, 12);
}

/** 获取今天已获得的 Buff 列表（按最新获得排序） */
export function getTodayObtainedBuffs(profile) {
  const today = todayKey();
  return Array.isArray(profile?.daily?.todayBuffs)
    ? profile.daily.todayBuffs.filter((item) => item && item.date === today && BUFF_META[item.buff])
    : [];
}

/** 获取当前隐藏成就占卜额度（仅免费：每日最多 1 次，每周最多 2 次） */
export function getOracleStatus(profile, now = new Date()) {
  const today = todayKey(now);
  const curWeek = weekKey(now);
  const weeklyLimit = GAME_CONFIG.oracle?.weeklyLimit || 2;
  const usedToday = profile?.daily?.lastOracleDate === today;
  let usedThisWeek =
    profile?.daily?.oracleWeek === curWeek
      ? Math.max(0, Number(profile?.daily?.oracleWeekCount) || 0)
      : 0;
  // 兼容旧档：若今日已占卜过但尚未写入 oracleWeek，则计入本周 1 次
  if (usedToday && usedThisWeek === 0) usedThisWeek = 1;
  const weeklyRemaining = Math.max(0, weeklyLimit - usedThisWeek);
  const canDivine = !usedToday && weeklyRemaining > 0;
  return {
    today,
    week: curWeek,
    usedToday,
    usedThisWeek,
    weeklyLimit,
    weeklyRemaining,
    canDivine,
  };
}

/** 隐藏成就免费占卜：每日免费 1 次，每周上限 2 次（不消耗星尘） */
export function divineHiddenAchievementClue(profile) {
  if (!Array.isArray(profile.revealedHints)) profile.revealedHints = [];
  const revealedSet = new Set(profile.revealedHints);

  const candidates = ACHIEVEMENTS.filter(
    (ach) => !ach.visible && !profile.achievements[ach.id] && !revealedSet.has(ach.id)
  );
  if (!candidates.length) {
    return { ok: false, reason: 'no_more_clues', message: '所有未解锁隐藏成就的线索都已占卜完毕！' };
  }

  const st = getOracleStatus(profile);
  if (st.usedToday) {
    return {
      ok: false,
      reason: 'daily_limit',
      message:
        st.weeklyRemaining > 0
          ? `今日免费占卜已使用（本周 ${st.usedThisWeek}/${st.weeklyLimit}），明日再来吧`
          : `本周 ${st.weeklyLimit} 次免费占卜已用完，下周一重置`,
    };
  }
  if (st.weeklyRemaining <= 0) {
    return {
      ok: false,
      reason: 'weekly_limit',
      message: `本周 ${st.weeklyLimit} 次免费占卜已用完，下周一 00:00 重置`,
    };
  }

  profile.daily.lastOracleDate = st.today;
  profile.daily.oracleWeek = st.week;
  profile.daily.oracleWeekCount = st.usedThisWeek + 1;

  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  profile.revealedHints.unshift(chosen.id);
  profile.stats.oracleUsed = (profile.stats.oracleUsed || 0) + 1;
  const unlockedAchievements = evaluateAchievements(profile);
  profile.updatedAt = Date.now();

  return {
    ok: true,
    free: true,
    cost: 0,
    achievement: chosen,
    hint: getAchievementHint(chosen),
    remainingHidden: candidates.length - 1,
    weeklyUsed: st.usedThisWeek + 1,
    weeklyLimit: st.weeklyLimit,
    unlockedAchievements,
  };
}
