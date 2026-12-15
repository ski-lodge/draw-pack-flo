/**
 * 轻松养成与情绪价值核心规则引擎：
 * - 每日登录连签 + 每日 1 包自动补给（可囤积至上限 20 包）
 * - 每日首次 NFC 碰一碰随机奖励 & 首次触碰专属赠礼纪念信笺
 * - 重复卡自动凝结「星尘」+ 星尘工坊兑换 + 3D 展台异画闪膜永久升华
 * - 典藏册「心愿单定轨（60% 定向 UP）」+ 3D 展台「本命守护卡」时段陪伴寄语
 * - 24 支鎏金命运签票手札 & 5 阶藏家头衔晋升 & 18 项里程碑成就
 */

import { FOIL_VARIANTS, RARITY_META } from '../cards-config.js';
import {
  ACHIEVEMENTS,
  BUFF_META,
  COLLECTOR_RANKS,
  COMPANION_LINES,
  GAME_CONFIG,
} from '../config/game-config.js';
import { getAllPacks, getPackById } from '../packs-registry.js';
import { pickOne } from '../physics.js';
import { daysBetween, todayKey } from './date-utils.js';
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

function applyReward(profile, reward, { allowExceedCap = true } = {}) {
  const maxStock = GAME_CONFIG.tickets.maxStock;
  if (reward.tickets) {
    profile.tickets = allowExceedCap
      ? profile.tickets + reward.tickets
      : Math.min(maxStock, profile.tickets + reward.tickets);
  }
  if (reward.type === 'ticket') {
    profile.tickets = allowExceedCap
      ? profile.tickets + reward.amount
      : Math.min(maxStock, profile.tickets + reward.amount);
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

/** 刷新派生统计项（集齐套数、跨系列探索数、本命绑定状态） */
export function refreshDerivedStats(profile) {
  let completed = 0;
  let explored = 0;
  for (const pack of getAllPacks()) {
    const st = profile.packs[pack.id];
    if (!st) continue;
    const ownedIds = Object.keys(st.owned);
    if (ownedIds.length > 0) explored += 1;
    if (pack.cards.length > 0 && pack.cards.every((c) => ownedIds.includes(c.id))) {
      completed += 1;
    }
  }
  profile.stats.completedSets = Math.max(profile.stats.completedSets || 0, completed);
  profile.stats.packsExplored = Math.max(profile.stats.packsExplored || 0, explored);
  profile.stats.hasFavorite = Math.max(
    profile.stats.hasFavorite || 0,
    profile.favoriteCard ? 1 : 0
  );
}

/** 检测新解锁成就并自动发放奖励 */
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
  const score = totalUniqueCards * 2 + achCount * 5 + totalLiveCards * 4;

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

  const hour = new Date().getHours();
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
  // 按日期稳定选择当日寄语，避免每刷新一次跳变
  const daySeed = todayKey().split('-').reduce((s, n) => s + Number(n), 0);
  const line = lines[daySeed % lines.length];

  return {
    card,
    pack,
    periodLabel,
    line,
  };
}

/** 每日签到、自动补给（上限 20 包）与每日首次 NFC 碰一碰随机奖励结算 */
export function settleDailyAndNfc(profile, { isNfc = false } = {}) {
  const today = todayKey();
  const maxStock = GAME_CONFIG.tickets.maxStock;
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
    profile.tickets = Math.min(maxStock, profile.tickets + add);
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
    const before = profile.tickets;
    profile.tickets = Math.min(maxStock, before + rawSupply);
    events.dailyAdded = Math.max(0, profile.tickets - before);
    events.cappedAtMax = before >= maxStock;
    profile.daily.lastSupplyDate = today;
    dirty = true;
  }

  if (isNfc) {
    if (GAME_CONFIG.giftLetter?.enabled && !profile.giftLetterSeen) {
      profile.giftLetterSeen = true;
      events.shouldOpenGiftLetter = true;
      dirty = true;
    }
    if (profile.daily.lastNfcDate !== today) {
      const pool =
        profile.tickets >= maxStock
          ? GAME_CONFIG.nfc.rewards.filter((r) => r.type !== 'ticket')
          : GAME_CONFIG.nfc.rewards;
      const chosen = rollWeightedReward(pool.length ? pool : GAME_CONFIG.nfc.rewards);
      applyReward(profile, chosen, { allowExceedCap: true });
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

/** 生成拆包前快照（供「后悔卡」无损回退整包、星尘、心愿与保底） */
export function createPrePullSnapshot(profile, packId, ticketCost = 1) {
  const st = getPackState(profile, packId);
  return {
    packId,
    ticketCost,
    stardustBefore: profile.stardust || 0,
    wishesJson: JSON.stringify(profile.wishes || {}),
    packStateJson: JSON.stringify(st),
    statsJson: JSON.stringify(profile.stats),
  };
}

export function consumeRegretAndRollback(profile, snapshot) {
  if (!snapshot || (profile.buffs.regret || 0) <= 0) return false;
  profile.buffs.regret -= 1;
  profile.tickets = (profile.tickets || 0) + (snapshot.ticketCost ?? 1);
  profile.stardust = snapshot.stardustBefore ?? profile.stardust;
  profile.wishes = JSON.parse(snapshot.wishesJson || '{}');
  profile.packs[snapshot.packId] = JSON.parse(snapshot.packStateJson);
  profile.stats = JSON.parse(snapshot.statsJson);
  profile.stats.regretUsed = (profile.stats.regretUsed || 0) + 1;
  profile.updatedAt = Date.now();
  return true;
}

/** 撕开卡包瞬间结算：扣减库存、推进大小保底、生成当日鎏金签票并归档至手札 */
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

  if (packRoll.isGodPack) {
    profile.stats.godPacks = (profile.stats.godPacks || 0) + 1;
  }
  for (const { def } of packRoll.entries) {
    if (def.rarity === 'live') profile.stats.liveHits = (profile.stats.liveHits || 0) + 1;
    if (def.rarity === 'secret') profile.stats.secretHits = (profile.stats.secretHits || 0) + 1;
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
    const tier =
      packRoll.maxRank >= 6 || packRoll.isGodPack
        ? 'legend'
        : packRoll.maxRank >= 4
          ? 'great'
          : packRoll.maxRank === 3
            ? 'good'
            : 'calm';
    const picked = pickOne(GAME_CONFIG.fortunes[tier]);
    firstPullFortune = {
      date: today,
      tier,
      seal: picked.seal,
      text: picked.text,
      todo: picked.todo,
    };
    profile.daily.lastFortuneDate = today;
    profile.daily.lastFortune = firstPullFortune;

    profile.fortuneHistory = [
      firstPullFortune,
      ...(profile.fortuneHistory || []).filter((h) => h.date !== today),
    ].slice(0, 16);
  }

  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { firstPullFortune, unlockedAchievements };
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
  profile.updatedAt = Date.now();
  return { ok: true, item };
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
  return { ok: true, variant };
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
