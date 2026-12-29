/**
 * PRISM 品相评级 2.0 引擎（数字黑金标 1~10★ / R10 · 五档品相收藏 · 轻量品相养护）
 * -----------------------------------------------------------------------------
 * 1. 数字评级体系（对齐 prism-admin 服务端 evaluateServerCardGrade）：
 *    - 10★ 黑金无瑕（0.00% ~ 0.10%）   -> gradeVisual: 'black-gold'
 *    - 10  璀璨金标（0.11% ~ 1.00%）   -> gradeVisual: 'gold'
 *    - R10 千年遗物（98.00% ~ 100.00%）-> gradeVisual: 'relic'
 *    - 9   秘银优评（1.01% ~ 4.00%）   -> gradeVisual: 'silver'
 *    - 8   翡翠品相（4.01% ~ 12.00%）  -> gradeVisual: 'emerald'
 *    - 7   轻痕良评（12.01% ~ 28.00%） -> gradeVisual: 'ice'
 *    - 5~6 战痕铜评（28.01% ~ 60.00%） -> gradeVisual: 'bronze'
 *    - 1~4 历战铁评（60.01% ~ 97.99%） -> gradeVisual: 'iron'
 * 2. 五档品相分类（无瑕 / 崭新 / 轻痕 / 战痕 / 遗物）：
 *    - 每张卡在每个品相分类下至多保留最佳 1 张（共 ≤5 张），自动继承最高异画闪膜。
 *    - 重复抽中始终即时凝结经典星尘，并静默择优进化对应档位的品相，彻底告别繁重背包与手工分解。
 */

import { FOIL_VARIANTS, RARITY_ORDER } from '../cards-config.js';
import { GAME_CONFIG } from '../config/game-config.js';
import { clamp } from '../physics.js';

export const MAX_COPIES_PER_CARD = 5;

export const WEAR_CATEGORIES = [
  { key: 'pristine', label: '无瑕', rangeText: '0.00% ~ 1.00%', order: 0 },
  { key: 'mint', label: '崭新', rangeText: '1.01% ~ 8.00%', order: 1 },
  { key: 'light', label: '轻痕', rangeText: '8.01% ~ 28.00%', order: 2 },
  { key: 'worn', label: '战痕', rangeText: '28.01% ~ 97.99%', order: 3 },
  { key: 'relic', label: '遗物', rangeText: '98.00% ~ 100.00%', order: 4 },
];

export const WEAR_CATEGORY_ORDER = {
  pristine: 0,
  relic: 1,
  mint: 2,
  light: 3,
  worn: 4,
};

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

/** 吉祥 / 对称 / 极值靓号磨损万分比（与 prism-admin 服务端 LUCKY_WEAR_BPS_MAP 完全一致） */
export const LUCKY_WEAR_BPS = new Set([
  0, 1, 7, 66, 77, 88, 99, 168, 520, 666, 777, 888, 999,
  1111, 1314, 2222, 3333, 5200, 6666, 7777, 8888, 9999, 10000,
]);

const RARITY_POINT_WEIGHTS = {
  common: 1,
  rare: 2,
  holo: 4,
  ultra: 8,
  secret: 16,
  live: 28,
};

const BASE_RARITY_SCORES = {
  common: 100,
  rare: 220,
  holo: 480,
  ultra: 1100,
  secret: 2400,
  live: 4500,
};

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
 * - 无瑕 0.00%~1.00%：常规 2.5%（其中 <=0.10% 10★ 黑金占 0.25%）/ 增益 8.0%
 * - 崭新 1.01%~8.00%：常规 25.5% / 增益 42.0%
 * - 轻痕 8.01%~28.00%：常规 44.0% / 增益 35.0%
 * - 战痕 28.01%~97.99%：常规 27.6% / 增益 14.5%
 * - 遗物 98.00%~100.00%：常规 0.40% / 增益 0.50%
 */
export function rollCardWearBps({ isGodPack = false, luckBoost = false } = {}) {
  const boosted = Boolean(isGodPack || luckBoost);
  const r = Math.random() * 100;
  if (boosted) {
    if (r < 8.0) {
      return Math.random() < 0.14 ? randIntInclusive(0, 10) : randIntInclusive(11, 100);
    }
    if (r < 50.0) return randIntInclusive(101, 800);
    if (r < 85.0) return randIntInclusive(801, 2800);
    if (r < 99.5) return randIntInclusive(2801, 9799);
    return randIntInclusive(9800, 10000);
  }

  if (r < 2.5) {
    return Math.random() < 0.10 ? randIntInclusive(0, 10) : randIntInclusive(11, 100);
  }
  if (r < 28.0) return randIntInclusive(101, 800);
  if (r < 72.0) return randIntInclusive(801, 2800);
  if (r < 99.6) return randIntInclusive(2801, 9799);
  return randIntInclusive(9800, 10000);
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

/** 确定性计算磨损档位分类（严格五档：无瑕 / 崭新 / 轻痕 / 战痕 / 遗物） */
export function getWearCategoryMeta(wearBps) {
  const w = clamp(Math.round(Number(wearBps) || 0), 0, 10000);
  if (w <= 100) {
    return { key: 'pristine', label: '无瑕', fullLabel: '无瑕典藏', color: '#ffd96a', order: 0 };
  }
  if (w >= 9800) {
    return { key: 'relic', label: '遗物', fullLabel: '千年遗物', color: '#f08a6c', order: 4 };
  }
  if (w <= 800) {
    return { key: 'mint', label: '崭新', fullLabel: '崭新出厂', color: '#dce6f4', order: 1 };
  }
  if (w <= 2800) {
    return { key: 'light', label: '轻痕', fullLabel: '轻微痕迹', color: '#6fd3ff', order: 2 };
  }
  return { key: 'worn', label: '战痕', fullLabel: '沧桑战痕', color: '#c49068', order: 3 };
}

export function getWearTierMeta(wearBps) {
  const cat = getWearCategoryMeta(wearBps);
  return {
    key: cat.key,
    label: cat.fullLabel,
    short: cat.label,
    color: cat.color,
  };
}

/** 数字评级与视觉等级映射（严格与 prism-admin 服务端 evaluateServerCardGrade 保持一致） */
export function getNumericGradeMeta(wearBps) {
  const w = clamp(Math.round(Number(wearBps) || 0), 0, 10000);
  if (w <= 10) {
    return {
      gradeShort: '10★',
      gradeNum: 10.5,
      gradeVisual: 'black-gold',
      gradeTitle: '黑金无瑕',
      wearCategory: 'pristine',
      wearCategoryLabel: '无瑕',
      priority: 110,
      color: '#ffd96a',
    };
  }
  if (w <= 100) {
    return {
      gradeShort: '10',
      gradeNum: 10,
      gradeVisual: 'gold',
      gradeTitle: '璀璨金标',
      wearCategory: 'pristine',
      wearCategoryLabel: '无瑕',
      priority: 100,
      color: '#ffbe3b',
    };
  }
  if (w >= 9800) {
    return {
      gradeShort: 'R10',
      gradeNum: 10,
      gradeVisual: 'relic',
      gradeTitle: '千年遗物',
      wearCategory: 'relic',
      wearCategoryLabel: '遗物',
      priority: 96,
      color: '#f08a6c',
    };
  }
  if (w <= 400) {
    return {
      gradeShort: '9',
      gradeNum: 9,
      gradeVisual: 'silver',
      gradeTitle: '秘银优评',
      wearCategory: 'mint',
      wearCategoryLabel: '崭新',
      priority: 90,
      color: '#d8e4f5',
    };
  }
  if (w <= 800) {
    return {
      gradeShort: '8',
      gradeNum: 8,
      gradeVisual: 'emerald',
      gradeTitle: '翡翠品相',
      wearCategory: 'mint',
      wearCategoryLabel: '崭新',
      priority: 82,
      color: '#4de1a0',
    };
  }
  if (w <= 1200) {
    return {
      gradeShort: '8',
      gradeNum: 8,
      gradeVisual: 'emerald',
      gradeTitle: '轻痕优评',
      wearCategory: 'light',
      wearCategoryLabel: '轻痕',
      priority: 80,
      color: '#4de1a0',
    };
  }
  if (w <= 2800) {
    return {
      gradeShort: '7',
      gradeNum: 7,
      gradeVisual: 'ice',
      gradeTitle: '轻痕良评',
      wearCategory: 'light',
      wearCategoryLabel: '轻痕',
      priority: 70,
      color: '#5ec9ff',
    };
  }
  if (w <= 4500) {
    return {
      gradeShort: '6',
      gradeNum: 6,
      gradeVisual: 'bronze',
      gradeTitle: '战痕铜评',
      wearCategory: 'worn',
      wearCategoryLabel: '战痕',
      priority: 60,
      color: '#d29969',
    };
  }
  if (w <= 6000) {
    return {
      gradeShort: '5',
      gradeNum: 5,
      gradeVisual: 'bronze',
      gradeTitle: '久经战痕',
      wearCategory: 'worn',
      wearCategoryLabel: '战痕',
      priority: 50,
      color: '#c4895c',
    };
  }
  if (w <= 7500) {
    return {
      gradeShort: '4',
      gradeNum: 4,
      gradeVisual: 'iron',
      gradeTitle: '历战印记',
      wearCategory: 'worn',
      wearCategoryLabel: '战痕',
      priority: 40,
      color: '#9aa7b8',
    };
  }
  if (w <= 8800) {
    return {
      gradeShort: '3',
      gradeNum: 3,
      gradeVisual: 'iron',
      gradeTitle: '斑驳战痕',
      wearCategory: 'worn',
      wearCategoryLabel: '战痕',
      priority: 30,
      color: '#8f9cac',
    };
  }
  if (w <= 9400) {
    return {
      gradeShort: '2',
      gradeNum: 2,
      gradeVisual: 'iron',
      gradeTitle: '沧桑旧痕',
      wearCategory: 'worn',
      wearCategoryLabel: '战痕',
      priority: 20,
      color: '#8591a1',
    };
  }
  return {
    gradeShort: '1',
    gradeNum: 1,
    gradeVisual: 'iron',
    gradeTitle: '古旧战损',
    wearCategory: 'worn',
    wearCategoryLabel: '战痕',
    priority: 10,
    color: '#7a8696',
  };
}

/** 由 16 位种子确定性派生印刷居中度（91.5% ~ 100.0%） */
export function deriveCenteringPctFromSeed(seed) {
  const s = (Number(seed) || 0) & 0xffff;
  const hash = (((s * 2654435761) >>> 0) % 1000) / 1000;
  const val = 100 - Math.pow(hash, 2.25) * 8.4;
  return Number(clamp(val, 91.5, 100.0).toFixed(1));
}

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
    if (c >= targetC) return cand;
    if (c > bestC) {
      bestC = c;
      bestSeed = cand;
    }
  }
  return bestSeed;
}

/** 由 { w, s } 确定性派生磨损指标与 Shader 种子 */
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

function getWearScarcityMultiplier(w) {
  if (w <= 10) return 2.20;
  if (w <= 100) return 1.55 + 0.30 * ((100 - w) / 90);
  if (w <= 800) return 1.12 + 0.25 * ((800 - w) / 700);
  if (w <= 2800) return 0.95 + 0.12 * ((2800 - w) / 2000);
  if (w < 9800) return 0.82 + 0.08 * ((9800 - w) / 7000);
  return 1.72 + 0.15 * ((w - 9800) / 200);
}

function getWearTailProbability(w) {
  if (w <= 10) return 0.0025 * Math.max(0.12, (w + 1) / 11);
  if (w <= 100) return 0.0025 + 0.0225 * ((w - 10) / 90);
  if (w <= 800) return 0.025 + 0.255 * ((w - 100) / 700);
  if (w <= 2800) return 0.28 + 0.44 * ((w - 800) / 2000);
  if (w < 9800) return 0.72 + 0.276 * ((w - 2800) / 7000);
  return 0.004 * Math.max(0.12, (10001 - w) / 201);
}

function getScarcityTierByScore(score) {
  if (score >= 6000) {
    const t = clamp((score - 6000) / 3999, 0, 1);
    return { key: 'mythic', title: '神迹孤品', color: '#00f5d4', beatPct: Number((99.86 + t * 0.136).toFixed(3)) };
  }
  if (score >= 3000) {
    const t = clamp((score - 3000) / 2999, 0, 1);
    return { key: 'legend', title: '传世秘宝', color: '#ff6ae2', beatPct: Number((98.5 + t * 1.35).toFixed(2)) };
  }
  if (score >= 1400) {
    const t = clamp((score - 1400) / 1599, 0, 1);
    return { key: 'epic', title: '稀世珍品', color: '#ffc63b', beatPct: Number((93.1 + t * 5.35).toFixed(2)) };
  }
  if (score >= 550) {
    const t = clamp((score - 550) / 849, 0, 1);
    return { key: 'treasure', title: '珍藏佳品', color: '#b884ff', beatPct: Number((80.0 + t * 13.0).toFixed(1)) };
  }
  if (score >= 220) {
    const t = clamp((score - 220) / 329, 0, 1);
    return { key: 'select', title: '精选藏品', color: '#4cdcff', beatPct: Number((53.0 + t * 26.8).toFixed(1)) };
  }
  const t = clamp((score - 80) / 139, 0, 1);
  return { key: 'common', title: '常规藏品', color: '#b6c5de', beatPct: Number((10.0 + t * 42.5).toFixed(1)) };
}

/** 重复抽中时的星尘产出（经典即时转化 + 异画 ×1.5 + 10★/10/R10/靓号额外星尘惊喜加成） */
export function computeDuplicateCardDust(defOrRarity, copy, { gradingUnlocked = false } = {}) {
  const rarity = typeof defOrRarity === 'string' ? defOrRarity : defOrRarity?.rarity || 'common';
  const base = GAME_CONFIG.stardust?.duplicateYield?.[rarity] || 2;
  const f = Number(copy?.f) || 0;
  const w = clamp(Math.round(Number(copy?.w ?? 1200) || 0), 0, 10000);
  const foilMult = f > 0 ? GAME_CONFIG.stardust?.foilBonusMultiplier || 1.5 : 1.0;
  const eventMult = Math.max(1, Number(GAME_CONFIG.stardust?.eventDustMultiplier) || 1);

  let gradeMult = 1.0;
  if (gradingUnlocked) {
    if (w <= 10) gradeMult = 1.8;
    else if (w <= 100 || w >= 9800 || isLuckyWearBps(w)) gradeMult = 1.4;
  }
  return Math.max(1, Math.round(base * foilMult * eventMult * gradeMult));
}

export function computeCopyDismantleDust(defOrRarity, copy) {
  return computeDuplicateCardDust(defOrRarity, copy, { gradingUnlocked: true });
}

/**
 * 评估单张实体卡牌副本的完整数字评级（1~10★ / R10）、磨损档位与馆藏积分
 */
export function evaluateCardAppraisal(defOrRarity, copy) {
  const rarity = typeof defOrRarity === 'string' ? defOrRarity : defOrRarity?.rarity || 'common';
  const normCopy = copy && typeof copy === 'object' ? copy : { w: 1200, s: 2048, f: 0 };
  const sub = deriveCopySubMetrics(normCopy);
  const w = sub.wearBps;
  const f = clamp(Math.round(Number(normCopy.f) || 0), 0, 2);

  const grade = getNumericGradeMeta(w);
  const wearMeta = getWearTierMeta(w);
  const isLucky = isLuckyWearBps(w);
  const isRelic = isRelicWearBps(w);
  const isZero = isZeroWearBps(w);
  const isBlackGold = w <= 10;
  const isGoldOrBetter = w <= 100;

  // 对齐 prism-admin 服务端的馆藏分（pointScore）
  const baseW = RARITY_POINT_WEIGHTS[rarity] || 1;
  const foilBoost = f === 2 ? 1.45 : f === 1 ? 1.3 : 1.0;
  const gradeBoost =
    grade.gradeNum >= 10.5
      ? 2.2
      : grade.gradeNum >= 10
        ? 1.65
        : grade.gradeNum >= 9
          ? 1.3
          : grade.gradeNum >= 8
            ? 1.12
            : 1.0;
  const pointScore = Math.round(baseW * 10 * foilBoost * gradeBoost + (isLucky ? 18 : 0));

  // 兼容旧字段 rarityScore & conditionScore
  const rawCond = 100.0 - 0.92 * sub.wearPct - 0.22 * (100.0 - sub.centeringPct);
  const conditionScore = Number(clamp(rawCond, 1.0, 100.0).toFixed(1));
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

    // Grading 2.0 数字黑金标与五档品相核心字段
    gradeShort: grade.gradeShort,
    gradeNum: grade.gradeNum,
    gradeVisual: grade.gradeVisual,
    gradeTitle: grade.gradeTitle,
    gradePriority: grade.priority,
    gradeColor: grade.color,
    wearCategory: grade.wearCategory,
    wearCategoryLabel: grade.wearCategoryLabel,
    pointScore,
    isBlackGold,
    isGoldOrBetter,
    isTopTier: isGoldOrBetter || isRelic,

    // 兼容字段
    wearTier: wearMeta.key,
    wearTierLabel: wearMeta.label,
    wearTierShort: wearMeta.short,
    wearColor: wearMeta.color,
    conditionScore,
    conditionScoreStr: conditionScore.toFixed(1),
    conditionGrade: grade.gradeShort,
    conditionTitle: grade.gradeTitle,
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
    isAutoLockWorthy: isGoldOrBetter || isRelic || isLucky,
    dismantleDust: computeDuplicateCardDust(rarity, normCopy, { gradingUnlocked: true }),
  };
}

/** 比较同一品相分类下的两张副本：遗物档越接近 100% 越佳，其余四档越接近 0% 越佳（靓号优先） */
function isIncomingBetterInSameCategory(category, existing, incoming) {
  const eW = Math.round(Number(existing?.w) || 0);
  const iW = Math.round(Number(incoming?.w) || 0);
  const eLucky = isLuckyWearBps(eW);
  const iLucky = isLuckyWearBps(iW);

  if (category === 'relic') {
    if (iW !== eW) return iW > eW;
    return (incoming.f || 0) > (existing.f || 0);
  }
  if (category === 'pristine') {
    // 10★（<=10）永远优于普通 10
    if ((iW <= 10) !== (eW <= 10)) return iW <= 10;
    if (iW !== eW) return iW < eW;
    return (incoming.f || 0) > (existing.f || 0);
  }
  if (iLucky !== eLucky) return iLucky;
  if (iW !== eW) return iW < eW;
  return (incoming.f || 0) > (existing.f || 0);
}

/** 对同一卡牌的不同品相档位副本按优先级由高到低排序（10★ > 10 > R10 > 9 > 8 > 7 > 6..1） */
export function sortCopiesByRarityScore(defOrRarity, copies) {
  if (!Array.isArray(copies) || copies.length <= 1) return [...(copies || [])];
  const scored = copies.map((c) => ({
    copy: c,
    app: evaluateCardAppraisal(defOrRarity, c),
  }));
  scored.sort((a, b) => {
    if (b.app.gradePriority !== a.app.gradePriority) return b.app.gradePriority - a.app.gradePriority;
    if (b.app.isLuckyWear !== a.app.isLuckyWear) return b.app.isLuckyWear ? 1 : -1;
    if (a.app.wearCategory === 'relic' && b.app.wearCategory === 'relic') {
      if (b.copy.w !== a.copy.w) return b.copy.w - a.copy.w;
    } else if (a.copy.w !== b.copy.w) {
      return a.copy.w - b.copy.w;
    }
    return (b.copy.f || 0) - (a.copy.f || 0);
  });
  return scored.map((x) => x.copy);
}

/** 将任意副本列表按「每品相档位至多保留最佳 1 张」自动归并压缩（绝不丢失最高异画闪膜） */
export function compactCopiesByCategory(defOrRarity, copies) {
  if (!Array.isArray(copies) || copies.length === 0) return [];
  const byCategory = new Map();
  let highestFoil = 0;

  for (const raw of copies) {
    if (!raw || typeof raw !== 'object') continue;
    const norm = normalizeCardCopy(raw);
    highestFoil = Math.max(highestFoil, norm.f || 0);
    const cat = getWearCategoryMeta(norm.w).key;
    const prev = byCategory.get(cat);
    if (!prev) {
      byCategory.set(cat, norm);
    } else {
      const mergedFoil = Math.max(prev.f || 0, norm.f || 0);
      const mergedLock = prev.l || norm.l ? 1 : 0;
      if (isIncomingBetterInSameCategory(cat, prev, norm)) {
        const winner = { ...norm, f: mergedFoil };
        if (mergedLock) winner.l = 1;
        byCategory.set(cat, winner);
      } else {
        const winner = { ...prev, f: mergedFoil };
        if (mergedLock) winner.l = 1;
        byCategory.set(cat, winner);
      }
    }
  }

  // 所有已保留品相档位均保持各自最高异画，最高档主卡同步继承最高异画
  const sorted = sortCopiesByRarityScore(defOrRarity, [...byCategory.values()]);
  if (sorted.length > 0 && highestFoil > (sorted[0].f || 0)) {
    sorted[0] = { ...sorted[0], f: highestFoil };
  }
  return sorted.slice(0, MAX_COPIES_PER_CARD);
}

/**
 * 将新抽中的实体卡副本按五档分类自动合并进化：
 * - 新档位：直接收录（最多 5 档：无瑕 / 崭新 / 轻痕 / 战痕 / 遗物）
 * - 同档位：与既有副本比对，择优替换并无损继承最高异画闪膜
 */
export function mergeCopyIntoCategoryCopies(defOrRarity, existingCopies, incomingCopy) {
  const normIncoming = normalizeCardCopy(incomingCopy);
  const incomingCat = getWearCategoryMeta(normIncoming.w);
  const baseList = compactCopiesByCategory(defOrRarity, existingCopies || []);

  if (baseList.length === 0) {
    return {
      copies: [normIncoming],
      keptCopy: normIncoming,
      outcome: 'new_card',
      wearCategory: incomingCat.key,
      wearCategoryLabel: incomingCat.label,
      prevWearBps: null,
      newWearBps: normIncoming.w,
      foilUpgraded: false,
    };
  }

  const existIdx = baseList.findIndex((c) => getWearCategoryMeta(c.w).key === incomingCat.key);
  if (existIdx < 0) {
    const nextList = sortCopiesByRarityScore(defOrRarity, [...baseList, normIncoming]);
    return {
      copies: nextList,
      keptCopy: normIncoming,
      outcome: 'new_category',
      wearCategory: incomingCat.key,
      wearCategoryLabel: incomingCat.label,
      prevWearBps: null,
      newWearBps: normIncoming.w,
      foilUpgraded: false,
    };
  }

  const existing = baseList[existIdx];
  const mergedFoil = Math.max(existing.f || 0, normIncoming.f || 0);
  const foilUpgraded = mergedFoil > (existing.f || 0);
  const mergedLock = existing.l || normIncoming.l ? 1 : 0;

  if (isIncomingBetterInSameCategory(incomingCat.key, existing, normIncoming)) {
    const winner = { ...normIncoming, i: existing.i, f: mergedFoil };
    if (mergedLock) winner.l = 1;
    const nextList = [...baseList];
    nextList[existIdx] = winner;
    return {
      copies: sortCopiesByRarityScore(defOrRarity, nextList),
      keptCopy: winner,
      outcome: 'upgraded',
      wearCategory: incomingCat.key,
      wearCategoryLabel: incomingCat.label,
      prevWearBps: existing.w,
      newWearBps: winner.w,
      foilUpgraded,
    };
  }

  const updatedExisting = { ...existing, f: mergedFoil };
  if (mergedLock) updatedExisting.l = 1;
  const nextList = [...baseList];
  nextList[existIdx] = updatedExisting;
  return {
    copies: sortCopiesByRarityScore(defOrRarity, nextList),
    keptCopy: updatedExisting,
    outcome: foilUpgraded ? 'foil_upgraded' : 'kept_existing',
    wearCategory: incomingCat.key,
    wearCategoryLabel: incomingCat.label,
    prevWearBps: existing.w,
    newWearBps: existing.w,
    foilUpgraded,
  };
}

/** 获取某张已拥有卡牌的当前展示主卡副本（优先玩家钦定 primaryId，否则取最高评级副本） */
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

/** 轻量「品相养护」预览（普通星尘养护最低至 1.00% 金标；店老板 Lv.3+ 每周大师精修可冲向 0.00% 10★ 黑金） */
export function previewCardCare(def, copy, { isMaster = false } = {}) {
  if (!def || !copy) return null;
  const curApp = evaluateCardAppraisal(def, copy);
  const cfg = GAME_CONFIG.cardCare || {};
  const w = curApp.wearBps;

  if (curApp.isRelic) {
    return {
      canCare: false,
      blockedReason: '千年遗物受时光封印保护，无法进行抛光养护',
      curApp,
      dustCost: 0,
    };
  }

  if (isMaster) {
    const maxBps = cfg.masterEligibleMaxBps ?? 300;
    if (w <= 0) {
      return { canCare: false, blockedReason: '该卡已达 0.00% 绝尘黑金无瑕，无需精修', curApp, dustCost: 0 };
    }
    if (w > maxBps) {
      return {
        canCare: false,
        blockedReason: `大师精修仅限磨损 ≤${formatWearPct(maxBps)} 的极品好胚，请先日常养护降低磨损`,
        curApp,
        dustCost: 0,
      };
    }
    const estMinBps = clamp(Math.min(Math.round(w * 0.22), Math.max(0, w - 35)), 0, w);
    const estMaxBps = clamp(Math.min(Math.round(w * 0.45), Math.max(0, w - 18)), estMinBps, w);
    const bestApp = evaluateCardAppraisal(def, { ...copy, w: estMinBps });
    return {
      canCare: true,
      isMaster: true,
      curApp,
      dustCost: 0,
      estMinBps,
      estMaxBps,
      estMinWearStr: formatWearPct(estMinBps),
      estMaxWearStr: formatWearPct(estMaxBps),
      estBestGrade: bestApp.gradeShort,
      estBestVisual: bestApp.gradeVisual,
    };
  }

  const floorBps = cfg.floorBps ?? 100;
  if (w <= floorBps) {
    return {
      canCare: false,
      blockedReason:
        w <= 10
          ? '该卡已是 10★ 黑金无瑕巅峰品相'
          : '该卡已达 10 璀璨金标，如需冲刺 10★ 黑金请使用店老板每周「大师精修」',
      curApp,
      dustCost: 0,
    };
  }

  const dustCost = cfg.dustCostByRarity?.[def.rarity] ?? 15;
  const estMinBps = clamp(Math.min(Math.round(w * 0.68), w - 28), floorBps, w);
  const estMaxBps = clamp(Math.min(Math.round(w * 0.78), w - 18), estMinBps, w);
  const bestApp = evaluateCardAppraisal(def, { ...copy, w: estMinBps });
  return {
    canCare: true,
    isMaster: false,
    curApp,
    dustCost,
    estMinBps,
    estMaxBps,
    estMinWearStr: formatWearPct(estMinBps),
    estMaxWearStr: formatWearPct(estMaxBps),
    estBestGrade: bestApp.gradeShort,
    estBestVisual: bestApp.gradeVisual,
  };
}

/** 计算单个卡包系列的平均品相分与满金状态（供卡包展馆显示「均分 X.X」及 ≥9.0 鎏金边框） */
export function computePackGradeSummary(pack, packState) {
  if (!pack?.cards?.length || !packState?.owned) {
    return { avgGrade: 0, avgGradeStr: '0.0', ownedCount: 0, goldCount: 0, isGoldMastered: false };
  }
  let sum = 0;
  let ownedCount = 0;
  let goldCount = 0;
  for (const def of pack.cards) {
    const rec = packState.owned[def.id];
    if (!rec) continue;
    const best = getBestCopyForRecord(def, rec);
    if (!best) continue;
    const app = evaluateCardAppraisal(def, best);
    const capped = Math.min(10, app.gradeNum);
    sum += capped;
    ownedCount += 1;
    if (app.isGoldOrBetter || app.isRelic) goldCount += 1;
  }
  if (ownedCount === 0) {
    return { avgGrade: 0, avgGradeStr: '0.0', ownedCount: 0, goldCount: 0, isGoldMastered: false };
  }
  const avgGrade = sum / ownedCount;
  return {
    avgGrade,
    avgGradeStr: avgGrade.toFixed(1),
    ownedCount,
    goldCount,
    isGoldMastered: ownedCount >= 3 && avgGrade >= 9.0,
  };
}

/** 汇总全馆「馆藏品相总分」与珍稀指标（与 prism-admin 服务端榜单维度一致） */
export function computeTotalCollectionRarityScore(profile, allPacks) {
  let totalScore = 0;
  let totalPointScore = 0;
  let sssCount = 0;
  let blackGoldCount = 0;
  let mythicCount = 0;
  let relicOrLuckyCount = 0;
  let relicCount = 0;
  let luckyCount = 0;
  let totalCopies = 0;

  for (const pack of allPacks || []) {
    const st = profile?.packs?.[pack.id];
    if (!st?.owned) continue;
    for (const def of pack.cards) {
      const rec = st.owned[def.id];
      if (!rec) continue;
      const copies = Array.isArray(rec.copies) ? rec.copies : [];
      totalCopies += copies.length || 1;
      const best = getBestCopyForRecord(def, rec);
      if (best) {
        const app = evaluateCardAppraisal(def, best);
        totalScore += app.rarityScore;
        totalPointScore += app.pointScore;
      }
      for (const c of copies) {
        const app = evaluateCardAppraisal(def, c);
        if (app.isGoldOrBetter) sssCount += 1;
        if (app.isBlackGold) blackGoldCount += 1;
        if (app.scarcityTierKey === 'mythic') mythicCount += 1;
        if (app.isRelic) relicCount += 1;
        if (app.isLuckyWear) luckyCount += 1;
        if (app.isRelic || app.isLuckyWear) relicOrLuckyCount += 1;
      }
    }
  }

  return {
    totalScore,
    totalPointScore,
    sssCount,
    blackGoldCount,
    mythicCount,
    relicCount,
    luckyCount,
    relicOrLuckyCount,
    totalCopies,
    spareCopies: 0,
  };
}

export function getNextRarityKey(rarity) {
  const idx = RARITY_ORDER.indexOf(rarity);
  if (idx < 0 || idx >= RARITY_ORDER.length - 1) return null;
  return RARITY_ORDER[idx + 1];
}

// 兼容旧符号导出（已由轻量品相养护替代，避免旧引用报错）
export function previewTradeUpOutcome() {
  return null;
}

export function previewPolishOutcome(def, mainCopy) {
  return previewCardCare(def, mainCopy, { isMaster: false });
}
