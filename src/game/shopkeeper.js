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
} from '../config/shopkeeper-lines.js';
import { currentLocalHour, detectFestivalToday, todayKey } from './date-utils.js';
import { evaluateAchievements, isPackBoxUnlocked, recordDailyBuffObtained } from './engine.js';

export function ensureShopkeeperState(profile) {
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
  sk.affinity = Math.max(0, Number(sk.affinity) || 0);
  sk.dryStreak = Math.max(0, Number(sk.dryStreak) || 0);
  if (!Array.isArray(sk.recentLineIds)) sk.recentLineIds = [];
  if (sk.lastPull === undefined) sk.lastPull = null;
  if (sk.todayFriendRef === undefined) sk.todayFriendRef = null;
  return sk;
}

export function isShopClosedToday(profile, now = new Date()) {
  if (!profile || !isPackBoxUnlocked(profile)) return false;
  return profile?.shopkeeper?.closedDate === todayKey(now);
}

export function getCustomerTitle(profile) {
  const sk = ensureShopkeeperState(profile);
  const score = (sk.affinity || 0) + (profile.stats?.loginDays || 0) * 3 + Math.min(40, profile.stats?.packsOpened || 0);
  if (score >= 95) return '老友';
  if (score >= 48) return '老主顾';
  if (score >= 22) return '熟面孔';
  return '客人';
}

/** 精简好感度段位徽章（2~4 字短签 + 等级，绝不挤压气泡顶栏） */
export function getAffinityBadge(profile) {
  const sk = ensureShopkeeperState(profile);
  const score = (sk.affinity || 0) + (profile.stats?.loginDays || 0) * 3 + Math.min(40, profile.stats?.packsOpened || 0);
  if (score >= 95) return 'Lv.4 挚友';
  if (score >= 48) return 'Lv.3 常客';
  if (score >= 22) return 'Lv.2 熟客';
  return 'Lv.1 初识';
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

function grantShopkeeperReward(profile, rewardSpec, sourceLabel = '卡牌店老板心情赠礼') {
  if (!rewardSpec) return { label: '', unlockedAchievements: [] };
  let label = '';
  if (rewardSpec.type === 'ticket') {
    const amt = Math.max(1, Number(rewardSpec.amount) || 1);
    profile.tickets = (profile.tickets || 0) + amt;
    label = `补充包 +${amt}`;
  } else if (rewardSpec.type === 'stardust') {
    const amt = Math.max(1, Number(rewardSpec.amount) || 20);
    profile.stardust = (profile.stardust || 0) + amt;
    profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + amt;
    label = `璀璨星尘 +${amt}`;
  } else if (rewardSpec.type === 'buff' && BUFF_META[rewardSpec.buff]) {
    const amt = Math.max(1, Number(rewardSpec.amount) || 1);
    profile.buffs[rewardSpec.buff] = (profile.buffs[rewardSpec.buff] || 0) + amt;
    recordDailyBuffObtained(profile, rewardSpec.buff, amt, sourceLabel);
    label = `${BUFF_META[rewardSpec.buff].name} ×${amt}`;
  }
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  return { label, unlockedAchievements };
}

function rollMoodGiftSpec() {
  const pool = [
    { weight: 38, type: 'buff', buff: 'luck', amount: 1 },
    { weight: 28, type: 'stardust', amount: 25 },
    { weight: 20, type: 'buff', buff: 'regret', amount: 1 },
    { weight: 14, type: 'ticket', amount: 1 },
  ];
  const total = pool.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * total;
  for (const item of pool) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return pool[0];
}

function resolveFriendMoodFallback(senderName = '') {
  let hash = 0;
  for (let i = 0; i < senderName.length; i++) hash = (hash * 31 + senderName.charCodeAt(i)) >>> 0;
  return hash % 2 === 0 ? 'white' : 'black';
}

/** 记录好友好运 Buff 引荐上下文（当天收到或激活好友口令时写入） */
export function recordFriendReferralForShopkeeper(profile, item, now = new Date()) {
  if (!profile || !item) return;
  const sk = ensureShopkeeperState(profile);
  sk.todayFriendRef = {
    date: todayKey(now),
    senderName: String(item.senderName || '神秘好友').slice(0, 18),
    friendCard: String(item.friendCard || '').slice(0, 20),
    luckMood: item.luckMood || resolveFriendMoodFallback(item.senderName || ''),
    buff: item.buff || 'luck',
    greeted: false,
  };
}

/** 构造好友引荐八卦对话 */
export function buildFriendReferralDialogue(profile, now = new Date()) {
  if (!isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile);
  const ref = sk.todayFriendRef;
  const today = todayKey(now);
  if (!ref || ref.date !== today || ref.greeted) return null;

  ref.greeted = true;
  sk.affinity += 2;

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

/** 记录每一包的抽卡战绩供老板后续动态点评 */
export function recordPullForShopkeeper(profile, { packId, packName, topRarity, topRank, topCardCn, isGod, isDoubleHigh }) {
  const sk = ensureShopkeeperState(profile);
  sk.lastPull = {
    date: todayKey(),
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
  sk.affinity += 1;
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
  if (!profile || !isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);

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
    sk.affinity += 8;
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
  sk.affinity += 2;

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

/** 触发一次「老板今天心情好，送你 XX」随机福利（每日限 1 次） */
export function triggerShopkeeperMoodGift(profile, now = new Date(), { force = false } = {}) {
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);
  if (!force && sk.lastMoodGiftDate === today) return null;
  sk.lastMoodGiftDate = today;
  sk.affinity += 3;
  const spec = rollMoodGiftSpec();
  const grant = grantShopkeeperReward(profile, spec, '老板心情好赠礼');
  const line = pickFreshLine(profile, MOOD_GIFT_LINES);
  const title = getCustomerTitle(profile);
  return {
    mood: 'gift',
    badge: '老板请客',
    rewardLabel: grant.label,
    text: fillTemplate(line.text, { title, reward: grant.label }),
    voiceText: `老板我今天心情好，送你${grant.label}！`,
    sfx: 'shopWelcome',
    durationMs: 7000,
    unlockedAchievements: grant.unlockedAchievements,
    dirty: true,
  };
}

/** 触发一次「偷偷告诉你，XXXXX」秘密内幕（读取真实卡盒槽位或隐藏线索） */
export function triggerShopkeeperSecretTip(profile, { boxSession = null, now = new Date(), force = false } = {}) {
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);
  if (!force && sk.lastSecretDate === today) return null;
  sk.lastSecretDate = today;
  sk.affinity += 2;

  // 1. 若当前卡盒有 >= 2 包，真实透视哪一包最高稀有度最亮眼！
  if (boxSession?.slots?.length >= 2) {
    let bestIdx = 0;
    let bestScore = -1;
    let bestIsGod = false;
    boxSession.slots.forEach((slot, idx) => {
      const roll = slot?.roll;
      if (!roll) return;
      const sc = (roll.isGodPack ? 100 : 0) + (roll.maxRank || 1) * 10 + (slot.consumed ? -200 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = idx;
        bestIsGod = Boolean(roll.isGodPack);
      }
    });
    const bestSlot = boxSession.slots[bestIdx];
    const bestRank = bestSlot?.roll?.maxRank || 1;
    if (bestIsGod) {
      const line = pickFreshLine(profile, SECRET_TIP_LINES.boxGod);
      return {
        mood: 'secret',
        badge: '悄悄话',
        text: fillTemplate(line.text, { slot: bestIdx + 1 }),
        sfx: 'shopBell',
        durationMs: 6800,
        dirty: true,
      };
    }
    if (bestRank >= 3) {
      const line = pickFreshLine(profile, SECRET_TIP_LINES.boxHigh);
      return {
        mood: 'secret',
        badge: '悄悄话',
        text: fillTemplate(line.text, { slot: bestIdx + 1 }),
        sfx: 'shopBell',
        durationMs: 6600,
        dirty: true,
      };
    }
    if (Math.random() < 0.55) {
      const line = pickFreshLine(profile, SECRET_TIP_LINES.boxMild);
      return {
        mood: 'secret',
        badge: '悄悄话',
        text: fillTemplate(line.text, { slot: bestIdx + 1 }),
        sfx: 'shopBell',
        durationMs: 6200,
        dirty: true,
      };
    }
  }

  // 2. 否则随机悄悄透露一条未解锁隐藏成就的线索（自动排除未启用功能开关的成就）
  const hiddenPool = ACHIEVEMENTS.filter(
    (a) =>
      !a.visible &&
      !profile.achievements?.[a.id] &&
      !(a.featureFlag && !GAME_CONFIG.features?.[a.featureFlag])
  );
  if (hiddenPool.length && Math.random() < 0.65) {
    const ach = hiddenPool[Math.floor(Math.random() * hiddenPool.length)];
    const line = pickFreshLine(profile, SECRET_TIP_LINES.clueSecret);
    return {
      mood: 'secret',
      badge: '秘闻',
      text: fillTemplate(line.text, { hint: getAchievementHint(ach) }),
      sfx: 'shopBell',
      durationMs: 7000,
      dirty: true,
    };
  }

  // 3. 玩法实用小贴士
  const line = pickFreshLine(profile, SECRET_TIP_LINES.craftTip);
  return {
    mood: 'secret',
    badge: '悄悄话',
    text: line.text,
    sfx: 'shopBell',
    durationMs: 6400,
    dirty: true,
  };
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

/** 摇包 / 换包累计折腾时的递进催促与「气到打烊」惩罚判定 */
export function evaluateShopkeeperFuss(profile, sess, now = new Date()) {
  if (!sess || !isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);

  if (isShopClosedToday(profile, now)) {
    return buildShopClosedDialogue(profile);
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
  // 若已到第 14 次，给一句略带危险预警的角标提示（再摇老板真要关门了！）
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
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);
  const stdCost = SHOPKEEPER_CONFIG.reopenDustCost;
  const dust = Math.max(0, Number(profile.stardust) || 0);
  const spent = dust >= stdCost ? stdCost : dust;

  profile.stardust = Math.max(0, dust - spent);
  sk.closedDate = null;
  sk.reopenedDate = today;
  sk.reopenCount = (sk.reopenCount || 0) + 1;
  sk.affinity += 4;
  profile.stats.shopkeeperReopens = (profile.stats.shopkeeperReopens || 0) + 1;
  profile.updatedAt = Date.now();

  let bonusLabel = '';
  let unlockedAchievements = evaluateAchievements(profile);

  // 首次哄好老板或 28% 概率嘴硬心软塞一杯「幸运加持」
  if ((sk.reopenCount === 1 || Math.random() < 0.28) && sk.lastMoodGiftDate !== today) {
    sk.lastMoodGiftDate = today;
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

/** 主动点击柜台呼唤铃和老板聊两句 */
export function chatWithShopkeeper(
  profile,
  { boxSession = null, activePack = null, packState = null, now = new Date() } = {}
) {
  if (!profile || !isPackBoxUnlocked(profile)) return null;
  const sk = ensureShopkeeperState(profile);
  const today = todayKey(now);

  if (isShopClosedToday(profile, now)) {
    return buildShopClosedDialogue(profile);
  }

  // 1. 优先消化今日好友引荐彩蛋
  const friendDlg = buildFriendReferralDialogue(profile, now);
  if (friendDlg) return { ...friendDlg, sfx: 'shopBell' };

  // 2. 连黑 >=4 包且今日未送过心情礼 -> 直接送暖心福利
  if (sk.dryStreak >= SHOPKEEPER_CONFIG.dryStreakComfortAt && sk.lastMoodGiftDate !== today) {
    return triggerShopkeeperMoodGift(profile, now);
  }

  // 3. 26% 概率触发「老板今天心情好，送你 XX」（每日限 1 次）
  if (sk.lastMoodGiftDate !== today && Math.random() < 0.26) {
    return triggerShopkeeperMoodGift(profile, now);
  }

  // 4. 36% 概率触发「偷偷告诉你」（每日限 1 次）
  if (sk.lastSecretDate !== today && Math.random() < 0.36) {
    const tip = triggerShopkeeperSecretTip(profile, { boxSession, now });
    if (tip) return tip;
  }

  // 5. 情境化动态聊天池（融合历史战绩、收集度、过去气跑经历、时段与日常）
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

  const combined = contextualPool.length && Math.random() < 0.5 ? contextualPool : CASUAL_CHAT_LINES;
  const picked = pickFreshLine(profile, combined);
  sk.affinity += 1;
  return {
    mood: 'normal',
    badge: getAffinityBadge(profile),
    text: fillTemplate(picked.text, { title, ...(picked._vars || {}) }),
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
