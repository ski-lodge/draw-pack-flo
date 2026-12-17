/**
 * PRISM · NFC 联名多 IP 全息典藏拆包台主入口（PixiJS v8 WebGL + PocketBase 云存档）
 * - 自主注册账号 + 跨设备云端自动同步（支持网址直进或 NFC 碰一碰进入）
 * - 每日初始补给 1 包（可囤积上限 20 包）+ 每日首次 NFC 随机奖励 & 专属赠礼纪念信笺
 * - 重复卡凝结星尘 + 星尘工坊兑换 + 3D 展台异画永久升华 + 心愿单 60% 定轨 + 本命守护陪伴
 * - 6 阶稀有度与工艺图鉴 + 5 阶藏家头衔晋升 + 24 支鎏金签语手札 + 18 项里程碑成就
 */

import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/800.css';
import '@fontsource/cinzel-decorative/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';

import { Application, Container } from 'pixi.js';
import { PEEK_RARITY_NAMES, RARITY_META } from './cards-config.js';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_TIERS,
  getAchievementHint,
  BUFF_META,
  COLLECTOR_RANKS,
  CRAFT_CODEX,
  GAME_CONFIG,
  RARITY_CODEX,
} from './config/game-config.js';
import {
  getAllIps,
  getAllPacks,
  getIpForPack,
  getPackById,
} from './packs-registry.js';
import { createSoundController } from './sound.js';
import {
  clamp,
  createSpringGroup,
  DEG2RAD,
  generateTearLineData,
  PERSPECTIVE,
  rand,
  smoothStep,
  SpringValue,
  stageToScreen,
  steerRemainingTear,
  tearYAt,
} from './physics.js';
import { generatePackRoll, getPackTopRarity } from './gacha.js';
import { getPackState, loadLocalProfile } from './game/profile.js';
import {
  consumeRegretAndRollback,
  divineHiddenAchievementClue,
  getTodayObtainedBuffs,
  recordDailyBuffObtained,
  createPrePullSnapshot,
  detectAndConsumeNfcUrl,
  exchangeStardustItem,
  formatRewardText,
  getCollectorRankInfo,
  getCompanionGreeting,
  recordActivityStat,
  redeemSelectorForCard,
  settleDailyAndNfc,
  settlePackBurst,
  sublimateCardFoil,
  toggleFavoriteCard,
  toggleWishCard,
  unlockCardInProfile,
} from './game/engine.js';
import {
  BUFF_DESC_MAP,
  createWeeklyLuckyShare,
  detectAndConsumeLuckyShareUrl,
  encodeLuckyShareCode,
  getRedeemCooldownMs,
  getWeeklyShareStatus,
  receiveLuckyShareToInbox,
  redeemInboxLuckyCard,
} from './game/lucky-share.js';
import { createCloudSyncController } from './game/cloud-sync.js';
import { detectFestivalToday, formatDurationCn, todayKey } from './game/date-utils.js';
import { loadImage, prefetchIdleThumbs, preloadPackAssets } from './textures.js';
import { FoilPackRenderer, PACK_ASPECT, StageBackdropRenderer } from './render/stage-pack.js';
import { LightJetRenderer } from './render/light-jet.js';
import { CARD_ASPECT, Card3DView } from './render/card-renderer.js';
import { VfxRenderer } from './render/vfx.js';
import { GalleryStudioController } from './render/gallery-stage.js';
import {
  getBuffIconSvg,
  getFoilCraftSvg,
  getRankCrestSvg,
  getRarityCrestSvg,
  UI_ICONS,
} from './ui/icons.js';

const $ = (sel) => document.querySelector(sel);

const stageEl = $('#stage');
const pixiMount = $('#pixiMount');
const packA11yBtn = $('#packA11yBtn');
const bottomChrome = $('#bottomChrome');
const buffBar = $('#buffBar');
const navPackBtn = $('#navPackBtn');
const navGalleryBtn = $('#navGalleryBtn');
const packSwitchBtn = $('#packSwitchBtn');
const packSwitchLabel = $('#packSwitchLabel');
const codexBtn = $('#codexBtn');
const brandWordMain = $('#brandWordMain');
const brandWordSub = $('#brandWordSub');
const achBtn = $('#achBtn');
const stardustTopVal = $('#stardustTopVal');
const achCountLabel = $('#achCountLabel');
const accountBtn = $('#accountBtn');
const syncDot = $('#syncDot');
const topRankCrest = $('#topRankCrest');
const accountLabel = $('#accountLabel');
const galleryViewEl = $('#galleryView');

const companionWhisper = $('#companionWhisper');
const companionAvatar = $('#companionAvatar');
const companionKicker = $('#companionKicker');
const companionLine = $('#companionLine');

const shakeBtn = $('#shakeBtn');
const flipAllBtn = $('#flipAllBtn');
const regretBtn = $('#regretBtn');
const againBtn = $('#againBtn');
const muteBtn = $('#muteBtn');
const themeModeBtn = $('#themeModeBtn');
const themeModeLabel = $('#themeModeLabel');
const gestureHint = $('#gestureHint');
const liveStatus = $('#liveStatus');

const binderBtn = $('#binderBtn');
const binderKicker = $('#binderKicker');
const binderCountEl = $('#binderCount');
const supplyBadge = $('#supplyBadge');
const ticketCountText = $('#ticketCountText');
const pityBadge = $('#pityBadge');
const hardPityText = $('#hardPityText');
const pityTextEl = $('#pityText');
const pityPips = [...pityBadge.querySelectorAll('.pity-pip')];

const pullBanner = $('#pullBanner');
const bannerKicker = $('#bannerKicker');
const bannerTitle = $('#bannerTitle');

const fortuneToast = $('#fortuneToast');
const fortuneSeal = $('#fortuneSeal');
const fortuneDate = $('#fortuneDate');
const fortuneText = $('#fortuneText');
const fortuneTodo = $('#fortuneTodo');
const fortuneCloseBtn = $('#fortuneCloseBtn');

const binderModal = $('#binderModal');
const binderBackdrop = $('#binderBackdrop');
const binderTitle = $('#binderTitle');
const binderStatsText = $('#binderStatsText');
const binderOpenCodexBtn = $('#binderOpenCodexBtn');
const binderFilterBar = $('#binderFilterBar');
const binderWishHint = $('#binderWishHint');
const selectorBanner = $('#selectorBanner');
const binderGrid = $('#binderGrid');
const closeBinderBtn = $('#closeBinderBtn');

const codexModal = $('#codexModal');
const codexModalBackdrop = $('#codexModalBackdrop');
const closeCodexModalBtn = $('#closeCodexModalBtn');
const codexBody = $('#codexBody');

const packModal = $('#packModal');
const packModalBackdrop = $('#packModalBackdrop');
const packModalStats = $('#packModalStats');
const packIpTabs = $('#packIpTabs');
const packGrid = $('#packGrid');
const closePackModalBtn = $('#closePackModalBtn');

const authModal = $('#authModal');
const authModalBackdrop = $('#authModalBackdrop');
const closeAuthModalBtn = $('#closeAuthModalBtn');
const authForm = $('#authForm');
const authAccountInput = $('#authAccountInput');
const authPasswordInput = $('#authPasswordInput');
const authFeedback = $('#authFeedback');
const authLoginBtn = $('#authLoginBtn');
const authRegisterBtn = $('#authRegisterBtn');
const authProfileView = $('#authProfileView');
const authUserCard = $('#authUserCard');
const authStatGrid = $('#authStatGrid');
const authSyncNowBtn = $('#authSyncNowBtn');
const authLogoutBtn = $('#authLogoutBtn');

const achModal = $('#achModal');
const achModalBackdrop = $('#achModalBackdrop');
const closeAchModalBtn = $('#closeAchModalBtn');
const openGiftLetterBtn = $('#openGiftLetterBtn');
const sanctuaryTabs = $('#sanctuaryTabs');
const paneWorkshop = $('#paneWorkshop');
const paneMilestones = $('#paneMilestones');
const paneShare = $('#paneShare');
const paneFortunes = $('#paneFortunes');
const tabShareBtn = $('#tabShareBtn');
const packResultStrip = $('#packResultStrip');
const galleryShareBtn = $('#galleryShareBtn');
const galleryFlipBtnEl = $('#galleryFlipBtn');
const devDebugBar = $('#devDebugBar');
const devSimNfcBtn = $('#devSimNfcBtn');
const devAddTicketsBtn = $('#devAddTicketsBtn');
const devAddDustBtn = $('#devAddDustBtn');
const devForceGodBtn = $('#devForceGodBtn');
const devSimShareBtn = $('#devSimShareBtn');
const devResetShareBtn = $('#devResetShareBtn');
const devSimFestBtn = $('#devSimFestBtn');

const nfcModal = $('#nfcModal');
const nfcModalBackdrop = $('#nfcModalBackdrop');
const nfcRewardIcon = $('#nfcRewardIcon');
const nfcRewardTitle = $('#nfcRewardTitle');
const nfcRewardDesc = $('#nfcRewardDesc');
const closeNfcModalBtn = $('#closeNfcModalBtn');

const giftLetterModal = $('#giftLetterModal');
const giftLetterBackdrop = $('#giftLetterBackdrop');
const giftLetterKicker = $('#giftLetterKicker');
const giftLetterTitle = $('#giftLetterTitle');
const giftLetterBody = $('#giftLetterBody');
const giftLetterSign = $('#giftLetterSign');
const closeGiftLetterBtn = $('#closeGiftLetterBtn');

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;

const sound = createSoundController();
muteBtn.setAttribute('aria-pressed', String(sound.isMuted));
muteBtn.addEventListener('click', () => {
  const nowMuted = sound.toggleMute();
  muteBtn.setAttribute('aria-pressed', String(nowMuted));
});

const LIGHT_STORAGE_KEY = 'prism-frieren-lighting';
let currentStudioLight = 'dark';

let app = null;
let backdropRenderer = null;
let packSceneLayer = null;
let packRenderer = null;
let lightJetRenderer = null;
let vfxRenderer = null;
let cardsContainer = null;
let galleryStudio = null;
let coverEmblemImg = null;
let appView = 'pack'; // 'pack' | 'gallery'

function applyStudioLight(mode, instant = false) {
  const next = mode === 'day' ? 'day' : 'dark';
  currentStudioLight = next;
  document.documentElement.dataset.studioLight = next;
  themeModeLabel.textContent = next === 'dark' ? '暗房聚光' : '白昼展台';
  backdropRenderer?.setDayMode(next === 'day', instant);
  try {
    localStorage.setItem(LIGHT_STORAGE_KEY, next);
  } catch {}
}

themeModeBtn.addEventListener('click', () => {
  sound.call('click');
  applyStudioLight(currentStudioLight === 'dark' ? 'day' : 'dark', false);
  const achs = recordActivityStat(profile, 'themeSwitches', 1);
  if (achs.length > 0) {
    persistProfile();
    updateHud();
    announceNewAchievements(achs);
  }
});

/* ---------- 玩家存档、云同步与当前卡包状态 ---------- */
const nfcEntryInfo = detectAndConsumeNfcUrl();
const luckyShareEntryCode = detectAndConsumeLuckyShareUrl();
let activeAchCategory = 'all';
let shareDraftTarget = null; // { packId, cardId, foilKey }
let profile = loadLocalProfile(null);
let activePack = getPackById(nfcEntryInfo.packParam || profile.activePackId);
let activeIp = getIpForPack(activePack.id);
let selectedIpFilter = 'all';
let selectedBinderRarity = 'all';
let activeSanctuaryTab = 'workshop';
let pendingGiftLetterAfterNfc = false;

// 本包准备使用的加成状态
let armedLuckBuff = false;
let armedGodBuff = false;
let devForceGodOnce = false;

// 后悔卡快照与每日首抽签语队列
let lastPrePullSnapshot = null;
let canRegretCurrentSpread = false;
let pendingFortune = null;
let fortuneHideTimer = null;

let currentPackRoll = null;
let bannerHideTimer = null;
let peekAuraTimer = null;

const cloudSync = createCloudSyncController({
  onStateChange({ status, user }) {
    syncDot.dataset.status = status;
    const rankInfo = getCollectorRankInfo(profile);
    accountLabel.textContent = user ? user.displayName : rankInfo.current.title;
    if (!authModal.hidden) renderAuthModal();
  },
});

function getActivePackState() {
  return getPackState(profile, activePack.id);
}

function canOpenCurrentPack() {
  return profile.tickets > 0 || (armedGodBuff && (profile.buffs.god || 0) > 0) || devForceGodOnce;
}

function persistProfile({ immediate = false } = {}) {
  cloudSync.scheduleSave(profile, { immediate });
}

function syncActivePackChrome() {
  packSwitchLabel.textContent = activePack.shortLabel;
  packSwitchBtn.style.setProperty('--pack-accent', activeIp.accent);
  brandWordMain.textContent = activePack.brand.logo;
  brandWordSub.textContent =
    activePack.brand.logo === activeIp.wordmarkSub
      ? `${activePack.code} ARCHIVE`
      : activeIp.wordmarkSub;
  binderTitle.textContent = `${activePack.brand.logo} · ${activeIp.name}（${activePack.code}）典藏卡册`;
  document.title = `${activePack.brand.logo} · ${activeIp.name} ${activePack.code} 全息典藏拆包台`;
  packA11yBtn.setAttribute(
    'aria-label',
    `${activeIp.name} ${activePack.name} 补充包（含 5 张典藏卡牌）。按住顶部封口横向拖动撕开包装，或按回车/点击直接拆包。`
  );
}

const packPose = createSpringGroup({ x: 0, y: 0, rx: 0, ry: 0, rz: 0 }, 0.7, 0.28);
const tearState = {
  p: new SpringValue(0, 0.1),
  zAngle: new SpringValue(0, 0.28, 0.35),
  xAngle: new SpringValue(0, 0.3, 0.2),
  dir: 1,
  prevP: 0,
};
const squeezeSpring = new SpringValue(0, 0.3, 0.45);
const jetGlowSpring = new SpringValue(0, 0.5);

const pointer = {
  x: window.innerWidth * 0.5,
  y: window.innerHeight * 0.5,
  prevX: window.innerWidth * 0.5,
  inside: false,
  down: false,
  isTouch: false,
  tapped: false,
};

const ORBIT_DURATION = 1.22;

let stageState = 'enter';
let currentTheme = null;
let enterTimer = null;
let dragSession = null;
let didDragMove = false;
let isTearing = false;
let isWincing = false;
let isTugging = false;
let openedByKeyboard = false;
let packFall = null;
let stripFlight = null;
let tearVertices = [];
let curlTightness = 1;
let jetAnchorFrozen = { y: 0, rx: 0, ry: 0, rz: 0, sq: 0 };

let cards = [];
let zoomedCard = null;
let kbFocusedSlot = -1;

let clockSec = 0;
let lastFrameMs = performance.now();
let openedAtSec = 0;
let orbitStartedAt = 0;
let nextIdleNudgeSec = 5.0;
let lastShakeAtSec = -2;
let pointerShakeEnergy = 0;
let sparkCarry = 0;

let vw = window.innerWidth;
let vh = window.innerHeight;
let packHeight = 420;
let packWidth = 265;
let baseCardWidth = 212;

function isAnyModalOpen() {
  return (
    !binderModal.hidden ||
    !codexModal.hidden ||
    !packModal.hidden ||
    !authModal.hidden ||
    !achModal.hidden ||
    !nfcModal.hidden ||
    !giftLetterModal.hidden
  );
}

function closeAllModals() {
  binderModal.hidden = true;
  codexModal.hidden = true;
  packModal.hidden = true;
  authModal.hidden = true;
  achModal.hidden = true;
  nfcModal.hidden = true;
  giftLetterModal.hidden = true;
}

function measureStage() {
  vw = Math.max(320, window.innerWidth);
  vh = Math.max(320, window.innerHeight);
  packHeight = Math.min(420, vh * 0.53, vw * 1.1);
  packWidth = packHeight * PACK_ASPECT;
  baseCardWidth = packWidth * 0.8;

  if (app) {
    app.renderer.resize(vw, vh);
    backdropRenderer.resize(vw, vh);
    packRenderer.resize(vw, vh, packWidth, packHeight);
    lightJetRenderer.resize(vw, vh, packWidth, packHeight);
    galleryStudio?.resize(vw, vh);
    for (const c of cards) {
      c.view.resize(vw, vh, baseCardWidth);
      if (c.fan) c.fan = computeFanSlot(c);
    }
    if (stageState === 'idle' && tearState.p.x > 0) {
      packRenderer.updateTearGeometry(Math.min(1, tearState.p.x), tearState.dir, tearVertices);
    }
  }
}

function computeZoomScale() {
  const cardH = baseCardWidth / CARD_ASPECT;
  return Math.min(1.28, (vw * 0.78) / baseCardWidth, (vh * 0.72) / cardH);
}

function packLocalToStage(lx, ly, lz) {
  const cx = Math.cos(packPose.rx.x * DEG2RAD), sx = Math.sin(packPose.rx.x * DEG2RAD);
  const cy = Math.cos(packPose.ry.x * DEG2RAD), sy = Math.sin(packPose.ry.x * DEG2RAD);
  const cz = Math.cos(packPose.rz.x * DEG2RAD), sz = Math.sin(packPose.rz.x * DEG2RAD);
  const x0 = ((lx - 50) / 100) * packWidth;
  const y0 = ((ly - 50) / 100) * packHeight;
  const x1 = x0 * cz - y0 * sz;
  const y1 = x0 * sz + y0 * cz;
  const x2 = x1 * cy + lz * sy;
  const z2 = -x1 * sy + lz * cy;
  return [x2 + packPose.x.x, y1 * cx - z2 * sx + packPose.y.x + (packFall ? packFall.y : 0), y1 * sx + z2 * cx];
}

function isPointOnPack(clientX, clientY) {
  if ((stageState !== 'enter' && stageState !== 'idle') || packFall) return false;
  const [sx, sy, persp] = stageToScreen(packPose.x.x, packPose.y.x, 0, vw, vh);
  const hw = packWidth * 0.5 * persp + 18;
  const hh = packHeight * 0.5 * persp;
  return clientX >= sx - hw && clientX <= sx + hw && clientY >= sy - hh - 26 && clientY <= sy + hh + 10;
}

/* ---------- HUD、本命陪伴胶囊、快捷道具栏与横幅同步 ---------- */
function syncCompanionWhisper() {
  if (
    appView !== 'pack' ||
    (stageState !== 'enter' && stageState !== 'idle') ||
    isTearing ||
    !pullBanner.hidden
  ) {
    companionWhisper.hidden = true;
    return;
  }
  const greet = getCompanionGreeting(profile);
  if (!greet) {
    companionWhisper.hidden = true;
    return;
  }
  companionAvatar.src = greet.card.thumb;
  companionAvatar.alt = greet.card.name;
  companionKicker.textContent = `本命守护 · ${greet.card.name} · ${greet.periodLabel}`;
  companionLine.textContent = greet.line;
  companionWhisper.hidden = false;
}

companionWhisper.addEventListener('click', async (e) => {
  e.stopPropagation();
  const fav = profile.favoriteCard;
  if (!fav) return;
  sound.call('click');
  if (fav.packId && fav.packId !== activePack.id) {
    await switchActivePack(fav.packId);
  }
  setAppView('gallery', fav.cardId);
});

function showPullBanner(kicker, title, { durationMs = 2900, tier = 'ultra' } = {}) {
  clearTimeout(bannerHideTimer);
  pullBanner.dataset.tier = tier;
  bannerKicker.textContent = kicker;
  bannerTitle.textContent = title;
  pullBanner.hidden = false;
  companionWhisper.hidden = true;
  bannerHideTimer = setTimeout(() => {
    pullBanner.hidden = true;
    syncCompanionWhisper();
  }, durationMs);
}

function showFortuneToast(fortune) {
  if (!fortune) return;
  clearTimeout(fortuneHideTimer);
  const obj =
    typeof fortune === 'string'
      ? { seal: '今日吉签', date: todayKey(), text: fortune, todo: '' }
      : fortune;
  fortuneSeal.textContent = obj.seal || '今日吉签';
  fortuneDate.textContent = obj.date ? `${obj.date} · 首抽签票` : '今日首抽签票';
  fortuneText.textContent = obj.text || '';
  if (obj.todo) {
    fortuneTodo.textContent = obj.todo;
    fortuneTodo.hidden = false;
  } else {
    fortuneTodo.hidden = true;
  }
  fortuneToast.hidden = false;
  fortuneHideTimer = setTimeout(() => {
    fortuneToast.hidden = true;
  }, 9500);
}

fortuneCloseBtn.addEventListener('click', () => {
  sound.call('click');
  clearTimeout(fortuneHideTimer);
  fortuneToast.hidden = true;
});

function announceNewAchievements(unlockedList) {
  if (!unlockedList || !unlockedList.length) return;
  const first = unlockedList[0];
  const tierMeta = ACHIEVEMENT_TIERS[first.tier] || ACHIEVEMENT_TIERS.bronze;
  const rewardStr = formatRewardText(first.reward);
  const moreStr = unlockedList.length > 1 ? ` 等 ${unlockedList.length} 项隐藏成就` : '';
  const bannerTier = first.tier === 'aurora' ? 'live' : first.tier === 'gold' ? 'secret' : 'ultra';
  showPullBanner(
    `HIDDEN ACHIEVEMENT · 解锁${tierMeta.label}隐藏成就`,
    `【${first.title}】${moreStr} — ${first.desc}${rewardStr ? ' · 奖励 ' + rewardStr : ''}`,
    { durationMs: 4200, tier: bannerTier }
  );
}

function renderBuffQuickBar() {
  if (stageState !== 'enter' && stageState !== 'idle') {
    buffBar.hidden = true;
    return;
  }
  const chips = [];
  if ((profile.buffs.luck || 0) > 0) {
    chips.push(
      `<button type="button" class="buff-chip${armedLuckBuff ? ' armed' : ''}" data-buff="luck">
        ${getBuffIconSvg(BUFF_META.luck.iconKey)}
        <span>幸运加持 ×${profile.buffs.luck}</span>
        <span>${armedLuckBuff ? '· 已启用' : ''}</span>
      </button>`
    );
  }
  if ((profile.buffs.god || 0) > 0) {
    chips.push(
      `<button type="button" class="buff-chip${armedGodBuff ? ' armed' : ''}" data-buff="god">
        ${getBuffIconSvg(BUFF_META.god.iconKey)}
        <span>欧皇包 ×${profile.buffs.god}</span>
        <span>${armedGodBuff ? '· 已装填' : ''}</span>
      </button>`
    );
  }
  if ((profile.buffs.selector || 0) > 0) {
    chips.push(
      `<button type="button" class="buff-chip" data-buff="selector">
        ${getBuffIconSvg(BUFF_META.selector.iconKey)}
        <span>自选契约 ×${profile.buffs.selector}</span>
      </button>`
    );
  }
  if (!chips.length) {
    buffBar.hidden = true;
    buffBar.innerHTML = '';
    return;
  }
  buffBar.innerHTML = chips.join('');
  buffBar.hidden = false;
}

buffBar.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-buff]');
  if (!btn) return;
  sound.call('click');
  const key = btn.dataset.buff;

  if (key === 'selector') {
    openBinder();
    return;
  }
  if ((stageState !== 'idle' && stageState !== 'enter') || tearState.p.to > 0) return;

  if (key === 'luck' && (profile.buffs.luck || 0) > 0) {
    armedLuckBuff = !armedLuckBuff;
    rerollUnopenedStagePack();
    if (armedLuckBuff) {
      showPullBanner('LUCK BOOST ARMED', '幸运加持已启用 · 下一包高罕概率大幅提升', { durationMs: 2200 });
    }
  } else if (key === 'god' && (profile.buffs.god || 0) > 0) {
    armedGodBuff = !armedGodBuff;
    rerollUnopenedStagePack();
    if (armedGodBuff) {
      playGodArmEffect();
    }
  }
  updateHud();
});

function playGodArmEffect() {
  if (!prefersReducedMotion && app) {
    packPose.ry.configure(0.62, 0.24);
    packPose.ry.x -= 360;
    packPose.y.v -= 260;
    const [sx, sy] = stageToScreen(packPose.x.x, packPose.y.x, 18, vw, vh);
    vfxRenderer.pushShockRing({ x: sx, y: sy, r0: packWidth * 0.25, r1: packWidth * 1.15, age: 0, life: 0.48, color: '#00f5d4', width: 4 });
    vfxRenderer.pushShockRing({ x: sx, y: sy, r0: packWidth * 0.2, r1: packWidth * 1.42, age: -0.06, life: 0.54, color: '#ffd454', width: 2.8 });
    vfxRenderer.emitScreenSparks(sx, sy, {
      count: isCoarsePointer ? 18 : 30,
      colors: ['#00f5d4', '#ffd454', '#fff4b8', '#5ce6ff', '#ff66dc'],
      speedMin: 140,
      speedMax: 480,
      gravity: 480,
      lifeMin: 0.34,
      lifeMax: 0.72,
      scaleMin: 0.65,
      scaleMax: 1.35,
    });
  }
  shakePackPeek();
}

function rerollUnopenedStagePack() {
  const packState = getActivePackState();
  const forceGod = armedGodBuff || devForceGodOnce;
  currentPackRoll = generatePackRoll(activePack, packState, {
    forceGod,
    luckBoost: armedLuckBuff,
    wishCardId: profile.wishes?.[activePack.id] || null,
  });
  preloadPackAssets(currentPackRoll.entries);
  syncPackGodVisual();
}

function updateHud() {
  const packState = getActivePackState();
  const poolSize = activePack.cards.length;
  const unlockedCount = Object.keys(packState.owned).length;
  binderCountEl.textContent = `${unlockedCount} / ${poolSize}`;
  binderBtn.style.setProperty('--binder-pct', `${Math.round((unlockedCount / Math.max(1, poolSize)) * 100)}%`);
  const hasWish = Boolean(profile.wishes?.[activePack.id]);
  binderKicker.textContent =
    (profile.buffs.selector || 0) > 0
      ? '典藏册 · 可自选'
      : hasWish
        ? '典藏册 · 已定轨'
        : '典藏册';

  // 卡包库存（上限 20）
  const maxStock = GAME_CONFIG.tickets.maxStock;
  ticketCountText.textContent = `${profile.tickets} / ${maxStock} 包`;
  supplyBadge.classList.toggle('empty', profile.tickets <= 0);

  // 星尘余额、成就计数与五阶藏家头衔纹章
  stardustTopVal.textContent = String(profile.stardust || 0);
  const achDone = Object.keys(profile.achievements).length;
  achCountLabel.textContent = `${achDone}/${ACHIEVEMENTS.length}`;

  const rankInfo = getCollectorRankInfo(profile);
  topRankCrest.innerHTML = getRankCrestSvg(rankInfo.current.level, 17);
  const cloudUser = cloudSync.getUser();
  accountLabel.textContent = cloudUser ? cloudUser.displayName : rankInfo.current.title;

  // 大小保底双进度
  const softMax = GAME_CONFIG.pity.soft.threshold;
  const hardMax = GAME_CONFIG.pity.hard.threshold;
  const softCur = clamp(packState.pity.soft || 0, 0, softMax - 1);
  const hardCur = clamp(packState.pity.hard || 0, 0, hardMax - 1);
  const softRem = Math.max(1, softMax - softCur);
  const hardRem = Math.max(1, hardMax - hardCur);
  const topRar = getPackTopRarity(activePack);
  const topShort = topRar === 'live' ? 'LIVE' : '秘藏';

  const isGodReady = armedGodBuff || devForceGodOnce || Boolean(currentPackRoll?.isGodPack && (stageState === 'enter' || stageState === 'idle') && armedGodBuff);

  hardPityText.textContent =
    hardRem === 1 ? `本包大保底必${topShort}` : `大保底 ${hardCur}/${hardMax} (${topShort})`;

  if (isGodReady) {
    pityTextEl.textContent = '欧皇全闪包';
    pityBadge.classList.add('pity-ready');
    pityPips.forEach((pip) => pip.classList.add('active'));
  } else if (hardRem === 1) {
    pityTextEl.textContent = `本包必出 ${topShort}`;
    pityBadge.classList.add('pity-ready');
    pityPips.forEach((pip) => pip.classList.add('active'));
  } else if (softRem === 1) {
    pityTextEl.textContent = '本包小保底必金';
    pityBadge.classList.add('pity-ready');
    pityPips.forEach((pip) => pip.classList.add('active'));
  } else {
    pityTextEl.textContent = `${softRem} 包内小保底`;
    pityBadge.classList.remove('pity-ready');
    const litCount = clamp(softCur + 1, 1, pityPips.length);
    pityPips.forEach((pip, i) => pip.classList.toggle('active', i < litCount));
  }

  renderBuffQuickBar();
  syncIdleHintAndShakeBtn();
  syncCompanionWhisper();
}

function syncIdleHintAndShakeBtn() {
  if (stageState !== 'enter' && stageState !== 'idle') return;
  if (isTearing) return;
  if (!canOpenCurrentPack()) {
    shakeBtn.hidden = true;
    gestureHint.textContent = '今日卡包已拆完 · 每日 00:00 自动补给 +1 包（碰一碰 NFC 玩具可领每日惊喜）';
    gestureHint.classList.remove('hidden');
  } else {
    shakeBtn.hidden = false;
  }
}

function updateDockButtons() {
  if (stageState !== 'spread') return;
  const unrevealed = cards.filter((c) => !c.revealed);

  // 后悔卡按钮：拥有后悔卡且本包尚未使用后悔重抽时出现
  const regretCount = profile.buffs.regret || 0;
  if (canRegretCurrentSpread && regretCount > 0) {
    regretBtn.hidden = false;
    regretBtn.innerHTML = `${UI_ICONS.regret} 后悔重抽 (×${regretCount})`;
  } else {
    regretBtn.hidden = true;
  }

  const hasNextPack = profile.tickets > 0 || (profile.buffs.god || 0) > 0;
  againBtn.textContent = hasNextPack ? `再来一包 (余${profile.tickets})` : '今日已拆完';

  if (unrevealed.length > 0) {
    flipAllBtn.hidden = false;
    flipAllBtn.textContent = `一键翻开 (${unrevealed.length})`;
    againBtn.hidden = false;
    againBtn.classList.remove('primary');
    againBtn.classList.add('secondary');
  } else {
    flipAllBtn.hidden = true;
    againBtn.hidden = false;
    againBtn.classList.toggle('primary', hasNextPack);
    againBtn.classList.toggle('secondary', !hasNextPack);
  }
}

/* ---------- 摇一摇验包 ---------- */
function nudgeNoTicketsFeedback() {
  sound.call('boing');
  packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * 140;
  packPose.y.v -= 110;
  showPullBanner(
    'DAILY SUPPLY · 0 / 20',
    '卡包库存已用完 · 明日 00:00 自动补给 +1 包，或碰一碰 NFC 玩具领每日好礼',
    { durationMs: 2800, tier: 'ultra' }
  );
}

function shakePackPeek() {
  if ((stageState !== 'idle' && stageState !== 'enter') || tearState.p.to > 0.05 || !currentPackRoll) return;
  if (!canOpenCurrentPack()) {
    nudgeNoTicketsFeedback();
    return;
  }
  if (clockSec - lastShakeAtSec < 0.32) return;
  lastShakeAtSec = clockSec;

  if (stageState === 'enter') {
    clearTimeout(enterTimer);
    stageState = 'idle';
  }

  const { maxRank, topRarity, isGodPack } = currentPackRoll;
  const auraHex =
    topRarity === 'live'
      ? '#00f5d4'
      : isGodPack
        ? '#ffc63a'
        : RARITY_META[topRarity].rank >= 2
          ? RARITY_META[topRarity].aura
          : '#82afff';

  packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * (210 + maxRank * 35);
  packPose.x.v += (Math.random() < 0.5 ? -1 : 1) * 320;
  packPose.y.v -= 180;
  squeezeSpring.v += 11;

  sound.call('shake', maxRank);

  packRenderer.setPeekAura(auraHex, true);
  clearTimeout(peekAuraTimer);
  peekAuraTimer = setTimeout(() => {
    packRenderer.setPeekAura(null, false);
  }, 1350);

  const sparkColor = isGodPack ? '#ffd454' : RARITY_META[topRarity].shockColor;
  for (let i = 0; i < 4; i++) {
    const [wx, wy, wz] = packLocalToStage(rand(18, 82), 8, 8);
    const [sx, sy] = stageToScreen(wx, wy, wz, vw, vh);
    vfxRenderer.emitScreenSparks(sx, sy, {
      count: 4 + maxRank,
      colors:
        topRarity === 'live'
          ? ['#00f5d4', '#ff66dc', '#ffd454', '#ffffff']
          : isGodPack
            ? ['#ffd454', '#ff66dc', '#5ce6ff', '#ffffff']
            : [sparkColor, '#ffffff'],
      speedMin: 80,
      speedMax: 280 + maxRank * 35,
      gravity: 420,
      lifeMin: 0.3,
      lifeMax: 0.68,
    });
  }

  const shakeAchs = recordActivityStat(profile, 'shakeCount', 1);
  if (shakeAchs.length > 0) {
    persistProfile();
    updateHud();
    announceNewAchievements(shakeAchs);
  }

  const label = topRarity === 'live' ? PEEK_RARITY_NAMES.live : isGodPack ? '欧皇全闪气息' : PEEK_RARITY_NAMES[topRarity];
  gestureHint.textContent = `验包感应：封口透出【${label}】· 拖动顶部撕开`;
  gestureHint.classList.remove('hidden');
}

/* ---------- 5 卡出包、螺旋轨迹、扇形排布与悬念翻牌 ---------- */
function computeFanSlot(cardObj) {
  const total = cards.length || 5;
  const offsetIdx = cardObj.slot - (total - 1) / 2;
  const cardH = baseCardWidth / CARD_ASPECT;

  if (vh > vw * 1.15) {
    const targetW = Math.min((vw - 34) / 2, ((vh - 180) / 2.75) * CARD_ASPECT, baseCardWidth);
    const targetH = targetW / CARD_ASPECT;
    const grid = [
      [-1, -1, -4],
      [1, -1, 4],
      [0, 0, 0],
      [-1, 1, 3],
      [1, 1, -3],
    ][cardObj.slot];
    return {
      x: grid[0] * (targetW * 0.5 + 6),
      y: -14 + grid[1] * targetH * 0.66,
      z: grid[0] || grid[1] ? 0 : 40,
      rz: grid[2],
      s: targetW / baseCardWidth,
    };
  }

  const sW = (vw - 48) / (baseCardWidth * (1 + (total - 1) * 1.08));
  const sH = (vh * 0.56) / cardH;
  const s = clamp(Math.min(sW, sH), 0.54, 1);
  const scaledW = baseCardWidth * s;
  const idealStep = Math.min(scaledW * 1.08, (vw - 40 - scaledW) / (total - 1));
  const isTight = idealStep < scaledW;
  const halfEnds = (total - 1) / 2;
  const leanRad = (halfEnds * 7 * Math.PI) / 180;
  const perspBoost = PERSPECTIVE / (PERSPECTIVE - halfEnds * 40);
  const stepX = isTight
    ? Math.max(
        6,
        Math.min(
          idealStep,
          (vw * 0.5 - 8 - (scaledW * 0.5 * Math.cos(leanRad) + (scaledW / CARD_ASPECT) * 0.5 * Math.sin(leanRad)) * perspBoost) /
            (halfEnds * perspBoost)
        )
      )
    : idealStep;

  return {
    x: offsetIdx * stepX,
    y: -vh * 0.03 + offsetIdx * offsetIdx * (isTight ? 9 : 5) * s,
    z: isTight ? offsetIdx * 40 : 0,
    rz: offsetIdx * (isTight ? 7 : 2),
    s,
  };
}

function flipCard(cardObj, { silentBanner = false } = {}) {
  if (!cardObj || cardObj.revealed) return;
  cardObj.revealed = true;
  cardObj.flippedAt = clockSec;

  const { def, foilVariant } = cardObj;
  const rank = RARITY_META[def.rarity].rank;
  const { isNew, stardustGain, wishFulfilled, unlockedAchievements } = unlockCardInProfile(
    profile,
    activePack.id,
    def,
    foilVariant
  );
  persistProfile();
  updateHud();

  if (wishFulfilled) {
    cardObj.view.setStatusBadge('wish', '★ 心愿达成');
  } else if (isNew) {
    cardObj.view.setStatusBadge('new', 'NEW');
  } else if (stardustGain > 0) {
    cardObj.view.setStatusBadge('dust', `+${stardustGain} 星尘`);
  }
  cardObj.view.ensureTextureLoaded();

  cardObj.flip.configure(rank >= 4 ? 0.58 : 0.44, 0.25);
  cardObj.flip.to = 0;

  if (!prefersReducedMotion) {
    cardObj.pose.z.v += rank >= 6 ? 640 : rank >= 4 ? 540 : 280;
    cardObj.pose.y.v -= rank >= 6 ? 290 : rank >= 4 ? 250 : 135;
  } else {
    cardObj.flip.x = 0;
  }

  sound.call('cardFlip', def.rarity, cardObj.slot);
  vfxRenderer.spawnFlipBurst(cardObj, packWidth, vw, vh);
  backdropRenderer.triggerImpact(def.rarity, prefersReducedMotion);

  if (wishFulfilled) {
    showPullBanner(
      'WISH FULFILLED · 心愿定轨达成',
      `期盼已久的【${def.name}】回应了你的心愿！`,
      { durationMs: 3600, tier: 'wish' }
    );
  } else if (!silentBanner && rank >= 4) {
    if (def.rarity === 'live') {
      showPullBanner(
        '✧ TIER-6 LIVE RARE DISCOVERED ✧',
        `极光动态神迹出货 · ${def.name}${foilVariant ? ' (' + foilVariant.label + ')' : ''}`,
        { durationMs: 3800, tier: 'live' }
      );
    } else if (def.rarity === 'secret') {
      showPullBanner(
        'SECRET RARE DISCOVERED',
        `秘藏精装出货 · ${def.name}${foilVariant ? ' (' + foilVariant.label + ')' : ''}`,
        { durationMs: 3200, tier: 'secret' }
      );
    } else {
      showPullBanner(
        'ULTRA RARE HIT',
        `超稀有金卡 · ${def.name}${foilVariant ? ' (' + foilVariant.label + ')' : ''}`,
        { durationMs: 2800, tier: 'ultra' }
      );
    }
  } else if (unlockedAchievements.length > 0) {
    announceNewAchievements(unlockedAchievements);
  }

  // 当今天第一包的所有 5 张卡都翻开后，温柔浮现今日首抽鎏金命运签票
  if (pendingFortune && cards.every((c) => c.revealed)) {
    const fortuneToShow = pendingFortune;
    pendingFortune = null;
    setTimeout(() => {
      showFortuneToast(fortuneToShow);
    }, 620);
  }

  cardObj.lastPullMeta = { isNew, stardustGain, wishFulfilled };
  renderPackResultStrip();
  updateDockButtons();
}

function renderPackResultStrip() {
  if (!packResultStrip) return;
  if (stageState !== 'spread' || !cards.length) {
    packResultStrip.hidden = true;
    return;
  }
  const revealedCards = cards.filter((c) => c.revealed);
  if (!revealedCards.length) {
    packResultStrip.hidden = true;
    return;
  }

  const allRevealed = revealedCards.length === cards.length;
  let topCard = revealedCards[0];
  for (const c of revealedCards) {
    if ((RARITY_META[c.def.rarity]?.rank || 1) > (RARITY_META[topCard.def.rarity]?.rank || 1)) {
      topCard = c;
    }
  }
  const topRar = topCard.def.rarity;
  const isGod = Boolean(currentPackRoll?.isGodPack);
  const topTierKey = isGod ? 'god' : topRar;
  packResultStrip.dataset.topTier = topTierKey;

  const headlineMap = {
    god: '✦ 欧皇全闪包降临 · 五张全高罕',
    live: '✦ 极光实况神迹出货 · TIER VI LIVE',
    secret: '✦ 秘藏全幅精装降临 · TIER V SECRET',
    ultra: '★ 皇家鎏金超稀有出货 · TIER IV ULTRA',
    holo: '◆ 全息棱镜闪卡出货 · TIER III HOLO',
    rare: '◇ 星轨微光稀有收获 · TIER II RARE',
    common: '本包旅途典藏收获',
  };

  const ordered = [...cards].sort((a, b) => a.slot - b.slot);
  const chipsHtml = ordered
    .map((c) => {
      if (!c.revealed) {
        const rk = RARITY_META[c.def.rarity]?.rank || 1;
        const hint = rk >= 4 ? '高罕悬念 · 待翻开' : '点击翻开';
        return `<button type="button" class="result-chip r-hidden" data-result-slot="${c.slot}">
          <span class="result-chip-top"><span class="result-chip-rarity">???</span></span>
          <span class="result-chip-name">${hint}</span>
          <span class="result-chip-sub">点击舞台卡牌翻开</span>
        </button>`;
      }
      const meta = c.lastPullMeta || {};
      const statusTxt = meta.wishFulfilled
        ? '★ 心愿达成'
        : meta.isNew
          ? 'NEW 新收录'
          : meta.stardustGain > 0
            ? `+${meta.stardustGain} 星尘`
            : '已收录';
      const foilBadge = c.foilVariant ? `<span class="result-foil-tag">${c.foilVariant.label}</span>` : '';
      return `<button type="button" class="result-chip r-${c.def.rarity}" data-result-slot="${c.slot}">
        <span class="result-chip-top">
          <span class="result-chip-rarity">${c.def.rarityLabel}</span>
          ${foilBadge}
        </span>
        <span class="result-chip-name">${c.def.name}</span>
        <span class="result-chip-sub">${statusTxt}</span>
      </button>`;
    })
    .join('');

  const shareQuota = getWeeklyShareStatus(profile);
  const shareLabel = shareQuota.canShare ? '分享今日好运 Buff' : '查看好运分享';

  packResultStrip.innerHTML = `
    <div class="result-strip-head">
      <div class="result-headline">
        <span class="result-tier-pill tier-${topTierKey}">${isGod ? 'GOD PACK' : topCard.def.rarityLabel}</span>
        <span>${headlineMap[topTierKey] || '本包拆卡结算'}${allRevealed ? '' : `（已翻 ${revealedCards.length}/${cards.length}）`}</span>
      </div>
      <button type="button" class="result-share-btn" data-share-top="${topCard.def.id}" data-share-foil="${topCard.foilVariant?.key || ''}">
        ${UI_ICONS.share}
        <span>${shareLabel}</span>
      </button>
    </div>
    <div class="result-chip-row">${chipsHtml}</div>
  `;
  packResultStrip.hidden = false;
}

packResultStrip?.addEventListener('click', (e) => {
  const shareBtn = e.target.closest('[data-share-top]');
  if (shareBtn) {
    e.stopPropagation();
    shareDraftTarget = {
      packId: activePack.id,
      cardId: shareBtn.dataset.shareTop,
      foilKey: shareBtn.dataset.shareFoil || '',
    };
    openAchModal('share');
    return;
  }
  const chip = e.target.closest('[data-result-slot]');
  if (!chip) return;
  e.stopPropagation();
  const slotNum = Number(chip.dataset.resultSlot);
  const target = cards.find((c) => c.slot === slotNum);
  if (!target) return;
  if (!target.revealed) {
    flipCard(target);
  } else {
    sound.call('click');
    zoomedCard = zoomedCard === target ? null : target;
  }
});

function scheduleCardAutoFlipIfCommon(c) {
  if (c.autoFlipScheduled) return;
  c.autoFlipScheduled = true;
  if (RARITY_META[c.def.rarity].autoFlip && !c.foilVariant) {
    setTimeout(() => {
      if (cards.includes(c) && !c.revealed) {
        flipCard(c, { silentBanner: true });
      }
    }, 110 + c.slot * 85);
  }
}

function clearStageCards() {
  for (const c of cards) c.view.destroy();
  cards = [];
  cardsContainer.removeChildren();
  zoomedCard = null;
  kbFocusedSlot = -1;
  if (packResultStrip) packResultStrip.hidden = true;
  vfxRenderer?.clearCardMist();
}

function placeCardsBehindPackFront() {
  const frontIdx = packSceneLayer.getChildIndex(packRenderer.frontContainer);
  const cardsIdx = packSceneLayer.getChildIndex(cardsContainer);
  if (cardsIdx > frontIdx) {
    packSceneLayer.setChildIndex(cardsContainer, frontIdx);
  }
}

function bringCardsInFrontOfPack() {
  const frontIdx = packSceneLayer.getChildIndex(packRenderer.frontContainer);
  const cardsIdx = packSceneLayer.getChildIndex(cardsContainer);
  if (cardsIdx < frontIdx) {
    packSceneLayer.setChildIndex(cardsContainer, frontIdx);
  }
}

function spawnPackCards() {
  clearStageCards();
  placeCardsBehindPackFront();

  const entries = currentPackRoll.entries;
  const maxTearY = Math.max(...tearVertices.map((q) => q[1]));

  cards = entries.map((entry, idx) => {
    const { def, foilVariant } = entry;
    const view = new Card3DView(def, {
      foilVariant,
      packBrand: activePack.brand,
      isCoarsePointer,
      cardW: baseCardWidth,
      vw,
      vh,
    });

    const cardObj = {
      view,
      def,
      foilVariant,
      idx,
      slot: entries.length - 1 - idx,
      phase: 'inside',
      settled: false,
      revealed: false,
      flippedAt: -10,
      autoFlipScheduled: false,
      hovered: false,
      wasHovered: false,
      elevated: false,
      depthRank: idx,
      hx: 0.5,
      hy: 0.5,
      touchHoldUntil: 0,
      flip: new SpringValue(180, 0.46, 0.24),
      pose: createSpringGroup(
        {
          x: packPose.x.x,
          y: packPose.y.x + packHeight * ((maxTearY + 38.0) / 100 - 0.5),
          z: 3.5 - idx * 1.75,
          rx: 0,
          ry: 0,
          rz: packPose.rz.x,
          s: 0.84,
        },
        0.55,
        0.22
      ),
    };
    return cardObj;
  });

  for (const c of cards.slice().reverse()) {
    cardsContainer.addChild(c.view.container);
  }

  if (prefersReducedMotion) {
    bringCardsInFrontOfPack();
    for (const c of cards) {
      c.phase = 'fanned';
      c.settled = true;
      c.fan = computeFanSlot(c);
      for (const [k, val] of Object.entries(c.fan)) {
        c.pose[k].x = c.pose[k].to = val;
      }
      if (RARITY_META[c.def.rarity].autoFlip && !c.foilVariant) {
        flipCard(c, { silentBanner: true });
      }
    }
  }
}

function beginCardOrbit() {
  orbitStartedAt = clockSec;
  bringCardsInFrontOfPack();
  sound.call('swirl', ORBIT_DURATION);

  for (const c of cards) {
    const p = c.pose;
    const f = (c.fan = computeFanSlot(c));
    Object.assign(c, {
      phase: 'orbit',
      orbitStart: clockSec + c.idx * 0.03,
      startX: p.x.x,
      startY: p.y.x,
      ejectVy: p.y.v,
      startRz: p.rz.x,
      ringAngle: (-c.slot * 2 * Math.PI) / cards.length,
      endAngle: Math.PI * 0.5 - (c.slot - (cards.length - 1) * 0.5) * 0.55,
    });
    p.s.to = f.s;
    for (const k of Object.keys(p)) {
      if (k !== 's') p[k].k = p[k].c = p[k].v = 0;
    }
  }
}

function stepCardOrbit(c) {
  const p = c.pose;
  const f = c.fan;
  const u = clamp((clockSec - c.orbitStart) / ORBIT_DURATION, 0, 1);
  const easeTurn = 1 - Math.pow(1 - u, 2);
  const blendFan = smoothStep(0.52, 1, u);
  const ringWeight = Math.sin(Math.min(1, u / 0.42) * (Math.PI * 0.5)) * (1 - blendFan);

  const angle = c.endAngle + (1 - easeTurn) * (c.ringAngle - c.endAngle + Math.PI * 2.5);
  const sinA = Math.sin(angle);
  const cosA = Math.cos(angle);
  const radiusX = Math.min(vw * 0.33, 430);
  const decelY = c.startY + (c.ejectVy / 9) * (1 - Math.exp(-9 * Math.max(0, clockSec - c.orbitStart)));
  const centerY = decelY + (-vh * 0.025 - decelY) * smoothStep(0, 0.42, u);

  p.x.x = c.startX * (1 - blendFan) + f.x * blendFan + cosA * radiusX * ringWeight;
  p.y.x = centerY * (1 - blendFan) + f.y * blendFan + sinA * radiusX * 0.2 * ringWeight;
  p.z.x = f.z * blendFan + sinA * 300 * ringWeight;
  p.rz.x = c.startRz * (1 - blendFan) + f.rz * blendFan - cosA * 8 * ringWeight;
  p.ry.x = -cosA * 26 * ringWeight;
  p.rx.x = 7 * ringWeight;

  if (u === 1) {
    c.phase = 'fanned';
    c.settled = true;
    for (const k of Object.keys(p)) p[k].configure(0.5, 0.22);
    sound.call('cardLand', c.slot);
    scheduleCardAutoFlipIfCommon(c);
  }
}

function hitTestHoveredCard(px = pointer.x, py = pointer.y) {
  if (zoomedCard) {
    const scale = zoomedCard.pose.s.x;
    const persp = PERSPECTIVE / Math.max(200, PERSPECTIVE - zoomedCard.pose.z.x);
    const w = baseCardWidth * scale * persp;
    const h = w / CARD_ASPECT;
    const cx = vw * 0.5 + zoomedCard.pose.x.x * persp;
    const cy = vh * 0.4 + (vh * 0.1 + zoomedCard.pose.y.x) * persp;
    const hx = (px - cx) / w + 0.5;
    const hy = (py - cy) / h + 0.5;
    zoomedCard.hx = clamp(hx, 0, 1);
    zoomedCard.hy = clamp(hy, 0, 1);
    return hx >= 0 && hx <= 1 && hy >= 0 && hy <= 1 ? zoomedCard : null;
  }

  let picked = null;
  for (const c of cards) {
    if (c.phase !== 'fanned') continue;
    const f = c.fan;
    const persp = PERSPECTIVE / (PERSPECTIVE - f.z);
    const rad = f.rz * DEG2RAD;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const w = baseCardWidth * f.s * persp;
    const h = w / CARD_ASPECT;
    const dx = px - (vw * 0.5 + f.x * persp);
    const dy = py - (vh * 0.4 + (vh * 0.1 + f.y) * persp);
    const hx = (dx * cos + dy * sin) / w + 0.5;
    const hy = (dy * cos - dx * sin) / h + 0.5;
    if (hx >= 0 && hx <= 1 && hy >= 0 && hy <= 1 && (!picked || f.z >= picked.fan.z)) {
      picked = c;
      c.hx = hx;
      c.hy = hy;
    }
  }
  return picked;
}

/* ---------- 视图切换（抽卡台 <-> 独立 3D 典藏赏卡展台） ---------- */
function setAppView(nextView, cardId = null) {
  if (nextView === 'gallery') {
    const packState = getActivePackState();
    const unlockedCount = Object.keys(packState.owned).length;
    if (unlockedCount === 0) {
      openBinder();
      return;
    }
    closeAllModals();
    appView = 'gallery';
    zoomedCard = null;
    pullBanner.hidden = true;
    fortuneToast.hidden = true;
    companionWhisper.hidden = true;
    packSceneLayer.visible = false;
    bottomChrome.hidden = true;
    navPackBtn.classList.remove('active');
    navGalleryBtn.classList.add('active');
    galleryStudio.open(cardId);
    return;
  }

  appView = 'pack';
  galleryStudio?.close();
  packSceneLayer.visible = true;
  bottomChrome.hidden = false;
  navPackBtn.classList.add('active');
  navGalleryBtn.classList.remove('active');
  syncCompanionWhisper();
}

navPackBtn.addEventListener('click', () => {
  sound.call('click');
  closeAllModals();
  setAppView('pack');
});

navGalleryBtn.addEventListener('click', () => {
  sound.call('click');
  if (appView === 'gallery') {
    openBinder();
    return;
  }
  setAppView('gallery');
});

/* ---------- 多 IP / 多卡包切换弹窗 ---------- */
function renderPackModal() {
  const ips = getAllIps();
  const allPacks = getAllPacks();
  const globalUnlocked = allPacks.reduce(
    (sum, p) => sum + Object.keys(getPackState(profile, p.id).owned).length,
    0
  );
  const globalTotal = allPacks.reduce((sum, p) => sum + p.cards.length, 0);
  packModalStats.textContent = `共 ${ips.length} 个 IP · ${allPacks.length} 个卡包系列 · 全馆收录 ${globalUnlocked} / ${globalTotal} 张`;

  packIpTabs.innerHTML = [
    `<button type="button" class="pack-ip-tab${selectedIpFilter === 'all' ? ' active' : ''}" data-ip="all">全部 IP (${allPacks.length})</button>`,
    ...ips.map(
      (ip) => `<button
        type="button"
        class="pack-ip-tab${selectedIpFilter === ip.id ? ' active' : ''}"
        data-ip="${ip.id}"
        style="--ip-accent:${ip.accent}"
      >
        <i class="pack-ip-dot" aria-hidden="true"></i>
        <span>${ip.name}</span>
        ${ip.isPlaceholder ? '<span class="pack-ip-tag">占位</span>' : ''}
      </button>`
    ),
  ].join('');

  const visiblePacks =
    selectedIpFilter === 'all'
      ? allPacks
      : allPacks.filter((p) => p.ipId === selectedIpFilter);

  packGrid.innerHTML = visiblePacks
    .map((pack) => {
      const ip = getIpForPack(pack.id);
      const st = getPackState(profile, pack.id);
      const unlocked = Object.keys(st.owned).length;
      const total = pack.cards.length;
      const pct = Math.round((unlocked / Math.max(1, total)) * 100);
      const liveCount = pack.cards.filter((c) => c.rarity === 'live').length;
      const isCur = pack.id === activePack.id;

      return `<button
        type="button"
        class="pack-card${isCur ? ' active' : ''}"
        data-pack-id="${pack.id}"
        style="--ip-accent:${ip.accent}"
      >
        <div class="pack-card-cover">
          <img src="${pack.coverThumb}" alt="${pack.name}" loading="lazy" decoding="async">
          <div class="pack-cover-badges">
            ${liveCount > 0 ? `<span class="pack-pill-live">✧ LIVE ×${liveCount}</span>` : ''}
            ${pack.isPlaceholder ? '<span class="pack-pill-placeholder">占位卡包</span>' : ''}
          </div>
        </div>
        <div class="pack-card-body">
          <div>
            <div class="pack-card-top">
              <span class="pack-card-ip">${ip.name} · ${pack.code}</span>
              ${isCur ? '<span class="pack-card-active-tag">当前展台</span>' : ''}
            </div>
            <h3 class="pack-card-name">${pack.name}</h3>
            <p class="pack-card-desc">${pack.subtitle}</p>
          </div>
          <div class="pack-card-foot">
            <div class="pack-card-prog-row">
              <span>收录 ${unlocked} / ${total}</span>
              <span>已拆 ${st.packsOpened} 包 · ${pct}%</span>
            </div>
            <div class="pack-card-bar"><i style="width:${pct}%"></i></div>
          </div>
        </div>
      </button>`;
    })
    .join('');
}

function openPackModal() {
  sound.call('click');
  closeAllModals();
  renderPackModal();
  packModal.hidden = false;
}

async function switchActivePack(packId) {
  const nextPack = getPackById(packId);
  if (!nextPack) return;
  packModal.hidden = true;
  if (nextPack.id === activePack.id && appView === 'pack') return;

  activePack = nextPack;
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;
  profile.updatedAt = Date.now();
  persistProfile();

  currentTheme = null;
  canRegretCurrentSpread = false;
  selectedBinderRarity = 'all';

  syncActivePackChrome();
  setAppView('pack');

  coverEmblemImg = await loadImage(activePack.brand.coverEmblem).catch(() => coverEmblemImg);
  enterFreshPack();
  prefetchIdleThumbs(activePack.cards);
  showPullBanner(
    `${activeIp.enName} · ${activePack.code}`,
    `已切换至【${activeIp.name} · ${activePack.name}】`,
    { durationMs: 2400, tier: 'ultra' }
  );
}

packSwitchBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openPackModal();
});
closePackModalBtn.addEventListener('click', () => {
  sound.call('click');
  packModal.hidden = true;
});
packModalBackdrop.addEventListener('click', () => {
  packModal.hidden = true;
});
packIpTabs.addEventListener('click', (e) => {
  const tab = e.target.closest('.pack-ip-tab');
  if (!tab) return;
  sound.call('click');
  selectedIpFilter = tab.dataset.ip || 'all';
  renderPackModal();
});
packGrid.addEventListener('click', (e) => {
  const cardBtn = e.target.closest('.pack-card');
  if (!cardBtn) return;
  sound.call('click');
  switchActivePack(cardBtn.dataset.packId);
});

/* ---------- 6 阶稀有度、闪膜光学工艺与双保底说明图鉴弹窗 ---------- */
function renderCodexModal() {
  const tiersHtml = RARITY_CODEX.map(
    (item) => `<article class="codex-tier-card" style="--tier-color:${item.color}">
      <div class="codex-crest-box">${getRarityCrestSvg(item.rarity, 30)}</div>
      <div class="codex-tier-body">
        <div class="codex-tier-head">
          <span class="codex-tier-kicker">${item.tierCode}</span>
          <span class="codex-tier-dust">${item.dustDesc}</span>
        </div>
        <h3 class="codex-tier-name">${item.cnName}<small>${item.enName}</small></h3>
        <span class="codex-tier-rate">${item.rateDesc}</span>
        <p class="codex-tier-desc">${item.craftDesc}</p>
      </div>
    </article>`
  ).join('');

  const craftsHtml = CRAFT_CODEX.map(
    (c) => {
      const iconHtml =
        c.key === 'reverse' || c.key === 'prism'
          ? getFoilCraftSvg(c.key, 30)
          : UI_ICONS.wish;
      return `<article class="codex-craft-card">
      <div class="codex-craft-head">
        <div class="codex-craft-icon">${iconHtml}</div>
        <div class="codex-craft-meta">
          <span class="codex-craft-badge">${c.badge}</span>
          <h4 class="codex-craft-title">${c.title}</h4>
        </div>
      </div>
      <p class="codex-craft-desc">${c.desc}</p>
    </article>`;
    }
  ).join('');

  codexBody.innerHTML = `
    <h3 class="codex-sec-title">${UI_ICONS.codex}<span>六阶稀有度宝石纹章、出货概率与重复卡星尘凝结</span></h3>
    <div class="codex-tier-grid">${tiersHtml}</div>
    <h3 class="codex-sec-title">${UI_ICONS.stardust}<span>异画闪膜光学工艺、双档保底与心愿定轨机制</span></h3>
    <div class="codex-craft-grid">${craftsHtml}</div>
  `;
}

function openCodexModal() {
  sound.call('click');
  closeAllModals();
  renderCodexModal();
  codexModal.hidden = false;
}

codexBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
pityBadge.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
binderOpenCodexBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
closeCodexModalBtn.addEventListener('click', () => {
  sound.call('click');
  codexModal.hidden = true;
});
codexModalBackdrop.addEventListener('click', () => {
  codexModal.hidden = true;
});

/* ---------- 典藏册弹窗（稀有度筛选 + 心愿单 60% 定轨 + 自选契约收录） ---------- */
const RARITY_FILTER_LABELS = {
  live: 'LIVE 实况',
  secret: 'SECRET 秘藏',
  ultra: 'ULTRA 鎏金',
  holo: 'HOLO 全息',
  rare: 'RARE 星轨',
  common: 'COMMON 常驻',
};

function renderBinderGrid() {
  const packState = getActivePackState();
  const cardPool = activePack.cards;
  const unlockedCount = Object.keys(packState.owned).length;
  const totalCards = Object.values(packState.owned).reduce((sum, rec) => sum + rec.count, 0);
  const selectorCount = profile.buffs.selector || 0;
  const activeWishId = profile.wishes?.[activePack.id] || null;
  const wishedDef = activeWishId ? cardPool.find((c) => c.id === activeWishId) : null;

  binderStatsText.textContent = `${activePack.name} · 图鉴进度 ${unlockedCount} / ${cardPool.length} · 已拆 ${packState.packsOpened} 包 · 累计收录 ${totalCards} 张`;

  // 稀有度筛选胶囊条
  const presentRarities = ['live', 'secret', 'ultra', 'holo', 'rare', 'common'].filter((r) =>
    cardPool.some((c) => c.rarity === r)
  );
  if (selectedBinderRarity !== 'all' && !presentRarities.includes(selectedBinderRarity)) {
    selectedBinderRarity = 'all';
  }
  binderFilterBar.innerHTML = [
    `<button type="button" class="binder-filter-pill${selectedBinderRarity === 'all' ? ' active' : ''}" data-rfilter="all">全部 (${cardPool.length})</button>`,
    ...presentRarities.map((r) => {
      const cnt = cardPool.filter((c) => c.rarity === r).length;
      return `<button type="button" class="binder-filter-pill${selectedBinderRarity === r ? ' active' : ''}" data-rfilter="${r}">
        ${getRarityCrestSvg(r, 14)}
        <span>${RARITY_FILTER_LABELS[r]} (${cnt})</span>
      </button>`;
    }),
  ].join('');

  binderWishHint.innerHTML = wishedDef
    ? `${UI_ICONS.wish} 当前心愿定轨：<b>${wishedDef.name}</b>（同阶出货享 60% 定向优先）`
    : `${UI_ICONS.wish} 点未拥有卡右上角「心愿」可开启同阶 60% 定轨`;

  if (selectorCount > 0) {
    selectorBanner.hidden = false;
    selectorBanner.innerHTML = `${UI_ICONS.selector} 当前拥有【自选典藏契约 ×${selectorCount}】：直接点击下方任意未解锁卡牌（最高至 SECRET 秘藏）即可立即收录！`;
  } else {
    selectorBanner.hidden = true;
  }

  const visibleCards =
    selectedBinderRarity === 'all'
      ? cardPool
      : cardPool.filter((c) => c.rarity === selectedBinderRarity);

  binderGrid.innerHTML = visibleCards
    .map((def) => {
      const rec = packState.owned[def.id];
      const unlocked = Boolean(rec);
      const rank = RARITY_META[def.rarity]?.rank || 1;
      const canSelect = !unlocked && selectorCount > 0 && rank <= GAME_CONFIG.selectorMaxRank;
      const isWished = !unlocked && activeWishId === def.id;
      const isFav =
        unlocked &&
        profile.favoriteCard?.packId === activePack.id &&
        profile.favoriteCard?.cardId === def.id;

      const firstFoilLabel = unlocked && rec.foils?.length ? rec.foils[0] : null;
      const firstFoilKey = firstFoilLabel
        ? firstFoilLabel.includes('棱镜') || firstFoilLabel === 'prism'
          ? 'prism'
          : 'reverse'
        : null;
      const foilBadge = firstFoilKey
        ? `<span class="binder-craft-badge" title="${firstFoilLabel}">${getFoilCraftSvg(firstFoilKey, 18)}</span>`
        : '';
      const countTag = unlocked ? `<span class="binder-count-pill">x${rec.count}</span>` : '';
      const favTag = isFav ? `<span class="binder-fav-pill" title="当前本命陪伴卡">${UI_ICONS.heartSolid}</span>` : '';
      const wishBtn = !unlocked
        ? `<button type="button" class="binder-wish-btn${isWished ? ' is-wished' : ''}" data-wish-id="${def.id}" title="${isWished ? '点击取消心愿定轨' : '设为心愿定轨（同阶 60% 优先命中）'}">${UI_ICONS.wish}<span>${isWished ? '定轨中' : '心愿'}</span></button>`
        : '';
      const selectTag = canSelect ? '<span class="binder-select-pill">✦ 自选收录</span>' : '';
      const cropPct = `${Math.round((def.cropY ?? 0.35) * 100)}%`;

      return `<div
        class="binder-slot ${unlocked ? 'unlocked' : 'locked'}${canSelect ? ' selectable-locked' : ''}${isWished ? ' is-wished-slot' : ''} rarity-${def.rarity}${def.fullArt ? ' full-art-slot' : ''}"
        data-card-id="${def.id}"
        ${unlocked || canSelect ? 'role="button" tabindex="0"' : ''}
        style="${unlocked ? `--slot-bg:${def.frameBg};--slot-plaque:${def.plaqueBg};--slot-ink:${def.textColor};--crop-y:${cropPct}` : `--crop-y:${cropPct}`}"
      >
        <div class="binder-slot-inner">
          <div class="binder-art">
            ${foilBadge}
            ${countTag}
            ${favTag}
            ${wishBtn}
            ${selectTag}
            <img src="${def.thumb}" alt="${def.name}" loading="lazy" decoding="async">
          </div>
          <div class="binder-plaque">
            <span class="binder-meta-name">${def.name}</span>
            <div class="binder-meta-sub">
              <span>NO. ${def.serial}</span>
              <span class="binder-crest-inline" title="${def.rarityLabel}">${getRarityCrestSvg(def.rarity, 16)}</span>
            </div>
          </div>
        </div>
      </div>`;
    })
    .join('');
}

function openBinder() {
  sound.call('click');
  closeAllModals();
  renderBinderGrid();
  binderModal.hidden = false;
}

binderBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openBinder();
});
closeBinderBtn.addEventListener('click', () => {
  sound.call('click');
  binderModal.hidden = true;
});
binderBackdrop.addEventListener('click', () => {
  binderModal.hidden = true;
});

binderFilterBar.addEventListener('click', (e) => {
  const pill = e.target.closest('[data-rfilter]');
  if (!pill) return;
  sound.call('click');
  selectedBinderRarity = pill.dataset.rfilter || 'all';
  renderBinderGrid();
});

binderGrid.addEventListener('click', (e) => {
  const wishBtn = e.target.closest('[data-wish-id]');
  if (wishBtn) {
    e.stopPropagation();
    sound.call('click');
    const cardId = wishBtn.dataset.wishId;
    const def = activePack.cards.find((c) => c.id === cardId);
    const { activeWishId } = toggleWishCard(profile, activePack.id, cardId);
    persistProfile();
    if ((stageState === 'enter' || stageState === 'idle') && tearState.p.to === 0) {
      rerollUnopenedStagePack();
    }
    updateHud();
    renderBinderGrid();
    if (activeWishId && def) {
      showPullBanner(
        'WISH LOCKED · 心愿定轨已开启',
        `已定轨【${def.name}】· 抽中 ${def.rarityLabel} 时享 60% 定向优先率`,
        { durationMs: 2600, tier: 'wish' }
      );
    }
    return;
  }

  const unlockedBtn = e.target.closest('.binder-slot.unlocked');
  if (unlockedBtn) {
    const def = activePack.cards.find((c) => c.id === unlockedBtn.dataset.cardId);
    if (!def) return;
    sound.call('click');
    setAppView('gallery', def.id);
    return;
  }

  const selectableBtn = e.target.closest('.binder-slot.selectable-locked');
  if (selectableBtn) {
    const res = redeemSelectorForCard(profile, activePack.id, selectableBtn.dataset.cardId);
    if (!res.ok) {
      showPullBanner('SELECTOR NOTICE', res.reason, { durationMs: 2400 });
      return;
    }
    persistProfile({ immediate: true });
    sound.call('cardFlip', res.def.rarity, 2);
    updateHud();
    announceNewAchievements(res.unlockedAchievements);
    setAppView('gallery', res.def.id);
    showPullBanner('ARCHIVE CONTRACT FULFILLED', `已自选收录 · ${res.def.name}`, {
      durationMs: 3000,
      tier: res.def.rarity === 'secret' ? 'secret' : 'ultra',
    });
  }
});

/* ---------- 藏家云端账号注册 / 登录弹窗 ---------- */
function setAuthFeedback(msg, isOk = false) {
  if (!msg) {
    authFeedback.hidden = true;
    return;
  }
  authFeedback.textContent = msg;
  authFeedback.classList.toggle('ok', isOk);
  authFeedback.hidden = false;
}

function renderAuthModal() {
  const user = cloudSync.getUser();
  setAuthFeedback('');

  if (!user) {
    authForm.hidden = false;
    authProfileView.hidden = true;
    return;
  }

  authForm.hidden = true;
  authProfileView.hidden = false;

  const st = cloudSync.status;
  const syncText =
    st === 'synced'
      ? `${UI_ICONS.cloudOk} 云端已同步`
      : st === 'syncing'
        ? '正在同步...'
        : '离线暂存中';
  const rankInfo = getCollectorRankInfo(profile);

  authUserCard.innerHTML = `
    <div class="auth-user-left">
      ${getRankCrestSvg(rankInfo.current.level, 34)}
      <div>
        <span class="auth-user-tag">Lv.${rankInfo.current.level} ${rankInfo.current.title}</span>
        <strong class="auth-user-name">${user.displayName}</strong>
      </div>
    </div>
    <span class="auth-sync-pill">${syncText}</span>
  `;

  const totalOwned = getAllPacks().reduce(
    (sum, p) => sum + Object.keys(getPackState(profile, p.id).owned).length,
    0
  );
  authStatGrid.innerHTML = `
    <div class="auth-stat-item"><span>连续签到</span><strong>${profile.daily.loginStreak || 1} 天</strong></div>
    <div class="auth-stat-item"><span>璀璨星尘</span><strong>${profile.stardust || 0}</strong></div>
    <div class="auth-stat-item"><span>全馆收录</span><strong>${totalOwned} 张</strong></div>
  `;
}

function openAuthModal() {
  sound.call('click');
  closeAllModals();
  renderAuthModal();
  authModal.hidden = false;
}

accountBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openAuthModal();
});
closeAuthModalBtn.addEventListener('click', () => {
  sound.call('click');
  authModal.hidden = true;
});
authModalBackdrop.addEventListener('click', () => {
  authModal.hidden = true;
});

async function applyLoadedAccountProfile(nextProfile, welcomeMsg) {
  profile = nextProfile;
  const dailyRes = settleDailyAndNfc(profile, { isNfc: false });
  activePack = getPackById(profile.activePackId);
  activeIp = getIpForPack(activePack.id);
  syncActivePackChrome();
  coverEmblemImg = await loadImage(activePack.brand.coverEmblem).catch(() => coverEmblemImg);
  persistProfile({ immediate: true });
  updateHud();
  renderAuthModal();
  if (stageState === 'enter' || stageState === 'idle') {
    enterFreshPack();
  }
  if (welcomeMsg) {
    showPullBanner('CLOUD ARCHIVE SYNCED', welcomeMsg, { durationMs: 2800 });
  }
  if (dailyRes.unlockedAchievements.length) {
    announceNewAchievements(dailyRes.unlockedAchievements);
  }
}

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authLoginBtn.disabled = true;
  authRegisterBtn.disabled = true;
  setAuthFeedback('正在连接云端同步档案...', true);
  try {
    const res = await cloudSync.login(authAccountInput.value, authPasswordInput.value, profile);
    authPasswordInput.value = '';
    await applyLoadedAccountProfile(res.profile, `欢迎回来，${res.user.displayName}！云端典藏已同步`);
    authModal.hidden = true;
  } catch (err) {
    setAuthFeedback(err.message);
  } finally {
    authLoginBtn.disabled = false;
    authRegisterBtn.disabled = false;
  }
});

authRegisterBtn.addEventListener('click', async () => {
  authLoginBtn.disabled = true;
  authRegisterBtn.disabled = true;
  setAuthFeedback('正在创建你的专属藏家账号...', true);
  try {
    const res = await cloudSync.register(authAccountInput.value, authPasswordInput.value, profile);
    authPasswordInput.value = '';
    await applyLoadedAccountProfile(res.profile, `注册成功，${res.user.displayName}！进度已存入云端`);
    authModal.hidden = true;
  } catch (err) {
    setAuthFeedback(err.message);
  } finally {
    authLoginBtn.disabled = false;
    authRegisterBtn.disabled = false;
  }
});

authSyncNowBtn.addEventListener('click', async () => {
  sound.call('click');
  const ok = await cloudSync.pushNow(profile);
  renderAuthModal();
  showPullBanner(
    ok ? 'CLOUD SYNC COMPLETE' : 'OFFLINE CACHE',
    ok ? '最新典藏数据已同步至云端' : '当前离线，数据已安全保存在本地',
    { durationMs: 2200 }
  );
});

authLogoutBtn.addEventListener('click', async () => {
  sound.call('click');
  const res = await cloudSync.logout();
  profile = res.profile;
  settleDailyAndNfc(profile, { isNfc: false });
  activePack = getPackById(profile.activePackId);
  activeIp = getIpForPack(activePack.id);
  syncActivePackChrome();
  updateHud();
  renderAuthModal();
  if (stageState === 'enter' || stageState === 'idle') enterFreshPack();
});

/* ---------- 星尘工坊 · 头衔与成就 · 签语手札 三合一典藏馆 + 赠礼信笺 + NFC 弹窗 ---------- */
function renderAchModal() {
  const inboxCount = (profile.share?.inbox || []).length;
  if (tabShareBtn) {
    tabShareBtn.textContent = inboxCount > 0 ? `好运分享 (${inboxCount})` : '好运分享';
  }
  sanctuaryTabs.querySelectorAll('[data-stab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.stab === activeSanctuaryTab);
  });
  paneWorkshop.hidden = activeSanctuaryTab !== 'workshop';
  paneMilestones.hidden = activeSanctuaryTab !== 'milestones';
  if (paneShare) paneShare.hidden = activeSanctuaryTab !== 'share';
  paneFortunes.hidden = activeSanctuaryTab !== 'fortunes';

  // 1. 星尘工坊
  const dust = profile.stardust || 0;
  const shopCardsHtml = GAME_CONFIG.stardust.shopItems
    .map((item) => {
      const canBuy = dust >= item.cost;
      return `<article class="workshop-card">
        <div class="workshop-card-top">
          <div class="workshop-icon-box">${getBuffIconSvg(item.iconKey)}</div>
          <div>
            <h3 class="workshop-card-title">${item.title}</h3>
            <p class="workshop-card-desc">${item.desc}</p>
          </div>
        </div>
        <button type="button" class="workshop-buy-btn" data-shop-id="${item.id}" ${canBuy ? '' : 'disabled'}>
          ${UI_ICONS.stardust}
          <span>${item.cost} 星尘兑换</span>
        </button>
      </article>`;
    })
    .join('');

  paneWorkshop.innerHTML = `
    <div class="workshop-balance-card">
      <div class="workshop-balance-top">
        <span class="workshop-dust-big">${UI_ICONS.stardust}<span>璀璨星尘余额：${dust}</span></span>
        <div class="ach-pill-row">
          <span class="ach-mini-pill">幸运加持 <b>${profile.buffs.luck || 0}</b></span>
          <span class="ach-mini-pill">后悔卡 <b>${profile.buffs.regret || 0}</b></span>
          <span class="ach-mini-pill">自选契约 <b>${profile.buffs.selector || 0}</b></span>
          <span class="ach-mini-pill">欧皇包 <b>${profile.buffs.god || 0}</b></span>
        </div>
      </div>
      <p class="workshop-tip">每次抽到已拥有的重复卡会自动凝结为星尘（常驻 +2 ~ LIVE +100，异画闪膜额外 ×1.5）；此外也可在「赏卡展台 → 光学调参」中消耗 ${GAME_CONFIG.stardust.foilUpgradeCost} 星尘为心仪卡牌永久点亮逆闪/棱镜异画。</p>
    </div>
    <div class="workshop-grid">${shopCardsHtml}</div>
  `;

  // 2. 五阶藏家头衔与 60 项隐藏探索式成就池（未解锁成就完全隐藏，达成后惊喜收录）
  const rankInfo = getCollectorRankInfo(profile);
  const ladderHtml = COLLECTOR_RANKS.map(
    (rk) => `<span class="rank-step-pill${rankInfo.current.level >= rk.level ? ' reached' : ''}">
      ${getRankCrestSvg(rk.level, 13)}
      <span>Lv.${rk.level} ${rk.title}</span>
    </span>`
  ).join('');

  const visibleAchs = ACHIEVEMENTS.filter((a) => Boolean(a.visible));
  const hiddenAchs = ACHIEVEMENTS.filter((a) => !a.visible);
  const unlockedVisibleCount = visibleAchs.filter((a) => Boolean(profile.achievements[a.id])).length;
  const unlockedHiddenAchs = hiddenAchs
    .filter((a) => Boolean(profile.achievements[a.id]))
    .sort((a, b) => (Number(profile.achievements[b.id]) || 0) - (Number(profile.achievements[a.id]) || 0));

  const hiddenGroups = Array.from(new Set(unlockedHiddenAchs.map((a) => a.group)));
  if (activeAchCategory !== 'all' && !hiddenGroups.includes(activeAchCategory)) {
    activeAchCategory = 'all';
  }
  const filteredHiddenAchs =
    activeAchCategory === 'all'
      ? unlockedHiddenAchs
      : unlockedHiddenAchs.filter((a) => a.group === activeAchCategory);

  const hiddenFilterHtml = hiddenGroups.length
    ? `<div class="ach-filter-row">
        <button type="button" class="ach-filter-pill${activeAchCategory === 'all' ? ' active' : ''}" data-ach-cat="all">全部已发现 (${unlockedHiddenAchs.length})</button>
        ${hiddenGroups
          .map((g) => {
            const cnt = unlockedHiddenAchs.filter((a) => a.group === g).length;
            return `<button type="button" class="ach-filter-pill${activeAchCategory === g ? ' active' : ''}" data-ach-cat="${g}">${g} (${cnt})</button>`;
          })
          .join('')}
      </div>`
    : '';

  const revealedHintIds = Array.isArray(profile.revealedHints) ? profile.revealedHints : [];
  const activeClues = revealedHintIds
    .map((id) => hiddenAchs.find((a) => a.id === id))
    .filter((ach) => ach && !profile.achievements[ach.id]);
  const lockedHiddenRemaining = hiddenAchs.filter(
    (a) => !profile.achievements[a.id] && !revealedHintIds.includes(a.id)
  ).length;
  const isOracleFree = profile.daily?.lastOracleDate !== todayKey();
  const oracleCost = GAME_CONFIG.oracle?.clueCost || 15;
  const todayFest = detectFestivalToday();

  const cluesHtml = activeClues.length
    ? `<div class="ach-section-head">
        <span class="ach-section-title">${UI_ICONS.oracle}<span>已占卜的神秘线索（${activeClues.length} 条追踪中）</span></span>
        <span class="ach-section-sub">达成对应条件后自动揭晓并移入隐藏池</span>
      </div>
      <div class="ach-clue-list">${activeClues
        .map((ach) => {
          const tierMeta = ACHIEVEMENT_TIERS[ach.tier] || ACHIEVEMENT_TIERS.bronze;
          return `<article class="ach-clue-card">
            <div class="ach-clue-head">
              <span><span class="ach-tier-badge">${tierMeta.label}</span> · 线索分类：<b>${ach.group}</b></span>
              <span>未知隐藏成就</span>
            </div>
            <p class="ach-clue-text">“${getAchievementHint(ach)}”</p>
          </article>`;
        })
        .join('')}</div>`
    : '';

  const visibleMilestoneHtml = `
    <div class="ach-section-head">
      <span class="ach-section-title">${UI_ICONS.trophy}<span>累计里程碑（公开目标 · ${unlockedVisibleCount} / ${visibleAchs.length}）</span></span>
      <span class="ach-section-sub">仅展示长期累计类目标与奖励</span>
    </div>
    <div class="ach-grid-inner">${visibleAchs
      .map((ach) => {
        const done = Boolean(profile.achievements[ach.id]);
        const curVal = Math.min(ach.goal, Number(profile.stats[ach.stat]) || 0);
        const pct = Math.min(100, Math.round((curVal / Math.max(1, ach.goal)) * 100));
        const rewardLabel = formatRewardText(ach.reward);
        const tierMeta = ACHIEVEMENT_TIERS[ach.tier] || ACHIEVEMENT_TIERS.bronze;
        return `<div class="ach-item ${done ? 'done' : 'visible-locked'} tier-${ach.tier || 'bronze'}">
          <div class="ach-item-top">
            <span class="ach-item-title"><span class="ach-tier-badge">${tierMeta.label}</span><i class="ach-item-group">${ach.group}</i>${ach.title}</span>
            <span class="ach-item-reward">${done ? '✓ 已达成' : `奖励：${rewardLabel}`}</span>
          </div>
          <p class="ach-item-desc">${ach.desc}</p>
          ${
            done
              ? ''
              : `<div class="ach-visible-prog-row"><span>进度 ${curVal} / ${ach.goal}</span><span>${pct}%</span></div>
                 <div class="ach-prog-bar"><i style="width:${pct}%"></i></div>`
          }
        </div>`;
      })
      .join('')}</div>`;

  const hiddenBodyHtml =
    unlockedHiddenAchs.length === 0
      ? `<div class="ach-mystery-empty">
          <strong>当前尚未发现任何隐藏成就（0 / ${hiddenAchs.length}）</strong><br>
          欧气连击、异画闪膜、传统/现代节日拆包、摇包验包、3D 展台互动、午夜/清晨奇遇与好友好运分享均藏有隐藏成就。<br>
          点击上方「星尘占卜」即可获取一条神秘诗意线索！
        </div>`
      : `<div class="ach-grid-inner">${filteredHiddenAchs
          .map((ach) => {
            const rewardLabel = formatRewardText(ach.reward);
            const tierMeta = ACHIEVEMENT_TIERS[ach.tier] || ACHIEVEMENT_TIERS.bronze;
            const ts = Number(profile.achievements[ach.id]) || 0;
            const dateStr = ts ? new Date(ts).toLocaleDateString('zh-CN') : '';
            return `<div class="ach-item done tier-${ach.tier || 'bronze'}">
              <div class="ach-item-top">
                <span class="ach-item-title"><span class="ach-tier-badge">${tierMeta.label}</span><i class="ach-item-group">${ach.group}</i>${ach.title}</span>
                <span class="ach-item-reward">${dateStr || '已发现'}</span>
              </div>
              <p class="ach-item-desc">${ach.desc}${rewardLabel ? ` · 奖励已领：${rewardLabel}` : ''}</p>
            </div>`;
          })
          .join('')}</div>`;

  const hiddenPct = Math.round((unlockedHiddenAchs.length / Math.max(1, hiddenAchs.length)) * 100);

  paneMilestones.innerHTML = `
    <div class="rank-hero-card">
      <div class="rank-hero-crest">${getRankCrestSvg(rankInfo.current.level, 36)}</div>
      <div class="rank-hero-main">
        <div class="rank-hero-title-row">
          <strong class="rank-hero-name">Lv.${rankInfo.current.level} ${rankInfo.current.title}<small>${rankInfo.current.en}</small></strong>
          <span class="rank-hero-score">典藏积分 ${rankInfo.score}${rankInfo.next ? ` / ${rankInfo.next.minScore}（下一阶：${rankInfo.next.title}）` : ' · 已登顶最高头衔'}</span>
        </div>
        <div class="ach-prog-bar"><i style="width:${rankInfo.progressPct}%"></i></div>
        <div class="rank-ladder-row">${ladderHtml}</div>
      </div>
    </div>
    <div class="ach-discovery-hero">
      <div class="ach-discovery-head">
        <span class="ach-discovery-title">隐藏成就探索：<b>${unlockedHiddenAchs.length}</b> / ${hiddenAchs.length}（公开累计 ${unlockedVisibleCount}/${visibleAchs.length}${todayFest ? ` · 今日节日：${todayFest.name}` : ''}）</span>
        <span class="ach-mini-pill">隐藏发现率 <b>${hiddenPct}%</b></span>
      </div>
      <div class="ach-prog-bar"><i style="width:${hiddenPct}%"></i></div>
      <div class="ach-oracle-bar">
        <div class="ach-oracle-copy">
          <b>星尘占卜 · 隐藏线索玩法</b>：消耗星尘（每日首次免费）窥探一条未解锁隐藏成就的神秘提示，不直接剧透标题与条件。
        </div>
        <button type="button" class="dock-btn primary" id="divineClueBtn" ${lockedHiddenRemaining === 0 ? 'disabled' : ''}>
          ${lockedHiddenRemaining === 0 ? '全部线索已占卜' : isOracleFree ? '✦ 今日免费占卜线索' : `✦ ${oracleCost} 星尘占卜线索`}
        </button>
      </div>
    </div>
    <div class="ach-pill-row">
      <span class="ach-mini-pill">连续签到 <b>${profile.daily.loginStreak || 1}</b> 天</span>
      <span class="ach-mini-pill">累计拆包 <b>${profile.stats.packsOpened || 0}</b> 包</span>
      <span class="ach-mini-pill">异画闪膜 <b>${profile.stats.foilHits || 0}</b> 张</span>
      <span class="ach-mini-pill">节日足迹 <b>${profile.stats.distinctFestivals || 0}</b> 个</span>
      <span class="ach-mini-pill">好运分享 <b>${profile.stats.luckShared || 0}</b> 次</span>
    </div>
    ${cluesHtml}
    ${visibleMilestoneHtml}
    <div class="ach-section-head">
      <span class="ach-section-title">${UI_ICONS.stardust}<span>已发现的隐藏成就池（${unlockedHiddenAchs.length} / ${hiddenAchs.length}）</span></span>
      <span class="ach-section-sub">未解锁的惊喜/运气/节日成就完全保密</span>
    </div>
    ${hiddenFilterHtml}
    ${hiddenBodyHtml}
  `;

  // 2.5 好运分享系统面板（每周 1 次分享「当天获得的 Buff」+ 48 小时冷却使用收到的 Buff）
  if (paneShare) {
    const weekly = getWeeklyShareStatus(profile);
    const cooldownMs = getRedeemCooldownMs(profile);
    const todayBuffs = getTodayObtainedBuffs(profile);
    const uniqueTodayBuffs = [];
    const seenBuffKeys = new Set();
    for (const item of todayBuffs) {
      if (!seenBuffKeys.has(item.buff)) {
        seenBuffKeys.add(item.buff);
        uniqueTodayBuffs.push(item);
      }
    }
    const selectedBuffKey =
      (shareDraftTarget?.buff && seenBuffKeys.has(shareDraftTarget.buff) ? shareDraftTarget.buff : null) ||
      uniqueTodayBuffs[0]?.buff ||
      '';

    const buffChoicesHtml = uniqueTodayBuffs
      .map((item) => {
        const meta = BUFF_META[item.buff];
        const active = item.buff === selectedBuffKey ? ' active' : '';
        return `<button type="button" class="share-buff-chip${active}" data-select-buff="${item.buff}">
          <span class="share-buff-icon">${getBuffIconSvg(meta.iconKey)}</span>
          <span class="share-buff-meta">
            <strong>${meta.name} ×${item.amount}</strong>
            <span>来源：${item.source}</span>
          </span>
        </button>`;
      })
      .join('');

    const lastSent = weekly.lastShared;
    const sentBuffMeta = lastSent && BUFF_META[lastSent.buff] ? BUFF_META[lastSent.buff] : BUFF_META.luck;
    const sentBoxHtml = !weekly.canShare && lastSent
      ? `<div class="share-code-box">
          <div class="share-panel-head">
            <strong>本周已分享【${sentBuffMeta.name} ×${lastSent.amount || 1}】</strong>
            <span class="share-quota-badge used">${weekly.resetLabel} 后刷新</span>
          </div>
          <div class="share-code-text">${lastSent.shareUrl || lastSent.code}</div>
          <div class="share-btn-row">
            <button type="button" class="dock-btn primary" data-copy-share="url">复制分享链接</button>
            <button type="button" class="dock-btn secondary" data-copy-share="code">复制好运口令</button>
          </div>
        </div>`
      : '';

    const inbox = profile.share?.inbox || [];
    const inboxHtml = !inbox.length
      ? `<div class="ach-mystery-empty" style="padding:18px 14px;">
          信箱暂时空空的～ 打开好友发来的好运链接，或在上方粘贴 <code>PRISM-BUFF-...</code> 口令，就能收到好友传递来的今日好运 Buff！
        </div>`
      : `<div class="share-inbox-list">${inbox
          .map((g) => {
            const bMeta = BUFF_META[g.buff] || BUFF_META.luck;
            const bDesc = BUFF_DESC_MAP[g.buff] || BUFF_DESC_MAP.luck;
            const btnLabel = cooldownMs > 0 ? `冷却中 (${formatDurationCn(cooldownMs)})` : '激活使用';
            return `<article class="share-gift-card">
              <div class="share-buff-icon" style="width:46px;height:46px;border-radius:12px;">${getBuffIconSvg(bMeta.iconKey)}</div>
              <div class="share-gift-info">
                <span class="share-gift-title">${bMeta.name} ×${g.amount || 1}</span>
                <span class="share-gift-meta">来自好友「${g.senderName}」· ${bDesc}</span>
                ${g.note ? `<span class="share-gift-note">“${g.note}”</span>` : ''}
              </div>
              <button type="button" class="dock-btn primary" data-redeem-token="${g.tokenId}" ${cooldownMs > 0 ? 'disabled' : ''}>${btnLabel}</button>
            </article>`;
          })
          .join('')}</div>`;

    paneShare.innerHTML = `
      <div class="share-layout">
        <section class="share-panel-card">
          <div class="share-panel-head">
            <h3 class="share-panel-title">${UI_ICONS.share}分享今日好运 Buff</h3>
            <span class="share-quota-badge${weekly.canShare ? '' : ' used'}">${weekly.canShare ? '本周可分享 1 / 1' : '本周已用完'}</span>
          </div>
          <p class="share-desc">每周一 00:00 刷新 1 次分享额度。可将你<b>当天获得的任意 Buff</b>（每日签到祝福、NFC 玩具奖励、成就或工坊兑换）分享一份给好友（不会扣除你自己的 Buff）。</p>
          ${
            weekly.canShare
              ? uniqueTodayBuffs.length > 0
                ? `<div class="share-buff-grid">${buffChoicesHtml}</div>
                   <input class="share-input" id="shareNoteInput" type="text" maxlength="40" placeholder="写一句给好友的欧气祝福（可选）">
                   <button type="button" class="dock-btn primary" id="createWeeklyShareBtn" data-buff-key="${selectedBuffKey}">${UI_ICONS.gift} 分享【${BUFF_META[selectedBuffKey]?.name || '今日 Buff'}】给好友</button>`
                : `<p class="share-desc">今日尚未获得新的 Buff，完成每日签到、NFC 碰一碰、解锁成就或在星尘工坊兑换道具后，即可在这里把今日 Buff 分享给好友！</p>`
              : sentBoxHtml
          }
        </section>

        <section class="share-panel-card">
          <div class="share-panel-head">
            <h3 class="share-panel-title">${UI_ICONS.gift}好友好运 Buff 收件箱</h3>
            <span class="share-quota-badge${cooldownMs > 0 ? ' used' : ''}">${cooldownMs > 0 ? `冷却剩余 ${formatDurationCn(cooldownMs)}` : '48h 冷却就绪'}</span>
          </div>
          <p class="share-desc">粘贴好友的分享链接或 <code>PRISM-BUFF-...</code> 口令收入信箱。每 <b>48 小时</b> 仅可激活使用 1 份好友分享的好运 Buff（额外附赠 +15 星尘）。</p>
          <div class="share-redeem-row">
            <input class="share-input" id="receiveShareInput" type="text" placeholder="粘贴好友分享链接或 PRISM-BUFF-... 口令">
            <button type="button" class="dock-btn secondary" id="receiveShareBtn">收入信箱</button>
          </div>
          ${inboxHtml}
        </section>
      </div>
    `;
  }

  // 3. 签语手札归档
  const history = profile.fortuneHistory || [];
  if (!history.length) {
    paneFortunes.innerHTML = `
      <div class="fortune-empty-box">
        拆开今天的第一包补充包并翻完 5 张卡牌，你的第一张鎏金命运签票就会自动收录在这里。
      </div>
    `;
  } else {
    paneFortunes.innerHTML = `
      <div class="fortune-archive-grid">
        ${history
          .map(
            (f) => `<article class="fortune-slip-item">
              <div class="fortune-head">
                <span class="fortune-seal">${f.seal || '今日吉签'}</span>
                <span class="fortune-date">${f.date || ''}</span>
              </div>
              <p class="fortune-text">${f.text}</p>
              ${f.todo ? `<p class="fortune-todo">${f.todo}</p>` : ''}
            </article>`
          )
          .join('')}
      </div>
    `;
  }

  devDebugBar.hidden = !GAME_CONFIG.debugTools;
}

function openAchModal(tab = null) {
  sound.call('click');
  if (tab) activeSanctuaryTab = tab;
  closeAllModals();
  renderAchModal();
  achModal.hidden = false;
}

achBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openAchModal();
});
supplyBadge.addEventListener('click', (e) => {
  e.stopPropagation();
  openAchModal('workshop');
});
sanctuaryTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-stab]');
  if (!btn) return;
  sound.call('click');
  activeSanctuaryTab = btn.dataset.stab;
  renderAchModal();
});
paneWorkshop.addEventListener('click', (e) => {
  const buyBtn = e.target.closest('[data-shop-id]');
  if (!buyBtn) return;
  const res = exchangeStardustItem(profile, buyBtn.dataset.shopId);
  if (!res.ok) {
    sound.call('boing');
    showPullBanner('STARDUST WORKSHOP', res.reason, { durationMs: 2400 });
    return;
  }
  sound.call('cardFlip', 'ultra', 2);
  persistProfile({ immediate: true });
  updateHud();
  renderAchModal();
  showPullBanner(
    'STARDUST CRAFTED · 工坊兑换成功',
    `已消耗 ${res.item.cost} 星尘兑换【${res.item.title}】`,
    { durationMs: 2800, tier: 'ultra' }
  );
  if (res.unlockedAchievements?.length > 0) {
    setTimeout(() => announceNewAchievements(res.unlockedAchievements), 900);
  }
});

paneMilestones.addEventListener('click', (e) => {
  const divineBtn = e.target.closest('#divineClueBtn');
  if (divineBtn) {
    const res = divineHiddenAchievementClue(profile);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('STARLIGHT ORACLE', res.message, { durationMs: 2600 });
      return;
    }
    sound.call('cardFlip', 'secret', 2);
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      res.free ? 'FREE ORACLE CLUE · 今日免费星尘占卜' : `ORACLE CLUE · 消耗 ${res.cost} 星尘`,
      `神秘线索（${res.achievement.group}）：「${res.hint}」`,
      { durationMs: 4200, tier: 'secret' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1200);
    }
    return;
  }

  const catBtn = e.target.closest('[data-ach-cat]');
  if (!catBtn) return;
  sound.call('click');
  activeAchCategory = catBtn.dataset.achCat;
  renderAchModal();
});

paneShare?.addEventListener('click', async (e) => {
  const selectBuffBtn = e.target.closest('[data-select-buff]');
  if (selectBuffBtn) {
    sound.call('click');
    shareDraftTarget = { buff: selectBuffBtn.dataset.selectBuff };
    renderAchModal();
    return;
  }

  const createBtn = e.target.closest('#createWeeklyShareBtn');
  if (createBtn) {
    const buffKey = createBtn.dataset.buffKey;
    const noteEl = $('#shareNoteInput');
    const senderName = cloudSync.getUser()?.displayName || '藏家好友';
    const res = createWeeklyLuckyShare(profile, {
      buff: buffKey,
      senderName,
      note: noteEl?.value || '',
    });
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('LUCKY SHARE', res.message, { durationMs: 2800 });
      return;
    }
    sound.call('cardFlip', 'ultra', 2);
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    renderPackResultStrip();
    const bName = BUFF_META[res.record.buff]?.name || '好运 Buff';
    showPullBanner(
      'LUCKY BUFF SHARED · 今日好运已打包',
      `已生成【${bName} ×${res.record.amount}】本周分享口令，快复制发给好友吧！`,
      { durationMs: 3200, tier: 'ultra' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1000);
    }
    return;
  }

  const copyBtn = e.target.closest('[data-copy-share]');
  if (copyBtn) {
    const mode = copyBtn.dataset.copyShare;
    const last = profile.share?.lastSharedCard;
    if (!last) return;
    const text = mode === 'url' ? last.shareUrl || last.code : last.code;
    try {
      await navigator.clipboard.writeText(text);
      sound.call('click');
      showPullBanner('COPIED · 已复制', mode === 'url' ? '好运 Buff 分享链接已复制！' : '好运 Buff 口令已复制！', { durationMs: 2400 });
    } catch {
      showPullBanner('COPY TIP', '请手动长按选中上方链接或口令复制', { durationMs: 2400 });
    }
    return;
  }

  const recvBtn = e.target.closest('#receiveShareBtn');
  if (recvBtn) {
    const inp = $('#receiveShareInput');
    const res = receiveLuckyShareToInbox(profile, inp?.value || '');
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('LUCKY SHARE', res.message, { durationMs: 2800 });
      return;
    }
    sound.call('click');
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    const bName = BUFF_META[res.item.buff]?.name || '好运 Buff';
    showPullBanner(
      'BUFF RECEIVED · 收到好友好运 Buff',
      `已将好友「${res.item.senderName}」分享的【${bName} ×${res.item.amount}】收入信箱！`,
      { durationMs: 3000, tier: 'secret' }
    );
    return;
  }

  const redeemBtn = e.target.closest('[data-redeem-token]');
  if (redeemBtn) {
    const res = redeemInboxLuckyCard(profile, redeemBtn.dataset.redeemToken);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('48H COOLDOWN', res.message, { durationMs: 2800 });
      return;
    }
    sound.call('cardFlip', 'secret', 2);
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'LUCKY BUFF ACTIVATED · 好友好运已生效',
      `成功激活【${res.buffMeta.name} ×${res.amount}】· 附赠星尘 +${res.bonusStardust}`,
      { durationMs: 3600, tier: 'secret' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1100);
    }
  }
});

galleryShareBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  openAchModal('share');
});

galleryFlipBtnEl?.addEventListener('click', () => {
  const achs = recordActivityStat(profile, 'galleryFlips', 1);
  if (achs.length > 0) {
    persistProfile();
    updateHud();
    announceNewAchievements(achs);
  }
});
closeAchModalBtn.addEventListener('click', () => {
  sound.call('click');
  achModal.hidden = true;
});
achModalBackdrop.addEventListener('click', () => {
  achModal.hidden = true;
});

/* ---------- 专属赠礼纪念信笺弹窗 ---------- */
function openGiftLetterModal() {
  const cfg = GAME_CONFIG.giftLetter;
  if (!cfg) return;
  closeAllModals();
  giftLetterKicker.textContent = cfg.kicker || 'GIFT KEEPSAKE · 专属赠礼手札';
  giftLetterTitle.textContent = cfg.title || '致打开这份礼物的你';
  giftLetterBody.innerHTML = (cfg.paragraphs || []).map((p) => `<p>${p}</p>`).join('');
  giftLetterSign.textContent = cfg.signature || '';
  giftLetterModal.hidden = false;
}

openGiftLetterBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  openGiftLetterModal();
});
closeGiftLetterBtn.addEventListener('click', () => {
  sound.call('click');
  giftLetterModal.hidden = true;
});
giftLetterBackdrop.addEventListener('click', () => {
  giftLetterModal.hidden = true;
});

function presentNfcRewardModal(reward) {
  closeAllModals();
  nfcRewardIcon.innerHTML = getBuffIconSvg(reward.iconKey || 'pack');
  nfcRewardTitle.textContent = reward.title;
  nfcRewardDesc.textContent = reward.desc;
  nfcModal.hidden = false;
  sound.call('cardFlip', 'ultra', 2);
}

function handleCloseNfcModal() {
  nfcModal.hidden = true;
  if (pendingGiftLetterAfterNfc) {
    pendingGiftLetterAfterNfc = false;
    setTimeout(() => openGiftLetterModal(), 180);
  }
}

closeNfcModalBtn.addEventListener('click', () => {
  sound.call('click');
  handleCloseNfcModal();
});
nfcModalBackdrop.addEventListener('click', () => {
  handleCloseNfcModal();
});

// 本地开发调试快捷按钮（生产构建自动隐藏）
if (GAME_CONFIG.debugTools) {
  devSimNfcBtn?.addEventListener('click', () => {
    profile.daily.lastNfcDate = null;
    const ev = settleDailyAndNfc(profile, { isNfc: true });
    pendingGiftLetterAfterNfc = Boolean(ev.shouldOpenGiftLetter);
    persistProfile();
    updateHud();
    if (ev.nfcReward) presentNfcRewardModal(ev.nfcReward);
  });
  devAddTicketsBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.tickets = Math.min(GAME_CONFIG.tickets.maxStock, profile.tickets + 3);
    profile.updatedAt = Date.now();
    persistProfile();
    updateHud();
    renderAchModal();
  });
  devAddDustBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.stardust = (profile.stardust || 0) + 150;
    profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + 150;
    profile.updatedAt = Date.now();
    persistProfile();
    updateHud();
    renderAchModal();
  });
  devForceGodBtn?.addEventListener('click', () => {
    sound.call('click');
    achModal.hidden = true;
    devForceGodOnce = true;
    if (stageState === 'idle' || stageState === 'enter') {
      rerollUnopenedStagePack();
      playGodArmEffect();
    }
    updateHud();
  });
  devSimShareBtn?.addEventListener('click', () => {
    sound.call('click');
    const pool = ['luck', 'regret', 'selector', 'god'];
    const pickBuff = pool[Math.floor(Math.random() * pool.length)];
    const mockCode = encodeLuckyShareCode({
      tokenId: `BUFF${Date.now().toString(36).slice(-5).toUpperCase()}`,
      buff: pickBuff,
      amount: 1,
      source: '好友每日开运祝福',
      senderName: '测试好友·芙莉莲',
      note: `把今天领到的【${BUFF_META[pickBuff].name}】分你一份，48 小时冷却就绪即可激活！`,
      createdAt: Date.now(),
    });
    receiveLuckyShareToInbox(profile, mockCode);
    persistProfile();
    updateHud();
    activeSanctuaryTab = 'share';
    renderAchModal();
  });
  devSimFestBtn?.addEventListener('click', () => {
    sound.call('click');
    const fests = [
      { key: 'spring_festival', category: 'spring', name: '春节（模拟）' },
      { key: 'valentine', category: 'love', name: '情人节（模拟）' },
      { key: 'mid_autumn', category: 'moon', name: '中秋节（模拟）' },
      { key: 'christmas', category: 'winter', name: '圣诞节（模拟）' },
    ];
    const curKey = window.__PRISM_DEBUG_FESTIVAL?.key;
    const nextIdx = (fests.findIndex((f) => f.key === curKey) + 1) % fests.length;
    window.__PRISM_DEBUG_FESTIVAL = fests[nextIdx];
    renderAchModal();
    showPullBanner(
      'DEV FESTIVAL MODE · 节日模拟已开启',
      `当前模拟节日：${fests[nextIdx].name} · 现在去拆一包即可触发节日隐藏成就！`,
      { durationMs: 3200, tier: 'ultra' }
    );
  });
  devResetShareBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.share.lastSharedWeek = null;
    profile.share.lastRedeemedAt = 0;
    persistProfile();
    updateHud();
    renderAchModal();
    showPullBanner('DEV RESET', '已重置本周分享额度与 48 小时领取冷却', { durationMs: 2200 });
  });
}

/* ---------- 后悔卡一键回退重抽 ---------- */
regretBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!canRegretCurrentSpread || !lastPrePullSnapshot) return;
  const ok = consumeRegretAndRollback(profile, lastPrePullSnapshot);
  if (!ok) return;

  canRegretCurrentSpread = false;
  lastPrePullSnapshot = null;
  pendingFortune = null;
  persistProfile({ immediate: true });

  sound.call('click');
  clearStageCards();
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  enterFreshPack();
  showPullBanner('TIME REWIND · 后悔重抽', '已使用后悔卡撤销本包 · 免费换上全新卡包！', {
    durationMs: 2800,
    tier: 'secret',
  });
});

function syncPackGodVisual() {
  const isGod = Boolean(currentPackRoll?.isGodPack);
  packRenderer.applyTheme(currentTheme, isGod, coverEmblemImg, activePack.brand);
  packRenderer.setGodAura(isGod && (stageState === 'enter' || stageState === 'idle'));
  if (!prefersReducedMotion) {
    vfxRenderer.preloadConfettiPool(isGod);
  }
}

/* ---------- 新卡包入场与撕包流程 ---------- */
function enterFreshPack() {
  stageState = 'enter';
  clearStageCards();
  pullBanner.hidden = true;
  isTearing = false;
  isWincing = false;
  isTugging = false;
  canRegretCurrentSpread = false;

  if ((profile.buffs.luck || 0) <= 0) armedLuckBuff = false;
  if ((profile.buffs.god || 0) <= 0) armedGodBuff = false;

  const packThemes = activePack.themes;
  const candidates = packThemes.length > 1 ? packThemes.filter((t) => t !== currentTheme) : packThemes;
  currentTheme = candidates[Math.floor(rand(0, candidates.length))];

  const packState = getActivePackState();
  currentPackRoll = generatePackRoll(activePack, packState, {
    forceGod: armedGodBuff || devForceGodOnce,
    luckBoost: armedLuckBuff,
    wishCardId: profile.wishes?.[activePack.id] || null,
  });
  preloadPackAssets(currentPackRoll.entries);

  const tearData = generateTearLineData();
  tearVertices = tearData.vertices;
  curlTightness = tearData.curlTightness;

  packRenderer.resetTearVisuals();
  syncPackGodVisual();

  gestureHint.textContent = '按住封口横向拖动撕开 · 可先摇包透视稀有度';
  gestureHint.classList.remove('hidden');
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  packA11yBtn.disabled = false;
  updateHud();

  lightJetRenderer.init(vw, vh, packWidth, packHeight);
  if (!prefersReducedMotion) {
    sound.call('packArrive');
  }

  packFall = null;
  stripFlight = null;
  dragSession = null;
  orbitStartedAt = 0;
  tearState.prevP = 0;
  tearState.dir = 1;

  for (const s of [tearState.p, tearState.zAngle, tearState.xAngle, squeezeSpring, jetGlowSpring, ...Object.values(packPose)]) {
    s.x = s.to = s.v = 0;
  }
  for (const s of Object.values(packPose)) s.configure(0.7, 0.28);

  if (!prefersReducedMotion) {
    packPose.x.x = vw * 0.62;
    packPose.y.x = -50;
    packPose.ry.x = -200;
    packPose.rz.x = 16;
  }

  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => {
    stageState = 'idle';
  }, prefersReducedMotion ? 0 : 900);
}

function activateTearingFeedback() {
  gestureHint.classList.add('hidden');
  buffBar.hidden = true;
  shakeBtn.hidden = true;
  companionWhisper.hidden = true;
  packRenderer.setPeekAura(null, false);
  packRenderer.setGodAura(false);
  if (!isWincing) sound.call('ouch');
  isTugging = false;
  isTearing = true;
  isWincing = true;
}

function autoCompleteTear(responseSec) {
  tearState.p.configure(responseSec);
  tearState.p.to = 1;
  tearState.zAngle.to = rand(14, 30);
  tearState.xAngle.to = -rand(20, 44);
}

function triggerPackBurst() {
  if (dragSession && stageEl.hasPointerCapture?.(dragSession.id)) {
    try {
      stageEl.releasePointerCapture(dragSession.id);
    } catch {}
  }
  stageState = 'open';
  openedAtSec = clockSec;
  dragSession = null;
  shakeBtn.hidden = true;
  buffBar.hidden = true;
  companionWhisper.hidden = true;
  packRenderer.setPeekAura(null, false);
  packRenderer.setGodAura(false);

  // 保存拆包前快照，供后悔卡一键回退重抽
  const usingGodBuff = armedGodBuff && (profile.buffs.god || 0) > 0;
  const usingDevFree = devForceGodOnce && !usingGodBuff;
  const ticketCost = usingGodBuff || usingDevFree ? 0 : 1;
  lastPrePullSnapshot = createPrePullSnapshot(profile, activePack.id, ticketCost);
  canRegretCurrentSpread = true;

  const burstRes = settlePackBurst(profile, activePack, currentPackRoll, {
    freeReroll: usingDevFree,
    consumeLuck: armedLuckBuff,
    consumeGod: usingGodBuff,
  });

  armedLuckBuff = false;
  armedGodBuff = false;
  devForceGodOnce = false;
  pendingFortune = burstRes.firstPullFortune;

  persistProfile();
  updateHud();

  tearState.p.x = tearState.p.to = 1;
  packRenderer.updateTearGeometry(1, tearState.dir, tearVertices);
  packA11yBtn.disabled = true;

  if (currentPackRoll.isGodPack) {
    const hasLive = currentPackRoll.topRarity === 'live';
    showPullBanner(
      hasLive ? '✧ GOD PACK · LIVE RARE INSIDE ✧' : 'GOD PACK TRIGGERED',
      hasLive ? '欧皇全闪包降临 · 含极光动态神迹卡' : '欧皇全闪包降临 · 5 张全高罕悬念卡',
      { durationMs: 3600, tier: hasLive ? 'live' : 'god' }
    );
  } else if (currentPackRoll.triggeredHardPity) {
    showPullBanner('✧ HARD PITY GUARANTEED ✧', '大保底触发 · 本包必出系列最高阶神迹卡！', {
      durationMs: 3200,
      tier: 'live',
    });
  } else if (currentPackRoll.triggeredSoftPity) {
    showPullBanner('★ SOFT PITY GUARANTEED ★', '小保底触发 · 本包必出超稀有金卡及以上！', {
      durationMs: 2800,
      tier: 'ultra',
    });
  } else if (burstRes.unlockedAchievements.length > 0) {
    announceNewAchievements(burstRes.unlockedAchievements);
  }

  liveStatus.textContent = `${activeIp.name} ${currentTheme.name} 卡包已拆开，点击发光卡背揭晓典藏卡牌。`;
  packPose.rx.configure(0.3);
  packPose.ry.configure(0.3);
  packPose.rx.to = 0;
  packPose.ry.to = 0;

  if (prefersReducedMotion) {
    packRenderer.visible = false;
    packRenderer.backContainer.visible = false;
    packRenderer.frontContainer.visible = false;
    lightJetRenderer.clear();
  } else {
    stripFlight = {
      x: 0,
      y: 0,
      vx: tearState.dir * 245,
      vy: -1880,
      rz: tearState.zAngle.x,
      vrz: 520,
      rx: tearState.xAngle.x,
      vrx: -320,
    };
    packPose.y.v += 320;
    packPose.rz.v -= tearState.dir * 40;
    vfxRenderer.launchConfetti(vw, tearVertices);

    const [mx, my] = stageToScreen(packPose.x.x, packPose.y.x - packHeight * 0.34, 20, vw, vh);
    const isLiveRoll = currentPackRoll.topRarity === 'live';
    vfxRenderer.pushShockRing({
      x: mx,
      y: my,
      r0: packWidth * 0.22,
      r1: packWidth * 1.35,
      age: 0,
      life: 0.46,
      color: isLiveRoll ? '#00f5d4' : currentPackRoll.isGodPack ? '#ffd454' : '#5ce6ff',
      width: 4.2,
    });
    vfxRenderer.pushShockRing({
      x: mx,
      y: my,
      r0: packWidth * 0.18,
      r1: packWidth * 1.65,
      age: -0.05,
      life: 0.52,
      color: '#ff66dc',
      width: 2.8,
    });
    vfxRenderer.emitScreenSparks(mx, my, {
      count: isCoarsePointer ? 24 : 42,
      colors: ['#00f5d4', '#ffd454', '#ffffff', '#5ce6ff', '#ff66dc', '#4fd9a0'],
      speedMin: 180,
      speedMax: 620,
      gravity: 540,
      lifeMin: 0.36,
      lifeMax: 0.78,
      scaleMin: 0.75,
      scaleMax: 1.5,
    });
    backdropRenderer.triggerImpact(
      isLiveRoll ? 'live' : currentPackRoll.isGodPack ? 'secret' : 'ultra',
      prefersReducedMotion
    );
  }

  spawnPackCards();
  sound.call('setRip', 0);
  sound.call('burst', currentPackRoll.isGodPack);
  if (prefersReducedMotion) {
    for (const c of cards) sound.call('cardLand', c.slot);
  }
}

/* ---------- 指针、控向撕包、横扫连翻与键盘事件 ---------- */
shakeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  shakePackPeek();
});

flipAllBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  const pending = cards
    .filter((c) => !c.revealed)
    .sort((a, b) => RARITY_META[a.def.rarity].rank - RARITY_META[b.def.rarity].rank);
  pending.forEach((c, idx) => {
    setTimeout(() => {
      if (cards.includes(c) && !c.revealed) flipCard(c);
    }, idx * 145);
  });
});

againBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  fortuneToast.hidden = true;
  clearStageCards();
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  enterFreshPack();
  if (!canOpenCurrentPack()) {
    nudgeNoTicketsFeedback();
  }
  if (openedByKeyboard) packA11yBtn.focus();
});

packA11yBtn.addEventListener('click', (e) => {
  if (stageState !== 'idle' && stageState !== 'enter') return;
  if (!canOpenCurrentPack()) {
    nudgeNoTicketsFeedback();
    return;
  }
  if (stageState === 'enter') {
    clearTimeout(enterTimer);
    stageState = 'idle';
  }
  openedByKeyboard = e.detail === 0;
  if (!tearState.p.to) tearState.dir = Math.random() < 0.5 ? -1 : 1;
  activateTearingFeedback();
  autoCompleteTear(tearState.p.to ? 0.18 : 0.52);
});

let stagePointerDownPos = null;

stageEl.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || isAnyModalOpen() || appView !== 'pack') return;
  openedByKeyboard = false;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.prevX = e.clientX;
  pointer.inside = true;
  pointer.down = true;
  pointer.isTouch = e.pointerType !== 'mouse';
  pointer.tapped = true;
  stagePointerDownPos = { x: e.clientX, y: e.clientY };

  if (zoomedCard) {
    sound.call('click');
    zoomedCard = null;
    return;
  }

  if ((stageState === 'enter' || stageState === 'idle') && !dragSession && isPointOnPack(e.clientX, e.clientY)) {
    if (!canOpenCurrentPack()) {
      nudgeNoTicketsFeedback();
      return;
    }
    if (stageState === 'enter') {
      clearTimeout(enterTimer);
      stageState = 'idle';
      squeezeSpring.v -= 6;
      for (const s of Object.values(packPose)) s.configure(0.28, 0.25);
    }
    try {
      stageEl.setPointerCapture(e.pointerId);
    } catch {}
    sound.call('grab');
    dragSession = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      p0: tearState.p.to,
      moved: false,
      dy: 0,
      steer: 0,
    };
  }
});

function endDrag(e) {
  if (!dragSession || (e && e.pointerId !== undefined && e.pointerId !== dragSession.id)) return;
  didDragMove = dragSession.moved;
  dragSession = null;

  if (!didDragMove) {
    if (stageState === 'idle' && canOpenCurrentPack()) {
      if (!tearState.p.to) tearState.dir = Math.random() < 0.5 ? -1 : 1;
      activateTearingFeedback();
      autoCompleteTear(tearState.p.to ? 0.18 : 0.52);
    }
    return;
  }

  if (stageState !== 'idle') return;
  if (tearState.p.to > 0.54) {
    autoCompleteTear(0.18);
    return;
  }
  sound.call(isWincing ? 'relief' : 'boing');
  isTearing = false;
  isWincing = false;
  isTugging = false;
  renderBuffQuickBar();
  syncCompanionWhisper();
  tearState.zAngle.to = 3 + tearState.p.to * 10;
  tearState.xAngle.to = -tearState.p.to * 14;
}

stageEl.addEventListener('pointerup', (e) => {
  pointer.down = false;
  if (dragSession) {
    endDrag(e);
    stagePointerDownPos = null;
    return;
  }

  if (stageState === 'spread' && !isAnyModalOpen() && stagePointerDownPos) {
    const moveDist = Math.hypot(e.clientX - stagePointerDownPos.x, e.clientY - stagePointerDownPos.y);
    if (moveDist < 14) {
      const hit = hitTestHoveredCard(e.clientX, e.clientY);
      if (hit && hit.phase === 'fanned') {
        if (!hit.revealed) {
          flipCard(hit);
        } else if (clockSec - hit.flippedAt >= 0.24) {
          sound.call('click');
          zoomedCard = zoomedCard === hit ? null : hit;
        }
      }
    }
  }
  stagePointerDownPos = null;
});

for (const evt of ['pointercancel', 'lostpointercapture']) {
  stageEl.addEventListener(evt, (e) => {
    pointer.down = false;
    endDrag(e);
  });
}

window.addEventListener('pointermove', (e) => {
  const vx = Math.abs(e.clientX - pointer.prevX);
  pointer.prevX = e.clientX;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.inside = true;
  pointer.isTouch = e.pointerType !== 'mouse';

  if (dragSession && e.pointerId === dragSession.id && stageState === 'idle') {
    if (e.pointerType === 'mouse' && !e.buttons) {
      endDrag(e);
      return;
    }

    const dx = e.clientX - dragSession.x0;
    let dy = e.clientY - dragSession.y0;

    if (!dragSession.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      dragSession.moved = true;
      tearState.p.configure(0.1);
      isTugging = true;
    }

    if (tearState.p.to === 0) {
      dragSession.dy = dy;
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 0.5) return;
      tearState.dir = dx < 0 ? -1 : 1;
      dragSession.y0 = e.clientY;
      dy = 0;
    }

    activateTearingFeedback();
    const deltaP = (dragSession.p0 ? Math.abs(dx) : dx * tearState.dir) / (packWidth * 0.85);
    tearState.p.to = clamp(dragSession.p0 + deltaP, tearState.p.to, 1);
    tearState.zAngle.to = 6 + tearState.p.to * 14 + clamp(-dy * 0.16, -6, 22);
    tearState.xAngle.to = -(8 + tearState.p.to * 22) - clamp(-dy * 0.2, 0, 24);

    const targetSteer = clamp(dy / Math.max(60, Math.abs(dx)), -0.7, 0.7) * (packWidth / packHeight);
    dragSession.steer += (targetSteer - dragSession.steer) * 0.3;
    steerRemainingTear(tearVertices, dragSession.steer, tearState.p.x, tearState.dir);
    return;
  }

  if (appView !== 'pack') return;

  if (stageState === 'idle' && !dragSession && tearState.p.to === 0 && !isAnyModalOpen() && canOpenCurrentPack()) {
    if (vx > 34) {
      pointerShakeEnergy += vx;
      if (pointerShakeEnergy > 290) {
        pointerShakeEnergy = 0;
        shakePackPeek();
      }
    }
  }

  if (stageState === 'spread' && pointer.down && !zoomedCard && !isAnyModalOpen()) {
    const hit = hitTestHoveredCard();
    if (hit && hit.phase === 'fanned' && !hit.revealed) {
      flipCard(hit);
    }
  }
});

document.documentElement.addEventListener('pointerleave', () => {
  pointer.inside = false;
  pointer.down = false;
});

window.addEventListener('blur', (e) => {
  endDrag(e);
  pointer.inside = false;
  pointer.down = false;
});

window.addEventListener('resize', () => {
  if (!window.innerWidth || !window.innerHeight) return;
  measureStage();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isAnyModalOpen()) {
    closeAllModals();
    return;
  }

  if (appView === 'gallery') {
    galleryStudio?.handleKeyDown(e);
    return;
  }

  if (e.key === 'Escape' && zoomedCard) {
    zoomedCard = null;
    return;
  }

  if (stageState === 'spread' && !isAnyModalOpen()) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = e.key === 'ArrowLeft' ? -1 : 1;
      kbFocusedSlot = kbFocusedSlot < 0 ? (step > 0 ? 0 : cards.length - 1) : clamp(kbFocusedSlot + step, 0, cards.length - 1);
      e.preventDefault();
    } else if ((e.key === 'Enter' || e.key === ' ') && kbFocusedSlot >= 0) {
      const target = cards.find((c) => c.slot === kbFocusedSlot);
      if (target && target.phase === 'fanned') {
        if (!target.revealed) flipCard(target);
        else {
          sound.call('click');
          zoomedCard = zoomedCard === target ? null : target;
        }
        e.preventDefault();
      }
    }
  }
});

/* ---------- 60fps+ 主物理与 PixiJS 渲染循环 ---------- */
function tick() {
  const nowMs = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;
  clockSec += dt;

  if (appView === 'gallery') {
    backdropRenderer.update(dt, clockSec);
    galleryStudio.update(dt, clockSec, backdropRenderer.dayMix);
    return;
  }

  pointerShakeEnergy *= Math.exp(-dt * 4.5);

  const motionScale = prefersReducedMotion ? 0 : 1;
  const verticalTug =
    motionScale && dragSession?.moved && !tearState.p.to
      ? Math.sign(dragSession.dy) * 170 * (1 - 1 / (1 + Math.abs(dragSession.dy) / 170))
      : 0;

  squeezeSpring.to = verticalTug ? -Math.abs(verticalTug) / 90 : isTearing && stageState === 'idle' ? motionScale : 0;

  if (stageState === 'enter' || stageState === 'idle') {
    const dragDamp = dragSession?.moved ? 0.25 : 1;
    const tiltFactor = dragDamp * (prefersReducedMotion ? 0.5 : 1);
    const nx = pointer.inside ? clamp((pointer.x / vw) * 2 - 1, -1, 1) : 0;
    const ny = pointer.inside ? clamp((pointer.y / vh) * 2 - 1, -1, 1) : 0;

    packPose.y.to = Math.sin(clockSec * 1.4) * 7 * motionScale + verticalTug;
    packPose.ry.to = nx * 22 * tiltFactor;
    packPose.rx.to = -ny * 16 * tiltFactor - squeezeSpring.x * 6;
    packPose.rz.to = Math.sin(clockSec * 0.9) * 1.6 * motionScale - (isTearing && tearState.p.x > 0 ? tearState.dir * tearState.p.x * 3 : 0);

    if (stageState === 'idle' && !dragSession && tearState.p.to < 1 && motionScale && clockSec > nextIdleNudgeSec) {
      packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * 68;
      if (tearState.p.to > 0) tearState.zAngle.v += 115;
      nextIdleNudgeSec = clockSec + rand(4.2, 7.0);
    }
  }

  const allSprings = [
    ...Object.values(packPose),
    tearState.p,
    tearState.zAngle,
    tearState.xAngle,
    squeezeSpring,
    jetGlowSpring,
    ...lightJetRenderer.getSprings(),
    ...cards.flatMap((c) => [...Object.values(c.pose), c.flip]),
  ];
  const substeps = Math.max(1, Math.ceil(dt * 240));
  const subDt = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const sp of allSprings) sp.step(subDt);
  }

  const [stageShakeX, stageShakeY] = backdropRenderer.update(dt, clockSec);

  if (stageState === 'idle' && tearState.p.x > 0) {
    const p = Math.min(1, tearState.p.x);
    const dp = p - tearState.prevP;
    tearState.prevP = p;

    sound.call('setRip', dp > 0 ? Math.pow(dp / Math.max(dt, 0.004) / 4, 0.6) : 0);

    if (dp > 0 && motionScale) {
      packPose.rz.v += rand(-1, 1) * Math.min(dp, 0.02) * 880;
      packPose.y.v += dp * 410;
      tearState.zAngle.v += dp * 290;
      squeezeSpring.v += dp * 19;
      lightJetRenderer.boostActive(dp * 6);

      sparkCarry += dp * 46;
      const emitCount = Math.min(6, Math.floor(sparkCarry));
      if (emitCount > 0) {
        sparkCarry -= emitCount;
        const tipX = tearState.dir > 0 ? p * 100 : 100 - p * 100;
        const tipY = tearYAt(tearVertices, tipX);
        const [wx, wy, wz] = packLocalToStage(tipX, tipY, 8);
        const [sx, sy] = stageToScreen(wx, wy, wz, vw, vh);
        vfxRenderer.emitScreenSparks(sx, sy, {
          count: emitCount,
          colors: ['#ffffff', '#dce8ff', '#ffd454', '#00f5d4', '#ff66dc'],
          speedMin: 70,
          speedMax: 250,
          gravity: 640,
          lifeMin: 0.18,
          lifeMax: 0.42,
          scaleMin: 0.45,
          scaleMax: 0.95,
        });
      }
    }

    if (dp > 0 || Math.abs(tearState.p.v) > 0.001) {
      packRenderer.updateTearGeometry(p, tearState.dir, tearVertices);
    }

    if (p > 0.985 && tearState.p.to >= 1) {
      triggerPackBurst();
    }
  }

  if (stripFlight) {
    stripFlight.vy += 2600 * dt;
    stripFlight.x += stripFlight.vx * dt;
    stripFlight.y += stripFlight.vy * dt;
    stripFlight.rz += stripFlight.vrz * dt;
    stripFlight.rx += stripFlight.vrx * dt;
    if (clockSec - openedAtSec > 1.6) {
      stripFlight = null;
      packRenderer.flapContainer.visible = false;
    }
  }

  if (stageState === 'open' && !packFall && !prefersReducedMotion && clockSec - openedAtSec > 0.02) {
    packFall = { y: 0, v: (1500 * packHeight) / 420 };
  }
  if (packFall && packFall.y < vh + packHeight * 0.5) {
    packFall.v += 2800 * dt;
    packFall.y += packFall.v * dt;
    packPose.rz.to = tearState.dir * 9;
  }

  if (!packFall) {
    jetAnchorFrozen = { y: packPose.y.x, rx: packPose.rx.x, ry: packPose.ry.x, rz: packPose.rz.x, sq: squeezeSpring.x };
  } else if (Math.abs(jetAnchorFrozen.rz) + Math.abs(jetAnchorFrozen.rx) + Math.abs(jetAnchorFrozen.sq) > 0.01) {
    const decay = Math.exp(-dt / 0.05);
    jetAnchorFrozen.rz *= decay;
    jetAnchorFrozen.rx *= decay;
    jetAnchorFrozen.ry *= decay;
    jetAnchorFrozen.sq *= decay;
  }

  jetGlowSpring.to =
    (stageState === 'idle' && tearState.p.x > 0) ||
    ((stageState === 'open' || stageState === 'spread') && !prefersReducedMotion && !lightJetRenderer.jetDrained)
      ? 1
      : 0;
  lightJetRenderer.step({
    dt,
    clockSec,
    stageState,
    openedAtSec,
    tearState,
    jetAnchorFrozen,
    packPoseX: packPose.x.x,
    opacity: jetGlowSpring.x,
    stageShakeX,
    stageShakeY,
  });

  packRenderer.updateFrame({
    dt,
    clockSec,
    stageState,
    packPose,
    squeeze: squeezeSpring.x,
    packFall,
    tearState,
    tearVertices,
    curlTightness,
    stripFlight,
    dragSession,
    prefersReducedMotion,
    dayMix: backdropRenderer.dayMix,
    stageShakeX,
    stageShakeY,
  });

  if (stageState === 'open' && !orbitStartedAt && prefersReducedMotion) {
    orbitStartedAt = clockSec;
  }
  if (stageState === 'open' && !orbitStartedAt && !prefersReducedMotion && cards.length && cards.every((c) => c.phase === 'ejected')) {
    const mouthY = packPose.y.x + (packFall ? packFall.y : 0) + packHeight * (Math.max(...tearVertices.map((q) => q[1])) / 100 - 0.5);
    const cardHApprox = baseCardWidth / CARD_ASPECT;
    if (cards.every((c) => c.pose.y.x + cardHApprox * 0.34 < mouthY)) {
      beginCardOrbit();
    }
  }

  for (const c of cards) {
    if (c.phase === 'orbit') stepCardOrbit(c);
  }

  const hoveredTarget = !isAnyModalOpen() && (pointer.inside || pointer.tapped) ? hitTestHoveredCard() : null;
  const isPortraitLayout = vh > vw * 1.15;
  pointer.tapped = false;

  if (isAnyModalOpen()) {
    stageEl.style.cursor = 'default';
  } else if (dragSession || isTearing || isTugging) {
    stageEl.style.cursor = 'grabbing';
  } else if (zoomedCard || hoveredTarget) {
    stageEl.style.cursor = 'pointer';
  } else if ((stageState === 'enter' || stageState === 'idle') && isPointOnPack(pointer.x, pointer.y)) {
    stageEl.style.cursor = canOpenCurrentPack() ? 'grab' : 'not-allowed';
  } else {
    stageEl.style.cursor = 'default';
  }

  for (const c of cards) {
    const p = c.pose;
    const sinceOpen = clockSec - openedAtSec;

    if (c.phase === 'inside' && !prefersReducedMotion && sinceOpen > c.idx * 0.022) {
      c.phase = 'ejected';
      p.s.to = 1;
      p.y.k = 0;
      p.y.c = 1.2;
      p.y.v = (-rand(1260, 1450) * packHeight) / 420;
    }

    if (c.phase === 'fanned') {
      const isZoomed = zoomedCard === c;
      if (c === hoveredTarget) {
        c.touchHoldUntil = clockSec + (pointer.isTouch ? 1.1 : 0);
      }
      const isKbFocused = kbFocusedSlot === c.slot;
      const active = isZoomed || c === hoveredTarget || clockSec < c.touchHoldUntil || isKbFocused;
      c.hovered = active;

      if (isKbFocused && c !== hoveredTarget) {
        c.hx = 0.5 + Math.sin(clockSec * 1.7) * 0.22 * motionScale;
        c.hy = 0.5 + Math.cos(clockSec * 1.3) * 0.16 * motionScale;
      }

      if (active !== c.wasHovered) {
        c.wasHovered = active;
        if (active) {
          if (!c.revealed && RARITY_META[c.def.rarity].rank >= 2) {
            sound.call('cardTease', c.def.rarity, c.slot);
          } else {
            sound.call('cardHover', c.slot);
          }
        }
      }

      const f = c.fan;
      const idleWave = clockSec * 0.8 + c.idx * 1.9;
      const suspenseTremor =
        !c.revealed && active && motionScale && RARITY_META[c.def.rarity].rank >= 3
          ? Math.sin(clockSec * 44) * (RARITY_META[c.def.rarity].rank - 1.5) * 0.55
          : 0;

      if (isZoomed) {
        p.x.to = 0;
        p.y.to = -vh * 0.04;
        p.z.to = 250;
        p.rz.to = 0;
        p.s.to = computeZoomScale();
        p.rx.to = (0.5 - c.hy) * 32;
        p.ry.to = (c.hx - 0.5) * 36;
      } else if (zoomedCard) {
        p.x.to = f.x * 1.06;
        p.y.to = f.y + 18;
        p.z.to = f.z - 80;
        p.rz.to = f.rz;
        p.s.to = f.s * 0.92;
        p.rx.to = 0;
        p.ry.to = 0;
      } else {
        const tiltSign = c.revealed ? 1 : -1;
        const hoverPersp = PERSPECTIVE / Math.max(200, PERSPECTIVE - (f.z + 115));
        const maxHoverX = Math.max(0, (vw * 0.5 - 12) / hoverPersp - baseCardWidth * f.s * 0.52);
        const revRank = c.revealed ? (RARITY_META[c.def.rarity]?.rank || 1) : 1;
        const rarityLiftY = revRank >= 6 ? -24 : revRank >= 5 ? -17 : revRank >= 4 ? -11 : 0;
        const rarityBoostZ = revRank >= 6 ? 56 : revRank >= 5 ? 38 : revRank >= 4 ? 22 : 0;
        const rarityScaleMul = revRank >= 6 ? 1.13 : revRank >= 5 ? 1.09 : revRank >= 4 ? 1.05 : 1.0;
        p.x.to = active ? clamp(f.x, -maxHoverX, maxHoverX) : f.x;
        p.s.to = f.s * rarityScaleMul;
        p.y.to = f.y + rarityLiftY + (active ? -18 : Math.sin(idleWave * 1.2) * 5 * motionScale);
        p.z.to = f.z + rarityBoostZ + (active ? 115 : 0);
        p.rz.to = (active ? f.rz * 0.3 : f.rz) + suspenseTremor;
        p.rx.to = active ? (0.5 - c.hy) * 32 : Math.cos(idleWave * 0.9) * 4 * motionScale;
        p.ry.to = active ? (c.hx - 0.5) * 36 * tiltSign : Math.sin(idleWave) * 8 * motionScale;
      }
    }

    const isFree = c.phase === 'fanned' || c.phase === 'orbit';
    const rx = isFree ? p.rx.x - clamp(p.y.v * 0.006, -8, 8) : packPose.rx.x;
    const tiltRy = isFree ? p.ry.x + clamp(p.x.v * 0.008, -12, 12) : packPose.ry.x;

    if (isFree) {
      c.elevated = zoomedCard === c || (!zoomedCard && (c.hovered || (c.elevated && p.z.x > c.fan.z + 30)));
    }

    c.view.updateTransform({
      x: p.x.x,
      y: p.y.x,
      z: p.z.x,
      rx,
      ry: tiltRy,
      rz: p.rz.x,
      scale: p.s.x,
      flipDeg: c.flip.x,
      settled: c.settled,
      revealed: c.revealed,
      hovered: c.hovered,
      clockSec,
      stageShakeX,
      stageShakeY,
    });
  }

  if (cards.length) {
    const sorted = [...cards].sort((a, b) => {
      const pa = zoomedCard === a ? 10000 : a.elevated ? 5000 + a.pose.z.x : a.phase === 'orbit' || isPortraitLayout ? a.pose.z.x : -a.idx * 10;
      const pb = zoomedCard === b ? 10000 : b.elevated ? 5000 + b.pose.z.x : b.phase === 'orbit' || isPortraitLayout ? b.pose.z.x : -b.idx * 10;
      return pa - pb;
    });
    for (let i = 0; i < sorted.length; i++) {
      cardsContainer.setChildIndex(sorted[i].view.container, i);
    }
  }

  if (stageState === 'open' && orbitStartedAt && clockSec > orbitStartedAt + (prefersReducedMotion ? 0.1 : ORBIT_DURATION + 0.22)) {
    stageState = 'spread';
    updateDockButtons();
    if (openedByKeyboard) (flipAllBtn.hidden ? againBtn : flipAllBtn).focus();
  }

  // 翻卡阶段为每一张已翻开的高等级卡（Rare 及以上，或带异画闪膜）独立驱动 3D 卡框外缘迷雾光粒子
  const auraCards = [];
  if ((stageState === 'spread' || stageState === 'open') && cards.length) {
    const cardHBase = baseCardWidth / CARD_ASPECT;
    for (const c of cards) {
      if (!c.revealed || c.phase !== 'fanned') continue;
      const rk = RARITY_META[c.def.rarity]?.rank || 1;
      const effRank = c.foilVariant ? Math.max(rk, 3) : rk;
      if (effRank < 2) continue;
      const p = c.pose;
      const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
      auraCards.push({
        sx,
        sy,
        w: baseCardWidth * p.s.x * persp,
        h: cardHBase * p.s.x * persp,
        rz: p.rz.x,
        rarity: c.def.rarity,
        rank: effRank,
      });
    }
  }

  vfxRenderer.step({
    dt,
    vw,
    vh,
    packH: packHeight,
    tearVertices,
    packLocalToStage,
    clockSec,
    auraCards,
  });
}

/* ---------- 启动应用：恢复云会话 + 每日补给/NFC 结算 + WebGL 舞台初始化 ---------- */
async function bootstrap() {
  // 1. 恢复云端会话（若有本地 Token 则拉取并合并云端存档，否则读取游客存档）
  const restored = await cloudSync.restoreSession();
  profile = restored.profile;
  activePack = getPackById(nfcEntryInfo.packParam || profile.activePackId);
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;

  // 2. 结算今日签到、自动补给（可累积至 20 包）与每日首次 NFC 碰一碰随机好礼
  const dailyEvents = settleDailyAndNfc(profile, { isNfc: nfcEntryInfo.isNfc });
  persistProfile({ immediate: Boolean(restored.user) });

  syncActivePackChrome();

  const fontWait =
    document.fonts?.ready
      ? Promise.race([
          Promise.all([
            document.fonts.load('700 48px "Cinzel Decorative"').catch(() => {}),
            document.fonts.load('700 32px "Cinzel"').catch(() => {}),
            document.fonts.load('600 18px "JetBrains Mono"').catch(() => {}),
            document.fonts.ready,
          ]),
          new Promise((r) => setTimeout(r, 850)),
        ])
      : Promise.resolve();

  const appInstance = new Application();
  const [emblem] = await Promise.all([
    loadImage(activePack.brand.coverEmblem).catch(() => null),
    fontWait,
    appInstance.init({
      preference: 'webgl',
      antialias: true,
      autoDensity: true,
      resolution: Math.min(isCoarsePointer ? 1.5 : 2, window.devicePixelRatio || 1),
      backgroundColor: 0x070b09,
      width: window.innerWidth,
      height: window.innerHeight,
      powerPreference: 'high-performance',
    }),
  ]);

  app = appInstance;
  coverEmblemImg = emblem;
  pixiMount.appendChild(app.canvas);

  backdropRenderer = new StageBackdropRenderer();
  packSceneLayer = new Container();
  packRenderer = new FoilPackRenderer(isCoarsePointer);
  lightJetRenderer = new LightJetRenderer(isCoarsePointer, prefersReducedMotion);
  vfxRenderer = new VfxRenderer(isCoarsePointer, prefersReducedMotion);
  cardsContainer = new Container();

  galleryStudio = new GalleryStudioController({
    rootEl: galleryViewEl,
    isCoarsePointer,
    prefersReducedMotion,
    sound,
    getActivePack: () => activePack,
    getBinderState: () => getActivePackState(),
    getProfile: () => profile,
    onToggleFavorite: (def) => {
      sound.call('click');
      const res = toggleFavoriteCard(profile, activePack.id, def.id);
      persistProfile();
      updateHud();
      if (res.isFavorite) {
        showPullBanner('COMPANION BOUND · 本命缔结', `已将【${def.name}】设为你的本命守护卡`, {
          durationMs: 2600,
          tier: 'wish',
        });
      }
      if (res.unlockedAchievements.length > 0) {
        setTimeout(() => announceNewAchievements(res.unlockedAchievements), 900);
      }
    },
    onSublimateFoil: (def, variantKey) => {
      const res = sublimateCardFoil(profile, activePack.id, def.id, variantKey);
      if (!res.ok) {
        sound.call('boing');
        showPullBanner('STARDUST WORKSHOP', res.reason, { durationMs: 2500 });
        return false;
      }
      sound.call('cardFlip', 'secret', 2);
      persistProfile({ immediate: true });
      updateHud();
      showPullBanner(
        'FOIL SUBLIMATED · 异画升华',
        `已为【${def.name}】永久点亮【${res.variant.label}】光学闪膜！`,
        { durationMs: 3200, tier: 'secret' }
      );
      if (res.unlockedAchievements?.length > 0) {
        setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1000);
      }
      return true;
    },
    onBackToBinder: () => {
      setAppView('pack');
      openBinder();
    },
    onBackToPack: () => {
      setAppView('pack');
    },
  });

  packSceneLayer.addChild(
    packRenderer.auraContainer,
    packRenderer.backContainer,
    vfxRenderer.bgContainer,
    lightJetRenderer.container,
    cardsContainer,
    packRenderer.frontContainer,
    vfxRenderer.container
  );

  app.stage.addChild(backdropRenderer.container, packSceneLayer, galleryStudio.container);

  let savedLight = 'dark';
  try {
    savedLight = localStorage.getItem(LIGHT_STORAGE_KEY) === 'day' ? 'day' : 'dark';
  } catch {}
  applyStudioLight(savedLight, true);

  measureStage();
  enterFreshPack();
  prefetchIdleThumbs(activePack.cards);

  // 弹出每日 NFC 首次触碰奖励、首次赠礼纪念信笺或补给横幅
  pendingGiftLetterAfterNfc = Boolean(dailyEvents.shouldOpenGiftLetter);
  if (dailyEvents.nfcReward) {
    presentNfcRewardModal(dailyEvents.nfcReward);
  } else if (dailyEvents.shouldOpenGiftLetter) {
    pendingGiftLetterAfterNfc = false;
    openGiftLetterModal();
  } else if (dailyEvents.nfcAlreadyClaimedToday) {
    showPullBanner('NFC TOY RESONANCE', '今日玩具感应好礼已领取过啦，明天再来碰一碰吧！', {
      durationMs: 3000,
    });
  } else if (dailyEvents.welcomeAdded > 0) {
    showPullBanner(
      'WELCOME ARCHIVE SUPPLY',
      `欢迎来到典藏拆包台 · 已发放新人补给 + 今日补给共 ${profile.tickets} 包`,
      { durationMs: 3200 }
    );
  } else if (dailyEvents.dailyAdded > 0) {
    showPullBanner(
      `DAY ${profile.daily.loginStreak} CHECK-IN · 每日签到`,
      `每日自动补给 +${dailyEvents.dailyAdded} 包（当前库存 ${profile.tickets} / ${GAME_CONFIG.tickets.maxStock}）`,
      { durationMs: 2800 }
    );
  }

  if (dailyEvents.unlockedAchievements.length > 0 && !dailyEvents.nfcReward) {
    setTimeout(() => announceNewAchievements(dailyEvents.unlockedAchievements), 900);
  }

  if (luckyShareEntryCode) {
    const shareRes = receiveLuckyShareToInbox(profile, luckyShareEntryCode);
    if (shareRes.ok) {
      persistProfile({ immediate: true });
      updateHud();
      const bName = BUFF_META[shareRes.item.buff]?.name || '好运 Buff';
      setTimeout(() => {
        openAchModal('share');
        showPullBanner(
          'LUCKY BUFF RECEIVED · 收到好友好运 Buff',
          `好友「${shareRes.item.senderName}」分享了【${bName} ×${shareRes.item.amount}】给你！`,
          { durationMs: 3600, tier: 'secret' }
        );
      }, 650);
    } else if (shareRes.message) {
      setTimeout(() => showPullBanner('LUCKY SHARE', shareRes.message, { durationMs: 3000 }), 700);
    }
  }

  lastFrameMs = performance.now();
  app.ticker.add(tick);
}

bootstrap().catch((err) => {
  console.error('Failed to initialize PRISM PixiJS stage:', err);
  gestureHint.textContent = 'WebGL 舞台初始化失败，请检查浏览器硬件加速设置。';
});
