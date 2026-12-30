/**
 * 轻松养成与情绪价值核心规则引擎：
 * - 每日登录连签 + 每日 1 包自动补给（可囤积至上限 20 包）
 * - 每日首次 NFC 碰一碰随机奖励 & 首次触碰专属赠礼纪念信笺
 * - 重复卡自动凝结「星尘」+ 星尘工坊兑换 + 3D 展台异画闪膜永久升华
 * - 典藏册「心愿单定轨（60% 定向 UP）」+ 3D 展台「本命守护卡」时段陪伴寄语
 * - 24 支鎏金命运签票手札 & 5 阶藏家头衔晋升 & 60 项隐藏探索式惊喜成就
 */

import { FOIL_VARIANTS, getCardCnName, RARITY_META } from '../cards-config.js';
import {
  ACHIEVEMENTS,
  BUFF_META,
  getAchievementHint,
  COLLECTOR_RANKS,
  COMPANION_LINES,
  GAME_CONFIG,
  isFeatureFlagActive,
  isGradingUnlockedForProfile,
  isSocialHubUnlockedForProfile,
} from '../config/game-config.js';
import { selectFortuneForPackRoll } from '../config/fortunes.js';
import { getAllPacks, getPackById } from '../packs-registry.js';
import { clamp, pickOne } from '../physics.js';
import {
  compactCopiesByCategory,
  computeCopyDismantleDust,
  computeDuplicateCardDust,
  computeTotalCollectionRarityScore,
  createCardCopy,
  evaluateCardAppraisal,
  foilCodeToVariant,
  foilVariantToCode,
  getBestCopyForRecord,
  getNextRarityKey,
  getWearCategoryMeta,
  MAX_COPIES_PER_CARD,
  mergeCopyIntoCategoryCopies,
  normalizeCardCopy,
  pickUpgradedCenteringSeed,
  previewCardCare,
  shouldAutoLockCopy,
  sortCopiesByRarityScore,
} from './card-grading.js';
import { currentLocalHour, daysBetween, detectFestivalToday, todayKey, weekKey } from './date-utils.js';
import { getPackState } from './profile.js';
import { getPackHardPityRarity } from '../gacha.js';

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
  if (reward.unlock) {
    if (!profile.unlocks || typeof profile.unlocks !== 'object') {
      profile.unlocks = { shake: false, shakeParticles: false, guidedFeatures: [] };
    }
    profile.unlocks[reward.unlock] = true;
  }
}

export function formatRewardText(reward) {
  if (!reward) return '';
  const parts = [];
  if (reward.tickets) parts.push(`补充包 +${reward.tickets}`);
  else if (reward.type === 'ticket') parts.push(`补充包 +${reward.amount}`);
  if (reward.stardust) parts.push(`星尘 +${reward.stardust}`);
  else if (reward.type === 'stardust') parts.push(`星尘 +${reward.amount}`);
  const bKey = reward.buff;
  if (bKey && BUFF_META[bKey]) {
    parts.push(`${BUFF_META[bKey].name} ×${reward.amount || 1}`);
  }
  if (reward.unlock === 'shakeParticles') {
    parts.push('解锁【摇包粒子光效】');
  }
  return parts.join(' · ');
}

/** 刷新派生统计项（集齐套数、跨系列探索数、总收录独特卡数、本命绑定状态、满评/黑金/遗物靓号计数） */
export function refreshDerivedStats(profile) {
  let completed = 0;
  let explored = 0;
  let totalUnique = 0;
  let sssCount = 0;
  let blackGoldCount = 0;
  let relicOrLuckyCount = 0;

  for (const pack of getAllPacks()) {
    const st = profile.packs[pack.id];
    if (!st) continue;
    const ownedIds = Object.keys(st.owned);
    totalUnique += ownedIds.length;
    if (ownedIds.length > 0) explored += 1;
    if (pack.cards.length > 0 && pack.cards.every((c) => ownedIds.includes(c.id))) {
      completed += 1;
    }
    for (const def of pack.cards) {
      const rec = st.owned[def.id];
      if (!rec?.copies) continue;
      for (const cp of rec.copies) {
        const app = evaluateCardAppraisal(def, cp);
        if (app.isGoldOrBetter) sssCount += 1;
        if (app.isBlackGold) blackGoldCount += 1;
        if (app.isRelic || app.isLuckyWear) relicOrLuckyCount += 1;
      }
    }
  }
  profile.stats.completedSets = Math.max(profile.stats.completedSets || 0, completed);
  profile.stats.packsExplored = Math.max(profile.stats.packsExplored || 0, explored);
  profile.stats.totalUniqueCards = Math.max(profile.stats.totalUniqueCards || 0, totalUnique);
  profile.stats.sssCards = Math.max(profile.stats.sssCards || 0, sssCount);
  profile.stats.blackGoldCards = Math.max(profile.stats.blackGoldCards || 0, blackGoldCount);
  profile.stats.relicOrLuckyCards = Math.max(profile.stats.relicOrLuckyCards || 0, relicOrLuckyCount);
  profile.stats.hasFavorite = Math.max(
    profile.stats.hasFavorite || 0,
    profile.favoriteCard ? 1 : 0
  );
}

/** 检测并持久化账号的「品相评级」与「藏友展馆」渐进解锁状态 */
export function evaluateFeatureProgressionUnlocks(profile) {
  if (!profile) return { newlyUnlocked: [], gradingUnlocked: false, socialUnlocked: false };
  if (!profile.unlocks || typeof profile.unlocks !== 'object') {
    profile.unlocks = { shake: false, shakeParticles: false, grading: false, socialHub: false, guidedFeatures: [] };
  }
  const newlyUnlocked = [];
  const gradingNow = isGradingUnlockedForProfile(profile);
  if (gradingNow && !profile.unlocks.grading) {
    profile.unlocks.grading = true;
    newlyUnlocked.push('grading');
  }
  const socialNow = isSocialHubUnlockedForProfile(profile);
  if (socialNow && !profile.unlocks.socialHub) {
    profile.unlocks.socialHub = true;
    newlyUnlocked.push('socialHub');
  }
  if (newlyUnlocked.length > 0) {
    profile.updatedAt = Date.now();
  }
  return {
    newlyUnlocked,
    gradingUnlocked: gradingNow,
    socialUnlocked: socialNow,
  };
}

/** 检测新解锁成就（仅标记解锁，不再自动发放奖励，需在「成就」页手动领取） */
export function evaluateAchievements(profile) {
  refreshDerivedStats(profile);
  if (!profile.achievements || typeof profile.achievements !== 'object') {
    profile.achievements = {};
  }
  if (!profile.claimedAchievements || typeof profile.claimedAchievements !== 'object') {
    profile.claimedAchievements = {};
  }
  const newlyUnlocked = [];
  const now = Date.now();

  for (const ach of ACHIEVEMENTS) {
    if (ach.featureFlag && !isFeatureFlagActive(ach.featureFlag, profile)) continue;
    if (profile.achievements[ach.id]) continue;
    const curVal = Number(profile.stats[ach.stat]) || 0;
    if (curVal >= ach.goal) {
      profile.achievements[ach.id] = now;
      newlyUnlocked.push(ach);
    }
  }
  if (newlyUnlocked.length > 0) {
    profile.updatedAt = now;
  }
  return newlyUnlocked;
}

/** 查询当前已解锁但尚未手动领取奖励的成就列表 */
export function getUnclaimedAchievements(profile) {
  if (!profile?.achievements) return [];
  const claimed = profile.claimedAchievements || {};
  return ACHIEVEMENTS.filter(
    (ach) =>
      !(ach.featureFlag && !isFeatureFlagActive(ach.featureFlag, profile)) &&
      Boolean(profile.achievements[ach.id]) &&
      !claimed[ach.id]
  );
}

/** 手动领取单个已解锁成就的奖励 */
export function claimAchievementReward(profile, achId) {
  if (!profile || !achId) return { ok: false, reason: 'invalid' };
  const ach = ACHIEVEMENTS.find((a) => a.id === achId);
  if (!ach) return { ok: false, reason: 'not_found' };
  if (!profile.achievements?.[achId]) return { ok: false, reason: 'locked' };
  if (!profile.claimedAchievements || typeof profile.claimedAchievements !== 'object') {
    profile.claimedAchievements = {};
  }
  if (profile.claimedAchievements[achId]) return { ok: false, reason: 'already_claimed' };

  const hadParticlesBefore = Boolean(profile.unlocks?.shakeParticles);
  const now = Date.now();
  profile.claimedAchievements[achId] = now;
  if (ach.reward) {
    applyReward(profile, { ...ach.reward, source: `成就奖励 · ${ach.title}` });
  }
  profile.updatedAt = now;
  // 领取成就奖励（例如星尘或道具）可能顺带达成新的成就，顺便检测
  const newlyUnlocked = evaluateAchievements(profile);
  const newlyUnlockedParticles = !hadParticlesBefore && Boolean(profile.unlocks?.shakeParticles);
  return {
    ok: true,
    ach,
    rewardText: formatRewardText(ach.reward),
    newlyUnlocked,
    newlyUnlockedParticles,
  };
}

/** 一键领取所有已解锁待领取的成就奖励 */
export function claimAllAchievementRewards(profile) {
  const pending = getUnclaimedAchievements(profile);
  if (!pending.length) {
    return { ok: false, count: 0, claimed: [], newlyUnlocked: [], newlyUnlockedParticles: false };
  }
  const claimed = [];
  const newlyUnlockedAll = [];
  let newlyUnlockedParticles = false;
  for (const ach of pending) {
    const res = claimAchievementReward(profile, ach.id);
    if (res.ok) {
      claimed.push(ach);
      if (res.newlyUnlocked?.length) newlyUnlockedAll.push(...res.newlyUnlocked);
      if (res.newlyUnlockedParticles) newlyUnlockedParticles = true;
    }
  }
  return {
    ok: claimed.length > 0,
    count: claimed.length,
    claimed,
    newlyUnlocked: newlyUnlockedAll,
    newlyUnlockedParticles,
  };
}

/** 记录交互/奇遇行为计数并检测是否触发隐藏成就 */
export function recordActivityStat(profile, statKey, delta = 1) {
  if (!profile?.stats || !statKey) return [];
  profile.stats[statKey] = (Number(profile.stats[statKey]) || 0) + delta;
  profile.updatedAt = Date.now();
  return evaluateAchievements(profile);
}

/** 计算当前藏家积分、5 阶头衔晋升进度与「全馆馆藏品相总分」 */
export function getCollectorRankInfo(profile) {
  const allPacks = getAllPacks();
  let totalUniqueCards = 0;
  let totalLiveCards = 0;
  for (const pack of allPacks) {
    const st = profile.packs[pack.id];
    if (!st) continue;
    for (const card of pack.cards) {
      if (st.owned[card.id]) {
        totalUniqueCards += 1;
        if (card.rarity === 'live') totalLiveCards += 1;
      }
    }
  }
  const gradingOn = isGradingUnlockedForProfile(profile);
  const achCount = ACHIEVEMENTS.filter(
    (ach) => !(ach.featureFlag && !isFeatureFlagActive(ach.featureFlag, profile)) && Boolean(profile.achievements?.[ach.id])
  ).length;
  const colStats = computeTotalCollectionRarityScore(profile, allPacks);
  const score = totalUniqueCards * 2 + achCount * 4 + totalLiveCards * 4 + (gradingOn ? colStats.sssCount * 3 : 0);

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
    totalRarityScore: colStats.totalScore,
    totalPointScore: colStats.totalPointScore,
    sssCount: colStats.sssCount,
    blackGoldCount: colStats.blackGoldCount,
    relicCount: colStats.relicCount,
    luckyCount: colStats.luckyCount,
    mythicCount: colStats.mythicCount,
    spareCopies: 0,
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
    missedDays: 0,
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
    const prevLoginDate = profile.daily.lastLoginDate;
    const gap = daysBetween(prevLoginDate, today);
    events.missedDays = prevLoginDate ? Math.max(0, gap - 1) : 0;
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
    consumedCopyIdsJson: JSON.stringify(profile.consumedCopyIds || []),
    achievementsJson: JSON.stringify(profile.achievements || {}),
    claimedAchievementsJson: JSON.stringify(profile.claimedAchievements || {}),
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
  profile.consumedCopyIds = JSON.parse(snapshot.consumedCopyIdsJson || '[]');
  profile.achievements = JSON.parse(snapshot.achievementsJson || '{}');
  profile.claimedAchievements = JSON.parse(snapshot.claimedAchievementsJson || '{}');

  profile.stats.regretUsed = (profile.stats.regretUsed || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return {
    ok: true,
    restoredLuck: Boolean(snapshot.consumedLuck),
    unlockedAchievements,
  };
}

/**
 * 撕开卡包瞬间结算（零剧透版本）：
 * - 仅扣减库存/道具、累计拆包次数、记录时段与节日奇遇并生成今日首签（延后展示）
 * - 单卡稀有度/异画/双黄/大小保底触发计数与对应成就全部延后至【翻开对应卡片的那一刻】逐张入库并弹出提醒
 * - 大小保底进度与欧皇包整包里程碑在整包翻完（或提前退出补录）时由 finalizePackSettlement 结算
 */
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

  // 时段奇遇统计（午夜 / 清晨拆包）与节日限定奇遇统计（不涉及卡面稀有度，无剧透）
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

  const hardPityRarity = getPackHardPityRarity(packDef);
  const topPackRank = RARITY_META[hardPityRarity]?.rank || 5;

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

  const packContext = {
    packId: packDef.id,
    topPackRank,
    maxRank: packRoll.maxRank || 1,
    isGodPack: Boolean(packRoll.isGodPack),
    triggeredSoftPity: Boolean(packRoll.triggeredSoftPity),
    triggeredHardPity: Boolean(packRoll.triggeredHardPity),
    softPityCredited: false,
    hardPityCredited: false,
    highHitCredited: false,
    doubleHighCredited: false,
    revealedHighCount: 0,
    finalized: false,
  };

  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { firstPullFortune, unlockedAchievements, godBonusBoxExpand: false, packContext };
}

/**
 * 整包卡片翻开完毕（或中途提前返回补录）后，收尾更新大小保底进度与欧皇包整包里程碑
 */
export function finalizePackSettlement(profile, packDef, packRoll, packContext) {
  if (!profile || !packDef || !packRoll) {
    return { unlockedAchievements: [], godBonusBoxExpand: false };
  }
  if (packContext?.finalized) {
    return { unlockedAchievements: [], godBonusBoxExpand: false };
  }
  if (packContext) packContext.finalized = true;

  const packState = getPackState(profile, packDef.id);
  const hardPityRarity = getPackHardPityRarity(packDef);
  const softMinRarity = GAME_CONFIG.pity?.soft?.minRarity || 'ultra';
  const softMinRank = RARITY_META[softMinRarity]?.rank || 4;
  const topPackRank = packContext?.topPackRank || RARITY_META[hardPityRarity]?.rank || 5;
  const hitSoftTier = (packRoll.maxRank || 1) >= softMinRank;
  const hitHardTier = (packRoll.maxRank || 1) >= topPackRank;

  packState.pity.soft = hitSoftTier ? 0 : (packState.pity.soft || 0) + 1;
  packState.pity.hard = hitHardTier ? 0 : (packState.pity.hard || 0) + 1;

  if (packRoll.triggeredSoftPity && (!packContext || !packContext.softPityCredited)) {
    profile.stats.softPityCount = (profile.stats.softPityCount || 0) + 1;
    if (packContext) packContext.softPityCredited = true;
  }
  if (packRoll.triggeredHardPity && (!packContext || !packContext.hardPityCredited)) {
    profile.stats.hardPityCount = (profile.stats.hardPityCount || 0) + 1;
    if (packContext) packContext.hardPityCredited = true;
  }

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

  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { unlockedAchievements, godBonusBoxExpand };
}

/** 典藏卡包盒：是否已达到累计签到解锁条件（或已显式解锁） */
export function isPackBoxUnlocked(profile) {
  const reqDays = GAME_CONFIG.packBox?.unlockLoginDays ?? 3;
  return Boolean(profile?.packBoxUnlocked) || (Number(profile?.stats?.loginDays) || 0) >= reqDays;
}

/** 摇包听声验包 & 听声鉴卡入口：需在老板提示后解锁（首次仅解锁声效，不含粒子提示） */
export function isShakeUnlocked(profile) {
  return Boolean(profile?.unlocks?.shake);
}

/** 摇包粒子光效提示：作为成就奖励解锁 */
export function isShakeParticlesUnlocked(profile) {
  return Boolean(profile?.unlocks?.shakeParticles);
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

function recordConsumedCopyIds(profile, ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  const clean = ids.filter((x) => typeof x === 'string' && x.length > 0);
  if (!clean.length) return;
  profile.consumedCopyIds = [...new Set([...clean, ...(profile.consumedCopyIds || [])])].slice(
    0,
    160
  );
}

/**
 * 翻开或兑换获得单张实体卡（品相 2.0 极简五档自动进化）：
 * - 每张卡按「无瑕 / 崭新 / 轻痕 / 战痕 / 遗物」五档各保留最佳 1 张（自动继承最高异画）
 * - 重复抽中始终即时凝结经典星尘（已解锁品相时，10★/10/R10/靓号额外享星尘惊喜加成）
 * - 即使品相系统尚未解锁，也静默记录五档品相，待解锁后立刻完整呈现
 */
export function unlockCardInProfile(
  profile,
  packId,
  def,
  foilVariant = null,
  { copy = null, packContext = null } = {}
) {
  const state = getPackState(profile, packId);
  const prev = state.owned[def.id];
  const isNew = !prev;
  const prevBest = prev ? getBestCopyForRecord(def, prev) : null;
  const prevBestScore = prevBest ? evaluateCardAppraisal(def, prevBest).pointScore : 0;

  const resolvedFoilCode =
    copy && typeof copy === 'object' && copy.f !== undefined
      ? clamp(Math.round(Number(copy.f) || 0), 0, 2)
      : foilVariantToCode(foilVariant);
  const resolvedVariant = foilVariant || foilCodeToVariant(resolvedFoilCode);

  const incomingCopy = copy
    ? normalizeCardCopy({ ...copy, f: resolvedFoilCode })
    : createCardCopy({ foilCode: resolvedFoilCode });
  if (shouldAutoLockCopy(incomingCopy)) {
    incomingCopy.l = 1;
  }

  const entry = prev || { count: 0, foils: [], copies: [] };
  if (!Array.isArray(entry.copies)) entry.copies = [];
  if (!Array.isArray(entry.foils)) entry.foils = [];
  entry.count = (Number(entry.count) || 0) + 1;
  if (resolvedVariant && !entry.foils.includes(resolvedVariant.label)) {
    entry.foils.push(resolvedVariant.label);
  }

  const gradingUnlocked = isGradingUnlockedForProfile(profile);
  const incomingApp = evaluateCardAppraisal(def, incomingCopy);

  // 五档品相自动择优归并（每档至多 1 张，自动继承最高异画）
  const mergeRes = mergeCopyIntoCategoryCopies(def, entry.copies, incomingCopy);
  entry.copies = mergeRes.copies;
  if (entry.primaryId && !entry.copies.some((c) => c.i === entry.primaryId)) {
    delete entry.primaryId;
  }

  // 重复卡始终即时转化为经典星尘（无需手工分解）
  let stardustGain = 0;
  if (!isNew) {
    stardustGain = computeDuplicateCardDust(def, incomingCopy, { gradingUnlocked });
    profile.stardust = (profile.stardust || 0) + stardustGain;
    profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + stardustGain;
  }

  state.owned[def.id] = entry;
  profile.stats.cardsFlipped = (profile.stats.cardsFlipped || 0) + 1;

  // 翻开这一张卡的那一刻才累计该卡触发的稀有度、异画、双黄、保底与高罕连击统计（绝不在撕包时提前剧透）
  let pityRevealed = null;
  if (packContext) {
    const rank = RARITY_META[def.rarity]?.rank || 1;
    if (def.rarity === 'holo') profile.stats.holoHits = (profile.stats.holoHits || 0) + 1;
    if (def.rarity === 'ultra') profile.stats.ultraHits = (profile.stats.ultraHits || 0) + 1;
    if (def.rarity === 'secret') profile.stats.secretHits = (profile.stats.secretHits || 0) + 1;
    if (def.rarity === 'live') profile.stats.liveHits = (profile.stats.liveHits || 0) + 1;

    if (resolvedVariant) {
      profile.stats.foilHits = (profile.stats.foilHits || 0) + 1;
      if (resolvedVariant.key === 'prism') {
        profile.stats.prismHits = (profile.stats.prismHits || 0) + 1;
      }
    }

    if (rank >= 4) {
      packContext.revealedHighCount = (packContext.revealedHighCount || 0) + 1;
      if (!packContext.highHitCredited) {
        packContext.highHitCredited = true;
        profile.stats.highHits = (profile.stats.highHits || 0) + 1;
        const today = todayKey();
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
      if (packContext.revealedHighCount >= 2 && !packContext.doubleHighCredited) {
        packContext.doubleHighCredited = true;
        profile.stats.doubleHighPacks = (profile.stats.doubleHighPacks || 0) + 1;
      }
      if (packContext.triggeredHardPity && !packContext.hardPityCredited && rank >= (packContext.topPackRank || 5)) {
        packContext.hardPityCredited = true;
        profile.stats.hardPityCount = (profile.stats.hardPityCount || 0) + 1;
        pityRevealed = 'hard';
      } else if (packContext.triggeredSoftPity && !packContext.softPityCredited) {
        packContext.softPityCredited = true;
        profile.stats.softPityCount = (profile.stats.softPityCount || 0) + 1;
        pityRevealed = 'soft';
      }
    }
  }

  // 心愿单达成判定
  let wishFulfilled = false;
  if (profile.wishes?.[packId] === def.id) {
    wishFulfilled = true;
    delete profile.wishes[packId];
    profile.stats.wishesFulfilled = (profile.stats.wishesFulfilled || 0) + 1;
  }

  const nextBest = getBestCopyForRecord(def, entry);
  const nextBestScore = nextBest ? evaluateCardAppraisal(def, nextBest).pointScore : incomingApp.pointScore;
  const collectionScoreGain = Math.max(0, nextBestScore - prevBestScore);

  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return {
    isNew,
    copy: incomingCopy,
    keptCopy: mergeRes.keptCopy,
    appraisal: incomingApp,
    gradeEvolution: {
      outcome: mergeRes.outcome,
      wearCategory: mergeRes.wearCategory,
      wearCategoryLabel: mergeRes.wearCategoryLabel,
      prevWearBps: mergeRes.prevWearBps,
      newWearBps: mergeRes.newWearBps,
      foilUpgraded: mergeRes.foilUpgraded,
    },
    collectionScoreGain,
    autoOverflowDismantled: false,
    stardustGain,
    wishFulfilled,
    pityRevealed,
    unlockedAchievements,
  };
}

/** 典藏册：消耗 1 张「心愿定轨符」激活指定未拥有卡牌的心愿定轨（60% 同阶优先） */
export function activateWishCard(profile, packId, cardId) {
  if ((profile.buffs?.wish || 0) <= 0) {
    return { ok: false, reason: '当前没有可用的心愿定轨符，可前往星尘工坊兑换' };
  }
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (!pack || !def) return { ok: false, reason: '未找到该卡牌' };

  const state = getPackState(profile, pack.id);
  if (state.owned?.[cardId]) {
    return { ok: false, reason: '这张卡已经收录在册啦' };
  }
  if (!profile.wishes) profile.wishes = {};
  if (profile.wishes[pack.id] === cardId) {
    return { ok: false, reason: '该卡牌已处于心愿定轨中' };
  }

  profile.buffs.wish = Math.max(0, (profile.buffs.wish || 0) - 1);
  profile.wishes[pack.id] = cardId;
  profile.stats.wishesActivated = (profile.stats.wishesActivated || 0) + 1;
  profile.updatedAt = Date.now();
  return {
    ok: true,
    def,
    activeWishId: cardId,
    remainingWish: profile.buffs.wish,
  };
}

/** 典藏册：手动取消当前卡包的心愿定轨（已消耗道具不返还） */
export function clearWishCard(profile, packId) {
  if (!profile.wishes) profile.wishes = {};
  const prevCardId = profile.wishes[packId] || null;
  delete profile.wishes[packId];
  profile.updatedAt = Date.now();
  return { ok: true, prevCardId, activeWishId: null };
}

/** 兼容旧调用：仅保留无消耗清除行为 */
export function toggleWishCard(profile, packId, cardId) {
  if (profile?.wishes?.[packId] === cardId) {
    return clearWishCard(profile, packId);
  }
  return activateWishCard(profile, packId, cardId);
}

/** ADMIN 测试工具：清除单个卡包或全部卡包的图鉴收集度与保底进度 */
export function clearPackCollectionProgress(profile, packId = null) {
  if (!profile) return { ok: false, clearedPacks: 0, clearedCards: 0 };
  const targets =
    packId && packId !== 'all'
      ? [getPackById(packId)].filter(Boolean)
      : getAllPacks();
  let clearedPacks = 0;
  let clearedCards = 0;

  for (const pack of targets) {
    const st = getPackState(profile, pack.id);
    const ownedCount = Object.keys(st.owned || {}).length;
    clearedCards += ownedCount;
    st.owned = {};
    st.packsOpened = 0;
    st.pity = { soft: 0, hard: 0 };
    if (profile.wishes && profile.wishes[pack.id]) {
      delete profile.wishes[pack.id];
    }
    if (profile.favoriteCard?.packId === pack.id) {
      profile.favoriteCard = null;
    }
    clearedPacks += 1;
  }

  // 同步重算图鉴派生统计（总收录数 / 已探索系列 / 集齐系列 / 本命守护）
  let totalUnique = 0;
  let packsExplored = 0;
  let completedSets = 0;
  for (const pack of getAllPacks()) {
    const st = profile.packs?.[pack.id];
    const cnt = Object.keys(st?.owned || {}).length;
    totalUnique += cnt;
    if (cnt > 0) packsExplored += 1;
    if (cnt >= pack.cards.length && pack.cards.length > 0) completedSets += 1;
  }
  profile.stats.totalUniqueCards = totalUnique;
  profile.stats.packsExplored = packsExplored;
  profile.stats.completedSets = completedSets;
  profile.stats.hasFavorite = profile.favoriteCard ? 1 : 0;
  profile.updatedAt = Date.now();
  return { ok: true, clearedPacks, clearedCards };
}

/** 3D 赏卡展台：设置或取消本命守护卡（设为本命时自动为当前主卡加上收藏锁） */
export function toggleFavoriteCard(profile, packId, cardId) {
  const cur = profile.favoriteCard;
  if (cur && cur.packId === packId && cur.cardId === cardId) {
    profile.favoriteCard = null;
    profile.updatedAt = Date.now();
    return { isFavorite: false, unlockedAchievements: [] };
  }
  profile.favoriteCard = { packId, cardId };
  const st = getPackState(profile, packId);
  const rec = st.owned?.[cardId];
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  const best = getBestCopyForRecord(def || 'common', rec);
  if (best) best.l = 1;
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

/** 3D 赏卡展台：消耗星尘为已拥有卡牌永久点亮指定异画闪膜工艺（同步升级当前展示主卡副本闪膜） */
export function sublimateCardFoil(profile, packId, cardId, variantKey, copyId = null) {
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
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (Array.isArray(rec.copies) && rec.copies.length > 0) {
    const target =
      (copyId && rec.copies.find((c) => c.i === copyId)) || getBestCopyForRecord(def || 'common', rec);
    if (target && (target.f || 0) < variant.code) {
      target.f = variant.code;
    }
    rec.copies = sortCopiesByRarityScore(def || 'common', rec.copies);
  }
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
  const unlockRes = unlockCardInProfile(profile, pack.id, def, null);
  return {
    ok: true,
    def,
    copy: unlockRes.copy,
    appraisal: unlockRes.appraisal,
    wishFulfilled: unlockRes.wishFulfilled,
    unlockedAchievements: unlockRes.unlockedAchievements,
  };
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
    (ach) =>
      !(ach.featureFlag && !isFeatureFlagActive(ach.featureFlag, profile)) &&
      !ach.visible &&
      !profile.achievements[ach.id] &&
      !revealedSet.has(ach.id)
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

/* ============================================================================
 * 卡片副本管理 · 星尘分解提炼 · 三位一体炼金合成（5合1升阶 / 2合1精修 / 缺卡锻造）
 * ============================================================================ */

/** 切换指定实体卡牌副本的收藏保护锁（🔒） */
export function toggleCardCopyLock(profile, packId, cardId, copyId) {
  const st = getPackState(profile, packId);
  const rec = st.owned?.[cardId];
  if (!rec || !Array.isArray(rec.copies)) {
    return { ok: false, reason: '尚未拥有该卡牌副本' };
  }
  const target = rec.copies.find((c) => c.i === copyId);
  if (!target) return { ok: false, reason: '未找到指定卡牌副本' };

  if (target.l) {
    delete target.l;
  } else {
    target.l = 1;
  }
  profile.updatedAt = Date.now();
  return { ok: true, locked: Boolean(target.l), copy: target };
}

/** 将指定副本设为图鉴与 3D 赏卡展台的展示主卡 */
export function setPrimaryCardCopy(profile, packId, cardId, copyId) {
  const st = getPackState(profile, packId);
  const rec = st.owned?.[cardId];
  if (!rec || !Array.isArray(rec.copies)) {
    return { ok: false, reason: '尚未拥有该卡牌' };
  }
  const target = rec.copies.find((c) => c.i === copyId);
  if (!target) return { ok: false, reason: '未找到该卡牌副本' };
  rec.primaryId = target.i;
  profile.updatedAt = Date.now();
  return { ok: true, primaryId: target.i, copy: target };
}

/** 分解单张多余卡牌副本为璀璨星尘（受孤本保护与收藏锁保护） */
export function dismantleSingleCopy(profile, packId, cardId, copyId) {
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (!def) return { ok: false, reason: '未找到该卡牌定义' };
  const st = getPackState(profile, pack.id);
  const rec = st.owned?.[cardId];
  if (!rec || !Array.isArray(rec.copies) || rec.copies.length <= 1) {
    return { ok: false, reason: '孤本保护中：每张已点亮图鉴卡至少需保留 1 张副本' };
  }
  const idx = rec.copies.findIndex((c) => c.i === copyId);
  if (idx < 0) return { ok: false, reason: '未找到要分解的副本' };
  const target = rec.copies[idx];
  if (target.l) {
    return { ok: false, reason: '该副本已加锁保护，请先解锁后再分解' };
  }

  const dust = computeCopyDismantleDust(def, target);
  rec.copies.splice(idx, 1);
  rec.copies = sortCopiesByRarityScore(def, rec.copies);
  if (rec.primaryId === copyId) {
    delete rec.primaryId;
  }
  recordConsumedCopyIds(profile, [copyId]);

  profile.stardust = (profile.stardust || 0) + dust;
  profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + dust;
  profile.stats.cardsDismantled = (profile.stats.cardsDismantled || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);

  return {
    ok: true,
    def,
    dismantledCount: 1,
    stardustGain: dust,
    remainingCopies: rec.copies.length,
    unlockedAchievements,
  };
}

/**
 * 扫描全馆可安全一键分解的冗余重复副本候选集
 * - 永远保留每张卡最高珍稀分主卡（或玩家钦定的展示主卡）+ 所有上锁副本
 * - 默认可选保留磨损 < 5.00%（keepLowWearBelowBps = 500）的低磨升阶好胚与带异画副本
 */
export function getSmartDismantleCandidates(
  profile,
  { keepLowWearBelowBps = 500, keepFoils = true, maxRarityRank = 6 } = {}
) {
  const items = [];
  let totalDust = 0;

  for (const pack of getAllPacks()) {
    const st = profile?.packs?.[pack.id];
    if (!st?.owned) continue;
    for (const def of pack.cards) {
      const rank = RARITY_META[def.rarity]?.rank || 1;
      if (rank > maxRarityRank) continue;
      const rec = st.owned[def.id];
      if (!rec || !Array.isArray(rec.copies) || rec.copies.length <= 1) continue;

      const sorted = sortCopiesByRarityScore(def, rec.copies);
      const protectedPrimary = getBestCopyForRecord(def, rec) || sorted[0];

      for (const cp of sorted) {
        if (cp.i === protectedPrimary?.i) continue;
        if (cp.l) continue;
        if (keepLowWearBelowBps > 0 && cp.w <= keepLowWearBelowBps) continue;
        if (keepFoils && (cp.f || 0) > 0) continue;
        const app = evaluateCardAppraisal(def, cp);
        items.push({
          packId: pack.id,
          ipId: pack.ipId,
          cardId: def.id,
          copyId: cp.i,
          def,
          copy: cp,
          appraisal: app,
          dust: app.dismantleDust,
        });
        totalDust += app.dismantleDust;
      }
    }
  }

  return {
    items,
    totalCount: items.length,
    totalDust,
  };
}

/** 批量分解指定副本列表（内置二次孤本与安全锁校验，绝不拆空任何已收录图鉴） */
export function executeBatchDismantle(profile, targets) {
  if (!Array.isArray(targets) || !targets.length) {
    return { ok: false, reason: '当前没有符合条件的冗余副本可分解' };
  }

  const byCardKey = new Map();
  for (const t of targets) {
    if (!t?.packId || !t?.cardId || !t?.copyId) continue;
    const key = `${t.packId}::${t.cardId}`;
    if (!byCardKey.has(key)) byCardKey.set(key, new Set());
    byCardKey.get(key).add(t.copyId);
  }

  let dismantledCount = 0;
  let stardustGain = 0;
  const consumedIds = [];

  for (const [key, idSet] of byCardKey.entries()) {
    const [packId, cardId] = key.split('::');
    const pack = getPackById(packId);
    const def = pack?.cards?.find((c) => c.id === cardId);
    const st = getPackState(profile, packId);
    const rec = st.owned?.[cardId];
    if (!def || !rec || !Array.isArray(rec.copies) || rec.copies.length <= 1) continue;

    const sorted = sortCopiesByRarityScore(def, rec.copies);
    const kept = [];
    for (const cp of sorted) {
      const remainingPossible = sorted.length - (sorted.indexOf(cp) + 1) + kept.length;
      // 强制保底至少留下 1 张（且锁定卡必留）
      if (cp.l || !idSet.has(cp.i) || (kept.length === 0 && remainingPossible === 0)) {
        kept.push(cp);
      } else {
        stardustGain += computeCopyDismantleDust(def, cp);
        dismantledCount += 1;
        consumedIds.push(cp.i);
      }
    }
    // 兜底防线
    if (kept.length === 0 && sorted.length > 0) {
      kept.push(sorted[0]);
    }
    rec.copies = sortCopiesByRarityScore(def, kept);
    if (rec.primaryId && !rec.copies.some((c) => c.i === rec.primaryId)) {
      delete rec.primaryId;
    }
  }

  if (dismantledCount === 0) {
    return { ok: false, reason: '所选副本均受孤本或收藏锁保护，未执行分解' };
  }

  recordConsumedCopyIds(profile, consumedIds);
  profile.stardust = (profile.stardust || 0) + stardustGain;
  profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + stardustGain;
  profile.stats.cardsDismantled = (profile.stats.cardsDismantled || 0) + dismantledCount;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);

  return {
    ok: true,
    dismantledCount,
    stardustGain,
    unlockedAchievements,
  };
}

/**
 * 列出指定稀有度下可用于「5合1 汰换升阶」的全部多余未锁定副本
 * - 规则：仅副本数 >= 2 的卡牌可贡献最多 (copies.length - 1) 张未锁定副本，确保每张图鉴至少留 1 张底卡
 */
export function listTradeUpEligibleCopies(profile, rarity, { filterIpId = 'all' } = {}) {
  const pool = [];
  for (const pack of getAllPacks()) {
    if (filterIpId !== 'all' && pack.ipId !== filterIpId) continue;
    const st = profile?.packs?.[pack.id];
    if (!st?.owned) continue;
    for (const def of pack.cards) {
      if (def.rarity !== rarity) continue;
      const rec = st.owned[def.id];
      if (!rec || !Array.isArray(rec.copies) || rec.copies.length <= 1) continue;
      const unlockedCopies = rec.copies.filter((c) => !c.l);
      if (!unlockedCopies.length) continue;
      const maxContribute = Math.min(unlockedCopies.length, rec.copies.length - 1);
      // 全部未锁定副本都允许玩家手动挑（哪怕挑走低磨神胚，只要留下另一张底卡即可）；列表返回卡片剩余可贡献上限
      for (const cp of unlockedCopies) {
        pool.push({
          packId: pack.id,
          ipId: pack.ipId,
          cardId: def.id,
          copyId: cp.i,
          maxFromThisCard: maxContribute,
          totalCardCopies: rec.copies.length,
          def,
          copy: cp,
          appraisal: evaluateCardAppraisal(def, cp),
        });
      }
    }
  }
  pool.sort((a, b) => a.copy.w - b.copy.w || b.appraisal.rarityScore - a.appraisal.rarityScore);
  return pool;
}

/**
 * 玩法一：【汰换升阶契约】（5 合 1 稀有度跃迁：COMMON -> RARE -> HOLO -> ULTRA -> SECRET -> LIVE）
 * - 继承 5 张材料的平均磨损度百分比、IP 血统权重与异画闪膜基因（每张异画材料 +20% 异画产出率）
 */
export function executeTradeUpSynthesis(profile, materialRefs) {
  if (!Array.isArray(materialRefs) || materialRefs.length !== 5) {
    return { ok: false, reason: '请放入满 5 张同稀有度的多余卡牌副本' };
  }

  const seenCopyIds = new Set();
  const countByCardKey = new Map();
  const resolved = [];

  for (const ref of materialRefs) {
    if (!ref?.packId || !ref?.cardId || !ref?.copyId) {
      return { ok: false, reason: '合成材料信息不完整' };
    }
    if (seenCopyIds.has(ref.copyId)) {
      return { ok: false, reason: '不能重复放入同一张卡牌副本' };
    }
    seenCopyIds.add(ref.copyId);

    const pack = getPackById(ref.packId);
    const def = pack?.cards?.find((c) => c.id === ref.cardId);
    const st = getPackState(profile, ref.packId);
    const rec = st.owned?.[ref.cardId];
    const copy = rec?.copies?.find((c) => c.i === ref.copyId);
    if (!pack || !def || !rec || !copy) {
      return { ok: false, reason: '部分材料副本已不存在，请重新选择' };
    }
    if (copy.l) {
      return { ok: false, reason: `【${getCardCnName(def)}】副本已加锁保护，请先解锁或更换材料` };
    }

    const cardKey = `${pack.id}::${def.id}`;
    const nextUsed = (countByCardKey.get(cardKey) || 0) + 1;
    if (rec.copies.length - nextUsed < 1) {
      return { ok: false, reason: `孤本保护：【${getCardCnName(def)}】至少需保留 1 张底卡在图鉴中` };
    }
    countByCardKey.set(cardKey, nextUsed);
    resolved.push({ pack, ipId: pack.ipId, def, rec, copy });
  }

  const sourceRarity = resolved[0].def.rarity;
  if (!resolved.every((x) => x.def.rarity === sourceRarity)) {
    return { ok: false, reason: '放入的 5 张材料卡必须为相同稀有度' };
  }
  const targetRarity = getNextRarityKey(sourceRarity);
  if (!targetRarity) {
    return { ok: false, reason: '当前稀有度已达最高神迹阶，无法继续升阶' };
  }

  const dustCost = GAME_CONFIG.alchemy?.tradeUpDustCost?.[sourceRarity] ?? 20;
  if ((profile.stardust || 0) < dustCost) {
    return {
      ok: false,
      reason: `催化星尘不足（升阶需 ${dustCost} 星尘，当前 ${profile.stardust || 0}）`,
    };
  }

  // 1. 按 5 张材料的 IP 占比抽取目标卡包
  const chosenMaterial = resolved[Math.floor(Math.random() * resolved.length)];
  const allPacks = getAllPacks();
  const ipPacksWithTier = allPacks.filter(
    (p) => p.ipId === chosenMaterial.ipId && p.cards.some((c) => c.rarity === targetRarity)
  );
  const fallbackPacks = allPacks.filter((p) => p.cards.some((c) => c.rarity === targetRarity));
  const outPack = pickOne(ipPacksWithTier.length ? ipPacksWithTier : fallbackPacks);
  if (!outPack) {
    return { ok: false, reason: '目标稀有度卡池暂不可用' };
  }

  // 2. 在目标卡包同阶池中抽取产出卡（对未收录图鉴卡给予 1.35x 温和倾斜）
  const outPackState = getPackState(profile, outPack.id);
  const candidates = outPack.cards.filter((c) => c.rarity === targetRarity);
  const weightedPool = [];
  let totalW = 0;
  for (const c of candidates) {
    const w = outPackState.owned[c.id] ? 1.0 : 1.35;
    weightedPool.push([c, w]);
    totalW += w;
  }
  let rPick = Math.random() * totalW;
  let outDef = candidates[0];
  for (const [c, w] of weightedPool) {
    rPick -= w;
    if (rPick <= 0) {
      outDef = c;
      break;
    }
  }

  // 3. 磨损度百分比继承计算：0.88 * 平均磨损 + 微扰
  const avgWearBps = resolved.reduce((s, x) => s + (Number(x.copy.w) || 0), 0) / 5;
  const jitterBps = Math.round((Math.random() - 0.36) * 260);
  const outWearBps = clamp(Math.round(avgWearBps * 0.88 + jitterBps), 0, 10000);

  // 4. 异画基因传承：每张异画材料提供 +20% 异画率
  const prismMats = resolved.filter((x) => x.copy.f === 2).length;
  const revMats = resolved.filter((x) => x.copy.f === 1).length;
  const foilProb = Math.min(1.0, (prismMats + revMats) * 0.2);
  let outFoilCode = 0;
  if (Math.random() < foilProb) {
    const prismShare = prismMats + revMats > 0 ? (prismMats + 0.35) / (prismMats + revMats + 0.7) : 0.5;
    outFoilCode = Math.random() < prismShare ? 2 : 1;
  }

  // 5. 扣除星尘与 5 张材料副本
  profile.stardust -= dustCost;
  const consumedIds = [];
  for (const item of resolved) {
    item.rec.copies = item.rec.copies.filter((c) => c.i !== item.copy.i);
    if (item.rec.primaryId === item.copy.i) {
      delete item.rec.primaryId;
    }
    consumedIds.push(item.copy.i);
  }
  recordConsumedCopyIds(profile, consumedIds);

  // 6. 锻造产出新卡并入库
  const outCopy = createCardCopy({
    wearBps: outWearBps,
    foilCode: outFoilCode,
  });
  const outVariant = foilCodeToVariant(outFoilCode);
  const unlockRes = unlockCardInProfile(profile, outPack.id, outDef, outVariant, {
    copy: outCopy,
  });

  profile.stats.tradeUps = (profile.stats.tradeUps || 0) + 1;
  profile.updatedAt = Date.now();
  const extraAchs = evaluateAchievements(profile);
  const mergedAchMap = new Map();
  for (const a of [...(unlockRes.unlockedAchievements || []), ...extraAchs]) {
    mergedAchMap.set(a.id, a);
  }

  return {
    ok: true,
    sourceRarity,
    targetRarity,
    dustCost,
    avgInputWearBps: Math.round(avgWearBps),
    outPack,
    outDef,
    outCopy: unlockRes.copy,
    outVariant,
    appraisal: unlockRes.appraisal,
    isNew: unlockRes.isNew,
    collectionScoreGain: unlockRes.collectionScoreGain,
    stardustOverflow: unlockRes.stardustGain,
    wishFulfilled: unlockRes.wishFulfilled,
    unlockedAchievements: [...mergedAchMap.values()],
  };
}

/**
 * 玩法二：【同名融合精修】（2 合 1 削减磨损度百分比 42% ~ 55% + 居中度校准 + 异画无损继承）
 */
export function executeCardPolishFusion(profile, packId, cardId, mainCopyId, subCopyId) {
  if (!mainCopyId || !subCopyId || mainCopyId === subCopyId) {
    return { ok: false, reason: '请选择 1 张主卡与 1 张不同的同名副卡进行融合精修' };
  }
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (!pack || !def) return { ok: false, reason: '未找到该卡牌' };

  const st = getPackState(profile, pack.id);
  const rec = st.owned?.[cardId];
  if (!rec || !Array.isArray(rec.copies) || rec.copies.length < 2) {
    return { ok: false, reason: '该卡牌需要拥有至少 2 张副本才能进行融合精修' };
  }

  const mainCopy = rec.copies.find((c) => c.i === mainCopyId);
  const subCopy = rec.copies.find((c) => c.i === subCopyId);
  if (!mainCopy || !subCopy) {
    return { ok: false, reason: '未找到所选的主卡或副卡副本' };
  }
  if (subCopy.l) {
    return { ok: false, reason: '作为消耗材料的副卡处于加锁状态，请先解锁副卡' };
  }

  const beforeApp = evaluateCardAppraisal(def, mainCopy);
  const canInheritFoil = (subCopy.f || 0) > (mainCopy.f || 0);
  if (mainCopy.w === 0 && beforeApp.centeringPct >= 99.9 && !canInheritFoil) {
    return { ok: false, reason: '该主卡已达 0.00% 绝对零磨损与满分居中，无需继续精修' };
  }

  const dustCost = GAME_CONFIG.alchemy?.polishDustCost?.[def.rarity] ?? 30;
  if ((profile.stardust || 0) < dustCost) {
    return {
      ok: false,
      reason: `星尘不足（融合精修需 ${dustCost} 星尘，当前 ${profile.stardust || 0}）`,
    };
  }

  // 削减 42% ~ 55% 磨损百分比（保底至少削减 0.25% 即 25 bps，助推临门一脚踏入 <=1.00% SSS！）
  const keepRatio = 0.45 + Math.random() * 0.13;
  const reducedW = Math.min(Math.round(mainCopy.w * keepRatio), mainCopy.w - 25);
  const nextWearBps = clamp(reducedW, 0, 10000);
  const nextSeed = pickUpgradedCenteringSeed(mainCopy.s, subCopy.s);
  const nextFoilCode = Math.max(mainCopy.f || 0, subCopy.f || 0);

  profile.stardust -= dustCost;
  mainCopy.w = nextWearBps;
  mainCopy.s = nextSeed;
  mainCopy.f = nextFoilCode;
  if (shouldAutoLockCopy(mainCopy)) {
    mainCopy.l = 1;
  }

  const nextVariant = foilCodeToVariant(nextFoilCode);
  if (nextVariant && !rec.foils.includes(nextVariant.label)) {
    rec.foils.push(nextVariant.label);
  }

  rec.copies = sortCopiesByRarityScore(
    def,
    rec.copies.filter((c) => c.i !== subCopy.i)
  );
  if (rec.primaryId === subCopy.i) {
    rec.primaryId = mainCopy.i;
  }
  recordConsumedCopyIds(profile, [subCopy.i]);

  const afterApp = evaluateCardAppraisal(def, mainCopy);
  profile.stats.cardPolishes = (profile.stats.cardPolishes || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);

  return {
    ok: true,
    pack,
    def,
    copy: mainCopy,
    dustCost,
    beforeApp,
    afterApp,
    scoreGain: Math.max(0, afterApp.rarityScore - beforeApp.rarityScore),
    unlockedAchievements,
  };
}

/**
 * 玩法三：【图鉴缺卡定向锻造】（纯星尘直接锻造未收录图鉴卡，最高至 SECRET 秘藏）
 */
export function executeTargetedCardCraft(profile, packId, cardId) {
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (!pack || !def) return { ok: false, reason: '未找到目标卡牌' };

  if (def.rarity === 'live') {
    return {
      ok: false,
      reason: 'Tier-6 LIVE 动态神迹卡仅可通过拆包或「5 秘藏 → 1 LIVE」终极升阶获取',
    };
  }
  const st = getPackState(profile, pack.id);
  if (st.owned?.[def.id]) {
    return { ok: false, reason: '该卡牌已收录在册，无需重复定向锻造' };
  }

  const dustCost = GAME_CONFIG.alchemy?.targetCraftDustCost?.[def.rarity];
  if (!dustCost) return { ok: false, reason: '该稀有度暂不支持星尘直锻' };
  if ((profile.stardust || 0) < dustCost) {
    return {
      ok: false,
      reason: `星尘不足（定向锻造需 ${dustCost} 星尘，当前 ${profile.stardust || 0}）`,
    };
  }

  profile.stardust -= dustCost;
  const foilCode = Math.random() < 0.2 ? (Math.random() < 0.5 ? 2 : 1) : 0;
  const craftedCopy = createCardCopy({ foilCode });
  const foilVariant = foilCodeToVariant(foilCode);
  const unlockRes = unlockCardInProfile(profile, pack.id, def, foilVariant, {
    copy: craftedCopy,
  });

  profile.stats.targetedCrafts = (profile.stats.targetedCrafts || 0) + 1;
  profile.updatedAt = Date.now();
  const extraAchs = evaluateAchievements(profile);
  const mergedAchMap = new Map();
  for (const a of [...(unlockRes.unlockedAchievements || []), ...extraAchs]) {
    mergedAchMap.set(a.id, a);
  }

  return {
    ok: true,
    pack,
    def,
    dustCost,
    copy: unlockRes.copy,
    foilVariant,
    appraisal: unlockRes.appraisal,
    wishFulfilled: unlockRes.wishFulfilled,
    unlockedAchievements: [...mergedAchMap.values()],
  };
}

/* ============================================================================
 * 品相 2.0：轻量「品相养护」（每日 3 次 + 店老板 Lv.3+ 每周大师精修）与「镇馆展柜」
 * ============================================================================ */

export function getCardCareQuota(profile, shopkeeperLv = 1, now = new Date()) {
  const cfg = GAME_CONFIG.cardCare || {};
  const today = todayKey(now);
  const curWeek = weekKey(now);
  const dailyLimit = Math.max(1, Number(cfg.dailyLimit) || 3);
  const usedToday = profile?.daily?.careDate === today ? Math.max(0, Number(profile.daily.careCount) || 0) : 0;
  const remainingToday = Math.max(0, dailyLimit - usedToday);

  const minLv = Math.max(1, Number(cfg.masterCareMinAffinityLv) || 3);
  const masterUnlocked = Number(shopkeeperLv) >= minLv;
  const masterUsedThisWeek = profile?.daily?.masterCareWeek === curWeek;
  const masterAvailable = masterUnlocked && !masterUsedThisWeek;

  return {
    today,
    curWeek,
    dailyLimit,
    usedToday,
    remainingToday,
    masterMinLv: minLv,
    masterUnlocked,
    masterUsedThisWeek,
    masterAvailable,
  };
}

/**
 * 轻量「品相养护」：
 * - 普通养护：每日上限 3 次，消耗少量星尘，削减磨损 ~22%~32%（保底 -0.20%），最低降至 1.00%（10 金标）
 * - 大师精修：店老板好感 Lv.3+ 每周免费 1 次，面向 ≤3.00% 极品胚，强力精修直冲 0.00%~0.10%（10★ 黑金）
 * - 千年遗物（≥98.00%）受时光封印保护，不可抛光
 */
export function executeCardCare(
  profile,
  packId,
  cardId,
  copyId,
  { useMasterCare = false, shopkeeperLv = 1 } = {}
) {
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (!pack || !def) return { ok: false, reason: '未找到该卡牌' };

  const st = getPackState(profile, pack.id);
  const rec = st.owned?.[cardId];
  if (!rec || !Array.isArray(rec.copies) || rec.copies.length === 0) {
    return { ok: false, reason: '尚未收录该卡牌' };
  }

  const targetCopy = rec.copies.find((c) => c.i === copyId) || getBestCopyForRecord(def, rec);
  if (!targetCopy) return { ok: false, reason: '未找到指定品相副本' };

  const quota = getCardCareQuota(profile, shopkeeperLv);
  if (useMasterCare) {
    if (!quota.masterUnlocked) {
      return { ok: false, reason: `店老板好感度达到 Lv.${quota.masterMinLv} 后，每周可免费使用 1 次「大师精修」` };
    }
    if (quota.masterUsedThisWeek) {
      return { ok: false, reason: '本周店老板免费「大师精修」已使用，下周一 00:00 刷新' };
    }
  } else if (quota.remainingToday <= 0) {
    return { ok: false, reason: `今日品相养护次数已用完（${quota.dailyLimit}/${quota.dailyLimit}），明日 00:00 刷新` };
  }

  const preview = previewCardCare(def, targetCopy, { isMaster: useMasterCare });
  if (!preview?.canCare) {
    return { ok: false, reason: preview?.blockedReason || '当前品相无法继续养护' };
  }

  const dustCost = useMasterCare ? 0 : preview.dustCost;
  if (dustCost > 0 && (profile.stardust || 0) < dustCost) {
    return { ok: false, reason: `星尘不足（品相养护需 ${dustCost} 星尘，当前 ${profile.stardust || 0}）` };
  }

  const beforeApp = evaluateCardAppraisal(def, targetCopy);
  const prevCat = beforeApp.wearCategory;
  const oldW = targetCopy.w;
  const cfg = GAME_CONFIG.cardCare || {};

  let nextW;
  if (useMasterCare) {
    const keepRatio = 0.24 + Math.random() * 0.20;
    const floorBps = cfg.masterFloorBps ?? 0;
    nextW = clamp(Math.min(Math.round(oldW * keepRatio), oldW - 22), floorBps, oldW);
  } else {
    const keepRatio = 0.68 + Math.random() * 0.10;
    const floorBps = cfg.floorBps ?? 100;
    nextW = clamp(Math.min(Math.round(oldW * keepRatio), oldW - 20), floorBps, oldW);
  }

  if (dustCost > 0) profile.stardust -= dustCost;
  if (!profile.daily) profile.daily = {};
  if (useMasterCare) {
    profile.daily.masterCareWeek = quota.curWeek;
  } else {
    profile.daily.careDate = quota.today;
    profile.daily.careCount = quota.usedToday + 1;
  }

  targetCopy.w = nextW;
  targetCopy.s = pickUpgradedCenteringSeed(targetCopy.s, (targetCopy.s + 97) & 0xffff);
  if (shouldAutoLockCopy(targetCopy)) {
    targetCopy.l = 1;
  }

  const nextCat = getWearCategoryMeta(nextW).key;
  const crossedCategory = nextCat !== prevCat;
  rec.copies = compactCopiesByCategory(def, rec.copies);
  const survivingCopy =
    rec.copies.find((c) => c.i === targetCopy.i) ||
    rec.copies.find((c) => getWearCategoryMeta(c.w).key === nextCat) ||
    rec.copies[0];
  if (rec.primaryId && !rec.copies.some((c) => c.i === rec.primaryId)) {
    rec.primaryId = survivingCopy?.i;
  }

  const afterApp = evaluateCardAppraisal(def, survivingCopy || targetCopy);
  profile.stats.cardPolishes = (profile.stats.cardPolishes || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);

  return {
    ok: true,
    pack,
    def,
    copy: survivingCopy || targetCopy,
    isMaster: useMasterCare,
    dustCost,
    beforeApp,
    afterApp,
    crossedCategory,
    unlockedAchievements,
  };
}

/** 设为 / 移出「镇馆展柜」（最多陈列 3 张典藏卡） */
export function toggleShowcaseCard(profile, packId, cardId, copyId = null) {
  if (!profile) return { ok: false, reason: '存档未就绪' };
  const pack = getPackById(packId);
  const def = pack?.cards?.find((c) => c.id === cardId);
  if (!pack || !def) return { ok: false, reason: '未找到该卡牌' };

  const st = getPackState(profile, pack.id);
  const rec = st.owned?.[cardId];
  if (!rec) return { ok: false, reason: '请先收录该卡牌后再陈列至镇馆展柜' };

  if (!Array.isArray(profile.showcaseCards)) profile.showcaseCards = [];
  const existIdx = profile.showcaseCards.findIndex((x) => x.packId === pack.id && x.cardId === cardId);

  const resolvedCopyId =
    (copyId && rec.copies?.some((c) => c.i === copyId) ? copyId : getBestCopyForRecord(def, rec)?.i) || '';

  if (existIdx >= 0) {
    // 若同卡切换了不同品相副本，直接更新副本；否则移出展柜
    if (resolvedCopyId && profile.showcaseCards[existIdx].copyId !== resolvedCopyId && copyId) {
      profile.showcaseCards[existIdx] = { packId: pack.id, cardId, copyId: resolvedCopyId };
      profile.updatedAt = Date.now();
      return { ok: true, action: 'updated', pinned: true, showcaseCards: profile.showcaseCards, unlockedAchievements: [] };
    }
    profile.showcaseCards.splice(existIdx, 1);
    profile.updatedAt = Date.now();
    return { ok: true, action: 'removed', pinned: false, showcaseCards: profile.showcaseCards, unlockedAchievements: [] };
  }

  if (profile.showcaseCards.length >= 3) {
    return { ok: false, reason: '镇馆展柜最多陈列 3 张典藏卡，请先在「我的展柜」移出 1 张' };
  }

  profile.showcaseCards.push({ packId: pack.id, cardId, copyId: resolvedCopyId });
  profile.stats.socialInteractions = (profile.stats.socialInteractions || 0) + 1;
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return {
    ok: true,
    action: 'pinned',
    pinned: true,
    showcaseCards: profile.showcaseCards,
    unlockedAchievements,
  };
}

/** ADMIN 测试工具：一键为当前卡包注入全套五档演示品相（10★ 黑金 / 10 金标 / 9 崭新 / 7 轻痕 / 5 战痕 / R10 遗物 / 5.20% 靓号） */
export function seedDemoFiveTierGrades(profile, packId) {
  const pack = getPackById(packId);
  if (!pack || !pack.cards?.length) return { ok: false, reason: '未找到目标卡包' };
  const st = getPackState(profile, pack.id);
  const hero =
    pack.cards.find((c) => c.rarity === 'live') ||
    pack.cards.find((c) => c.rarity === 'secret') ||
    pack.cards[0];
  const second = pack.cards.find((c) => c.id !== hero.id && (c.rarity === 'secret' || c.rarity === 'ultra')) || pack.cards[1];
  const third = pack.cards.find((c) => c.id !== hero.id && c.id !== second?.id) || pack.cards[2];

  const heroCopies = [
    createCardCopy({ wearBps: 5, seed: 2, foilCode: 2, locked: true }), // 10★ 黑金无瑕
    createCardCopy({ wearBps: 260, seed: 1024, foilCode: 2, locked: false }), // 9 崭新
    createCardCopy({ wearBps: 1580, seed: 2048, foilCode: 1, locked: false }), // 7 轻痕
    createCardCopy({ wearBps: 5240, seed: 4096, foilCode: 1, locked: false }), // 5 战痕
    createCardCopy({ wearBps: 9935, seed: 7777, foilCode: 2, locked: true }), // R10 千年遗物
  ];
  st.owned[hero.id] = {
    count: Math.max(5, Number(st.owned[hero.id]?.count) || 0),
    foils: ['逆闪异画', '棱镜星尘'],
    copies: compactCopiesByCategory(hero, heroCopies),
  };

  if (second) {
    const secCopies = [
      createCardCopy({ wearBps: 42, seed: 18, foilCode: 2, locked: true }), // 10 璀璨金标
      createCardCopy({ wearBps: 520, seed: 520, foilCode: 1, locked: true }), // 5.20% 靓号崭新
    ];
    st.owned[second.id] = {
      count: Math.max(2, Number(st.owned[second.id]?.count) || 0),
      foils: ['逆闪异画', '棱镜星尘'],
      copies: compactCopiesByCategory(second, secCopies),
    };
  }
  if (third) {
    const thirdCopies = [
      createCardCopy({ wearBps: 9920, seed: 333, foilCode: 1, locked: true }), // R10 千年遗物
      createCardCopy({ wearBps: 185, seed: 77, foilCode: 0, locked: false }), // 1.85% 9 银标（可直接测大师精修冲 10★）
    ];
    st.owned[third.id] = {
      count: Math.max(2, Number(st.owned[third.id]?.count) || 0),
      foils: ['逆闪异画'],
      copies: compactCopiesByCategory(third, thirdCopies),
    };
  }

  profile.unlocks.grading = true;
  profile.unlocks.socialHub = true;
  profile.updatedAt = Date.now();
  evaluateAchievements(profile);
  return { ok: true, pack, hero, second, third };
}


