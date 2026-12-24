/**
 * 卡片磨损度百分比系统（0.00% ~ 100.00%）与双轨珍稀度鉴定引擎
 * -----------------------------------------------------------------------------
 * 1. 磨损度百分比：整数万分比 w ∈ [0, 10000] 对应 0.00% ~ 100.00%（零浮点误差），
 *    由 16 位确定性种子 s 派生「边角磨损% (40%) + 边框磨损% (30%) + 表面划痕% (30%)」及「印刷居中度%」。
 * 2. 轨道一 · 品相评分（1.0 ~ 100.0 分 · SSS / SS / S / A / B / C / SP 级）：直观衡量保存完好度。
 * 3. 轨道二 · 综合珍稀度评分（100 ~ 9,999 分）+ 全池超越百分比 + 1/N 理论诞生率：
 *    结合「基础卡阶掉率 × 异画闪膜工艺 × 磨损百分比稀缺度 × 特殊词条（极品零磨/靓号/千年遗物）」，
 *    让玩家一眼看懂任意一张实体卡片在整个游戏中的真实稀有度位置。
 */

import { FOIL_VARIANTS, RARITY_META, RARITY_ORDER } from '../cards-config.js';
import { GAME_CONFIG } from '../config/game-config.js';
import { clamp } from '../physics.js';

export const MAX_COPIES_PER_CARD = 8;

export const FOIL_CODE_TO_KEY = {
  0: null,
  1: 'reverse',
  2: 'prism',
};

export const FOIL_KEY_TO_CODE = {
  none: 0,
  standard: 0,
  reverse: 1,
  prism: 2,
};

/** 吉祥/对称/极值靓号磨损万分比（如 88 = 0.88%, 520 = 5.20%, 888 = 8.88%, 1314 = 13.14%） */
export const LUCKY_WEAR_BPS = new Set([
  0, 1, 7, 66, 77, 88, 99, 168, 520, 666, 777, 888, 999,
  1111, 1314, 2222, 3333, 5200, 6666, 7777, 8888, 9999, 10000,
]);

/** 六阶基础珍稀分（对齐 gacha.js 真实出货率） */
const BASE_RARITY_SCORES = {
  common: 100,
  rare: 220,
  holo: 480,
  ultra: 1100,
  secret: 2400,
  live: 4500,
};

/** 六阶单卡在常规抽包中的近似真实掉率占比（用于计算 1/N 联合诞生概率） */
const BASE_RARITY_PROBS = {
  common: 0.404,
  rare: 0.28,
  holo: 0.186,
  ultra: 0.092,
  secret: 0.028,
  live: 0.01,
};

let _copySeq = 0;

export function makeCopyId() {
  _copySeq = (_copySeq + 1) & 0xfff;
  const ts = (Date.now() % 46656).toString(36);
  const rnd = Math.floor(Math.random() * 46656).toString(36).padStart(3, '0');
  const seq = _copySeq.toString(36);
  return `c${ts}${rnd}${seq}`;
}

export function rollCardSeed() {
  return Math.floor(Math.random() * 65536) & 0xffff;
}

export function foilVariantToCode(foilVariant) {
  if (!foilVariant) return 0;
  if (typeof foilVariant === 'number') return foilVariant === 2 ? 2 : foilVariant === 1 ? 1 : 0;
  if (typeof foilVariant === 'string') {
    if (foilVariant.includes('棱镜') || foilVariant === 'prism') return 2;
    if (foilVariant.includes('逆闪') || foilVariant === 'reverse') return 1;
    return 0;
  }
  return foilVariant.code === 2 || foilVariant.key === 'prism'
    ? 2
    : foilVariant.code === 1 || foilVariant.key === 'reverse'
      ? 1
      : 0;
}

export function foilCodeToVariant(code) {
  const key = FOIL_CODE_TO_KEY[Number(code) || 0];
  if (!key) return null;
  return FOIL_VARIANTS.find((v) => v.key === key) || null;
}

export function foilCodeToLabel(code) {
  const v = foilCodeToVariant(code);
  return v ? v.label : '标准原版';
}

export function isLuckyWearBps(w) {
  return LUCKY_WEAR_BPS.has(Math.round(Number(w) || 0));
}

export function isRelicWearBps(w) {
  return Math.round(Number(w) || 0) >= 9800;
}

export function isZeroWearBps(w) {
  return Math.round(Number(w) || 0) <= 10;
}

export function shouldAutoLockCopy(copy) {
  if (!copy) return false;
  const w = Math.round(Number(copy.w) || 0);
  return w <= 100 || w >= 9800 || isLuckyWearBps(w);
}

export function formatWearPct(wearBps) {
  const w = clamp(Math.round(Number(wearBps) || 0), 0, 10000);
  return `${(w / 100).toFixed(2)}%`;
}

function randIntInclusive(min, max) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return lo + Math.floor(Math.random() * Math.max(1, hi - lo + 1));
}

/**
 * 按五档自然概率分布抽取卡片磨损度（返回整数万分比 0..10000，对应 0.00% ~ 100.00%）
 * - 无瑕典藏 0.00%~1.00%：常规 2.5%（其中 <=0.10% 极品零磨占 0.25%）/ 增益 8.0%
 * - 崭新出厂 1.01%~8.00%：常规 25.5% / 增益 42.0%
 * - 轻微磨损 8.01%~22.00%：常规 44.0% / 增益 35.0%
 * - 久经沙场 22.01%~55.00%：常规 21.0% / 增益 12.0%
 * - 沧桑战损 55.01%~100.00%：常规 7.0%（其中 >=98.00% 千年遗物占 0.35%）/ 增益 3.0%
 */
export function rollCardWearBps({ isGodPack = false, luckBoost = false } = {}) {
  const boosted = Boolean(isGodPack || luckBoost);
  const r = Math.random() * 100;
  if (boosted) {
    if (r < 8.0) {
      return Math.random() < 0.14 ? randIntInclusive(0, 10) : randIntInclusive(11, 100);
    }
    if (r < 50.0) return randIntInclusive(101, 800);
    if (r < 85.0) return randIntInclusive(801, 2200);
    if (r < 97.0) return randIntInclusive(2201, 5500);
    return Math.random() < 0.08 ? randIntInclusive(9800, 10000) : randIntInclusive(5501, 9799);
  }

  if (r < 2.5) {
    return Math.random() < 0.10 ? randIntInclusive(0, 10) : randIntInclusive(11, 100);
  }
  if (r < 28.0) return randIntInclusive(101, 800);
  if (r < 72.0) return randIntInclusive(801, 2200);
  if (r < 93.0) return randIntInclusive(2201, 5500);
  return Math.random() < 0.05 ? randIntInclusive(9800, 10000) : randIntInclusive(5501, 9799);
}

export function createCardCopy({
  wearBps = null,
  seed = null,
  foilVariant = null,
  foilCode = null,
  locked = null,
  id = null,
  isGodPack = false,
  luckBoost = false,
} = {}) {
  const w = clamp(
    wearBps !== null && wearBps !== undefined
      ? Math.round(Number(wearBps))
      : rollCardWearBps({ isGodPack, luckBoost }),
    0,
    10000
  );
  const s =
    seed !== null && seed !== undefined
      ? Math.round(Number(seed)) & 0xffff
      : rollCardSeed();
  const f =
    foilCode !== null && foilCode !== undefined
      ? clamp(Math.round(Number(foilCode)), 0, 2)
      : foilVariantToCode(foilVariant);
  const copy = {
    i: id || makeCopyId(),
    w,
    s,
    f,
  };
  const autoLock = locked !== null ? Boolean(locked) : shouldAutoLockCopy(copy);
  if (autoLock) copy.l = 1;
  return copy;
}

export function normalizeCardCopy(raw) {
  if (!raw || typeof raw !== 'object') {
    return createCardCopy({ wearBps: 450, foilCode: 0 });
  }
  const w = clamp(Math.round(Number(raw.w ?? 450) || 0), 0, 10000);
  const s = (Math.round(Number(raw.s ?? 12345)) || 0) & 0xffff;
  const f = clamp(Math.round(Number(raw.f) || 0), 0, 2);
  const out = {
    i: typeof raw.i === 'string' && raw.i.length > 0 ? raw.i.slice(0, 40) : makeCopyId(),
    w,
    s,
    f,
  };
  if (raw.l) out.l = 1;
  return out;
}

/** 由 16 位种子确定性派生印刷居中度（91.5% ~ 100.0%） */
export function deriveCenteringPctFromSeed(seed) {
  const s = (Number(seed) || 0) & 0xffff;
  const hash = (((s * 2654435761) >>> 0) % 1000) / 1000;
  const val = 100 - Math.pow(hash, 2.25) * 8.4;
  return Number(clamp(val, 91.5, 100.0).toFixed(1));
}

/** 为 2合1 融合精修挑选一个居中度更高的确定性种子（提升 +0.8% ~ +2.4%，最高 100.0%） */
export function pickUpgradedCenteringSeed(curSeed, subSeed = 0) {
  const curC = deriveCenteringPctFromSeed(curSeed);
  const subC = deriveCenteringPctFromSeed(subSeed);
  const baseC = Math.max(curC, subC);
  const targetC = Math.min(100.0, Number((baseC + 1.1).toFixed(1)));
  let bestSeed = curC >= subC ? curSeed & 0xffff : subSeed & 0xffff;
  let bestC = baseC;
  const start = ((curSeed ^ (subSeed * 31)) + 137) & 0xffff;
  for (let step = 0; step < 320; step++) {
    const cand = (start + step * 193) & 0xffff;
    const c = deriveCenteringPctFromSeed(cand);
    if (c >= targetC) {
      return cand;
    }
    if (c > bestC) {
      bestC = c;
      bestSeed = cand;
    }
  }
  return bestSeed;
}

/**
 * 由 { w, s } 确定性派生分部位磨损度百分比（保证 0.4*边角 + 0.3*边框 + 0.3*表面 ≈ 总磨损度%）
 */
export function deriveCopySubMetrics(copy) {
  const w = clamp(Math.round(Number(copy?.w ?? 1200) || 0), 0, 10000);
  const s = (Number(copy?.s ?? 2048) || 0) & 0xffff;
  const wearPct = w / 100;
  const wearNorm = w / 10000;

  const r1 = ((s & 0xff) / 255) * 2 - 1;
  const r2 = (((s >> 8) & 0xff) / 255) * 2 - 1;
  const amp = Math.min(wearPct * 0.34, (100 - wearPct) * 0.34, 11.0);

  const cornerRaw = clamp(wearPct + r1 * amp, 0, 100);
  const edgeRaw = clamp(wearPct + r2 * amp * 0.88, 0, 100);
  const surfaceRaw = clamp((wearPct - 0.4 * cornerRaw - 0.3 * edgeRaw) / 0.3, 0, 100);

  const centeringPct = deriveCenteringPctFromSeed(s);
  const shaderSeed = ((s % 997) + 1) / 998;

  return {
    wearBps: w,
    wearPct: Number(wearPct.toFixed(2)),
    wearNorm,
    cornerPct: Number(cornerRaw.toFixed(2)),
    edgePct: Number(edgeRaw.toFixed(2)),
    surfacePct: Number(surfaceRaw.toFixed(2)),
    centeringPct,
    shaderSeed,
  };
}

export function getWearTierMeta(wearBps) {
  const w = clamp(Math.round(Number(wearBps) || 0), 0, 10000);
  if (w <= 100) {
    return { key: 'pristine', label: '无瑕典藏', short: '无瑕', color: '#ffd96a' };
  }
  if (w <= 800) {
    return { key: 'mint', label: '崭新出厂', short: '崭新', color: '#ffbe3b' };
  }
  if (w <= 2200) {
    return { key: 'light', label: '轻微磨损', short: '轻磨', color: '#7be0b8' };
  }
  if (w <= 5500) {
    return { key: 'moderate', label: '久经沙场', short: '战痕', color: '#9fb0c8' };
  }
  if (w >= 9800) {
    return { key: 'relic', label: '千年遗物', short: '遗物', color: '#f08a6c' };
  }
  return { key: 'scarred', label: '沧桑战损', short: '战损', color: '#b58368' };
}

function getWearScarcityMultiplier(w) {
  if (w <= 10) return 2.18 + 0.04 * ((10 - w) / 10); // 2.18 ~ 2.22 极品零磨
  if (w <= 100) return 1.50 + 0.35 * ((100 - w) / 90); // 1.50 ~ 1.85 无瑕典藏
  if (w <= 800) return 1.10 + 0.28 * ((800 - w) / 700); // 1.10 ~ 1.38 崭新出厂
  if (w <= 2200) return 0.95 + 0.10 * ((2200 - w) / 1400); // 0.95 ~ 1.05 轻微磨损
  if (w <= 5500) return 0.85 + 0.09 * ((5500 - w) / 3300); // 0.85 ~ 0.94 久经沙场
  if (w < 9800) return 0.80 + 0.04 * ((9800 - w) / 4300); // 0.80 ~ 0.84 沧桑战损
  return 1.65 + 0.15 * ((w - 9800) / 200); // 1.65 ~ 1.80 千年遗物反差珍品
}

function getWearTailProbability(w) {
  if (w <= 10) return 0.0025 * Math.max(0.12, (w + 1) / 11);
  if (w <= 100) return 0.0025 + 0.0225 * ((w - 10) / 90);
  if (w <= 800) return 0.025 + 0.255 * ((w - 100) / 700);
  if (w <= 2200) return 0.28 + 0.44 * ((w - 800) / 1400);
  if (w < 9800) return 0.72 + 0.2765 * ((w - 2200) / 7600);
  return 0.0035 * Math.max(0.12, (10001 - w) / 201);
}

function getScarcityTierByScore(score) {
  if (score >= 6000) {
    const t = clamp((score - 6000) / 3999, 0, 1);
    return {
      key: 'mythic',
      title: '神迹孤品',
      color: '#00f5d4',
      beatPct: Number((99.86 + t * 0.136).toFixed(3)),
    };
  }
  if (score >= 3000) {
    const t = clamp((score - 3000) / 2999, 0, 1);
    return {
      key: 'legend',
      title: '传世秘宝',
      color: '#ff6ae2',
      beatPct: Number((98.5 + t * 1.35).toFixed(2)),
    };
  }
  if (score >= 1400) {
    const t = clamp((score - 1400) / 1599, 0, 1);
    return {
      key: 'epic',
      title: '稀世珍品',
      color: '#ffc63b',
      beatPct: Number((93.1 + t * 5.35).toFixed(2)),
    };
  }
  if (score >= 550) {
    const t = clamp((score - 550) / 849, 0, 1);
    return {
      key: 'treasure',
      title: '珍藏佳品',
      color: '#b884ff',
      beatPct: Number((80.0 + t * 13.0).toFixed(1)),
    };
  }
  if (score >= 220) {
    const t = clamp((score - 220) / 329, 0, 1);
    return {
      key: 'select',
      title: '精选藏品',
      color: '#4cdcff',
      beatPct: Number((53.0 + t * 26.8).toFixed(1)),
    };
  }
  const t = clamp((score - 80) / 139, 0, 1);
  return {
    key: 'common',
    title: '常规藏品',
    color: '#b6c5de',
    beatPct: Number((10.0 + t * 42.5).toFixed(1)),
  };
}

/** 计算单张卡牌副本分解可获得的璀璨星尘（含异画 ×1.5 与低磨损/遗物/靓号 ×1.3~×3.0 溢价） */
export function computeCopyDismantleDust(defOrRarity, copy) {
  const rarity = typeof defOrRarity === 'string' ? defOrRarity : defOrRarity?.rarity || 'common';
  const base = GAME_CONFIG.stardust?.duplicateYield?.[rarity] || 2;
  const f = Number(copy?.f) || 0;
  const w = clamp(Math.round(Number(copy?.w ?? 1200) || 0), 0, 10000);
  const foilMult = f > 0 ? GAME_CONFIG.stardust?.foilBonusMultiplier || 1.5 : 1.0;

  let wearMult = 1.0;
  if (w <= 100 || w >= 9800 || isLuckyWearBps(w)) {
    wearMult = 3.0;
  } else if (w <= 300) {
    wearMult = 1.8;
  } else if (w <= 800) {
    wearMult = 1.3;
  }
  return Math.max(1, Math.round(base * foilMult * wearMult));
}

/**
 * 评估任意实体卡牌副本的完整磨损百分比、品相评分、综合珍稀度评分与全池稀缺度结论
 */
export function evaluateCardAppraisal(defOrRarity, copy) {
  const rarity = typeof defOrRarity === 'string' ? defOrRarity : defOrRarity?.rarity || 'common';
  const normCopy = copy && typeof copy === 'object' ? copy : { w: 1200, s: 2048, f: 0 };
  const sub = deriveCopySubMetrics(normCopy);
  const w = sub.wearBps;
  const f = clamp(Math.round(Number(normCopy.f) || 0), 0, 2);

  const wearMeta = getWearTierMeta(w);
  const isLucky = isLuckyWearBps(w);
  const isRelic = isRelicWearBps(w);
  const isZero = isZeroWearBps(w);

  // 1. 轨道一：品相评分（1.0 ~ 100.0 分 · SSS ~ C / SP）
  const rawCond = 100.0 - 0.92 * sub.wearPct - 0.22 * (100.0 - sub.centeringPct);
  const conditionScore = Number(clamp(rawCond, 1.0, 100.0).toFixed(1));
  let conditionGrade = 'B';
  let conditionTitle = '久经沙场';
  if (w <= 100 && conditionScore >= 98.8) {
    conditionGrade = 'SSS';
    conditionTitle = '黑金无瑕';
  } else if (conditionScore >= 95.0) {
    conditionGrade = 'SS';
    conditionTitle = '璀璨金标';
  } else if (conditionScore >= 90.0) {
    conditionGrade = 'S';
    conditionTitle = '秘银优评';
  } else if (conditionScore >= 78.0) {
    conditionGrade = 'A';
    conditionTitle = '优良品相';
  } else if (conditionScore >= 50.0) {
    conditionGrade = 'B';
    conditionTitle = '久经沙场';
  } else if (isRelic) {
    conditionGrade = 'SP';
    conditionTitle = '千年遗物';
  } else {
    conditionGrade = 'C';
    conditionTitle = '沧桑战损';
  }

  // 2. 轨道二：综合珍稀度评分（100 ~ 9,999 分）+ 全池超越百分比 + 1/N 理论概率
  const baseScore = BASE_RARITY_SCORES[rarity] || 100;
  const foilMult = f === 2 ? 1.55 : f === 1 ? 1.45 : 1.0;
  const wearMult = getWearScarcityMultiplier(w);
  const tagBonus = (isZero ? 225 : 0) + (isLucky ? 180 : 0) + (isRelic ? 140 : 0);

  const rawRarityScore = baseScore * foilMult * wearMult + tagBonus;
  const compressedScore =
    rawRarityScore <= 6000
      ? rawRarityScore
      : 6000 + 3999 * (1 - Math.exp(-(rawRarityScore - 6000) / 4800));
  const rarityScore = clamp(Math.round(compressedScore), 80, 9999);

  const scarcity = getScarcityTierByScore(rarityScore);

  const pRarity = BASE_RARITY_PROBS[rarity] || 0.404;
  const isCommon = rarity === 'common';
  const pFoil = f === 0 ? (isCommon ? 0.84 : 0.76) : isCommon ? 0.08 : 0.12;
  let pWear = getWearTailProbability(w);
  if (isLucky && w > 10 && w < 9800) {
    pWear = Math.min(pWear, 0.012);
  }
  const jointProb = clamp(pRarity * pFoil * pWear, 1 / 250000, 0.45);
  const oddsOneIn = Math.max(2, Math.round(1 / jointProb));

  return {
    copyId: normCopy.i || '',
    foilCode: f,
    foilLabel: foilCodeToLabel(f),
    locked: Boolean(normCopy.l),
    wearBps: w,
    wearPct: sub.wearPct,
    wearPctStr: formatWearPct(w),
    wearNorm: sub.wearNorm,
    shaderSeed: sub.shaderSeed,
    cornerPct: sub.cornerPct,
    edgePct: sub.edgePct,
    surfacePct: sub.surfacePct,
    centeringPct: sub.centeringPct,
    wearTier: wearMeta.key,
    wearTierLabel: wearMeta.label,
    wearTierShort: wearMeta.short,
    wearColor: wearMeta.color,
    conditionScore,
    conditionScoreStr: conditionScore.toFixed(1),
    conditionGrade,
    conditionTitle,
    rarityScore,
    scarcityTierKey: scarcity.key,
    scarcityTitle: scarcity.title,
    scarcityColor: scarcity.color,
    beatPct: scarcity.beatPct,
    beatPctStr: `${scarcity.beatPct}%`,
    oddsOneIn,
    isLuckyWear: isLucky,
    isRelic,
    isZeroWear: isZero,
    isAutoLockWorthy: w <= 100 || isRelic || isLucky,
    dismantleDust: computeCopyDismantleDust(rarity, normCopy),
  };
}

/** 对同一卡牌的多个实体副本按珍稀度评分由高到低排序（同分优先更低磨损度、更高异画） */
export function sortCopiesByRarityScore(defOrRarity, copies) {
  if (!Array.isArray(copies) || copies.length <= 1) return [...(copies || [])];
  const scored = copies.map((c) => ({
    copy: c,
    app: evaluateCardAppraisal(defOrRarity, c),
  }));
  scored.sort((a, b) => {
    if (b.app.rarityScore !== a.app.rarityScore) return b.app.rarityScore - a.app.rarityScore;
    if (a.copy.w !== b.copy.w) return a.copy.w - b.copy.w;
    return (b.copy.f || 0) - (a.copy.f || 0);
  });
  return scored.map((x) => x.copy);
}

/** 获取某张已拥有卡牌的当前展示主卡副本（优先玩家指定的 primaryId，否则取最高珍稀评分副本） */
export function getBestCopyForRecord(defOrRarity, ownedRec) {
  if (!ownedRec || !Array.isArray(ownedRec.copies) || !ownedRec.copies.length) {
    return null;
  }
  if (ownedRec.primaryId) {
    const pinned = ownedRec.copies.find((c) => c.i === ownedRec.primaryId);
    if (pinned) return pinned;
  }
  return sortCopiesByRarityScore(defOrRarity, ownedRec.copies)[0] || ownedRec.copies[0];
}

/** 汇总全馆「总珍稀评分」（每张已拥有图鉴卡取其最高珍稀分副本求和）及镇馆统计 */
export function computeTotalCollectionRarityScore(profile, allPacks) {
  let totalScore = 0;
  let sssCount = 0;
  let mythicCount = 0;
  let relicOrLuckyCount = 0;
  let totalCopies = 0;
  let spareCopies = 0;

  for (const pack of allPacks || []) {
    const st = profile?.packs?.[pack.id];
    if (!st?.owned) continue;
    for (const def of pack.cards) {
      const rec = st.owned[def.id];
      if (!rec) continue;
      const copies = Array.isArray(rec.copies) ? rec.copies : [];
      totalCopies += copies.length || 1;
      spareCopies += Math.max(0, copies.length - 1);
      const best = getBestCopyForRecord(def, rec);
      if (best) {
        const app = evaluateCardAppraisal(def, best);
        totalScore += app.rarityScore;
      }
      for (const c of copies) {
        const app = evaluateCardAppraisal(def, c);
        if (app.conditionGrade === 'SSS') sssCount += 1;
        if (app.scarcityTierKey === 'mythic') mythicCount += 1;
        if (app.isRelic || app.isLuckyWear) relicOrLuckyCount += 1;
      }
    }
  }

  return {
    totalScore,
    sssCount,
    mythicCount,
    relicOrLuckyCount,
    totalCopies,
    spareCopies,
  };
}

export function getNextRarityKey(rarity) {
  const idx = RARITY_ORDER.indexOf(rarity);
  if (idx < 0 || idx >= RARITY_ORDER.length - 1) return null;
  return RARITY_ORDER[idx + 1];
}

/**
 * 5合1 汰换升阶实时预览：计算材料平均磨损百分比、预计产出磨损百分比区间、异画继承率与预计珍稀分
 */
export function previewTradeUpOutcome(materialItems) {
  if (!Array.isArray(materialItems) || materialItems.length === 0) return null;
  const sourceRarity = materialItems[0].def.rarity;
  const targetRarity = getNextRarityKey(sourceRarity);
  if (!targetRarity) return null;

  const n = materialItems.length;
  const avgWearBps = Math.round(
    materialItems.reduce((sum, x) => sum + (Number(x.copy?.w) || 0), 0) / n
  );
  const foilCount = materialItems.filter((x) => (Number(x.copy?.f) || 0) > 0).length;
  const foilChancePct = Math.min(100, foilCount * 20);

  const ipCounts = {};
  for (const item of materialItems) {
    const ipId = item.ipId || 'frieren';
    ipCounts[ipId] = (ipCounts[ipId] || 0) + 1;
  }
  const ipWeights = Object.entries(ipCounts).map(([ipId, cnt]) => ({
    ipId,
    pct: Math.round((cnt / n) * 100),
  }));

  // 产出磨损公式：0.88 * avgWear + [-1.20%, +2.20%] 微扰（最低可冲进 0.00%~1.00% 无瑕！）
  const estMinBps = clamp(Math.round(avgWearBps * 0.82 - 80), 0, 10000);
  const estMaxBps = clamp(Math.round(avgWearBps * 0.94 + 220), Math.min(10000, estMinBps + 35), 10000);

  const lowSample = evaluateCardAppraisal(targetRarity, { w: estMaxBps, s: 20000, f: 0 });
  const highSample = evaluateCardAppraisal(targetRarity, {
    w: estMinBps,
    s: 12,
    f: foilChancePct >= 60 ? 2 : foilChancePct >= 20 ? 1 : 0,
  });

  const dustCost = GAME_CONFIG.alchemy?.tradeUpDustCost?.[sourceRarity] ?? 20;

  return {
    sourceRarity,
    targetRarity,
    count: n,
    ready: n === 5,
    dustCost,
    avgWearBps,
    avgWearPctStr: formatWearPct(avgWearBps),
    estMinBps,
    estMaxBps,
    estMinWearStr: formatWearPct(estMinBps),
    estMaxWearStr: formatWearPct(estMaxBps),
    foilCount,
    foilChancePct,
    ipWeights,
    estMinScore: Math.min(lowSample.rarityScore, highSample.rarityScore),
    estMaxScore: Math.max(lowSample.rarityScore, highSample.rarityScore),
  };
}

/**
 * 2合1 同名融合精修实时预览：主卡磨损度百分比直接削减 40% ~ 55%，居中度提升，并无损合并副卡异画
 */
export function previewPolishOutcome(def, mainCopy, subCopy) {
  if (!def || !mainCopy) return null;
  const curApp = evaluateCardAppraisal(def, mainCopy);
  const curW = curApp.wearBps;
  // 削减 42% ~ 55% 磨损（且至少降低 0.25% 即 25 bps，方便从 1.20% 临门一脚冲进 <=1.00% SSS 无瑕！）
  const estMinBps = clamp(Math.min(Math.round(curW * 0.45), curW - 35), 0, 10000);
  const estMaxBps = clamp(Math.min(Math.round(curW * 0.58), Math.max(0, curW - 20)), estMinBps, 10000);

  const mergedFoil = subCopy ? Math.max(Number(mainCopy.f) || 0, Number(subCopy.f) || 0) : Number(mainCopy.f) || 0;
  const nextSeed = pickUpgradedCenteringSeed(mainCopy.s, subCopy?.s || 0);

  const minNextApp = evaluateCardAppraisal(def, { w: estMaxBps, s: nextSeed, f: mergedFoil });
  const maxNextApp = evaluateCardAppraisal(def, { w: estMinBps, s: nextSeed, f: mergedFoil });
  const dustCost = GAME_CONFIG.alchemy?.polishDustCost?.[def.rarity] ?? 30;

  return {
    curApp,
    dustCost,
    mergedFoil,
    inheritsNewFoil: mergedFoil > (Number(mainCopy.f) || 0),
    estMinBps,
    estMaxBps,
    estMinWearStr: formatWearPct(estMinBps),
    estMaxWearStr: formatWearPct(estMaxBps),
    estMinScore: Math.min(minNextApp.rarityScore, maxNextApp.rarityScore),
    estMaxScore: Math.max(minNextApp.rarityScore, maxNextApp.rarityScore),
    estGainMin: Math.max(0, Math.min(minNextApp.rarityScore, maxNextApp.rarityScore) - curApp.rarityScore),
    estGainMax: Math.max(0, Math.max(minNextApp.rarityScore, maxNextApp.rarityScore) - curApp.rarityScore),
    estBestGrade: maxNextApp.conditionGrade,
  };
}
