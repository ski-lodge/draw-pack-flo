/**
 * 「听声鉴卡 · 声纹试音室」独立盲听鉴卡玩法引擎
 * 规则：
 *   1. 与「摇包听声」同步在老板提示后解锁，入口位于首页右侧道具背包图标下方
 *   2. 每日 3 次免费挑战机会（东八区 0 点刷新）
 *   3. 每轮封入 1 包定制「声纹盲听试音包」（5 张暗盒标本卡，纯听声、无粒子光效提示）
 *   4. 玩家每轮最多摇晃试音 3 次，聆听 6 阶稀有度专属声纹，竞猜本包【最高稀有度】
 *   5. 揭封后展示定制声纹标本卡，并按精准度发放星尘奖励：
 *      - 精准命中（差 0 阶）：+35 星尘（若最高阶 ≥ ULTRA 奖励 +45 星尘；当日连胜额外 +5 星尘）
 *      - 仅差 1 阶：+18 星尘
 *      - 差 2 阶：+10 星尘
 *      - 差 ≥ 3 阶（参与热身）：+5 星尘
 */

import { GAME_CONFIG } from '../config/game-config.js';
import { todayKey } from './date-utils.js';
import { evaluateAchievements } from './engine.js';

import { ACOUSTIC_PACK_ART, CARD_AURORA_ART, CARD_GOLD_ART } from '../assets/sound-challenge/art-inline.js';

export const SOUND_RARITY_ORDER = ['common', 'rare', 'holo', 'ultra', 'secret', 'live'];
export { ACOUSTIC_PACK_ART };

/** 6 阶定制「声纹标本卡」图鉴元数据（搭配专属生成的黑胶试音包与鎏金/极光标本原画） */
export const ACOUSTIC_SPECIMEN_CARDS = {
  common: {
    rarity: 'common',
    rank: 1,
    label: 'COMMON',
    cnLabel: '常驻',
    shortCue: '干脆纸叩',
    cueDetail: '短促轻盈的纸卡微叩声，无金属或晶石延音',
    cardTitle: '素笺微叩 · Paper Tap',
    cardSub: 'TIER I · 哑光纸韵标本',
    art: CARD_AURORA_ART,
    artFilter: 'saturate(0.32) brightness(0.86) contrast(1.04)',
    color: '#b4c3dc',
    dayColor: '#475569',
    code: 'AC-01',
  },
  rare: {
    rarity: 'rare',
    rank: 2,
    label: 'RARE',
    cnLabel: '稀有',
    shortCue: '冰晶单叮',
    cueDetail: '清凉偏低的一声单晶叮鸣，尾韵克制',
    cardTitle: '星晶单叮 · Starlight Chime',
    cardSub: 'TIER II · 冰蓝星轨标本',
    art: CARD_AURORA_ART,
    artFilter: 'hue-rotate(-14deg) saturate(0.95) brightness(0.94)',
    color: '#3ad8ff',
    dayColor: '#0284c7',
    code: 'AC-02',
  },
  holo: {
    rarity: 'holo',
    rank: 3,
    label: 'HOLO',
    cnLabel: '全息',
    shortCue: '双晶折射',
    cueDetail: '清脆灵动的两连玻璃晶响，带折射清亮尾音',
    cardTitle: '双晶虹折 · Prism Echo',
    cardSub: 'TIER III · 紫罗兰全息标本',
    art: CARD_AURORA_ART,
    artFilter: 'hue-rotate(68deg) saturate(1.18) brightness(0.96)',
    color: '#b07cff',
    dayColor: '#7c3aed',
    code: 'AC-03',
  },
  ultra: {
    rarity: 'ultra',
    rank: 4,
    label: 'ULTRA',
    cnLabel: '鎏金',
    shortCue: '鎏金圣钟',
    cueDetail: '清越金属金币脆鸣叠加饱满暖金钟声',
    cardTitle: '鎏金圣钟 · Gilded Resonance',
    cardSub: 'TIER IV · 皇家鎏金标本',
    art: CARD_GOLD_ART,
    artFilter: 'none',
    color: '#ffbe2e',
    dayColor: '#b45309',
    code: 'AC-04',
  },
  secret: {
    rarity: 'secret',
    rank: 5,
    label: 'SECRET',
    cnLabel: '秘藏',
    shortCue: '秘境灵韵',
    cueDetail: '空灵回荡的灵韵长鸣配高频双晶和声',
    cardTitle: '秘境灵韵 · Secret Harmonic',
    cardSub: 'TIER V · 秘藏全幅标本',
    art: CARD_GOLD_ART,
    artFilter: 'hue-rotate(-44deg) saturate(1.25) brightness(0.98)',
    color: '#ff66dc',
    dayColor: '#be185d',
    code: 'AC-05',
  },
  live: {
    rarity: 'live',
    rank: 6,
    label: 'LIVE',
    cnLabel: '极光',
    shortCue: '极光三连',
    cueDetail: '辽阔璀璨的三连音天籁竖琴与超高频星芒灵韵',
    cardTitle: '极光天籁 · Aurora Overture',
    cardSub: 'TIER VI · 极光实况标本',
    art: CARD_AURORA_ART,
    artFilter: 'saturate(1.16) brightness(1.04)',
    color: '#00f5d4',
    dayColor: '#0f766e',
    code: 'AC-06',
  },
};

export function getSoundChallengeDailyLimit() {
  return GAME_CONFIG.soundChallenge?.dailyLimit || 3;
}

export function getSoundChallengeStatus(profile, now = new Date()) {
  const today = todayKey(now);
  const limit = getSoundChallengeDailyLimit();
  const used = profile?.daily?.soundChallengeDate === today
    ? Math.max(0, Number(profile.daily.soundChallengeCount) || 0)
    : 0;
  const remaining = Math.max(0, limit - used);
  return {
    today,
    limit,
    used,
    remaining,
    canPlay: remaining > 0,
  };
}

/** 生成一轮「听声鉴卡」神秘试音包（均衡分布 6 阶最高稀有度，并构造真实 5 卡组合） */
export function createSoundChallengeRound(lastPeakRarity = null) {
  const weights = [
    { rarity: 'common', w: 14 },
    { rarity: 'rare', w: 18 },
    { rarity: 'holo', w: 20 },
    { rarity: 'ultra', w: 20 },
    { rarity: 'secret', w: 15 },
    { rarity: 'live', w: 13 },
  ].map((item) => ({
    ...item,
    w: item.rarity === lastPeakRarity ? Math.max(4, Math.round(item.w * 0.4)) : item.w,
  }));

  const totalW = weights.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * totalW;
  let peakRarity = 'ultra';
  for (const item of weights) {
    r -= item.w;
    if (r <= 0) {
      peakRarity = item.rarity;
      break;
    }
  }

  const peakRank = ACOUSTIC_SPECIMEN_CARDS[peakRarity].rank;
  const lowerPool = SOUND_RARITY_ORDER.filter((rk) => ACOUSTIC_SPECIMEN_CARDS[rk].rank <= peakRank);
  // 构造 5 张暗盒卡：1 张最高阶 + 4 张不高于最高阶的伴音卡（让最高阶更容易靠听觉辨认）
  const cardRarities = [peakRarity];
  for (let i = 0; i < 4; i++) {
    const pick =
      peakRank === 1
        ? 'common'
        : Math.random() < 0.62
          ? 'common'
          : lowerPool[Math.floor(Math.random() * Math.max(1, lowerPool.length - 1))];
    cardRarities.push(pick);
  }
  for (let i = cardRarities.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cardRarities[i], cardRarities[j]] = [cardRarities[j], cardRarities[i]];
  }

  // 生成 3 摇全覆盖排期（每摇 2 张互异卡，3 摇并集 100% 覆盖全部 5 张卡，绝不漏响任何 1 张）
  const indices = [0, 1, 2, 3, 4];
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const peakIdx = cardRarities.findIndex((r) => r === peakRarity);
  // 第 6 个槽位从前 4 张中挑选 1 张复听（优先挑与 indices[4] 不同的卡，确保第 3 摇也是 2 张不同卡）
  const repeatCandidates = indices.slice(0, 4);
  const repeatIdx = repeatCandidates.includes(peakIdx) && Math.random() < 0.5
    ? peakIdx
    : repeatCandidates[Math.floor(Math.random() * repeatCandidates.length)];
  const shakeSchedule = [
    [indices[0], indices[1]],
    [indices[2], indices[3]],
    [indices[4], repeatIdx],
  ];
  // 打乱 3 摇先后顺序，避免玩家背板
  for (let i = shakeSchedule.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shakeSchedule[i], shakeSchedule[j]] = [shakeSchedule[j], shakeSchedule[i]];
  }

  return {
    id: `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    peakRarity,
    peakRank,
    specimen: ACOUSTIC_SPECIMEN_CARDS[peakRarity],
    cardRarities,
    shakeSchedule,
    listensUsed: 0,
    maxListens: GAME_CONFIG.soundChallenge?.maxListensPerRound || 3,
    selectedGuess: null,
    settled: false,
    result: null,
  };
}

/** 获取第 shakeIdx 次（0~2）摇包应发声的精确稀有度序列，保证 3 摇全覆盖包内全部 5 张卡 */
export function getSoundChallengeShakeRarities(round, shakeIdx = 0) {
  if (!round || !Array.isArray(round.cardRarities)) return ['common'];
  const schedule = Array.isArray(round.shakeSchedule) ? round.shakeSchedule : null;
  if (schedule && schedule.length > 0) {
    const slot = schedule[shakeIdx % schedule.length] || schedule[0];
    return slot.map((idx) => round.cardRarities[idx] || 'common');
  }
  return round.cardRarities.slice(0, 2);
}

/** 结算一轮听声鉴卡结果，按精准度发放星尘并检测成就（可能解锁摇包粒子光效！） */
export function settleSoundChallengeRound(profile, round, guessRarity, now = new Date()) {
  if (!profile || !round || round.settled) {
    return { ok: false, reason: 'already_settled', message: '本轮鉴卡已完成结算' };
  }
  const status = getSoundChallengeStatus(profile, now);
  if (!status.canPlay) {
    return { ok: false, reason: 'daily_limit', message: '今日 3 次听声鉴卡机会已用完，明日 0 点刷新' };
  }
  const guessSpec = ACOUSTIC_SPECIMEN_CARDS[guessRarity];
  if (!guessSpec) {
    return { ok: false, reason: 'invalid_guess', message: '请先选择你听出的最高稀有度等级' };
  }

  const diff = Math.abs(guessSpec.rank - round.peakRank);
  const exact = diff === 0;
  let stardustGain = 5;
  let verdictTitle = '差之千里 · 热身鼓励';
  let verdictTone = 'miss';
  let verdictDesc = `实际最高阶为【${round.specimen.label} · ${round.specimen.cnLabel}】，点下方按钮重听一遍它的专属声纹吧！`;

  if (exact) {
    const highBonus = round.peakRank >= 4 ? 10 : 0;
    const prevStreak = Number(profile.stats?.soundQuizStreak) || 0;
    const streakBonus = prevStreak >= 1 ? 5 : 0;
    stardustGain = 35 + highBonus + streakBonus;
    verdictTitle = streakBonus > 0 ? '绝对音感 · 连胜命中！' : '金耳精准命中！';
    verdictTone = 'perfect';
    verdictDesc = `一听便知是【${round.specimen.label} · ${round.specimen.cnLabel}】！${streakBonus > 0 ? '连胜额外 +5 星尘加成！' : '你的耳朵就是最准的验包仪！'}`;
  } else if (diff === 1) {
    stardustGain = 18;
    verdictTitle = '咫尺之遥 · 仅差一阶';
    verdictTone = 'close';
    verdictDesc = `非常接近啦！实际为【${round.specimen.label} · ${round.specimen.cnLabel}】（你猜的是 ${guessSpec.label}）。`;
  } else if (diff === 2) {
    stardustGain = 10;
    verdictTitle = '略有偏差 · 初窥端倪';
    verdictTone = 'near';
    verdictDesc = `实际为【${round.specimen.label} · ${round.specimen.cnLabel}】，再多听几遍高阶晶响与钟声的尾音区别～`;
  }

  // 扣减今日次数并累计星尘与统计
  profile.daily.soundChallengeDate = status.today;
  profile.daily.soundChallengeCount = status.used + 1;
  profile.stardust = (profile.stardust || 0) + stardustGain;
  profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + stardustGain;
  profile.stats.soundQuizPlayed = (profile.stats.soundQuizPlayed || 0) + 1;
  if (exact) {
    profile.stats.soundQuizCorrect = (profile.stats.soundQuizCorrect || 0) + 1;
    profile.stats.soundQuizStreak = (profile.stats.soundQuizStreak || 0) + 1;
    profile.stats.soundQuizMaxStreak = Math.max(
      profile.stats.soundQuizMaxStreak || 0,
      profile.stats.soundQuizStreak
    );
  } else {
    profile.stats.soundQuizStreak = 0;
  }

  const hadParticlesBefore = Boolean(profile.unlocks?.shakeParticles);
  profile.updatedAt = Date.now();
  const unlockedAchievements = evaluateAchievements(profile);
  const newlyUnlockedParticles = !hadParticlesBefore && Boolean(profile.unlocks?.shakeParticles);
  const claimableParticleAch = !hadParticlesBefore
    ? unlockedAchievements.find((a) => a.reward?.unlock === 'shakeParticles') || null
    : null;

  round.settled = true;
  round.selectedGuess = guessRarity;
  round.result = {
    exact,
    diff,
    guessRarity,
    guessSpec,
    actualRarity: round.peakRarity,
    actualSpec: round.specimen,
    stardustGain,
    verdictTitle,
    verdictTone,
    verdictDesc,
    remainingToday: Math.max(0, status.limit - (status.used + 1)),
    unlockedAchievements,
    newlyUnlockedParticles,
    claimableParticleAch,
  };
  return { ok: true, ...round.result };
}
