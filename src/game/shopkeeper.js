/**
 * 卡牌店老板动态交互引擎（严格沿用卡包盒 3 天解锁条件）
 * 功能：
 *   1. 第 3 天初解锁专属见面礼（「哟呵，这孩子第三天来了，快来快来，送你一包！」+1 补充包）
 *   2. 基于真实上下文的多维动态问候：断签回归、节日、上线时段、上包/连黑/保底/收集度、好友 Buff 引荐八卦
 *   3. 随机奖励（「老板心情好送你 XX」每日限 1 次 + 「偷偷告诉你」卡盒真内幕/秘密线索每日限 1 次）
 *   4. 惩罚与赔礼复工系统（同轮疯狂摇包/换包达阈值触发老板气到打烊，当天禁止抽卡；花星尘赔礼即可重开并触发新语音+傲娇台词）
 *   5. 熟客好感度称呼成长与防复读队列
 */

import { ACHIEVEMENTS, BUFF_META, GAME_CONFIG, getAchievementHint } from '../config/game-config.js';
import {
  CASUAL_CHAT_LINES,
  CLOSED_REJECT_LINES,
  COMEBACK_GREETINGS,
  DAY3_UNLOCK_DIALOGUE,
  FESTIVAL_GREETINGS,
  FRIEND_GOSSIP_LINES,
  HISTORY_LINES,
  MOOD_GIFT_LINES,
  REOPEN_DIALOGUES,
  REOPEN_LOOP_LINES,
  SECRET_TIP_LINES,
  SHOPKEEPER_CONFIG,
  STRIKE_CLOSE_LINES,
  TIME_GREETINGS,
  getRemoteShopkeeperLines,
} from '../config/shopkeeper-lines.js';
import { currentLocalHour, detectFestivalToday, todayKey } from './date-utils.js';
import { evaluateAchievements, isPackBoxUnlocked, recordDailyBuffObtained } from './engine.js';

export const DAILY_AFFINITY_CAP = 24;

export const SHOPKEEPER_AFFINITY_SOURCES = {
  greet: { label: '到店问候', points: 4, maxCount: 1 },
  pull: { label: '抽卡打卡', points: 6, maxCount: 1 },
  chat: { label: '柜台闲聊', points: 3, maxCount: 2 },
  share: { label: '好运分享', points: 5, maxCount: 1 },
  friend: { label: '好友口碑', points: 3, maxCount: 1 },
  intel: { label: '打听情报', points: 2, maxCount: 1 },
  reopen: { label: '赔礼复工', points: 4, maxCount: 1 },
};

/** 累计抽卡天数里程碑（长期游玩的忠实度奖励，受控防暴涨） */
export const PULL_DAY_MILESTONES = [
  { days: 7, bonus: 15, label: '七日熟客' },
  { days: 15, bonus: 25, label: '半月常驻' },
  { days: 30, bonus: 40, label: '满月藏友' },
  { days: 60, bonus: 60, label: '双月知交' },
  { days: 100, bonus: 80, label: '百日挚友' },
];

/**
 * 6 阶长线店老板好感度成长曲线（每日上限 24 点，常规日活约 12~18 点，完整满级约 100~150 天）
 * 等级越高，每日可打听的情报精度越高、每日照拂奖励越丰厚
 */
export const SHOPKEEPER_AFFINITY_LEVELS = [
  {
    level: 1,
    min: 0,
    title: '初识',
    callName: '客人',
    intelTitle: '基础账本提示',
    intelSummary: '保底余量提醒与心愿定轨建议',
    rewardTitle: '初识茶水礼',
    rewardSummary: '每日 +10 星尘',
  },
  {
    level: 2,
    min: 120,
    title: '熟客',
    callName: '熟面孔',
    intelTitle: '手感掂包提示',
    intelSummary: '指出卡盒中手感最沉的 1 个槽位',
    rewardTitle: '熟客小礼',
    rewardSummary: '每日 +15 星尘，小概率加赠幸运加持',
  },
  {
    level: 3,
    min: 360,
    title: '常客',
    callName: '老主顾',
    intelTitle: '精选槽位 + 秘闻',
    intelSummary: '锁定卡盒最佳包位并附赠隐藏成就线索',
    rewardTitle: '常客厚礼',
    rewardSummary: '每日 +22 星尘，较高概率加赠幸运加持',
  },
  {
    level: 4,
    min: 780,
    title: '知交',
    callName: '知交',
    intelTitle: '卡盒稀有度透视',
    intelSummary: '点明最佳包位及确切最高稀有度档位 + 秘闻',
    rewardTitle: '知交礼遇',
    rewardSummary: '每日 +30 星尘，概率加赠后悔卡或补充包',
  },
  {
    level: 5,
    min: 1450,
    title: '挚友',
    callName: '老友',
    intelTitle: '双槽深度透视',
    intelSummary: '透视卡盒前 2 佳包位档位与保底策略建言',
    rewardTitle: '挚友厚礼',
    rewardSummary: '每日 +40 星尘，高概率加赠补充包 / 稀世道具',
  },
  {
    level: 6,
    min: 2400,
    title: '镇店贵宾',
    callName: '贵客',
    intelTitle: '镇店全盒密报',
    intelSummary: '公开当前卡盒全部包位稀有度倾向 + 独家秘闻',
    rewardTitle: '镇店私藏礼',
    rewardSummary: '每日 +55 星尘，每 3 天保底赠补充包（概率升级欧皇包）',
  },
];

const RANK_CN_LABEL = {
  1: '常驻',
  2: '稀有',
  3: '全息',
  4: '鎏金超稀有',
  5: '秘藏',
  6: '极光动态 LIVE',
};

function createEmptyDailyQuota(dateStr) {
  return {
    date: dateStr,
    earned: 0,
    greeted: false,
    pulled: false,
    chatCount: 0,
    shared: false,
    receivedFriend: false,
    intelUsed: false,
    dailyGiftClaimed: false,
    reopened: false,
  };
}

export function ensureShopkeeperState(profile, now = new Date()) {
  if (!profile.shopkeeper || typeof profile.shopkeeper !== 'object') {
    profile.shopkeeper = {};
  }
  const sk = profile.shopkeeper;
  if (typeof sk.day3GiftClaimed !== 'boolean') sk.day3GiftClaimed = false;
  if (sk.lastGreetDate === undefined) sk.lastGreetDate = null;
  if (sk.lastMoodGiftDate === undefined) sk.lastMoodGiftDate = null;
  if (sk.lastSecretDate === undefined) sk.lastSecretDate = null;
  if (sk.closedDate === undefined) sk.closedDate = null;
  if (sk.reopenedDate === undefined) sk.reopenedDate = null;
  sk.reopenCount = Math.max(0, Number(sk.reopenCount) || 0);
  sk.strikeCount = Math.max(0, Number(sk.strikeCount) || 0);
  sk.affinity = Math.max(0, Math.round(Number(sk.affinity) || 0));
  sk.pullDays = Math.max(0, Math.round(Number(sk.pullDays) || 0));
  if (sk.lastPullDayDate === undefined) sk.lastPullDayDate = null;
  sk.shareDays = Math.max(0, Math.round(Number(sk.shareDays) || 0));
  if (sk.lastShareDayDate === undefined) sk.lastShareDayDate = null;
  sk.totalChats = Math.max(0, Math.round(Number(sk.totalChats) || 0));
  sk.dailyGiftCount = Math.max(0, Math.round(Number(sk.dailyGiftCount) || 0));
  if (!Array.isArray(sk.claimedPullDayMilestones)) sk.claimedPullDayMilestones = [];
  if (sk.todayIntel === undefined) sk.todayIntel = null;
  sk.dryStreak = Math.max(0, Number(sk.dryStreak) || 0);
  if (!Array.isArray(sk.recentLineIds)) sk.recentLineIds = [];
  if (sk.lastPull === undefined) sk.lastPull = null;
  if (sk.todayFriendRef === undefined) sk.todayFriendRef = null;

  const today = todayKey(now);
  if (!sk.daily || typeof sk.daily !== 'object' || sk.daily.date !== today) {
    const fresh = createEmptyDailyQuota(today);
    // 兼容从旧字段同步当日已领取/已问候状态
    if (sk.lastGreetDate === today) fresh.greeted = true;
    if (sk.lastMoodGiftDate === today) fresh.dailyGiftClaimed = true;
    if (sk.lastSecretDate === today) fresh.intelUsed = true;
    if (sk.lastPullDayDate === today) fresh.pulled = true;
    if (sk.lastShareDayDate === today) fresh.shared = true;
    sk.daily = fresh;
  } else {
    sk.daily.earned = Math.max(0, Math.min(DAILY_AFFINITY_CAP, Math.round(Number(sk.daily.earned) || 0)));
    sk.daily.chatCount = Math.max(0, Math.round(Number(sk.daily.chatCount) || 0));
    sk.daily.greeted = Boolean(sk.daily.greeted || sk.lastGreetDate === today);
    sk.daily.dailyGiftClaimed = Boolean(sk.daily.dailyGiftClaimed || sk.lastMoodGiftDate === today);
    sk.daily.intelUsed = Boolean(sk.daily.intelUsed || sk.lastSecretDate === today);
    sk.daily.pulled = Boolean(sk.daily.pulled || sk.lastPullDayDate === today);
    sk.daily.shared = Boolean(sk.daily.shared || sk.lastShareDayDate === today);
    sk.daily.receivedFriend = Boolean(sk.daily.receivedFriend);
    sk.daily.reopened = Boolean(sk.daily.reopened || sk.reopenedDate === today);
  }
  if (sk.todayIntel && sk.todayIntel.date !== today) {
    sk.todayIntel = null;
  }
  return sk;
}

export function getShopkeeperAffinityInfo(profile, now = new Date()) {
  const sk = ensureShopkeeperState(profile, now);
  const points = sk.affinity;
  let curIdx = 0;
  for (let i = 0; i < SHOPKEEPER_AFFINITY_LEVELS.length; i++) {
    if (points >= SHOPKEEPER_AFFINITY_LEVELS[i].min) curIdx = i;
  }
  const current = SHOPKEEPER_AFFINITY_LEVELS[curIdx];
  const next = SHOPKEEPER_AFFINITY_LEVELS[curIdx + 1] || null;
  const span = next ? Math.max(1, next.min - current.min) : 1;
  const inTier = next ? Math.max(0, points - current.min) : span;
  const pct = next ? Math.min(100, Math.round((inTier / span) * 100)) : 100;
  const daily = sk.daily;
  const remainingToday = Math.max(0, DAILY_AFFINITY_CAP - daily.earned);
  const nextMilestone =
    PULL_DAY_MILESTONES.find((m) => !sk.claimedPullDayMilestones.includes(m.days)) || null;

  return {
    points,
    level: current.level,
    current,
    next,
    inTier,
    span,
    toNext: next ? Math.max(0, next.min - points) : 0,
    pct,
    isMax: !next,
    dailyEarned: daily.earned,
    dailyCap: DAILY_AFFINITY_CAP,
    remainingToday,
    pullDays: sk.pullDays,
    shareDays: sk.shareDays,
    totalChats: sk.totalChats,
    dailyGiftCount: sk.dailyGiftCount,
    nextMilestone,
    daily,
    todayIntel: sk.todayIntel?.date === todayKey(now) ? sk.todayIntel : null,
    canClaimDailyGift: !daily.dailyGiftClaimed,
    canConsultIntel: !daily.intelUsed,
    canChatForAffinity: daily.chatCount < SHOPKEEPER_AFFINITY_SOURCES.chat.maxCount && remainingToday > 0,
    packBoxUnlocked: isPackBoxUnlocked(profile),
  };
}

/** 统一受控好感度发放：严格遵守每日 24 点上限，返回实际入账点数与升级信号 */
function addDailyCappedAffinity(profile, amount, now = new Date(), { bypassDailyCap = false } = {}) {
  const sk = ensureShopkeeperState(profile, now);
  const prevInfo = getShopkeeperAffinityInfo(profile, now);
  const want = Math.max(0, Math.round(Number(amount) || 0));
  let added = want;
  if (!bypassDailyCap) {
    const rem = Math.max(0, DAILY_AFFINITY_CAP - sk.daily.earned);
    added = Math.min(rem, want);
    sk.daily.earned += added;
  }
  if (added > 0) {
    sk.affinity += added;
  }
  const nextInfo = getShopkeeperAffinityInfo(profile, now);
  return {
    added,
    capped: !bypassDailyCap && added < want,
    dailyEarned: sk.daily.earned,
    dailyCap: DAILY_AFFINITY_CAP,
    prevLevel: prevInfo.level,
    nextLevel: nextInfo.level,
    leveledUp: nextInfo.level > prevInfo.level,
    levelMeta: nextInfo.current,
  };
}

export function isShopClosedToday(profile, now = new Date()) {
  if (!profile || !isPackBoxUnlocked(profile)) return false;
  return profile?.shopkeeper?.closedDate === todayKey(now);
}

export function getCustomerTitle(profile) {
  return getShopkeeperAffinityInfo(profile).current.callName;
}

/** 精简好感度段位徽章（2~4 字短签 + 等级，绝不挤压气泡顶栏） */
export function getAffinityBadge(profile) {
  const info = getShopkeeperAffinityInfo(profile);
  return `Lv.${info.level} ${info.current.title}`;
}

function fillTemplate(str, vars = {}) {
  return String(str || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
}

function pickFreshLine(profile, list) {
  if (!Array.isArray(list) || !list.length) return null;
  const sk = ensureShopkeeperState(profile);
  const recent = new Set(sk.recentLineIds || []);
  const fresh = list.filter((x) => !x.id || !recent.has(x.id));
  const pool = fresh.length ? fresh : list;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  if (chosen?.id) {
    sk.recentLineIds = [chosen.id, ...(sk.recentLineIds || []).filter((id) => id !== chosen.id)].slice(0, 18);
  }
  return chosen;
}

function getTimeBucket(hour) {
  if (hour >= 0 && hour < 5) return 'lateNight';
  if (hour >= 5 && hour < 9) return 'earlyMorning';
  if (hour >= 9 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 15) return 'noon';
  if (hour >= 15 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 21) return 'evening';
  return 'night';
}

function grantShopkeeperReward(profile, rewardSpec, sourceLabel = '卡牌店老板照拂礼遇') {
  if (!rewardSpec) return { label: '', unlockedAchievements: [] };
  const specs = Array.isArray(rewardSpec) ? rewardSpec : [rewardSpec];
  const labels = [];
  for (const spec of specs) {
    if (!spec) continue;
    if (spec.type === 'ticket') {
      const amt = Math.max(1, Number(spec.amount) || 1);
      profile.tickets = (profile.tickets || 0) + amt;
      labels.push(`补充包 +${amt}`);
    } else if (spec.type === 'stardust') {
      const amt = Math.max(1, Number(spec.amount) || 10);
      profile.stardust = (profile.stardust || 0) + amt;
      profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + amt;
      labels.push(`璀璨星尘 +${amt}`);
    } else if (spec.type === 'buff' && BUFF_META[spec.buff]) {
      const amt = Math.max(1, Number(spec.amount) || 1);
      profile.buffs[spec.buff] = (profile.buffs[spec.buff] || 0) + amt;
      recordDailyBuffObtained(profile, spec.buff, amt, sourceLabel);
      labels.push(`${BUFF_META[spec.buff].name} ×${amt}`);
    }
  }
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { label: labels.join(' + '), unlockedAchievements };
}

/** 按好感度等级发放差异化每日照拂奖励（等级越高越丰厚） */
function rollLevelScaledGiftSpecs(level = 1, dailyGiftCount = 1) {
  const lv = Math.max(1, Math.min(6, Number(level) || 1));
  if (lv === 1) {
    return [{ type: 'stardust', amount: 10 }];
  }
  if (lv === 2) {
    const out = [{ type: 'stardust', amount: 15 }];
    if (Math.random() < 0.22) out.push({ type: 'buff', buff: 'luck', amount: 1 });
    return out;
  }
  if (lv === 3) {
    const out = [{ type: 'stardust', amount: 22 }];
    const r = Math.random();
    if (r < 0.22) out.push({ type: 'buff', buff: 'luck', amount: 1 });
    else if (r < 0.38) out.push({ type: 'buff', buff: 'wish', amount: 1 });
    return out;
  }
  if (lv === 4) {
    const out = [{ type: 'stardust', amount: 30 }];
    const r = Math.random();
    if (r < 0.18) out.push({ type: 'buff', buff: 'regret', amount: 1 });
    else if (r < 0.32) out.push({ type: 'buff', buff: 'wish', amount: 1 });
    else if (r < 0.48) out.push({ type: 'ticket', amount: 1 });
    return out;
  }
  if (lv === 5) {
    const out = [{ type: 'stardust', amount: 40 }];
    const r = Math.random();
    if (r < 0.22) out.push({ type: 'ticket', amount: 1 });
    else if (r < 0.36) out.push({ type: 'buff', buff: 'regret', amount: 1 });
    else if (r < 0.50) out.push({ type: 'buff', buff: 'wish', amount: 1 });
    else if (r < 0.62) out.push({ type: 'buff', buff: 'luck', amount: 1 });
    return out;
  }
  // Lv.6 镇店贵宾：每日 55 星尘 + 每 3 次保底送补充包（20% 惊喜升级欧皇全闪包）
  const out = [{ type: 'stardust', amount: 55 }];
  if (dailyGiftCount % 3 === 0) {
    if (Math.random() < 0.2) out.push({ type: 'buff', buff: 'god', amount: 1 });
    else out.push({ type: 'ticket', amount: 1 });
  } else {
    const r = Math.random();
    if (r < 0.20) out.push({ type: 'buff', buff: 'regret', amount: 1 });
    else if (r < 0.38) out.push({ type: 'buff', buff: 'wish', amount: 1 });
    else if (r < 0.56) out.push({ type: 'buff', buff: 'luck', amount: 1 });
  }
  return out;
}

function resolveFriendMoodFallback(senderName = '') {
  let hash = 0;
  for (let i = 0; i < senderName.length; i++) hash = (hash * 31 + senderName.charCodeAt(i)) >>> 0;
  return hash % 2 === 0 ? 'white' : 'black';
}

/** 记录玩家主动分享好运给好友（写入分享天数并结算当日分享好感） */
export function recordShareForShopkeeper(profile, now = new Date()) {
  if (!profile) return { added: 0 };
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);
  if (sk.lastShareDayDate !== today) {
    sk.lastShareDayDate = today;
    sk.shareDays = (sk.shareDays || 0) + 1;
  }
  if (sk.daily.shared) {
    return { added: 0, alreadyToday: true };
  }
  sk.daily.shared = true;
  return addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.share.points, now);
}

/** 记录好友好运 Buff 引荐上下文（当天收到或激活好友口令时写入并计入好友口碑好感） */
export function recordFriendReferralForShopkeeper(profile, item, now = new Date()) {
  if (!profile || !item) return { added: 0 };
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);
  sk.todayFriendRef = {
    date: today,
    senderName: String(item.senderName || '神秘好友').slice(0, 18),
    friendCard: String(item.friendCard || '').slice(0, 20),
    luckMood: item.luckMood || resolveFriendMoodFallback(item.senderName || ''),
    buff: item.buff || 'luck',
    greeted: false,
  };
  if (!sk.daily.receivedFriend) {
    sk.daily.receivedFriend = true;
    return addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.friend.points, now);
  }
  return { added: 0 };
}

/** 构造好友引荐八卦对话 */
export function buildFriendReferralDialogue(profile, now = new Date()) {
  if (!isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile, now);
  const ref = sk.todayFriendRef;
  const today = todayKey(now);
  if (!ref || ref.date !== today || ref.greeted) return null;

  ref.greeted = true;
  if (!sk.daily.receivedFriend) {
    sk.daily.receivedFriend = true;
    addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.friend.points, now);
  }

  let pool = FRIEND_GOSSIP_LINES.white;
  if (ref.friendCard) {
    pool = FRIEND_GOSSIP_LINES.withCard;
  } else if (ref.luckMood === 'black') {
    pool = FRIEND_GOSSIP_LINES.black;
  }
  const picked = pickFreshLine(profile, pool);
  return {
    mood: 'reaction',
    badge: '引荐',
    text: fillTemplate(picked.text, {
      friend: ref.senderName,
      card: ref.friendCard || '鎏金大卡',
    }),
    durationMs: 6600,
    dirty: true,
  };
}

/** 记录每一包的抽卡战绩、每日抽卡天数打卡及长期里程碑好感 */
export function recordPullForShopkeeper(
  profile,
  { packId, packName, topRarity, topRank, topCardCn, isGod, isDoubleHigh },
  now = new Date()
) {
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);
  sk.lastPull = {
    date: today,
    packId,
    packName,
    topRarity,
    topRank,
    topCardCn: topCardCn || '',
    isGod: Boolean(isGod),
    isDoubleHigh: Boolean(isDoubleHigh),
  };
  if (isGod || topRank >= 4) {
    sk.dryStreak = 0;
  } else {
    sk.dryStreak = (sk.dryStreak || 0) + 1;
  }

  let affinityGain = 0;
  let milestoneHit = null;
  if (sk.lastPullDayDate !== today) {
    sk.lastPullDayDate = today;
    sk.pullDays = (sk.pullDays || 0) + 1;
    // 检测累计抽卡天数里程碑（防暴涨的一次性长期忠实度嘉奖）
    for (const m of PULL_DAY_MILESTONES) {
      if (sk.pullDays >= m.days && !sk.claimedPullDayMilestones.includes(m.days)) {
        sk.claimedPullDayMilestones.push(m.days);
        addDailyCappedAffinity(profile, m.bonus, now, { bypassDailyCap: true });
        milestoneHit = m;
      }
    }
  }
  if (!sk.daily.pulled) {
    sk.daily.pulled = true;
    const res = addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.pull.points, now);
    affinityGain = res.added;
  }
  return { affinityGain, milestoneHit, pullDays: sk.pullDays };
}

/** 计算当日进入抽卡台时的动态老板问候（含第 3 天初解锁送包彩蛋、好友引荐、断签、节日、战绩与时段） */
export function evaluateShopkeeperArrival(
  profile,
  {
    missedDays = 0,
    activePack = null,
    packState = null,
    now = new Date(),
  } = {}
) {
  if (!profile) return null;
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);

  // 未满 3 天前也自动计入每日到店问候好感（静默累积，不打扰新手前两天引导）
  if (!isPackBoxUnlocked(profile)) {
    if (!sk.daily.greeted) {
      sk.daily.greeted = true;
      sk.lastGreetDate = today;
      addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.greet.points, now);
    }
    return null;
  }

  // 0. 若当日已因过度摇包被老板打烊，直接提示打烊状态
  if (isShopClosedToday(profile, now)) {
    return buildShopClosedDialogue(profile);
  }

  // 1. 最高优先级：第 3 天刚解锁卡盒时的专属见面礼（永久仅触发 1 次，送 +1 补充包并解锁摇包听声 + 听声鉴卡！）
  if (!profile.unlocks || typeof profile.unlocks !== 'object') {
    profile.unlocks = { shake: false, shakeParticles: false, guidedFeatures: [] };
  }
  const newlyUnlockedFeatures = [];
  if (!sk.day3GiftClaimed) {
    sk.day3GiftClaimed = true;
    sk.lastGreetDate = today;
    if (!sk.daily.greeted) {
      sk.daily.greeted = true;
      addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.greet.points, now);
    }
    // 首次开柜见面礼额外赠送 12 点好感（一次性里程碑）
    addDailyCappedAffinity(profile, 12, now, { bypassDailyCap: true });
    if (!profile.unlocks.shake) {
      profile.unlocks.shake = true;
      newlyUnlockedFeatures.push('packBox', 'shake', 'soundChallenge');
    }
    const grant = grantShopkeeperReward(profile, { type: 'ticket', amount: 1 }, '第3天熟客见面礼');
    return {
      mood: 'gift',
      badge: DAY3_UNLOCK_DIALOGUE.badge,
      rewardLabel: grant.label,
      text: DAY3_UNLOCK_DIALOGUE.text,
      voiceText: DAY3_UNLOCK_DIALOGUE.voiceText,
      sfx: 'shopWelcome',
      durationMs: 8000,
      newlyUnlockedFeatures,
      unlockedAchievements: grant.unlockedAchievements,
      dirty: true,
    };
  }

  // 1b. 兼容已解锁卡盒但尚未解锁摇包听声的老存档：老板补发提示并触发引导
  if (!profile.unlocks.shake) {
    profile.unlocks.shake = true;
    sk.lastGreetDate = today;
    if (!sk.daily.greeted) {
      sk.daily.greeted = true;
      addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.greet.points, now);
    }
    newlyUnlockedFeatures.push('shake', 'soundChallenge');
    return {
      mood: 'gift',
      badge: '新技能',
      rewardLabel: '摇包听声 + 听声鉴卡',
      text: '差点忘了教你这招！点右侧摇包图标就能听声辨卡，下面还新开了【听声鉴卡】试音室，快去试试耳力吧～',
      voiceText: '摇包听声和听声鉴卡已经为你解锁啦！',
      sfx: 'shopWelcome',
      durationMs: 7400,
      newlyUnlockedFeatures,
      dirty: true,
    };
  }

  // 2. 若当天刚收到/激活好友好运 Buff 且尚未八卦过，优先触发熟人引荐彩蛋
  const friendDlg = buildFriendReferralDialogue(profile, now);
  if (friendDlg) {
    return { ...friendDlg, sfx: 'shopBell' };
  }

  // 3. 当日首次上线问候（每天自动弹出 1 次，避免切界面反复刷屏）
  if (sk.lastGreetDate === today) return null;
  sk.lastGreetDate = today;
  if (!sk.daily.greeted) {
    sk.daily.greeted = true;
    addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.greet.points, now);
  }

  const title = getCustomerTitle(profile);

  // 3a. 离线多日回归关怀（>=5 天额外附赠 20 星尘回店茶水费）
  if (missedDays >= SHOPKEEPER_CONFIG.comebackGiftDays) {
    const line = pickFreshLine(profile, COMEBACK_GREETINGS.longAway);
    const grant = grantShopkeeperReward(profile, { type: 'stardust', amount: 20 }, '老板回店茶水礼');
    return {
      mood: 'gift',
      badge: '久别重逢',
      rewardLabel: grant.label,
      text: fillTemplate(line.text, { title, days: missedDays }),
      sfx: 'shopWelcome',
      durationMs: 7200,
      unlockedAchievements: grant.unlockedAchievements,
      dirty: true,
    };
  }
  if (missedDays >= 2) {
    const line = pickFreshLine(profile, COMEBACK_GREETINGS.fewDays);
    return {
      mood: 'normal',
      badge: '熟客回归',
      text: fillTemplate(line.text, { title, days: missedDays }),
      sfx: 'shopBell',
      durationMs: 6200,
      dirty: true,
    };
  }
  if (missedDays === 1) {
    const line = pickFreshLine(profile, COMEBACK_GREETINGS.oneDay);
    return {
      mood: 'normal',
      badge: '昨日小别',
      text: fillTemplate(line.text, { title }),
      sfx: 'shopBell',
      durationMs: 5800,
      dirty: true,
    };
  }

  // 3b. 当日节日专属问候 + 老板节日小礼
  const fest = detectFestivalToday(now);
  if (fest) {
    const fLine = FESTIVAL_GREETINGS[fest.key] || FESTIVAL_GREETINGS.default;
    let rewardLabel = '';
    let unlockedAchievements = [];
    if (sk.lastMoodGiftDate !== today) {
      sk.lastMoodGiftDate = today;
      sk.daily.dailyGiftClaimed = true;
      sk.dailyGiftCount += 1;
      const grant = grantShopkeeperReward(profile, { type: 'stardust', amount: 15 }, `${fest.name}老板心意`);
      rewardLabel = grant.label;
      unlockedAchievements = grant.unlockedAchievements;
    }
    return {
      mood: rewardLabel ? 'gift' : 'reaction',
      badge: fest.name,
      rewardLabel,
      text: fLine.text,
      sfx: 'shopWelcome',
      durationMs: 6800,
      unlockedAchievements,
      dirty: true,
    };
  }

  // 3c. 上一包高光 / 连黑 / 临近保底 / 图鉴临近集齐点评
  const hardLeft = Math.max(1, (GAME_CONFIG.pity?.hard?.threshold || 15) - (packState?.pity?.hard || 0));
  const softLeft = Math.max(1, (GAME_CONFIG.pity?.soft?.threshold || 5) - (packState?.pity?.soft || 0));
  const minPityLeft = Math.min(hardLeft, softLeft);

  if (sk.lastPull && (sk.lastPull.isGod || sk.lastPull.topRank >= 5) && Math.random() < 0.72) {
    const line = pickFreshLine(profile, HISTORY_LINES.afterGodOrLive);
    return {
      mood: 'reaction',
      badge: '高光回响',
      text: fillTemplate(line.text, { title, card: sk.lastPull.topCardCn || '秘藏大卡' }),
      sfx: 'shopBell',
      durationMs: 6200,
      dirty: true,
    };
  }
  if (sk.dryStreak >= SHOPKEEPER_CONFIG.dryStreakComfortAt) {
    const line = pickFreshLine(profile, HISTORY_LINES.dryStreak);
    let rewardLabel = '';
    let unlockedAchievements = [];
    if (sk.lastMoodGiftDate !== today) {
      sk.lastMoodGiftDate = today;
      sk.daily.dailyGiftClaimed = true;
      sk.dailyGiftCount += 1;
      const grant = grantShopkeeperReward(profile, { type: 'buff', buff: 'luck', amount: 1 }, '老板非酋安慰礼');
      rewardLabel = grant.label;
      unlockedAchievements = grant.unlockedAchievements;
    }
    return {
      mood: rewardLabel ? 'gift' : 'normal',
      badge: '转运安慰',
      rewardLabel,
      text: fillTemplate(line.text, { title, dry: sk.dryStreak }),
      sfx: rewardLabel ? 'shopWelcome' : 'shopBell',
      durationMs: 6600,
      unlockedAchievements,
      dirty: true,
    };
  }
  if (minPityLeft <= 2 && Math.random() < 0.65) {
    const line = pickFreshLine(profile, HISTORY_LINES.nearPity);
    return {
      mood: 'secret',
      badge: '账本提醒',
      text: fillTemplate(line.text, { title, left: minPityLeft }),
      sfx: 'shopBell',
      durationMs: 6200,
      dirty: true,
    };
  }
  if (sk.lastPull && sk.lastPull.topRank === 4 && Math.random() < 0.48) {
    const line = pickFreshLine(profile, HISTORY_LINES.afterUltra);
    return {
      mood: 'normal',
      badge: '上次战绩',
      text: fillTemplate(line.text, { title, card: sk.lastPull.topCardCn || '鎏金超稀有' }),
      sfx: 'shopBell',
      durationMs: 6000,
      dirty: true,
    };
  }

  // 3d. 若今天恰好触发「老板心情好」小惊喜（25% 概率，每日限 1 次）
  if (sk.lastMoodGiftDate !== today && Math.random() < 0.25) {
    return triggerShopkeeperMoodGift(profile, now);
  }

  // 3e. 当日首次上线时段问候
  const hour = currentLocalHour(now);
  const bucket = getTimeBucket(hour);
  const tLine = pickFreshLine(profile, TIME_GREETINGS[bucket] || TIME_GREETINGS.evening);
  return {
    mood: 'normal',
    badge: '开门问候',
    text: fillTemplate(tLine.text, { title, hour }),
    sfx: 'shopBell',
    durationMs: 5800,
    dirty: true,
  };
}

/** 领取/触发每日「熟客照拂」等级奖励（每日限 1 次，好感度越高奖励越丰厚） */
export function claimShopkeeperDailyGift(profile, now = new Date(), { force = false } = {}) {
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);
  if (!force && (sk.lastMoodGiftDate === today || sk.daily.dailyGiftClaimed)) {
    return { ok: false, reason: 'already_claimed', message: '今日熟客照拂已经领取过啦，明天再来找老板喝茶吧！' };
  }
  sk.lastMoodGiftDate = today;
  sk.daily.dailyGiftClaimed = true;
  sk.dailyGiftCount = (sk.dailyGiftCount || 0) + 1;

  const info = getShopkeeperAffinityInfo(profile, now);
  const specs = rollLevelScaledGiftSpecs(info.level, sk.dailyGiftCount);
  const grant = grantShopkeeperReward(profile, specs, `老板 ${info.current.rewardTitle}`);
  const line = pickFreshLine(profile, MOOD_GIFT_LINES);
  const title = info.current.callName;
  return {
    ok: true,
    mood: 'gift',
    badge: `Lv.${info.level} ${info.current.rewardTitle}`,
    rewardLabel: grant.label,
    text: fillTemplate(line.text, { title, reward: grant.label }),
    voiceText: `老板我今天心情好，送你${grant.label}！`,
    sfx: 'shopWelcome',
    durationMs: 7000,
    unlockedAchievements: grant.unlockedAchievements,
    dirty: true,
  };
}

/** 兼容原有随机触发接口（与每日熟客照拂共享每日 1 次冷却） */
export function triggerShopkeeperMoodGift(profile, now = new Date(), { force = false } = {}) {
  const res = claimShopkeeperDailyGift(profile, now, { force });
  return res?.ok ? res : null;
}

function getHiddenAchievementClue(profile) {
  const hiddenPool = ACHIEVEMENTS.filter(
    (a) =>
      !a.visible &&
      !profile.achievements?.[a.id] &&
      !(a.featureFlag && !GAME_CONFIG.features?.[a.featureFlag])
  );
  if (!hiddenPool.length) return '';
  const ach = hiddenPool[Math.floor(Math.random() * hiddenPool.length)];
  return getAchievementHint(ach);
}

/** 按好感度等级生成差异化情报（Lv.1~Lv.6 逐级解锁更高精度透视与秘闻） */
function buildTieredIntelPayload(profile, { boxSession = null, activePack = null, packState = null, now = new Date() } = {}) {
  const info = getShopkeeperAffinityInfo(profile, now);
  const lv = info.level;
  const hardLeft = Math.max(1, (GAME_CONFIG.pity?.hard?.threshold || 15) - (packState?.pity?.hard || 0));
  const softLeft = Math.max(1, (GAME_CONFIG.pity?.soft?.threshold || 5) - (packState?.pity?.soft || 0));
  const packLabel = activePack?.name || '当前系列';
  const slots = Array.isArray(boxSession?.slots) ? boxSession.slots : [];
  const rankedSlots = slots
    .map((slot, idx) => ({
      idx,
      slotNo: idx + 1,
      consumed: Boolean(slot?.consumed),
      isGod: Boolean(slot?.roll?.isGodPack),
      maxRank: Number(slot?.roll?.maxRank) || 1,
      score: (slot?.roll?.isGodPack ? 100 : 0) + (Number(slot?.roll?.maxRank) || 1) * 10 + (slot?.consumed ? -200 : 0),
    }))
    .filter((s) => !s.consumed)
    .sort((a, b) => b.score - a.score);

  const clue = getHiddenAchievementClue(profile);
  const boxReady = info.packBoxUnlocked && rankedSlots.length > 0;
  const top1 = rankedSlots[0] || null;
  const top2 = rankedSlots[1] || null;

  let text = '';
  if (lv === 1) {
    text = `【账本提示】「${packLabel}」距小保底还差 ${softLeft} 包、大保底还差 ${hardLeft} 包。拆前记得在图鉴给心仪未收录卡点亮「心愿」，同阶有 60% 概率优先出她哦！`;
    if (!info.packBoxUnlocked) {
      text += '（签到满 3 天解锁卡包盒，升到 Lv.2 熟客后老板还能帮你掂量卡盒手感！）';
    }
  } else if (lv === 2) {
    if (boxReady && top1) {
      text = top1.isGod
        ? `【手感掂包】嘘——刚码盒时我摸着第 ${top1.slotNo} 包微微发烫，手感非同寻常，强烈建议先看看它！`
        : `【手感掂包】刚替你掂了掂这一盒，第 ${top1.slotNo} 包分量最沉、手感最顺，不妨优先试试这一包！`;
    } else {
      text = `【熟客小道】「${packLabel}」距小保底 ${softLeft} 包、大保底 ${hardLeft} 包。${clue ? `顺便透个小线索：「${clue}」` : '解锁卡包盒后，每天都能找我帮你掂量哪一包更有分量！'}`;
    }
  } else if (lv === 3) {
    const parts = [];
    if (boxReady && top1) {
      parts.push(
        top1.isGod
          ? `这盒里第 ${top1.slotNo} 包藏着罕见的整包全闪气场，千万别错过！`
          : `这盒里最有看头的是第 ${top1.slotNo} 包，反光和分量都明显压过其他包位。`
      );
    } else {
      parts.push(`「${packLabel}」距小保底仅 ${softLeft} 包、大保底 ${hardLeft} 包。`);
    }
    if (clue) parts.push(`另送你条隐藏秘闻：「${clue}」`);
    text = `【常客密信】${parts.join(' ')}`;
  } else if (lv === 4) {
    const parts = [];
    if (boxReady && top1) {
      const tierTxt = top1.isGod ? '传说级【欧皇全闪包】' : `【${RANK_CN_LABEL[top1.maxRank] || '高阶'}】级别`;
      parts.push(`我悄悄替你验了货：当前卡盒最佳是第 ${top1.slotNo} 包，里面藏着 ${tierTxt} 的强光！`);
    } else {
      parts.push(`「${packLabel}」距小保底 ${softLeft} 包、大保底 ${hardLeft} 包。`);
    }
    if (clue) parts.push(`再附一条秘闻线索：「${clue}」`);
    text = `【知交透视】${parts.join(' ')}`;
  } else if (lv === 5) {
    const parts = [];
    if (boxReady && top1) {
      const t1 = top1.isGod ? '欧皇全闪包' : `${RANK_CN_LABEL[top1.maxRank] || '常驻'}档`;
      if (top2) {
        const t2 = top2.isGod ? '欧皇全闪包' : `${RANK_CN_LABEL[top2.maxRank] || '常驻'}档`;
        parts.push(`双槽透视：最佳为第 ${top1.slotNo} 包（${t1}），其次第 ${top2.slotNo} 包（${t2}）。`);
      } else {
        parts.push(`当前槽位第 ${top1.slotNo} 包为（${t1}）。`);
      }
    }
    parts.push(`账本核算：「${packLabel}」小保底余 ${softLeft} 包 / 大保底余 ${hardLeft} 包，${softLeft <= 2 || hardLeft <= 3 ? '保底在即，建议现在锁定心愿卡再撕！' : '可按双槽透视优先挑高档位出手。'}`);
    text = `【挚友深报】${parts.join(' ')}`;
  } else {
    // Lv.6 镇店贵宾：全盒简报 + 独家秘闻
    const parts = [];
    if (boxReady) {
      const summary = slots
        .map((s, idx) => {
          if (s?.consumed) return `第${idx + 1}包:已拆`;
          const lbl = s?.roll?.isGodPack ? '欧皇全闪!' : RANK_CN_LABEL[Number(s?.roll?.maxRank) || 1] || '常驻';
          return `第${idx + 1}包:${lbl}`;
        })
        .join(' · ');
      parts.push(`全盒清单：${summary}。`);
    } else {
      parts.push(`「${packLabel}」小保底余 ${softLeft} 包、大保底余 ${hardLeft} 包。`);
    }
    if (clue) parts.push(`镇店秘闻：「${clue}」`);
    text = `【镇店密报】${parts.join(' ')}`;
  }

  return {
    level: lv,
    title: info.current.intelTitle,
    badge: `Lv.${lv} ${info.current.intelTitle}`,
    text,
    date: todayKey(now),
  };
}

/** 主动向老板打听今日情报（每日限 1 次，好感度等级越高情报越精准） */
export function consultShopkeeperIntel(
  profile,
  { boxSession = null, activePack = null, packState = null, now = new Date(), force = false } = {}
) {
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);
  if (!force && (sk.lastSecretDate === today || sk.daily.intelUsed)) {
    return {
      ok: false,
      reason: 'already_used',
      todayIntel: sk.todayIntel?.date === today ? sk.todayIntel : null,
      message: sk.todayIntel?.text || '今日情报已经打听过啦，明天老板再给你透新消息！',
    };
  }
  sk.lastSecretDate = today;
  sk.daily.intelUsed = true;
  const gain = addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.intel.points, now);
  const intel = buildTieredIntelPayload(profile, { boxSession, activePack, packState, now });
  sk.todayIntel = intel;
  profile.updatedAt = Date.now();
  return {
    ok: true,
    mood: 'secret',
    badge: intel.badge,
    text: intel.text,
    affinityGain: gain,
    sfx: 'shopBell',
    durationMs: 7600,
    dirty: true,
  };
}

/** 兼容原有抽卡台悄悄话接口（复用分阶情报系统） */
export function triggerShopkeeperSecretTip(
  profile,
  { boxSession = null, activePack = null, packState = null, now = new Date(), force = false } = {}
) {
  const res = consultShopkeeperIntel(profile, { boxSession, activePack, packState, now, force });
  return res?.ok ? res : null;
}

/** 构造「今日打烊歇业」拒绝气泡 + 赔礼重开按钮元数据 */
export function buildShopClosedDialogue(profile, customLine = null) {
  const dust = profile?.stardust || 0;
  const stdCost = SHOPKEEPER_CONFIG.reopenDustCost;
  const actualCost = dust >= stdCost ? stdCost : dust;
  const actionLabel =
    dust >= stdCost
      ? `赔礼重开（${stdCost} 星尘）`
      : dust > 0
        ? `倾囊赔礼（${dust} 星尘）`
        : '诚恳鞠躬赔礼（免费）';
  const text = customLine || CLOSED_REJECT_LINES[Math.floor(Math.random() * CLOSED_REJECT_LINES.length)];
  return {
    mood: 'angry',
    badge: '今日打烊',
    text,
    actionLabel,
    actualCost,
    persistent: true,
    durationMs: 12000,
  };
}

/** 检查卡盒中是否所有槽位都已至少切换到第二遍（每个卡包访问次数 >= 2） */
export function hasCompletedSecondPassAllSlots(sess) {
  const total = sess?.slots?.length || 0;
  if (total <= 0) return false;
  const visits = sess?.slotVisitCounts;
  if (!Array.isArray(visits) || visits.length < total) return false;
  for (let i = 0; i < total; i++) {
    if ((Number(visits[i]) || 0) < 2) return false;
  }
  return true;
}

/** 摇包 / 换包累计折腾时的递进催促与「气到打烊」惩罚判定 */
export function evaluateShopkeeperFuss(profile, sess, now = new Date(), { source = 'shake' } = {}) {
  if (!sess || !isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);

  if (isShopClosedToday(profile, now)) {
    return buildShopClosedDialogue(profile);
  }

  // 切换卡包：至少全部卡包都切换到第二遍后才开始计入折腾度并触发对话，且触发频率大幅降低（每 3 次切换计 1 次）；摇包频率保持不变
  if (source === 'switch') {
    if (!hasCompletedSecondPassAllSlots(sess)) {
      return null;
    }
    sess.postPassSwitchTicks = (sess.postPassSwitchTicks || 0) + 1;
    if (sess.postPassSwitchTicks % 3 !== 1) {
      return null;
    }
    sess.fussCount = (sess.fussCount || 0) + 1;
  }

  // 当日尚未重开过，且折腾次数达到老板极限 -> 发火打烊！
  const alreadyReopenedToday = sk.reopenedDate === today;
  if (!alreadyReopenedToday && sess.fussCount >= SHOPKEEPER_CONFIG.strikeThreshold) {
    sk.closedDate = today;
    sk.strikeCount = (sk.strikeCount || 0) + 1;
    profile.stats.shopkeeperStrikes = (profile.stats.shopkeeperStrikes || 0) + 1;
    profile.updatedAt = Date.now();
    const unlockedAchievements = evaluateAchievements(profile);
    const strikeLine = pickFreshLine(profile, STRIKE_CLOSE_LINES);
    const closedInfo = buildShopClosedDialogue(profile, strikeLine.text);
    return {
      ...closedInfo,
      isStrikeTrigger: true,
      voiceText: strikeLine.voiceText,
      sfx: 'shopSlam',
      unlockedAchievements,
      dirty: true,
    };
  }

  const nags = GAME_CONFIG.packBox?.shopkeeperNags || [];
  const loopNags = GAME_CONFIG.packBox?.shopkeeperLoopNags || [];
  let chosen = null;

  for (const item of nags) {
    if (sess.fussCount >= item.threshold && sess.lastNagLevel < item.threshold) {
      chosen = item;
      sess.lastNagLevel = item.threshold;
    }
  }
  if (!chosen && sess.fussCount >= SHOPKEEPER_CONFIG.reopenedLoopStart && (sess.fussCount - SHOPKEEPER_CONFIG.reopenedLoopStart) % 4 === 0) {
    if (alreadyReopenedToday) {
      const t = REOPEN_LOOP_LINES[Math.floor((sess.fussCount - SHOPKEEPER_CONFIG.reopenedLoopStart) / 4) % REOPEN_LOOP_LINES.length];
      chosen = { mood: 'smile', text: t };
    } else if (loopNags.length) {
      chosen = loopNags[Math.floor((sess.fussCount - SHOPKEEPER_CONFIG.reopenedLoopStart) / 4) % loopNags.length];
    }
  }
  if (!chosen) return null;

  sess.wasNaggedThisRound = true;
  const badge = sess.fussCount >= 14 && !alreadyReopenedToday ? '老板耐心告急' : '老板探头';
  return {
    mood: sess.fussCount >= 14 && !alreadyReopenedToday ? 'warn' : 'normal',
    badge,
    text: chosen.text,
    recordNagStat: true,
    durationMs: 5600,
    dirty: false,
  };
}

/** 消耗星尘向老板赔礼道歉，立即重新营业并触发新语音与傲娇复工彩蛋 */
export function reopenShopWithStardust(profile, now = new Date()) {
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);
  const stdCost = SHOPKEEPER_CONFIG.reopenDustCost;
  const dust = Math.max(0, Number(profile.stardust) || 0);
  const spent = dust >= stdCost ? stdCost : dust;

  profile.stardust = Math.max(0, dust - spent);
  sk.closedDate = null;
  sk.reopenedDate = today;
  sk.reopenCount = (sk.reopenCount || 0) + 1;
  if (!sk.daily.reopened) {
    sk.daily.reopened = true;
    addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.reopen.points, now);
  }
  profile.stats.shopkeeperReopens = (profile.stats.shopkeeperReopens || 0) + 1;
  profile.updatedAt = Date.now();

  let bonusLabel = '';
  let unlockedAchievements = evaluateAchievements(profile);

  // 首次哄好老板或 28% 概率嘴硬心软塞一杯「幸运加持」
  if ((sk.reopenCount === 1 || Math.random() < 0.28) && sk.lastMoodGiftDate !== today) {
    sk.lastMoodGiftDate = today;
    sk.daily.dailyGiftClaimed = true;
    sk.dailyGiftCount += 1;
    const grant = grantShopkeeperReward(profile, { type: 'buff', buff: 'luck', amount: 1 }, '老板冰释前嫌赠礼');
    bonusLabel = grant.label;
    unlockedAchievements = [...unlockedAchievements, ...grant.unlockedAchievements];
  }

  const dlg = pickFreshLine(profile, REOPEN_DIALOGUES);
  const extraText = bonusLabel ? `（顺便塞你一份【${bonusLabel}】，别到处说我心软！）` : '';

  return {
    ok: true,
    spent,
    mood: 'reopen',
    badge: '已重开',
    rewardLabel: bonusLabel,
    text: dlg.text + extraText,
    voiceText: dlg.voiceText,
    sfx: 'shopReopen',
    durationMs: 7400,
    unlockedAchievements,
  };
}

/** 主动和老板闲聊（支持卡盒柜台铃与好感度面板调用；每日最多 2 次计入好感度且受每日总上限约束） */
export function chatWithShopkeeper(
  profile,
  { boxSession = null, activePack = null, packState = null, now = new Date(), fromAffinityModal = false } = {}
) {
  if (!profile) return null;
  if (!fromAffinityModal && !isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile, now);
  const today = todayKey(now);

  if (isShopClosedToday(profile, now)) {
    return buildShopClosedDialogue(profile);
  }

  // 1. 优先消化今日好友引荐彩蛋
  if (!fromAffinityModal) {
    const friendDlg = buildFriendReferralDialogue(profile, now);
    if (friendDlg) return { ...friendDlg, sfx: 'shopBell' };
  }

  // 2. 卡盒铃快捷点击时允许偶发触发每日照拂/情报；在好感面板内点击「柜台闲聊」则专注闲聊+好感，不抢占情报/领礼按钮
  if (!fromAffinityModal) {
    if (sk.dryStreak >= SHOPKEEPER_CONFIG.dryStreakComfortAt && sk.lastMoodGiftDate !== today) {
      return triggerShopkeeperMoodGift(profile, now);
    }
    if (sk.lastMoodGiftDate !== today && Math.random() < 0.22) {
      return triggerShopkeeperMoodGift(profile, now);
    }
    if (sk.lastSecretDate !== today && Math.random() < 0.32) {
      const tip = triggerShopkeeperSecretTip(profile, { boxSession, activePack, packState, now });
      if (tip) return tip;
    }
  }

  // 3. 情境化动态聊天池（融合历史战绩、收集度、过去气跑经历、好感等级与日常）
  const title = getCustomerTitle(profile);
  const contextualPool = [];
  if (sk.strikeCount > 0) {
    contextualPool.push(...HISTORY_LINES.afterPastStrike);
  }
  if (activePack && packState) {
    const owned = Object.keys(packState.owned || {}).length;
    const total = Math.max(1, activePack.cards?.length || 1);
    const pct = Math.round((owned / total) * 100);
    if (pct >= 70 && pct < 100) {
      contextualPool.push(
        ...HISTORY_LINES.nearComplete.map((x) => ({
          ...x,
          _vars: { pack: activePack.name, pct },
        }))
      );
    }
  }
  if (sk.lastPull?.topCardCn && sk.lastPull.topRank >= 4) {
    const src = sk.lastPull.topRank >= 5 || sk.lastPull.isGod ? HISTORY_LINES.afterGodOrLive : HISTORY_LINES.afterUltra;
    contextualPool.push(...src.map((x) => ({ ...x, _vars: { card: sk.lastPull.topCardCn } })));
  }

  const remoteChats = getRemoteShopkeeperLines(['greeting', 'idle', 'hint', 'festival'], sk.affinity || 0);
  const casualWithRemote = remoteChats.length > 0 ? [...remoteChats, ...CASUAL_CHAT_LINES] : CASUAL_CHAT_LINES;
  const combined =
    remoteChats.length > 0 && Math.random() < 0.42
      ? remoteChats
      : contextualPool.length && Math.random() < 0.5
        ? contextualPool
        : casualWithRemote;
  const picked = pickFreshLine(profile, combined);

  sk.totalChats = (sk.totalChats || 0) + 1;
  let affinityGain = { added: 0, capped: false, leveledUp: false };
  if (sk.daily.chatCount < SHOPKEEPER_AFFINITY_SOURCES.chat.maxCount) {
    sk.daily.chatCount += 1;
    affinityGain = addDailyCappedAffinity(profile, SHOPKEEPER_AFFINITY_SOURCES.chat.points, now);
  } else {
    affinityGain = {
      added: 0,
      capped: true,
      dailyEarned: sk.daily.earned,
      dailyCap: DAILY_AFFINITY_CAP,
      leveledUp: false,
    };
  }
  profile.updatedAt = Date.now();

  return {
    mood: 'normal',
    badge: getAffinityBadge(profile),
    text: fillTemplate(picked.text, { title, ...(picked._vars || {}) }),
    affinityGain,
    sfx: 'shopBell',
    durationMs: 5800,
    dirty: true,
  };
}

/** 拆完一包并翻完全部 5 张卡后的老板动态反应 */
export function evaluatePostPullShopkeeper(
  profile,
  {
    wasNagged = false,
    isGodPack = false,
    maxRank = 1,
    topCardCn = '',
    hasSssCard = false,
    hasRelicCard = false,
    now = new Date(),
  } = {}
) {
  if (!profile || !isPackBoxUnlocked(profile) || isShopClosedToday(profile, now)) return null;
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);

  // 1. 本轮被老板催促过 -> 必触发专属抽卡结果反应（升级带卡名）
  if (wasNagged) {
    const reactions = GAME_CONFIG.packBox?.shopkeeperReactions;
    if (!reactions) return null;
    const baseLine = isGodPack
      ? reactions.god
      : maxRank >= 6
        ? reactions.live
        : maxRank === 5
          ? reactions.secret
          : maxRank === 4
            ? reactions.ultra
            : maxRank === 3
              ? reactions.holo
              : reactions.low;
    if (!baseLine) return null;
    const cardNote = maxRank >= 4 && topCardCn ? `【${topCardCn}】！` : '';
    return {
      mood: 'reaction',
      badge: '围观',
      text: cardNote ? `${cardNote}${baseLine}` : baseLine,
      durationMs: 6600,
    };
  }

  // 2. 即使没被催促，摸出欧皇包 / LIVE / SECRET 老板也会忍不住探头祝贺！
  if (isGodPack || maxRank >= 5) {
    const label = isGodPack ? '整包欧皇全闪' : maxRank >= 6 ? `极光动态【${topCardCn || 'LIVE'}】` : `秘藏【${topCardCn || 'SECRET'}】`;
    return {
      mood: 'reaction',
      badge: '沸腾',
      text: `老板从柜台后面跳了起来：「好家伙！不声不响就让你摸出了${label}！今天店里的招牌得刻你名字啦！」`,
      sfx: 'shopWelcome',
      durationMs: 6800,
    };
  }

  // 2.5 摸出磨损度 ≤1.00% 的 SSS 黑金无瑕，或 ≥98.00% 的千年遗物战损卡（仅在启用评分磨损系统时触发）
  if (GAME_CONFIG.features?.gradingAndAlchemy && hasSssCard) {
    return {
      mood: 'reaction',
      badge: '鉴卡',
      text: `老板一把扶住老花镜凑过来：「慢着慢着！这张卡磨损度连 1% 都不到——四角锐利、清漆无瑕，妥妥的 SSS 黑金满评啊！快上卡砖锁好！」`,
      sfx: 'shopWelcome',
      durationMs: 6600,
    };
  }
  if (GAME_CONFIG.features?.gradingAndAlchemy && hasRelicCard) {
    return {
      mood: 'reaction',
      badge: '鉴赏',
      text: `老板挠着头干笑两声：「咳……这包怕是压在库房最底下十年的老古董了！磨损超 98% 的【千年遗物】全店一年也见不着一张，反倒稀罕得很呐！」`,
      sfx: 'shopBell',
      durationMs: 6400,
    };
  }

  // 3. 连黑达到安慰门槛（4 包 / 7 包）且今日还没送过心情礼 -> 老板心疼塞一份转运安慰礼！
  if ((sk.dryStreak === SHOPKEEPER_CONFIG.dryStreakComfortAt || sk.dryStreak === 7) && sk.lastMoodGiftDate !== today) {
    sk.lastMoodGiftDate = today;
    const grant = grantShopkeeperReward(profile, { type: 'buff', buff: 'luck', amount: 1 }, '老板心疼安慰礼');
    return {
      mood: 'gift',
      badge: '安慰',
      rewardLabel: grant.label,
      text: `老板拍了拍你肩膀：「连着 ${sk.dryStreak} 包都没见金光啦，老板看不下去了——送你一份【${grant.label}】，下包把场子找回来！」`,
      sfx: 'shopWelcome',
      durationMs: 7000,
      unlockedAchievements: grant.unlockedAchievements,
      dirty: true,
    };
  }

  return null;
}
