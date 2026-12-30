/**
 * PRISM 后台（prism-admin）动态配置同步器
 * 将 GET /api/prism/bootstrap 返回的远端数据统一落入前端运行态配置：
 * - IP / 卡包 / 卡牌（已由服务端按 strictPackWhitelist 严格过滤）与动态上传语音/动卡素材
 * - 6 阶稀有度（RARITY_META / RARITY_CODEX / 五槽权重 / 重复卡星尘转化）
 * - 全局保底（大小保底阈值与目标阶位）、心愿定轨概率、异画升华费用、开关配置
 * - 签语手札库（FORTUNE_CATALOG）
 * - 道具元数据（BUFF_META）、星尘工坊商品（shopItems）与 NFC 掉落表（nfc.rewards）
 */

import { RARITY_META } from '../cards-config.js';
import { applyRemoteFortunes } from '../config/fortunes.js';
import { BUFF_META, CRAFT_CODEX, GAME_CONFIG, RARITY_CODEX } from '../config/game-config.js';
import { applyRemoteShopkeeperLines } from '../config/shopkeeper-lines.js';
import { registerRemoteCardVoices, registerRemoteIpBgm } from '../config/voice-lines.js';
import { applyRemoteCatalog, getAllPacks, resetCatalogToBuiltin } from '../packs-registry.js';
import { resolveRemoteFileUrl } from './cloud-sync.js';

// 缓存前端内置基础数值，确保多次调用 applyRemoteBootstrap 时限时活动倍率绝不叠加
const BASE_DEFAULTS = {
  naturalGodPackChance: GAME_CONFIG.naturalGodPackChance,
  dailySupply: GAME_CONFIG.tickets.dailySupply,
};

function hexToInt(hex, fallback) {
  if (typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return parseInt(clean, 16);
}

function applyRemoteRarities(rarities = []) {
  if (!Array.isArray(rarities) || rarities.length === 0) return;

  const slotBuckets = { slot1: [], slot2: [], slot3: [], slot4: [], slot5: [] };
  const sortedDesc = [...rarities].sort((a, b) => (Number(b.rank) || 0) - (Number(a.rank) || 0));

  for (const r of rarities) {
    const code = r?.code;
    if (!code) continue;
    const prev = RARITY_META[code];
    if (prev) {
      if (Number.isFinite(Number(r.rank))) prev.rank = Number(r.rank);
      if (r.mark) prev.mark = r.mark;
      if (r.enLabel) prev.label = r.enLabel;
      if (r.colorHex) {
        if (code !== 'common') prev.aura = r.colorHex;
        prev.auraHex = hexToInt(r.colorHex, prev.auraHex);
      }
      if (r.autoFlip !== undefined) prev.autoFlip = Boolean(r.autoFlip);
      if (r.isLive !== undefined) prev.isLive = Boolean(r.isLive);
    }

    if (Number.isFinite(Number(r.duplicateDust)) && GAME_CONFIG.stardust?.duplicateYield) {
      GAME_CONFIG.stardust.duplicateYield[code] = Math.max(0, Number(r.duplicateDust));
    }

    const sw = r.slotWeights && typeof r.slotWeights === 'object' ? r.slotWeights : {};
    for (const key of ['slot1', 'slot2', 'slot3', 'slot4', 'slot5']) {
      const w = Number(sw[key]);
      if (Number.isFinite(w) && w > 0) {
        slotBuckets[key].push([code, w]);
      }
    }
  }

  // 若后台配置了完整五槽权重，则挂载至 GAME_CONFIG.gachaSlotWeights 供 gacha.js 实时生效
  if (slotBuckets.slot5.length > 0) {
    GAME_CONFIG.gachaSlotWeights = slotBuckets;
  }

  // 同步更新面向玩家的概率图鉴 RARITY_CODEX（原地替换保持引用有效）
  const nextCodex = sortedDesc.map((r) => {
    const existing = RARITY_CODEX.find((c) => c.rarity === r.code);
    const dust = Number.isFinite(Number(r.duplicateDust))
      ? Number(r.duplicateDust)
      : GAME_CONFIG.stardust.duplicateYield[r.code] || 2;
    return {
      rarity: r.code,
      tierCode: r.tierCode || existing?.tierCode || r.code,
      cnName: r.cnName || existing?.cnName || r.code,
      color: r.colorHex || existing?.color || '#b4c3dc',
      rateDesc: r.rateDesc || existing?.rateDesc || '',
      dustDesc: `重复 +${dust} 星尘`,
    };
  });
  if (nextCodex.length > 0) {
    RARITY_CODEX.splice(0, RARITY_CODEX.length, ...nextCodex);
  }
}

function applyRemoteSettings(settings = {}, activeEvent = null) {
  let baseGodChance = BASE_DEFAULTS.naturalGodPackChance;
  let baseDailySupply = BASE_DEFAULTS.dailySupply;

  if (settings && typeof settings === 'object') {
    if (settings.pity && typeof settings.pity === 'object') {
      if (Number(settings.pity.softThreshold) > 0) {
        GAME_CONFIG.pity.soft.threshold = Math.max(1, Math.floor(Number(settings.pity.softThreshold)));
      }
      if (settings.pity.softMinRarity) {
        GAME_CONFIG.pity.soft.minRarity = String(settings.pity.softMinRarity);
      }
      if (Number(settings.pity.hardThreshold) > 0) {
        GAME_CONFIG.pity.hard.threshold = Math.max(1, Math.floor(Number(settings.pity.hardThreshold)));
      }
      if (settings.pity.hardMinRarity) {
        GAME_CONFIG.pity.hard.minRarity = String(settings.pity.hardMinRarity);
      }
    }

    if (settings.rates && typeof settings.rates === 'object') {
      if (Number.isFinite(Number(settings.rates.wishRateUpChance))) {
        GAME_CONFIG.wish.rateUpChance = Math.max(0, Math.min(1, Number(settings.rates.wishRateUpChance)));
      }
      if (Number.isFinite(Number(settings.rates.naturalGodPackChance))) {
        baseGodChance = Math.max(0, Math.min(1, Number(settings.rates.naturalGodPackChance)));
      }
      if (Number(settings.rates.foilUpgradeCost) > 0) {
        GAME_CONFIG.stardust.foilUpgradeCost = Math.floor(Number(settings.rates.foilUpgradeCost));
      }
      if (Number(settings.rates.foilBonusMultiplier) >= 1) {
        GAME_CONFIG.stardust.foilBonusMultiplier = Number(settings.rates.foilBonusMultiplier);
      }
    }

    if (settings.tickets && typeof settings.tickets === 'object') {
      if (Number.isFinite(Number(settings.tickets.welcomeTickets))) {
        GAME_CONFIG.tickets.welcomeTickets = Math.max(0, Math.floor(Number(settings.tickets.welcomeTickets)));
      }
      if (Number.isFinite(Number(settings.tickets.dailySupply))) {
        baseDailySupply = Math.max(0, Math.floor(Number(settings.tickets.dailySupply)));
      }
      if (settings.tickets.maxStock === null || Number(settings.tickets.maxStock) > 0) {
        GAME_CONFIG.tickets.maxStock = settings.tickets.maxStock === null ? null : Math.floor(Number(settings.tickets.maxStock));
      }
      if (settings.tickets.backfillMissedDays !== undefined) {
        GAME_CONFIG.tickets.backfillMissedDays = Boolean(settings.tickets.backfillMissedDays);
      }
    }

    if (settings.features && typeof settings.features === 'object') {
      const f = settings.features;
      const gs = GAME_CONFIG.features.gradingSystem;
      if (f.gradingAndAlchemy !== undefined) {
        const masterOn = Boolean(f.gradingAndAlchemy);
        GAME_CONFIG.features.gradingAndAlchemy = masterOn;
        if (gs) gs.enabled = masterOn;
      }
      if (f.enableGallerySubtitles !== undefined) {
        GAME_CONFIG.features.galleryVoiceSubtitles = Boolean(f.enableGallerySubtitles);
      } else {
        GAME_CONFIG.features.galleryVoiceSubtitles = true;
      }
      if (gs) {
        if (f.gradingUnlockMode === 'always' || f.gradingUnlockMode === 'progress') {
          gs.unlockMode = f.gradingUnlockMode;
        }
        if (Number(f.gradingUnlockMinDays) >= 1) {
          gs.unlockCriteria.minLoginDays = Math.floor(Number(f.gradingUnlockMinDays));
        }
        if (Number(f.gradingUnlockMinPacks) >= 1) {
          gs.unlockCriteria.minPacksOpened = Math.floor(Number(f.gradingUnlockMinPacks));
        }
        if (f.enableWearShader !== undefined) gs.enableWearShader = Boolean(f.enableWearShader);
        if (f.enablePolishCare !== undefined) gs.enablePolishCare = Boolean(f.enablePolishCare);
        if (f.enableSlabPoster !== undefined) gs.enableSlabPoster = Boolean(f.enableSlabPoster);
        if (f.enableSocialHub !== undefined) gs.enableSocialHub = Boolean(f.enableSocialHub);
        if (Number(f.socialUnlockMinDays) >= 1) {
          gs.socialUnlockCriteria.minLoginDays = Math.floor(Number(f.socialUnlockMinDays));
        }
        if (Number(f.socialUnlockMinPacks) >= 1) {
          gs.socialUnlockCriteria.minPacksOpened = Math.floor(Number(f.socialUnlockMinPacks));
        }
      }
    }

    if (Number(settings.selectorMaxRank) >= 1) {
      GAME_CONFIG.selectorMaxRank = Math.min(6, Math.max(1, Math.floor(Number(settings.selectorMaxRank))));
    }
  }

  // 限时活动增益（每次都基于 base 值重算，彻底避免重复登录/同步时倍率叠加）
  if (activeEvent && activeEvent.active) {
    const godMult = Math.max(1, Number(activeEvent.godPackMultiplier) || 1);
    const dustMult = Math.max(1, Number(activeEvent.dustMultiplier) || 1);
    const extraDaily = Math.max(0, Math.floor(Number(activeEvent.extraDailyTickets) || 0));
    GAME_CONFIG.activeEvent = {
      active: true,
      title: String(activeEvent.title || '限时活动增益'),
      badgeText: String(activeEvent.badgeText || '限时UP'),
      description: String(activeEvent.description || ''),
      startAt: String(activeEvent.startAt || ''),
      endAt: String(activeEvent.endAt || ''),
      godPackMultiplier: godMult,
      dustMultiplier: dustMult,
      extraDailyTickets: extraDaily,
    };
    GAME_CONFIG.naturalGodPackChance = Math.min(1, baseGodChance * godMult);
    GAME_CONFIG.stardust.eventDustMultiplier = dustMult;
    GAME_CONFIG.tickets.dailySupply = baseDailySupply + extraDaily;
  } else {
    GAME_CONFIG.activeEvent = null;
    GAME_CONFIG.naturalGodPackChance = baseGodChance;
    GAME_CONFIG.stardust.eventDustMultiplier = 1;
    GAME_CONFIG.tickets.dailySupply = baseDailySupply;
  }

  // 同步刷新 CRAFT_CODEX 中的动态保底/星尘文案，确保概率图鉴与实际数值一致
  const foilEntry = CRAFT_CODEX.find((c) => c.key === 'foils');
  if (foilEntry?.rules?.length >= 3) {
    const mult = GAME_CONFIG.stardust.foilBonusMultiplier || 1.5;
    const d = GAME_CONFIG.stardust.duplicateYield;
    foilEntry.rules[0].text = `逆闪异画与棱镜星尘共用同一规则：拆包任意稀有度卡牌均可随机附带，也可在 3D 展台消耗 ${GAME_CONFIG.stardust.foilUpgradeCost} 星尘为已拥有卡牌永久解锁任一种。`;
    foilEntry.rules[2].text = `重复抽中任意异画时，按基础星尘 ×${mult} 转化（常驻 +${Math.round(d.common * mult)} · 稀有 +${Math.round(d.rare * mult)} · 全息 +${Math.round(d.holo * mult)} · 鎏金 +${Math.round(d.ultra * mult)} · 秘藏 +${Math.round(d.secret * mult)} · 极光 +${Math.round(d.live * mult)}）。`;
  }
  const pityEntry = CRAFT_CODEX.find((c) => c.key === 'pity');
  if (pityEntry?.rules?.length >= 2) {
    const rarityCn = (code, fallback) => RARITY_CODEX.find((r) => r.rarity === code)?.cnName || fallback;
    const softLabel = rarityCn(GAME_CONFIG.pity.soft.minRarity, '鎏金');
    const hardLabel = rarityCn(GAME_CONFIG.pity.hard.minRarity, '秘藏');
    const wishPct = Math.round((GAME_CONFIG.wish.rateUpChance || 0.6) * 100);
    pityEntry.rules[0].text = `各系列独立计数：每 ${GAME_CONFIG.pity.soft.threshold} 包小保底必出${softLabel}及以上，每 ${GAME_CONFIG.pity.hard.threshold} 包大保底必出${hardLabel}。`;
    pityEntry.rules[1].text = `消耗 1 张心愿定轨符在图鉴锁定未收录卡后，抽中同稀有度时有 ${wishPct}% 概率优先获得该目标卡（抽中后自动完成消耗）。`;
  }
}

function applyRemoteItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) return;

  const nextShop = [];
  const nextNfc = [];

  for (const it of items) {
    const code = String(it?.code || '').trim();
    if (!code) continue;

    // 同步 BUFF_META 名称与玩家文案
    if (BUFF_META[code]) {
      if (it.name) BUFF_META[code].name = it.name;
      if (it.shortName) BUFF_META[code].short = it.shortName;
      if (it.description) BUFF_META[code].desc = it.description;
    }

    const isTicket = code === 'ticket' || code.startsWith('ticket-') || code.startsWith('ticket_');
    const isStardust = code === 'stardust' || code.startsWith('stardust-') || code.startsWith('stardust_');
    const isKnownBuff = Boolean(BUFF_META[code]);
    if (!isTicket && !isStardust && !isKnownBuff) continue;

    const itemType = isTicket ? 'ticket' : isStardust ? 'stardust' : 'buff';

    if (it.shopEnabled && Number(it.shopCost) > 0) {
      const shopEntry = {
        id: it.shopId || `shop-${code}`,
        cost: Math.floor(Number(it.shopCost)),
        type: itemType,
        amount: Math.max(1, Math.floor(Number(it.shopAmount) || 1)),
        iconKey: it.iconKey || (isTicket ? 'pack' : isStardust ? 'stardust' : code),
        title: it.name || code,
        desc: it.description || '',
      };
      if (itemType === 'buff') shopEntry.buff = code;
      nextShop.push(shopEntry);
    }

    if (it.nfcEnabled && Number(it.nfcWeight) > 0) {
      const nfcEntry = {
        id: `nfc-${code}`,
        weight: Math.max(1, Number(it.nfcWeight)),
        type: itemType,
        amount: Math.max(1, Math.floor(Number(it.nfcAmount) || 1)),
        iconKey: it.iconKey || (isTicket ? 'pack' : code),
        title: it.name || code,
        desc: it.description || '',
      };
      if (itemType === 'buff') nfcEntry.buff = code;
      nextNfc.push(nfcEntry);
    }
  }

  if (nextShop.length > 0) {
    GAME_CONFIG.stardust.shopItems = nextShop;
  }
  if (nextNfc.length > 0) {
    GAME_CONFIG.nfc.rewards = nextNfc;
  }
}

/**
 * 将 GET /api/prism/bootstrap 的完整返回应用至前端所有运行时配置表
 */
export function applyRemoteBootstrap(bootstrapData, { pbBaseUrl = '' } = {}) {
  if (!bootstrapData || typeof bootstrapData !== 'object') {
    resetCatalogToBuiltin();
    applyRemoteSettings({}, null);
    registerRemoteIpBgm([]);
    applyRemoteShopkeeperLines([]);
    return {
      fromRemote: false,
      strictPackWhitelist: false,
      allowedPacks: getAllPacks().map((p) => p.id),
      hasZeroPacks: false,
      activeEvent: null,
      shopkeeperLinesCount: 0,
      mailSummary: { unreadCount: 0, unclaimedCount: 0 },
    };
  }

  const resolveUrl = (url) => resolveRemoteFileUrl(url, pbBaseUrl);

  applyRemoteRarities(bootstrapData.rarities);
  applyRemoteSettings(bootstrapData.settings, bootstrapData.activeEvent || null);
  applyRemoteItems(bootstrapData.items);
  applyRemoteFortunes(bootstrapData.fortunes);
  applyRemoteShopkeeperLines(bootstrapData.shopkeeperLines || [], bootstrapData.shopkeeperOverrides || []);

  const catalogMeta = applyRemoteCatalog(bootstrapData, { resolveUrl });

  // 同步后台为各 IP 上传的专属大厅 BGM URL
  const ipsWithResolvedBgm = Array.isArray(bootstrapData.ips)
    ? bootstrapData.ips.map((ip) => ({
        ...ip,
        bgmUrl: ip?.bgmUrl ? resolveUrl(ip.bgmUrl) : null,
      }))
    : [];
  registerRemoteIpBgm(ipsWithResolvedBgm);

  // 收集后台为卡牌上传的自定义语音文件 URL
  const allRemoteCards = getAllPacks().flatMap((p) => p.cards || []);
  registerRemoteCardVoices(allRemoteCards);

  return {
    ...catalogMeta,
    activeEvent: GAME_CONFIG.activeEvent || null,
    shopkeeperLinesCount: Array.isArray(bootstrapData.shopkeeperLines) ? bootstrapData.shopkeeperLines.length : 0,
    mailSummary: {
      unreadCount: Math.max(0, Number(bootstrapData.mailSummary?.unreadCount) || 0),
      unclaimedCount: Math.max(0, Number(bootstrapData.mailSummary?.unclaimedCount) || 0),
    },
  };
}
