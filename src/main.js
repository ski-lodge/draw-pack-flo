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
import { FOIL_VARIANTS, PEEK_RARITY_NAMES, RARITY_META, RARITY_ORDER } from './cards-config.js';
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
  FORTUNE_CATALOG,
  FORTUNE_TIER_ORDER,
  getFortuneTierMeta,
} from './config/fortunes.js';
import {
  formatDateKey,
  parseDateKey,
  renderFortuneCalendarHtml,
  shiftCalendarMonth,
} from './ui/fortune-calendar.js';
import {
  getAllIps,
  getAllPacks,
  getIpForPack,
  getPackById,
} from './packs-registry.js';
import { createSoundController } from './sound.js';
import { createMotionShakeController } from './input/motion-shake.js';
import {
  cancelCardChoreography,
  PRESS_SINK_SEC,
  runCardFlipChoreography,
} from './game/reveal-choreography.js';
import { createBgmController } from './audio/bgm-engine.js';
import { createVoiceController } from './audio/voice-engine.js';
import { createMultiStageController } from './ui/multi-stage.js';
import { getCardVoiceEntry } from './config/voice-lines.js';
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
  expandIpPackBox,
  getIpBoxSlots,
  getOracleStatus,
  getTodayObtainedBuffs,
  isPackBoxUnlocked,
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
import { getCardBackTexture, loadImage, prefetchIdleThumbs, preloadPackAssets } from './textures.js';
import { ensurePackAssetsCached, initPersistentMediaCache } from './assets-preloader.js';
import { FoilPackRenderer, PACK_ASPECT, StageBackdropRenderer } from './render/stage-pack.js';
import { LightJetRenderer } from './render/light-jet.js';
import { CARD_ASPECT, Card3DView } from './render/card-renderer.js';
import { PEEK_PIXEL_PALETTE, VfxRenderer } from './render/vfx.js';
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
const stageStockPill = $('#stageStockPill');
const stageStockVal = $('#stageStockVal');
const stageRightTools = $('#stageRightTools');
const stageItemsBtn = $('#stageItemsBtn');
const stageItemsBadge = $('#stageItemsBadge');
const stageItemsArmedDot = $('#stageItemsArmedDot');
const itemsPopover = $('#itemsPopover');
const itemsPopoverBackdrop = $('#itemsPopoverBackdrop');
const closeItemsPopoverBtn = $('#closeItemsPopoverBtn');
const itemsPopoverList = $('#itemsPopoverList');
const stagePityText = $('#stagePityText');
const fivePullBtn = $('#fivePullBtn');
const singleNextBtn = $('#singleNextBtn');
const flipAllBtn = $('#flipAllBtn');
const regretBtn = $('#regretBtn');
const againBtn = $('#againBtn');
const singleStageHud = $('#singleStageHud');
const singleExitBtn = $('#singleExitBtn');
const singleHudDots = $('#singleHudDots');
const singleHudLabel = $('#singleHudLabel');
const mobileBottomNav = $('#mobileBottomNav');
const mTabPack = $('#mTabPack');
const mTabBinder = $('#mTabBinder');
const mTabWorkshop = $('#mTabWorkshop');
const mTabProfile = $('#mTabProfile');
const mTabPackBadge = $('#mTabPackBadge');
const mTabBinderBadge = $('#mTabBinderBadge');
const mTabWorkshopDot = $('#mTabWorkshopDot');
const mTabSyncDot = $('#mTabSyncDot');
const mobileProfileModal = $('#mobileProfileModal');
const mobileProfileBackdrop = $('#mobileProfileBackdrop');
const mpBody = mobileProfileModal?.querySelector('.mp-body') || null;
const closeMobileProfileBtn = $('#closeMobileProfileBtn');
const mpAccountCardBtn = $('#mpAccountCardBtn');
const mpRankCrest = $('#mpRankCrest');
const mpAccountName = $('#mpAccountName');
const mpAccountHint = $('#mpAccountHint');
const mpBackpackGrid = $('#mpBackpackGrid');
const mpBackpackTotal = $('#mpBackpackTotal');
const mpGalleryBtn = $('#mpGalleryBtn');
const mpCodexBtn = $('#mpCodexBtn');
const mpShareBtn = $('#mpShareBtn');
const mpShareDot = $('#mpShareDot');
const mpLetterBtn = $('#mpLetterBtn');
const mpThemeBtn = $('#mpThemeBtn');
const mpThemeLabel = $('#mpThemeLabel');
const mpAudioBtn = $('#mpAudioBtn');
const mpMotionShakeBtn = $('#mpMotionShakeBtn');
const mpMotionShakeLabel = $('#mpMotionShakeLabel');
const mpMotionShakePill = $('#mpMotionShakePill');
const infoPopoverLayer = $('#infoPopoverLayer');
const infoPopoverBackdrop = $('#infoPopoverBackdrop');
const infoPopoverBubble = $('#infoPopoverBubble');
const infoPopoverIcon = $('#infoPopoverIcon');
const infoPopoverTitle = $('#infoPopoverTitle');
const infoPopoverBadge = $('#infoPopoverBadge');
const infoPopoverBody = $('#infoPopoverBody');
const infoPopoverActions = $('#infoPopoverActions');
const infoPopoverCloseBtn = $('#infoPopoverCloseBtn');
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
const pityGaugeFill = $('#pityGaugeFill');
const hardPityText = $('#hardPityText');
const pityTextEl = $('#pityText');
const pityPips = [...pityBadge.querySelectorAll('.pity-pip')];

const pullBanner = $('#pullBanner');
const bannerKicker = $('#bannerKicker');
const bannerTitle = $('#bannerTitle');
const achToast = $('#achToast');
const achToastKicker = $('#achToastKicker');
const achToastTitle = $('#achToastTitle');
const achToastMore = $('#achToastMore');
const voiceCaption = $('#voiceCaption');
const voiceSpeaker = $('#voiceSpeaker');
const voiceTierTag = $('#voiceTierTag');
const voiceLineCn = $('#voiceLineCn');
const voiceLineJp = $('#voiceLineJp');

const fortuneToast = $('#fortuneToast');
const fortuneSeal = $('#fortuneSeal');
const fortuneDate = $('#fortuneDate');
const fortuneText = $('#fortuneText');
const fortuneTodo = $('#fortuneTodo');
const fortuneCloseBtn = $('#fortuneCloseBtn');

const binderModal = $('#binderModal');
const binderBackdrop = $('#binderBackdrop');
const binderTitle = $('#binderTitle');
const binderProgressPill = $('#binderProgressPill');
const binderProgressVal = $('#binderProgressVal');
const binderProgressFill = $('#binderProgressFill');
const binderProgressPct = $('#binderProgressPct');
const binderFilterBar = $('#binderFilterBar');
const packPreloadOverlay = $('#packPreloadOverlay');
const packPreloadTitle = $('#packPreloadTitle');
const packPreloadPct = $('#packPreloadPct');
const packPreloadFill = $('#packPreloadFill');
const packPreloadStatus = $('#packPreloadStatus');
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
const packOpenCodexBtn = $('#packOpenCodexBtn');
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
const workshopHeaderDustVal = $('#workshopHeaderDustVal');
const sanctuaryTabs = $('#sanctuaryTabs');
const paneWorkshop = $('#paneWorkshop');
const paneMilestones = $('#paneMilestones');
const paneShare = $('#paneShare');
const paneFortunes = $('#paneFortunes');
const tabShareBtn = $('#tabShareBtn');
const topShareBtn = $('#topShareBtn');
const topShareDot = $('#topShareDot');
const mobileMenuBtn = $('#mobileMenuBtn');
const mobileMenuSyncDot = $('#mobileMenuSyncDot');
const mobileMenuPopover = $('#mobileMenuPopover');
const mobileMenuBackdrop = $('#mobileMenuBackdrop');
const mNavPackBtn = $('#mNavPackBtn');
const mNavGalleryBtn = $('#mNavGalleryBtn');
const mCodexBtn = $('#mCodexBtn');
const mShareBtn = $('#mShareBtn');
const mShareDot = $('#mShareDot');
const mAchBtn = $('#mAchBtn');
const mAchSub = $('#mAchSub');
const mAccountBtn = $('#mAccountBtn');
const mSyncDot = $('#mSyncDot');
const mAccountSub = $('#mAccountSub');
const mThemeBtn = $('#mThemeBtn');
const mThemeLabel = $('#mThemeLabel');
const mMuteBtn = $('#mMuteBtn');
const mMuteLabel = $('#mMuteLabel');
const galleryFlipBtnEl = $('#galleryFlipBtn');
const stageSubBar = $('#stageSubBar');
const packBoxTray = $('#packBoxTray');
const shopkeeperBubble = $('#shopkeeperBubble');
const shopkeeperText = $('#shopkeeperText');
const shopkeeperCloseBtn = $('#shopkeeperCloseBtn');
const boxExpandModal = $('#boxExpandModal');
const boxExpandBackdrop = $('#boxExpandBackdrop');
const boxExpandSub = $('#boxExpandSub');
const boxExpandBody = $('#boxExpandBody');
const closeBoxExpandBtn = $('#closeBoxExpandBtn');
const devShakeInspector = $('#devShakeInspector');
const devShakeToggleBtn = $('#devShakeToggleBtn');
const devShakePanel = $('#devShakePanel');
const devShakeBody = $('#devShakeBody');
const audioMixerPopover = $('#audioMixerPopover');
const audioMixerBackdrop = $('#audioMixerBackdrop');
const audioMuteAllBtn = $('#audioMuteAllBtn');
const bgmChannelRow = $('#bgmChannelRow');
const bgmToggleBtn = $('#bgmToggleBtn');
const bgmTogglePill = $('#bgmTogglePill');
const bgmVolVal = $('#bgmVolVal');
const bgmVolSlider = $('#bgmVolSlider');
const sfxChannelRow = $('#sfxChannelRow');
const sfxToggleBtn = $('#sfxToggleBtn');
const sfxTogglePill = $('#sfxTogglePill');
const sfxVolVal = $('#sfxVolVal');
const sfxVolSlider = $('#sfxVolSlider');
const multiStageLayer = $('#multiStageLayer');
const multiPackRack = $('#multiPackRack');
const multiStackArena = $('#multiStackArena');
const stageCardPool = $('#stageCardPool');
const cardFlightLayer = $('#cardFlightLayer');
const devDebugBar = $('#devDebugBar');
const devSimNfcBtn = $('#devSimNfcBtn');
const devAddTicketsBtn = $('#devAddTicketsBtn');
const devAddDustBtn = $('#devAddDustBtn');
const devForceGodBtn = $('#devForceGodBtn');
const devSimShareBtn = $('#devSimShareBtn');
const devSeedFortunesBtn = $('#devSeedFortunesBtn');
const devUnlockBoxBtn = $('#devUnlockBoxBtn');
const devGiveBoxExpandBtn = $('#devGiveBoxExpandBtn');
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

const AUDIO_SETTINGS_KEY = 'prism-audio-settings-v1';

function loadAudioPrefs() {
  const defaults = { bgmMuted: false, bgmVolume: 0.72, sfxMuted: false, sfxVolume: 0.85 };
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        bgmMuted: Boolean(parsed.bgmMuted),
        bgmVolume: clamp(Number.isFinite(Number(parsed.bgmVolume)) ? Number(parsed.bgmVolume) : defaults.bgmVolume, 0, 1),
        sfxMuted: Boolean(parsed.sfxMuted),
        sfxVolume: clamp(Number.isFinite(Number(parsed.sfxVolume)) ? Number(parsed.sfxVolume) : defaults.sfxVolume, 0, 1),
      };
    }
    const legacyMuted = localStorage.getItem('prism-frieren-muted') === '1';
    if (legacyMuted) {
      return { bgmMuted: true, bgmVolume: defaults.bgmVolume, sfxMuted: true, sfxVolume: defaults.sfxVolume };
    }
  } catch {}
  return defaults;
}

const audioPrefs = loadAudioPrefs();

function saveAudioPrefs() {
  try {
    localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(audioPrefs));
    localStorage.setItem('prism-frieren-muted', audioPrefs.bgmMuted && audioPrefs.sfxMuted ? '1' : '0');
  } catch {}
}

let bgm = null;
let voice = null;
const sound = createSoundController({
  initialMuted: audioPrefs.sfxMuted,
  initialVolume: audioPrefs.sfxVolume,
  onDuckBgm: (active, sec) => bgm?.duck(active, sec),
});
bgm = createBgmController({
  getMuted: () => audioPrefs.bgmMuted,
  getVolume: () => audioPrefs.bgmVolume,
});
if (import.meta.env.DEV) {
  window.__prismBgmDebug = () => bgm.getDebugState();
}
function updateVoiceBadgePosition() {
  if (!voiceCaption) return;
  let anchorLeft = 16;
  let anchorTop = 64;

  if (appView === 'gallery' && galleryStudio) {
    const rect = galleryStudio.getCardScreenRect();
    anchorLeft = Math.max(12, Math.round(rect.left));
    const minBelowHud = rect.hudBottom ? Math.round(rect.hudBottom + 5) : 108;
    anchorTop = Math.max(minBelowHud, Math.round(rect.top - 26));
  } else if (appView === 'pack' && !multiStage.isActive() && isMobileStackLayout() && singleMobilePhase === 'stack') {
    const availH = Math.max(260, vh - 128);
    const heroW = Math.min(vw * 0.82, availH * 0.90 * CARD_ASPECT, 348);
    const heroH = heroW / CARD_ASPECT;
    anchorLeft = Math.max(12, Math.round((vw - heroW) * 0.5));
    anchorTop = Math.max(58, Math.round(vh * 0.5 - heroH * 0.5 - 34));
  } else if (appView === 'pack' && !multiStage.isActive() && cards.length > 0) {
    const refCard = zoomedCard || cards.find((c) => c.revealed) || cards[0];
    if (refCard?.pose) {
      const [sx, sy, persp] = stageToScreen(refCard.pose.x.x, refCard.pose.y.x, refCard.pose.z.x, vw, vh);
      const cw = baseCardWidth * refCard.pose.s.x * persp;
      const ch = cw / CARD_ASPECT;
      anchorLeft = Math.max(14, Math.min(vw - 140, Math.round(sx - cw * 0.5)));
      anchorTop = Math.max(58, Math.round(sy - ch * 0.5 - 32));
    }
  } else if (multiStage.isActive()) {
    anchorLeft = Math.max(16, Math.round(vw * 0.5 - Math.min(vw * 0.34, 150)));
    anchorTop = vw <= 860 ? 104 : 88;
  }

  voiceCaption.style.setProperty('--voice-badge-left', `${anchorLeft}px`);
  voiceCaption.style.setProperty('--voice-badge-top', `${anchorTop}px`);
}

voice = createVoiceController({
  getMuted: () => audioPrefs.sfxMuted,
  getVolume: () => audioPrefs.sfxVolume,
  onDuckBgm: (active) => bgm?.duck(active),
  onCaptionChange: (payload) => {
    if (!voiceCaption) return;
    if (!payload) {
      voiceCaption.hidden = true;
      voiceCaption.classList.remove('is-floating');
      document.body.classList.remove('has-voice-caption');
      if (deferredFortune) {
        clearTimeout(deferredFortuneTimer);
        deferredFortuneTimer = setTimeout(() => {
          flushDeferredFortune();
        }, 260);
      }
      return;
    }
    // 语音浮标出现时若正巧展示着旧首签浮卡，优先收起首签避免双重视觉干扰
    if (activeTopToast?.type === 'fortune') {
      dismissActiveTopToast({ pumpNext: false });
    }
    voiceCaption.dataset.rarity = payload.rarity || 'secret';
    if (voiceSpeaker) voiceSpeaker.textContent = payload.speaker || '角色语音';
    updateVoiceBadgePosition();
    voiceCaption.hidden = false;
    document.body.classList.add('has-voice-caption');
    voiceCaption.classList.remove('is-floating');
    void voiceCaption.offsetWidth;
    voiceCaption.classList.add('is-floating');
  },
});

function closeAudioMixer() {
  if (!audioMixerPopover || audioMixerPopover.hidden) return;
  audioMixerPopover.hidden = true;
  muteBtn?.setAttribute('aria-expanded', 'false');
}

function toggleAudioMixer(forceOpen = null) {
  if (!audioMixerPopover) return;
  const willOpen = forceOpen === null ? audioMixerPopover.hidden : Boolean(forceOpen);
  if (willOpen) {
    closeMobileMenu();
    syncAudioMixerUi();
    audioMixerPopover.hidden = false;
    muteBtn?.setAttribute('aria-expanded', 'true');
  } else {
    closeAudioMixer();
  }
}

function syncAudioMixerUi() {
  const bgmPct = Math.round(audioPrefs.bgmVolume * 100);
  const sfxPct = Math.round(audioPrefs.sfxVolume * 100);
  const bgmSilent = audioPrefs.bgmMuted || bgmPct === 0;
  const sfxSilent = audioPrefs.sfxMuted || sfxPct === 0;
  const allSilent = bgmSilent && sfxSilent;
  const partialSilent = !allSilent && (bgmSilent || sfxSilent);

  if (muteBtn) {
    muteBtn.setAttribute('aria-pressed', String(allSilent));
    muteBtn.dataset.audioState = allSilent ? 'off' : partialSilent ? 'partial' : 'on';
  }
  if (bgmToggleBtn) bgmToggleBtn.setAttribute('aria-pressed', String(!bgmSilent));
  if (bgmTogglePill) bgmTogglePill.textContent = bgmSilent ? '关' : '开';
  if (bgmChannelRow) bgmChannelRow.classList.toggle('is-muted', bgmSilent);
  if (bgmVolVal) bgmVolVal.textContent = bgmSilent ? '静音' : `${bgmPct}%`;
  if (bgmVolSlider) {
    bgmVolSlider.value = String(bgmPct);
    bgmVolSlider.style.setProperty('--pct', `${bgmSilent ? 0 : bgmPct}%`);
  }

  if (sfxToggleBtn) sfxToggleBtn.setAttribute('aria-pressed', String(!sfxSilent));
  if (sfxTogglePill) sfxTogglePill.textContent = sfxSilent ? '关' : '开';
  if (sfxChannelRow) sfxChannelRow.classList.toggle('is-muted', sfxSilent);
  if (sfxVolVal) sfxVolVal.textContent = sfxSilent ? '静音' : `${sfxPct}%`;
  if (sfxVolSlider) {
    sfxVolSlider.value = String(sfxPct);
    sfxVolSlider.style.setProperty('--pct', `${sfxSilent ? 0 : sfxPct}%`);
  }

  if (audioMuteAllBtn) {
    audioMuteAllBtn.textContent = allSilent ? '恢复声音' : '全部静音';
    audioMuteAllBtn.classList.toggle('is-muted-all', allSilent);
  }
  if (mMuteLabel) {
    if (allSilent) mMuteLabel.textContent = '声音设置 · 已静音';
    else if (bgmSilent) mMuteLabel.textContent = `音效 ${sfxPct}% · 音乐关`;
    else if (sfxSilent) mMuteLabel.textContent = `音乐 ${bgmPct}% · 音效关`;
    else mMuteLabel.textContent = `音乐 ${bgmPct}% · 音效 ${sfxPct}%`;
  }
}

syncAudioMixerUi();

muteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!audioPrefs.sfxMuted && audioPrefs.sfxVolume > 0.01) sound.call('click');
  toggleAudioMixer();
});

audioMixerBackdrop?.addEventListener('click', () => {
  closeAudioMixer();
});

bgmToggleBtn?.addEventListener('click', () => {
  const curSilent = audioPrefs.bgmMuted || audioPrefs.bgmVolume <= 0.001;
  if (curSilent) {
    audioPrefs.bgmMuted = false;
    if (audioPrefs.bgmVolume <= 0.01) audioPrefs.bgmVolume = 0.72;
  } else {
    audioPrefs.bgmMuted = true;
  }
  bgm.setMuted();
  saveAudioPrefs();
  syncAudioMixerUi();
  if (!audioPrefs.sfxMuted && audioPrefs.sfxVolume > 0.01) sound.call('click');
});

bgmVolSlider?.addEventListener('input', (e) => {
  const val = clamp(Number(e.target.value) || 0, 0, 100);
  audioPrefs.bgmVolume = val / 100;
  if (val > 0 && audioPrefs.bgmMuted) audioPrefs.bgmMuted = false;
  bgm.setVolume();
  saveAudioPrefs();
  syncAudioMixerUi();
});

sfxToggleBtn?.addEventListener('click', () => {
  const curSilent = audioPrefs.sfxMuted || audioPrefs.sfxVolume <= 0.001;
  if (curSilent) {
    audioPrefs.sfxMuted = false;
    if (audioPrefs.sfxVolume <= 0.01) audioPrefs.sfxVolume = 0.85;
  } else {
    audioPrefs.sfxMuted = true;
  }
  sound.setVolume(audioPrefs.sfxVolume);
  sound.setMuted(audioPrefs.sfxMuted);
  voice.setVolume(audioPrefs.sfxVolume);
  voice.setMuted(audioPrefs.sfxMuted);
  if (!audioPrefs.sfxMuted) sound.call('click');
  saveAudioPrefs();
  syncAudioMixerUi();
});

sfxVolSlider?.addEventListener('input', (e) => {
  const val = clamp(Number(e.target.value) || 0, 0, 100);
  audioPrefs.sfxVolume = val / 100;
  if (val > 0 && audioPrefs.sfxMuted) audioPrefs.sfxMuted = false;
  sound.setVolume(audioPrefs.sfxVolume);
  sound.setMuted(audioPrefs.sfxMuted);
  voice.setVolume(audioPrefs.sfxVolume);
  voice.setMuted(audioPrefs.sfxMuted);
  saveAudioPrefs();
  syncAudioMixerUi();
});

sfxVolSlider?.addEventListener('change', () => {
  if (!audioPrefs.sfxMuted && audioPrefs.sfxVolume > 0.01) {
    sound.call('click');
  }
});

audioMuteAllBtn?.addEventListener('click', () => {
  const allSilent = (audioPrefs.bgmMuted || audioPrefs.bgmVolume <= 0.001) && (audioPrefs.sfxMuted || audioPrefs.sfxVolume <= 0.001);
  if (allSilent) {
    audioPrefs.bgmMuted = false;
    audioPrefs.sfxMuted = false;
    if (audioPrefs.bgmVolume <= 0.01) audioPrefs.bgmVolume = 0.72;
    if (audioPrefs.sfxVolume <= 0.01) audioPrefs.sfxVolume = 0.85;
  } else {
    audioPrefs.bgmMuted = true;
    audioPrefs.sfxMuted = true;
  }
  bgm.setVolume();
  bgm.setMuted();
  sound.setVolume(audioPrefs.sfxVolume);
  sound.setMuted(audioPrefs.sfxMuted);
  voice.setVolume(audioPrefs.sfxVolume);
  voice.setMuted(audioPrefs.sfxMuted);
  if (!audioPrefs.sfxMuted) sound.call('click');
  saveAudioPrefs();
  syncAudioMixerUi();
});

const LIGHT_STORAGE_KEY = 'prism-frieren-lighting';
let currentStudioLight = 'dark';

let app = null;
let backdropRenderer = null;
let packSceneLayer = null;
let packRenderer = null;
let multiPacksLayer = null;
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
  if (mThemeLabel) mThemeLabel.textContent = next === 'dark' ? '切换白昼展台' : '切换暗房聚光';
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
const _initToday = parseDateKey(todayKey());
let fortuneCalSelectedDate = todayKey();
let fortuneCalYear = _initToday.year;
let fortuneCalMonth = _initToday.month;

// 本包准备使用的加成状态
let armedLuckBuff = false;
let armedGodBuff = false;
let devForceGodOnce = false;

// 后悔卡快照与每日首抽签语队列
let lastPrePullSnapshot = null;
let canRegretCurrentSpread = false;
let pendingFortune = null;
let deferredFortune = null;
let deferredFortuneTimer = null;
let fortuneHideTimer = null;

let currentPackRoll = null;
let bannerHideTimer = null;
let topToastExitTimer = null;
let activeTopToast = null;
const topToastQueue = [];
let peekAuraTimer = null;
let shopkeeperHideTimer = null;
let shopkeeperFadeTimer = null;
let lastPullShopkeeperNagged = false;
let lastShakeTelemetry = null;
let pendingMultiPullMeta = null;

// 各系列独立卡包盒会话缓存（同一盒内换包再换回，包内卡牌与摇包验包状态保持一致！）
const ipBoxSessions = new Map();

const cloudSync = createCloudSyncController({
  onStateChange({ status, user }) {
    syncDot.dataset.status = status;
    if (mSyncDot) mSyncDot.dataset.status = status;
    if (mobileMenuSyncDot) mobileMenuSyncDot.dataset.status = status;
    if (mTabSyncDot) mTabSyncDot.dataset.status = status;
    const rankInfo = getCollectorRankInfo(profile);
    const label = user ? user.displayName : rankInfo.current.title;
    accountLabel.textContent = label;
    if (mAccountSub) mAccountSub.textContent = label;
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
  binderTitle.textContent = `${activeIp.name} · 典藏卡册`;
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
let singleMobilePhase = 'grid'; // 'stack' (TCG Pocket 逐张大卡叠翻) | 'grid' (零遮挡上3下2结算阵)
let singleStackOrder = []; // cards 按稀有度升序排列（压轴最高罕留到第 5 张 & 底排放大位）
let singleStackCursor = 0; // 当前顶层卡索引 0..4
let singleStackSwipe = null; // { id, x0, y0, dx, dy }
let wasMultiActiveBeforeGallery = false;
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

function closeMobileMenu() {
  if (!mobileMenuPopover || mobileMenuPopover.hidden) return;
  mobileMenuPopover.hidden = true;
  mobileMenuBtn?.setAttribute('aria-expanded', 'false');
}

function toggleMobileMenu() {
  if (!mobileMenuPopover) return;
  const willOpen = mobileMenuPopover.hidden;
  if (willOpen) {
    closeAllModals();
    syncMobileMenuState();
    mobileMenuPopover.hidden = false;
    mobileMenuBtn?.setAttribute('aria-expanded', 'true');
  } else {
    closeMobileMenu();
  }
}

function isMobileStackLayout() {
  return vw <= 860 && vh > vw * 1.02;
}

function syncImmersiveChrome() {
  const isSingleReveal = appView === 'pack' && !multiStage.isActive() && (stageState === 'open' || stageState === 'spread' || isTearing);
  const isImmersive = appView === 'gallery' || multiStage.isActive() || isSingleReveal;
  const inMobileStack =
    appView === 'pack' &&
    !multiStage.isActive() &&
    stageState === 'spread' &&
    isMobileStackLayout() &&
    singleMobilePhase === 'stack' &&
    singleStackOrder.length > 0;
  document.body.classList.toggle('mobile-immersive', isImmersive);
  document.body.classList.toggle('single-spread-active', appView === 'pack' && !multiStage.isActive() && (stageState === 'open' || stageState === 'spread'));
  document.body.classList.toggle('single-stack-phase', inMobileStack);
  syncSingleStageHud();
  syncMobileBottomNav();
}

const modalReturnStack = [];
let galleryReturnContext = null;

function syncMobileBottomNav() {
  if (!mobileBottomNav) return;
  const topReturn = modalReturnStack[modalReturnStack.length - 1] || null;
  const hasSubOverlay =
    !codexModal.hidden ||
    !authModal.hidden ||
    !giftLetterModal.hidden ||
    !boxExpandModal.hidden ||
    !packModal.hidden;
  const activeTab = !achModal.hidden
    ? 'workshop'
    : !binderModal.hidden
      ? 'binder'
      : mobileProfileModal && !mobileProfileModal.hidden
        ? 'profile'
        : hasSubOverlay && topReturn === 'profile'
          ? 'profile'
          : hasSubOverlay && topReturn === 'binder'
            ? 'binder'
            : hasSubOverlay && topReturn?.startsWith('ach:')
              ? 'workshop'
              : 'pack';
  document.body.classList.toggle('mobile-tab-page-open', activeTab !== 'pack');
  [mTabPack, mTabBinder, mTabWorkshop, mTabProfile].forEach((btn) => {
    if (!btn) return;
    btn.classList.toggle('active', btn.dataset.mtab === activeTab);
  });
}

function syncSingleStageHud() {
  if (!singleStageHud) return;
  const show =
    appView === 'pack' &&
    !multiStage.isActive() &&
    stageState === 'spread' &&
    isMobileStackLayout() &&
    cards.length > 0;
  singleStageHud.hidden = !show;
  const inMobileStack = show && singleMobilePhase === 'stack' && singleStackOrder.length > 0;
  document.body.classList.toggle('single-stack-phase', inMobileStack);
  if (!show) return;

  const order = singleStackOrder.length === cards.length ? singleStackOrder : cards;
  if (singleHudDots) {
    const dots = [...singleHudDots.children];
    order.forEach((c, idx) => {
      const dot = dots[idx];
      if (!dot) return;
      dot.className = '';
      if (c.revealed) {
        dot.classList.add('is-revealed', `r-${c.def.rarity}`);
      }
      if (singleMobilePhase === 'stack' && idx === singleStackCursor) {
        dot.classList.add('is-current');
      }
    });
  }
  if (singleHudLabel) {
    if (singleMobilePhase === 'stack') {
      const cur = order[singleStackCursor];
      const stepNum = Math.min(order.length, singleStackCursor + 1);
      if (cur && !cur.revealed) {
        singleHudLabel.textContent = `${stepNum} / ${order.length}`;
      } else if (stepNum < order.length) {
        singleHudLabel.textContent = `${stepNum} / ${order.length} · 下一张`;
      } else {
        singleHudLabel.textContent = `${order.length} / ${order.length} · 点卡总览`;
      }
    } else {
      singleHudLabel.textContent = zoomedCard ? '轻点返回' : '5 卡总览';
    }
  }
}

/* ---------- 轻量按需气泡说明与道具详情浮窗 ---------- */
let infoBubbleActionHandler = null;

function closeInfoBubble() {
  if (!infoPopoverLayer || infoPopoverLayer.hidden) return;
  infoPopoverLayer.hidden = true;
  infoBubbleActionHandler = null;
}

function openInfoBubble(
  anchorEl,
  {
    title = '说明',
    body = '',
    badge = '',
    iconHtml = '',
    actionLabel = '',
    actionTone = 'primary',
    actionDisabled = false,
    cancelLabel = '',
    onAction = null,
  } = {}
) {
  if (!infoPopoverLayer || !infoPopoverBubble) return;
  if (infoPopoverTitle) infoPopoverTitle.textContent = title;
  if (infoPopoverBody) infoPopoverBody.textContent = body;
  if (infoPopoverBadge) {
    infoPopoverBadge.textContent = badge;
    infoPopoverBadge.hidden = !badge;
  }
  if (infoPopoverIcon) {
    infoPopoverIcon.innerHTML = iconHtml || '';
    infoPopoverIcon.hidden = !iconHtml;
  }
  infoBubbleActionHandler = typeof onAction === 'function' ? onAction : null;
  if (infoPopoverActions) {
    if (actionLabel || cancelLabel) {
      const cancelHtml = cancelLabel
        ? `<button type="button" class="info-popover-cta secondary" id="infoPopoverCancelBtn">${cancelLabel}</button>`
        : '';
      const ctaHtml = actionLabel
        ? `<button type="button" class="info-popover-cta ${actionTone}" id="infoPopoverCtaBtn" ${actionDisabled ? 'disabled' : ''}>${actionLabel}</button>`
        : '';
      infoPopoverActions.innerHTML = `${cancelHtml}${ctaHtml}`;
      infoPopoverActions.hidden = false;
    } else {
      infoPopoverActions.innerHTML = '';
      infoPopoverActions.hidden = true;
    }
  }

  infoPopoverBubble.style.visibility = 'hidden';
  infoPopoverLayer.hidden = false;

  requestAnimationFrame(() => {
    const bw = infoPopoverBubble.offsetWidth || 268;
    const bh = infoPopoverBubble.offsetHeight || 110;
    const pad = 12;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    let left = Math.round((winW - bw) * 0.5);
    let top = Math.round((winH - bh) * 0.42);

    if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
      const rect = anchorEl.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        left = Math.round(rect.left + rect.width * 0.5 - bw * 0.5);
        left = Math.max(pad, Math.min(winW - bw - pad, left));
        const spaceBelow = winH - rect.bottom - pad;
        const spaceAbove = rect.top - pad;
        if (spaceBelow >= bh + 8 || spaceBelow >= spaceAbove) {
          top = Math.min(winH - bh - pad, Math.round(rect.bottom + 8));
        } else {
          top = Math.max(pad, Math.round(rect.top - bh - 8));
        }
      }
    }
    infoPopoverBubble.style.left = `${left}px`;
    infoPopoverBubble.style.top = `${top}px`;
    infoPopoverBubble.style.visibility = 'visible';
  });
}

infoPopoverBackdrop?.addEventListener('click', (e) => {
  e.stopPropagation();
  closeInfoBubble();
});
infoPopoverCloseBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  closeInfoBubble();
});
infoPopoverActions?.addEventListener('click', (e) => {
  const cancelBtn = e.target.closest('#infoPopoverCancelBtn');
  if (cancelBtn) {
    e.stopPropagation();
    sound.call('click');
    closeInfoBubble();
    return;
  }
  const btn = e.target.closest('#infoPopoverCtaBtn');
  if (!btn || btn.disabled) return;
  e.stopPropagation();
  sound.call('click');
  const fn = infoBubbleActionHandler;
  closeInfoBubble();
  fn?.();
});

document.addEventListener('click', (e) => {
  const infoBtn = e.target.closest('[data-info-title][data-info-body]');
  if (!infoBtn) return;
  e.preventDefault();
  e.stopPropagation();
  sound.call('click');
  openInfoBubble(infoBtn, {
    title: infoBtn.dataset.infoTitle || '说明',
    body: infoBtn.dataset.infoBody || '',
    badge: infoBtn.dataset.infoBadge || '',
  });
});

/* ---------- 「我的」道具背包渲染与交互 ---------- */
const BACKPACK_ORDER = ['luck', 'regret', 'selector', 'god', 'boxExpand'];

function renderProfileBackpack() {
  if (!mpBackpackGrid || !profile) return;
  let totalCount = 0;
  const html = BACKPACK_ORDER.map((key) => {
    const meta = BUFF_META[key];
    const qty = profile.buffs?.[key] || 0;
    totalCount += qty;
    const isArmed = (key === 'luck' && armedLuckBuff) || (key === 'god' && armedGodBuff);
    return `<button
      type="button"
      class="mp-bp-slot${qty > 0 ? ' has-stock' : ' is-empty'}${isArmed ? ' is-armed' : ''}"
      data-bp-key="${key}"
      data-item-type="${meta.iconKey}"
      title="${meta.name} ×${qty}"
    >
      <span class="mp-bp-icon">${getBuffIconSvg(meta.iconKey, 22)}</span>
      <span class="mp-bp-name">${meta.short}</span>
      <em class="mp-bp-qty">×${qty}</em>
      ${isArmed ? '<i class="mp-bp-armed-dot" aria-hidden="true"></i>' : ''}
    </button>`;
  }).join('');
  mpBackpackGrid.innerHTML = html;
  if (mpBackpackTotal) mpBackpackTotal.textContent = String(totalCount);
}

mpBackpackGrid?.addEventListener('click', (e) => {
  const slot = e.target.closest('[data-bp-key]');
  if (!slot || !profile) return;
  e.stopPropagation();
  sound.call('click');
  const key = slot.dataset.bpKey;
  const meta = BUFF_META[key];
  if (!meta) return;
  const qty = profile.buffs?.[key] || 0;
  const isArmed = (key === 'luck' && armedLuckBuff) || (key === 'god' && armedGodBuff);
  let actionLabel = '';
  let actionTone = 'primary';
  let onAction = null;

  if (qty <= 0) {
    actionLabel = '前往星尘工坊兑换';
    actionTone = 'secondary';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      openAchModal('workshop');
    };
  } else if (key === 'luck') {
    actionLabel = isArmed ? '取消启用' : '为下一包启用';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      syncMobileBottomNav();
      handleBuffItemClick('luck');
    };
  } else if (key === 'god') {
    actionLabel = isArmed ? '取消装填' : '装填欧皇包';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      syncMobileBottomNav();
      handleBuffItemClick('god');
    };
  } else if (key === 'selector') {
    actionLabel = '前往典藏册选卡';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      openBinder();
    };
  } else if (key === 'boxExpand') {
    actionLabel = '选择 IP 卡盒扩容';
    onAction = () => {
      openBoxExpandModal();
    };
  }

  openInfoBubble(slot, {
    title: meta.name,
    badge: isArmed ? `持有 ×${qty} · 已启用` : `持有 ×${qty}`,
    body: meta.desc,
    iconHtml: getBuffIconSvg(meta.iconKey, 20),
    actionLabel,
    actionTone,
    onAction,
  });
});

function syncMobileMenuState() {
  mNavPackBtn?.classList.toggle('active', appView === 'pack');
  mNavGalleryBtn?.classList.toggle('active', appView === 'gallery');
  const achDone = Object.keys(profile?.achievements || {}).length;
  if (mAchSub) mAchSub.textContent = `成就 ${achDone}/${ACHIEVEMENTS.length}`;
  const cloudUser = cloudSync.getUser();
  const rankInfo = profile ? getCollectorRankInfo(profile) : null;
  if (mAccountSub && rankInfo) {
    mAccountSub.textContent = cloudUser ? cloudUser.displayName : rankInfo.current.title;
  }
  if (mThemeLabel) mThemeLabel.textContent = currentStudioLight === 'dark' ? '切换白昼展台' : '切换暗房聚光';
  if (mpThemeLabel) mpThemeLabel.textContent = currentStudioLight === 'dark' ? '切换白昼展台' : '切换暗房聚光';
  if (mpRankCrest && rankInfo) mpRankCrest.innerHTML = getRankCrestSvg(rankInfo.current.level, 26);
  if (mpAccountName && rankInfo) mpAccountName.textContent = cloudUser ? cloudUser.displayName : rankInfo.current.title;
  if (mpAccountHint) {
    mpAccountHint.textContent = cloudUser
      ? `云端已同步 · 成就 ${achDone}/${ACHIEVEMENTS.length}`
      : `本地存档 · 成就 ${achDone}/${ACHIEVEMENTS.length}`;
  }
  renderProfileBackpack();
  syncAudioMixerUi();
}

function isAnyModalOpen() {
  return (
    !binderModal.hidden ||
    !codexModal.hidden ||
    !packModal.hidden ||
    !authModal.hidden ||
    !achModal.hidden ||
    !nfcModal.hidden ||
    !boxExpandModal.hidden ||
    !giftLetterModal.hidden ||
    Boolean(infoPopoverLayer && !infoPopoverLayer.hidden) ||
    Boolean(itemsPopover && !itemsPopover.hidden) ||
    Boolean(mobileProfileModal && !mobileProfileModal.hidden) ||
    Boolean(mobileMenuPopover && !mobileMenuPopover.hidden) ||
    Boolean(audioMixerPopover && !audioMixerPopover.hidden)
  );
}

function closeItemsPopover() {
  if (!itemsPopover || itemsPopover.hidden) return;
  itemsPopover.hidden = true;
  stageItemsBtn?.setAttribute('aria-expanded', 'false');
}

function clearModalReturnStack() {
  modalReturnStack.length = 0;
}

function captureActiveModalContext() {
  if (!packModal.hidden) return 'packModal';
  if (mobileProfileModal && !mobileProfileModal.hidden) return 'profile';
  if (!binderModal.hidden) return 'binder';
  if (!achModal.hidden) return `ach:${activeSanctuaryTab || 'workshop'}`;
  return null;
}

function pushModalReturnContext(explicit = undefined) {
  const ctx = explicit !== undefined ? explicit : captureActiveModalContext();
  if (ctx) modalReturnStack.push(ctx);
}

function openMobileProfile() {
  closeAllModals({ clearStack: true });
  syncMobileMenuState();
  syncMotionShakeUi();
  if (mobileProfileModal) mobileProfileModal.hidden = false;
  syncMobileBottomNav();
  requestAnimationFrame(syncProfileScrollbar);
}

function restorePreviousModalContext() {
  const prev = modalReturnStack.pop();
  if (!prev) {
    syncMobileBottomNav();
    return false;
  }
  if (prev === 'profile') {
    syncMobileMenuState();
    syncMotionShakeUi();
    if (mobileProfileModal) mobileProfileModal.hidden = false;
    syncMobileBottomNav();
    requestAnimationFrame(syncProfileScrollbar);
    return true;
  }
  if (prev === 'binder') {
    renderBinderGrid();
    binderModal.hidden = false;
    syncMobileBottomNav();
    return true;
  }
  if (prev.startsWith('ach:')) {
    activeSanctuaryTab = prev.slice(4) || 'workshop';
    renderAchModal();
    achModal.hidden = false;
    syncMobileBottomNav();
    if (activeSanctuaryTab === 'milestones') {
      const rankInfo = getCollectorRankInfo(profile);
      const idx = Math.max(0, COLLECTOR_RANKS.findIndex((rk) => rk.level === rankInfo.current.level));
      requestAnimationFrame(() => syncRankCarouselToIndex(idx, false));
    }
    return true;
  }
  if (prev === 'packModal') {
    renderPackModal();
    packModal.hidden = false;
    syncMobileBottomNav();
    return true;
  }
  syncMobileBottomNav();
  return false;
}

function closeSubModal(modalEl) {
  if (modalEl) modalEl.hidden = true;
  closeInfoBubble();
  restorePreviousModalContext();
}

function closeAllModals({ clearStack = true } = {}) {
  if (clearStack) clearModalReturnStack();
  binderModal.hidden = true;
  codexModal.hidden = true;
  packModal.hidden = true;
  authModal.hidden = true;
  achModal.hidden = true;
  nfcModal.hidden = true;
  boxExpandModal.hidden = true;
  giftLetterModal.hidden = true;
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  closeInfoBubble();
  closeItemsPopover();
  closeMobileMenu();
  closeAudioMixer();
  syncMobileBottomNav();
}

function measureStage() {
  vw = Math.max(320, window.innerWidth);
  vh = Math.max(320, window.innerHeight);
  const isPortrait = vh > vw * 1.05;
  packHeight = isPortrait
    ? Math.min(452, vh * 0.56, vw * 1.18)
    : Math.min(428, vh * 0.54, vw * 1.05);
  packWidth = packHeight * PACK_ASPECT;
  baseCardWidth = packWidth * 0.82;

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
    multiStage?.resize(vw, vh, packWidth, packHeight, baseCardWidth);
  }
  syncSingleStageHud();
  syncProfileScrollbar();
  updateVoiceBadgePosition();
}

function syncProfileScrollbar() {
  if (!mpBody || !mobileProfileModal || mobileProfileModal.hidden) return;
  const fits = mpBody.scrollHeight <= mpBody.clientHeight + 2;
  mpBody.classList.toggle('is-fit', fits);
}

function computeZoomScale() {
  const cardH = baseCardWidth / CARD_ASPECT;
  const persp = PERSPECTIVE / (PERSPECTIVE - 250);
  return Math.min(1.42, (vw * 0.78) / (baseCardWidth * persp), (vh * 0.72) / (cardH * persp));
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

/* ---------- HUD、本命陪伴胶囊、快捷道具栏与防冲突弹窗编排队列 ---------- */
function isAnyTopToastVisible() {
  return Boolean(
    activeTopToast ||
      !pullBanner.hidden ||
      (achToast && !achToast.hidden) ||
      !fortuneToast.hidden
  );
}

function syncCompanionWhisper() {
  if (
    appView !== 'pack' ||
    (stageState !== 'enter' && stageState !== 'idle') ||
    isTearing ||
    isAnyTopToastVisible()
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

function hideAllTopToastNodes() {
  pullBanner.hidden = true;
  if (achToast) {
    achToast.hidden = true;
    achToast.classList.remove('is-showing', 'is-leaving');
  }
  fortuneToast.hidden = true;
  fortuneToast.classList.remove('is-leaving');
  document.body.classList.remove('has-top-toast');
}

function dismissActiveTopToast({ pumpNext = true, immediate = false } = {}) {
  clearTimeout(bannerHideTimer);
  clearTimeout(fortuneHideTimer);
  clearTimeout(topToastExitTimer);
  const prev = activeTopToast;

  const finalize = () => {
    hideAllTopToastNodes();
    activeTopToast = null;
    if (pumpNext && topToastQueue.length > 0) {
      topToastExitTimer = setTimeout(() => {
        pumpTopToastQueue();
      }, immediate ? 0 : 120);
    } else {
      syncCompanionWhisper();
    }
  };

  if (!immediate && prev?.type === 'achievement' && achToast && !achToast.hidden) {
    achToast.classList.add('is-leaving');
    topToastExitTimer = setTimeout(finalize, 280);
    return;
  }
  if (!immediate && prev?.type === 'fortune' && !fortuneToast.hidden) {
    fortuneToast.classList.add('is-leaving');
    topToastExitTimer = setTimeout(finalize, 220);
    return;
  }
  finalize();
}

function presentTopToast(item) {
  if (!item) return;
  clearTimeout(bannerHideTimer);
  clearTimeout(fortuneHideTimer);
  clearTimeout(topToastExitTimer);
  hideAllTopToastNodes();

  if (item.type === 'fortune') {
    // 若当前正有角色语音字幕浮现，延后首签直至语音结束，确保零重叠
    if (voiceCaption && !voiceCaption.hidden) {
      deferredFortune = item.fortune;
      activeTopToast = null;
      pumpTopToastQueue();
      return;
    }
    const raw = item.fortune;
    const obj =
      typeof raw === 'string'
        ? { tier: 'good', seal: '晴空朗吉签', date: todayKey(), text: raw, todo: '' }
        : raw;
    const tierMeta = getFortuneTierMeta(obj.tier || 'good');
    fortuneToast.dataset.fortuneTier = tierMeta.key;
    for (const tk of FORTUNE_TIER_ORDER) {
      fortuneToast.classList.toggle(`fortune-fx-${tk}`, tk === tierMeta.key);
    }
    fortuneSeal.textContent = obj.seal || tierMeta.label;
    fortuneDate.textContent = '今日首签';
    fortuneText.textContent = obj.text || '';
    fortuneTodo.hidden = true;
    fortuneToast.hidden = false;
    document.body.classList.add('has-top-toast');
    activeTopToast = item;
    companionWhisper.hidden = true;
    fortuneHideTimer = setTimeout(() => {
      dismissActiveTopToast({ pumpNext: true });
    }, item.durationMs || 6200);
    return;
  }

  if (item.type === 'achievement' && achToast) {
    achToast.dataset.tier = item.tier || 'bronze';
    if (achToastKicker) achToastKicker.textContent = item.kicker || '达成成就';
    if (achToastTitle) achToastTitle.textContent = item.title || '隐藏成就';
    if (achToastMore) {
      if (item.moreCount > 0) {
        achToastMore.textContent = `+${item.moreCount}`;
        achToastMore.hidden = false;
      } else {
        achToastMore.hidden = true;
      }
    }
    achToast.hidden = false;
    document.body.classList.add('has-top-toast');
    achToast.classList.remove('is-showing', 'is-leaving');
    void achToast.offsetWidth;
    achToast.classList.add('is-showing');
    activeTopToast = item;
    companionWhisper.hidden = true;
    bannerHideTimer = setTimeout(() => {
      dismissActiveTopToast({ pumpNext: true });
    }, item.durationMs || 2900);
    return;
  }

  // 默认高罕出货 / 心愿 / 提示横幅
  pullBanner.dataset.tier = item.tier || 'ultra';
  bannerKicker.textContent = item.kicker || 'PRISM ARCHIVE';
  bannerTitle.textContent = item.title || '';
  pullBanner.hidden = false;
  document.body.classList.add('has-top-toast');
  activeTopToast = item;
  companionWhisper.hidden = true;
  bannerHideTimer = setTimeout(() => {
    dismissActiveTopToast({ pumpNext: true });
  }, item.durationMs || 2400);
}

function pumpTopToastQueue() {
  if (activeTopToast || topToastQueue.length === 0) return;
  const next = topToastQueue.shift();
  presentTopToast(next);
}

function enqueueTopToast(item) {
  if (!item) return;
  if (item.type === 'banner') {
    if (activeTopToast?.type === 'banner' || activeTopToast?.type === 'fortune') {
      dismissActiveTopToast({ pumpNext: false, immediate: true });
      presentTopToast(item);
      return;
    }
    // 队列中若已有待播普通提示横幅，合并为最新一条避免堆积
    const existingBannerIdx = topToastQueue.findIndex((q) => q.type === 'banner');
    if (existingBannerIdx >= 0) {
      topToastQueue[existingBannerIdx] = item;
    } else {
      topToastQueue.unshift(item);
    }
  } else if (item.type === 'fortune') {
    if (activeTopToast?.type === 'fortune') {
      presentTopToast(item);
      return;
    }
    const idx = topToastQueue.findIndex((q) => q.type === 'fortune');
    if (idx >= 0) topToastQueue[idx] = item;
    else topToastQueue.push(item);
  } else {
    topToastQueue.push(item);
  }
  pumpTopToastQueue();
}

function flushDeferredFortune() {
  if (!deferredFortune) return;
  if (voiceCaption && !voiceCaption.hidden) return;
  const fortune = deferredFortune;
  deferredFortune = null;
  enqueueTopToast({ type: 'fortune', fortune, durationMs: 6200 });
}

function showPullBanner(kicker, title, { durationMs = 2600, tier = 'ultra' } = {}) {
  enqueueTopToast({ type: 'banner', kicker, title, durationMs, tier });
}

function showFortuneToast(fortune) {
  if (!fortune) return;
  if (voiceCaption && !voiceCaption.hidden) {
    deferredFortune = fortune;
    return;
  }
  enqueueTopToast({ type: 'fortune', fortune, durationMs: 6200 });
}

fortuneCloseBtn.addEventListener('click', () => {
  sound.call('click');
  dismissActiveTopToast({ pumpNext: true, immediate: true });
});

function announceNewAchievements(unlockedList) {
  if (!unlockedList || !unlockedList.length) return;
  const unique = [];
  const seen = new Set();
  for (const ach of unlockedList) {
    if (!ach || !ach.title) continue;
    const key = ach.id || ach.title;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(ach);
  }
  if (!unique.length) return;

  // 原神风格精简成就浮标：仅弹出成就名称（完整说明与奖励在工坊隐藏成就池查看）
  const maxIndividual = 2;
  const batch = unique.slice(0, maxIndividual);
  const overflowCount = Math.max(0, unique.length - maxIndividual);
  batch.forEach((ach, idx) => {
    const isLast = idx === batch.length - 1;
    enqueueTopToast({
      type: 'achievement',
      id: ach.id || ach.title,
      tier: ach.tier || 'bronze',
      kicker: ach.visible ? '达成成就' : '隐藏成就达成',
      title: ach.title,
      moreCount: isLast ? overflowCount : 0,
      durationMs: 2800,
    });
  });
}

if (import.meta.env.DEV) {
  window.__prismTestPopups = ({ voice: withVoice = true, fortune: withFortune = true, ach: withAch = true, banner: withBanner = false } = {}) => {
    if (withBanner) {
      showPullBanner('ULTRA RARE HIT', '超稀有金卡 · FRIEREN', { durationMs: 1800, tier: 'ultra' });
    }
    if (withAch) {
      announceNewAchievements([
        { id: 'dev-demo-1', title: '初遇星光', tier: 'gold', visible: false },
        { id: 'dev-demo-2', title: '极光见证者', tier: 'aurora', visible: false },
      ]);
    }
    if (withVoice && voiceCaption) {
      voiceCaption.dataset.rarity = 'ultra';
      if (voiceSpeaker) voiceSpeaker.textContent = '芙莉莲';
      updateVoiceBadgePosition();
      voiceCaption.hidden = false;
      document.body.classList.add('has-voice-caption');
      voiceCaption.classList.remove('is-floating');
      void voiceCaption.offsetWidth;
      voiceCaption.classList.add('is-floating');
    }
    if (withFortune) {
      showFortuneToast({
        tier: 'serendipity',
        seal: '碎冰火彩签',
        date: todayKey(),
        text: '细节里藏着惊艳时光的魔法，慢下来就能一眼捕捉。',
        todo: '宜：把好运分给喜欢的人',
      });
    }
  };
  window.__prismHideDemoVoice = () => {
    if (!voiceCaption) return;
    voiceCaption.hidden = true;
    voiceCaption.classList.remove('is-floating');
    document.body.classList.remove('has-voice-caption');
    flushDeferredFortune();
  };
}

function syncStageLobbyHud() {
  const showLobbyHud =
    appView === 'pack' &&
    !multiStage.isActive() &&
    (stageState === 'enter' || stageState === 'idle') &&
    !isTearing;
  if (stageSubBar) stageSubBar.hidden = !showLobbyHud;
  if (stageStockPill) stageStockPill.hidden = !showLobbyHud;
  if (stageRightTools) stageRightTools.hidden = !showLobbyHud;
  if (stagePityText) stagePityText.hidden = !showLobbyHud;
  if (!showLobbyHud) closeItemsPopover();
}

function renderItemsPopover() {
  if (!itemsPopoverList) return;
  const rows = [];
  const luckQty = profile.buffs.luck || 0;
  const godQty = profile.buffs.god || 0;
  const selectorQty = profile.buffs.selector || 0;
  const boxExpandQty = profile.buffs.boxExpand || 0;
  const regretQty = profile.buffs.regret || 0;

  if (luckQty > 0) {
    rows.push(`
      <button type="button" class="items-popover-row${armedLuckBuff ? ' armed' : ''}" data-buff="luck" data-item-type="luck">
        <span class="items-row-orb" aria-hidden="true">${getBuffIconSvg(BUFF_META.luck.iconKey, 22)}</span>
        <span class="items-row-copy">
          <strong>${BUFF_META.luck.name} <em>×${luckQty}</em></strong>
        </span>
        <span class="items-row-state">${armedLuckBuff ? '已启用' : '启用'}</span>
      </button>`);
  }
  if (godQty > 0) {
    rows.push(`
      <button type="button" class="items-popover-row${armedGodBuff ? ' armed' : ''}" data-buff="god" data-item-type="god">
        <span class="items-row-orb" aria-hidden="true">${getBuffIconSvg(BUFF_META.god.iconKey, 22)}</span>
        <span class="items-row-copy">
          <strong>${BUFF_META.god.name} <em>×${godQty}</em></strong>
        </span>
        <span class="items-row-state">${armedGodBuff ? '已装填' : '装填'}</span>
      </button>`);
  }
  if (selectorQty > 0) {
    rows.push(`
      <button type="button" class="items-popover-row" data-buff="selector" data-item-type="selector">
        <span class="items-row-orb" aria-hidden="true">${getBuffIconSvg(BUFF_META.selector.iconKey, 22)}</span>
        <span class="items-row-copy">
          <strong>${BUFF_META.selector.name} <em>×${selectorQty}</em></strong>
        </span>
        <span class="items-row-state">去选卡</span>
      </button>`);
  }
  if (boxExpandQty > 0) {
    rows.push(`
      <button type="button" class="items-popover-row" data-buff="boxExpand" data-item-type="boxExpand">
        <span class="items-row-orb" aria-hidden="true">${getBuffIconSvg(BUFF_META.boxExpand.iconKey, 22)}</span>
        <span class="items-row-copy">
          <strong>${BUFF_META.boxExpand.name} <em>×${boxExpandQty}</em></strong>
        </span>
        <span class="items-row-state">去扩容</span>
      </button>`);
  }
  if (regretQty > 0) {
    rows.push(`
      <button type="button" class="items-popover-row" data-buff="regret" data-item-type="regret">
        <span class="items-row-orb" aria-hidden="true">${getBuffIconSvg(BUFF_META.regret.iconKey, 22)}</span>
        <span class="items-row-copy">
          <strong>${BUFF_META.regret.name} <em>×${regretQty}</em></strong>
        </span>
        <span class="items-row-state is-passive">拆后用</span>
      </button>`);
  }

  if (!rows.length) {
    itemsPopoverList.innerHTML = `
      <div class="items-empty-state">
        <p>背包暂空</p>
        <button type="button" class="dock-btn primary items-empty-cta" data-buff="openWorkshop">前往星尘工坊</button>
      </div>`;
    return;
  }
  itemsPopoverList.innerHTML = rows.join('');
}

function openItemsPopover() {
  if (!itemsPopover) return;
  closeAllModals();
  renderItemsPopover();
  itemsPopover.hidden = false;
  stageItemsBtn?.setAttribute('aria-expanded', 'true');
}

function toggleItemsPopover() {
  if (!itemsPopover) return;
  if (itemsPopover.hidden) {
    openItemsPopover();
  } else {
    closeItemsPopover();
  }
}

function renderBuffQuickBar() {
  buffBar.hidden = true;
  buffBar.innerHTML = '';

  const totalCount =
    (profile.buffs.luck || 0) +
    (profile.buffs.god || 0) +
    (profile.buffs.selector || 0) +
    (profile.buffs.boxExpand || 0) +
    (profile.buffs.regret || 0);
  const hasArmed = Boolean(armedLuckBuff || armedGodBuff);

  if (stageItemsBadge) {
    stageItemsBadge.textContent = String(totalCount);
    stageItemsBadge.hidden = totalCount <= 0;
  }
  if (stageItemsArmedDot) {
    stageItemsArmedDot.hidden = !hasArmed;
  }
  stageItemsBtn?.classList.toggle('has-armed', hasArmed);
  if (itemsPopover && !itemsPopover.hidden) {
    renderItemsPopover();
  }
  renderProfileBackpack();
}

function handleBuffItemClick(key) {
  if (key === 'openWorkshop') {
    closeItemsPopover();
    openAchModal('workshop');
    return;
  }
  if (key === 'selector') {
    closeItemsPopover();
    openBinder();
    return;
  }
  if (key === 'boxExpand') {
    closeItemsPopover();
    openBoxExpandModal();
    return;
  }
  if (key === 'regret') {
    closeItemsPopover();
    showPullBanner('TIME REGRET CARD', '拆开普通卡包后，结算界面会自动亮起「后悔重抽」按钮', { durationMs: 2400 });
    return;
  }
  if ((stageState !== 'idle' && stageState !== 'enter') || tearState.p.to > 0) return;

  if (key === 'luck' && (profile.buffs.luck || 0) > 0) {
    armedLuckBuff = !armedLuckBuff;
    rerollUnopenedStagePack();
    closeItemsPopover();
    if (armedLuckBuff) {
      showPullBanner('LUCK BOOST ARMED', '幸运加持已启用 · 下一包高罕概率大幅提升', { durationMs: 2200, tier: 'ultra' });
    }
  } else if (key === 'god' && (profile.buffs.god || 0) > 0) {
    armedGodBuff = !armedGodBuff;
    rerollUnopenedStagePack();
    closeItemsPopover();
    if (armedGodBuff) {
      playGodArmEffect();
    } else {
      bgm.setGodMode(Boolean(currentPackRoll?.isGodPack));
    }
  }
  updateHud();
}

buffBar.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-buff]');
  if (!btn) return;
  sound.call('click');
  handleBuffItemClick(btn.dataset.buff);
});

stageItemsBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  toggleItemsPopover();
});
closeItemsPopoverBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  closeItemsPopover();
});
itemsPopoverBackdrop?.addEventListener('click', () => {
  closeItemsPopover();
});
itemsPopoverList?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-buff]');
  if (!btn) return;
  e.stopPropagation();
  sound.call('click');
  handleBuffItemClick(btn.dataset.buff);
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
  sound.call('godPackArmed');
  bgm.setGodMode(true);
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
  const sess = ipBoxSessions.get(activePack.id);
  if (sess && sess.slots[sess.activeIdx]) {
    sess.slots[sess.activeIdx].roll = currentPackRoll;
    sess.slots[sess.activeIdx].shakes = 0;
  }
  preloadPackAssets(currentPackRoll.entries);
  voice.preloadForCards(currentPackRoll.entries.map((e) => e.def));
  syncPackGodVisual();
  renderPackBoxTray();
}

/* ---------- 典藏卡包盒系统（累计签到解锁 · 挑包验包 · 店家催促彩蛋 · 独立 IP 扩容） ---------- */
function pickDistinctPackTheme(avoidThemes = []) {
  const packThemes = activePack.themes || [];
  const filtered = packThemes.filter((t) => !avoidThemes.includes(t));
  const pool = filtered.length ? filtered : packThemes;
  return pool[Math.floor(rand(0, pool.length))] || packThemes[0];
}

function createFreshBoxSlot(avoidThemes = []) {
  const packState = getActivePackState();
  const forceGod = armedGodBuff || devForceGodOnce;
  const softLimit = GAME_CONFIG.pity.soft.threshold;
  const hardLimit = GAME_CONFIG.pity.hard.threshold;
  const curSoft = Number(packState?.pity?.soft) || 0;
  const curHard = Number(packState?.pity?.hard) || 0;
  return {
    theme: pickDistinctPackTheme(avoidThemes),
    roll: generatePackRoll(activePack, packState, {
      forceGod,
      luckBoost: armedLuckBuff,
      wishCardId: profile.wishes?.[activePack.id] || null,
    }),
    shakes: 0,
    consumed: false,
    pitySoftActive: curSoft >= softLimit - 1,
    pityHardActive: curHard >= hardLimit - 1,
    wishCardId: profile.wishes?.[activePack.id] || null,
  };
}

function syncBoxSlotsWithPityAndWish(sess) {
  if (!sess?.slots?.length) return;
  const packState = getActivePackState();
  const softLimit = GAME_CONFIG.pity.soft.threshold;
  const hardLimit = GAME_CONFIG.pity.hard.threshold;
  const nowSoftActive = (Number(packState?.pity?.soft) || 0) >= softLimit - 1;
  const nowHardActive = (Number(packState?.pity?.hard) || 0) >= hardLimit - 1;
  const nowWish = profile.wishes?.[activePack.id] || null;
  const usedThemes = sess.slots.map((s) => s?.theme).filter(Boolean);

  for (let i = 0; i < sess.slots.length; i++) {
    const s = sess.slots[i];
    if (!s || s.consumed) continue;
    // 若保底门槛状态或心愿卡发生变化，则自动刷新对应未拆槽位，彻底杜绝保底双触发或漏保底
    if (s.pitySoftActive !== nowSoftActive || s.pityHardActive !== nowHardActive || s.wishCardId !== nowWish) {
      const keepTheme = s.theme;
      const refreshed = createFreshBoxSlot(usedThemes);
      refreshed.theme = keepTheme || refreshed.theme;
      sess.slots[i] = refreshed;
    }
  }
}

function ensureActiveBoxSession() {
  const unlocked = isPackBoxUnlocked(profile);
  const cap = getIpBoxSlots(profile, activeIp.id);
  let sess = ipBoxSessions.get(activePack.id);
  if (!sess) {
    sess = {
      slots: [],
      activeIdx: 0,
      fussCount: 0,
      lastNagLevel: 0,
      wasNaggedThisRound: false,
      multiMode: false,
      selectedIndices: new Set(),
    };
    ipBoxSessions.set(activePack.id, sess);
  }
  if (!unlocked) return sess;

  const usedThemes = sess.slots.map((s) => s?.theme).filter(Boolean);
  while (sess.slots.length < cap) {
    const slot = createFreshBoxSlot(usedThemes);
    usedThemes.push(slot.theme);
    sess.slots.push(slot);
  }
  if (sess.slots.length > cap) {
    sess.slots.length = cap;
  }
  syncBoxSlotsWithPityAndWish(sess);
  if (sess.activeIdx >= sess.slots.length) sess.activeIdx = 0;
  for (const idx of [...sess.selectedIndices]) {
    if (idx >= sess.slots.length) sess.selectedIndices.delete(idx);
  }
  if ((profile.tickets || 0) < 2) {
    sess.multiMode = false;
    sess.selectedIndices.clear();
  }
  return sess;
}

function hideShopkeeperBubble(animated = true) {
  clearTimeout(shopkeeperHideTimer);
  clearTimeout(shopkeeperFadeTimer);
  if (!shopkeeperBubble || shopkeeperBubble.hidden) return;
  if (!animated || prefersReducedMotion) {
    shopkeeperBubble.classList.remove('is-fading-out', 'is-visible', 'is-reaction');
    shopkeeperBubble.hidden = true;
    return;
  }
  shopkeeperBubble.classList.remove('is-visible');
  shopkeeperBubble.classList.add('is-fading-out');
  shopkeeperFadeTimer = setTimeout(() => {
    shopkeeperBubble.classList.remove('is-fading-out', 'is-reaction');
    shopkeeperBubble.hidden = true;
  }, 460);
}

function showShopkeeperNag(text, { isReaction = false, durationMs = 5400 } = {}) {
  if (!shopkeeperBubble || !shopkeeperText || !text) return;
  clearTimeout(shopkeeperHideTimer);
  clearTimeout(shopkeeperFadeTimer);
  shopkeeperText.textContent = text;
  shopkeeperBubble.classList.remove('is-fading-out', 'is-visible');
  shopkeeperBubble.classList.toggle('is-reaction', isReaction);
  shopkeeperBubble.hidden = false;
  void shopkeeperBubble.offsetWidth;
  shopkeeperBubble.classList.add('is-visible');
  shopkeeperHideTimer = setTimeout(() => {
    hideShopkeeperBubble(true);
  }, durationMs);
}

function triggerShopkeeperPullReaction({ isGodPack = false, maxRank = 1 } = {}) {
  if (!lastPullShopkeeperNagged) return;
  lastPullShopkeeperNagged = false;
  const reactions = GAME_CONFIG.packBox?.shopkeeperReactions;
  if (!reactions) return;
  const line = isGodPack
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
  if (line) {
    showShopkeeperNag(line, { isReaction: true, durationMs: 6400 });
  }
}

function maybeTriggerShopkeeperNag(sess) {
  if (!sess || !isPackBoxUnlocked(profile)) return;
  const nags = GAME_CONFIG.packBox?.shopkeeperNags || [];
  const loopNags = GAME_CONFIG.packBox?.shopkeeperLoopNags || [];
  let chosen = null;

  for (const item of nags) {
    if (sess.fussCount >= item.threshold && sess.lastNagLevel < item.threshold) {
      chosen = item;
      sess.lastNagLevel = item.threshold;
    }
  }
  if (!chosen && sess.fussCount >= 18 && (sess.fussCount - 18) % 4 === 0 && loopNags.length) {
    chosen = loopNags[Math.floor((sess.fussCount - 18) / 4) % loopNags.length];
  }
  if (!chosen) return;

  sess.wasNaggedThisRound = true;
  showShopkeeperNag(chosen.text, { isReaction: false, durationMs: 5200 });
  const achs = recordActivityStat(profile, 'shopkeeperNags', 1);
  if (achs.length > 0) {
    persistProfile();
    updateHud();
    announceNewAchievements(achs);
  }
}

function renderPackBoxTray() {
  if (!packBoxTray) return;
  const showOnStage = appView === 'pack' && !multiStage.isActive() && (stageState === 'enter' || stageState === 'idle') && !isTearing;
  document.body.classList.toggle('has-pack-box', showOnStage);
  if (!showOnStage) {
    packBoxTray.hidden = true;
    return;
  }

  const reqDays = GAME_CONFIG.packBox?.unlockLoginDays ?? 3;
  const loginDays = Number(profile.stats?.loginDays) || 0;
  const unlocked = isPackBoxUnlocked(profile);
  const maxSlots = GAME_CONFIG.packBox?.maxSlots ?? 5;

  if (!unlocked) {
    packBoxTray.classList.add('is-locked');
    packBoxTray.innerHTML = `
      <div class="pack-box-locked-badge" title="累计签到满 ${reqDays} 天后解锁典藏卡包盒，可在多包间切换并摇包验包挑选心仪卡包">
        <span class="pack-box-lock-icon" aria-hidden="true">${getBuffIconSvg('boxExpand', 18)}</span>
        <span class="pack-box-lock-copy">
          <strong>典藏卡包盒</strong>
          <span>签到 ${Math.min(loginDays, reqDays)}/${reqDays} 天解锁</span>
        </span>
      </div>
    `;
    packBoxTray.hidden = false;
    return;
  }

  packBoxTray.classList.remove('is-locked');
  const sess = ensureActiveBoxSession();
  const cap = getIpBoxSlots(profile, activeIp.id);
  const expandCount = profile.buffs?.boxExpand || 0;
  // 隐藏卡盒多选入口（保留底层能力，主界面聚焦单包挑包验包）
  sess.multiMode = false;
  sess.selectedIndices.clear();

  const slotButtonsHtml = sess.slots
    .map((slot, idx) => {
      const isSelected = idx === sess.activeIdx;
      const isGod = Boolean(slot?.roll?.isGodPack);
      // 始终使用高亮色（highlight），杜绝深色 theme.color（如 OBSIDIAN #1d2336）与背景融合导致第2+包看不到选中边框
      const accent = isGod ? '#ffd454' : slot?.theme?.highlight || activeIp.accent || '#63ebb9';
      const peekTag = slot.shakes > 0 ? `已验×${slot.shakes}` : '未验';
      return `<button
        type="button"
        class="pbox-slot${isSelected ? ' active' : ''}${isGod ? ' is-god' : ''}${slot.shakes > 0 ? ' is-peeked' : ''}"
        data-box-slot="${idx}"
        style="--slot-accent:${accent}"
        aria-pressed="${String(isSelected)}"
        title="切换第 ${idx + 1} 包并摇包验包"
      >
        <span class="pbox-mini-foil" aria-hidden="true">
          <i class="pbox-mini-crimp"></i>
          <b class="pbox-mini-num">${idx + 1}</b>
        </span>
        <span class="pbox-slot-meta">
          <strong>第${idx + 1}包</strong>
          <em>${isGod ? '欧皇闪包' : peekTag}</em>
        </span>
      </button>`;
    })
    .join('');

  const addSlotHtml =
    cap < maxSlots
      ? `<button
          type="button"
          class="pbox-slot pbox-add-slot${expandCount > 0 ? ' can-expand' : ''}"
          data-box-expand="1"
          title="${expandCount > 0 ? `使用典藏扩盒令（持有 ×${expandCount}）扩容 IP 卡盒` : '集齐稀世「典藏扩盒令」可扩容槽位（上限 5 包，各 IP 独立）'}"
        >
          <span class="pbox-add-plus" aria-hidden="true">+</span>
          <span class="pbox-slot-meta">
            <strong>${expandCount > 0 ? '扩容' : `${cap}/${maxSlots}`}</strong>
            <em>${expandCount > 0 ? `×${expandCount}` : '扩盒令'}</em>
          </span>
        </button>`
      : '';

  const shortIpMap = { frieren: '芙莉莲', jjk: '咒术', kny: '鬼灭' };
  const boxIpTitle = activeIp.shortName || shortIpMap[activeIp.id] || activeIp.name.slice(0, 3);
  packBoxTray.innerHTML = `
    <div class="pbox-head">
      <span class="pbox-title">${boxIpTitle}盒 <em>${cap}/${maxSlots}</em></span>
    </div>
    <div class="pbox-list">${slotButtonsHtml}${addSlotHtml}</div>
  `;
  packBoxTray.hidden = false;
}

function selectPackBoxSlot(idx) {
  if ((stageState !== 'idle' && stageState !== 'enter') || tearState.p.to > 0.05) return;
  if (!isPackBoxUnlocked(profile)) return;
  const sess = ensureActiveBoxSession();
  if (idx < 0 || idx >= sess.slots.length) return;

  if (sess.multiMode) {
    if (sess.selectedIndices.has(idx)) {
      sess.selectedIndices.delete(idx);
      sound.call('click');
    } else {
      const maxCanPick = Math.min(sess.slots.length, profile.tickets || 0);
      if (sess.selectedIndices.size >= maxCanPick) {
        sound.call('boing');
        showPullBanner('TICKETS LIMIT', `当前卡包库存仅余 ${profile.tickets || 0} 包，最多同时勾选 ${maxCanPick} 包`, { durationMs: 2200 });
        return;
      }
      sess.selectedIndices.add(idx);
      sound.call('grab');
    }
    // 勾选同时切到该包预览封面，方便继续摇包验包
    if (idx !== sess.activeIdx) {
      sess.activeIdx = idx;
      const slot = sess.slots[idx];
      currentTheme = slot.theme;
      currentPackRoll = slot.roll;
      preloadPackAssets(currentPackRoll.entries);
      syncPackGodVisual();
      bgm.setGodMode(Boolean(currentPackRoll?.isGodPack));
      renderDevShakeInspector();
    }
    renderPackBoxTray();
    return;
  }

  if (idx === sess.activeIdx) {
    sound.call('grab');
    packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * 90;
    return;
  }

  const dir = idx > sess.activeIdx ? 1 : -1;
  sess.activeIdx = idx;
  sess.fussCount += 1;
  const slot = sess.slots[idx];
  currentTheme = slot.theme;
  currentPackRoll = slot.roll;
  preloadPackAssets(currentPackRoll.entries);
  voice.preloadForCards(currentPackRoll.entries.map((e) => e.def));
  syncPackGodVisual();
  bgm.setGodMode(Boolean(currentPackRoll?.isGodPack));
  sound.call('grab');

  if (!prefersReducedMotion) {
    packPose.x.x = dir * 150;
    packPose.y.x = -18;
    packPose.ry.x = -dir * 46;
    packPose.rz.x = dir * 9;
  }
  renderPackBoxTray();
  renderDevShakeInspector();
  maybeTriggerShopkeeperNag(sess);
}

function renderBoxExpandModal() {
  if (!boxExpandBody) return;
  const count = profile.buffs?.boxExpand || 0;
  const maxSlots = GAME_CONFIG.packBox?.maxSlots ?? 5;
  const unlocked = isPackBoxUnlocked(profile);
  const reqDays = GAME_CONFIG.packBox?.unlockLoginDays ?? 3;
  if (boxExpandSub) {
    boxExpandSub.textContent = `当前持有「典藏扩盒令」×${count} · 各 IP 卡盒容量独立（初始 2 包，上限 ${maxSlots} 包）`;
  }

  const ips = getAllIps();
  const cardsHtml = ips
    .map((ip) => {
      const cur = getIpBoxSlots(profile, ip.id);
      const isFull = cur >= maxSlots;
      const canExpand = count > 0 && !isFull;
      const pipsHtml = Array.from({ length: maxSlots }, (_, i) =>
        `<i class="bexp-pip${i < cur ? ' filled' : i === cur && canExpand ? ' next' : ''}"></i>`
      ).join('');

      return `<article class="bexp-ip-card${ip.id === activeIp.id ? ' is-current' : ''}" style="--ip-accent:${ip.accent || '#34d399'}">
        <div class="bexp-ip-head">
          <div class="bexp-ip-title-wrap">
            <span class="bexp-ip-dot" aria-hidden="true"></span>
            <div>
              <h3 class="bexp-ip-name">${ip.name} · 典藏卡盒</h3>
              <span class="bexp-ip-sub">${ip.enName}${ip.id === activeIp.id ? ' · 当前所在卡盒' : ''}</span>
            </div>
          </div>
          <span class="bexp-ip-cap">${cur} / ${maxSlots} 包</span>
        </div>
        <div class="bexp-pip-row" aria-label="当前容量 ${cur}/${maxSlots}">${pipsHtml}</div>
        <button type="button" class="dock-btn ${canExpand ? 'primary' : 'secondary'} bexp-confirm-btn" data-expand-ip="${ip.id}" ${canExpand ? '' : 'disabled'}>
          ${isFull ? '已达最大容量 (5/5)' : count <= 0 ? '缺少典藏扩盒令' : `扩容至 ${cur + 1} 包槽位`}
        </button>
      </article>`;
    })
    .join('');

  boxExpandBody.innerHTML = `
    <div class="bexp-hero-banner" data-item-type="boxExpand">
      <div class="workshop-icon-box" data-item-type="boxExpand">
        <i class="relic-halo" aria-hidden="true"></i>
        ${getBuffIconSvg('boxExpand', 30)}
      </div>
      <div class="bexp-hero-copy">
        <strong>稀世道具 · 典藏扩盒令（持有 ×${count}）</strong>
        <p>${
          unlocked
            ? '每次扩容仅对选中的单个 IP 卡包盒生效（各 IP 独立计数）。扩盒令可通过高难成就（集齐整套 / 满月 30 天签到）、星尘工坊 680 星尘炼成、NFC 极低概率奇迹共鸣或欧皇包天降获取。'
            : `提示：卡包盒将在累计签到满 ${reqDays} 天后于抽卡台开放，提前扩容的槽位也会永久为您保留！`
        }</p>
      </div>
    </div>
    <div class="bexp-grid">${cardsHtml}</div>
  `;
}

function openBoxExpandModal() {
  sound.call('click');
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  renderBoxExpandModal();
  boxExpandModal.hidden = false;
  syncMobileBottomNav();
}

packBoxTray?.addEventListener('click', (e) => {
  e.stopPropagation();
  const multiToggle = e.target.closest('[data-box-multi-toggle]');
  if (multiToggle) {
    const sess = ensureActiveBoxSession();
    sess.multiMode = !sess.multiMode;
    sess.selectedIndices.clear();
    if (sess.multiMode) {
      sess.selectedIndices.add(sess.activeIdx);
    }
    sound.call('click');
    renderPackBoxTray();
    return;
  }
  const openMultiBtn = e.target.closest('[data-box-open-multi]');
  if (openMultiBtn && !openMultiBtn.disabled) {
    const sess = ensureActiveBoxSession();
    const chosenIndices = [...sess.selectedIndices].sort((a, b) => a - b);
    if (chosenIndices.length === 1) {
      sess.multiMode = false;
      sess.selectedIndices.clear();
      sess.activeIdx = chosenIndices[0];
      const slot = sess.slots[sess.activeIdx];
      currentTheme = slot.theme;
      currentPackRoll = slot.roll;
      syncPackGodVisual();
      renderPackBoxTray();
      activateTearingFeedback();
      autoCompleteTear(0.28);
      return;
    }
    if (chosenIndices.length >= 2) {
      runMultiPackPull({ boxIndices: chosenIndices });
    }
    return;
  }
  const slotBtn = e.target.closest('[data-box-slot]');
  if (slotBtn) {
    selectPackBoxSlot(Number(slotBtn.dataset.boxSlot));
    return;
  }
  const addBtn = e.target.closest('[data-box-expand]');
  if (addBtn) {
    openBoxExpandModal();
  }
});

/* ---------- 五连抽 & 卡盒多选实景多包舞台（抽卡台实体排包 + 低阶自动飞入卡池 + 主界面叠放拖拽入池） ---------- */
function restoreSinglePackVisuals() {
  document.body.classList.remove('multi-stage-active');
  stageState = 'idle';
  packA11yBtn.disabled = false;
  if (packRenderer) {
    packRenderer.auraContainer.visible = true;
    packRenderer.backContainer.visible = true;
    packRenderer.frontContainer.visible = true;
    syncPackGodVisual();
  }
  updateHud();
}

function executeMultiPackBurst(plan) {
  const isBoxMulti = plan.mode === 'box' && Array.isArray(plan.boxIndices) && plan.boxIndices.length >= 2;
  const totalPacks = isBoxMulti ? plan.boxIndices.length : plan.count;

  const useArmedGodFirst = !isBoxMulti && armedGodBuff && (profile.buffs.god || 0) > 0;
  const neededTickets = useArmedGodFirst ? totalPacks - 1 : totalPacks;
  if ((profile.tickets || 0) < neededTickets) {
    sound.call('boing');
    showPullBanner('SUPPLY INSUFFICIENT', `库存不足：需要至少 ${neededTickets} 个卡包（当前余 ${profile.tickets || 0} 包）`, { durationMs: 2600 });
    return null;
  }

  stageState = 'multi-reveal';
  const sess = isPackBoxUnlocked(profile) ? ensureActiveBoxSession() : null;
  const wasNagged = Boolean(isBoxMulti && sess?.wasNaggedThisRound);
  hideShopkeeperBubble(false);

  const packsMeta = [];
  const lowCards = [];
  const stackCards = [];
  const unlockedAchMap = new Map();
  let firstPullFortune = null;
  let totalNew = 0;
  let totalDust = 0;
  let godCount = 0;
  let maxRank = 1;
  let topRarity = 'common';
  let topCard = null;
  let godBonusBoxExpand = false;
  let uidSeq = 0;

  for (let i = 0; i < totalPacks; i++) {
    const packState = getActivePackState();
    const consumeGod = i === 0 && useArmedGodFirst;
    const consumeLuck = i === 0 && armedLuckBuff && (profile.buffs.luck || 0) > 0;

    let roll;
    let packLabel;
    if (isBoxMulti && sess) {
      const slotIdx = plan.boxIndices[i];
      syncBoxSlotsWithPityAndWish(sess);
      const boxSlot = sess.slots[slotIdx];
      roll =
        boxSlot && !boxSlot.consumed
          ? boxSlot.roll
          : generatePackRoll(activePack, packState, {
              forceGod: false,
              luckBoost: consumeLuck,
              wishCardId: profile.wishes?.[activePack.id] || null,
            });
      if (boxSlot) boxSlot.consumed = true;
      packLabel = `卡盒 · 第 ${slotIdx + 1} 包`;
    } else {
      roll = generatePackRoll(activePack, packState, {
        forceGod: consumeGod,
        luckBoost: consumeLuck,
        wishCardId: profile.wishes?.[activePack.id] || null,
      });
      packLabel = `五连 · 第 ${i + 1} 包`;
    }

    const burstRes = settlePackBurst(profile, activePack, roll, {
      freeReroll: false,
      consumeLuck,
      consumeGod,
    });
    if (burstRes.firstPullFortune && !firstPullFortune) firstPullFortune = burstRes.firstPullFortune;
    if (burstRes.godBonusBoxExpand) godBonusBoxExpand = true;
    for (const a of burstRes.unlockedAchievements || []) unlockedAchMap.set(a.id, a);
    if (roll.isGodPack) godCount++;
    if (roll.maxRank > maxRank) {
      maxRank = roll.maxRank;
      topRarity = roll.topRarity;
    }

    preloadPackAssets(roll.entries);
    voice.preloadForCards(roll.entries.map((e) => e.def));

    roll.entries.forEach((entry, slotIndex) => {
      const unlockRes = unlockCardInProfile(profile, activePack.id, entry.def, entry.foilVariant);
      if (unlockRes.isNew) totalNew++;
      totalDust += unlockRes.stardustGain || 0;
      for (const a of unlockRes.unlockedAchievements || []) unlockedAchMap.set(a.id, a);
      const rank = RARITY_META[entry.def.rarity]?.rank || 1;
      // 多包连抽规则：等级 I (COMMON) 与等级 II (RARE) 均直接自动飞入旁侧卡池，
      // 等级 III (HOLO) 及以上高阶典藏卡以原生 3D WebGL 叠放于主舞台手翻
      const autoPool = rank <= 2;
      const cardRec = {
        uid: `mp-${++uidSeq}`,
        packIndex: i,
        slotIndex,
        packLabel,
        def: entry.def,
        foilVariant: entry.foilVariant,
        isNew: unlockRes.isNew,
        wishFulfilled: Boolean(unlockRes.wishFulfilled),
        stardustGain: unlockRes.stardustGain || 0,
        revealed: autoPool,
        rank,
      };
      if (!topCard || rank > topCard.rank || (rank === topCard.rank && entry.foilVariant && !topCard.foilVariant)) {
        topCard = cardRec;
      }
      if (autoPool) lowCards.push(cardRec);
      else stackCards.push(cardRec);
    });

    packsMeta.push({
      label: packLabel,
      isGodPack: roll.isGodPack,
      triggeredSoftPity: roll.triggeredSoftPity,
      triggeredHardPity: roll.triggeredHardPity,
    });
  }

  // 待翻手牌按稀有度由低到高叠放，把最高阶神迹卡留作压轴高潮！
  stackCards.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const af = a.foilVariant ? 1 : 0;
    const bf = b.foilVariant ? 1 : 0;
    return af - bf;
  });

  armedLuckBuff = false;
  armedGodBuff = false;
  devForceGodOnce = false;
  if (sess) {
    sess.multiMode = false;
    sess.selectedIndices.clear();
    sess.fussCount = 0;
    sess.lastNagLevel = 0;
    sess.wasNaggedThisRound = false;
    const usedThemes = sess.slots.filter((s) => !s.consumed).map((s) => s.theme);
    for (let idx = 0; idx < sess.slots.length; idx++) {
      if (sess.slots[idx]?.consumed) {
        const fresh = createFreshBoxSlot(usedThemes);
        usedThemes.push(fresh.theme);
        sess.slots[idx] = fresh;
      }
    }
    syncBoxSlotsWithPityAndWish(sess);
  }

  persistProfile({ immediate: true });
  updateHud();
  sound.call('burst', godCount > 0 || maxRank >= 6);
  if (godCount > 0) bgm.setGodMode(true);

  // WebGL 舞台同步释放震撼冲击波与彩屑光瀑
  if (!prefersReducedMotion && vfxRenderer) {
    const cx = vw * 0.5;
    const cy = vh * 0.45;
    const accentColor = maxRank >= 6 ? '#00f5d4' : godCount > 0 ? '#ffd454' : '#5ce6ff';
    vfxRenderer.pushShockRing({ x: cx, y: cy, r0: 44, r1: Math.min(vw, vh) * 0.48, age: 0, life: 0.5, color: accentColor, width: 4.5 });
    vfxRenderer.pushShockRing({ x: cx, y: cy, r0: 28, r1: Math.min(vw, vh) * 0.58, age: -0.06, life: 0.58, color: '#ff66dc', width: 2.8 });
    vfxRenderer.emitScreenSparks(cx, cy, {
      count: isCoarsePointer ? 32 : 56,
      colors: ['#00f5d4', '#ffd454', '#ffffff', '#5ce6ff', '#c084fc', '#ff66dc'],
      speedMin: 200,
      speedMax: 680,
      gravity: 520,
      lifeMin: 0.42,
      lifeMax: 0.9,
      scaleMin: 0.8,
      scaleMax: 1.6,
    });
    backdropRenderer?.triggerImpact(maxRank >= 6 ? 'live' : godCount > 0 ? 'secret' : 'ultra', prefersReducedMotion);
  }

  if (godBonusBoxExpand) {
    showPullBanner('✧ MIRACLE DROP · 稀世秘钥天降 ✧', '欧皇包触发奇迹共鸣 · 额外获得【典藏扩盒令 ×1】！', { durationMs: 4200, tier: 'live' });
  } else if (godCount > 0) {
    showPullBanner('✧ GOD PACK INSIDE ✧', `连拆命中欧皇全闪包 ×${godCount} · 稀有高阶卡已叠放主舞台！`, { durationMs: 3200, tier: 'god' });
  }

  pendingMultiPullMeta = {
    firstPullFortune,
    wasNagged,
    godCount,
    maxRank,
    unlockedAchievements: [...unlockedAchMap.values()],
    finalized: false,
  };

  return {
    mode: isBoxMulti ? 'box' : 'five',
    title: isBoxMulti ? `卡盒连拆 · ${totalPacks} 包` : '五连抽 · 25 张典藏',
    packCount: totalPacks,
    totalCards: lowCards.length + stackCards.length,
    lowCards,
    stackCards,
    totalNew,
    totalDust,
    godCount,
    maxRank,
    topRarity,
    topCard,
    packsMeta,
  };
}

const multiStage = createMultiStageController({
  layerEl: multiStageLayer,
  rackEl: multiPackRack,
  arenaEl: multiStackArena,
  poolEl: stageCardPool,
  flightEl: cardFlightLayer,
  sound,
  voice,
  isCoarsePointer,
  prefersReducedMotion,
  getActiveIp: () => activeIp,
  getActivePack: () => activePack,
  getCoverEmblem: () => coverEmblemImg,
  getTicketCount: () => profile?.tickets || 0,
  onBurstStaged: (plan) => executeMultiPackBurst(plan),
  onCancelStaged: () => {
    restoreSinglePackVisuals();
  },
  onAllCollected: () => {
    if (!pendingMultiPullMeta || pendingMultiPullMeta.finalized) return;
    pendingMultiPullMeta.finalized = true;
    const meta = pendingMultiPullMeta;
    if (meta.firstPullFortune) {
      setTimeout(() => showFortuneToast(meta.firstPullFortune), 360);
    }
    if (meta.wasNagged) {
      lastPullShopkeeperNagged = true;
      setTimeout(() => {
        triggerShopkeeperPullReaction({
          isGodPack: meta.godCount > 0,
          maxRank: meta.maxRank,
        });
      }, 520);
    }
    if (meta.unlockedAchievements.length > 0) {
      setTimeout(() => announceNewAchievements(meta.unlockedAchievements), 860);
    }
  },
  onInspectCard: (cardId) => {
    setAppView('gallery', cardId);
  },
  onPullFiveAgain: () => {
    if ((profile.tickets || 0) < 5) {
      sound.call('boing');
      return;
    }
    runMultiPackPull({ count: 5, allowFromComplete: true });
  },
  onExitToSingle: () => {
    pendingMultiPullMeta = null;
    document.body.classList.remove('multi-stage-active');
    enterFreshPack();
  },
});

function runMultiPackPull({ count = 5, boxIndices = null, allowFromComplete = false } = {}) {
  const canStart =
    stageState === 'idle' ||
    stageState === 'enter' ||
    (allowFromComplete && stageState === 'multi-reveal');
  if (!canStart || tearState.p.to > 0.05) return;

  const isBoxMulti = Array.isArray(boxIndices) && boxIndices.length >= 2;
  const totalPacks = isBoxMulti ? boxIndices.length : count;

  const useArmedGodFirst = !isBoxMulti && armedGodBuff && (profile.buffs.god || 0) > 0;
  const neededTickets = useArmedGodFirst ? totalPacks - 1 : totalPacks;
  if ((profile.tickets || 0) < neededTickets) {
    sound.call('boing');
    showPullBanner('SUPPLY INSUFFICIENT', `库存不足：需要至少 ${neededTickets} 个卡包（当前余 ${profile.tickets || 0} 包）`, { durationMs: 2600 });
    return;
  }

  closeAllModals();
  clearTimeout(enterTimer);
  clearStageCards();
  stageState = 'multi-staged';
  document.body.classList.add('multi-stage-active');
  packA11yBtn.disabled = true;
  if (fivePullBtn) fivePullBtn.hidden = true;
  if (singleNextBtn) singleNextBtn.hidden = true;
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  buffBar.hidden = true;
  companionWhisper.hidden = true;
  if (packBoxTray) packBoxTray.hidden = true;
  document.body.classList.remove('has-pack-box');
  if (devShakeInspector) devShakeInspector.hidden = true;
  syncStageLobbyHud();
  hideShopkeeperBubble(false);

  const sess = isPackBoxUnlocked(profile) ? ensureActiveBoxSession() : null;
  const themes = activePack.themes || [];
  const fallbackTheme = themes[0] || currentTheme;
  const packSpecs = Array.from({ length: totalPacks }, (_, idx) => {
    if (isBoxMulti && sess) {
      const slotIdx = boxIndices[idx];
      const slot = sess.slots[slotIdx];
      const isGod = Boolean(slot?.roll?.isGodPack);
      return {
        slotNum: slotIdx + 1,
        label: `卡盒 · 第${slotIdx + 1}包`,
        theme: slot?.theme || fallbackTheme,
        isGod,
      };
    }
    const th = themes[idx % Math.max(1, themes.length)] || fallbackTheme;
    const isGod = idx === 0 && useArmedGodFirst;
    return {
      slotNum: idx + 1,
      label: isGod ? '欧皇全闪包' : `第 ${idx + 1} 包`,
      theme: th,
      isGod,
    };
  });

  multiStage.resize(vw, vh, packWidth, packHeight, baseCardWidth);
  multiStage.stagePacks({
    mode: isBoxMulti ? 'box' : 'five',
    count: totalPacks,
    boxIndices: isBoxMulti ? boxIndices : null,
    title: isBoxMulti ? `卡盒连选 · ${totalPacks} 包待拆` : `五连抽 · 5 包已就位`,
    packSpecs,
  });
  syncImmersiveChrome();
}

fivePullBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  runMultiPackPull({ count: 5 });
});

/* ---------- 开发版专属：摇包音效与 1×1 荧光像素粒子核查面板（正式构建完全隐藏） ---------- */
function renderDevShakeInspector() {
  if (!GAME_CONFIG.debugTools || !devShakeInspector || !devShakeBody) return;
  const visibleOnStage = appView === 'pack' && (stageState === 'enter' || stageState === 'idle');
  devShakeInspector.hidden = !visibleOnStage;
  if (!visibleOnStage || devShakePanel?.hidden) return;

  const entries = currentPackRoll?.entries || [];
  const counts = {};
  for (const r of RARITY_ORDER) counts[r] = 0;
  for (const e of entries) {
    const r = e?.def?.rarity || 'common';
    counts[r] = (counts[r] || 0) + 1;
  }

  const cardsHtml = entries
    .map((e, i) => {
      const r = e?.def?.rarity || 'common';
      const pal = PEEK_PIXEL_PALETTE[r] || PEEK_PIXEL_PALETTE.common;
      const cn = (e?.def?.trait || '').split('·')[0].trim() || e?.def?.name || '';
      return `<span class="dev-ins-card" style="--ins-col:${pal.hex}">
        <i class="dev-ins-dot"></i>
        <b>#${i + 1} ${RARITY_META[r].label}</b>
        <span>${cn}${e?.foilVariant ? ' · ' + e.foilVariant.label : ''}</span>
      </span>`;
    })
    .join('');

  const breakdownHtml = RARITY_ORDER.filter((r) => counts[r] > 0)
    .map((r) => {
      const pal = PEEK_PIXEL_PALETTE[r];
      return `<span class="dev-ins-chip" style="--ins-col:${pal.hex}"><i class="dev-ins-dot"></i>${pal.label} ×${counts[r] * 20}</span>`;
    })
    .join('');

  const sfxLogHtml = lastShakeTelemetry?.triggered?.length
    ? lastShakeTelemetry.triggered
        .map((t, i) => {
          const pal = PEEK_PIXEL_PALETTE[t.rarity] || PEEK_PIXEL_PALETTE.common;
          return `<span class="dev-ins-chip" style="--ins-col:${pal.hex}">#${i + 1} ${RARITY_META[t.rarity]?.label || t.rarity} (+${t.delayMs}ms)</span>`;
        })
        .join('')
    : '<span class="dev-ins-muted">点击「摇包验包」后显示本次随机触发的 1~3 张卡片音效与延迟</span>';

  const testBtnsHtml = RARITY_ORDER.map((r) => {
    const pal = PEEK_PIXEL_PALETTE[r];
    return `<button type="button" class="dev-ins-test-btn" data-dev-peek-tier="${r}" style="--ins-col:${pal.hex}">
      <i class="dev-ins-dot"></i><span>${RARITY_META[r].rank}阶·${pal.label}</span>
    </button>`;
  }).join('');

  devShakeBody.innerHTML = `
    <div class="dev-ins-sec">
      <div class="dev-ins-label">当前卡包透视（共 ${entries.length} 张 · 每次摇包总粒子 ${entries.length * 20} 颗）：</div>
      <div class="dev-ins-cards">${cardsHtml}</div>
    </div>
    <div class="dev-ins-sec">
      <div class="dev-ins-label">预计溢出 1×1 荧光微粒配色分布（每卡 20 颗）：</div>
      <div class="dev-ins-row">${breakdownHtml}</div>
    </div>
    <div class="dev-ins-sec">
      <div class="dev-ins-label">最近一次摇包触发卡片音效（随机 1~3 张，0.1~0.2s 错峰）：</div>
      <div class="dev-ins-row">${sfxLogHtml}</div>
    </div>
    <div class="dev-ins-sec">
      <div class="dev-ins-label">逐阶单测（仅播放该等级音效 + 发射 20 颗对应色微粒）：</div>
      <div class="dev-ins-test-grid">${testBtnsHtml}</div>
    </div>
  `;
}

if (GAME_CONFIG.debugTools) {
  devShakeToggleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = devShakePanel.hidden;
    devShakePanel.hidden = !willOpen;
    devShakeToggleBtn.setAttribute('aria-expanded', String(willOpen));
    devShakeInspector?.classList.toggle('is-open', willOpen);
    if (willOpen) renderDevShakeInspector();
  });
  devShakeBody?.addEventListener('click', (e) => {
    e.stopPropagation();
    const btn = e.target.closest('[data-dev-peek-tier]');
    if (!btn) return;
    const tier = btn.dataset.devPeekTier;
    if (!tier) return;
    const swing = Math.random() < 0.5 ? -1 : 1;
    packPose.rz.v += swing * 190;
    packPose.x.v += swing * 240;
    squeezeSpring.v += 9;
    const res = sound.call('peekTestRarity', tier);
    vfxRenderer.emitSingleRarityTestParticles(tier, tearVertices);
    lastShakeTelemetry = res || { triggered: [{ rarity: tier, delayMs: 10 }] };
    renderDevShakeInspector();
  });
}

shopkeeperCloseBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  hideShopkeeperBubble();
});

boxExpandBody?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-expand-ip]');
  if (!btn || btn.disabled) return;
  const ipId = btn.dataset.expandIp;
  const res = expandIpPackBox(profile, ipId);
  if (!res.ok) {
    sound.call('boing');
    showPullBanner('PACK BOX EXPAND', res.reason, { durationMs: 2400 });
    return;
  }
  sound.call('cardFlip', 'secret', 2);
  persistProfile({ immediate: true });
  if (ipId === activeIp.id) {
    ensureActiveBoxSession();
  }
  updateHud();
  renderPackBoxTray();
  renderBoxExpandModal();
  const targetIp = getAllIps().find((x) => x.id === ipId);
  showPullBanner(
    'PACK BOX EXPANDED · 卡盒扩容成功',
    `【${targetIp?.name || ipId}】卡包盒已永久扩容至 ${res.slots} / ${res.maxSlots} 个可选卡包槽位！`,
    { durationMs: 3200, tier: 'secret' }
  );
  if (res.unlockedAchievements?.length > 0) {
    setTimeout(() => announceNewAchievements(res.unlockedAchievements), 900);
  }
});

closeBoxExpandBtn?.addEventListener('click', () => {
  sound.call('click');
  closeSubModal(boxExpandModal);
});
boxExpandBackdrop?.addEventListener('click', () => {
  closeSubModal(boxExpandModal);
});

function updateHud() {
  const packState = getActivePackState();
  const poolSize = activePack.cards.length;
  const unlockedCount = Object.keys(packState.owned).length;
  binderCountEl.textContent = `${unlockedCount} / ${poolSize}`;
  if (mTabBinderBadge) mTabBinderBadge.textContent = `${unlockedCount}/${poolSize}`;
  if (mTabPackBadge) mTabPackBadge.textContent = String(profile.tickets || 0);
  binderBtn.style.setProperty('--binder-pct', `${Math.round((unlockedCount / Math.max(1, poolSize)) * 100)}%`);
  const hasWish = Boolean(profile.wishes?.[activePack.id]);
  binderKicker.textContent =
    (profile.buffs.selector || 0) > 0
      ? '典藏·自选'
      : hasWish
        ? '典藏·定轨'
        : '典藏册';

  // 卡包库存（无 20 上限限制）
  const ticketQty = Math.max(0, Number(profile.tickets) || 0);
  if (ticketCountText) ticketCountText.textContent = `${ticketQty} 包`;
  if (supplyBadge) supplyBadge.classList.toggle('empty', ticketQty <= 0);
  if (stageStockVal) stageStockVal.textContent = String(ticketQty);
  stageStockPill?.classList.toggle('empty', ticketQty <= 0);

  // 星尘余额、成就计数与五阶藏家头衔纹章
  const dustDisplay = String(profile.stardust || 0);
  stardustTopVal.textContent = dustDisplay;
  if (workshopHeaderDustVal) workshopHeaderDustVal.textContent = dustDisplay;
  const achDone = Object.keys(profile.achievements).length;
  achCountLabel.textContent = `${achDone}/${ACHIEVEMENTS.length}`;

  const rankInfo = getCollectorRankInfo(profile);
  topRankCrest.innerHTML = getRankCrestSvg(rankInfo.current.level, 17);
  const cloudUser = cloudSync.getUser();
  accountLabel.textContent = cloudUser ? cloudUser.displayName : rankInfo.current.title;

  // 大小保底极简文字说明（去除进度条与点阵）
  const softMax = GAME_CONFIG.pity.soft.threshold;
  const hardMax = GAME_CONFIG.pity.hard.threshold;
  const softCur = clamp(packState.pity.soft || 0, 0, softMax - 1);
  const hardCur = clamp(packState.pity.hard || 0, 0, hardMax - 1);
  const softRem = Math.max(1, softMax - softCur);
  const hardRem = Math.max(1, hardMax - hardCur);
  const topRar = getPackTopRarity(activePack);
  const topShort = topRar === 'live' ? 'LIVE' : '秘藏';

  const isGodReady = armedGodBuff || devForceGodOnce || Boolean(currentPackRoll?.isGodPack && (stageState === 'enter' || stageState === 'idle') && armedGodBuff);

  let simplePityLabel = `再抽 ${softRem} 包必出鎏金 · 再抽 ${hardRem} 包必出${topShort}`;
  if (isGodReady) {
    simplePityLabel = '欧皇全闪包已装填 · 必出全高罕';
  } else if (hardRem === 1) {
    simplePityLabel = `本包必出 ${topShort}`;
  } else if (softRem === 1) {
    simplePityLabel = `本包必出鎏金 · 再抽 ${hardRem} 包必出${topShort}`;
  }

  if (stagePityText) {
    stagePityText.textContent = simplePityLabel;
    stagePityText.classList.toggle('is-ready', isGodReady || hardRem === 1 || softRem === 1);
  }
  if (pityTextEl) pityTextEl.textContent = simplePityLabel;
  if (hardPityText) hardPityText.textContent = hardRem === 1 ? `本包必出${topShort}` : `再抽 ${hardRem} 包必出${topShort}`;

  renderBuffQuickBar();
  syncIdleHintAndShakeBtn();
  syncStageLobbyHud();
  syncCompanionWhisper();
  syncTopShareButton();
  multiStage.refreshTicketDisplay();
}

function syncTopShareButton() {
  if (!topShareBtn) return;
  if (appView === 'gallery') {
    topShareBtn.hidden = true;
    return;
  }
  topShareBtn.hidden = false;
  const shareQuota = getWeeklyShareStatus(profile);
  const todayBuffs = getTodayObtainedBuffs(profile);
  const inboxCount = profile.share?.inbox?.length || 0;
  const canShareToday = shareQuota.canShare && todayBuffs.length > 0;
  const isSpreadRevealed = stageState === 'spread' && cards.some((c) => c.revealed);

  topShareBtn.classList.toggle('is-ready', canShareToday || inboxCount > 0);
  topShareBtn.classList.toggle('is-highlight', isSpreadRevealed);
  if (topShareDot) topShareDot.hidden = !(canShareToday || inboxCount > 0);
  if (mShareDot) mShareDot.hidden = !(canShareToday || inboxCount > 0);
  if (mTabWorkshopDot) mTabWorkshopDot.hidden = !(canShareToday || inboxCount > 0);
  if (mpShareDot) mpShareDot.hidden = !(canShareToday || inboxCount > 0);
  syncMobileMenuState();

  if (inboxCount > 0) {
    topShareBtn.title = `有 ${inboxCount} 份好友好运 Buff 待领取 · 点击查看好运分享`;
  } else if (canShareToday) {
    topShareBtn.title = '今日已获得可分享 Buff · 点击分享今日好运 Buff 给好友';
  } else if (shareQuota.canShare) {
    topShareBtn.title = '分享今日好运 Buff · 好友好运收件箱';
  } else {
    topShareBtn.title = `本周已分享好运（${shareQuota.resetLabel}后刷新）· 查看好友收件箱`;
  }
}

function syncIdleHintAndShakeBtn() {
  if (stageState !== 'enter' && stageState !== 'idle') return;
  if (isTearing) return;
  const canOpen = canOpenCurrentPack();
  if (shakeBtn) {
    shakeBtn.hidden = false;
    shakeBtn.disabled = !canOpen;
  }
  gestureHint.hidden = true;
  // 五连抽入口在主大厅保持隐藏（多包底层与修复后的演出保持就绪）
  if (fivePullBtn) {
    fivePullBtn.hidden = true;
  }
  renderPackBoxTray();
  renderDevShakeInspector();
}

function updateDockButtons() {
  if (stageState !== 'spread') return;
  const unrevealed = cards.filter((c) => !c.revealed);
  const inMobileStack = isMobileStackLayout() && singleMobilePhase === 'stack' && singleStackOrder.length > 0;

  if (inMobileStack) {
    // 移动端单卡叠翻态：去除底部翻卡/全览按钮，玩家直接轻点/滑动卡牌交互，翻完第 5 张后再次轻点自动进入 5 卡总览
    if (singleNextBtn) singleNextBtn.hidden = true;
    flipAllBtn.hidden = true;
    regretBtn.hidden = true;
    againBtn.hidden = true;
    syncSingleStageHud();
    return;
  }

  if (singleNextBtn) singleNextBtn.hidden = true;
  flipAllBtn.classList.remove('secondary');
  flipAllBtn.classList.add('primary');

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
  syncSingleStageHud();
}

/* ---------- 摇一摇验包 ---------- */
function nudgeNoTicketsFeedback() {
  sound.call('boing');
  packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * 140;
  packPose.y.v -= 110;
  showPullBanner(
    'DAILY SUPPLY · 0 包',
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

  const { maxRank, isGodPack, entries } = currentPackRoll;
  const cardRarities = entries.map((e) => e?.def?.rarity || 'common');

  const swingSign = Math.random() < 0.5 ? -1 : 1;
  packPose.rz.v += swingSign * (230 + maxRank * 32);
  packPose.x.v += swingSign * 330;
  packPose.y.v -= 185;
  packPose.rx.v += 80;
  squeezeSpring.v += 12;

  const shakeIntensity = isGodPack ? 1.2 : 0.92 + maxRank * 0.05;
  lastShakeTelemetry = sound.call('shake', cardRarities, isGodPack, shakeIntensity) || null;

  if (shakeBtn) {
    shakeBtn.classList.remove('is-shaking');
    void shakeBtn.offsetWidth;
    shakeBtn.classList.add('is-shaking');
  }

  // 撕裂线左右两端实时追踪移动卡包，逸出 5×20 = 100 颗 1×1 荧光像素微粒
  packRenderer.setPeekAura(null, false);
  vfxRenderer.emitTearEndPixelParticles(entries, tearVertices);

  // 卡包盒计数与老板催促彩蛋检测
  if (isPackBoxUnlocked(profile)) {
    const sess = ensureActiveBoxSession();
    const activeSlot = sess.slots[sess.activeIdx];
    if (activeSlot) activeSlot.shakes = (activeSlot.shakes || 0) + 1;
    sess.fussCount += 1;
    renderPackBoxTray();
    maybeTriggerShopkeeperNag(sess);
  }
  renderDevShakeInspector();

  const shakeAchs = recordActivityStat(profile, 'shakeCount', 1);
  if (shakeAchs.length > 0) {
    persistProfile();
    updateHud();
    announceNewAchievements(shakeAchs);
  }

  gestureHint.hidden = true;
}

/* ---------- 手机物理摇一摇体感验包驱动 ---------- */
function syncMotionShakeUi(state) {
  if (!mpMotionShakeBtn) return;
  const st = state || motionShakeCtrl?.getState();
  if (!st) return;
  mpMotionShakeBtn.classList.toggle('is-on', Boolean(st.enabled));
  if (mpMotionShakePill) {
    mpMotionShakePill.textContent = st.enabled
      ? '已开启'
      : st.permissionState === 'insecure'
        ? '需HTTPS'
        : st.permissionState === 'unsupported'
          ? '仅手机端'
          : st.permissionState === 'denied'
            ? '未授权'
            : '点击开启';
  }
  if (mpMotionShakeLabel) {
    mpMotionShakeLabel.textContent = '摇手机验包';
  }
}

const motionShakeCtrl = createMotionShakeController({
  canTrigger: () =>
    appView === 'pack' &&
    !isAnyModalOpen() &&
    !multiStage.isActive() &&
    (stageState === 'idle' || stageState === 'enter') &&
    tearState.p.to <= 0.05 &&
    canOpenCurrentPack(),
  onShake: () => {
    shakePackPeek();
  },
  onStatusChange: (st) => {
    syncMotionShakeUi(st);
  },
});
syncMotionShakeUi();

mpMotionShakeBtn?.addEventListener('click', async () => {
  sound.call('click');
  const st = motionShakeCtrl.getState();
  if (st.enabled) {
    motionShakeCtrl.disable();
    showPullBanner('MOTION SENSOR', '已关闭手机体感摇一摇验包，仍可随时点击按钮验包', { durationMs: 2000 });
    return;
  }
  const res = await motionShakeCtrl.requestAndEnable();
  if (res.ok) {
    try {
      navigator.vibrate?.([14, 18, 14]);
    } catch {}
    showPullBanner('MOTION SHAKE READY', '已开启摇手机验包！回到拆包台晃动手腕即可直接验包', {
      durationMs: 2400,
      tier: 'ultra',
    });
  } else {
    showPullBanner('MOTION SENSOR', res.reason || '当前设备无法开启摇手机验包', { durationMs: 2600 });
  }
});

/* ---------- 5 卡出包、螺旋轨迹、扇形排布与悬念翻牌 ---------- */
function getMobileOrderIdx(cardObj) {
  const idx = singleStackOrder.indexOf(cardObj);
  return idx >= 0 ? idx : cardObj.slot;
}

function computeFanSlot(cardObj) {
  const total = cards.length || 5;
  const offsetIdx = cardObj.slot - (total - 1) / 2;
  const cardH = baseCardWidth / CARD_ASPECT;

  if (isMobileStackLayout()) {
    const orderIdx = getMobileOrderIdx(cardObj);

    // 阶段 1：超大沉浸 3D 主卡居中叠翻（卡面精确居中于屏中央，左上方留足说话人 + 声音图标空间）
    if (singleMobilePhase === 'stack') {
      const availH = Math.max(260, vh - 128);
      const heroZ = 110;
      const heroPersp = PERSPECTIVE / (PERSPECTIVE - heroZ);
      const heroW = Math.min(vw * 0.82, availH * 0.90 * CARD_ASPECT, 348);
      const heroScale = heroW / (baseCardWidth * heroPersp);
      const targetScreenY = vh * 0.5;
      const heroY = (targetScreenY - vh * 0.4) / heroPersp - vh * 0.1;

      if (orderIdx < singleStackCursor) {
        return {
          x: -vw * 1.15,
          y: heroY - 36,
          z: heroZ + 20,
          rz: -20,
          s: heroScale * 0.78,
          isDismissed: true,
        };
      }
      const depth = orderIdx - singleStackCursor;
      return {
        x: depth * 5.5,
        y: heroY + depth * 5.5,
        z: heroZ - depth * 34,
        rz: depth * 1.9,
        s: heroScale * Math.max(0.84, 1 - depth * 0.032),
        isDismissed: false,
      };
    }

    // 阶段 2：零遮挡「上 3 基础 + 下 2 放大高罕」结算总览阵（z=0 严格像素对齐，0 重叠、0 截断）
    const topSafe = 66;
    const botSafe = 86;
    const netH = Math.max(300, vh - topSafe - botSafe);
    const gapY = 12;
    const gapXTop = 8;
    const gapXBot = 12;

    let wTop = Math.min((vw - 20 - gapXTop * 2) / 3, netH * 0.43 * CARD_ASPECT);
    let hTop = wTop / CARD_ASPECT;
    let wBot = Math.min((vw - 24 - gapXBot) / 2, netH * 0.52 * CARD_ASPECT);
    let hBot = wBot / CARD_ASPECT;

    const totalH = hTop + gapY + hBot;
    if (totalH > netH) {
      const shrink = netH / totalH;
      wTop *= shrink;
      hTop *= shrink;
      wBot *= shrink;
      hBot *= shrink;
    }

    const blockTopY = topSafe + (netH - (hTop + gapY + hBot)) * 0.5;
    const rowTopScreenY = blockTopY + hTop * 0.5;
    const rowBotScreenY = blockTopY + hTop + gapY + hBot * 0.5;

    if (orderIdx < 3) {
      const col = orderIdx - 1; // -1, 0, +1
      return {
        x: col * (wTop + gapXTop),
        y: rowTopScreenY - vh * 0.5,
        z: 0,
        rz: col * 1.2,
        s: wTop / baseCardWidth,
        isDismissed: false,
      };
    }
    const botCol = orderIdx === 3 ? -0.5 : 0.5;
    return {
      x: botCol * (wBot + gapXBot),
      y: rowBotScreenY - vh * 0.5,
      z: 0,
      rz: botCol * 1.6,
      s: wBot / baseCardWidth,
      isDismissed: false,
    };
  }

  const sW = (vw - 48) / (baseCardWidth * (1 + (total - 1) * 1.08));
  const sH = (vh * 0.58) / cardH;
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
    y: -vh * 0.02 + offsetIdx * offsetIdx * (isTight ? 9 : 5) * s,
    z: isTight ? offsetIdx * 40 : 0,
    rz: offsetIdx * (isTight ? 7 : 2),
    s,
    isDismissed: false,
  };
}

function refreshMobileStackLayout() {
  for (const c of cards) {
    c.fan = computeFanSlot(c);
    if (c.phase === 'fanned') {
      c.view.container.visible = true;
    }
  }
  updateDockButtons();
}

function transitionSingleMobileToGrid() {
  if (singleMobilePhase === 'grid') return;
  singleMobilePhase = 'grid';
  singleStackSwipe = null;
  // 确保 5 张卡全部翻开并优雅滑入 3+2 零遮挡总览阵
  const pending = singleStackOrder.filter((c) => !c.revealed);
  pending.forEach((c, idx) => {
    setTimeout(() => {
      if (cards.includes(c) && !c.revealed) {
        flipCard(c, { silentBanner: idx < pending.length - 1 });
      }
    }, idx * 95);
  });
  for (const c of cards) {
    c.view.container.visible = true;
    for (const k of Object.keys(c.pose)) c.pose[k].configure(0.46, 0.24);
  }
  refreshMobileStackLayout();
}

function advanceSingleMobileStack() {
  if (!isMobileStackLayout() || singleMobilePhase !== 'stack' || stageState !== 'spread') return;
  const cur = singleStackOrder[singleStackCursor];
  if (!cur) {
    transitionSingleMobileToGrid();
    return;
  }
  if (!cur.revealed) {
    triggerChoreographedFlip(cur, { withAutoPressSink: !cur.isAnticipating });
    return;
  }
  sound.call('cardSwipe', -0.45);
  if (singleStackCursor < singleStackOrder.length - 1) {
    singleStackCursor += 1;
    refreshMobileStackLayout();
  } else {
    transitionSingleMobileToGrid();
  }
}

function emitCardInwardChargeVfx(cardObj) {
  if (!cardObj || !vfxRenderer || prefersReducedMotion) return;
  const p = cardObj.pose;
  const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
  const cardScreenW = baseCardWidth * p.s.x * persp;
  vfxRenderer.emitInwardCharge(sx, sy, cardScreenW);
}

function startCardPressSink(cardObj) {
  if (!cardObj || cardObj.revealed || cardObj.isAnticipating) return;
  pressedCard = cardObj;
  cardObj.pressState = { active: true, downAt: clockSec };
  sound.call('cardPressCharge', cardObj.slot);
  emitCardInwardChargeVfx(cardObj);
  try {
    navigator.vibrate?.(8);
  } catch {}
}

function releasePressedCard() {
  if (pressedCard) {
    pressedCard.pressState = null;
    pressedCard = null;
  }
}

function triggerChoreographedFlip(
  cardObj,
  { instant = false, silentBanner = false, withAutoPressSink = false } = {}
) {
  if (!cardObj || cardObj.revealed) return;
  if (pressedCard === cardObj) pressedCard = null;
  runCardFlipChoreography(cardObj, {
    instant,
    prefersReducedMotion,
    getClockSec: () => clockSec,
    isStillValid: () => cards.includes(cardObj),
    withAutoPressSink,
    onPressSinkStart: (c) => {
      sound.call('cardPressCharge', c.slot);
      emitCardInwardChargeVfx(c);
    },
    onRebound: (c) => {
      if (!prefersReducedMotion) {
        c.pose.z.v += 280;
        c.pose.s.v += 0.34;
        c.pose.y.v -= 70;
      }
    },
    onEscalationStart: (c, plan) => {
      sound.call('cardAnticipateSwell', c.def.rarity, plan.totalMs / 1000, c.slot);
    },
    onStageStep: (c, step, stepIdx) => {
      sound.call('cardAnticipateStep', step.rarity, stepIdx, c.slot);
      const p = c.pose;
      const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
      const cardScreenW = baseCardWidth * p.s.x * persp;
      vfxRenderer?.spawnEscalationPulse(sx, sy, cardScreenW, step.rarity, stepIdx);
      if (!prefersReducedMotion) {
        c.pose.z.v += 95 + stepIdx * 42;
      }
    },
    onCommitFlip: (c) => {
      flipCard(c, { silentBanner });
    },
  });
}

function flipCard(cardObj, { silentBanner = false } = {}) {
  if (!cardObj || cardObj.revealed) return;
  cancelCardChoreography(cardObj);
  if (pressedCard === cardObj) pressedCard = null;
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

  // Tier III+ (HOLO / ULTRA / SECRET / LIVE) 卡翻面后触发角色台词语音与电影感字幕
  if (getCardVoiceEntry(def)) {
    const flippedCardRef = cardObj;
    setTimeout(() => {
      if (cards.includes(flippedCardRef) && appView === 'pack') {
        voice.playCardVoice(def);
      }
    }, 240);
  }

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
        { durationMs: 2200, tier: 'ultra' }
      );
    }
  }
  if (unlockedAchievements.length > 0) {
    announceNewAchievements(unlockedAchievements);
  }

  // 当本包所有 5 张卡都翻开后：触发今日首抽签票（自动避让语音与成就）& 老板抽卡反应彩蛋
  if (cards.every((c) => c.revealed)) {
    if (pendingFortune) {
      const fortuneToShow = pendingFortune;
      pendingFortune = null;
      setTimeout(() => {
        showFortuneToast(fortuneToShow);
      }, 620);
    }
    if (lastPullShopkeeperNagged) {
      const isGod = Boolean(currentPackRoll?.isGodPack);
      const maxRk = currentPackRoll?.maxRank || 1;
      setTimeout(() => {
        triggerShopkeeperPullReaction({ isGodPack: isGod, maxRank: maxRk });
      }, 520);
    }
  }

  cardObj.lastPullMeta = { isNew, stardustGain, wishFulfilled };
  syncTopShareButton();
  updateDockButtons();
}

function scheduleCardAutoFlipIfCommon() {
  // 零剧透设计：5 张未翻卡保持完全一致的未知感，取消低阶卡落地自动翻面
}

function clearStageCards() {
  pressedCard = null;
  for (const c of cards) {
    cancelCardChoreography(c);
    c.view.destroy();
  }
  cards = [];
  singleStackOrder = [];
  singleStackCursor = 0;
  singleStackSwipe = null;
  singleMobilePhase = 'grid';
  cardsContainer.removeChildren();
  zoomedCard = null;
  kbFocusedSlot = -1;
  voice.stop();
  syncTopShareButton();
  syncSingleStageHud();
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
    const slotIdx = entries.length - 1 - idx;
    const view = new Card3DView(def, {
      foilVariant,
      packBrand: activePack.brand,
      isCoarsePointer,
      cardW: baseCardWidth,
      vw,
      vh,
      animateReveal: !prefersReducedMotion,
      onBadgeIgnite: ({ sx, sy, def: ignitedDef }) => {
        sound.call('badgeDing', ignitedDef.rarity, slotIdx);
        vfxRenderer?.spawnBadgeIgnite(sx, sy, ignitedDef.rarity);
      },
      onGlintSweep: ({ def: glintDef }) => {
        sound.call('foilGlintSweep', glintDef.rarity, slotIdx);
      },
    });

    const cardObj = {
      view,
      def,
      foilVariant,
      idx,
      slot: slotIdx,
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

  // 按稀有度升序构建移动端叠翻/3+2 排序队列（前 3 张常规铺垫，后 2 张最高罕压轴 & 结算底排放大）
  singleStackOrder = [...cards].sort((a, b) => {
    const scoreA = (RARITY_META[a.def.rarity]?.rank || 1) * 10 + (a.foilVariant ? 2 : 0);
    const scoreB = (RARITY_META[b.def.rarity]?.rank || 1) * 10 + (b.foilVariant ? 2 : 0);
    return scoreA !== scoreB ? scoreA - scoreB : a.slot - b.slot;
  });
  singleStackCursor = 0;
  singleMobilePhase = isMobileStackLayout() ? 'stack' : 'grid';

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
        if (c.pose[k]) c.pose[k].x = c.pose[k].to = val;
      }
      if (
        RARITY_META[c.def.rarity].autoFlip &&
        !c.foilVariant &&
        (!isMobileStackLayout() || singleStackOrder[0] === c)
      ) {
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

  if (isMobileStackLayout() && singleMobilePhase === 'stack') {
    const topCard = singleStackOrder[singleStackCursor];
    if (!topCard || topCard.phase !== 'fanned') return null;
    const p = topCard.pose;
    const persp = PERSPECTIVE / Math.max(200, PERSPECTIVE - p.z.x);
    const w = baseCardWidth * p.s.x * persp;
    const h = w / CARD_ASPECT;
    const cx = vw * 0.5 + p.x.x * persp;
    const cy = vh * 0.4 + (vh * 0.1 + p.y.x) * persp;
    const hx = (px - cx) / w + 0.5;
    const hy = (py - cy) / h + 0.5;
    topCard.hx = clamp(hx, 0, 1);
    topCard.hy = clamp(hy, 0, 1);
    return hx >= -0.04 && hx <= 1.04 && hy >= -0.04 && hy <= 1.04 ? topCard : null;
  }

  let picked = null;
  for (const c of cards) {
    if (c.phase !== 'fanned' || c.fan?.isDismissed) continue;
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
    wasMultiActiveBeforeGallery = multiStage.isActive();
    appView = 'gallery';
    document.body.classList.remove('multi-stage-active');
    document.body.classList.add('view-gallery');
    zoomedCard = null;
    pullBanner.hidden = true;
    fortuneToast.hidden = true;
    companionWhisper.hidden = true;
    if (packBoxTray) packBoxTray.hidden = true;
    document.body.classList.remove('has-pack-box');
    if (devShakeInspector) devShakeInspector.hidden = true;
    syncStageLobbyHud();
    multiStage.setHiddenForView(true);
    hideShopkeeperBubble(false);
    packSceneLayer.visible = false;
    bottomChrome.hidden = true;
    navPackBtn.classList.remove('active');
    navGalleryBtn.classList.add('active');
    syncTopShareButton();
    syncImmersiveChrome();
    galleryStudio.open(cardId);
    return;
  }

  appView = 'pack';
  document.body.classList.remove('view-gallery');
  if (wasMultiActiveBeforeGallery && multiStage.isActive()) {
    document.body.classList.add('multi-stage-active');
  }
  wasMultiActiveBeforeGallery = false;
  galleryStudio?.close();
  packSceneLayer.visible = true;
  bottomChrome.hidden = false;
  navPackBtn.classList.add('active');
  navGalleryBtn.classList.remove('active');
  syncTopShareButton();
  multiStage.setHiddenForView(false);
  if (!multiStage.isActive()) {
    syncCompanionWhisper();
    renderPackBoxTray();
    renderDevShakeInspector();
  }
  syncStageLobbyHud();
  syncImmersiveChrome();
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
  if (packModalStats) packModalStats.hidden = true;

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
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  renderPackModal();
  packModal.hidden = false;
  syncMobileBottomNav();
}

function showPackPreloadUi(label, { done = 0, total = 1, pct = 0 } = {}) {
  if (!packPreloadOverlay) return;
  if (packPreloadTitle) packPreloadTitle.textContent = label;
  if (packPreloadPct) packPreloadPct.textContent = `${pct}%`;
  if (packPreloadFill) packPreloadFill.style.width = `${pct}%`;
  if (packPreloadStatus) {
    packPreloadStatus.textContent =
      total > 0
        ? `正在缓存 ${done} / ${total} 项素材 · 完成后本地留存，下次免加载`
        : '正在预热全息着色器与音效...';
  }
  packPreloadOverlay.hidden = false;
}

function hidePackPreloadUi() {
  if (!packPreloadOverlay) return;
  packPreloadOverlay.hidden = true;
}

async function runPackPreloadWithOverlay(pack, ipId, { includeSharedSfx = true } = {}) {
  const ipObj = getIpForPack(pack.id);
  const titleText = `正在载入「${ipObj.name} · ${pack.code}」典藏素材`;
  let showed = false;
  try {
    const res = await ensurePackAssetsCached(pack, ipId, {
      includeSharedSfx,
      onStart: ({ total, alreadyCached }) => {
        showed = true;
        const initPct = total > 0 ? Math.round((alreadyCached / total) * 100) : 0;
        showPackPreloadUi(titleText, { done: alreadyCached, total, pct: initPct });
      },
      onProgress: ({ done, total, pct }) => {
        if (!showed) return;
        showPackPreloadUi(titleText, { done, total, pct });
      },
      onComplete: ({ total }) => {
        if (!showed) return;
        showPackPreloadUi(titleText, { done: total, total, pct: 100 });
      },
    });
    if (showed) {
      await new Promise((r) => setTimeout(r, 140));
    }
    return res;
  } finally {
    hidePackPreloadUi();
  }
}

function warmupCardShaders(pack) {
  if (!app || !cardsContainer || !pack?.cards?.length) return;
  try {
    getCardBackTexture(pack.brand);
    const sampleDef =
      pack.cards.find((c) => c.rarity === 'ultra' || c.rarity === 'secret' || c.rarity === 'live') ||
      pack.cards[0];
    const tmp = new Card3DView(sampleDef, {
      foilVariant: 'prism',
      packBrand: pack.brand,
      isCoarsePointer,
      cardW: baseCardWidth,
      vw,
      vh,
      animateReveal: false,
    });
    tmp.container.visible = true;
    tmp.auraMesh.visible = true;
    cardsContainer.addChild(tmp.container);
    tmp.updateTransform({
      x: -vw * 3,
      y: -vh * 3,
      z: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      scale: 0.2,
      flipDeg: 0,
      settled: true,
      revealed: true,
      hovered: false,
      clockSec: 0,
    });
    app.renderer.render(app.stage);
    tmp.updateTransform({
      x: -vw * 3,
      y: -vh * 3,
      z: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      scale: 0.2,
      flipDeg: 180,
      settled: false,
      revealed: false,
      hovered: false,
      clockSec: 0,
    });
    app.renderer.render(app.stage);
    cardsContainer.removeChild(tmp.container);
    tmp.destroy();
  } catch {}
}

async function switchActivePack(packId) {
  const nextPack = getPackById(packId);
  if (!nextPack) return;
  clearModalReturnStack();
  packModal.hidden = true;
  if (nextPack.id === activePack.id && appView === 'pack') {
    syncMobileBottomNav();
    return;
  }

  activePack = nextPack;
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;
  profile.updatedAt = Date.now();
  persistProfile();

  currentTheme = null;
  canRegretCurrentSpread = false;
  selectedBinderRarity = 'all';
  multiStage.reset();
  document.body.classList.remove('multi-stage-active');

  syncActivePackChrome();
  setAppView('pack');

  // 切换至尚未缓存的新 IP 卡包时按需短暂预加载，已缓存卡包直接 0ms 秒切
  await runPackPreloadWithOverlay(activePack, activeIp.id, { includeSharedSfx: false });
  getCardBackTexture(activePack.brand);
  bgm.setIpTheme(activeIp.id);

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
  closeSubModal(packModal);
});
packModalBackdrop.addEventListener('click', () => {
  closeSubModal(packModal);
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
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  renderCodexModal();
  codexModal.hidden = false;
  syncMobileBottomNav();
}

codexBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
pityBadge?.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
stagePityText?.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
stageStockPill?.addEventListener('click', (e) => {
  e.stopPropagation();
  openAchModal('workshop');
});
packOpenCodexBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  openCodexModal();
});
closeCodexModalBtn.addEventListener('click', () => {
  sound.call('click');
  closeSubModal(codexModal);
});
codexModalBackdrop.addEventListener('click', () => {
  closeSubModal(codexModal);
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

function getCardCnName(def) {
  if (!def) return '';
  const cn = (def.trait || '').split(/\s*[·•]\s*/)[0].trim();
  return cn || def.name || '';
}

function renderBinderGrid() {
  const packState = getActivePackState();
  const cardPool = activePack.cards;
  const unlockedCount = Object.keys(packState.owned).length;
  const totalCards = Object.values(packState.owned).reduce((sum, rec) => sum + rec.count, 0);
  const selectorCount = profile.buffs.selector || 0;
  const activeWishId = profile.wishes?.[activePack.id] || null;
  const wishedDef = activeWishId ? cardPool.find((c) => c.id === activeWishId) : null;

  const pct = Math.round((unlockedCount / Math.max(1, cardPool.length)) * 100);
  if (binderProgressVal) binderProgressVal.textContent = `${unlockedCount} / ${cardPool.length}`;
  if (binderProgressPct) binderProgressPct.textContent = `${pct}%`;
  if (binderProgressFill) binderProgressFill.style.width = `${pct}%`;
  if (binderProgressPill) {
    binderProgressPill.title = `${activePack.name} · 已拆 ${packState.packsOpened} 包 · 累计收录 ${totalCards} 张`;
  }

  // 稀有度筛选胶囊条
  const presentRarities = ['live', 'secret', 'ultra', 'holo', 'rare', 'common'].filter((r) =>
    cardPool.some((c) => c.rarity === r)
  );
  if (selectedBinderRarity !== 'all' && !presentRarities.includes(selectedBinderRarity)) {
    selectedBinderRarity = 'all';
  }
  binderFilterBar.innerHTML = [
    `<button type="button" class="binder-filter-pill binder-filter-all${selectedBinderRarity === 'all' ? ' active' : ''}" data-rfilter="all" title="全部卡牌 (${cardPool.length})" aria-label="全部卡牌 (${cardPool.length})">全部</button>`,
    ...presentRarities.map((r) => {
      const cnt = cardPool.filter((c) => c.rarity === r).length;
      const label = `${RARITY_FILTER_LABELS[r]} (${cnt})`;
      return `<button type="button" class="binder-filter-pill binder-filter-icon-btn${selectedBinderRarity === r ? ' active' : ''}" data-rfilter="${r}" data-rarity="${r}" title="${label}" aria-label="${label}">
        ${getRarityCrestSvg(r, 18)}
      </button>`;
    }),
  ].join('');

  if (wishedDef) {
    binderWishHint.hidden = false;
    binderWishHint.innerHTML = `${UI_ICONS.wish}<span><b>${getCardCnName(wishedDef)}</b></span>`;
  } else {
    binderWishHint.hidden = true;
    binderWishHint.innerHTML = '';
  }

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
        ? `<span class="binder-craft-badge" title="${firstFoilLabel}">${getFoilCraftSvg(firstFoilKey, 16)}</span>`
        : '';
      const rarityCorner = unlocked
        ? `<span class="binder-rarity-corner" title="${def.rarityLabel}">${getRarityCrestSvg(def.rarity, 16)}</span>`
        : '';
      const countTag = unlocked ? `<span class="binder-count-pill">x${rec.count}</span>` : '';
      const favTag = isFav ? `<span class="binder-fav-pill" title="当前本命陪伴卡">${UI_ICONS.heartSolid}</span>` : '';
      const wishBtn = !unlocked
        ? `<button type="button" class="binder-wish-btn${isWished ? ' is-wished' : ''}" data-wish-id="${def.id}" title="${isWished ? '点击取消心愿定轨' : '设为心愿定轨（同阶 60% 优先命中）'}">${UI_ICONS.wish}<span>${isWished ? '定轨中' : '心愿'}</span></button>`
        : '';
      const selectTag = canSelect ? '<span class="binder-select-pill">✦ 自选收录</span>' : '';
      const cropPct = `${Math.round((def.cropY ?? 0.35) * 100)}%`;
      const cnTitle = getCardCnName(def);

      return `<div
        class="binder-slot ${unlocked ? 'unlocked' : 'locked'}${canSelect ? ' selectable-locked' : ''}${isWished ? ' is-wished-slot' : ''} rarity-${def.rarity}${def.fullArt ? ' full-art-slot' : ''}"
        data-card-id="${def.id}"
        ${unlocked || canSelect ? 'role="button" tabindex="0"' : ''}
        style="${unlocked ? `--slot-bg:${def.frameBg};--slot-plaque:${def.plaqueBg};--slot-ink:${def.textColor};--crop-y:${cropPct}` : `--crop-y:${cropPct}`}"
      >
        <div class="binder-slot-inner">
          <div class="binder-art">
            ${rarityCorner}
            ${foilBadge}
            ${countTag}
            ${favTag}
            ${wishBtn}
            ${selectTag}
            <img src="${unlocked ? def.image : def.thumb}" alt="${cnTitle}" loading="lazy" decoding="async">
          </div>
          <div class="binder-plaque">
            <span class="binder-meta-name">${cnTitle}</span>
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
  syncMobileBottomNav();
}

binderBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openBinder();
});
closeBinderBtn.addEventListener('click', () => {
  sound.call('click');
  binderModal.hidden = true;
  syncMobileBottomNav();
});
binderBackdrop.addEventListener('click', () => {
  binderModal.hidden = true;
  syncMobileBottomNav();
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
    galleryReturnContext = 'binder';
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
    galleryReturnContext = 'binder';
    setAppView('gallery', res.def.id);
    showPullBanner('ARCHIVE CONTRACT FULFILLED', `已自选收录 · ${getCardCnName(res.def)}`, {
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
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  renderAuthModal();
  authModal.hidden = false;
  syncMobileBottomNav();
}

accountBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openAuthModal();
});
closeAuthModalBtn.addEventListener('click', () => {
  sound.call('click');
  closeSubModal(authModal);
});
authModalBackdrop.addEventListener('click', () => {
  closeSubModal(authModal);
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
    closeSubModal(authModal);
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
    closeSubModal(authModal);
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

/* ---------- 星尘工坊 · 藏家头衔滑卡与隐藏成就 · 好运分享 · 签语手札 ---------- */
function escapeAttr(str = '') {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderInfoTipBtn(title, body, badge = '', extraClass = '') {
  const badgeAttr = badge ? ` data-info-badge="${escapeAttr(badge)}"` : '';
  return `<button type="button" class="info-tip-btn${extraClass ? ` ${extraClass}` : ''}" data-info-title="${escapeAttr(title)}" data-info-body="${escapeAttr(body)}"${badgeAttr} aria-label="查看${escapeAttr(title)}" title="查看说明">
    <svg class="v-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 9v4.5M10 6.4h.01" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
  </button>`;
}

function syncRankCarouselToIndex(idx, smooth = false) {
  const track = paneMilestones?.querySelector('#rankCarousel');
  if (!track) return;
  const slides = [...track.querySelectorAll('.rank-slide-card')];
  const target = slides[Math.max(0, Math.min(slides.length - 1, idx))];
  if (!target) return;
  const targetLeft = Math.max(0, target.offsetLeft - (track.clientWidth - target.offsetWidth) * 0.5);
  track.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
  const dots = paneMilestones.querySelectorAll('.rank-carousel-dot');
  dots.forEach((d, i) => d.classList.toggle('active', i === idx));
}

function bindRankCarouselSync(defaultIdx) {
  const track = paneMilestones?.querySelector('#rankCarousel');
  if (!track) return;
  const slides = [...track.querySelectorAll('.rank-slide-card')];
  const dots = [...paneMilestones.querySelectorAll('.rank-carousel-dot')];
  let rafId = 0;

  const updateActiveDot = () => {
    rafId = 0;
    const center = track.scrollLeft + track.clientWidth * 0.5;
    let bestIdx = 0;
    let bestDist = Infinity;
    slides.forEach((el, i) => {
      const elCenter = el.offsetLeft + el.offsetWidth * 0.5;
      const d = Math.abs(elCenter - center);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    dots.forEach((dot, i) => dot.classList.toggle('active', i === bestIdx));
  };

  track.addEventListener(
    'scroll',
    () => {
      if (!rafId) rafId = requestAnimationFrame(updateActiveDot);
    },
    { passive: true }
  );

  dots.forEach((dot, i) => {
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.call('click');
      syncRankCarouselToIndex(i, true);
    });
  });

  requestAnimationFrame(() => {
    if (track.clientWidth > 0) {
      syncRankCarouselToIndex(defaultIdx, false);
    }
  });
}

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

  // 1. 星尘工坊：极简图标（右上角数量角标，点图标弹说明气泡）+ 底部星尘兑换按钮；道具/Buff 背包已移至「我的」
  const dust = profile.stardust || 0;
  if (workshopHeaderDustVal) workshopHeaderDustVal.textContent = String(dust);
  const shopTagMap = {
    pack: '常备补给',
    luck: '欧气增益',
    regret: '时空回溯',
    selector: '定向典藏',
    god: '至尊传说',
    boxExpand: '稀世秘钥',
  };
  const shopCardsHtml = GAME_CONFIG.stardust.shopItems
    .map((item) => {
      const canBuy = dust >= item.cost;
      const ownedQty = item.type === 'ticket' ? profile.tickets || 0 : profile.buffs?.[item.buff] || 0;
      const itemType = item.iconKey || 'pack';
      const tagLabel = shopTagMap[itemType] || '星尘道具';
      return `<article class="workshop-card relic-card workshop-mini-card" data-item-type="${itemType}">
        <div class="relic-card-sheen" aria-hidden="true"></div>
        <button
          type="button"
          class="workshop-icon-trigger"
          data-info-title="${escapeAttr(item.title)}"
          data-info-body="${escapeAttr(item.desc)}"
          data-info-badge="${escapeAttr(`${tagLabel} · 持有 ×${ownedQty}`)}"
          aria-label="查看${escapeAttr(item.title)}说明"
          title="${escapeAttr(item.title)}"
        >
          <span class="workshop-icon-wrap">
            <span class="workshop-icon-box" data-item-type="${itemType}">
              <i class="relic-halo" aria-hidden="true"></i>
              ${getBuffIconSvg(itemType, 28)}
            </span>
            <em class="workshop-qty-badge${ownedQty > 0 ? ' has-stock' : ''}">×${ownedQty}</em>
          </span>
        </button>
        <button type="button" class="workshop-buy-btn" data-shop-id="${item.id}" data-item-type="${itemType}" ${canBuy ? '' : 'disabled'}>
          ${getBuffIconSvg('stardust', 13)}
          <span>${item.cost}</span>
        </button>
      </article>`;
    })
    .join('');

  paneWorkshop.innerHTML = `<div class="workshop-grid workshop-grid-mini">${shopCardsHtml}</div>`;

  // 2. 五阶藏家头衔（默认居中当前等级卡片，左右滑动查看其他等级）+ 极简星尘占卜 + 隐藏成就池
  const rankInfo = getCollectorRankInfo(profile);
  const currentRankIdx = Math.max(0, COLLECTOR_RANKS.findIndex((rk) => rk.level === rankInfo.current.level));
  const rankSlidesHtml = COLLECTOR_RANKS.map((rk) => {
    const isCurrent = rk.level === rankInfo.current.level;
    const isReached = rankInfo.current.level > rk.level;
    const statusLabel = isCurrent ? '当前头衔' : isReached ? '已达成' : '未解锁';
    const statusCls = isCurrent ? 'is-current' : isReached ? 'is-reached' : 'is-locked';
    const nextRk = COLLECTOR_RANKS.find((x) => x.level === rk.level + 1) || null;
    const barPct = isReached
      ? 100
      : isCurrent
        ? rankInfo.progressPct
        : Math.min(99, Math.round((rankInfo.score / Math.max(1, rk.minScore)) * 100));
    const scoreText = isCurrent
      ? `${rankInfo.score}${nextRk ? ` / ${nextRk.minScore}` : ' · 已登顶'}`
      : isReached
        ? `积分 ≥ ${rk.minScore}`
        : `需 ${rk.minScore} 积分`;

    return `<article class="rank-slide-card ${statusCls}" data-rank-level="${rk.level}">
      <div class="rank-hero-crest">${getRankCrestSvg(rk.level, 34)}</div>
      <div class="rank-slide-main">
        <div class="rank-slide-top">
          <strong class="rank-hero-name">Lv.${rk.level} ${rk.title}</strong>
          <span class="rank-status-pill ${statusCls}">${statusLabel}</span>
        </div>
        <div class="rank-slide-sub">
          <span class="rank-en-label">${rk.en}</span>
          <span class="rank-hero-score">${scoreText}</span>
        </div>
        <div class="ach-prog-bar"><i style="width:${barPct}%"></i></div>
      </div>
    </article>`;
  }).join('');

  const rankDotsHtml = COLLECTOR_RANKS.map(
    (rk, i) => `<button type="button" class="rank-carousel-dot${i === currentRankIdx ? ' active' : ''}" data-rank-dot="${i}" aria-label="查看 Lv.${rk.level} ${rk.title}"></button>`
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
        <button type="button" class="ach-filter-pill${activeAchCategory === 'all' ? ' active' : ''}" data-ach-cat="all">全部 (${unlockedHiddenAchs.length})</button>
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
  const oracleStatus = getOracleStatus(profile);
  const oracleReady = oracleStatus.canDivine && lockedHiddenRemaining > 0;
  const todayFest = detectFestivalToday();

  const cluesHtml = activeClues.length
    ? `<div class="ach-section-head">
        <span class="ach-section-title">${UI_ICONS.oracle}<span>占卜线索 (${activeClues.length})</span></span>
      </div>
      <div class="ach-clue-list">${activeClues
        .map((ach) => {
          const tierMeta = ACHIEVEMENT_TIERS[ach.tier] || ACHIEVEMENT_TIERS.bronze;
          return `<article class="ach-clue-card">
            <div class="ach-clue-head">
              <span><span class="ach-tier-badge">${tierMeta.label}</span> · <b>${ach.group}</b></span>
              <span>追踪中</span>
            </div>
            <p class="ach-clue-text">“${getAchievementHint(ach)}”</p>
          </article>`;
        })
        .join('')}</div>`
    : '';

  const visibleMilestoneHtml = `
    <div class="ach-section-head">
      <span class="ach-section-title">${UI_ICONS.trophy}<span>累计里程碑 · ${unlockedVisibleCount}/${visibleAchs.length}</span></span>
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
            <span class="ach-item-reward">${done ? '✓' : rewardLabel}</span>
          </div>
          <p class="ach-item-desc">${ach.desc}</p>
          ${
            done
              ? ''
              : `<div class="ach-visible-prog-row"><span>${curVal} / ${ach.goal}</span><span>${pct}%</span></div>
                 <div class="ach-prog-bar"><i style="width:${pct}%"></i></div>`
          }
        </div>`;
      })
      .join('')}</div>`;

  const hiddenBodyHtml =
    unlockedHiddenAchs.length === 0
      ? `<div class="ach-mystery-empty ach-mystery-compact">
          <span>尚未发现隐藏成就 (0 / ${hiddenAchs.length})</span>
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
              <p class="ach-item-desc">${ach.desc}${rewardLabel ? ` · ${rewardLabel}` : ''}</p>
            </div>`;
          })
          .join('')}</div>`;

  const hiddenPct = Math.round((unlockedHiddenAchs.length / Math.max(1, hiddenAchs.length)) * 100);

  paneMilestones.innerHTML = `
    <div class="rank-carousel-wrap">
      <div class="rank-carousel" id="rankCarousel" aria-label="左右滑动查看藏家等级">${rankSlidesHtml}</div>
      <div class="rank-carousel-dots" aria-label="等级页码">${rankDotsHtml}</div>
    </div>
    <div class="ach-discovery-hero ach-discovery-integrated">
      <div class="ach-discovery-left">
        <div class="ach-discovery-head">
          <span class="ach-discovery-title">
            隐藏成就 <b>${unlockedHiddenAchs.length}</b>/${hiddenAchs.length}
            ${todayFest ? `<em class="ach-fest-tag">${todayFest.name}</em>` : ''}
          </span>
          <span class="ach-discovery-pct">${hiddenPct}%</span>
        </div>
        <div class="ach-prog-bar"><i style="width:${hiddenPct}%"></i></div>
      </div>
      <button
        type="button"
        class="ach-oracle-icon-btn${oracleReady ? ' is-ready' : ' is-spent'}"
        id="divineClueBtn"
        aria-label="星盘占卜"
        title="星盘占卜"
      >
        ${UI_ICONS.oracle}
        ${oracleReady ? '<i class="ach-oracle-dot" aria-hidden="true"></i>' : ''}
      </button>
    </div>
    <div class="ach-pill-row ach-stat-strip">
      <span class="ach-mini-pill">签到 <b>${profile.daily.loginStreak || 1}</b>天</span>
      <span class="ach-mini-pill">拆包 <b>${profile.stats.packsOpened || 0}</b></span>
      <span class="ach-mini-pill">异画 <b>${profile.stats.foilHits || 0}</b></span>
      <span class="ach-mini-pill">佳节 <b>${profile.stats.distinctFestivals || 0}</b></span>
      <span class="ach-mini-pill">分享 <b>${profile.stats.luckShared || 0}</b></span>
    </div>
    ${cluesHtml}
    ${visibleMilestoneHtml}
    <div class="ach-section-head">
      <span class="ach-section-title">${UI_ICONS.stardust}<span>已发现隐藏成就 · ${unlockedHiddenAchs.length}/${hiddenAchs.length}</span></span>
    </div>
    ${hiddenFilterHtml}
    ${hiddenBodyHtml}
  `;

  bindRankCarouselSync(currentRankIdx);

  // 2.5 好运分享系统面板（紧凑空间布局：分享/收下均为输入框右侧纯图标按钮）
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
        return `<button type="button" class="share-buff-chip relic-card share-buff-mini${active}" data-select-buff="${item.buff}" data-item-type="${meta.iconKey}" title="${escapeAttr(item.source)}">
          <span class="share-buff-icon" data-item-type="${meta.iconKey}">${getBuffIconSvg(meta.iconKey, 18)}</span>
          <span class="share-buff-meta">
            <strong>${meta.short || meta.name} ×${item.amount}</strong>
          </span>
        </button>`;
      })
      .join('');

    const lastSent = weekly.lastShared;
    const sentBuffMeta = lastSent && BUFF_META[lastSent.buff] ? BUFF_META[lastSent.buff] : BUFF_META.luck;
    const sentBoxHtml = !weekly.canShare && lastSent
      ? `<div class="share-code-box share-code-compact">
          <div class="share-code-top">
            <strong>${sentBuffMeta.name} ×${lastSent.amount || 1}</strong>
            <span class="share-code-text">${lastSent.shareUrl || lastSent.code}</span>
          </div>
          <div class="share-btn-row">
            <button type="button" class="dock-btn primary share-mini-copy-btn" data-copy-share="url">复制链接</button>
            <button type="button" class="dock-btn secondary share-mini-copy-btn" data-copy-share="code">复制口令</button>
          </div>
        </div>`
      : '';

    const inbox = profile.share?.inbox || [];
    const inboxHtml = !inbox.length
      ? `<div class="ach-mystery-empty share-empty-mini"><span>信箱暂空 · 粘贴好友口令即可领取</span></div>`
      : `<div class="share-inbox-list">${inbox
          .map((g) => {
            const bMeta = BUFF_META[g.buff] || BUFF_META.luck;
            const btnLabel = cooldownMs > 0 ? `冷却 ${formatDurationCn(cooldownMs)}` : '激活';
            return `<article class="share-gift-card relic-card share-gift-compact" data-item-type="${bMeta.iconKey}">
              <div class="share-buff-icon share-gift-orb" data-item-type="${bMeta.iconKey}">${getBuffIconSvg(bMeta.iconKey, 20)}</div>
              <div class="share-gift-info">
                <span class="share-gift-title">${bMeta.name} ×${g.amount || 1}<small> · ${g.senderName}</small></span>
                ${g.note ? `<span class="share-gift-note">“${g.note}”</span>` : ''}
              </div>
              <button type="button" class="dock-btn primary share-redeem-cta" data-redeem-token="${g.tokenId}" ${cooldownMs > 0 ? 'disabled' : ''}>${btnLabel}</button>
            </article>`;
          })
          .join('')}</div>`;

    paneShare.innerHTML = `
      <div class="share-layout share-layout-compact">
        <section class="share-panel-card share-card-compact">
          <div class="share-panel-head">
            <span class="share-head-left">
              <h3 class="share-panel-title">${UI_ICONS.share}分享今日好运</h3>
              ${renderInfoTipBtn('分享今日好运规则', '每周一 00:00 刷新 1 次分享额度。可将你当天获得的任意 Buff（每日签到祝福、NFC 共鸣、成就或工坊兑换）打包分享一份给好友，不会扣除你自己的库存。')}
            </span>
            <span class="share-quota-badge${weekly.canShare ? '' : ' used'}">${weekly.canShare ? '本周 1/1' : '本周已用'}</span>
          </div>
          ${
            weekly.canShare
              ? uniqueTodayBuffs.length > 0
                ? `<div class="share-buff-grid share-buff-grid-compact">${buffChoicesHtml}</div>
                   <div class="share-compose-row">
                     <input class="share-input share-note-input" id="shareNoteInput" type="text" maxlength="40" placeholder="给好友留一句欧气祝福（可选）">
                     <button type="button" class="share-icon-submit-btn" id="createWeeklyShareBtn" data-buff-key="${selectedBuffKey}" aria-label="分享今日好运" title="分享【${BUFF_META[selectedBuffKey]?.name || '今日 Buff'}】">${UI_ICONS.share}</button>
                   </div>`
                : `<div class="ach-mystery-empty share-empty-mini"><span>今日暂未获得可分享 Buff</span></div>`
              : sentBoxHtml
          }
        </section>

        <section class="share-panel-card share-card-compact">
          <div class="share-panel-head">
            <span class="share-head-left">
              <h3 class="share-panel-title">${UI_ICONS.gift}好友好运收件箱</h3>
              ${renderInfoTipBtn('好友收件箱规则', '粘贴好友发来的分享链接或 PRISM-BUFF-... 口令即可收入信箱。每 48 小时可激活使用 1 份好友分享的 Buff，激活时额外附赠 +15 璀璨星尘。')}
            </span>
            <span class="share-quota-badge${cooldownMs > 0 ? ' used' : ''}">${cooldownMs > 0 ? `冷却 ${formatDurationCn(cooldownMs)}` : '48h 就绪'}</span>
          </div>
          <div class="share-redeem-row share-redeem-compact">
            <input class="share-input share-redeem-input" id="receiveShareInput" type="text" placeholder="粘贴好友链接或 PRISM-BUFF-... 口令">
            <button type="button" class="share-redeem-btn share-icon-redeem-btn" id="receiveShareBtn" aria-label="收入信箱" title="收入信箱">
              <svg class="v-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                <path d="M10 3.2v8.8m0 0-3.2-3.2M10 12l3.2-3.2M3.6 12.6v2.6a1.6 1.6 0 0 0 1.6 1.6h9.6a1.6 1.6 0 0 0 1.6-1.6v-2.6" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
          </div>
          ${inboxHtml}
          <button type="button" class="share-gift-letter-entry share-gift-letter-compact" id="shareGiftLetterBtn" data-open-gift-letter="1">
            <span class="share-gift-letter-icon" aria-hidden="true">
              <svg class="v-icon icon-gold" viewBox="0 0 20 20" width="15" height="15">
                <rect x="2.8" y="4.2" width="14.4" height="11.6" rx="2" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/>
                <path d="m3.6 5.4 6.4 5 6.4-5" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span class="share-gift-letter-copy">
              <strong>赠礼纪念信笺</strong>
            </span>
            <span class="share-gift-letter-cta">查看 ›</span>
          </button>
        </section>
      </div>
    `;
  }

  // 3. 签语手札 · 日历典藏视图（默认仅展示今日签语，往日签语由日历手动点选查看）
  const history = profile.fortuneHistory || [];
  paneFortunes.innerHTML = renderFortuneCalendarHtml({
    history,
    todayDate: todayKey(),
    selectedDate: fortuneCalSelectedDate,
    viewYear: fortuneCalYear,
    viewMonth: fortuneCalMonth,
  });

  devDebugBar.hidden = !GAME_CONFIG.debugTools;
}

function resetFortuneCalendarToToday() {
  const tk = todayKey();
  const parsed = parseDateKey(tk);
  fortuneCalSelectedDate = tk;
  fortuneCalYear = parsed.year;
  fortuneCalMonth = parsed.month;
}

function openAchModal(tab = null) {
  sound.call('click');
  if (tab) activeSanctuaryTab = tab;
  resetFortuneCalendarToToday();
  closeAllModals();
  renderAchModal();
  achModal.hidden = false;
  syncMobileBottomNav();
  if (activeSanctuaryTab === 'milestones') {
    const rankInfo = getCollectorRankInfo(profile);
    const idx = Math.max(0, COLLECTOR_RANKS.findIndex((rk) => rk.level === rankInfo.current.level));
    requestAnimationFrame(() => syncRankCarouselToIndex(idx, false));
  }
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
  closeInfoBubble();
  activeSanctuaryTab = btn.dataset.stab;
  if (activeSanctuaryTab === 'fortunes') {
    resetFortuneCalendarToToday();
  }
  renderAchModal();
  if (activeSanctuaryTab === 'milestones') {
    const rankInfo = getCollectorRankInfo(profile);
    const idx = Math.max(0, COLLECTOR_RANKS.findIndex((rk) => rk.level === rankInfo.current.level));
    requestAnimationFrame(() => syncRankCarouselToIndex(idx, false));
  }
});
paneFortunes.addEventListener('click', (e) => {
  const actionBtn = e.target.closest('[data-cal-action]');
  if (actionBtn) {
    sound.call('click');
    const act = actionBtn.dataset.calAction;
    if (act === 'prev') {
      const next = shiftCalendarMonth(fortuneCalYear, fortuneCalMonth, -1);
      fortuneCalYear = next.year;
      fortuneCalMonth = next.month;
    } else if (act === 'next') {
      const next = shiftCalendarMonth(fortuneCalYear, fortuneCalMonth, 1);
      fortuneCalYear = next.year;
      fortuneCalMonth = next.month;
    } else if (act === 'today') {
      resetFortuneCalendarToToday();
    }
    renderAchModal();
    return;
  }
  const cellBtn = e.target.closest('[data-cal-select]');
  if (!cellBtn || cellBtn.disabled) return;
  const dateStr = cellBtn.dataset.calSelect;
  if (!dateStr) return;
  sound.call('click');
  fortuneCalSelectedDate = dateStr;
  const parsed = parseDateKey(dateStr);
  fortuneCalYear = parsed.year;
  fortuneCalMonth = parsed.month;
  renderAchModal();
});
paneWorkshop.addEventListener('click', (e) => {
  const expandPill = e.target.closest('[data-open-box-expand]');
  if (expandPill) {
    openBoxExpandModal();
    return;
  }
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
  const flashedCard = paneWorkshop.querySelector(`[data-shop-id="${res.item.id}"]`)?.closest('.workshop-card');
  if (flashedCard) {
    flashedCard.classList.add('craft-flash');
    setTimeout(() => flashedCard.classList.remove('craft-flash'), 680);
  }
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
      `STARLIGHT ORACLE · 免费占卜 (${res.weeklyUsed}/${res.weeklyLimit})`,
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
      announceNewAchievements(res.unlockedAchievements);
    }
    return;
  }

  const giftLetterBtn = e.target.closest('[data-open-gift-letter]');
  if (giftLetterBtn) {
    e.stopPropagation();
    sound.call('click');
    openGiftLetterModal();
  }
});

topShareBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  closeMobileMenu();
  openAchModal('share');
});

mobileMenuBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  toggleMobileMenu();
});
mobileMenuBackdrop?.addEventListener('click', () => {
  closeMobileMenu();
});
mNavPackBtn?.addEventListener('click', () => {
  sound.call('click');
  closeMobileMenu();
  setAppView('pack');
});
mNavGalleryBtn?.addEventListener('click', () => {
  sound.call('click');
  closeMobileMenu();
  setAppView('gallery');
});
mCodexBtn?.addEventListener('click', () => {
  closeMobileMenu();
  openCodexModal();
});
mShareBtn?.addEventListener('click', () => {
  closeMobileMenu();
  openAchModal('share');
});
mAchBtn?.addEventListener('click', () => {
  closeMobileMenu();
  openAchModal('workshop');
});
mAccountBtn?.addEventListener('click', () => {
  closeMobileMenu();
  openAuthModal();
});
mThemeBtn?.addEventListener('click', () => {
  sound.call('click');
  applyStudioLight(currentStudioLight === 'dark' ? 'day' : 'dark');
  closeMobileMenu();
});
mMuteBtn?.addEventListener('click', () => {
  if (!audioPrefs.sfxMuted && audioPrefs.sfxVolume > 0.01) sound.call('click');
  closeMobileMenu();
  toggleAudioMixer(true);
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
  syncMobileBottomNav();
});
achModalBackdrop.addEventListener('click', () => {
  achModal.hidden = true;
  syncMobileBottomNav();
});

/* ---------- 专属赠礼纪念信笺弹窗 ---------- */
function openGiftLetterModal() {
  const cfg = GAME_CONFIG.giftLetter;
  if (!cfg) return;
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  giftLetterKicker.textContent = cfg.kicker || 'GIFT KEEPSAKE · 专属赠礼手札';
  giftLetterTitle.textContent = cfg.title || '致打开这份礼物的你';
  giftLetterBody.innerHTML = (cfg.paragraphs || []).map((p) => `<p>${p}</p>`).join('');
  giftLetterSign.textContent = cfg.signature || '';
  giftLetterModal.hidden = false;
  syncMobileBottomNav();
}

openGiftLetterBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  openGiftLetterModal();
});
closeGiftLetterBtn.addEventListener('click', () => {
  sound.call('click');
  closeSubModal(giftLetterModal);
});
giftLetterBackdrop.addEventListener('click', () => {
  closeSubModal(giftLetterModal);
});

function presentNfcRewardModal(reward) {
  closeAllModals();
  const iconKey = reward.iconKey || 'pack';
  nfcRewardIcon.dataset.itemType = iconKey;
  nfcRewardIcon.innerHTML = `<i class="relic-halo" aria-hidden="true"></i>${getBuffIconSvg(iconKey, 34)}`;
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
    profile.tickets = (profile.tickets || 0) + 3;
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
    syncMobileBottomNav();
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
  devSeedFortunesBtn?.addEventListener('click', () => {
    sound.call('click');
    const base = parseDateKey(todayKey());
    const baseUtc = Date.UTC(base.year, base.month - 1, base.day);
    const offsets = [1, 2, 4, 6, 8, 10, 13, 16];
    const seeded = offsets.map((daysAgo, i) => {
      const dt = new Date(baseUtc - daysAgo * 86400000);
      const dk = formatDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
      const tierKey = FORTUNE_TIER_ORDER[i % FORTUNE_TIER_ORDER.length];
      const pool = FORTUNE_CATALOG[tierKey] || FORTUNE_CATALOG.good;
      const picked = pool[i % pool.length];
      return { date: dk, tier: tierKey, ...picked };
    });
    const map = new Map();
    for (const h of profile.fortuneHistory || []) {
      if (h?.date) map.set(h.date, h);
    }
    for (const s of seeded) {
      if (!map.has(s.date)) map.set(s.date, s);
    }
    profile.fortuneHistory = [...map.values()]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 366);
    profile.updatedAt = Date.now();
    persistProfile();
    activeSanctuaryTab = 'fortunes';
    resetFortuneCalendarToToday();
    renderAchModal();
    showPullBanner('DEV FORTUNES SEEDED', '已为过去 8 个日期填充 8 大签类样本，点击日历日期格即可回看！', { durationMs: 2800, tier: 'ultra' });
  });
  devUnlockBoxBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.packBoxUnlocked = true;
    profile.stats.loginDays = Math.max(profile.stats.loginDays || 0, GAME_CONFIG.packBox?.unlockLoginDays || 3);
    profile.updatedAt = Date.now();
    persistProfile();
    ensureActiveBoxSession();
    achModal.hidden = true;
    syncMobileBottomNav();
    updateHud();
    renderPackBoxTray();
    showPullBanner('PACK BOX UNLOCKED', '典藏卡包盒已解锁（当前 IP 初始 2 包槽位），可在抽卡台挑选卡包并摇包验包！', { durationMs: 3000, tier: 'ultra' });
  });
  devGiveBoxExpandBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.buffs.boxExpand = (profile.buffs.boxExpand || 0) + 1;
    profile.updatedAt = Date.now();
    persistProfile();
    updateHud();
    renderAchModal();
    renderPackBoxTray();
    showPullBanner('DEV REWARD', '已发放稀世道具【典藏扩盒令 ×1】，点击扩盒令或卡盒「+」槽位即可为指定 IP 扩容！', { durationMs: 2800, tier: 'secret' });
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
  const res = consumeRegretAndRollback(profile, lastPrePullSnapshot);
  if (!res?.ok) {
    sound.call('boing');
    showPullBanner('TIME REWIND', res?.reason || '当前不可使用后悔卡', { durationMs: 2400 });
    return;
  }

  canRegretCurrentSpread = false;
  lastPrePullSnapshot = null;
  pendingFortune = null;
  lastPullShopkeeperNagged = false;
  if (res.restoredLuck && (profile.buffs.luck || 0) > 0) {
    armedLuckBuff = true;
  }
  persistProfile({ immediate: true });

  sound.call('click');
  clearStageCards();
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  enterFreshPack();
  showPullBanner(
    'TIME REWIND · 后悔重抽',
    res.restoredLuck
      ? '已撤销本包并无损返还卡包与「幸运加持」· 免费换上全新卡包！'
      : '已使用后悔卡撤销本包 · 免费换上全新卡包！',
    { durationMs: 2800, tier: 'secret' }
  );
  if (res.unlockedAchievements?.length > 0) {
    setTimeout(() => announceNewAchievements(res.unlockedAchievements), 900);
  }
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
  multiStage.reset();
  document.body.classList.remove('multi-stage-active');
  pendingMultiPullMeta = null;
  stageState = 'enter';
  clearStageCards();
  pullBanner.hidden = true;
  isTearing = false;
  isWincing = false;
  isTugging = false;
  canRegretCurrentSpread = false;

  if ((profile.buffs.luck || 0) <= 0) armedLuckBuff = false;
  if ((profile.buffs.god || 0) <= 0) armedGodBuff = false;

  if (isPackBoxUnlocked(profile)) {
    const sess = ensureActiveBoxSession();
    const curSlot = sess.slots[sess.activeIdx];
    const usedThemes = sess.slots.map((s) => s?.theme).filter(Boolean);
    if (!curSlot || curSlot.consumed || armedGodBuff || devForceGodOnce || armedLuckBuff) {
      sess.slots[sess.activeIdx] = createFreshBoxSlot(usedThemes);
    }
    sess.fussCount = 0;
    sess.lastNagLevel = 0;
    sess.wasNaggedThisRound = false;
    sess.multiMode = false;
    sess.selectedIndices.clear();
    hideShopkeeperBubble(false);
    const activeSlot = sess.slots[sess.activeIdx];
    currentTheme = activeSlot.theme;
    currentPackRoll = activeSlot.roll;
  } else {
    const packThemes = activePack.themes;
    const candidates = packThemes.length > 1 ? packThemes.filter((t) => t !== currentTheme) : packThemes;
    currentTheme = candidates[Math.floor(rand(0, candidates.length))];

    const packState = getActivePackState();
    currentPackRoll = generatePackRoll(activePack, packState, {
      forceGod: armedGodBuff || devForceGodOnce,
      luckBoost: armedLuckBuff,
      wishCardId: profile.wishes?.[activePack.id] || null,
    });
  }
  preloadPackAssets(currentPackRoll.entries);
  voice.preloadForCards(currentPackRoll.entries.map((e) => e.def));

  const tearData = generateTearLineData();
  tearVertices = tearData.vertices;
  curlTightness = tearData.curlTightness;

  packRenderer.resetTearVisuals();
  syncPackGodVisual();
  bgm.setGodMode(Boolean(currentPackRoll?.isGodPack));

  gestureHint.hidden = true;
  if (singleNextBtn) singleNextBtn.hidden = true;
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  packA11yBtn.disabled = false;
  lastShakeTelemetry = null;
  vfxRenderer?.clearPendingTearEmitters();
  updateHud();
  renderDevShakeInspector();
  syncImmersiveChrome();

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
  gestureHint.hidden = true;
  buffBar.hidden = true;
  if (fivePullBtn) fivePullBtn.hidden = true;
  companionWhisper.hidden = true;
  if (packBoxTray) packBoxTray.hidden = true;
  document.body.classList.remove('has-pack-box');
  if (devShakeInspector) devShakeInspector.hidden = true;
  hideShopkeeperBubble(true);
  packRenderer.setPeekAura(null, false);
  packRenderer.setGodAura(false);
  if (!isWincing) sound.call('ouch');
  isTugging = false;
  isTearing = true;
  isWincing = true;
  syncStageLobbyHud();
  syncImmersiveChrome();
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
  syncStageLobbyHud();
  syncImmersiveChrome();
  if (fivePullBtn) fivePullBtn.hidden = true;
  buffBar.hidden = true;
  companionWhisper.hidden = true;
  if (packBoxTray) packBoxTray.hidden = true;
  document.body.classList.remove('has-pack-box');
  if (devShakeInspector) devShakeInspector.hidden = true;
  hideShopkeeperBubble(true);
  const activeBoxSess = ipBoxSessions.get(activePack.id);
  lastPullShopkeeperNagged = Boolean(activeBoxSess?.wasNaggedThisRound);
  if (activeBoxSess) {
    activeBoxSess.wasNaggedThisRound = false;
    if (activeBoxSess.slots[activeBoxSess.activeIdx]) {
      activeBoxSess.slots[activeBoxSess.activeIdx].consumed = true;
    }
  }
  packRenderer.setPeekAura(null, false);
  packRenderer.setGodAura(false);

  // 保存拆包前完整原子快照（欧皇全闪包与开发免费包禁止使用后悔卡，杜绝误损或刷取奇迹掉落）
  const usingGodBuff = armedGodBuff && (profile.buffs.god || 0) > 0;
  const usingDevFree = devForceGodOnce && !usingGodBuff;
  const ticketCost = usingGodBuff || usingDevFree ? 0 : 1;
  lastPrePullSnapshot = createPrePullSnapshot(profile, activePack.id, {
    ticketCost,
    consumedLuck: armedLuckBuff,
    isGodPack: Boolean(currentPackRoll?.isGodPack),
    freeReroll: usingDevFree,
  });
  canRegretCurrentSpread = !currentPackRoll?.isGodPack && !usingDevFree;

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

  if (burstRes.godBonusBoxExpand) {
    showPullBanner(
      '✧ MIRACLE DROP · 稀世秘钥天降 ✧',
      '欧皇全闪包触发 0.8% 奇迹共鸣 · 额外获得【典藏扩盒令 ×1】！',
      { durationMs: 4200, tier: 'live' }
    );
  } else if (currentPackRoll.isGodPack) {
    bgm.setGodMode(true);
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
      durationMs: 2400,
      tier: 'ultra',
    });
  }
  if (burstRes.unlockedAchievements.length > 0) {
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
  try {
    navigator.vibrate?.(12);
  } catch {}
  const ms = motionShakeCtrl.getState();
  if (ms.needsPermission && ms.permissionState === 'prompt' && ms.isSecure) {
    motionShakeCtrl.requestAndEnable().catch(() => {});
  }
  shakePackPeek();
});

singleNextBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  advanceSingleMobileStack();
});

singleExitBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  fortuneToast.hidden = true;
  clearStageCards();
  if (singleNextBtn) singleNextBtn.hidden = true;
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  enterFreshPack();
});

flipAllBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  if (isMobileStackLayout() && singleMobilePhase === 'stack') {
    transitionSingleMobileToGrid();
    return;
  }
  const pending = cards
    .filter((c) => !c.revealed)
    .sort((a, b) => RARITY_META[a.def.rarity].rank - RARITY_META[b.def.rarity].rank);
  pending.forEach((c, idx) => {
    setTimeout(() => {
      if (cards.includes(c) && !c.revealed) flipCard(c);
    }, idx * 145);
  });
});

// 移动端 4 格底部主导航与「我的」贴底中心绑定
mTabPack?.addEventListener('click', () => {
  sound.call('click');
  closeAllModals();
  if (appView !== 'pack') setAppView('pack');
  syncMobileBottomNav();
});
mTabBinder?.addEventListener('click', () => {
  sound.call('click');
  if (!binderModal.hidden) {
    if (vw <= 860) {
      binderModal.querySelector('.binder-scroll-body, .modal-panel')?.scrollTo?.({ top: 0, behavior: 'smooth' });
      return;
    }
    binderModal.hidden = true;
    syncMobileBottomNav();
    return;
  }
  openBinder();
  syncMobileBottomNav();
});
mTabWorkshop?.addEventListener('click', () => {
  sound.call('click');
  if (!achModal.hidden) {
    if (vw <= 860) {
      achModal.querySelector('.ach-body, .modal-panel')?.scrollTo?.({ top: 0, behavior: 'smooth' });
      return;
    }
    achModal.hidden = true;
    syncMobileBottomNav();
    return;
  }
  openAchModal('workshop');
  syncMobileBottomNav();
});
mTabProfile?.addEventListener('click', () => {
  sound.call('click');
  if (mobileProfileModal && !mobileProfileModal.hidden) {
    if (vw <= 860) {
      mpBody?.scrollTo?.({ top: 0, behavior: 'smooth' });
      return;
    }
    mobileProfileModal.hidden = true;
    syncMobileBottomNav();
    return;
  }
  openMobileProfile();
});
closeMobileProfileBtn?.addEventListener('click', () => {
  sound.call('click');
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  syncMobileBottomNav();
});
mobileProfileBackdrop?.addEventListener('click', () => {
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  syncMobileBottomNav();
});
mpAccountCardBtn?.addEventListener('click', () => {
  sound.call('click');
  openAuthModal();
});
mpGalleryBtn?.addEventListener('click', () => {
  sound.call('click');
  galleryReturnContext = 'profile';
  setAppView('gallery');
});
mpCodexBtn?.addEventListener('click', () => {
  sound.call('click');
  openCodexModal();
});
mpShareBtn?.addEventListener('click', () => {
  sound.call('click');
  openAchModal('share');
});
mpLetterBtn?.addEventListener('click', () => {
  sound.call('click');
  openGiftLetterModal();
});
mpThemeBtn?.addEventListener('click', () => {
  sound.call('click');
  applyStudioLight(currentStudioLight === 'dark' ? 'day' : 'dark');
  syncMobileMenuState();
});
mpAudioBtn?.addEventListener('click', () => {
  if (!audioPrefs.sfxMuted && audioPrefs.sfxVolume > 0.01) sound.call('click');
  toggleAudioMixer(true);
});

againBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  deferredFortune = null;
  clearTimeout(deferredFortuneTimer);
  if (activeTopToast?.type === 'fortune') {
    dismissActiveTopToast({ pumpNext: true, immediate: true });
  }
  voice?.stop?.();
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
let pressedCard = null;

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
    syncSingleStageHud();
    return;
  }

  if (multiStage.isActive()) {
    multiStage.handlePointerDown(e, stageEl);
    return;
  }

  if (stageState === 'spread' && isMobileStackLayout() && singleMobilePhase === 'stack') {
    const hit = hitTestHoveredCard(e.clientX, e.clientY);
    if (hit && hit === singleStackOrder[singleStackCursor]) {
      singleStackSwipe = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
      if (!hit.revealed && !hit.isAnticipating) {
        startCardPressSink(hit);
      }
      try {
        stageEl.setPointerCapture(e.pointerId);
      } catch {}
    }
    return;
  }

  if (stageState === 'spread') {
    const hit = hitTestHoveredCard(e.clientX, e.clientY);
    if (hit && hit.phase === 'fanned' && !hit.revealed && !hit.isAnticipating) {
      startCardPressSink(hit);
    }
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
  syncImmersiveChrome();
  renderBuffQuickBar();
  syncCompanionWhisper();
  tearState.zAngle.to = 3 + tearState.p.to * 10;
  tearState.xAngle.to = -tearState.p.to * 14;
}

stageEl.addEventListener('pointerup', (e) => {
  pointer.down = false;
  if (multiStage.isActive()) {
    multiStage.handlePointerUp(e, stageEl);
    stagePointerDownPos = null;
    return;
  }
  if (dragSession) {
    endDrag(e);
    stagePointerDownPos = null;
    return;
  }

  if (stageState === 'spread' && isMobileStackLayout() && singleMobilePhase === 'stack') {
    const sw = singleStackSwipe;
    singleStackSwipe = null;
    const wasPressed = pressedCard;
    releasePressedCard();
    const cur = singleStackOrder[singleStackCursor];
    if (cur && cur.phase === 'fanned') {
      const moveDist = sw ? Math.hypot(sw.dx, sw.dy) : stagePointerDownPos ? Math.hypot(e.clientX - stagePointerDownPos.x, e.clientY - stagePointerDownPos.y) : 999;
      if (sw && (Math.abs(sw.dx) > 52 || sw.dy < -55)) {
        advanceSingleMobileStack();
      } else if (moveDist < 18) {
        if (!cur.revealed) {
          triggerChoreographedFlip(cur, { withAutoPressSink: wasPressed !== cur && !cur.isAnticipating });
        } else if (clockSec - cur.flippedAt >= 0.22) {
          advanceSingleMobileStack();
        }
      }
    }
    stagePointerDownPos = null;
    return;
  }

  if (stageState === 'spread' && !isAnyModalOpen() && stagePointerDownPos) {
    const wasPressed = pressedCard;
    releasePressedCard();
    const moveDist = Math.hypot(e.clientX - stagePointerDownPos.x, e.clientY - stagePointerDownPos.y);
    if (moveDist < 14) {
      const hit = hitTestHoveredCard(e.clientX, e.clientY);
      if (hit && hit.phase === 'fanned') {
        if (!hit.revealed) {
          triggerChoreographedFlip(hit, { withAutoPressSink: wasPressed !== hit && !hit.isAnticipating });
        } else if (clockSec - hit.flippedAt >= 0.24) {
          sound.call('click');
          zoomedCard = zoomedCard === hit ? null : hit;
          syncSingleStageHud();
        }
      }
    }
  } else {
    releasePressedCard();
  }
  stagePointerDownPos = null;
});

for (const evt of ['pointercancel', 'lostpointercapture']) {
  stageEl.addEventListener(evt, (e) => {
    pointer.down = false;
    releasePressedCard();
    if (multiStage.isActive()) {
      multiStage.handlePointerUp(e, stageEl);
      return;
    }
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

  if (appView === 'pack' && multiStage.isActive()) {
    multiStage.handlePointerMove(e);
    return;
  }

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

  if (stageState === 'spread' && singleStackSwipe && e.pointerId === singleStackSwipe.id) {
    singleStackSwipe.dx = e.clientX - singleStackSwipe.x0;
    singleStackSwipe.dy = e.clientY - singleStackSwipe.y0;
    return;
  }

  if (stageState === 'spread' && pointer.down && !zoomedCard && !isAnyModalOpen() && !(isMobileStackLayout() && singleMobilePhase === 'stack')) {
    const dragDist = stagePointerDownPos ? Math.hypot(e.clientX - stagePointerDownPos.x, e.clientY - stagePointerDownPos.y) : 0;
    if (dragDist >= 16) {
      releasePressedCard();
      const hit = hitTestHoveredCard();
      if (hit && hit.phase === 'fanned' && !hit.revealed) {
        flipCard(hit);
      }
    }
  }
});

document.documentElement.addEventListener('pointerleave', () => {
  pointer.inside = false;
  pointer.down = false;
});

window.addEventListener('blur', (e) => {
  endDrag(e);
  if (multiStage.isActive()) multiStage.handlePointerUp(e, stageEl);
  pointer.inside = false;
  pointer.down = false;
});

window.addEventListener('resize', () => {
  if (!window.innerWidth || !window.innerHeight) return;
  measureStage();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && infoPopoverLayer && !infoPopoverLayer.hidden) {
    closeInfoBubble();
    return;
  }
  if (e.key === 'Escape' && audioMixerPopover && !audioMixerPopover.hidden) {
    closeAudioMixer();
    return;
  }
  if (e.key === 'Escape' && !codexModal.hidden) {
    closeSubModal(codexModal);
    return;
  }
  if (e.key === 'Escape' && !authModal.hidden) {
    closeSubModal(authModal);
    return;
  }
  if (e.key === 'Escape' && !giftLetterModal.hidden) {
    closeSubModal(giftLetterModal);
    return;
  }
  if (e.key === 'Escape' && !boxExpandModal.hidden) {
    closeSubModal(boxExpandModal);
    return;
  }
  if (e.key === 'Escape' && !packModal.hidden) {
    closeSubModal(packModal);
    return;
  }
  if (e.key === 'Escape' && !nfcModal.hidden) {
    handleCloseNfcModal();
    return;
  }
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

    const mobileLobbyLiftY = isMobileStackLayout() ? 6 : 0;
    packPose.y.to = mobileLobbyLiftY + Math.sin(clockSec * 1.4) * 7 * motionScale + verticalTug;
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

  const hideSinglePack = stageState === 'multi-staged' || stageState === 'multi-reveal' || multiStage.isActive();
  let multiAuraCards = [];
  if (hideSinglePack) {
    packRenderer.auraContainer.visible = false;
    packRenderer.backContainer.visible = false;
    packRenderer.frontContainer.visible = false;
    lightJetRenderer.clear();
    multiAuraCards = multiStage.tick({
      dt,
      clockSec,
      pointer,
      dayMix: backdropRenderer.dayMix,
      stageShakeX,
      stageShakeY,
    });
  } else {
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
  }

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
  const isPortraitLayout = isMobileStackLayout();
  pointer.tapped = false;

  if (isAnyModalOpen()) {
    stageEl.style.cursor = 'default';
  } else if (multiStage.isActive()) {
    stageEl.style.cursor = multiStage.getCursor(pointer);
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
          sound.call('cardHover', c.slot);
        }
      }

      const f = c.fan;
      const idleWave = clockSec * 0.8 + c.idx * 1.9;
      const pressProgress = c.pressState?.active
        ? clamp((clockSec - c.pressState.downAt) / PRESS_SINK_SEC, 0, 1)
        : 0;
      const pressEase = pressProgress > 0 ? 1 - Math.pow(1 - pressProgress, 2.2) : 0;
      const sinkZ = -52 * pressEase * motionScale;
      const sinkScaleMul = 1 - 0.056 * pressEase * motionScale;
      const chargeLiftZ = c.chargeState?.active ? (22 + (c.chargeState.stepIndex || 0) * 14) * motionScale : 0;
      const chargeScaleMul = c.chargeState?.active ? 1 + (0.022 + (c.chargeState.stepIndex || 0) * 0.014) * motionScale : 1;
      const suspenseTremor =
        !c.revealed && c.chargeState?.active && motionScale
          ? Math.sin(clockSec * 52) * (c.chargeState.tremor || 0.45) * 1.45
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
        const inMobileStack = isMobileStackLayout() && singleMobilePhase === 'stack';
        const inMobileGrid = isMobileStackLayout() && singleMobilePhase === 'grid';
        if (inMobileStack) {
          const isTop = singleStackOrder[singleStackCursor] === c;
          const sw = isTop && singleStackSwipe && c.revealed ? singleStackSwipe : null;
          p.x.to = f.x + (sw ? sw.dx * 0.85 : 0);
          p.y.to = f.y + (sw ? sw.dy * 0.45 : isTop ? Math.sin(idleWave * 1.1) * 4 * motionScale : 0);
          p.z.to = f.z + (isTop ? sinkZ + chargeLiftZ : 0);
          p.s.to = f.s * (isTop ? sinkScaleMul * chargeScaleMul : 1);
          p.rz.to = f.rz + (sw ? clamp(sw.dx * 0.08, -18, 18) : 0) + (isTop ? suspenseTremor : 0);
          p.rx.to = isTop && active ? (0.5 - c.hy) * 20 : 0;
          p.ry.to = isTop && active ? (c.hx - 0.5) * 24 * tiltSign : isTop ? Math.sin(idleWave) * 5 * motionScale : 0;
          if (f.isDismissed && Math.abs(p.x.x) > vw * 0.88) {
            c.view.container.visible = false;
          }
        } else if (inMobileGrid) {
          // 手机端 3+2 零遮挡结算阵：严格保持无碰撞比例与坐标，禁止稀有度放大互相挤压
          c.view.container.visible = true;
          p.x.to = f.x;
          p.s.to = f.s * sinkScaleMul * chargeScaleMul;
          p.y.to = f.y + (active ? -6 : Math.sin(idleWave * 1.1) * 2.5 * motionScale);
          p.z.to = f.z + (active ? 48 : 0) + sinkZ + chargeLiftZ;
          p.rz.to = (active ? f.rz * 0.25 : f.rz) + suspenseTremor;
          p.rx.to = active ? (0.5 - c.hy) * 22 : Math.cos(idleWave * 0.9) * 2.5 * motionScale;
          p.ry.to = active ? (c.hx - 0.5) * 26 * tiltSign : Math.sin(idleWave) * 5 * motionScale;
        } else {
          c.view.container.visible = true;
          const hoverPersp = PERSPECTIVE / Math.max(200, PERSPECTIVE - (f.z + 115));
          const maxHoverX = Math.max(0, (vw * 0.5 - 12) / hoverPersp - baseCardWidth * f.s * 0.52);
          const revRank = c.revealed ? (RARITY_META[c.def.rarity]?.rank || 1) : 1;
          const rarityLiftY = revRank >= 6 ? -24 : revRank >= 5 ? -17 : revRank >= 4 ? -11 : 0;
          const rarityBoostZ = revRank >= 6 ? 56 : revRank >= 5 ? 38 : revRank >= 4 ? 22 : 0;
          const rarityScaleMul = revRank >= 6 ? 1.13 : revRank >= 5 ? 1.09 : revRank >= 4 ? 1.05 : 1.0;
          p.x.to = active ? clamp(f.x, -maxHoverX, maxHoverX) : f.x;
          p.s.to = f.s * rarityScaleMul * sinkScaleMul * chargeScaleMul;
          p.y.to = f.y + rarityLiftY + (active ? -18 : Math.sin(idleWave * 1.2) * 5 * motionScale);
          p.z.to = f.z + rarityBoostZ + (active ? 115 : 0) + sinkZ + chargeLiftZ;
          p.rz.to = (active ? f.rz * 0.3 : f.rz) + suspenseTremor;
          p.rx.to = active ? (0.5 - c.hy) * 32 : Math.cos(idleWave * 0.9) * 4 * motionScale;
          p.ry.to = active ? (c.hx - 0.5) * 36 * tiltSign : Math.sin(idleWave) * 8 * motionScale;
        }
      }
    }

    const isFree = c.phase === 'fanned' || c.phase === 'orbit';
    const rx = isFree ? p.rx.x - clamp(p.y.v * 0.006, -8, 8) : packPose.rx.x;
    const tiltRy = isFree ? p.ry.x + clamp(p.x.v * 0.008, -12, 12) : packPose.ry.x;

    if (isFree) {
      c.elevated = zoomedCard === c || (!zoomedCard && (c.hovered || c.chargeState?.active || (c.elevated && p.z.x > c.fan.z + 30)));
    }

    const renderPressProg = c.pressState?.active
      ? clamp((clockSec - c.pressState.downAt) / PRESS_SINK_SEC, 0, 1)
      : 0;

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
      chargeState: c.chargeState || null,
      pressProgress: renderPressProg,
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
    if (currentPackRoll?.isGodPack && !prefersReducedMotion) {
      sound.call('godSpreadSting');
    }
    syncImmersiveChrome();
    updateDockButtons();
    if (openedByKeyboard) (flipAllBtn.hidden ? againBtn : flipAllBtn).focus();
  }

  // 翻卡阶段为每一张已翻开的高等级卡（Rare 及以上，或带异画闪膜）独立驱动 3D 卡框外缘迷雾光粒子
  // 同时收集正在连续蓄力跃迁中的未翻卡，驱动丝滑背景光晕无缝渐变
  const auraCards = [];
  const escalatingCards = [];
  for (const item of multiAuraCards) {
    if (item?.isEscalating) {
      escalatingCards.push(item);
    } else if (item) {
      auraCards.push(item);
    }
  }
  if ((stageState === 'spread' || stageState === 'open') && cards.length) {
    const cardHBase = baseCardWidth / CARD_ASPECT;
    for (const c of cards) {
      if (c.phase !== 'fanned') continue;
      const p = c.pose;
      const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
      const screenW = baseCardWidth * p.s.x * persp;
      if (!c.revealed && c.chargeState?.active && c.chargeState.stages?.length) {
        const total = Math.max(0.08, c.chargeState.totalSec || 0.45);
        const progress = clamp((clockSec - (c.chargeState.startedAt || 0)) / total, 0, 1);
        escalatingCards.push({
          sx,
          sy,
          w: screenW,
          progress,
          stages: c.chargeState.stages,
        });
        continue;
      }
      if (!c.revealed) continue;
      const rk = RARITY_META[c.def.rarity]?.rank || 1;
      const effRank = c.foilVariant ? Math.max(rk, 3) : rk;
      if (effRank < 2) continue;
      auraCards.push({
        sx,
        sy,
        w: screenW,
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
    escalatingCards,
    dayMix: backdropRenderer.dayMix,
  });
}

/* ---------- 启动应用：恢复云会话 + 每日补给/NFC 结算 + WebGL 舞台初始化 ---------- */
async function bootstrap() {
  initPersistentMediaCache();

  // 1. 恢复云端会话（若有本地 Token 则拉取并合并云端存档，否则读取游客存档）
  const restored = await cloudSync.restoreSession();
  profile = restored.profile;
  activePack = getPackById(nfcEntryInfo.packParam || profile.activePackId);
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;

  // 2. 结算今日签到、自动补给（无上限累积）与每日首次 NFC 碰一碰随机好礼
  const dailyEvents = settleDailyAndNfc(profile, { isNfc: nfcEntryInfo.isNfc });
  persistProfile({ immediate: Boolean(restored.user) });

  syncActivePackChrome();

  // 首次启动仅按需加载当前默认卡包素材并持久化到 Cache Storage；后续启动直接命中本地缓存免加载
  await runPackPreloadWithOverlay(activePack, activeIp.id, { includeSharedSfx: true });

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
      resolution: Math.min(3, Math.max(1, window.devicePixelRatio || 1)),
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
  multiPacksLayer = new Container();
  lightJetRenderer = new LightJetRenderer(isCoarsePointer, prefersReducedMotion);
  vfxRenderer = new VfxRenderer(isCoarsePointer, prefersReducedMotion);
  cardsContainer = new Container();
  multiStage.attachPixi({
    multiPacksLayer,
    cardsLayer: cardsContainer,
    vfx: vfxRenderer,
    backdrop: backdropRenderer,
  });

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
    onRequestUnlockFoil: (def, variantKey, anchorBtn, onUnlocked) => {
      const vObj = FOIL_VARIANTS.find((v) => v.key === variantKey);
      if (!vObj) return;
      const cost = GAME_CONFIG.stardust.foilUpgradeCost;
      const dust = profile.stardust || 0;
      const canAfford = dust >= cost;
      openInfoBubble(anchorBtn, {
        title: `解锁【${vObj.label}】`,
        badge: `消耗 ${cost} 星尘 · 余额 ${dust}`,
        body: canAfford
          ? `是否花费 ${cost} 星尘，为「${def.name}」永久解锁【${vObj.label}】？`
          : `解锁「${def.name}」的【${vObj.label}】需 ${cost} 星尘，当前星尘不足（差 ${cost - dust}）。`,
        iconHtml: getFoilCraftSvg(variantKey, 20),
        cancelLabel: '取消',
        actionLabel: canAfford ? `花费 ${cost} 星尘解锁` : '星尘不足',
        actionTone: 'primary',
        actionDisabled: !canAfford,
        onAction: () => {
          const res = sublimateCardFoil(profile, activePack.id, def.id, variantKey);
          if (!res.ok) {
            sound.call('boing');
            showPullBanner('STARDUST WORKSHOP', res.reason, { durationMs: 2500 });
            return;
          }
          sound.call('cardFlip', 'secret', 2);
          persistProfile({ immediate: true });
          updateHud();
          onUnlocked?.();
          showPullBanner(
            'FOIL SUBLIMATED · 异画升华',
            `已为【${def.name}】永久解锁【${res.variant.label}】！`,
            { durationMs: 3000, tier: 'secret' }
          );
          if (res.unlockedAchievements?.length > 0) {
            setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1000);
          }
        },
      });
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
    onPlayCardVoice: (def) => {
      voice.playCardVoice(def);
    },
    onBackToBinder: () => {
      voice.stop();
      const target = galleryReturnContext;
      galleryReturnContext = null;
      if (multiStage.isActive()) {
        multiStage.reset();
        document.body.classList.remove('multi-stage-active');
        enterFreshPack();
      }
      wasMultiActiveBeforeGallery = false;
      setAppView('pack');
      syncImmersiveChrome();
      if (target === 'profile') {
        openMobileProfile();
      } else {
        openBinder();
      }
    },
    onBackToPack: () => {
      galleryReturnContext = null;
      voice.stop();
      setAppView('pack');
    },
  });

  packSceneLayer.addChild(
    packRenderer.auraContainer,
    packRenderer.backContainer,
    multiPacksLayer,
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
  warmupCardShaders(activePack);
  bgm.setIpTheme(activeIp.id);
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
      `每日自动补给 +${dailyEvents.dailyAdded} 包（当前拥有 ${profile.tickets} 包）`,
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
