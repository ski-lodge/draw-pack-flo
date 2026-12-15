/**
 * 6 阶稀有度抽卡概率引擎（含小保底 / 大保底 / 心愿单 60% 定轨 / 幸运加持 Buff / 欧皇全闪包）
 */

import { FOIL_VARIANTS, RARITY_META } from './cards-config.js';
import { GAME_CONFIG } from './config/game-config.js';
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
  const topAvailableRarity = getPackTopRarity(packDef);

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
      hitHardPity
        ? topAvailableRarity
        : rollRarityByWeights([['live', 72], ['secret', 28]], buckets),
    ];
    defs = rarities.map(pickFromRarity);
  } else {
    const boost = luckBoost ? 2.8 : 1;
    const slot1 = pickFromRarity(rollRarityByWeights([['common', 76], ['rare', 24 * boost]], buckets));
    const slot2 = pickFromRarity(rollRarityByWeights([['common', 72], ['rare', 23], ['holo', 5 * boost]], buckets));
    const slot3 = pickFromRarity(rollRarityByWeights([['common', 66], ['rare', 26], ['holo', 8 * boost]], buckets));
    const slot4 = pickFromRarity(
      rollRarityByWeights([['rare', 68], ['holo', 24 * boost], ['ultra', 8 * boost]], buckets)
    );

    let hitRarity;
    if (hitHardPity) {
      hitRarity = topAvailableRarity;
    } else if (hitSoftPity) {
      hitRarity = rollRarityByWeights(
        [
          ['ultra', 64],
          ['secret', 26 * boost],
          ['live', 10 * boost],
        ],
        buckets
      );
    } else {
      hitRarity = rollRarityByWeights(
        [
          ['holo', luckBoost ? 28 : 54],
          ['ultra', 30 * boost],
          ['secret', 11 * boost],
          ['live', 5 * boost],
        ],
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
    return { def, foilVariant };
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
