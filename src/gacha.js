/**
 * 6 阶稀有度抽卡概率引擎（含小保底 / 大保底 / 心愿单 60% 定轨 / 幸运加持 Buff / 欧皇全闪包）
 */

import { FOIL_VARIANTS, RARITY_META } from './cards-config.js';
import { GAME_CONFIG } from './config/game-config.js';
import { createCardCopy } from './game/card-grading.js';
import { pickOne, rand } from './physics.js';

function rollRarityByWeights(weights, buckets) {
  const valid = weights.filter(([key, w]) => w > 0 && buckets[key]?.length > 0);
  if (!valid.length) {
    const firstNonEmpty = Object.keys(buckets).find((k) => buckets[k]?.length > 0);
    return firstNonEmpty || 'common';
  }
  const total = valid.reduce((acc, [, w]) => acc + w, 0);
  let r = Math.random() * total;
  for (const [key, w] of valid) {
    r -= w;
    if (r <= 0) return key;
  }
  return valid[valid.length - 1][0];
}

export function getPackTopRarity(packDef) {
  let top = 'common';
  let topRank = 1;
  for (const c of packDef.cards) {
    const rk = RARITY_META[c.rarity]?.rank || 1;
    if (rk > topRank) {
      topRank = rk;
      top = c.rarity;
    }
  }
  return top;
}

export function getPackHardPityRarity(packDef) {
  const target = GAME_CONFIG.pity?.hard?.minRarity || 'secret';
  if (packDef?.cards?.some((c) => c.rarity === target)) {
    return target;
  }
  return getPackTopRarity(packDef);
}

export function generatePackRoll(
  packDef,
  packState,
  { forceGod = false, luckBoost = false, wishCardId = null } = {}
) {
  const cardPool = packDef.cards;
  const buckets = {
    common: cardPool.filter((c) => c.rarity === 'common'),
    rare: cardPool.filter((c) => c.rarity === 'rare'),
    holo: cardPool.filter((c) => c.rarity === 'holo'),
    ultra: cardPool.filter((c) => c.rarity === 'ultra'),
    secret: cardPool.filter((c) => c.rarity === 'secret'),
    live: cardPool.filter((c) => c.rarity === 'live'),
  };

  const softLimit = GAME_CONFIG.pity.soft.threshold;
  const hardLimit = GAME_CONFIG.pity.hard.threshold;
  const curSoft = Number(packState?.pity?.soft) || 0;
  const curHard = Number(packState?.pity?.hard) || 0;

  const hitHardPity = curHard >= hardLimit - 1;
  const hitSoftPity = !hitHardPity && curSoft >= softLimit - 1;

  const godChance = luckBoost
    ? Math.min(0.18, GAME_CONFIG.naturalGodPackChance * 3)
    : GAME_CONFIG.naturalGodPackChance;
  const isGodPack = forceGod || Math.random() < godChance;
  const hardPityRarity = getPackHardPityRarity(packDef);

  const usedIds = new Set();
  const wishRate = GAME_CONFIG.wish?.rateUpChance ?? 0.6;

  const pickFromRarity = (rarity) => {
    const pool = buckets[rarity]?.length ? buckets[rarity] : cardPool;
    const fresh = pool.filter((c) => !usedIds.has(c.id));
    const candidates = fresh.length ? fresh : pool;

    // 心愿定轨：若当前抽取的稀有度池中恰好包含玩家许愿的卡，则享受 60% 定向优先命中率
    let chosen = null;
    if (wishCardId) {
      const wishedInPool = candidates.find((c) => c.id === wishCardId);
      if (wishedInPool && Math.random() < wishRate) {
        chosen = wishedInPool;
      }
    }
    if (!chosen) {
      chosen = pickOne(candidates);
    }
    usedIds.add(chosen.id);
    return chosen;
  };

  let defs = [];
  if (isGodPack) {
    const rarities = [
      rollRarityByWeights([['holo', 75], ['ultra', 25]], buckets),
      rollRarityByWeights([['holo', 40], ['ultra', 60]], buckets),
      rollRarityByWeights([['ultra', 72], ['secret', 28]], buckets),
      rollRarityByWeights([['secret', 72], ['ultra', 28]], buckets),
      rollRarityByWeights([['live', 72], ['secret', 28]], buckets),
    ];
    defs = rarities.map(pickFromRarity);
  } else {
    // 严格核对并对齐 RARITY_CODEX 与各槽位递进体验：
    // - 前 3 槽：以常驻/稀有为主并逐槽提升全息与极低概率金卡惊喜，幸运加持按阶梯温和提权
    // - 第 4 槽：保底 Tier II 稀有起步，并有高比例全息、8.5% 金卡与 1.5% 秘藏惊喜
    // - 第 5 槽（命中槽）：严格对齐图鉴公示（HOLO 54% / ULTRA 31.3% / SECRET 11.5% / LIVE 3.2%）；
    //   开启幸运加持时，高罕（ULTRA+）相对权重提升约 2.8 倍（同时避免小保底/大保底被误跳过）
    const boost = luckBoost ? 2.8 : 1;
    const midBoost = luckBoost ? 1.65 : 1;
    const dynSlots = GAME_CONFIG.gachaSlotWeights || null;
    const buildSlotWeights = (slotKey, defaults) => {
      const raw = dynSlots?.[slotKey];
      const base = Array.isArray(raw) && raw.length > 0 ? raw : defaults;
      return base.map(([rarityKey, weight]) => {
        const w = Number(weight) || 0;
        if (w <= 0) return [rarityKey, 0];
        if (!luckBoost) return [rarityKey, w];
        if (slotKey === 'slot5') {
          return [rarityKey, rarityKey === 'holo' || rarityKey === 'rare' || rarityKey === 'common' ? w : w * boost];
        }
        if (slotKey === 'slot4') {
          if (rarityKey === 'rare' || rarityKey === 'common') return [rarityKey, w];
          if (rarityKey === 'holo') return [rarityKey, w * midBoost];
          return [rarityKey, w * boost];
        }
        if (rarityKey === 'common') return [rarityKey, w];
        if (rarityKey === 'rare') return [rarityKey, w * midBoost];
        return [rarityKey, w * boost];
      });
    };

    const slot1 = pickFromRarity(
      rollRarityByWeights(
        buildSlotWeights('slot1', [['common', 74], ['rare', 23], ['holo', 3]]),
        buckets
      )
    );
    const slot2 = pickFromRarity(
      rollRarityByWeights(
        buildSlotWeights('slot2', [['common', 68], ['rare', 25], ['holo', 6], ['ultra', 1]]),
        buckets
      )
    );
    const slot3 = pickFromRarity(
      rollRarityByWeights(
        buildSlotWeights('slot3', [['common', 60], ['rare', 28], ['holo', 10], ['ultra', 2]]),
        buckets
      )
    );
    const slot4 = pickFromRarity(
      rollRarityByWeights(
        buildSlotWeights('slot4', [['rare', 64], ['holo', 26], ['ultra', 8.5], ['secret', 1.5]]),
        buckets
      )
    );

    let hitRarity;
    if (hitHardPity) {
      hitRarity = hardPityRarity;
    } else if (hitSoftPity) {
      const softMinKey = GAME_CONFIG.pity?.soft?.minRarity || 'ultra';
      const softMinRank = RARITY_META[softMinKey]?.rank || 4;
      let softWeights;
      if (softMinKey === 'ultra') {
        softWeights = [
          ['ultra', 68],
          ['secret', 24 * midBoost],
          ['live', 8 * boost],
        ];
      } else {
        const baseSlot5 = buildSlotWeights('slot5', [
          ['common', 20],
          ['rare', 30],
          ['holo', 54],
          ['ultra', 31.3],
          ['secret', 11.5],
          ['live', 3.2],
        ]);
        softWeights = baseSlot5.filter(([k, w]) => w > 0 && (RARITY_META[k]?.rank || 1) >= softMinRank);
        if (!softWeights.length) {
          softWeights = [[softMinKey, 100]];
        }
      }
      hitRarity = rollRarityByWeights(softWeights, buckets);
    } else {
      hitRarity = rollRarityByWeights(
        buildSlotWeights('slot5', [['holo', 54], ['ultra', 31.3], ['secret', 11.5], ['live', 3.2]]),
        buckets
      );
    }
    const slot5 = pickFromRarity(hitRarity);
    defs = [slot1, slot2, slot3, slot4, slot5];
  }

  // 将最高罕放至中间偏戏剧位（第 2~4 槽）
  const sorted = [...defs].sort((a, b) => RARITY_META[a.rarity].rank - RARITY_META[b.rarity].rank);
  const topCard = sorted.pop();
  const rest = sorted.sort(() => Math.random() - 0.5);
  const centerIdx = Math.floor(rand(1, 4));
  rest.splice(centerIdx, 0, topCard);

  const entries = rest.map((def) => {
    const foilChance = isGodPack ? 0.55 : luckBoost ? 0.34 : def.rarity === 'common' ? 0.16 : 0.24;
    const foilVariant = Math.random() < foilChance ? pickOne(FOIL_VARIANTS) : null;
    const copy = createCardCopy({
      foilVariant,
      isGodPack,
      luckBoost,
    });
    const rank = RARITY_META[def.rarity]?.rank || 1;
    return { def, foilVariant, copy, rank };
  });

  let maxRank = 1;
  let topRarity = 'common';
  for (const e of entries) {
    const rk = RARITY_META[e.def.rarity].rank;
    if (rk > maxRank) {
      maxRank = rk;
      topRarity = e.def.rarity;
    }
  }

  const matchedWishId =
    wishCardId && entries.some((e) => e.def.id === wishCardId) ? wishCardId : null;

  return {
    entries,
    isGodPack,
    maxRank,
    topRarity,
    matchedWishId,
    triggeredHardPity: hitHardPity,
    triggeredSoftPity: hitSoftPity,
    usedLuckBoost: Boolean(luckBoost),
    usedGodBuff: Boolean(forceGod),
  };
}
