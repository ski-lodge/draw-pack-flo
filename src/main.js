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
import { FOIL_VARIANTS, getCardCnName, PEEK_RARITY_NAMES, RARITY_META, RARITY_ORDER } from './cards-config.js';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_TIERS,
  getActiveAchievements,
  getAchievementHint,
  BUFF_META,
  COLLECTOR_RANKS,
  CRAFT_CODEX,
  GAME_CONFIG,
  isFeatureFlagActive,
  isGradingAlchemyEnabled,
  isGradingGlobalEnabled,
  isGradingUnlockedForProfile,
  isPolishCareEnabled,
  isSlabPosterEnabled,
  isSocialHubActive,
  isSocialHubUnlockedForProfile,
  RARITY_CODEX,
  setGradingGlobalEnabled,
  setGradingRuntimeState,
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
  shiftDateKey,
} from './ui/fortune-calendar.js';
import {
  getAllIps,
  getAllPacks,
  getCatalogMeta,
  getIpForPack,
  getPackById,
  isPackAllowed,
} from './packs-registry.js';
import { getCardFrameDomOverlayUri } from './render/card-frame-composer.js';
import { createSoundController } from './sound.js';
import { createMotionShakeController } from './input/motion-shake.js';
import {
  cancelCardChoreography,
  PRESS_SINK_SEC,
  runCardFlipChoreography,
  sampleEscalationCurve,
  sampleReleaseTail,
} from './game/reveal-choreography.js';
import { createBgmController } from './audio/bgm-engine.js';
import { createVoiceController } from './audio/voice-engine.js';
import { createMultiStageController } from './ui/multi-stage.js';
import { createNotificationCenter } from './ui/notification-center.js';
import { createMailInboxController } from './ui/mail-inbox.js';
import { downloadPosterDataUrl, renderSlabPosterDataUrl } from './ui/slab-poster.js';
import { createSocialHubController } from './ui/social-hub.js';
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
import { generatePackRoll, getPackHardPityRarity } from './gacha.js';
import { getPackState, loadLocalProfile, normalizeProfile, saveLocalProfile } from './game/profile.js';
import { applyRemoteBootstrap } from './game/remote-bootstrap.js';
import {
  computePackGradeSummary,
  computeTotalCollectionRarityScore,
  evaluateCardAppraisal,
  foilCodeToLabel,
  formatWearPct,
  getBestCopyForRecord,
  getNextRarityKey,
  getWearCategoryMeta,
  previewCardCare,
  previewPolishOutcome,
  previewTradeUpOutcome,
  sortCopiesByRarityScore,
  WEAR_CATEGORIES,
} from './game/card-grading.js';
import {
  activateWishCard,
  claimAchievementReward,
  claimAllAchievementRewards,
  clearPackCollectionProgress,
  clearWishCard,
  consumeRegretAndRollback,
  dismantleSingleCopy,
  divineHiddenAchievementClue,
  evaluateFeatureProgressionUnlocks,
  executeBatchDismantle,
  executeCardCare,
  executeCardPolishFusion,
  executeTargetedCardCraft,
  executeTradeUpSynthesis,
  expandIpPackBox,
  finalizePackSettlement,
  getCardCareQuota,
  getIpBoxSlots,
  getOracleStatus,
  getSmartDismantleCandidates,
  getTodayObtainedBuffs,
  getUnclaimedAchievements,
  isPackBoxUnlocked,
  isShakeParticlesUnlocked,
  isShakeUnlocked,
  listTradeUpEligibleCopies,
  recordDailyBuffObtained,
  createPrePullSnapshot,
  detectAndConsumeNfcUrl,
  exchangeStardustItem,
  formatRewardText,
  getCollectorRankInfo,
  getCompanionGreeting,
  recordActivityStat,
  redeemSelectorForCard,
  seedDemoFiveTierGrades,
  setPrimaryCardCopy,
  settleDailyAndNfc,
  settlePackBurst,
  sublimateCardFoil,
  toggleCardCopyLock,
  toggleFavoriteCard,
  toggleShowcaseCard,
  unlockCardInProfile,
} from './game/engine.js';
import {
  BUFF_DESC_MAP,
  createWeeklyLuckyShare,
  encodeLuckyShareCode,
  getRedeemCooldownMs,
  getWeeklyShareStatus,
  receiveLuckyShareToInbox,
  redeemInboxLuckyCard,
} from './game/lucky-share.js';
import {
  DAILY_AFFINITY_CAP,
  PULL_DAY_MILESTONES,
  SHOPKEEPER_AFFINITY_LEVELS,
  SHOPKEEPER_AFFINITY_SOURCES,
  buildFriendReferralDialogue,
  buildShopClosedDialogue,
  chatWithShopkeeper,
  claimShopkeeperDailyGift,
  consultShopkeeperIntel,
  evaluatePostPullShopkeeper,
  evaluateShopkeeperArrival,
  evaluateShopkeeperFuss,
  getShopkeeperAffinityInfo,
  isShopClosedToday,
  recordFriendReferralForShopkeeper,
  recordPullForShopkeeper,
  reopenShopWithStardust,
} from './game/shopkeeper.js';
import {
  ACOUSTIC_PACK_ART,
  ACOUSTIC_SPECIMEN_CARDS,
  SOUND_RARITY_ORDER,
  createSoundChallengeRound,
  getSoundChallengeShakeRarities,
  getSoundChallengeStatus,
  settleSoundChallengeRound,
} from './game/sound-challenge.js';
import { createCloudSyncController } from './game/cloud-sync.js';
import { detectFestivalToday, formatDurationCn, todayKey } from './game/date-utils.js';
import { getCardBackTexture, loadImage, prefetchIdleThumbs, preloadPackAssets } from './textures.js';
import { ensurePackAssetsCached, initPersistentMediaCache } from './assets-preloader.js';
import { FoilPackRenderer, PACK_ASPECT, StageBackdropRenderer } from './render/stage-pack.js';
import { LightJetRenderer } from './render/light-jet.js';
import { CARD_ASPECT, Card3DView } from './render/card-renderer.js';
import { IP_BURST_PALETTES, PEEK_PIXEL_PALETTE, VfxRenderer } from './render/vfx.js';
import { GalleryStudioController } from './render/gallery-stage.js';
import { createFeatureGuideController } from './ui/feature-guide.js';
import { getRemoteSpecialGreetings } from './config/shopkeeper-lines.js';
import { consumePendingRedeemCodeFromUrl, createRedeemModalController } from './ui/redeem-modal.js';
import {
  getAchievementTierCrestSvg,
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
const soundChallengeBtn = $('#soundChallengeBtn');
const soundChallengeBadge = $('#soundChallengeBadge');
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
const spreadResultFooter = $('#spreadResultFooter');
const spreadPitySummary = $('#spreadPitySummary');
const spreadStockChip = $('#spreadStockChip');
const spreadStockVal = $('#spreadStockVal');
const soundStageView = $('#soundStageView');
const soundStageBackBtn = $('#soundStageBackBtn');
const soundStageQuotaPill = $('#soundStageQuotaPill');
const soundRefToggleBtn = $('#soundRefToggleBtn');
const soundRefDrawer = $('#soundRefDrawer');
const closeSoundRefBtn = $('#closeSoundRefBtn');
const soundRefGrid = $('#soundRefGrid');
const soundStageMain = $('#soundStageMain');
const featureGuideOverlay = $('#featureGuideOverlay');
const featureGuideRing = $('#featureGuideRing');
const featureGuideCard = $('#featureGuideCard');
const featureGuideBadge = $('#featureGuideBadge');
const featureGuideStep = $('#featureGuideStep');
const featureGuideTitle = $('#featureGuideTitle');
const featureGuideDesc = $('#featureGuideDesc');
const featureGuideSkipBtn = $('#featureGuideSkipBtn');
const featureGuideNextBtn = $('#featureGuideNextBtn');
const adminTestPanel = $('#adminTestPanel');
const adminParticleStateLabel = $('#adminParticleStateLabel');
const adminPreviewGuideBtn = $('#adminPreviewGuideBtn');
const adminToggleParticlesBtn = $('#adminToggleParticlesBtn');
const adminResetSoundBtn = $('#adminResetSoundBtn');
const adminDay3GiftBtn = $('#adminDay3GiftBtn');
const adminFriendGossipBtn = $('#adminFriendGossipBtn');
const adminBossStrikeBtn = $('#adminBossStrikeBtn');
const adminToggleGradingBtn = $('#adminToggleGradingBtn');
const adminSeedDemoGradesBtn = $('#adminSeedDemoGradesBtn');
const adminClearPackBtn = $('#adminClearPackBtn');
const adminClearAllPacksBtn = $('#adminClearAllPacksBtn');
const topSocialBtn = $('#topSocialBtn');
const mpSocialBtn = $('#mpSocialBtn');
const appraisalModal = $('#appraisalModal');
const appraisalModalBackdrop = $('#appraisalModalBackdrop');
const appraisalModalTitle = $('#appraisalModalTitle');
const appraisalGuideBtn = $('#appraisalGuideBtn');
const appraisalGuideBtnText = $('#appraisalGuideBtnText');
const closeAppraisalModalBtn = $('#closeAppraisalModalBtn');
const appraisalModalBody = $('#appraisalModalBody');
const galleryVoiceSubtitle = $('#galleryVoiceSubtitle');
const galleryVoiceSpeaker = $('#galleryVoiceSpeaker');
const galleryVoiceJp = $('#galleryVoiceJp');
const galleryVoiceCn = $('#galleryVoiceCn');
const galleryVoiceBtnEl = $('#galleryVoiceBtn');
const gallerySubtitleToggleBtn = $('#gallerySubtitleToggleBtn');
const stagePackPrevBtn = $('#stagePackPrevBtn');
const stagePackNextBtn = $('#stagePackNextBtn');
const posterModal = $('#posterModal');
const posterModalBackdrop = $('#posterModalBackdrop');
const closePosterModalBtn = $('#closePosterModalBtn');
const posterPreviewImg = $('#posterPreviewImg');
const posterDownloadBtn = $('#posterDownloadBtn');
const socialModal = $('#socialModal');
const socialModalBackdrop = $('#socialModalBackdrop');
const closeSocialModalBtn = $('#closeSocialModalBtn');
const refreshSocialBtn = $('#refreshSocialBtn');
const socialTabs = $('#socialTabs');
const socialModalBody = $('#socialModalBody');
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
const mTabMailBadge = $('#mTabMailBadge');
const mobileProfileModal = $('#mobileProfileModal');
const mobileProfileBackdrop = $('#mobileProfileBackdrop');
const mpBody = mobileProfileModal?.querySelector('.mp-body') || null;
const closeMobileProfileBtn = $('#closeMobileProfileBtn');
const mpAccountCardBtn = $('#mpAccountCardBtn');
const mpRankCrest = $('#mpRankCrest');
const mpAccountName = $('#mpAccountName');
const mpAccountHint = $('#mpAccountHint');
const mpAccountCta = $('#mpAccountCta');
const mpBackpackGrid = $('#mpBackpackGrid');
const mpBackpackTotal = $('#mpBackpackTotal');
const mpGalleryBtn = $('#mpGalleryBtn');
const mpCodexBtn = $('#mpCodexBtn');
const mpShareBtn = $('#mpShareBtn');
const mpShareDot = $('#mpShareDot');
const mpShopkeeperBtn = $('#mpShopkeeperBtn');
const mpShopkeeperLv = $('#mpShopkeeperLv');
const mpShopkeeperDot = $('#mpShopkeeperDot');
const mpMailBtn = $('#mpMailBtn');
const mpMailBadge = $('#mpMailBadge');
const topMailBtn = $('#topMailBtn');
const topMailBadge = $('#topMailBadge');
const stageMailBtn = $('#stageMailBtn');
const stageMailBadge = $('#stageMailBadge');
const mailModal = $('#mailModal');
const mailModalBackdrop = $('#mailModalBackdrop');
const mailModalBody = $('#mailModalBody');
const refreshMailBtn = $('#refreshMailBtn');
const closeMailModalBtn = $('#closeMailModalBtn');
const eventBoostPill = $('#eventBoostPill');
const eventBoostLabel = $('#eventBoostLabel');
const topRedeemBtn = $('#topRedeemBtn');
const mpRedeemBtn = $('#mpRedeemBtn');
const redeemModal = $('#redeemModal');
const redeemModalBackdrop = $('#redeemModalBackdrop');
const closeRedeemModalBtn = $('#closeRedeemModalBtn');
const redeemForm = $('#redeemForm');
const redeemCodeInput = $('#redeemCodeInput');
const redeemSubmitBtn = $('#redeemSubmitBtn');
const redeemFeedback = $('#redeemFeedback');
const redeemResultBox = $('#redeemResultBox');
const redeemGuestHint = $('#redeemGuestHint');
const redeemGuestLoginBtn = $('#redeemGuestLoginBtn');
const mpLetterBtn = $('#mpLetterBtn');
const mpThemeBtn = $('#mpThemeBtn');
const mpThemeLabel = $('#mpThemeLabel');
const mpAudioBtn = $('#mpAudioBtn');
const mpMotionShakeBtn = $('#mpMotionShakeBtn');
const mpMotionShakeLabel = $('#mpMotionShakeLabel');
const mpMotionShakePill = $('#mpMotionShakePill');
const mpSubtitleToggleBtn = $('#mpSubtitleToggleBtn');
const mpSubtitleTogglePill = $('#mpSubtitleTogglePill');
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

const notifyStackRoot = $('#notifyStackRoot');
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
const binderSortBtn = $('#binderSortBtn');
const binderWishInfoBtn = $('#binderWishInfoBtn');
const selectorBanner = $('#selectorBanner');
const binderGrid = $('#binderGrid');
const closeBinderBtn = $('#closeBinderBtn');

const codexModal = $('#codexModal');
const codexModalBackdrop = $('#codexModalBackdrop');
const closeCodexModalBtn = $('#closeCodexModalBtn');
const codexBody = $('#codexBody');

const shopkeeperModal = $('#shopkeeperModal');
const shopkeeperModalBackdrop = $('#shopkeeperModalBackdrop');
const closeShopkeeperModalBtn = $('#closeShopkeeperModalBtn');
const shopkeeperModalBody = $('#shopkeeperModalBody');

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
const paneAlchemy = $('#paneAlchemy');
const paneMilestones = $('#paneMilestones');
const paneShare = $('#paneShare');
const paneFortunes = $('#paneFortunes');
const tabAlchemyBtn = $('#tabAlchemyBtn');
const tabAlchemyBadge = $('#tabAlchemyBadge');
const tabAchBadge = $('#tabAchBadge');
const tabShareBtn = $('#tabShareBtn');
const tabShareBadge = $('#tabShareBadge');

let binderSortMode = 'serial'; // 'serial' | 'score' | 'wear'
let alchemyMode = 'tradeup'; // 'tradeup' | 'polish' | 'forge'
let alchemyTradeRarity = 'common';
let alchemyTradeSlots = []; // [{ packId, cardId, copyId }]
let alchemyPolishSelection = null; // { packId, cardId, mainCopyId, subCopyId }
let alchemyForgeScope = 'active'; // 'active' | 'all'
let alchemyKeepLowWear = true;
let alchemyKeepFoils = true;
let lastAlchemyResult = null;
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
const shopkeeperMoodBadge = $('#shopkeeperMoodBadge');
const shopkeeperVoiceWave = $('#shopkeeperVoiceWave');
const shopkeeperRewardPill = $('#shopkeeperRewardPill');
const shopkeeperActionRow = $('#shopkeeperActionRow');
const shopkeeperActionBtn = $('#shopkeeperActionBtn');
const shopkeeperCloseBtn = $('#shopkeeperCloseBtn');
const shopClosedSign = $('#shopClosedSign');
const shopClosedReopenBtn = $('#shopClosedReopenBtn');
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
const devSimDay3GiftBtn = $('#devSimDay3GiftBtn');
const devSimFriendGossipBtn = $('#devSimFriendGossipBtn');
const devSimBossStrikeBtn = $('#devSimBossStrikeBtn');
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

const GALLERY_SUBTITLE_PREF_KEY = 'prism-gallery-subtitles-v1';
let userGallerySubtitlesEnabled = (() => {
  try {
    const raw = localStorage.getItem(GALLERY_SUBTITLE_PREF_KEY);
    return raw === null ? true : raw !== '0';
  } catch {
    return true;
  }
})();
let lastGalleryVoicePayload = null;

function isGallerySubtitlesBackendEnabled() {
  return GAME_CONFIG.features?.galleryVoiceSubtitles !== false;
}

function isGallerySubtitlesActive() {
  return isGallerySubtitlesBackendEnabled() && userGallerySubtitlesEnabled;
}

function renderGalleryVoiceSubtitlePayload(payload) {
  if (!galleryVoiceSubtitle) return;
  if (!payload || !isGallerySubtitlesActive()) {
    galleryVoiceSubtitle.hidden = true;
    galleryVoiceSubtitle.classList.remove('is-playing');
    return;
  }
  galleryVoiceSubtitle.dataset.rarity = payload.rarity || 'secret';
  if (galleryVoiceSpeaker) {
    const spk = String(payload.speaker || '角色语音').trim();
    galleryVoiceSpeaker.textContent = spk;
    galleryVoiceSpeaker.dataset.text = spk;
  }
  if (galleryVoiceCn) {
    const cn = String(payload.lineCn || '').trim();
    galleryVoiceCn.textContent = cn;
    galleryVoiceCn.dataset.text = cn;
    galleryVoiceCn.hidden = !cn;
  }
  if (galleryVoiceJp) {
    const jp = String(payload.lineJp || '').trim();
    galleryVoiceJp.textContent = jp;
    galleryVoiceJp.dataset.text = jp;
    galleryVoiceJp.hidden = !jp;
  }
  galleryVoiceSubtitle.hidden = false;
  galleryVoiceSubtitle.classList.remove('is-playing');
  void galleryVoiceSubtitle.offsetWidth;
  galleryVoiceSubtitle.classList.add('is-playing');
}

function syncGallerySubtitleToggleUi() {
  const backendOn = isGallerySubtitlesBackendEnabled();
  const active = isGallerySubtitlesActive();

  if (mpSubtitleToggleBtn) {
    mpSubtitleToggleBtn.classList.toggle('is-on', active);
    mpSubtitleToggleBtn.disabled = !backendOn;
    mpSubtitleToggleBtn.setAttribute('aria-pressed', String(active));
  }
  if (mpSubtitleTogglePill) {
    mpSubtitleTogglePill.textContent = !backendOn ? '后台已关闭' : active ? '已开启' : '已关闭';
  }

  if (gallerySubtitleToggleBtn) {
    gallerySubtitleToggleBtn.hidden = !backendOn;
    gallerySubtitleToggleBtn.classList.toggle('active', active);
    gallerySubtitleToggleBtn.setAttribute('aria-pressed', String(active));
    const tip = active ? '双语字幕：开（点击关闭）' : '双语字幕：关（点击开启）';
    gallerySubtitleToggleBtn.title = tip;
    gallerySubtitleToggleBtn.setAttribute('aria-label', tip);
  }

  if (appView === 'gallery') {
    if (!active) {
      if (galleryVoiceSubtitle) {
        galleryVoiceSubtitle.hidden = true;
        galleryVoiceSubtitle.classList.remove('is-playing');
      }
    } else if (lastGalleryVoicePayload) {
      renderGalleryVoiceSubtitlePayload(lastGalleryVoicePayload);
    }
  }
}

function toggleUserGallerySubtitles({ announce = false } = {}) {
  sound.call('click');
  if (!isGallerySubtitlesBackendEnabled()) {
    sound.call('boing');
    showPullBanner('字幕未开放', '当前后台已关闭展台语音字幕功能', { durationMs: 2200 });
    return;
  }
  userGallerySubtitlesEnabled = !userGallerySubtitlesEnabled;
  try {
    localStorage.setItem(GALLERY_SUBTITLE_PREF_KEY, userGallerySubtitlesEnabled ? '1' : '0');
  } catch {}
  syncGallerySubtitleToggleUi();
  if (announce) {
    showPullBanner(
      '展台双语字幕',
      userGallerySubtitlesEnabled ? '已开启 3D 展台角色语音双语字幕' : '已关闭 3D 展台角色语音双语字幕',
      { durationMs: 1800 }
    );
  }
}

mpSubtitleToggleBtn?.addEventListener('click', () => {
  toggleUserGallerySubtitles({ announce: true });
});
gallerySubtitleToggleBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleUserGallerySubtitles({ announce: true });
});

voice = createVoiceController({
  getMuted: () => audioPrefs.sfxMuted,
  getVolume: () => audioPrefs.sfxVolume,
  onDuckBgm: (active) => bgm?.duck(active),
  onCaptionChange: (payload) => {
    if (appView === 'gallery') {
      if (voiceCaption) {
        voiceCaption.hidden = true;
        voiceCaption.classList.remove('is-floating');
      }
      document.body.classList.remove('has-voice-caption');
      lastGalleryVoicePayload = payload || null;
      if (!payload) {
        if (galleryVoiceSubtitle) {
          galleryVoiceSubtitle.hidden = true;
          galleryVoiceSubtitle.classList.remove('is-playing');
        }
        galleryVoiceBtnEl?.classList.remove('is-playing');
        return;
      }
      galleryVoiceBtnEl?.classList.add('is-playing');
      renderGalleryVoiceSubtitlePayload(payload);
      return;
    }

    lastGalleryVoicePayload = null;
    if (galleryVoiceSubtitle) {
      galleryVoiceSubtitle.hidden = true;
      galleryVoiceSubtitle.classList.remove('is-playing');
    }
    galleryVoiceBtnEl?.classList.remove('is-playing');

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
    // 语音浮标出现时若正巧展示着旧首签通知，优先收起首签避免双重视觉干扰
    if (notifyCenter?.hasKindVisible('fortune')) {
      notifyCenter.dismissByKind('fortune', { immediate: false });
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

const applyBgmSliderValue = (rawVal) => {
  const val = clamp(Number(rawVal) || 0, 0, 100);
  audioPrefs.bgmVolume = val / 100;
  if (val > 0 && audioPrefs.bgmMuted) audioPrefs.bgmMuted = false;
  bgm.setVolume();
  saveAudioPrefs();
  syncAudioMixerUi();
};
bgmVolSlider?.addEventListener('input', (e) => applyBgmSliderValue(e.target.value));
bgmVolSlider?.addEventListener('change', (e) => applyBgmSliderValue(e.target.value));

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

const applySfxSliderValue = (rawVal) => {
  const val = clamp(Number(rawVal) || 0, 0, 100);
  audioPrefs.sfxVolume = val / 100;
  if (val > 0 && audioPrefs.sfxMuted) audioPrefs.sfxMuted = false;
  sound.setVolume(audioPrefs.sfxVolume);
  sound.setMuted(audioPrefs.sfxMuted);
  voice.setVolume(audioPrefs.sfxVolume);
  voice.setMuted(audioPrefs.sfxMuted);
  saveAudioPrefs();
  syncAudioMixerUi();
};
sfxVolSlider?.addEventListener('input', (e) => applySfxSliderValue(e.target.value));
sfxVolSlider?.addEventListener('change', (e) => {
  applySfxSliderValue(e.target.value);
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
syncGallerySubtitleToggleUi();

function applyStudioLight(mode, instant = false) {
  const next = mode === 'day' ? 'day' : 'dark';
  currentStudioLight = next;
  document.documentElement.dataset.studioLight = next;
  document.documentElement.style.colorScheme = next === 'day' ? 'light' : 'dark';
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', next === 'day' ? '#f3f4f3' : '#070b09');
  }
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
consumePendingRedeemCodeFromUrl();
let activeAchCategory = 'all';
let achClaimedExpanded = false;
let shareDraftTarget = null; // { packId, cardId, foilKey }
let profile = loadLocalProfile(null);
let activePack = getPackById(nfcEntryInfo.packParam || profile.activePackId);
let activeIp = getIpForPack(activePack.id);

const featureGuide = createFeatureGuideController({
  overlayEl: featureGuideOverlay,
  ringEl: featureGuideRing,
  cardEl: featureGuideCard,
  badgeEl: featureGuideBadge,
  titleEl: featureGuideTitle,
  descEl: featureGuideDesc,
  stepEl: featureGuideStep,
  nextBtnEl: featureGuideNextBtn,
  skipBtnEl: featureGuideSkipBtn,
  onMarkGuided: (key) => {
    if (!profile.unlocks || typeof profile.unlocks !== 'object') {
      profile.unlocks = { shake: false, shakeParticles: false, guidedFeatures: [] };
    }
    if (!Array.isArray(profile.unlocks.guidedFeatures)) profile.unlocks.guidedFeatures = [];
    if (!profile.unlocks.guidedFeatures.includes(key)) {
      profile.unlocks.guidedFeatures.push(key);
      persistProfile();
    }
  },
  onClickSound: () => sound.call('click'),
  onVisibilityChange: (open) => {
    if (open) {
      if (companionWhisper) companionWhisper.hidden = true;
      hideShopkeeperBubble(false);
    } else {
      syncCompanionWhisper();
    }
  },
});

let pendingFeatureGuides = [];
function flushPendingFeatureGuides({ force = false } = {}) {
  if (!pendingFeatureGuides.length) return;
  if (appView !== 'pack' || multiStage.isActive() || (stageState !== 'enter' && stageState !== 'idle')) return;
  if (soundStageView && !soundStageView.hidden) return;
  if (isAnyModalOpen() && !featureGuide.isOpen()) return;
  const batch = pendingFeatureGuides.splice(0, pendingFeatureGuides.length);
  featureGuide.enqueue(batch, { force, guidedList: profile.unlocks?.guidedFeatures || [] });
}

function queueUnlockGuides(keys = [], { force = false, delayMs = 360 } = {}) {
  if (!Array.isArray(keys) || !keys.length) return;
  const doneSet = new Set(profile.unlocks?.guidedFeatures || []);
  for (const k of keys) {
    if (!force && doneSet.has(k)) continue;
    if (!pendingFeatureGuides.includes(k)) pendingFeatureGuides.push(k);
  }
  if (!pendingFeatureGuides.length) return;
  setTimeout(() => flushPendingFeatureGuides({ force }), delayMs);
}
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
let activePackContext = null;
let peekAuraTimer = null;
let lastPullShopkeeperNagged = false;
let lastShakeTelemetry = null;
let pendingMultiPullMeta = null;

const notifyCenter = createNotificationCenter({
  stackRootEl: notifyStackRoot,
  achToastEl: achToast,
  achKickerEl: achToastKicker,
  achTitleEl: achToastTitle,
  achMoreEl: achToastMore,
  prefersReducedMotion,
  onPlaySound: (variant) => sound.call('pushNotify', variant),
  onShopkeeperAction: () => handleReopenShop(),
  onVisibilityChange: ({ hasPush, hasAch }) => {
    if (hasPush || hasAch) {
      hideCompanionWhisper({ immediate: true, markDismissed: false });
    } else {
      syncCompanionWhisper();
    }
  },
});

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
    if (mobileProfileModal && !mobileProfileModal.hidden) syncMobileMenuState();
    if (mailInbox) mailInbox.syncBadges();
  },
  onServerProfileAdopted(serverProfile, reason) {
    if (!serverProfile) return;
    profile = serverProfile;
    syncGradingFeatureGates();
    updateHud();
    if (mobileProfileModal && !mobileProfileModal.hidden) syncMobileMenuState();
    if (!authModal.hidden) renderAuthModal();
    if (!binderModal.hidden) renderBinderGrid();
    if (reason === 'admin_override') {
      showPullBanner('CLOUD SYNC', '检测到服务器档案已更新，已自动以云端数据为准同步', {
        durationMs: 2600,
        tier: 'info',
      });
    }
  },
});

const mailInbox = createMailInboxController({
  cloudSync,
  modalEl: mailModal,
  backdropEl: mailModalBackdrop,
  bodyEl: mailModalBody,
  refreshBtn: refreshMailBtn,
  closeBtn: closeMailModalBtn,
  topBtn: topMailBtn,
  topBadge: topMailBadge,
  stageBtn: stageMailBtn,
  stageBadge: stageMailBadge,
  mpBtn: mpMailBtn,
  mpBadge: mpMailBadge,
  mTabBadge: mTabMailBadge,
  getProfile: () => profile,
  onBeforeOpen: () => {
    pushModalReturnContext();
    closeAllModals({ clearStack: false });
    syncMobileBottomNav();
  },
  onClose: (el) => {
    closeSubModal(el);
  },
  onOpenAuth: () => {
    if (mailModal) mailModal.hidden = true;
    openAuthModal();
  },
  onPlaySound: (key) => sound.call(key),
  onNotify: (kicker, msg, opts) => showPullBanner(kicker, msg, opts),
  onClaimSuccess: async (res, summaryText) => {
    const grantedPacks = Array.isArray(res?.granted?.grantPacks) ? res.granted.grantPacks : [];
    if (grantedPacks.length > 0) {
      await syncRemoteBootstrapConfig({ announceMail: false, reloadStageOnPackSwitch: true });
    }
    if (res?.profileData) {
      profile = normalizeProfile(res.profileData);
      const u = cloudSync.getUser();
      if (u) saveLocalProfile(u.id, profile);
    }
    updateHud();
    if (packModal && !packModal.hidden) renderPackModal();
    if (binderModal && !binderModal.hidden) renderBinderGrid();
    if (achModal && !achModal.hidden) renderAchModal();
    if (mobileProfileModal && !mobileProfileModal.hidden) syncMobileMenuState();
    showPullBanner('MAILBOX', `领取成功：${summaryText}`, { durationMs: 3600, tier: 'ultra' });
  },
});

const redeemController = createRedeemModalController({
  cloudSync,
  modalEl: redeemModal,
  backdropEl: redeemModalBackdrop,
  closeBtn: closeRedeemModalBtn,
  formEl: redeemForm,
  inputEl: redeemCodeInput,
  submitBtn: redeemSubmitBtn,
  feedbackEl: redeemFeedback,
  resultEl: redeemResultBox,
  guestHintEl: redeemGuestHint,
  guestLoginBtn: redeemGuestLoginBtn,
  topBtn: topRedeemBtn,
  mpBtn: mpRedeemBtn,
  getProfile: () => profile,
  onBeforeOpen: () => {
    pushModalReturnContext();
    closeAllModals({ clearStack: false });
    syncMobileBottomNav();
  },
  onClose: (el) => {
    closeSubModal(el);
  },
  onOpenAuth: () => {
    if (redeemModal) redeemModal.hidden = true;
    openAuthModal();
  },
  onPlaySound: (key) => sound.call(key),
  onRedeemSuccess: async (res, summaryText) => {
    const grantedPacks = Array.isArray(res?.granted?.grantPacks) ? res.granted.grantPacks : [];
    if (grantedPacks.length > 0) {
      await syncRemoteBootstrapConfig({ announceMail: false, reloadStageOnPackSwitch: true });
    }
    if (res?.profileData) {
      profile = normalizeProfile(res.profileData);
      const u = cloudSync.getUser();
      if (u) saveLocalProfile(u.id, profile);
    }
    updateHud();
    if (packModal && !packModal.hidden) renderPackModal();
    if (binderModal && !binderModal.hidden) renderBinderGrid();
    if (achModal && !achModal.hidden) renderAchModal();
    if (mobileProfileModal && !mobileProfileModal.hidden) syncMobileMenuState();
    showPullBanner('GIFT REDEEMED', `礼盒核销成功：${summaryText}`, { durationMs: 4000, tier: 'ultra' });
  },
});

function formatEventBoostDetailText(ev) {
  if (!ev || !ev.active) return '';
  const bonuses = [];
  if (ev.godPackMultiplier > 1) bonuses.push(`欧皇包概率 ×${ev.godPackMultiplier}`);
  if (ev.dustMultiplier > 1) bonuses.push(`重复转化星尘 ×${ev.dustMultiplier}`);
  if (ev.extraDailyTickets > 0) bonuses.push(`每日补给 +${ev.extraDailyTickets} 包`);
  const bonusStr = bonuses.length > 0 ? bonuses.join(' · ') : '限时活动进行中';
  const descStr = ev.description ? `（${ev.description}）` : '';
  return `${ev.title}：${bonusStr}${descStr}`;
}

function syncEventBoostHud() {
  if (!eventBoostPill) return;
  const ev = GAME_CONFIG.activeEvent;
  if (!ev || !ev.active || appView === 'gallery') {
    eventBoostPill.hidden = true;
    return;
  }
  eventBoostPill.hidden = false;
  if (eventBoostLabel) {
    eventBoostLabel.textContent = ev.badgeText || ev.title || '限时UP';
  }
  eventBoostPill.title = formatEventBoostDetailText(ev);
}

eventBoostPill?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  const ev = GAME_CONFIG.activeEvent;
  if (!ev || !ev.active) return;
  showPullBanner('LIMITED EVENT BOOST', formatEventBoostDetailText(ev), { durationMs: 4200, tier: 'ultra' });
});

/**
 * 弹出后台定向给当前玩家的个人彩蛋（如好友生日/私信彩蛋）或后台自定义节日问候（每日按条去重）
 */
function announceRemoteShopkeeperSpecialIfNeeded(userId = 'guest') {
  const specials = getRemoteSpecialGreetings(profile?.shopkeeper?.affinity || 0);
  if (!specials.length) return false;
  const today = todayKey();
  const uid = String(userId || 'guest');
  for (const line of specials) {
    const dedupKey = `prism_sk_egg_${uid}_${line.rawId || line.id}_${today}`;
    let seen = false;
    try {
      seen = localStorage.getItem(dedupKey) === '1';
    } catch {}
    if (seen) continue;
    try {
      localStorage.setItem(dedupKey, '1');
    } catch {}
    showShopkeeperDialog({
      mood: line.isPersonal ? 'gift' : 'reaction',
      badge: line.title || (line.isPersonal ? '专属彩蛋' : '节日问候'),
      text: line.text,
      sfx: 'shopWelcome',
    });
    return true;
  }
  return false;
}

/**
 * 统一同步「品相评级 2.0」与「藏友展馆」的全局开关 + 账号渐进解锁门控：
 * - 总开关关闭或账号未达标时，100% 隐藏所有数字评级徽章、3D 磨损着色器与社交展馆入口
 * - 达标后持久化解锁并按需弹出顶部庆祝通知
 */
function syncGradingFeatureGates({ announceUnlocks = false } = {}) {
  const prog = evaluateFeatureProgressionUnlocks(profile);
  const gradingUnlocked = Boolean(prog.gradingUnlocked);
  const socialUnlocked = Boolean(prog.socialUnlocked);
  setGradingRuntimeState({ gradingUnlocked, socialUnlocked });

  document.documentElement.classList.toggle('grading-alchemy-hidden', !gradingUnlocked);
  document.documentElement.classList.toggle('social-hub-hidden', !socialUnlocked);
  sanctuaryTabs?.classList.add('is-4tabs');

  const socialActive = isSocialHubActive();
  if (topSocialBtn) topSocialBtn.hidden = !socialActive;
  if (mpSocialBtn) mpSocialBtn.hidden = !socialActive;

  if (adminToggleGradingBtn) {
    adminToggleGradingBtn.textContent = `品相开关：${isGradingGlobalEnabled() ? '开' : '关'}`;
  }

  // 若总开关关闭，自动收起已打开的鉴定/海报/社交弹窗
  if (!gradingUnlocked) {
    if (appraisalModal && !appraisalModal.hidden) appraisalModal.hidden = true;
    if (posterModal && !posterModal.hidden) posterModal.hidden = true;
  }
  if (!socialActive && socialModal && !socialModal.hidden) {
    socialModal.hidden = true;
  }

  // 实时同步当前 3D 展台与抽卡舞台卡牌的磨损着色器状态
  galleryStudio?.refreshActiveCardCopy?.();
  if (Array.isArray(cards) && cards.length > 0) {
    for (const c of cards) {
      c?.view?.setCardCopy?.(c.copy);
    }
  }

  if (prog.newlyUnlocked.length > 0) {
    persistProfile({ immediate: true });
    if (announceUnlocks) {
      if (prog.newlyUnlocked.includes('grading')) {
        showPullBanner(
          '新功能解锁 · 品相鉴定',
          '「数字品相评级」与五档品相收藏已开放！可在图鉴与 3D 展台查看 1~10★ / R10 评级与品相养护',
          { durationMs: 4200, tier: 'ultra' }
        );
      }
      if (prog.newlyUnlocked.includes('socialHub')) {
        showPullBanner(
          '新功能解锁 · 藏友展馆',
          '「镇馆展柜 / 藏友展馆 / 趣味榜单」已开放！快去陈列你的 3 张镇馆典藏卡吧',
          { durationMs: 4200, tier: 'secret' }
        );
      }
    }
  }
  return { gradingUnlocked, socialUnlocked, newlyUnlocked: prog.newlyUnlocked };
}

async function syncRemoteBootstrapConfig({
  announceMail = false,
  reloadStageOnPackSwitch = false,
  preferredPackId = null,
} = {}) {
  const res = await cloudSync.fetchBootstrap();
  if (res.banned) {
    showPullBanner('ACCOUNT BANNED', res.message || '该账号已被管理员停用，请联系馆长处理', {
      durationMs: 4200,
    });
    mailInbox.resetOnLogout();
    if (!authModal.hidden) renderAuthModal();
    return { banned: true };
  }
  if (!res.ok) {
    mailInbox.syncBadges();
    syncEventBoostHud();
    syncGradingFeatureGates();
    return { offline: true };
  }

  const prevPackId = activePack?.id;
  const meta = applyRemoteBootstrap(res.data, { pbBaseUrl: res.pbBaseUrl });
  mailInbox.setSummary(meta.mailSummary);
  redeemController.syncAuthPrompt();
  syncEventBoostHud();

  // 同步后台总开关与渐进解锁状态（gradingSystem.* / galleryVoiceSubtitles）
  syncGradingFeatureGates();
  syncGallerySubtitleToggleUi();

  // 严格卡包白名单：确保当前选中的卡包与 IP 筛选器始终在允许列表中
  const visiblePacks = getAllPacks();
  const visibleIps = getAllIps();
  if (selectedIpFilter !== 'all' && !visibleIps.some((ip) => ip.id === selectedIpFilter)) {
    selectedIpFilter = 'all';
  }

  const desiredId = preferredPackId || activePack?.id || profile.activePackId;
  const targetPack = visiblePacks.length > 0 ? (isPackAllowed(desiredId) ? getPackById(desiredId) : visiblePacks[0]) : getPackById(desiredId);
  activePack = targetPack;
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;
  syncActivePackChrome();

  if (reloadStageOnPackSwitch && prevPackId && prevPackId !== activePack.id && app) {
    ipBoxSessions.delete(prevPackId);
    await runPackPreloadWithOverlay(activePack, activeIp.id, { includeSharedSfx: false });
    coverEmblemImg = await loadImage(activePack.brand.coverEmblem).catch(() => null);
    bgm.setIpTheme(activeIp.id);
    if (stageState === 'enter' || stageState === 'idle') {
      enterFreshPack();
    }
  } else if (app && activeIp?.id) {
    // 若后台为当前 IP 更换或上传了专属大厅 BGM，自动平滑切入
    bgm.setIpTheme(activeIp.id);
  }

  if (announceMail) {
    mailInbox.announceSummaryIfNeeded(cloudSync.getUser()?.id);
  }
  return { ok: true, meta };
}

function getActivePackState() {
  return getPackState(profile, activePack.id);
}

function hasZeroAllowedPacks() {
  const meta = getCatalogMeta();
  return Boolean(meta.fromRemote && meta.strictPackWhitelist && meta.hasZeroPacks);
}

function canOpenCurrentPack() {
  if (hasZeroAllowedPacks()) return false;
  return profile.tickets > 0 || (armedGodBuff && (profile.buffs.god || 0) > 0) || devForceGodOnce;
}

function persistProfile({ immediate = false } = {}) {
  cloudSync.scheduleSave(profile, { immediate });
}

function syncStagePackArrows() {
  if (!stagePackPrevBtn || !stagePackNextBtn) return;
  const showLobbyHud =
    appView === 'pack' &&
    !multiStage.isActive() &&
    (stageState === 'enter' || stageState === 'idle') &&
    !isTearing;
  const boxUnlocked = isPackBoxUnlocked(profile);
  const sess = boxUnlocked && !hasZeroAllowedPacks() ? ensureActiveBoxSession() : null;
  const slotCount = sess?.slots?.length || 0;
  const canCycle =
    showLobbyHud &&
    !hasZeroAllowedPacks() &&
    boxUnlocked &&
    slotCount > 1 &&
    !isShopClosedToday(profile);
  stagePackPrevBtn.hidden = !canCycle;
  stagePackNextBtn.hidden = !canCycle;
  if (canCycle) {
    const curIdx = Math.max(0, Math.min(slotCount - 1, Number(sess.activeIdx) || 0));
    const prevNum = ((curIdx - 1 + slotCount) % slotCount) + 1;
    const nextNum = ((curIdx + 1) % slotCount) + 1;
    const prevTitle = `切换卡盒上一包（第 ${prevNum}/${slotCount} 包）`;
    const nextTitle = `切换卡盒下一包（第 ${nextNum}/${slotCount} 包）`;
    stagePackPrevBtn.title = prevTitle;
    stagePackPrevBtn.setAttribute('aria-label', prevTitle);
    stagePackNextBtn.title = nextTitle;
    stagePackNextBtn.setAttribute('aria-label', nextTitle);
  }
}

function syncActivePackChrome() {
  if (hasZeroAllowedPacks()) {
    packSwitchLabel.textContent = '暂无开放卡包';
  } else {
    packSwitchLabel.textContent = activePack.shortLabel;
  }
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
  syncStagePackArrows();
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
    Boolean(shopkeeperModal && !shopkeeperModal.hidden) ||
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
const BACKPACK_ORDER = ['luck', 'wish', 'regret', 'selector', 'god', 'boxExpand'];

function renderProfileBackpack() {
  if (!mpBackpackGrid || !profile) return;
  let totalCount = 0;
  const html = BACKPACK_ORDER.map((key) => {
    const meta = BUFF_META[key];
    if (!meta) return '';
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
  let cancelLabel = '';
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
    cancelLabel = '取消';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      syncMobileBottomNav();
      handleBuffItemClick('luck', { skipConfirm: true });
    };
  } else if (key === 'wish') {
    actionLabel = '前往典藏册定轨';
    cancelLabel = '取消';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      openBinder();
    };
  } else if (key === 'god') {
    actionLabel = isArmed ? '取消装填' : '确认装填欧皇包';
    cancelLabel = '取消';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      syncMobileBottomNav();
      handleBuffItemClick('god', { skipConfirm: true });
    };
  } else if (key === 'selector') {
    actionLabel = '前往典藏册选卡';
    cancelLabel = '取消';
    onAction = () => {
      if (mobileProfileModal) mobileProfileModal.hidden = true;
      openBinder();
    };
  } else if (key === 'boxExpand') {
    actionLabel = '选择 IP 卡盒扩容';
    cancelLabel = '取消';
    onAction = () => {
      openBoxExpandModal();
    };
  }

  openInfoBubble(slot, {
    title: meta.name,
    badge: isArmed ? `持有 ×${qty} · 已启用` : `持有 ×${qty}`,
    body: meta.desc,
    iconHtml: getBuffIconSvg(meta.iconKey, 20),
    cancelLabel,
    actionLabel,
    actionTone,
    onAction,
  });
});

function syncMobileMenuState() {
  mNavPackBtn?.classList.toggle('active', appView === 'pack');
  mNavGalleryBtn?.classList.toggle('active', appView === 'gallery');
  const activeAchs = getActiveAchievements();
  const activeAchIds = new Set(activeAchs.map((a) => a.id));
  const achDone = Object.keys(profile?.achievements || {}).filter((id) => activeAchIds.has(id)).length;
  if (mAchSub) mAchSub.textContent = `成就 ${achDone}/${activeAchs.length}`;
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
    const scoreTxt =
      isGradingAlchemyEnabled() && rankInfo?.totalRarityScore
        ? ` · 总珍稀 ${rankInfo.totalRarityScore.toLocaleString()}分`
        : '';
    mpAccountHint.textContent = cloudUser
      ? `云端同步中（以服务器为准）${scoreTxt} · 成就 ${achDone}/${activeAchs.length}`
      : `游客本地存档${scoreTxt} · 成就 ${achDone}/${activeAchs.length}`;
  }
  if (mpAccountCta) {
    if (cloudUser) {
      mpAccountCta.textContent = '账号 →';
      mpAccountCta.classList.remove('is-guest-sync');
    } else {
      mpAccountCta.textContent = '同步至云端';
      mpAccountCta.classList.add('is-guest-sync');
    }
  }
  if (adminTestPanel) {
    adminTestPanel.hidden = !cloudSync.isAdminAccount();
  }
  if (adminParticleStateLabel && profile) {
    adminParticleStateLabel.textContent = isShakeParticlesUnlocked(profile) ? '摇包粒子：已解锁' : '摇包粒子：纯听声';
  }
  if (profile) {
    const skInfo = getShopkeeperAffinityInfo(profile);
    if (mpShopkeeperLv) mpShopkeeperLv.textContent = `Lv.${skInfo.level}`;
    if (mpShopkeeperDot) {
      mpShopkeeperDot.hidden = !(skInfo.canClaimDailyGift || skInfo.canConsultIntel);
    }
  }
  renderProfileBackpack();
  syncAudioMixerUi();
  mailInbox.syncBadges();
}

function isAnyModalOpen() {
  return (
    !binderModal.hidden ||
    !codexModal.hidden ||
    Boolean(shopkeeperModal && !shopkeeperModal.hidden) ||
    Boolean(mailModal && !mailModal.hidden) ||
    Boolean(redeemModal && !redeemModal.hidden) ||
    Boolean(appraisalModal && !appraisalModal.hidden) ||
    Boolean(posterModal && !posterModal.hidden) ||
    Boolean(socialModal && !socialModal.hidden) ||
    !packModal.hidden ||
    !authModal.hidden ||
    !achModal.hidden ||
    !nfcModal.hidden ||
    !boxExpandModal.hidden ||
    !giftLetterModal.hidden ||
    Boolean(soundStageView && !soundStageView.hidden) ||
    featureGuide.isOpen() ||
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
  const restored = restorePreviousModalContext();
  if (!restored) {
    setTimeout(() => flushPendingFeatureGuides(), 220);
  }
}

function closeAllModals({ clearStack = true } = {}) {
  if (clearStack) clearModalReturnStack();
  binderModal.hidden = true;
  codexModal.hidden = true;
  if (shopkeeperModal) shopkeeperModal.hidden = true;
  if (mailModal) mailModal.hidden = true;
  if (redeemModal) redeemModal.hidden = true;
  if (appraisalModal) appraisalModal.hidden = true;
  if (posterModal) posterModal.hidden = true;
  if (socialModal) socialModal.hidden = true;
  packModal.hidden = true;
  authModal.hidden = true;
  achModal.hidden = true;
  nfcModal.hidden = true;
  boxExpandModal.hidden = true;
  giftLetterModal.hidden = true;
  if (soundStageView) soundStageView.hidden = true;
  if (soundRefDrawer) soundRefDrawer.hidden = true;
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  closeInfoBubble();
  closeItemsPopover();
  closeMobileMenu();
  closeAudioMixer();
  syncMobileBottomNav();
}

function measureStage() {
  const stageRect = pixiMount?.getBoundingClientRect?.();
  vw = Math.max(320, Math.round(stageRect?.width || window.innerWidth));
  vh = Math.max(320, Math.round(Math.max(window.innerHeight, stageRect?.height || 0)));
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
  return Boolean(notifyCenter?.hasAnyVisible());
}

let companionWhisperShownKey = null;
let companionWhisperDismissed = false;
let companionWhisperHideTimer = null;
let companionWhisperFadeTimer = null;

function hideCompanionWhisper({ immediate = false, markDismissed = false } = {}) {
  clearTimeout(companionWhisperHideTimer);
  clearTimeout(companionWhisperFadeTimer);
  if (markDismissed) companionWhisperDismissed = true;
  if (!companionWhisper || companionWhisper.hidden) return;
  if (immediate || prefersReducedMotion) {
    companionWhisper.classList.remove('is-leaving');
    companionWhisper.hidden = true;
    return;
  }
  companionWhisper.classList.add('is-leaving');
  companionWhisperFadeTimer = setTimeout(() => {
    companionWhisper.classList.remove('is-leaving');
    companionWhisper.hidden = true;
  }, 340);
}

function resetCompanionWhisperGreeting() {
  hideCompanionWhisper({ immediate: true, markDismissed: false });
  companionWhisperShownKey = null;
  companionWhisperDismissed = false;
}

function syncCompanionWhisper() {
  if (
    appView !== 'pack' ||
    (stageState !== 'enter' && stageState !== 'idle') ||
    isTearing ||
    isAnyTopToastVisible() ||
    isAnyModalOpen()
  ) {
    hideCompanionWhisper({ immediate: true, markDismissed: false });
    return;
  }
  const greet = getCompanionGreeting(profile);
  if (!greet) {
    hideCompanionWhisper({ immediate: true, markDismissed: false });
    return;
  }
  const key = `${greet.pack?.id || ''}:${greet.card.id}:${greet.periodLabel}`;
  if (companionWhisperDismissed && companionWhisperShownKey === key) {
    companionWhisper.hidden = true;
    return;
  }
  if (!companionWhisper.hidden && companionWhisperShownKey === key) {
    return;
  }
  companionWhisperShownKey = key;
  companionWhisperDismissed = false;
  const favCnName = getCardCnName(greet.card);
  companionAvatar.src = greet.card.thumb;
  companionAvatar.alt = favCnName;
  companionKicker.textContent = `本命守护 · ${favCnName} · ${greet.periodLabel}`;
  companionLine.textContent = greet.line;
  companionWhisper.classList.remove('is-leaving');
  companionWhisper.hidden = false;
  clearTimeout(companionWhisperHideTimer);
  companionWhisperHideTimer = setTimeout(() => {
    hideCompanionWhisper({ immediate: false, markDismissed: true });
  }, 4200);
}

companionWhisper.addEventListener('click', async (e) => {
  e.stopPropagation();
  hideCompanionWhisper({ immediate: true, markDismissed: true });
  const fav = profile.favoriteCard;
  if (!fav) return;
  sound.call('click');
  if (fav.packId && fav.packId !== activePack.id) {
    await switchActivePack(fav.packId);
  }
  setAppView('gallery', fav.cardId);
});

function hideAllTopToastNodes() {
  notifyCenter.hideAll({ immediate: true });
  if (pullBanner) pullBanner.hidden = true;
  if (fortuneToast) fortuneToast.hidden = true;
}

function dismissActiveTopToast({ immediate = false } = {}) {
  notifyCenter.clearAllPush({ immediate });
  notifyCenter.dismissActiveAch({ pumpNext: false, immediate });
}

const BANNER_KICKER_MAP = {
  'DAILY SUPPLY · 0 包': '库存不足',
  'SUPPLY INSUFFICIENT': '库存不足',
  'TICKETS LIMIT': '库存提示',
  'TIME REGRET CARD': '后悔卡',
  'TIME REWIND': '时光回溯',
  'LUCK BOOST ARMED': '幸运加持',
  'PACK BOX EXPAND': '卡盒扩容',
  'PACK BOX UNLOCKED': '卡包盒解锁',
  'SHAKE LOCKED': '摇包未解锁',
  'MOTION SENSOR': '体感摇包',
  'MOTION SHAKE READY': '体感已开启',
  'CLOUD ARCHIVE SYNCED': '云端同步',
  'STARDUST WORKSHOP': '星尘工坊',
  'STARLIGHT ORACLE': '星象占卜',
  'LUCKY SHARE': '好运分享',
  '48H COOLDOWN': '冷却中',
  'COPIED · 好运口令已复制': '口令已复制',
  'COPY TIP': '复制提示',
  'SELECTOR NOTICE': '自选契约',
  'ARCHIVE CONTRACT FULFILLED': '自选收录',
  'COMPANION BOUND · 本命缔结': '本命守护',
  'WISH LOCKED': '心愿定轨',
  'WISH LOCKED · 心愿定轨已开启': '心愿定轨',
  'WISH FULFILLED · 心愿定轨达成': '心愿达成',
  'NFC TOY RESONANCE': 'NFC 感应',
  'ACOUSTIC ATELIER': '听声鉴卡',
  'LISTEN LIMIT': '试听上限',
  'LISTEN FIRST': '听声提示',
  'SELECT TIER': '请选择等级',
  'ULTRA RARE HIT': 'ULTRA · 鎏金',
  'SECRET RARE DISCOVERED': 'SECRET · 秘藏',
  '✧ TIER-6 LIVE RARE DISCOVERED ✧': 'LIVE · 极光动态',
  'GOD PACK TRIGGERED': '欧皇全闪包',
  '✧ GOD PACK · LIVE RARE INSIDE ✧': '欧皇全闪 · LIVE',
  '✧ GOD PACK INSIDE ✧': '欧皇全闪包',
  '✧ MIRACLE DROP · 稀世秘钥天降 ✧': '稀世秘钥',
  '✧ HARD PITY GUARANTEED ✧': '大保底触发',
  '★ SOFT PITY GUARANTEED ★': '小保底触发',
  'ACHIEVEMENT READY · 粒子光效待领取': '成就达成',
  'WELCOME ARCHIVE SUPPLY': '典藏补给',
  'TIME REWIND · 后悔重抽': '时光回溯',
  'GOD PACK ARMED': '欧皇加持',
  'GOD PACK CANCELLED': '取消加持',
  'LUCK BOOST CANCELLED': '取消加持',
  'WORKSHOP REDEEMED': '工坊兑换',
  'WISH TRACKING': '心愿定轨',
  'DISMANTLE PROTECTED': '分解保护',
  'ALCHEMY FORGE': '定向锻造',
  'ALCHEMY FURNACE': '炼金熔炉',
  'ALCHEMY TRADE-UP': '汰换升阶',
  'CARD POLISH': '精修抛光',
  'TARGETED FORGE': '定向锻造',
  'DEV MODE': '测试模式',
  'DEV RESET': '测试重置',
  'DEV REWARD': '测试发放',
  'DEV FORTUNES SEEDED': '测试签语',
  'MAILBOX': '邮件信箱',
  'PACK WHITELIST': '卡包权限',
  'ACCOUNT BANNED': '账号状态',
};

function normalizeBannerKicker(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'PRISM 典藏';
  if (BANNER_KICKER_MAP[s]) return BANNER_KICKER_MAP[s];
  // 去掉冗长英文前缀（保留简短中文部分，例如 "FOIL · 逆闪异画" -> "逆闪异画"）
  const parts = s.split(/\s*·\s*/);
  if (parts.length === 2 && /^[A-Z0-9\s✧★-]+$/.test(parts[0]) && /[\u4e00-\u9fa5]/.test(parts[1])) {
    return parts[1].trim();
  }
  return s;
}

function flushDeferredFortune() {
  if (!deferredFortune) return;
  if (voiceCaption && !voiceCaption.hidden) return;
  const fortune = deferredFortune;
  deferredFortune = null;
  showFortuneToast(fortune);
}

function showPullBanner(kicker, title, { durationMs = 2600, tier = 'ultra', silentSound = false } = {}) {
  const normKicker = normalizeBannerKicker(kicker);
  notifyCenter.pushBanner({
    kicker: normKicker,
    title: title || '',
    tier: tier || 'ultra',
    durationMs,
    silentSound,
  });
}

function showFortuneToast(fortune) {
  if (!fortune) return;
  if (voiceCaption && !voiceCaption.hidden) {
    deferredFortune = fortune;
    return;
  }
  const obj =
    typeof fortune === 'string'
      ? { tier: 'good', seal: '晴空朗吉签', date: todayKey(), text: fortune, todo: '' }
      : fortune;
  const tierMeta = getFortuneTierMeta(obj.tier || 'good');
  notifyCenter.pushFortune({
    seal: obj.seal || tierMeta.label,
    text: obj.text || '',
    fortuneTier: tierMeta.key,
    durationMs: 5600,
  });
}

fortuneCloseBtn?.addEventListener('click', () => {
  sound.call('click');
  notifyCenter.dismissByKind('fortune', { immediate: false });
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

  // 原神风格精简成就浮标（独立通道：无其他通知时于顶部按原样式出现，有通知时自动贴靠通知下方）
  const maxIndividual = 2;
  const batch = unique.slice(0, maxIndividual);
  const overflowCount = Math.max(0, unique.length - maxIndividual);
  const items = batch.map((ach, idx) => {
    const isLast = idx === batch.length - 1;
    return {
      id: ach.id || ach.title,
      tier: ach.tier || 'bronze',
      kicker: ach.visible ? '成就达成 · 可领取' : '隐藏成就 · 可领取',
      title: ach.title,
      moreCount: isLast ? overflowCount : 0,
      durationMs: 2900,
    };
  });
  notifyCenter.enqueueAchievements(items);
}

if (import.meta.env.DEV) {
  window.__prismTestPopups = ({
    voice: withVoice = false,
    fortune: withFortune = true,
    ach: withAch = true,
    banner: withBanner = true,
    shopkeeper: withShopkeeper = true,
  } = {}) => {
    if (withBanner) {
      showPullBanner('ULTRA RARE HIT', '超稀有金卡 · 葬送的芙莉莲', { durationMs: 3600, tier: 'ultra' });
    }
    if (withShopkeeper) {
      showShopkeeperDialog({
        mood: 'gift',
        badge: 'Lv.2 熟客',
        text: '哟，手气不错嘛！这包金光都快把柜台照亮了。',
        rewardLabel: '星尘 +15',
      });
    }
    if (withFortune) {
      showFortuneToast({
        tier: 'serendipity',
        seal: '碎冰火彩签',
        date: todayKey(),
        text: '细节里藏着惊艳时光的魔法，慢下来就能一眼捕捉。',
      });
    }
    if (withAch) {
      announceNewAchievements([
        { id: 'dev-demo-1', title: '金芒破晓', tier: 'gold', visible: false },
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
  syncStagePackArrows();
  if (!showLobbyHud) closeItemsPopover();
}

function renderItemsPopover() {
  if (!itemsPopoverList) return;
  const rows = [];
  const luckQty = profile.buffs.luck || 0;
  const wishQty = profile.buffs.wish || 0;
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
  if (wishQty > 0) {
    rows.push(`
      <button type="button" class="items-popover-row" data-buff="wish" data-item-type="wish">
        <span class="items-row-orb" aria-hidden="true">${getBuffIconSvg(BUFF_META.wish.iconKey, 22)}</span>
        <span class="items-row-copy">
          <strong>${BUFF_META.wish.name} <em>×${wishQty}</em></strong>
        </span>
        <span class="items-row-state">去定轨</span>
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
    (profile.buffs.wish || 0) +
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

function applyGodBuffToggle() {
  armedGodBuff = !armedGodBuff;
  rerollUnopenedStagePack();
  closeItemsPopover();
  if (armedGodBuff) {
    playGodArmEffect();
  } else {
    bgm.setGodMode(Boolean(currentPackRoll?.isGodPack));
  }
  updateHud();
}

function handleBuffItemClick(key, { anchorEl = null, skipConfirm = false } = {}) {
  if (key === 'openWorkshop') {
    closeItemsPopover();
    openAchModal('workshop');
    return;
  }
  if (key === 'wish' || key === 'selector') {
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
    updateHud();
  } else if (key === 'god' && (profile.buffs.god || 0) > 0) {
    if (!armedGodBuff && !skipConfirm) {
      const godQty = profile.buffs.god || 0;
      openInfoBubble(anchorEl || stageItemsBtn, {
        title: '确认装填欧皇全闪包',
        badge: `持有 ×${godQty} · 拆封时消耗 ×1`,
        body: '确认将当前补充包升级为五张全高罕的「欧皇全闪包」？装填后撕开本包即消耗 1 份欧皇全闪包（拆前可随时取消）。',
        iconHtml: getBuffIconSvg('god', 20),
        cancelLabel: '取消',
        actionLabel: '确认装填',
        actionTone: 'primary',
        onAction: () => {
          if ((profile.buffs.god || 0) <= 0 || armedGodBuff) return;
          applyGodBuffToggle();
        },
      });
      return;
    }
    applyGodBuffToggle();
  }
}

buffBar.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-buff]');
  if (!btn) return;
  sound.call('click');
  handleBuffItemClick(btn.dataset.buff, { anchorEl: btn });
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
  handleBuffItemClick(btn.dataset.buff, { anchorEl: btn });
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
      slotVisitCounts: [],
      postPassSwitchTicks: 0,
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
  if (!Array.isArray(sess.slotVisitCounts)) sess.slotVisitCounts = [];
  while (sess.slotVisitCounts.length < sess.slots.length) {
    sess.slotVisitCounts.push(0);
  }
  if (sess.slotVisitCounts.length > sess.slots.length) {
    sess.slotVisitCounts.length = sess.slots.length;
  }
  if ((sess.slotVisitCounts[sess.activeIdx] || 0) < 1) {
    sess.slotVisitCounts[sess.activeIdx] = 1;
  }
  for (const idx of [...sess.selectedIndices]) {
    if (idx >= sess.slots.length) sess.selectedIndices.delete(idx);
  }
  if ((profile.tickets || 0) < 2) {
    sess.multiMode = false;
    sess.selectedIndices.clear();
  }
  return sess;
}

function resetBoxSessionFuss(sess) {
  if (!sess) return;
  sess.fussCount = 0;
  sess.lastNagLevel = 0;
  sess.wasNaggedThisRound = false;
  sess.postPassSwitchTicks = 0;
  const len = sess.slots?.length || 0;
  sess.slotVisitCounts = Array.from({ length: len }, (_, i) => (i === sess.activeIdx ? 1 : 0));
}

let shopkeeperVoiceWaveTimer = null;

function stopShopkeeperVoice() {
  clearTimeout(shopkeeperVoiceWaveTimer);
  if (shopkeeperVoiceWave) shopkeeperVoiceWave.hidden = true;
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {}
}

function speakShopkeeperLine() {
  // 老板对话采用纯文字呈现，不再触发浏览器语音朗读
  stopShopkeeperVoice();
}

function syncShopClosedUi() {
  const closed = isShopClosedToday(profile);
  document.body.classList.toggle('shop-closed-today', closed);
  const showSign =
    closed &&
    appView === 'pack' &&
    !multiStage.isActive() &&
    (stageState === 'enter' || stageState === 'idle') &&
    !isTearing;
  if (shopClosedSign) {
    shopClosedSign.hidden = !showSign;
  }
  if (shopClosedReopenBtn && closed) {
    const info = buildShopClosedDialogue(profile);
    shopClosedReopenBtn.textContent = info.actionLabel || '赔礼重开';
  }
}

function hideShopkeeperBubble(animated = true) {
  stopShopkeeperVoice();
  notifyCenter.dismissByKind('shopkeeper', { immediate: !animated });
}

function showShopkeeperDialog(dlg) {
  if (!dlg || !dlg.text) return;
  stopShopkeeperVoice();

  // 按文字长度自适应显示时长（约 10 字/秒 + 基础阅读缓冲），作为手机顶部通知叠加排队弹出
  const charCount = String(dlg.text || '').replace(/\s+/g, '').length;
  const adaptiveMs = clamp(
    2200 + charCount * 92 + (dlg.rewardLabel ? 700 : 0) + (dlg.actionLabel ? 1800 : 0),
    3000,
    9200
  );
  const hideAfter = dlg.persistent ? Math.max(adaptiveMs, 10000) : adaptiveMs;

  const isBoing = dlg.sfx === 'boing';
  if (isBoing) {
    sound.call('boing');
  }

  notifyCenter.pushShopkeeper({
    text: dlg.text,
    badge: dlg.badge || '',
    mood: dlg.mood || 'normal',
    rewardLabel: dlg.rewardLabel || '',
    actionLabel: dlg.actionLabel || '',
    durationMs: hideAfter,
    silentSound: isBoing,
  });

  if (dlg.dirty) {
    persistProfile();
    updateHud();
  }
  if (dlg.unlockedAchievements?.length > 0) {
    announceNewAchievements(dlg.unlockedAchievements);
  }
  if (Array.isArray(dlg.newlyUnlockedFeatures) && dlg.newlyUnlockedFeatures.length > 0) {
    renderPackBoxTray();
    syncIdleHintAndShakeBtn();
    queueUnlockGuides(dlg.newlyUnlockedFeatures, { delayMs: 1150 });
  }
}

function showShopkeeperNag(text, { isReaction = false } = {}) {
  showShopkeeperDialog({
    mood: isReaction ? 'reaction' : 'normal',
    text,
  });
}

function nudgeShopClosedFeedback() {
  sound.call('boing');
  packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * 145;
  packPose.y.v -= 55;
  syncShopClosedUi();
  showShopkeeperDialog(buildShopClosedDialogue(profile));
}

function handleReopenShop() {
  const res = reopenShopWithStardust(profile);
  const sess = ipBoxSessions.get(activePack.id);
  if (sess) {
    resetBoxSessionFuss(sess);
  }
  persistProfile({ immediate: true });
  updateHud();
  renderPackBoxTray();
  syncShopClosedUi();
  showShopkeeperDialog(res);
}

function maybeGreetFriendReferralOnStage() {
  if (appView !== 'pack' || isAnyModalOpen() || multiStage.isActive()) return;
  if (stageState !== 'idle' && stageState !== 'enter') return;
  if (isShopClosedToday(profile)) {
    syncShopClosedUi();
    return;
  }
  const dlg = buildFriendReferralDialogue(profile);
  if (dlg) {
    showShopkeeperDialog({ ...dlg, sfx: 'shopBell' });
  }
}

function triggerShopkeeperPullReaction({
  isGodPack = false,
  maxRank = 1,
  topCardCn = '',
  hasSssCard = false,
  hasRelicCard = false,
} = {}) {
  const wasNagged = lastPullShopkeeperNagged;
  lastPullShopkeeperNagged = false;
  const dlg = evaluatePostPullShopkeeper(profile, {
    wasNagged,
    isGodPack,
    maxRank,
    topCardCn,
    hasSssCard,
    hasRelicCard,
  });
  if (dlg) {
    showShopkeeperDialog(dlg);
  }
}

function maybeTriggerShopkeeperNag(sess, { source = 'shake' } = {}) {
  if (!sess || !isPackBoxUnlocked(profile)) return;
  const dlg = evaluateShopkeeperFuss(profile, sess, new Date(), { source });
  if (!dlg) return;

  if (dlg.recordNagStat) {
    const achs = recordActivityStat(profile, 'shopkeeperNags', 1);
    if (achs.length > 0) {
      persistProfile();
      updateHud();
      announceNewAchievements(achs);
    }
  }
  if (dlg.isStrikeTrigger) {
    persistProfile({ immediate: true });
    updateHud();
    renderPackBoxTray();
    syncShopClosedUi();
  }
  showShopkeeperDialog(dlg);
}

function renderPackBoxTray() {
  if (!packBoxTray) return;
  const showOnStage = appView === 'pack' && !multiStage.isActive() && (stageState === 'enter' || stageState === 'idle') && !isTearing;
  document.body.classList.toggle('has-pack-box', showOnStage);
  if (!showOnStage) {
    packBoxTray.hidden = true;
    syncShopClosedUi();
    syncStagePackArrows();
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
    syncShopClosedUi();
    syncStagePackArrows();
    return;
  }

  // 同 IP 卡盒内重绘前记录横向/纵向滚动位置，防止点击靠后的卡包后弹回第 1 包
  const sameIpBox = packBoxTray.dataset.ip === activeIp.id;
  const prevListEl = sameIpBox ? packBoxTray.querySelector('.pbox-list') : null;
  const prevScrollLeft = prevListEl ? prevListEl.scrollLeft : 0;
  const prevScrollTop = prevListEl ? prevListEl.scrollTop : 0;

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
  const closedToday = isShopClosedToday(profile);
  const skInfo = getShopkeeperAffinityInfo(profile);
  const hasSkTaskDot = !closedToday && (skInfo.canClaimDailyGift || skInfo.canConsultIntel);
  const bossBellSvg = `<svg class="v-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M10 3.2v1.6M5.2 13.4a4.8 4.8 0 0 1 9.6 0v.8H5.2v-.8Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3.4 14.6h13.2M8.4 3.2h3.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
  packBoxTray.innerHTML = `
    <div class="pbox-head">
      <span class="pbox-title">${boxIpTitle}盒 <em>${cap}/${maxSlots}</em></span>
      <span class="pbox-head-actions">
        <button
          type="button"
          class="pbox-affinity-btn${hasSkTaskDot ? ' has-dot' : ''}"
          data-shopkeeper-affinity="1"
          aria-label="打开店老板好感度系统（当前 Lv.${skInfo.level} ${skInfo.current.title}）"
          title="店老板好感度 · Lv.${skInfo.level} ${skInfo.current.title}"
        >Lv.${skInfo.level}</button>
        <button
          type="button"
          class="pbox-boss-btn${closedToday ? ' is-closed' : ''}"
          data-shopkeeper-chat="1"
          aria-label="${closedToday ? '店铺已打烊，点击向老板赔礼重开' : '按响柜台铃和卡牌店老板聊两句'}"
          title="${closedToday ? '老板今日打烊中 · 点击查看/赔礼重开' : '按响柜台铃 · 和卡牌店老板聊两句'}"
        >${bossBellSvg}</button>
      </span>
    </div>
    <div class="pbox-list">${slotButtonsHtml}${addSlotHtml}</div>
  `;
  packBoxTray.dataset.ip = activeIp.id;
  packBoxTray.hidden = false;
  const nextListEl = packBoxTray.querySelector('.pbox-list');
  if (nextListEl && sameIpBox) {
    nextListEl.scrollLeft = prevScrollLeft;
    nextListEl.scrollTop = prevScrollTop;
  }
  syncShopClosedUi();
  syncStagePackArrows();
}

function selectPackBoxSlot(idx, { dirOverride = 0, scrollIntoView = false } = {}) {
  if ((stageState !== 'idle' && stageState !== 'enter') || tearState.p.to > 0.05) return;
  if (!isPackBoxUnlocked(profile)) return;
  if (isShopClosedToday(profile)) {
    nudgeShopClosedFeedback();
    return;
  }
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

  const dir = dirOverride || (idx > sess.activeIdx ? 1 : -1);
  sess.activeIdx = idx;
  sess.slotVisitCounts[idx] = (sess.slotVisitCounts[idx] || 0) + 1;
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
  if (scrollIntoView) {
    const activeSlotEl = packBoxTray?.querySelector(`.pbox-slot[data-box-slot="${idx}"]`);
    activeSlotEl?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
  }
  renderDevShakeInspector();
  maybeTriggerShopkeeperNag(sess, { source: 'switch' });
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
  const affinityBtn = e.target.closest('[data-shopkeeper-affinity]');
  if (affinityBtn) {
    openShopkeeperModal();
    return;
  }
  const bossBtn = e.target.closest('[data-shopkeeper-chat]');
  if (bossBtn) {
    const dlg = chatWithShopkeeper(profile, {
      boxSession: ensureActiveBoxSession(),
      activePack,
      packState: getActivePackState(),
    });
    if (dlg) {
      showShopkeeperDialog(dlg);
      renderPackBoxTray();
    }
    return;
  }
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
    if (isShopClosedToday(profile)) {
      nudgeShopClosedFeedback();
      return;
    }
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

function announceCardFlipNotifications(
  def,
  foilVariant,
  { wishFulfilled = false, pityRevealed = null, appraisal = null, gradeEvolution = null, unlockedAchievements = [] } = {},
  { silentBanner = false } = {}
) {
  const rank = RARITY_META[def?.rarity]?.rank || 1;
  const gradingOn = isGradingAlchemyEnabled();
  const activeAppraisal = gradingOn ? appraisal : null;
  const appraisalSummary = activeAppraisal
    ? ` · ${activeAppraisal.gradeShort} ${activeAppraisal.wearCategoryLabel} (${activeAppraisal.wearPctStr})`
    : '';
  const foilSuffix = foilVariant ? `（${foilVariant.label}）` : '';
  const pityPrefix = pityRevealed === 'hard' ? '大保底 · ' : pityRevealed === 'soft' ? '小保底 · ' : '';

  if (wishFulfilled) {
    showPullBanner(
      `${pityPrefix}心愿达成`,
      `期盼已久的【${getCardCnName(def)}】回应了你的心愿${appraisalSummary}`,
      { durationMs: 3200, tier: 'wish' }
    );
  } else if (!silentBanner && rank >= 4) {
    if (def.rarity === 'live') {
      showPullBanner(
        `${pityPrefix}极光动态`,
        `极光动态 · ${getCardCnName(def)}${foilSuffix}${appraisalSummary}`,
        { durationMs: 3600, tier: 'live' }
      );
    } else if (def.rarity === 'secret') {
      showPullBanner(
        `${pityPrefix}秘藏全幅`,
        `秘藏全幅 · ${getCardCnName(def)}${foilSuffix}${appraisalSummary}`,
        { durationMs: 3000, tier: 'secret' }
      );
    } else {
      showPullBanner(
        `${pityPrefix}皇家鎏金`,
        `超稀有金卡 · ${getCardCnName(def)}${foilSuffix}${appraisalSummary}`,
        { durationMs: 2500, tier: 'ultra' }
      );
    }
  } else if (
    !silentBanner &&
    activeAppraisal &&
    (activeAppraisal.isBlackGold || activeAppraisal.isGoldOrBetter || activeAppraisal.isRelic || activeAppraisal.isLuckyWear)
  ) {
    const specialTag = activeAppraisal.isBlackGold
      ? '10★ 黑金无瑕'
      : activeAppraisal.isGoldOrBetter
        ? '10 璀璨金标'
        : activeAppraisal.isRelic
          ? 'R10 千年遗物'
          : '吉祥靓号';
    showPullBanner(
      `品相鉴定 · ${specialTag}`,
      `${getCardCnName(def)} · 磨损 ${activeAppraisal.wearPctStr}（${activeAppraisal.wearCategoryLabel}）`,
      { durationMs: 3000, tier: activeAppraisal.isBlackGold ? 'live' : 'ultra' }
    );
  }

  if (unlockedAchievements?.length > 0) {
    announceNewAchievements(unlockedAchievements);
  }
}

function finalizePendingMultiPull({ silent = false } = {}) {
  if (!pendingMultiPullMeta || pendingMultiPullMeta.finalized) return;
  pendingMultiPullMeta.finalized = true;
  const meta = pendingMultiPullMeta;

  // 若玩家提前退出，静默补录尚未翻开的叠放高阶卡，确保绝不丢卡
  let anyCommitted = false;
  for (const cardRec of meta.stackCards || []) {
    if (cardRec.committed) continue;
    cardRec.committed = true;
    cardRec.revealed = true;
    const unlockRes = unlockCardInProfile(profile, activePack.id, cardRec.def, cardRec.foilVariant, {
      copy: cardRec.copy,
      packContext: cardRec.packContext,
    });
    cardRec.copy = unlockRes.copy;
    cardRec.appraisal = unlockRes.appraisal;
    cardRec.gradeEvolution = unlockRes.gradeEvolution;
    cardRec.collectionScoreGain = unlockRes.collectionScoreGain || 0;
    cardRec.isNew = unlockRes.isNew;
    cardRec.wishFulfilled = Boolean(unlockRes.wishFulfilled);
    cardRec.stardustGain = unlockRes.stardustGain || 0;
    anyCommitted = true;
  }

  let godBonusBoxExpand = false;
  const completionAchMap = new Map();
  for (const ps of meta.packSettlements || []) {
    const fin = finalizePackSettlement(profile, activePack, ps.roll, ps.packContext);
    if (fin.godBonusBoxExpand) godBonusBoxExpand = true;
    for (const a of fin.unlockedAchievements || []) completionAchMap.set(a.id, a);
    anyCommitted = true;
  }

  const multiPullAffinityRes = recordPullForShopkeeper(profile, {
    packId: activePack.id,
    packName: activePack.name,
    topRarity: meta.topRarity || 'common',
    topRank: meta.maxRank || 1,
    topCardCn: meta.topCardCn || '',
    isGod: meta.godCount > 0,
    isDoubleHigh: (meta.highCount || 0) >= 2,
  });

  if (anyCommitted || multiPullAffinityRes) {
    persistProfile({ immediate: true });
    syncGradingFeatureGates({ announceUnlocks: !silent });
    updateHud();
  }

  if (silent) return;

  if (multiPullAffinityRes?.milestoneHit) {
    const m = multiPullAffinityRes.milestoneHit;
    showShopkeeperDialog({
      mood: 'gift',
      badge: `抽卡满 ${m.days} 天`,
      text: `不知不觉你已经来小店拆卡满 ${m.days} 天啦！老板记在心里了，额外送你 +${m.bonus} 好感度【${m.label}】！`,
      durationMs: 6200,
    });
  }

  if (godBonusBoxExpand) {
    showPullBanner(
      '✧ MIRACLE DROP · 稀世秘钥天降 ✧',
      '欧皇包触发奇迹共鸣 · 额外获得【典藏扩盒令 ×1】！',
      { durationMs: 4200, tier: 'live' }
    );
  }
  const completionAchs = [...completionAchMap.values()];
  if (completionAchs.length > 0) {
    setTimeout(() => announceNewAchievements(completionAchs), 260);
  }
  if (meta.firstPullFortune) {
    setTimeout(() => showFortuneToast(meta.firstPullFortune), 420);
  }
  if (meta.wasNagged) {
    lastPullShopkeeperNagged = true;
  }
  if (isPackBoxUnlocked(profile) && (meta.wasNagged || meta.godCount > 0 || meta.maxRank >= 5)) {
    setTimeout(() => {
      triggerShopkeeperPullReaction({
        isGodPack: meta.godCount > 0,
        maxRank: meta.maxRank,
        topCardCn: meta.topCardCn || '',
      });
    }, 640);
  }
}

function executeMultiPackBurst(plan) {
  if (hasZeroAllowedPacks()) {
    sound.call('boing');
    showPullBanner('PACK WHITELIST', '当前账号暂未开通任何卡包权限，请先查收邮件或联系馆长开通', { durationMs: 3000 });
    return null;
  }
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
  const packSettlements = [];
  const lowCards = [];
  const stackCards = [];
  const immediateAchMap = new Map();
  let firstPullFortune = null;
  let totalNew = 0;
  let totalDust = 0;
  let godCount = 0;
  let maxRank = 1;
  let topRarity = 'common';
  let topCard = null;
  let uidSeq = 0;

  const basePackState = getActivePackState();
  const topPackRank = RARITY_META[getPackHardPityRarity(activePack)]?.rank || 5;
  // 本地模拟多包连抽内逐包大小保底推进（实际 profile.pity 在全部翻完后结算，避免翻前剧透）
  const simPity = {
    soft: Number(basePackState?.pity?.soft) || 0,
    hard: Number(basePackState?.pity?.hard) || 0,
  };

  for (let i = 0; i < totalPacks; i++) {
    const simPackState = { ...basePackState, pity: { ...simPity } };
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
          : generatePackRoll(activePack, simPackState, {
              forceGod: false,
              luckBoost: consumeLuck,
              wishCardId: profile.wishes?.[activePack.id] || null,
            });
      if (boxSlot) boxSlot.consumed = true;
      packLabel = `卡盒 · 第 ${slotIdx + 1} 包`;
    } else {
      roll = generatePackRoll(activePack, simPackState, {
        forceGod: consumeGod,
        luckBoost: consumeLuck,
        wishCardId: profile.wishes?.[activePack.id] || null,
      });
      packLabel = `五连 · 第 ${i + 1} 包`;
    }

    simPity.soft = (roll.maxRank || 1) >= 4 ? 0 : simPity.soft + 1;
    simPity.hard = (roll.maxRank || 1) >= topPackRank ? 0 : simPity.hard + 1;

    const burstRes = settlePackBurst(profile, activePack, roll, {
      freeReroll: false,
      consumeLuck,
      consumeGod,
    });
    if (burstRes.firstPullFortune && !firstPullFortune) firstPullFortune = burstRes.firstPullFortune;
    for (const a of burstRes.unlockedAchievements || []) immediateAchMap.set(a.id, a);
    packSettlements.push({ roll, packContext: burstRes.packContext });
    if (roll.isGodPack) godCount++;
    if (roll.maxRank > maxRank) {
      maxRank = roll.maxRank;
      topRarity = roll.topRarity;
    }

    preloadPackAssets(roll.entries);
    voice.preloadForCards(roll.entries.map((e) => e.def));

    roll.entries.forEach((entry, slotIndex) => {
      const rank = RARITY_META[entry.def.rarity]?.rank || 1;
      // 多包连抽规则：
      // - 等级 I/II 直接明牌飞入旁侧卡池 -> 立即入库并计入低阶战利品
      // - 等级 III 及以上叠放主舞台未翻开 -> 严格延迟至翻开那一刻才入库并触发该卡提醒与成就！
      const autoPool = rank <= 2;
      let cardRec;
      if (autoPool) {
        const unlockRes = unlockCardInProfile(profile, activePack.id, entry.def, entry.foilVariant, {
          copy: entry.copy,
          packContext: burstRes.packContext,
        });
        if (unlockRes.isNew) totalNew++;
        totalDust += unlockRes.stardustGain || 0;
        for (const a of unlockRes.unlockedAchievements || []) immediateAchMap.set(a.id, a);
        cardRec = {
          uid: `mp-${++uidSeq}`,
          packIndex: i,
          slotIndex,
          packLabel,
          def: entry.def,
          foilVariant: entry.foilVariant,
          copy: unlockRes.copy,
          appraisal: unlockRes.appraisal,
          collectionScoreGain: unlockRes.collectionScoreGain || 0,
          isNew: unlockRes.isNew,
          wishFulfilled: Boolean(unlockRes.wishFulfilled),
          stardustGain: unlockRes.stardustGain || 0,
          packContext: burstRes.packContext,
          committed: true,
          revealed: true,
          rank,
        };
        lowCards.push(cardRec);
      } else {
        cardRec = {
          uid: `mp-${++uidSeq}`,
          packIndex: i,
          slotIndex,
          packLabel,
          def: entry.def,
          foilVariant: entry.foilVariant,
          copy: entry.copy || null,
          appraisal: null,
          collectionScoreGain: 0,
          isNew: false,
          wishFulfilled: false,
          stardustGain: 0,
          packContext: burstRes.packContext,
          committed: false,
          revealed: false,
          rank,
        };
        stackCards.push(cardRec);
      }
      if (!topCard || rank > topCard.rank || (rank === topCard.rank && entry.foilVariant && !topCard.foilVariant)) {
        topCard = cardRec;
      }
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
    resetBoxSessionFuss(sess);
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
  sound.call('burst', godCount > 0, activeIp.id);
  if (godCount > 0) bgm.setGodMode(true);

  // WebGL 舞台同步释放 IP 主题冲击波与彩屑（不提前按隐藏 LIVE 稀有度变色剧透）
  if (!prefersReducedMotion && vfxRenderer) {
    const cx = vw * 0.5;
    const cy = vh * 0.45;
    const ipBurst = IP_BURST_PALETTES[activeIp.id] || IP_BURST_PALETTES.frieren;
    const accentColor = godCount > 0 ? '#ffd454' : ipBurst.rings[0];
    vfxRenderer.pushShockRing({ x: cx, y: cy, r0: 44, r1: Math.min(vw, vh) * 0.48, age: 0, life: 0.5, color: accentColor, width: 4.5 });
    vfxRenderer.pushShockRing({ x: cx, y: cy, r0: 28, r1: Math.min(vw, vh) * 0.58, age: -0.06, life: 0.58, color: ipBurst.rings[1], width: 2.8 });
    vfxRenderer.emitScreenSparks(cx, cy, {
      count: isCoarsePointer ? 32 : 56,
      colors: godCount > 0 ? ['#ffd454', '#fff4b8', ...ipBurst.sparks] : ipBurst.sparks,
      speedMin: 200,
      speedMax: 680,
      gravity: 520,
      lifeMin: 0.42,
      lifeMax: 0.9,
      scaleMin: 0.8,
      scaleMax: 1.6,
    });
    backdropRenderer?.triggerImpact(godCount > 0 ? 'secret' : 'ultra', prefersReducedMotion);
  }

  const immediateAchs = [...immediateAchMap.values()];
  if (immediateAchs.length > 0) {
    announceNewAchievements(immediateAchs);
  }

  const highCount = stackCards.filter((c) => (c.rank || 1) >= 4).length;
  pendingMultiPullMeta = {
    firstPullFortune,
    wasNagged,
    godCount,
    maxRank,
    topRarity,
    topCardCn: topCard?.def ? getCardCnName(topCard.def) : '',
    highCount,
    stackCards,
    packSettlements,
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
  onFlipStackCard: (cardRec, { silentBanner = false } = {}) => {
    if (!cardRec || cardRec.committed) return null;
    cardRec.committed = true;
    const unlockRes = unlockCardInProfile(profile, activePack.id, cardRec.def, cardRec.foilVariant, {
      copy: cardRec.copy,
      packContext: cardRec.packContext,
    });
    persistProfile();
    updateHud();
    announceCardFlipNotifications(cardRec.def, cardRec.foilVariant, unlockRes, { silentBanner });
    syncTopShareButton();
    return {
      copy: unlockRes.copy,
      appraisal: unlockRes.appraisal,
      gradeEvolution: unlockRes.gradeEvolution,
      collectionScoreGain: unlockRes.collectionScoreGain || 0,
      isNew: unlockRes.isNew,
      wishFulfilled: Boolean(unlockRes.wishFulfilled),
      stardustGain: unlockRes.stardustGain || 0,
    };
  },
  onAllCollected: () => {
    finalizePendingMultiPull({ silent: false });
  },
  onInspectCard: (cardId) => {
    setAppView('gallery', cardId);
  },
  onPullFiveAgain: () => {
    if ((profile.tickets || 0) < 5) {
      sound.call('boing');
      return;
    }
    finalizePendingMultiPull({ silent: true });
    runMultiPackPull({ count: 5, allowFromComplete: true });
  },
  onExitToSingle: () => {
    finalizePendingMultiPull({ silent: true });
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
  if (isShopClosedToday(profile)) {
    nudgeShopClosedFeedback();
    return;
  }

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
  if (spreadResultFooter) spreadResultFooter.hidden = true;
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
  setTimeout(() => flushPendingFeatureGuides(), 240);
});
shopkeeperActionBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  handleReopenShop();
});
shopClosedReopenBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  handleReopenShop();
});

boxExpandBody?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-expand-ip]');
  if (!btn || btn.disabled) return;
  sound.call('click');
  const ipId = btn.dataset.expandIp;
  const targetIp = getAllIps().find((x) => x.id === ipId);
  const curSlots = getIpBoxSlots(profile, ipId);
  const maxSlots = GAME_CONFIG.packBox?.maxSlots ?? 5;
  const holdCount = profile.buffs?.boxExpand || 0;
  openInfoBubble(btn, {
    title: '确认使用典藏扩盒令',
    badge: `消耗 ×1 · 当前持有 ×${holdCount}`,
    body: `确认消耗 1 枚稀世道具「典藏扩盒令」，将【${targetIp?.name || ipId}】卡包盒永久扩容至 ${Math.min(maxSlots, curSlots + 1)} / ${maxSlots} 个可选卡包槽位？`,
    iconHtml: getBuffIconSvg('boxExpand', 20),
    cancelLabel: '取消',
    actionLabel: '确认扩容',
    actionTone: 'primary',
    onAction: () => {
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
      showPullBanner(
        'PACK BOX EXPANDED · 卡盒扩容成功',
        `【${targetIp?.name || ipId}】卡包盒已永久扩容至 ${res.slots} / ${res.maxSlots} 个可选卡包槽位！`,
        { durationMs: 3200, tier: 'secret' }
      );
      if (res.unlockedAchievements?.length > 0) {
        setTimeout(() => announceNewAchievements(res.unlockedAchievements), 900);
      }
    },
  });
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
  const activeAchs = getActiveAchievements();
  const achDone = activeAchs.filter((a) => Boolean(profile.achievements?.[a.id])).length;
  achCountLabel.textContent = `${achDone}/${activeAchs.length}`;

  const rankInfo = getCollectorRankInfo(profile);
  topRankCrest.innerHTML = getRankCrestSvg(rankInfo.current.level, 17);
  const cloudUser = cloudSync.getUser();
  accountLabel.textContent = cloudUser ? cloudUser.displayName : rankInfo.current.title;

  // 大小保底富文本说明（高亮数字 + 内联稀有度等级徽章）
  const softMax = GAME_CONFIG.pity.soft.threshold;
  const hardMax = GAME_CONFIG.pity.hard.threshold;
  const softCur = clamp(packState.pity.soft || 0, 0, softMax - 1);
  const hardCur = clamp(packState.pity.hard || 0, 0, hardMax - 1);
  const softRem = Math.max(1, softMax - softCur);
  const hardRem = Math.max(1, hardMax - hardCur);
  const topRar = getPackHardPityRarity(activePack);
  const topShort = topRar === 'live' ? 'LIVE' : '秘藏';

  const isGodReady = armedGodBuff || devForceGodOnce || Boolean(currentPackRoll?.isGodPack && (stageState === 'enter' || stageState === 'idle') && armedGodBuff);

  const buildRichPityHtml = () => {
    const ultraBadge = `<span class="pity-tier-badge is-ultra">${getRarityCrestSvg('ultra', 12)}<span>鎏金</span></span>`;
    const topBadge = `<span class="pity-tier-badge is-${topRar}">${getRarityCrestSvg(topRar, 12)}<span>${topShort}</span></span>`;
    if (isGodReady) {
      return `<span class="pity-tier-badge is-god">${getRarityCrestSvg('live', 12)}<span>欧皇全闪包已装填</span></span> <span class="pity-sep">·</span> 必出全高罕`;
    }
    if (hardRem === 1) {
      return `本包必出 ${topBadge}`;
    }
    if (softRem === 1) {
      return `本包必出 ${ultraBadge} <span class="pity-sep">·</span> 再抽 <strong class="pity-num is-top is-${topRar}">${hardRem}</strong> 包必出 ${topBadge}`;
    }
    return `再抽 <strong class="pity-num is-ultra">${softRem}</strong> 包必出 ${ultraBadge} <span class="pity-sep">·</span> 再抽 <strong class="pity-num is-top is-${topRar}">${hardRem}</strong> 包必出 ${topBadge}`;
  };

  let simplePityLabel = `再抽 ${softRem} 包必出鎏金 · 再抽 ${hardRem} 包必出${topShort}`;
  if (isGodReady) {
    simplePityLabel = '欧皇全闪包已装填 · 必出全高罕';
  } else if (hardRem === 1) {
    simplePityLabel = `本包必出 ${topShort}`;
  } else if (softRem === 1) {
    simplePityLabel = `本包必出鎏金 · 再抽 ${hardRem} 包必出${topShort}`;
  }

  if (stagePityText) {
    stagePityText.innerHTML = buildRichPityHtml();
    stagePityText.classList.toggle('is-ready', isGodReady || hardRem === 1 || softRem === 1);
  }
  if (spreadPitySummary) {
    spreadPitySummary.innerHTML = buildRichPityHtml();
  }
  if (spreadStockVal) {
    spreadStockVal.textContent = String(ticketQty);
  }
  if (spreadStockChip) {
    spreadStockChip.classList.toggle('empty', ticketQty <= 0);
  }
  if (pityTextEl) pityTextEl.textContent = simplePityLabel;
  if (hardPityText) hardPityText.textContent = hardRem === 1 ? `本包必出${topShort}` : `再抽 ${hardRem} 包必出${topShort}`;

  // 听声鉴卡入口角标与管理员快捷面板状态
  const scStatus = getSoundChallengeStatus(profile);
  if (soundChallengeBadge) {
    soundChallengeBadge.textContent = String(scStatus.remaining);
  }
  if (soundChallengeBtn) {
    soundChallengeBtn.classList.toggle('is-exhausted', scStatus.remaining <= 0);
    soundChallengeBtn.title = `听声鉴卡 · 今日剩余 ${scStatus.remaining}/${scStatus.limit} 次`;
  }
  if (adminTestPanel) {
    adminTestPanel.hidden = !cloudSync.isAdminAccount();
  }
  if (adminParticleStateLabel) {
    adminParticleStateLabel.textContent = isShakeParticlesUnlocked(profile) ? '摇包粒子：已解锁' : '摇包粒子：纯听声';
  }

  renderBuffQuickBar();
  syncIdleHintAndShakeBtn();
  syncStageLobbyHud();
  syncCompanionWhisper();
  syncTopShareButton();
  syncEventBoostHud();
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
  const unclaimedAchCount = getUnclaimedAchievements(profile).length;
  const canShareToday = shareQuota.canShare && todayBuffs.length > 0;
  const isSpreadRevealed = stageState === 'spread' && cards.some((c) => c.revealed);

  topShareBtn.classList.toggle('is-ready', canShareToday || inboxCount > 0);
  topShareBtn.classList.toggle('is-highlight', isSpreadRevealed);
  if (topShareDot) topShareDot.hidden = !(canShareToday || inboxCount > 0);
  if (mShareDot) mShareDot.hidden = !(canShareToday || inboxCount > 0);
  if (mTabWorkshopDot) mTabWorkshopDot.hidden = !(canShareToday || inboxCount > 0 || unclaimedAchCount > 0);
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
  const shakeUnlocked = isShakeUnlocked(profile);
  if (shakeBtn) {
    shakeBtn.hidden = !shakeUnlocked;
    shakeBtn.disabled = !canOpen;
    shakeBtn.title = isShakeParticlesUnlocked(profile)
      ? '摇包验包（声纹 + 粒子光效已解锁）'
      : '摇包听声验包（达成摇包/鉴卡成就可解锁粒子光效）';
  }
  if (soundChallengeBtn) {
    soundChallengeBtn.hidden = !shakeUnlocked;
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

  // 彻底移除「再来一包」按钮，改由总览底栏展示高亮保底进度 + 卡包剩余数
  againBtn.hidden = true;

  if (inMobileStack) {
    // 移动端单卡叠翻态：去除底部翻卡/全览按钮，玩家直接轻点/滑动卡牌交互，翻完第 5 张后再次轻点自动进入 5 卡总览
    if (singleNextBtn) singleNextBtn.hidden = true;
    flipAllBtn.hidden = true;
    regretBtn.hidden = true;
    if (spreadResultFooter) spreadResultFooter.hidden = true;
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

  if (unrevealed.length > 0) {
    flipAllBtn.hidden = false;
    flipAllBtn.textContent = `一键翻开 (${unrevealed.length})`;
    if (spreadResultFooter) spreadResultFooter.hidden = true;
  } else {
    flipAllBtn.hidden = true;
    if (spreadResultFooter) spreadResultFooter.hidden = false;
  }
  syncSingleStageHud();
}

/* ---------- 摇一摇验包 ---------- */
function nudgeNoTicketsFeedback() {
  sound.call('boing');
  packPose.rz.v += (Math.random() < 0.5 ? -1 : 1) * 140;
  packPose.y.v -= 110;
  if (hasZeroAllowedPacks()) {
    showPullBanner(
      'PACK WHITELIST',
      '当前账号暂未开通任何卡包白名单，请查收馆长邮件或联系管理员开通',
      { durationMs: 3200, tier: 'ultra' }
    );
    return;
  }
  showPullBanner(
    'DAILY SUPPLY · 0 包',
    '卡包库存已用完 · 明日 00:00 自动补给 +1 包，或碰一碰 NFC 玩具领每日好礼',
    { durationMs: 2800, tier: 'ultra' }
  );
}

function shakePackPeek() {
  if ((stageState !== 'idle' && stageState !== 'enter') || tearState.p.to > 0.05 || !currentPackRoll) return;
  if (!isShakeUnlocked(profile)) return;
  if (isShopClosedToday(profile)) {
    nudgeShopClosedFeedback();
    return;
  }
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

  // 首次解锁仅开放听声；达成成就解锁「摇包粒子光效」后才逸出稀有度荧光粒子提示
  packRenderer.setPeekAura(null, false);
  if (isShakeParticlesUnlocked(profile)) {
    vfxRenderer.emitTearEndPixelParticles(entries, tearVertices);
  }

  // 卡包盒计数与老板催促彩蛋检测（摇包频率保持不变）
  if (isPackBoxUnlocked(profile)) {
    const sess = ensureActiveBoxSession();
    const activeSlot = sess.slots[sess.activeIdx];
    if (activeSlot) activeSlot.shakes = (activeSlot.shakes || 0) + 1;
    sess.fussCount += 1;
    renderPackBoxTray();
    maybeTriggerShopkeeperNag(sess, { source: 'shake' });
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
  const unlocked = isShakeUnlocked(profile);
  mpMotionShakeBtn.classList.toggle('is-on', unlocked && Boolean(st.enabled));
  if (mpMotionShakePill) {
    mpMotionShakePill.textContent = !unlocked
      ? '待老板解锁'
      : st.enabled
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
    isShakeUnlocked(profile) &&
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

async function handleMotionShakeRowToggle() {
  sound.call('click');
  if (!isShakeUnlocked(profile)) {
    sound.call('boing');
    showPullBanner('SHAKE LOCKED', '待累计登录第 3 天，卡牌店老板传授「摇包听声」后再开启体感验包吧！', { durationMs: 2600 });
    return;
  }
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
}

mpMotionShakeBtn?.addEventListener('click', (e) => {
  if (e.target.closest('.info-tip-btn')) return;
  handleMotionShakeRowToggle();
});

mpMotionShakeBtn?.addEventListener('keydown', (e) => {
  if (e.target !== mpMotionShakeBtn) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    handleMotionShakeRowToggle();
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

    // 阶段 2：零遮挡「上 3 基础 + 下 2 放大高罕」结算总览阵（加大上下行距并确定前后层序，彻底消除上方卡片阴影波及下方卡片顶部）
    const hasRegretPill = canRegretCurrentSpread && (profile.buffs?.regret || 0) > 0;
    const topSafe = 66;
    const botSafe = hasRegretPill ? 124 : 98;
    const netH = Math.max(300, vh - topSafe - botSafe);
    const gapY = 28;
    const gapXTop = 8;
    const gapXBot = 12;

    let wTop = Math.min((vw - 20 - gapXTop * 2) / 3, netH * 0.41 * CARD_ASPECT);
    let hTop = wTop / CARD_ASPECT;
    let wBot = Math.min((vw - 24 - gapXBot) / 2, netH * 0.50 * CARD_ASPECT);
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
      z: 2,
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
  // 确保 5 张卡全部翻开并优雅滑入 3+2 零遮挡总览阵；每张卡翻开瞬间各自触发对应提醒并进入手机叠加通知队列
  const pending = singleStackOrder.filter((c) => !c.revealed);
  pending.forEach((c, idx) => {
    setTimeout(() => {
      if (cards.includes(c) && !c.revealed) {
        flipCard(c, { silentBanner: false });
      }
    }, idx * 105);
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

function finalizePendingSinglePack({ silent = false } = {}) {
  if (!activePackContext || activePackContext.finalized || activePackContext._finalizing) return;
  const ctx = activePackContext;
  ctx._finalizing = true;

  // 若玩家在未翻完全部 5 张卡时提前退出/切包/关页，静默补录未翻卡，确保已扣券的卡绝不丢失
  for (const c of cards) {
    if (c.revealed) continue;
    c.revealed = true;
    const res = unlockCardInProfile(profile, activePack.id, c.def, c.foilVariant, {
      copy: c.copy,
      packContext: ctx,
    });
    c.copy = res.copy;
    c.appraisal = res.appraisal;
  }

  const fin = finalizePackSettlement(profile, activePack, currentPackRoll, ctx);
  ctx.finalized = true;
  ctx._finalizing = false;
  syncBoxSlotsWithPityAndWish(ipBoxSessions.get(activePack.id));

  // 本包全部揭晓完毕后，再记录本包战绩供店老板点评与连黑安慰，防止翻卡前剧透
  const rollEntries = currentPackRoll?.entries || [];
  const getEntryRank = (e) => e?.rank || RARITY_META[e?.def?.rarity]?.rank || 1;
  const topPullEntry = rollEntries.reduce((best, cur) => {
    if (!best) return cur;
    const bestRk = getEntryRank(best);
    const curRk = getEntryRank(cur);
    if (curRk !== bestRk) return curRk > bestRk ? cur : best;
    return cur?.foilVariant && !best?.foilVariant ? cur : best;
  }, null);
  const highCountInPack = rollEntries.filter((e) => getEntryRank(e) >= 4).length;
  const pullAffinityRes = recordPullForShopkeeper(profile, {
    packId: activePack.id,
    packName: activePack.name,
    topRarity: topPullEntry?.def?.rarity || currentPackRoll?.topRarity || 'common',
    topRank: topPullEntry ? getEntryRank(topPullEntry) : currentPackRoll?.maxRank || 1,
    topCardCn: topPullEntry?.def ? getCardCnName(topPullEntry.def) : '',
    isGod: Boolean(currentPackRoll?.isGodPack),
    isDoubleHigh: highCountInPack >= 2,
  });

  persistProfile({ immediate: true });
  syncGradingFeatureGates({ announceUnlocks: !silent });
  updateHud();

  if (silent) return;

  if (pullAffinityRes?.milestoneHit) {
    const m = pullAffinityRes.milestoneHit;
    showShopkeeperDialog({
      mood: 'gift',
      badge: `抽卡满 ${m.days} 天`,
      text: `不知不觉你已经来小店拆卡满 ${m.days} 天啦！老板记在心里了，额外送你 +${m.bonus} 好感度【${m.label}】！`,
      durationMs: 6200,
    });
  }

  if (fin.godBonusBoxExpand) {
    showPullBanner(
      '✧ MIRACLE DROP · 稀世秘钥天降 ✧',
      '欧皇全闪包触发 0.8% 奇迹共鸣 · 额外获得【典藏扩盒令 ×1】！',
      { durationMs: 4200, tier: 'live' }
    );
  }
  if (fin.unlockedAchievements?.length > 0) {
    announceNewAchievements(fin.unlockedAchievements);
  }

  if (pendingFortune) {
    const fortuneToShow = pendingFortune;
    pendingFortune = null;
    setTimeout(() => {
      showFortuneToast(fortuneToShow);
    }, 620);
  }

  const isGod = Boolean(currentPackRoll?.isGodPack);
  const maxRk = currentPackRoll?.maxRank || 1;
  const topCardCn = topPullEntry?.def ? getCardCnName(topPullEntry.def) : '';
  const hasSssCard = cards.some((c) => c.appraisal?.conditionGrade === 'SSS');
  const hasRelicCard = cards.some((c) => Boolean(c.appraisal?.isRelic));
  if (isPackBoxUnlocked(profile)) {
    setTimeout(() => {
      triggerShopkeeperPullReaction({
        isGodPack: isGod,
        maxRank: maxRk,
        topCardCn,
        hasSssCard,
        hasRelicCard,
      });
    }, 520);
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
  // 按下准备翻卡时才按需拉取当前单卡卡面纹理，撕包与选包阶段零剧透
  cardObj.view?.ensureTextureLoaded?.();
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
  cardObj.view?.ensureTextureLoaded?.();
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
        c.pose.z.v += 220;
        c.pose.s.v += 0.22;
        c.pose.y.v -= 50;
      }
    },
    onEscalationStart: (c, plan) => {
      return sound.call('startCardEscalation', plan, c.def.rarity, c.slot);
    },
    onStageStep: (c, step, stepIdx) => {
      const p = c.pose;
      const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
      const cardScreenW = baseCardWidth * p.s.x * persp;
      vfxRenderer?.spawnEscalationPulse(sx, sy, cardScreenW, step.rarity, stepIdx);
      if (!prefersReducedMotion) {
        c.pose.z.v += 62 + stepIdx * 24;
      }
    },
    onCommitFlip: (c, { fromEscalation = false } = {}) => {
      flipCard(c, { silentBanner, fromEscalation });
    },
  });
}

function flipCard(cardObj, { silentBanner = false, fromEscalation = false } = {}) {
  if (!cardObj || cardObj.revealed) return;
  cancelCardChoreography(cardObj, {
    keepRelease: fromEscalation,
    resolveAudio: fromEscalation,
  });
  if (pressedCard === cardObj) pressedCard = null;
  cardObj.revealed = true;
  cardObj.flippedAt = clockSec;

  const { def, foilVariant, copy } = cardObj;
  const rank = RARITY_META[def.rarity].rank;
  const unlockRes = unlockCardInProfile(profile, activePack.id, def, foilVariant, {
    copy,
    packContext: activePackContext,
  });
  const {
    isNew,
    copy: savedCopy,
    appraisal,
    collectionScoreGain,
    stardustGain,
    wishFulfilled,
  } = unlockRes;
  cardObj.copy = savedCopy;
  cardObj.appraisal = appraisal;
  persistProfile();
  updateHud();

  const gradingOn = isGradingAlchemyEnabled();
  const activeAppraisal = gradingOn ? appraisal : null;
  if (wishFulfilled) {
    cardObj.view.setStatusBadge('wish', '★ 心愿达成');
  } else if (activeAppraisal?.isBlackGold) {
    cardObj.view.setStatusBadge('sss', `10★ ${activeAppraisal.wearPctStr}`);
    sound.call('gradeSssChime');
  } else if (activeAppraisal?.isGoldOrBetter) {
    cardObj.view.setStatusBadge('sss', `10 ${activeAppraisal.wearPctStr}`);
    sound.call('gradeSssChime');
  } else if (activeAppraisal?.isRelic) {
    cardObj.view.setStatusBadge('relic', `R10 ${activeAppraisal.wearPctStr}`);
  } else if (activeAppraisal?.isLuckyWear) {
    cardObj.view.setStatusBadge('sss', `靓号 ${activeAppraisal.wearPctStr}`);
  } else if (isNew) {
    cardObj.view.setStatusBadge('new', 'NEW');
  } else if (unlockRes.gradeEvolution?.outcome === 'upgraded' && activeAppraisal) {
    cardObj.view.setStatusBadge('sss', `${activeAppraisal.gradeShort} ▲ +${stardustGain || 0}尘`);
  } else if (stardustGain > 0) {
    cardObj.view.setStatusBadge('dust', `+${stardustGain} 星尘`);
  } else if (activeAppraisal) {
    cardObj.view.setStatusBadge('dust', `${activeAppraisal.gradeShort} · ${activeAppraisal.wearPctStr}`);
  }
  cardObj.view.ensureTextureLoaded();

  cardObj.flip.configure(rank >= 4 ? 0.56 : 0.44, 0.25);
  cardObj.flip.to = 0;

  if (!prefersReducedMotion) {
    cardObj.pose.z.v += rank >= 6 ? 600 : rank >= 4 ? 500 : 280;
    cardObj.pose.y.v -= rank >= 6 ? 260 : rank >= 4 ? 225 : 135;
  } else {
    cardObj.flip.x = 0;
  }

  sound.call('cardFlip', def.rarity, cardObj.slot, { fromEscalation });
  vfxRenderer.spawnFlipBurst(cardObj, packWidth, vw, vh);
  backdropRenderer.triggerImpact(def.rarity, prefersReducedMotion);

  // Tier III+ (HOLO / ULTRA / SECRET / LIVE) 卡翻面后按需播放角色台词语音与电影感字幕
  if (getCardVoiceEntry(def)) {
    const flippedCardRef = cardObj;
    setTimeout(() => {
      if (cards.includes(flippedCardRef) && appView === 'pack') {
        voice.playCardVoice(def);
      }
    }, 240);
  }

  // 翻开当前卡的那一刻才触发该卡对应的出货/保底/心愿/品相提醒与成就
  announceCardFlipNotifications(def, foilVariant, unlockRes, { silentBanner });

  // 当本包所有 5 张卡都翻开后：收口保底/全包成就，并触发今日首签与店老板点评
  if (cards.every((c) => c.revealed)) {
    finalizePendingSinglePack({ silent: false });
  }

  cardObj.lastPullMeta = { isNew, stardustGain, wishFulfilled, appraisal, collectionScoreGain };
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
    const { def, foilVariant, copy } = entry;
    const slotIdx = entries.length - 1 - idx;
    const view = new Card3DView(def, {
      foilVariant,
      copy: copy || null,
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
      copy: copy || null,
      appraisal: copy ? evaluateCardAppraisal(def, copy) : null,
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
function setAppView(nextView, cardId = null, copyId = null) {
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
    galleryStudio.open(cardId, copyId);
    return;
  }

  appView = 'pack';
  document.body.classList.remove('view-gallery');
  $('#galleryView')?.classList.remove('is-appraisal-live');
  lastGalleryVoicePayload = null;
  if (galleryVoiceSubtitle) {
    galleryVoiceSubtitle.hidden = true;
    galleryVoiceSubtitle.classList.remove('is-playing');
  }
  galleryVoiceBtnEl?.classList.remove('is-playing');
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

  if (selectedIpFilter !== 'all' && !ips.some((ip) => ip.id === selectedIpFilter)) {
    selectedIpFilter = 'all';
  }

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

  if (visiblePacks.length === 0) {
    packGrid.innerHTML = `
      <div class="mail-empty-card" style="grid-column: 1 / -1;">
        <strong>当前账号暂无开放卡包</strong>
        <p>本典藏馆已开启卡包严格白名单，请联系馆长授权或前往「邮件信箱」领取解锁邀请。</p>
      </div>
    `;
    return;
  }

  const gradingOn = isGradingAlchemyEnabled();

  packGrid.innerHTML = visiblePacks
    .map((pack) => {
      const ip = getIpForPack(pack.id);
      const st = getPackState(profile, pack.id);
      const unlocked = Object.keys(st.owned).length;
      const total = pack.cards.length;
      const pct = Math.round((unlocked / Math.max(1, total)) * 100);
      const liveCount = pack.cards.filter((c) => c.rarity === 'live').length;
      const isCur = pack.id === activePack.id;
      const gradeSummary = gradingOn && unlocked > 0 ? computePackGradeSummary(pack, st) : null;
      const avgGradeBadgeHtml = gradeSummary
        ? `<span class="pack-avg-grade-pill${gradeSummary.isGoldMastered ? ' is-gold' : ''}" title="本系列已收录卡牌平均品相分">均分 ${gradeSummary.avgGradeStr}${gradeSummary.isGoldMastered ? ' ★' : ''}</span>`
        : '';

      return `<button
        type="button"
        class="pack-card${isCur ? ' active' : ''}${gradeSummary?.isGoldMastered ? ' is-gold-mastered' : ''}"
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
              <span class="pack-card-top-tags">
                ${avgGradeBadgeHtml}
                ${isCur ? '<span class="pack-card-active-tag">当前展台</span>' : ''}
              </span>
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

function showPackPreloadUi(label, { pct = 0 } = {}) {
  if (!packPreloadOverlay) return;
  const safePct = clamp(Math.round(Number(pct) || 0), 0, 100);
  if (packPreloadTitle) packPreloadTitle.textContent = label;
  if (packPreloadPct) packPreloadPct.textContent = `${safePct}%`;
  if (packPreloadFill) packPreloadFill.style.width = `${safePct}%`;
  if (packPreloadStatus) {
    packPreloadStatus.textContent = '仅首次进入需要加载，完成后再次打开即可秒进';
  }
  packPreloadOverlay.hidden = false;
}

function hidePackPreloadUi() {
  if (!packPreloadOverlay) return;
  packPreloadOverlay.hidden = true;
}

async function runPackPreloadWithOverlay(pack, ipId, { includeSharedSfx = true } = {}) {
  const ipObj = getIpForPack(pack.id);
  const titleText = `正在进入「${ipObj.name} · ${pack.code}」`;
  let showed = false;
  try {
    const res = await ensurePackAssetsCached(pack, ipId, {
      includeSharedSfx,
      onStart: ({ total, alreadyCached }) => {
        showed = true;
        const initPct = total > 0 ? Math.round((alreadyCached / total) * 100) : 0;
        showPackPreloadUi(titleText, { pct: initPct });
      },
      onProgress: ({ pct }) => {
        if (!showed) return;
        showPackPreloadUi(titleText, { pct });
      },
      onComplete: () => {
        if (!showed) return;
        showPackPreloadUi(titleText, { pct: 100 });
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

  // 切换卡包前静默收口当前尚未翻完的已拆卡包，确保保底与已付卡不丢失
  finalizePendingSinglePack({ silent: true });
  finalizePendingMultiPull({ silent: true });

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

  // 优先加载新 IP 封面主徽章并立刻切换卡包外形，不让旧 IP 封面残留在新卡包上
  coverEmblemImg = await loadImage(activePack.brand.coverEmblem).catch(() => null);
  getCardBackTexture(activePack.brand);
  bgm.setIpTheme(activeIp.id);
  enterFreshPack();

  // 切换至尚未缓存的新 IP 卡包时全量预加载并本地持久化，已缓存卡包直接 0ms 秒切
  await runPackPreloadWithOverlay(activePack, activeIp.id, { includeSharedSfx: false });
  prefetchIdleThumbs(activePack.cards);
  const cleanPackLabel = String(activePack.name || '').replace(/^[A-Z0-9]+\s*·\s*/, '');
  showPullBanner(
    '切换卡包',
    `${activeIp.name} · ${cleanPackLabel || activePack.code}`,
    { durationMs: 1850, tier: 'ultra' }
  );
}

packSwitchBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  openPackModal();
});

function cycleBoxPackSlot(delta) {
  if (isTearing || tearState.p.to > 0.05 || multiStage.isActive() || appView !== 'pack') return;
  if (stageState !== 'enter' && stageState !== 'idle') return;
  if (hasZeroAllowedPacks() || !isPackBoxUnlocked(profile)) return;
  if (isShopClosedToday(profile)) {
    nudgeShopClosedFeedback();
    return;
  }
  const sess = ensureActiveBoxSession();
  const len = sess?.slots?.length || 0;
  if (len <= 1) return;
  const curIdx = Math.max(0, Math.min(len - 1, Number(sess.activeIdx) || 0));
  const targetIdx = (curIdx + delta + len) % len;
  selectPackBoxSlot(targetIdx, {
    dirOverride: delta >= 0 ? 1 : -1,
    scrollIntoView: true,
  });
}

stagePackPrevBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  cycleBoxPackSlot(-1);
});
stagePackNextBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  cycleBoxPackSlot(1);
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

/* ---------- 概率图鉴弹窗（纯中文标题、去技术描述，聚焦稀有度概率与异画闪膜规则/星尘转化） ---------- */
function renderCodexModal() {
  const tiersHtml = RARITY_CODEX.map(
    (item) => `<article class="codex-tier-card" style="--tier-color:${item.color}">
      <div class="codex-crest-box">${getRarityCrestSvg(item.rarity, 30)}</div>
      <div class="codex-tier-body">
        <div class="codex-tier-head">
          <span class="codex-tier-kicker">${item.tierCode}</span>
          <span class="codex-tier-dust">${item.dustDesc}</span>
        </div>
        <h3 class="codex-tier-name">${item.cnName}</h3>
        <span class="codex-tier-rate">${item.rateDesc}</span>
      </div>
    </article>`
  ).join('');

  const craftsHtml = CRAFT_CODEX.filter(
    (c) => !c.featureFlag || isFeatureFlagActive(c.featureFlag, profile)
  )
    .map((c) => {
      const iconHtml = Array.isArray(c.foilKeys)
        ? c.foilKeys.map((k) => getFoilCraftSvg(k, 24)).join('')
        : c.key === 'reverse' || c.key === 'prism'
          ? getFoilCraftSvg(c.key, 30)
          : UI_ICONS.wish;
      const iconClass = Array.isArray(c.foilKeys) ? 'codex-craft-icon is-pair' : 'codex-craft-icon';
      const rulesHtml = Array.isArray(c.rules)
        ? `<ul class="codex-craft-rules">${c.rules
            .map(
              (r) =>
                `<li class="codex-craft-rule"><strong>${r.label}</strong><span>${r.text}</span></li>`
            )
            .join('')}</ul>`
        : '';
      return `<article class="codex-craft-card">
      <div class="codex-craft-head">
        <div class="${iconClass}">${iconHtml}</div>
        <div class="codex-craft-meta">
          <h4 class="codex-craft-title">${c.title}</h4>
        </div>
      </div>
      ${rulesHtml}
    </article>`;
    })
    .join('');

  const gradingCodexHtml = isGradingAlchemyEnabled()
    ? `<h3 class="codex-sec-title">${UI_ICONS.trophy}<span>数字品相评级与养护规则</span></h3>
    <div class="codex-craft-grid">
      <article class="codex-craft-card codex-grading-card">
        <ul class="codex-craft-rules">
          <li class="codex-craft-rule"><strong>五档品相</strong><span>按磨损度划分为 <b>无瑕</b>(0~1.0%)、<b>崭新</b>(1.0~10%)、<b>轻痕</b>(10~35%)、<b>战痕</b>(35~98%)、<b>遗物</b>(98~100%)，每档独立保留最佳 1 张供实时切换。</span></li>
          <li class="codex-craft-rule"><strong>数字黑金标</strong><span>极低磨损获 <b>10★</b> 黑金 / <b>10</b> 金标，极高自然做旧获 <b>R10</b> 千年遗物，其余按品相评定 <b>9~1</b> 级。</span></li>
          <li class="codex-craft-rule"><strong>馆藏分</strong><span>综合稀有度、品相评级与异画加成计算的收藏分，计入藏家等级与藏友展馆榜单。</span></li>
          <li class="codex-craft-rule"><strong>养护与靓号</strong><span>可通过「品相养护」「老板大师精修」或「好友擦卡」降低磨损；遗物受<b>时光封印</b>保护不可抛光；如 6.66%/8.88% 等尾数获<b>吉祥靓号</b>印记。</span></li>
        </ul>
      </article>
    </div>`
    : '';

  codexBody.innerHTML = `
    <h3 class="codex-sec-title">${UI_ICONS.codex}<span>六阶稀有度与出货概率</span></h3>
    <div class="codex-tier-grid">${tiersHtml}</div>
    <h3 class="codex-sec-title">${UI_ICONS.stardust}<span>异画闪膜与保底规则</span></h3>
    <div class="codex-craft-grid">${craftsHtml}</div>
    ${gradingCodexHtml}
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

/* ---------- 店老板好感度系统弹窗（每日上限 24 点 · 多维成长 · 情报/奖励随等级提升） ---------- */
let shopkeeperModalFeedback = null;

function escapeSkHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderShopkeeperModal() {
  if (!shopkeeperModalBody || !profile) return;
  const info = getShopkeeperAffinityInfo(profile);
  const closedToday = isShopClosedToday(profile);
  const chatMax = SHOPKEEPER_AFFINITY_SOURCES.chat.maxCount;
  const chatCount = info.daily.chatCount || 0;
  const isCapped = info.dailyEarned >= info.dailyCap;

  const progressTextLeft = `累计好感 ${info.points} 点`;
  const progressTextRight = info.isMax
    ? '已达最高段位'
    : `距 Lv.${info.next.level} ${info.next.title} 还差 ${info.toNext} 点`;

  const quoteTag = shopkeeperModalFeedback?.tag || (info.todayIntel ? info.todayIntel.badge : `Lv.${info.level} ${info.current.title}`);
  const quoteText =
    shopkeeperModalFeedback?.text ||
    (closedToday
      ? buildShopClosedDialogue(profile).text
      : info.todayIntel?.text ||
        `欢迎光临呀${info.current.callName}！每天来拆卡、闲聊或分享好运给好友都能慢慢攒交情，交情越深，老板给你的卡盒情报和每日照拂礼遇也越好哦～`);

  const nextMsTxt = info.nextMilestone
    ? `累计满 ${info.nextMilestone.days} 天额外 +${info.nextMilestone.bonus} 好感`
    : '已达成全部抽卡天数里程碑';

  const taskRows = [
    {
      title: '每日到店问候',
      sub: '每日进入卡店自动计入',
      done: Boolean(info.daily.greeted),
      pill: info.daily.greeted ? '已获得 +4' : '+4 好感',
    },
    {
      title: `每日抽卡打卡（累计 ${info.pullDays} 天）`,
      sub: nextMsTxt,
      done: Boolean(info.daily.pulled),
      pill: info.daily.pulled ? '已获得 +6' : '+6 好感',
    },
    {
      title: '柜台闲聊互动',
      sub: `每日最多 ${chatMax} 次计入好感（超次仍可畅聊）`,
      done: chatCount >= chatMax,
      pill: `${Math.min(chatCount, chatMax)}/${chatMax} · +${SHOPKEEPER_AFFINITY_SOURCES.chat.points}/次`,
    },
    {
      title: `好友好运分享（累计 ${info.shareDays} 天）`,
      sub: '发出好运口令 +5 · 收到/激活好友口令 +3',
      done: Boolean(info.daily.shared && info.daily.receivedFriend),
      pill: info.daily.shared ? (info.daily.receivedFriend ? '已完成' : '已分享 +5') : '+5 / +3',
    },
    {
      title: '打听今日情报',
      sub: `当前解锁：${info.current.intelTitle}`,
      done: Boolean(info.daily.intelUsed),
      pill: info.daily.intelUsed ? '已获得 +2' : '+2 好感',
    },
  ];

  const tasksHtml = taskRows
    .map(
      (t) => `<div class="sk-task-row${t.done ? ' is-done' : ''}">
        <div class="sk-task-copy">
          <strong>${escapeSkHtml(t.title)}</strong>
          <span>${escapeSkHtml(t.sub)}</span>
        </div>
        <span class="sk-task-pill">${escapeSkHtml(t.pill)}</span>
      </div>`
    )
    .join('');

  const tiersHtml = SHOPKEEPER_AFFINITY_LEVELS.map((lv) => {
    const isCur = lv.level === info.level;
    const isLocked = lv.level > info.level;
    return `<div class="sk-tier-item${isCur ? ' is-current' : isLocked ? ' is-locked' : ''}">
      <div class="sk-tier-top">
        <strong>Lv.${lv.level} ${lv.title}${isCur ? '（当前）' : ''}</strong>
        <span>${lv.min === 0 ? '初始解锁' : `${lv.min} 好感`}</span>
      </div>
      <div class="sk-tier-perks">
        <div>情报：${escapeSkHtml(lv.intelSummary)}</div>
        <div>奖励：${escapeSkHtml(lv.rewardSummary)}</div>
      </div>
    </div>`;
  }).join('');

  const closedActionHtml = closedToday
    ? `<button type="button" class="dock-btn primary" data-sk-action="reopen" style="margin-top:6px;align-self:flex-start;">${escapeSkHtml(buildShopClosedDialogue(profile).actionLabel)}</button>`
    : '';

  shopkeeperModalBody.innerHTML = `
    <section class="sk-hero-card">
      <div class="sk-hero-top">
        <span class="sk-avatar" aria-hidden="true">店</span>
        <div class="sk-hero-meta">
          <div class="sk-hero-title-row">
            <span class="sk-lv-pill">Lv.${info.level} ${escapeSkHtml(info.current.title)}</span>
            <span class="sk-daily-cap-pill${isCapped ? ' is-capped' : ''}">今日好感 ${info.dailyEarned}/${info.dailyCap}</span>
          </div>
          <p class="sk-hero-sub">${escapeSkHtml(info.current.intelTitle)} · ${escapeSkHtml(info.current.rewardTitle)}</p>
        </div>
      </div>
      <div class="sk-progress-wrap">
        <div class="sk-progress-track" aria-hidden="true">
          <i class="sk-progress-fill" style="width:${info.pct}%"></i>
        </div>
        <div class="sk-progress-labels">
          <span>${escapeSkHtml(progressTextLeft)}</span>
          <span>${escapeSkHtml(progressTextRight)}</span>
        </div>
      </div>
      <div class="sk-stat-strip">
        <div class="sk-stat-chip">
          <strong>${info.pullDays} 天</strong>
          <span>抽卡天数</span>
        </div>
        <div class="sk-stat-chip">
          <strong>${info.shareDays} 天</strong>
          <span>好友分享</span>
        </div>
        <div class="sk-stat-chip">
          <strong>${info.totalChats} 次</strong>
          <span>柜台互动</span>
        </div>
      </div>
    </section>

    <div class="sk-action-grid">
      <button type="button" class="sk-action-btn${chatCount >= chatMax || isCapped ? ' is-done' : ''}" data-sk-action="chat">
        <strong>柜台闲聊</strong>
        <span>${chatCount < chatMax && !isCapped ? `+${SHOPKEEPER_AFFINITY_SOURCES.chat.points} 好感 (${chatCount}/${chatMax})` : '仍可闲聊'}</span>
      </button>
      <button type="button" class="sk-action-btn is-intel${info.canConsultIntel ? '' : ' is-done'}" data-sk-action="intel">
        <strong>打听情报</strong>
        <span>${info.canConsultIntel ? `Lv.${info.level} 情报` : '今日已打听'}</span>
      </button>
      <button type="button" class="sk-action-btn is-gift${info.canClaimDailyGift ? '' : ' is-done'}" data-sk-action="gift">
        <strong>熟客照拂</strong>
        <span>${info.canClaimDailyGift ? '领取今日礼' : '今日已领取'}</span>
      </button>
    </div>

    <section class="sk-quote-box" aria-live="polite">
      <div class="sk-quote-head">
        <span class="sk-quote-tag">${escapeSkHtml(quoteTag)}</span>
      </div>
      <p>${escapeSkHtml(quoteText)}</p>
      ${closedActionHtml}
    </section>

    <section class="sk-section-card">
      <div class="sk-sec-head">
        <h3>每日好感途径</h3>
        <span>每日上限 ${DAILY_AFFINITY_CAP} 点</span>
      </div>
      <div class="sk-task-list">${tasksHtml}</div>
    </section>

    <section class="sk-section-card">
      <div class="sk-sec-head">
        <h3>好感度等级与特权</h3>
        <span>长线养成 · 共 ${SHOPKEEPER_AFFINITY_LEVELS.length} 阶</span>
      </div>
      <div class="sk-tier-list">${tiersHtml}</div>
    </section>
  `;
}

function openShopkeeperModal() {
  sound.call('click');
  shopkeeperModalFeedback = null;
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  renderShopkeeperModal();
  if (shopkeeperModal) shopkeeperModal.hidden = false;
  syncMobileBottomNav();
}

closeShopkeeperModalBtn?.addEventListener('click', () => {
  sound.call('click');
  closeSubModal(shopkeeperModal);
});
shopkeeperModalBackdrop?.addEventListener('click', () => {
  closeSubModal(shopkeeperModal);
});

shopkeeperModalBody?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sk-action]');
  if (!btn || !profile) return;
  const action = btn.dataset.skAction;

  if (action === 'reopen') {
    handleReopenShop();
    shopkeeperModalFeedback = { tag: '重新营业', text: '卷帘门重新拉开咯！今天咱们继续挑好包！' };
    renderShopkeeperModal();
    return;
  }

  if (action === 'chat') {
    const dlg = chatWithShopkeeper(profile, {
      boxSession: isPackBoxUnlocked(profile) ? ensureActiveBoxSession() : null,
      activePack,
      packState: getActivePackState(),
      fromAffinityModal: true,
    });
    if (!dlg) return;
    sound.call('click');
    const gain = dlg.affinityGain;
    let suffix = '';
    if (gain?.added > 0) {
      suffix = `（好感度 +${gain.added}${gain.leveledUp ? ` · 晋升 Lv.${gain.nextLevel} ${gain.levelMeta?.title || ''}！` : ''}）`;
    } else if (gain?.capped) {
      suffix =
        gain.dailyEarned >= gain.dailyCap
          ? `（今日好感度已达上限 ${gain.dailyCap}/${gain.dailyCap}）`
          : '（今日闲聊好感次数已满，欢迎随时来唠嗑）';
    }
    shopkeeperModalFeedback = {
      tag: dlg.badge || '柜台闲聊',
      text: `${dlg.text}${suffix}`,
    };
    persistProfile({ immediate: true });
    updateHud();
    renderPackBoxTray();
    renderShopkeeperModal();
    return;
  }

  if (action === 'intel') {
    const res = consultShopkeeperIntel(profile, {
      boxSession: isPackBoxUnlocked(profile) ? ensureActiveBoxSession() : null,
      activePack,
      packState: getActivePackState(),
    });
    if (!res.ok) {
      sound.call('click');
      shopkeeperModalFeedback = {
        tag: res.todayIntel?.badge || '今日情报',
        text: res.todayIntel?.text || res.message,
      };
      renderShopkeeperModal();
      return;
    }
    sound.call('cardFlip', 'holo', 2);
    const gainTxt = res.affinityGain?.added > 0 ? `（好感度 +${res.affinityGain.added}）` : '';
    shopkeeperModalFeedback = {
      tag: res.badge || '今日情报',
      text: `${res.text}${gainTxt}`,
    };
    persistProfile({ immediate: true });
    updateHud();
    renderPackBoxTray();
    renderShopkeeperModal();
    return;
  }

  if (action === 'gift') {
    const res = claimShopkeeperDailyGift(profile);
    if (!res.ok) {
      sound.call('boing');
      shopkeeperModalFeedback = { tag: '今日已领取', text: res.message };
      renderShopkeeperModal();
      return;
    }
    sound.call('cardFlip', 'ultra', 2);
    shopkeeperModalFeedback = {
      tag: `${res.badge} · 获得 ${res.rewardLabel}`,
      text: res.text,
    };
    showShopkeeperDialog(res);
    persistProfile({ immediate: true });
    updateHud();
    renderPackBoxTray();
    renderShopkeeperModal();
  }
});

/* ---------- 典藏册弹窗（稀有度筛选 + 心愿定轨符 60% 定轨 + 自选契约二次确认收录） ---------- */
const RARITY_FILTER_LABELS = {
  live: 'LIVE 实况',
  secret: 'SECRET 秘藏',
  ultra: 'ULTRA 鎏金',
  holo: 'HOLO 全息',
  rare: 'RARE 星轨',
  common: 'COMMON 常驻',
};
const RARITY_CN_SHORT = {
  live: '极光动态',
  secret: '秘藏',
  ultra: '鎏金',
  holo: '全息',
  rare: '稀有',
  common: '常驻',
};

function renderBinderGrid() {
  const packState = getActivePackState();
  const cardPool = activePack.cards;
  const unlockedCount = Object.keys(packState.owned).length;
  const totalCards = Object.values(packState.owned).reduce((sum, rec) => sum + rec.count, 0);
  const selectorCount = profile.buffs.selector || 0;
  const wishCount = profile.buffs.wish || 0;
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

  // 图鉴中隐藏自选契约与定轨符顶部横幅提示（点击未收录卡/心愿按钮时的二次确认交互照常生效）
  selectorBanner.hidden = true;
  selectorBanner.innerHTML = '';

  const gradingOn = isGradingAlchemyEnabled();
  if (!gradingOn) binderSortMode = 'serial';

  if (binderSortBtn) {
    binderSortBtn.hidden = !gradingOn;
    if (gradingOn) {
      binderSortBtn.textContent = binderSortMode === 'grade' ? '品相优先' : '编号序';
      binderSortBtn.classList.toggle('is-sorted', binderSortMode !== 'serial');
    }
  }

  const baseVisibleCards =
    selectedBinderRarity === 'all'
      ? cardPool
      : cardPool.filter((c) => c.rarity === selectedBinderRarity);

  const appraisalByCardId = new Map();
  if (gradingOn) {
    for (const def of baseVisibleCards) {
      const rec = packState.owned[def.id];
      if (!rec) continue;
      const bestCopy = getBestCopyForRecord(def, rec);
      if (bestCopy) {
        appraisalByCardId.set(def.id, evaluateCardAppraisal(def, bestCopy));
      }
    }
  }

  const visibleCards = [...baseVisibleCards];
  if (gradingOn && binderSortMode === 'grade') {
    visibleCards.sort((a, b) => {
      const appA = appraisalByCardId.get(a.id);
      const appB = appraisalByCardId.get(b.id);
      if (Boolean(appA) !== Boolean(appB)) return appA ? -1 : 1;
      if (appA && appB) {
        if (appB.gradePriority !== appA.gradePriority) return appB.gradePriority - appA.gradePriority;
        if (appB.pointScore !== appA.pointScore) return appB.pointScore - appA.pointScore;
        return appA.wearBps - appB.wearBps;
      }
      return 0;
    });
  }

  binderGrid.innerHTML = visibleCards
    .map((def) => {
      const rec = packState.owned[def.id];
      const unlocked = Boolean(rec);
      const bestApp = gradingOn ? appraisalByCardId.get(def.id) || null : null;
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
        ? `<span class="binder-rarity-corner" title="${RARITY_CN_SHORT[def.rarity] || def.rarityLabel}">${getRarityCrestSvg(def.rarity, 16)}</span>`
        : '';
      const copyCount = unlocked ? rec.count || rec.copies?.length || 1 : 0;
      const countTag = unlocked ? `<span class="binder-count-pill">x${copyCount}</span>` : '';
      const gradeTag =
        gradingOn && unlocked && bestApp
          ? `<span class="grade-micro-badge binder-grade-corner grade-vis-${bestApp.gradeVisual}" title="${bestApp.gradeShort} ${bestApp.gradeTitle} · 磨损 ${bestApp.wearPctStr}">${bestApp.gradeShort}</span>`
          : '';
      const favTag = isFav ? `<span class="binder-fav-pill" title="当前本命陪伴卡">${UI_ICONS.heartSolid}</span>` : '';
      const wishBtnTitle = isWished
        ? '当前正定轨中（点击查看或取消）'
        : wishCount > 0
          ? `消耗 1 张心愿定轨符锁定目标（持有 ×${wishCount}）`
          : '需消耗心愿定轨符 ×1（点击前往兑换）';
      const wishBtn = !unlocked
        ? `<button type="button" class="binder-wish-btn${isWished ? ' is-wished' : wishCount <= 0 ? ' no-stock' : ''}" data-wish-id="${def.id}" title="${wishBtnTitle}">${UI_ICONS.wish}<span>${isWished ? '定轨中' : '心愿'}</span></button>`
        : '';
      const selectTag = canSelect ? '<span class="binder-select-pill">✦ 自选收录</span>' : '';
      const cropPct = `${Math.round((def.cropY ?? 0.35) * 100)}%`;
      const cnTitle = getCardCnName(def);
      const serialShort = String(def.serial || '').split('/')[0];
      const frameOverlayUri = unlocked ? getCardFrameDomOverlayUri(def, { includeText: true }) : '';
      const frameOverlayHtml = frameOverlayUri
        ? `<img class="binder-frame-overlay" src="${frameOverlayUri}" alt="" aria-hidden="true" loading="lazy" decoding="async">`
        : '';

      return `<div
        class="binder-slot ${unlocked ? 'unlocked' : 'locked'}${canSelect ? ' selectable-locked' : ''}${isWished ? ' is-wished-slot' : ''} rarity-${def.rarity}${def.fullArt ? ' full-art-slot' : ''}${frameOverlayHtml ? ' has-ornate-frame' : ''}"
        data-card-id="${def.id}"
        ${unlocked || canSelect ? 'role="button" tabindex="0"' : ''}
        style="${unlocked ? `--slot-bg:${def.frameBg};--slot-plaque:${def.plaqueBg};--slot-ink:${def.textColor};--crop-y:${cropPct}` : `--crop-y:${cropPct}`}"
      >
        <div class="binder-slot-inner">
          <div class="binder-art">
            ${rarityCorner}
            ${gradeTag}
            ${foilBadge}
            ${countTag}
            ${favTag}
            ${wishBtn}
            ${selectTag}
            <img src="${unlocked ? def.image : def.thumb}" alt="${cnTitle}" loading="lazy" decoding="async">
            ${frameOverlayHtml}
          </div>
          <div class="binder-plaque">
            <span class="binder-meta-name">${cnTitle}</span>
            <div class="binder-meta-sub">
              <span>NO. ${serialShort}</span>
              <span class="binder-crest-inline" title="${RARITY_CN_SHORT[def.rarity] || def.rarityLabel}">${getRarityCrestSvg(def.rarity, 16)}</span>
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

binderSortBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  binderSortMode = binderSortMode === 'serial' ? 'grade' : 'serial';
  renderBinderGrid();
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
    if (!def) return;
    const cnName = getCardCnName(def);
    const rarityCn = RARITY_CN_SHORT[def.rarity] || def.rarityLabel;
    const curWishId = profile.wishes?.[activePack.id] || null;
    const isAlreadyWished = curWishId === cardId;
    const wishCount = profile.buffs?.wish || 0;

    if (isAlreadyWished) {
      openInfoBubble(wishBtn, {
        title: `定轨中 · ${cnName}`,
        badge: `${rarityCn} · 60% 同阶优先`,
        body: `当前已锁定「${cnName}」，抽中同稀有度时有 60% 概率优先获得（抽中后自动完成消耗）。若手动取消定轨，已消耗的心愿定轨符不会返还。`,
        iconHtml: getBuffIconSvg('wish', 20),
        cancelLabel: '保持定轨',
        actionLabel: '取消定轨',
        actionTone: 'secondary',
        onAction: () => {
          clearWishCard(profile, activePack.id);
          persistProfile({ immediate: true });
          if ((stageState === 'enter' || stageState === 'idle') && tearState.p.to === 0) {
            rerollUnopenedStagePack();
          }
          updateHud();
          renderBinderGrid();
          showPullBanner('心愿定轨', `已取消【${cnName}】的心愿定轨`, { durationMs: 2200, tier: 'wish' });
        },
      });
      return;
    }

    if (wishCount <= 0) {
      openInfoBubble(wishBtn, {
        title: '缺少心愿定轨符',
        badge: '持有 ×0 · 45 星尘兑换',
        body: `为「${cnName}」开启 60% 同阶定向优先需要消耗 1 张「心愿定轨符」。可前往星尘工坊兑换，或通过 NFC 共鸣 / 店老板照拂获取。`,
        iconHtml: getBuffIconSvg('wish', 20),
        cancelLabel: '取消',
        actionLabel: '前往星尘工坊',
        actionTone: 'primary',
        onAction: () => {
          binderModal.hidden = true;
          openAchModal('workshop');
        },
      });
      return;
    }

    const prevWishDef = curWishId ? activePack.cards.find((c) => c.id === curWishId) : null;
    const prevHint = prevWishDef
      ? `（将替换当前定轨目标「${getCardCnName(prevWishDef)}」，原定轨符不返还）`
      : '';
    openInfoBubble(wishBtn, {
      title: `确认使用心愿定轨符`,
      badge: `消耗 ×1 · 当前持有 ×${wishCount}`,
      body: `确认消耗 1 张「心愿定轨符」锁定「${cnName}」（${rarityCn}）？抽中同稀有度时享 60% 优先命中，抽中后自动完成消耗。${prevHint}`,
      iconHtml: getBuffIconSvg('wish', 20),
      cancelLabel: '取消',
      actionLabel: '确认定轨',
      actionTone: 'primary',
      onAction: () => {
        const res = activateWishCard(profile, activePack.id, cardId);
        if (!res.ok) {
          sound.call('boing');
          showPullBanner('心愿定轨', res.reason, { durationMs: 2400 });
          return;
        }
        sound.call('cardFlip', 'holo', 2);
        persistProfile({ immediate: true });
        if ((stageState === 'enter' || stageState === 'idle') && tearState.p.to === 0) {
          rerollUnopenedStagePack();
        }
        updateHud();
        renderBinderGrid();
        showPullBanner(
          '心愿定轨',
          `已定轨【${cnName}】· 抽中${rarityCn}阶时享 60% 优先命中（余定轨符 ×${res.remainingWish}）`,
          { durationMs: 2800, tier: 'wish' }
        );
      },
    });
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
    const cardId = selectableBtn.dataset.cardId;
    const def = activePack.cards.find((c) => c.id === cardId);
    if (!def) return;
    sound.call('click');
    const cnName = getCardCnName(def);
    const rarityCn = RARITY_CN_SHORT[def.rarity] || def.rarityLabel;
    const selectorQty = profile.buffs?.selector || 0;
    openInfoBubble(selectableBtn, {
      title: '确认使用自选典藏契约',
      badge: `消耗 ×1 · 当前持有 ×${selectorQty}`,
      body: `确认消耗 1 张稀世道具「自选典藏契约」，直接收录未拥有卡牌「${cnName}」（${rarityCn}）？收录后立即点亮图鉴并进入 3D 展台。`,
      iconHtml: getBuffIconSvg('selector', 20),
      cancelLabel: '取消',
      actionLabel: '确认收录',
      actionTone: 'primary',
      onAction: () => {
        const res = redeemSelectorForCard(profile, activePack.id, cardId);
        if (!res.ok) {
          sound.call('boing');
          showPullBanner('自选契约', res.reason, { durationMs: 2400 });
          return;
        }
        persistProfile({ immediate: true });
        sound.call('cardFlip', res.def.rarity, 2);
        updateHud();
        announceNewAchievements(res.unlockedAchievements);
        galleryReturnContext = 'binder';
        setAppView('gallery', res.def.id);
        const unlockedCn = getCardCnName(res.def);
        showPullBanner(
          '自选收录',
          isGradingAlchemyEnabled() && res.appraisal
            ? `已自选收录【${unlockedCn}】（磨损 ${res.appraisal.wearPctStr} · 珍稀 ${res.appraisal.rarityScore.toLocaleString()}分）`
            : `已自选收录【${unlockedCn}】`,
          {
            durationMs: 3200,
            tier: res.def.rarity === 'secret' ? 'secret' : 'ultra',
          }
        );
      },
    });
    return;
  }

  const forgeableBtn = isGradingAlchemyEnabled() ? e.target.closest('.binder-slot.forgeable-locked') : null;
  if (forgeableBtn) {
    const def = activePack.cards.find((c) => c.id === forgeableBtn.dataset.cardId);
    if (!def) return;
    sound.call('click');
    const cost = GAME_CONFIG.alchemy?.targetCraftDustCost?.[def.rarity] || 999;
    const dust = profile.stardust || 0;
    const canAfford = dust >= cost;
    openInfoBubble(forgeableBtn, {
      title: `星尘定向锻造 · ${getCardCnName(def)}`,
      badge: `${def.rarityLabel} · 消耗 ${cost} 星尘（余额 ${dust}）`,
      body: canAfford
        ? `是否消耗 ${cost} 星尘直接锻造未收录卡牌「${getCardCnName(def)}」？锻造后立即随机生成独立磨损度百分比与珍稀度评分并点亮图鉴。`
        : `定向锻造「${getCardCnName(def)}」需 ${cost} 星尘，当前差 ${cost - dust} 星尘（可前往工坊「炼金」一键分解多余重复卡获取星尘）。`,
      cancelLabel: '取消',
      actionLabel: canAfford ? `花费 ${cost} 星尘锻造` : '前往炼金分解',
      actionTone: 'primary',
      actionDisabled: false,
      onAction: () => {
        if (!canAfford) {
          binderModal.hidden = true;
          openAchModal('alchemy');
          return;
        }
        const res = executeTargetedCardCraft(profile, activePack.id, def.id);
        if (!res.ok) {
          sound.call('boing');
          showPullBanner('ALCHEMY FORGE', res.reason, { durationMs: 2400 });
          return;
        }
        sound.call('alchemyForge', res.def.rarity);
        persistProfile({ immediate: true });
        updateHud();
        announceNewAchievements(res.unlockedAchievements);
        galleryReturnContext = 'binder';
        setAppView('gallery', res.def.id);
        showPullBanner(
          'TARGETED FORGE · 定向锻造完成',
          `${getCardCnName(res.def)} · 磨损 ${res.appraisal.wearPctStr} · 珍稀 ${res.appraisal.rarityScore.toLocaleString()}分（超越 ${res.appraisal.beatPctStr}）`,
          { durationMs: 3400, tier: res.def.rarity === 'secret' ? 'secret' : 'ultra' }
        );
      },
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
  if (authSyncNowBtn) authSyncNowBtn.hidden = true;

  const st = cloudSync.status;
  const syncText =
    st === 'synced'
      ? `${UI_ICONS.cloudOk} 以服务器为准`
      : st === 'syncing'
        ? '正在校验同步...'
        : '离线暂存中';
  const rankInfo = getCollectorRankInfo(profile);

  const checkinDays = Math.max(Number(profile.stats?.loginDays) || 0, Number(profile.daily?.loginStreak) || 0, 1);
  const adminBadgeHtml = user.isAdmin
    ? '<span class="auth-admin-pill">测试管理员 · 免白名单</span>'
    : '';
  authUserCard.innerHTML = `
    <div class="auth-user-left">
      ${getRankCrestSvg(rankInfo.current.level, 34)}
      <div>
        <span class="auth-user-tag">Lv.${rankInfo.current.level} ${rankInfo.current.title} · 签到 ${checkinDays} 天</span>
        <strong class="auth-user-name">${user.displayName} ${adminBadgeHtml}</strong>
      </div>
    </div>
    <span class="auth-sync-pill">${syncText}</span>
  `;

  const totalOwned = getAllPacks().reduce(
    (sum, p) => sum + Object.keys(getPackState(profile, p.id).owned).length,
    0
  );
  const firstStatHtml = isGradingAlchemyEnabled()
    ? `<div class="auth-stat-item"><span>馆藏珍稀分</span><strong>${(rankInfo.totalRarityScore || 0).toLocaleString()}</strong></div>`
    : `<div class="auth-stat-item"><span>累计拆包</span><strong>${profile.stats?.packsOpened || 0} 包</strong></div>`;
  authStatGrid.innerHTML = `
    ${firstStatHtml}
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
  const prevPackId = profile.activePackId;
  await syncRemoteBootstrapConfig({ announceMail: false, preferredPackId: profile.activePackId });
  const dailyRes = settleDailyAndNfc(profile, { isNfc: false });
  syncGradingFeatureGates();
  const visiblePacks = getAllPacks();
  activePack =
    visiblePacks.length > 0 && isPackAllowed(profile.activePackId)
      ? getPackById(profile.activePackId)
      : getPackById(visiblePacks[0]?.id || profile.activePackId);
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;
  syncActivePackChrome();
  await runPackPreloadWithOverlay(activePack, activeIp.id, { includeSharedSfx: false });
  coverEmblemImg = await loadImage(activePack.brand.coverEmblem).catch(() => null);
  bgm.setIpTheme(activeIp.id);
  // 仅当登录结算产生了新补给/成就或切换了卡包时才触发一次防冲突上云，避免无谓回写服务器
  const hasRealDelta =
    dailyRes.welcomeAdded > 0 ||
    dailyRes.dailyAdded > 0 ||
    dailyRes.unlockedAchievements.length > 0 ||
    activePack.id !== prevPackId;
  if (hasRealDelta) {
    persistProfile({ immediate: true });
  }
  updateHud();
  resetCompanionWhisperGreeting();
  renderAuthModal();
  if (stageState === 'enter' || stageState === 'idle') {
    enterFreshPack();
  }
  if (welcomeMsg) {
    showPullBanner('CLOUD ARCHIVE SYNCED', welcomeMsg, { durationMs: 2800 });
  }
  mailInbox.announceSummaryIfNeeded(cloudSync.getUser()?.id);
  announceRemoteShopkeeperSpecialIfNeeded(cloudSync.getUser()?.id);
  if (dailyRes.unlockedAchievements.length) {
    announceNewAchievements(dailyRes.unlockedAchievements);
  }
}

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authLoginBtn.disabled = true;
  authRegisterBtn.disabled = true;
  setAuthFeedback('正在从服务器读取云端档案...', true);
  try {
    const res = await cloudSync.login(authAccountInput.value, authPasswordInput.value, profile);
    authPasswordInput.value = '';
    const msg = res.guestMigrated
      ? `欢迎，${res.user.displayName}！游客进度已同步至云端`
      : `欢迎回来，${res.user.displayName}！已加载服务器最新数据`;
    await applyLoadedAccountProfile(res.profile, msg);
    closeSubModal(authModal);
    redeemController.consumePendingIfAny({ promptLoginIfGuest: false });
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
  setAuthFeedback('正在创建账号并将游客进度同步至云端...', true);
  try {
    const res = await cloudSync.register(authAccountInput.value, authPasswordInput.value, profile);
    authPasswordInput.value = '';
    await applyLoadedAccountProfile(res.profile, `同步成功，${res.user.displayName}！游客存档已存入云端`);
    closeSubModal(authModal);
    redeemController.consumePendingIfAny({ promptLoginIfGuest: false });
  } catch (err) {
    setAuthFeedback(err.message);
  } finally {
    authLoginBtn.disabled = false;
    authRegisterBtn.disabled = false;
  }
});

authSyncNowBtn?.addEventListener('click', async () => {
  sound.call('click');
  // 已登录态隐藏此按钮；若触发则只执行安全从服务器拉取，绝不反向覆盖后台
  if (cloudSync.getUser()) {
    await cloudSync.pullLatestIfChanged({ force: true });
    await syncRemoteBootstrapConfig({ announceMail: false, reloadStageOnPackSwitch: true });
    updateHud();
    renderAuthModal();
    return;
  }
  openAuthModal();
});

authLogoutBtn.addEventListener('click', async () => {
  sound.call('click');
  const res = await cloudSync.logout();
  mailInbox.resetOnLogout();
  redeemController.syncAuthPrompt();
  profile = res.profile;
  await syncRemoteBootstrapConfig({ announceMail: false, preferredPackId: profile.activePackId });
  resetCompanionWhisperGreeting();
  settleDailyAndNfc(profile, { isNfc: false });
  syncGradingFeatureGates();
  const visiblePacks = getAllPacks();
  activePack =
    visiblePacks.length > 0 && isPackAllowed(profile.activePackId)
      ? getPackById(profile.activePackId)
      : getPackById(visiblePacks[0]?.id || profile.activePackId);
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;
  syncActivePackChrome();
  coverEmblemImg = await loadImage(activePack.brand.coverEmblem).catch(() => null);
  bgm.setIpTheme(activeIp.id);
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

const TRADEUP_STEP_LABELS = {
  common: { short: '白→蓝', full: '常驻→稀有' },
  rare: { short: '蓝→紫', full: '稀有→全息' },
  holo: { short: '紫→金', full: '全息→鎏金' },
  ultra: { short: '金→秘', full: '鎏金→秘藏' },
  secret: { short: '秘→极', full: '秘藏→LIVE' },
};

function countTradeUpSpareQuota(rarity) {
  let quota = 0;
  for (const pack of getAllPacks()) {
    const st = profile?.packs?.[pack.id];
    if (!st?.owned) continue;
    for (const def of pack.cards) {
      if (def.rarity !== rarity) continue;
      const rec = st.owned[def.id];
      if (!rec?.copies || rec.copies.length <= 1) continue;
      const unlocked = rec.copies.filter((c) => !c.l).length;
      quota += Math.min(unlocked, rec.copies.length - 1);
    }
  }
  return quota;
}

function sanitizeAlchemyTradeSlots() {
  const pool = listTradeUpEligibleCopies(profile, alchemyTradeRarity);
  const byCopyId = new Map(pool.map((item) => [item.copyId, item]));
  const usedPerCard = new Map();
  const valid = [];
  for (const slot of alchemyTradeSlots) {
    const item = byCopyId.get(slot.copyId);
    if (!item) continue;
    const key = `${item.packId}::${item.cardId}`;
    const nextCnt = (usedPerCard.get(key) || 0) + 1;
    if (nextCnt > item.maxFromThisCard) continue;
    usedPerCard.set(key, nextCnt);
    valid.push({ packId: item.packId, cardId: item.cardId, copyId: item.copyId });
    if (valid.length >= 5) break;
  }
  alchemyTradeSlots = valid;
  return { pool, byCopyId, usedPerCard };
}

function autoFillAlchemyTradeSlots(prefer = 'low') {
  const pool = listTradeUpEligibleCopies(profile, alchemyTradeRarity);
  const ordered =
    prefer === 'high'
      ? [...pool].sort((a, b) => b.copy.w - a.copy.w || a.appraisal.rarityScore - b.appraisal.rarityScore)
      : pool;
  const usedPerCard = new Map();
  const picked = [];
  for (const item of ordered) {
    const key = `${item.packId}::${item.cardId}`;
    const cnt = usedPerCard.get(key) || 0;
    if (cnt >= item.maxFromThisCard) continue;
    usedPerCard.set(key, cnt + 1);
    picked.push({ packId: item.packId, cardId: item.cardId, copyId: item.copyId });
    if (picked.length >= 5) break;
  }
  alchemyTradeSlots = picked;
}

function listPolishEligibleCards() {
  const list = [];
  for (const pack of getAllPacks()) {
    const st = profile?.packs?.[pack.id];
    if (!st?.owned) continue;
    for (const def of pack.cards) {
      const rec = st.owned[def.id];
      if (!rec?.copies || rec.copies.length < 2) continue;
      const unlockedCopies = rec.copies.filter((c) => !c.l);
      if (unlockedCopies.length === 0) continue;
      const sorted = sortCopiesByRarityScore(def, rec.copies);
      list.push({
        pack,
        def,
        rec,
        copies: sorted,
        bestApp: evaluateCardAppraisal(def, sorted[0]),
      });
    }
  }
  list.sort(
    (a, b) =>
      (RARITY_META[b.def.rarity]?.rank || 1) - (RARITY_META[a.def.rarity]?.rank || 1) ||
      b.bestApp.rarityScore - a.bestApp.rarityScore
  );
  return list;
}

function renderAlchemyPane(smartCandidates) {
  if (!paneAlchemy) return;
  const dust = profile.stardust || 0;

  // 1. 顶部最近一次炼金出炉鉴定卡片（直观展示新卡磨损%与珍稀评分排位）
  let latestResultHtml = '';
  if (lastAlchemyResult?.def && lastAlchemyResult?.appraisal) {
    const lr = lastAlchemyResult;
    const app = lr.appraisal;
    const wearTransition = lr.beforeWearStr
      ? `磨损 <s>${lr.beforeWearStr}</s> → <b>${app.wearPctStr}</b>`
      : `磨损 <b>${app.wearPctStr}</b> (${app.wearTierLabel})`;
    latestResultHtml = `
      <section class="alch-result-card tier-${app.scarcityTierKey}">
        <img class="alch-res-thumb" src="${lr.def.thumb}" alt="${escapeAttr(getCardCnName(lr.def))}">
        <div class="alch-res-body">
          <div class="alch-res-top">
            <span class="alch-res-kicker">${lr.kicker || '炼金鉴定完成'}</span>
            <span class="gal-grade-badge grade-${app.conditionGrade.toLowerCase()}">${app.conditionGrade} ${app.conditionScoreStr}</span>
          </div>
          <strong class="alch-res-name">${getCardCnName(lr.def)}${lr.isNew ? ' <em class="alch-new-tag">NEW</em>' : ''}</strong>
          <div class="alch-res-metrics">${wearTransition} · 珍稀 <b>${app.rarityScore.toLocaleString()}</b>分</div>
          <div class="alch-res-scarcity">【${app.scarcityTitle}】超越 <b>${app.beatPctStr}</b> 卡牌 <small>(≈1/${app.oddsOneIn.toLocaleString()})</small></div>
        </div>
        <div class="alch-res-actions">
          <button type="button" class="dock-btn primary alch-res-view-btn" data-alch-inspect="${lr.packId}::${lr.def.id}">3D鉴赏</button>
          <button type="button" class="alch-res-close" data-alch-dismiss-res="1" aria-label="关闭鉴定结果">✕</button>
        </div>
      </section>
    `;
  }

  // 2. 一键智能分解提炼炉
  const dismantleBarHtml = `
    <section class="alch-dismantle-card">
      <div class="alch-dis-top">
        <span class="alch-dis-title">
          <strong>星尘提炼炉</strong>
          ${renderInfoTipBtn('智能分解与溢价规则', '孤本保护常驻开启：每张已收录卡牌永远保留最高珍稀分主卡与所有已上锁副本。低磨损高评卡分解享 1.3x ~ 3.0x 星尘溢价，带异画额外 ×1.5！')}
        </span>
        <span class="alch-dis-filters">
          <button type="button" class="alch-filter-chip${alchemyKeepLowWear ? ' active' : ''}" data-alch-toggle="keepLowWear">${alchemyKeepLowWear ? '✓ ' : ''}护&lt;5%好胚</button>
          <button type="button" class="alch-filter-chip${alchemyKeepFoils ? ' active' : ''}" data-alch-toggle="keepFoils">${alchemyKeepFoils ? '✓ ' : ''}护异画</button>
        </span>
      </div>
      <div class="alch-dis-bottom">
        <span class="alch-dis-summary">${
          smartCandidates.totalCount > 0
            ? `可拆冗余 <b>${smartCandidates.totalCount}</b> 张 · 预计 <b>+${smartCandidates.totalDust}</b> 星尘`
            : '当前无符合筛选条件的冗余副本'
        }</span>
        <button type="button" class="dock-btn primary alch-batch-btn" id="alchBatchDismantleBtn" ${smartCandidates.totalCount > 0 ? '' : 'disabled'}>
          ${smartCandidates.totalCount > 0 ? `一键分解 +${smartCandidates.totalDust}` : '暂无可拆'}
        </button>
      </div>
    </section>
  `;

  // 3. 三合一合成模式切换栏
  const modeTabsHtml = `
    <div class="alch-mode-tabs" role="tablist">
      <button type="button" class="alch-mode-tab${alchemyMode === 'tradeup' ? ' active' : ''}" data-alch-mode="tradeup">升阶 5→1</button>
      <button type="button" class="alch-mode-tab${alchemyMode === 'polish' ? ' active' : ''}" data-alch-mode="polish">精修 2→1</button>
      <button type="button" class="alch-mode-tab${alchemyMode === 'forge' ? ' active' : ''}" data-alch-mode="forge">缺卡锻造</button>
    </div>
  `;

  let bodyHtml = '';

  if (alchemyMode === 'tradeup') {
    const tierPills = ['common', 'rare', 'holo', 'ultra', 'secret']
      .map((r) => {
        const quota = countTradeUpSpareQuota(r);
        const active = alchemyTradeRarity === r ? ' active' : '';
        return `<button type="button" class="alch-tier-pill${active}" data-alch-tier="${r}" data-rarity="${r}">
          <span>${TRADEUP_STEP_LABELS[r].short}</span>
          <em>${quota}</em>
        </button>`;
      })
      .join('');

    const { pool, byCopyId, usedPerCard } = sanitizeAlchemyTradeSlots();
    const resolvedItems = alchemyTradeSlots.map((s) => byCopyId.get(s.copyId)).filter(Boolean);
    const prev = previewTradeUpOutcome(resolvedItems);
    const targetRarity = getNextRarityKey(alchemyTradeRarity) || 'rare';
    const baseDustCost = GAME_CONFIG.alchemy?.tradeUpDustCost?.[alchemyTradeRarity] ?? 20;

    const slotsHtml = Array.from({ length: 5 }, (_, idx) => {
      const item = resolvedItems[idx];
      if (!item) {
        return `<div class="alch-crucible-slot is-empty"><span>+${idx + 1}</span></div>`;
      }
      return `<button type="button" class="alch-crucible-slot is-filled rarity-${item.def.rarity}" data-alch-unslot="${idx}" title="点击移出 · ${getCardCnName(item.def)}">
        <img src="${item.def.thumb}" alt="${escapeAttr(getCardCnName(item.def))}">
        <em class="alch-slot-wear">${item.appraisal.wearPctStr}</em>
        ${item.copy.f > 0 ? '<i class="alch-slot-foil">✦</i>' : ''}
      </button>`;
    }).join('');

    const previewHtml = prev
      ? `<div class="alch-preview-box">
          <div class="alch-prev-row">
            <span>材料均磨 <b>${prev.avgWearPctStr}</b></span>
            <span>→ 预计新卡磨损 <b>${prev.estMinWearStr} ~ ${prev.estMaxWearStr}</b></span>
          </div>
          <div class="alch-prev-row sub">
            <span>预计珍稀分 <b>${prev.estMinScore.toLocaleString()}~${prev.estMaxScore.toLocaleString()}</b></span>
            <span>异画继承率 <b>${prev.foilChancePct}%</b> (${ resolvedItems.length }/5)</span>
          </div>
        </div>`
      : `<div class="alch-preview-box is-idle">
          <span>放入 5 张同阶多余卡，继承低磨损度百分比跃迁至 <b>${RARITY_FILTER_LABELS[targetRarity] || targetRarity}</b></span>
        </div>`;

    const selectedIdSet = new Set(alchemyTradeSlots.map((s) => s.copyId));
    const poolHtml = pool.length
      ? `<div class="alch-pool-grid">${pool
          .map((item) => {
            const picked = selectedIdSet.has(item.copyId);
            const cardKey = `${item.packId}::${item.cardId}`;
            const quotaFull = !picked && (usedPerCard.get(cardKey) || 0) >= item.maxFromThisCard;
            const slotsFull = !picked && alchemyTradeSlots.length >= 5;
            const disabled = quotaFull || slotsFull;
            return `<button
              type="button"
              class="alch-copy-card${picked ? ' is-picked' : ''}"
              data-alch-pick="${item.packId}::${item.cardId}::${item.copyId}"
              ${disabled ? 'disabled' : ''}
            >
              <img src="${item.def.thumb}" alt="${escapeAttr(getCardCnName(item.def))}" loading="lazy">
              <span class="alch-copy-meta">
                <strong>${getCardCnName(item.def)}</strong>
                <small><em class="grade-txt grade-${item.appraisal.conditionGrade.toLowerCase()}">${item.appraisal.conditionGrade}</em> ${item.appraisal.wearPctStr}${item.copy.f > 0 ? ' · ✦' : ''}</small>
              </span>
            </button>`;
          })
          .join('')}</div>`
      : `<div class="ach-mystery-empty share-empty-mini"><span>当前阶级暂无多余未锁定副本可供升阶</span></div>`;

    const canSubmit = resolvedItems.length === 5 && dust >= baseDustCost;
    bodyHtml = `
      <div class="alch-tier-row">${tierPills}</div>
      <div class="alch-crucible-head">
        <span>${TRADEUP_STEP_LABELS[alchemyTradeRarity].full} · 炼金槽 (${resolvedItems.length}/5)</span>
        <span class="alch-quick-btns">
          <button type="button" class="alch-quick-btn" data-alch-autofill="low">填低磨好胚</button>
          <button type="button" class="alch-quick-btn" data-alch-autofill="high">填普通余卡</button>
          ${resolvedItems.length ? '<button type="button" class="alch-quick-btn" data-alch-autofill="clear">清空</button>' : ''}
        </span>
      </div>
      <div class="alch-crucible-slots">${slotsHtml}</div>
      ${previewHtml}
      <button type="button" class="dock-btn primary alch-submit-cta" id="alchExecTradeUpBtn" ${canSubmit ? '' : 'disabled'}>
        ✦ 开启 5合1 升阶炼金（消耗 ${baseDustCost} 星尘）
      </button>
      ${poolHtml}
    `;
  } else if (alchemyMode === 'polish') {
    const candidates = listPolishEligibleCards();
    if (!candidates.length) {
      bodyHtml = `<div class="ach-mystery-empty share-empty-mini"><span>当任意卡牌拥有 ≥2 张副本（且至少 1 张未上锁副卡）时，可在此融合削减磨损度百分比，冲刺 0% SSS 无瑕！</span></div>`;
    } else {
      let curEntry =
        (alchemyPolishSelection &&
          candidates.find(
            (x) =>
              x.pack.id === alchemyPolishSelection.packId &&
              x.def.id === alchemyPolishSelection.cardId
          )) ||
        candidates[0];

      const copies = curEntry.copies;
      let mainCopy =
        copies.find((c) => c.i === alchemyPolishSelection?.mainCopyId) || copies[0];
      let subCopy =
        copies.find(
          (c) => c.i === alchemyPolishSelection?.subCopyId && c.i !== mainCopy.i && !c.l
        ) ||
        [...copies].reverse().find((c) => c.i !== mainCopy.i && !c.l) ||
        null;

      // 若原主卡是唯一未锁卡导致无可用副卡，自动切换上锁最优卡为主卡、未锁卡为副卡
      if (!subCopy) {
        const unlockedSub = [...copies].reverse().find((c) => !c.l);
        const altMain = copies.find((c) => c.i !== unlockedSub?.i);
        if (altMain && unlockedSub) {
          mainCopy = altMain;
          subCopy = unlockedSub;
        }
      }

      alchemyPolishSelection = {
        packId: curEntry.pack.id,
        cardId: curEntry.def.id,
        mainCopyId: mainCopy?.i || '',
        subCopyId: subCopy?.i || '',
      };

      const cardPillsHtml = candidates
        .map((entry) => {
          const active =
            entry.pack.id === curEntry.pack.id && entry.def.id === curEntry.def.id ? ' active' : '';
          return `<button type="button" class="alch-polish-target${active}" data-alch-polish-card="${entry.pack.id}::${entry.def.id}">
            <img src="${entry.def.thumb}" alt="${escapeAttr(getCardCnName(entry.def))}" loading="lazy">
            <span>
              <strong>${getCardCnName(entry.def)}</strong>
              <small>×${entry.copies.length} · 最优 ${entry.bestApp.wearPctStr}</small>
            </span>
          </button>`;
        })
        .join('');

      const mainApp = mainCopy ? evaluateCardAppraisal(curEntry.def, mainCopy) : null;
      const subApp = subCopy ? evaluateCardAppraisal(curEntry.def, subCopy) : null;
      const pPrev = mainCopy && subCopy ? previewPolishOutcome(curEntry.def, mainCopy, subCopy) : null;
      const canExec = Boolean(pPrev && subCopy && !subCopy.l && dust >= pPrev.dustCost);

      bodyHtml = `
        <div class="alch-polish-strip">${cardPillsHtml}</div>
        ${
          pPrev && mainApp && subApp
            ? `<div class="alch-polish-stage">
                <div class="alch-polish-pair">
                  <div class="alch-polish-box is-main">
                    <span class="alch-pbox-tag">保留主卡</span>
                    <strong>${mainApp.conditionGrade} · 磨损 ${mainApp.wearPctStr}</strong>
                    <small>珍稀 ${mainApp.rarityScore.toLocaleString()}分${mainApp.foilCode > 0 ? ` · ${mainApp.foilLabel}` : ''}</small>
                  </div>
                  <span class="alch-polish-plus">+</span>
                  <div class="alch-polish-box is-sub">
                    <span class="alch-pbox-tag">消耗副卡</span>
                    <strong>${subApp.conditionGrade} · 磨损 ${subApp.wearPctStr}</strong>
                    <small>${subApp.foilCode > 0 ? `${subApp.foilLabel}` : '标准原版'}</small>
                  </div>
                </div>
                <div class="alch-preview-box">
                  <div class="alch-prev-row">
                    <span>主卡磨损 <b>${mainApp.wearPctStr}</b></span>
                    <span>→ 预计降至 <b>${pPrev.estMinWearStr} ~ ${pPrev.estMaxWearStr}</b></span>
                  </div>
                  <div class="alch-prev-row sub">
                    <span>预计珍稀分 <b>${pPrev.estMinScore.toLocaleString()}~${pPrev.estMaxScore.toLocaleString()}</b> (▲+${pPrev.estGainMax})</span>
                    <span>${pPrev.inheritsNewFoil ? '✦ 无损继承副卡异画' : `最高可冲 ${pPrev.estBestGrade}`}</span>
                  </div>
                </div>
                <button type="button" class="dock-btn primary alch-submit-cta" id="alchExecPolishBtn" ${canExec ? '' : 'disabled'}>
                  ✦ 融合抛光精修（消耗 ${pPrev.dustCost} 星尘）
                </button>
              </div>`
            : ''
        }
      `;
    }
  } else {
    // Mode 3: 图鉴缺卡定向锻造
    const targetPacks = alchemyForgeScope === 'all' ? getAllPacks() : [activePack];
    const unownedList = [];
    for (const pack of targetPacks) {
      const st = getPackState(profile, pack.id);
      for (const def of pack.cards) {
        if (def.rarity === 'live') continue;
        if (st.owned?.[def.id]) continue;
        const cost = GAME_CONFIG.alchemy?.targetCraftDustCost?.[def.rarity] || 999;
        unownedList.push({ pack, def, cost, rank: RARITY_META[def.rarity]?.rank || 1 });
      }
    }
    unownedList.sort((a, b) => a.cost - b.cost || a.rank - b.rank);

    const listHtml = unownedList.length
      ? `<div class="alch-forge-grid">${unownedList
          .map(({ pack, def, cost }) => {
            const canBuy = dust >= cost;
            return `<article class="alch-forge-card rarity-${def.rarity}">
              <img src="${def.thumb}" alt="${escapeAttr(getCardCnName(def))}" loading="lazy">
              <div class="alch-forge-info">
                <strong>${getCardCnName(def)}</strong>
                <small>${pack.shortLabel || pack.code} · ${RARITY_FILTER_LABELS[def.rarity] || def.rarityLabel}</small>
              </div>
              <button type="button" class="workshop-buy-btn alch-forge-cta" data-alch-forge="${pack.id}::${def.id}" ${canBuy ? '' : 'disabled'}>
                ${getBuffIconSvg('stardust', 12)}<span>${cost}</span>
              </button>
            </article>`;
          })
          .join('')}</div>`
      : `<div class="ach-mystery-empty share-empty-mini"><span>太强了！当前范围内的常驻~秘藏图鉴已全部收录完毕！</span></div>`;

    bodyHtml = `
      <div class="alch-forge-head">
        <span>消耗星尘直接锻造未收录卡牌（随机生成磨损%与珍稀分）</span>
        <span class="alch-quick-btns">
          <button type="button" class="alch-quick-btn${alchemyForgeScope === 'active' ? ' active' : ''}" data-alch-fscope="active">当前卡包</button>
          <button type="button" class="alch-quick-btn${alchemyForgeScope === 'all' ? ' active' : ''}" data-alch-fscope="all">全馆缺卡</button>
        </span>
      </div>
      ${listHtml}
    `;
  }

  paneAlchemy.innerHTML = `
    <div class="alchemy-layout">
      ${latestResultHtml}
      ${dismantleBarHtml}
      ${modeTabsHtml}
      <div class="alchemy-mode-body">${bodyHtml}</div>
    </div>
  `;
}

function renderAchModal() {
  const gradingOn = isGradingAlchemyEnabled();
  if (activeSanctuaryTab === 'alchemy') {
    activeSanctuaryTab = 'workshop';
  }
  const inboxCount = (profile.share?.inbox || []).length;
  const unclaimedList = getUnclaimedAchievements(profile);
  const unclaimedCount = unclaimedList.length;
  const claimedMap = profile.claimedAchievements || {};

  sanctuaryTabs?.classList.add('is-4tabs');
  if (tabAchBadge) {
    tabAchBadge.textContent = unclaimedCount > 99 ? '99+' : String(unclaimedCount);
    tabAchBadge.hidden = unclaimedCount <= 0;
  }
  if (tabShareBadge) {
    tabShareBadge.textContent = inboxCount > 99 ? '99+' : String(inboxCount);
    tabShareBadge.hidden = inboxCount <= 0;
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
    wish: '心愿定轨',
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

  // 2. 五阶藏家头衔（默认居中当前等级卡片，左右滑动查看其他等级）+ 极简占卜 + 手动领奖成就池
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

  const activeAchs = getActiveAchievements();
  const tierWeight = { aurora: 4, gold: 3, silver: 2, bronze: 1 };
  const isAchClaimable = (ach) => Boolean(profile.achievements[ach.id]) && !claimedMap[ach.id];
  const isAchClaimed = (ach) => Boolean(profile.achievements[ach.id]) && Boolean(claimedMap[ach.id]);

  const visibleAchs = activeAchs.filter((a) => Boolean(a.visible));
  const hiddenAchs = activeAchs.filter((a) => !a.visible);
  const unlockedVisibleCount = visibleAchs.filter((a) => Boolean(profile.achievements[a.id])).length;
  const unlockedHiddenCount = hiddenAchs.filter((a) => Boolean(profile.achievements[a.id])).length;

  // 1. 待领取（里程碑 + 隐藏成就合并置顶，按品阶高到低排序）
  const claimableAllAchs = activeAchs
    .filter((a) => isAchClaimable(a))
    .sort((a, b) => (tierWeight[b.tier] || 0) - (tierWeight[a.tier] || 0));

  // 2. 进行中常驻里程碑（按完成度降序，最接近达成的排在最前面）
  const inProgressVisibleAchs = visibleAchs
    .filter((a) => !profile.achievements[a.id])
    .sort((a, b) => {
      const pctA = Math.min(1, (Number(profile.stats[a.stat]) || 0) / Math.max(1, a.goal));
      const pctB = Math.min(1, (Number(profile.stats[b.stat]) || 0) / Math.max(1, b.goal));
      if (pctB !== pctA) return pctB - pctA;
      return (tierWeight[b.tier] || 0) - (tierWeight[a.tier] || 0);
    });

  // 3. 已领取档案（默认折叠收起，玩家有需要时再展开并按分类查看）
  const claimedAllAchs = activeAchs
    .filter((a) => isAchClaimed(a))
    .sort((a, b) => {
      const tsDiff = (Number(profile.achievements[b.id]) || 0) - (Number(profile.achievements[a.id]) || 0);
      if (tsDiff !== 0) return tsDiff;
      return (tierWeight[b.tier] || 0) - (tierWeight[a.tier] || 0);
    });

  const claimedGroups = Array.from(new Set(claimedAllAchs.map((a) => a.group)));
  if (activeAchCategory !== 'all' && !claimedGroups.includes(activeAchCategory)) {
    activeAchCategory = 'all';
  }
  const filteredClaimedAchs =
    activeAchCategory === 'all'
      ? claimedAllAchs
      : claimedAllAchs.filter((a) => a.group === activeAchCategory);

  const renderAchCardV2 = (ach, mode) => {
    const tierKey = ach.tier || 'bronze';
    const tierMeta = ACHIEVEMENT_TIERS[tierKey] || ACHIEVEMENT_TIERS.bronze;
    const rewardLabel = formatRewardText(ach.reward);
    const isHidden = !ach.visible;
    const curVal = Math.min(ach.goal, Number(profile.stats[ach.stat]) || 0);
    const pct = Math.min(100, Math.round((curVal / Math.max(1, ach.goal)) * 100));
    const ts = Number(profile.achievements[ach.id]) || 0;
    const dateStr = ts ? new Date(ts).toLocaleDateString('zh-CN') : '';

    const rightSlot =
      mode === 'claimable'
        ? `<button type="button" class="ach-claim-btn" data-claim-ach="${ach.id}">领取奖励</button>`
        : mode === 'claimed'
          ? `<span class="ach-item-claimed-tag">${dateStr || '已领取'} ✓</span>`
          : `<span class="ach-item-reward">${rewardLabel}</span>`;

    const stateCls =
      mode === 'claimable'
        ? 'done is-claimable'
        : mode === 'claimed'
          ? 'done is-archived'
          : 'visible-locked';

    const descExtra =
      mode === 'claimable' && rewardLabel
        ? ` · 奖励：${rewardLabel}`
        : mode === 'claimed' && rewardLabel
          ? ` · ${rewardLabel}`
          : '';

    const progHtml =
      mode === 'progress'
        ? `<div class="ach-card-prog">
            <div class="ach-visible-prog-row"><span>${curVal} / ${ach.goal}</span><span>${pct}%</span></div>
            <div class="ach-prog-bar"><i style="width:${pct}%"></i></div>
          </div>`
        : '';

    return `<article class="ach-item ach-card-v2 ${stateCls} tier-${tierKey}">
      <div class="ach-card-medallion" aria-hidden="true">${getAchievementTierCrestSvg(tierKey, 24)}</div>
      <div class="ach-card-body">
        <div class="ach-card-head">
          <div class="ach-card-title-wrap">
            <strong class="ach-card-title">${ach.title}</strong>
            <div class="ach-card-tags">
              <span class="ach-tier-badge">${tierMeta.label}</span>
              <i class="ach-item-group">${isHidden ? `隐藏 · ${ach.group}` : ach.group}</i>
            </div>
          </div>
          ${rightSlot}
        </div>
        <p class="ach-item-desc">${ach.desc}${descExtra}</p>
        ${progHtml}
      </div>
    </article>`;
  };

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

  const claimBannerHtml =
    unclaimedCount > 0
      ? `<div class="ach-claim-banner">
          <span class="ach-claim-banner-copy">${UI_ICONS.trophy}<span>有 <b>${unclaimedCount}</b> 项成就奖励待领取</span></span>
          <button type="button" class="ach-claim-all-btn" id="claimAllAchBtn">一键领取</button>
        </div>`
      : '';

  const claimableSectionHtml = claimableAllAchs.length
    ? `<div class="ach-section-head">
        <span class="ach-section-title">${UI_ICONS.trophy}<span>待领取奖励 · ${claimableAllAchs.length}</span></span>
      </div>
      <div class="ach-grid-inner">${claimableAllAchs.map((a) => renderAchCardV2(a, 'claimable')).join('')}</div>`
    : '';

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

  const inProgressMilestoneHtml = `
    <div class="ach-section-head">
      <span class="ach-section-title">${UI_ICONS.trophy}<span>进行中里程碑 · 已完成 ${unlockedVisibleCount}/${visibleAchs.length}</span></span>
    </div>
    ${
      inProgressVisibleAchs.length
        ? `<div class="ach-grid-inner">${inProgressVisibleAchs.map((a) => renderAchCardV2(a, 'progress')).join('')}</div>`
        : `<div class="ach-mystery-empty ach-mystery-compact"><span>全部常驻里程碑已达成，继续探索隐藏成就吧！</span></div>`
    }`;

  const claimedFilterHtml = claimedGroups.length > 1
    ? `<div class="ach-filter-row">
        <button type="button" class="ach-filter-pill${activeAchCategory === 'all' ? ' active' : ''}" data-ach-cat="all">全部 (${claimedAllAchs.length})</button>
        ${claimedGroups
          .map((g) => {
            const cnt = claimedAllAchs.filter((a) => a.group === g).length;
            return `<button type="button" class="ach-filter-pill${activeAchCategory === g ? ' active' : ''}" data-ach-cat="${g}">${g} (${cnt})</button>`;
          })
          .join('')}
      </div>`
    : '';

  const claimedArchiveHtml = claimedAllAchs.length
    ? `<section class="ach-claimed-drawer${achClaimedExpanded ? ' is-open' : ''}">
        <button type="button" class="ach-claimed-toggle" data-toggle-claimed-ach="1" aria-expanded="${String(achClaimedExpanded)}">
          <span class="ach-claimed-toggle-left">
            ${UI_ICONS.stardust}
            <span>已领取成就档案</span>
            <em class="ach-claimed-count-pill">${claimedAllAchs.length}</em>
          </span>
          <span class="ach-claimed-toggle-hint">${achClaimedExpanded ? '收起 ▴' : '展开查看 ▾'}</span>
        </button>
        <div class="ach-claimed-drawer-body"${achClaimedExpanded ? '' : ' hidden'}>
          ${claimedFilterHtml}
          <div class="ach-grid-inner">${filteredClaimedAchs.map((a) => renderAchCardV2(a, 'claimed')).join('')}</div>
        </div>
      </section>`
    : '';

  const hiddenPct = Math.round((unlockedHiddenCount / Math.max(1, hiddenAchs.length)) * 100);
  const totalUnlockedActiveAch = unlockedVisibleCount + unlockedHiddenCount;
  const checkinDays = Math.max(Number(profile.stats?.loginDays) || 0, Number(profile.daily?.loginStreak) || 0, 1);
  const statStripHtml = gradingOn
    ? `<span class="ach-mini-pill">馆藏分 <b>${(rankInfo.totalRarityScore || 0).toLocaleString()}</b></span>
      <span class="ach-mini-pill">金标 <b>${rankInfo.sssCount || 0}</b></span>
      <span class="ach-mini-pill">拆包 <b>${profile.stats.packsOpened || 0}</b></span>
      <span class="ach-mini-pill">异画 <b>${profile.stats.foilHits || 0}</b></span>
      <span class="ach-mini-pill">签到 <b>${checkinDays}</b>天</span>`
    : `<span class="ach-mini-pill">拆包 <b>${profile.stats.packsOpened || 0}</b></span>
      <span class="ach-mini-pill">异画 <b>${profile.stats.foilHits || 0}</b></span>
      <span class="ach-mini-pill">签到 <b>${checkinDays}</b>天</span>
      <span class="ach-mini-pill">成就 <b>${totalUnlockedActiveAch}</b>/${activeAchs.length}</span>`;

  paneMilestones.innerHTML = `
    <div class="rank-carousel-wrap">
      <div class="rank-carousel" id="rankCarousel" aria-label="左右滑动查看藏家等级">${rankSlidesHtml}</div>
      <div class="rank-carousel-dots" aria-label="等级页码">${rankDotsHtml}</div>
    </div>
    ${claimBannerHtml}
    <div class="ach-discovery-hero ach-discovery-integrated">
      <div class="ach-discovery-left">
        <div class="ach-discovery-head">
          <span class="ach-discovery-title">
            隐藏成就 <b>${unlockedHiddenCount}</b>/${hiddenAchs.length}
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
      ${statStripHtml}
    </div>
    ${claimableSectionHtml}
    ${cluesHtml}
    ${inProgressMilestoneHtml}
    ${claimedArchiveHtml}
  `;

  bindRankCarouselSync(currentRankIdx);

  // 2.5 好运分享系统面板（精简 <=20 字符口令，界面干净无冗余标签）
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
            <span class="share-code-text">${lastSent.code || ''}</span>
          </div>
          <div class="share-btn-row">
            <button type="button" class="dock-btn primary share-mini-copy-btn" data-copy-share="code">复制好运口令</button>
          </div>
        </div>`
      : '';

    const inbox = profile.share?.inbox || [];
    const inboxHtml = !inbox.length
      ? `<div class="ach-mystery-empty share-empty-mini"><span>信箱暂空 · 粘贴好友好运口令即可领取</span></div>`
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
              ${renderInfoTipBtn('分享今日好运规则', '每周一 00:00 刷新 1 次分享额度。生成 20 字以内的好友好运口令（不会扣除你自己的库存），发给好友在收件箱粘贴即可领取。')}
            </span>
            <span class="share-quota-badge${weekly.canShare ? '' : ' used'}">${weekly.canShare ? '本周 1/1' : '本周已用'}</span>
          </div>
          ${
            weekly.canShare
              ? uniqueTodayBuffs.length > 0
                ? `<div class="share-buff-grid share-buff-grid-compact">${buffChoicesHtml}</div>
                   <div class="share-compose-row">
                     <input class="share-input share-note-input" id="shareNoteInput" type="text" maxlength="40" placeholder="给好友留一句欧气祝福（可选）">
                     <button type="button" class="share-icon-submit-btn" id="createWeeklyShareBtn" data-buff-key="${selectedBuffKey}" aria-label="生成好运口令" title="生成【${BUFF_META[selectedBuffKey]?.name || '今日 Buff'}】口令">${UI_ICONS.share}</button>
                   </div>`
                : `<div class="ach-mystery-empty share-empty-mini"><span>今日暂未获得可分享 Buff</span></div>`
              : sentBoxHtml
          }
        </section>

        <section class="share-panel-card share-card-compact">
          <div class="share-panel-head">
            <span class="share-head-left">
              <h3 class="share-panel-title">${UI_ICONS.gift}好友好运收件箱</h3>
              ${renderInfoTipBtn('好友收件箱规则', '将好友发来的 PR# 或 PR$ 好运口令粘贴到此处收入信箱。每 48 小时可激活使用 1 份，激活额外附赠 +15 璀璨星尘，还可能触发卡牌店老板熟人八卦彩蛋！')}
            </span>
            <span class="share-quota-badge${cooldownMs > 0 ? ' used' : ''}">${cooldownMs > 0 ? `冷却 ${formatDurationCn(cooldownMs)}` : '48h 就绪'}</span>
          </div>
          <div class="share-redeem-row share-redeem-compact">
            <input class="share-input share-redeem-input" id="receiveShareInput" type="text" placeholder="粘贴好友 PR# / PR$ 好运口令">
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
  const nextTab = tab === 'alchemy' && !isGradingAlchemyEnabled() ? 'workshop' : tab;
  if (nextTab) activeSanctuaryTab = nextTab;
  if (!isGradingAlchemyEnabled() && activeSanctuaryTab === 'alchemy') {
    activeSanctuaryTab = 'workshop';
  }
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
  if (btn.dataset.stab === 'alchemy' && !isGradingAlchemyEnabled()) return;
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
    if (actionBtn.disabled) return;
    sound.call('click');
    const act = actionBtn.dataset.calAction;
    if (act === 'prev' || act === 'prev-month') {
      const next = shiftCalendarMonth(fortuneCalYear, fortuneCalMonth, -1);
      fortuneCalYear = next.year;
      fortuneCalMonth = next.month;
    } else if (act === 'next' || act === 'next-month') {
      const next = shiftCalendarMonth(fortuneCalYear, fortuneCalMonth, 1);
      fortuneCalYear = next.year;
      fortuneCalMonth = next.month;
    } else if (act === 'prev-day') {
      const targetDate = shiftDateKey(fortuneCalSelectedDate || todayKey(), -1);
      fortuneCalSelectedDate = targetDate;
      const parsed = parseDateKey(targetDate);
      fortuneCalYear = parsed.year;
      fortuneCalMonth = parsed.month;
    } else if (act === 'next-day') {
      const tk = todayKey();
      const targetDate = shiftDateKey(fortuneCalSelectedDate || tk, 1);
      fortuneCalSelectedDate = targetDate > tk ? tk : targetDate;
      const parsed = parseDateKey(fortuneCalSelectedDate);
      fortuneCalYear = parsed.year;
      fortuneCalMonth = parsed.month;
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
  const shopId = buyBtn.dataset.shopId;
  const shopItem = GAME_CONFIG.stardust.shopItems.find((x) => x.id === shopId);
  const executeBuy = () => {
    const res = exchangeStardustItem(profile, shopId);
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
  };
  if (shopItem && shopItem.cost >= 100 && (profile.stardust || 0) >= shopItem.cost) {
    sound.call('click');
    openInfoBubble(buyBtn, {
      title: `确认兑换 · ${shopItem.title}`,
      badge: `消耗 ${shopItem.cost} 星尘 · 余额 ${profile.stardust || 0}`,
      body: `确认花费 ${shopItem.cost} 星尘兑换高阶道具【${shopItem.title}】？${shopItem.desc || ''}`,
      iconHtml: getBuffIconSvg(shopItem.iconKey || 'stardust', 20),
      cancelLabel: '取消',
      actionLabel: '确认兑换',
      actionTone: 'primary',
      onAction: executeBuy,
    });
    return;
  }
  executeBuy();
});

paneAlchemy?.addEventListener('click', async (e) => {
  const dismissRes = e.target.closest('[data-alch-dismiss-res]');
  if (dismissRes) {
    sound.call('click');
    lastAlchemyResult = null;
    renderAchModal();
    return;
  }

  const inspectBtn = e.target.closest('[data-alch-inspect]');
  if (inspectBtn) {
    sound.call('click');
    const [targetPackId, targetCardId] = (inspectBtn.dataset.alchInspect || '').split('::');
    if (!targetPackId || !targetCardId) return;
    if (targetPackId !== activePack.id) {
      await switchActivePack(targetPackId);
    }
    galleryReturnContext = 'alchemy';
    setAppView('gallery', targetCardId);
    return;
  }

  const toggleChip = e.target.closest('[data-alch-toggle]');
  if (toggleChip) {
    sound.call('click');
    const k = toggleChip.dataset.alchToggle;
    if (k === 'keepLowWear') alchemyKeepLowWear = !alchemyKeepLowWear;
    if (k === 'keepFoils') alchemyKeepFoils = !alchemyKeepFoils;
    renderAchModal();
    return;
  }

  const batchBtn = e.target.closest('#alchBatchDismantleBtn');
  if (batchBtn && !batchBtn.disabled) {
    const smart = getSmartDismantleCandidates(profile, {
      keepLowWearBelowBps: alchemyKeepLowWear ? 500 : 0,
      keepFoils: alchemyKeepFoils,
    });
    const res = executeBatchDismantle(
      profile,
      smart.items.map((x) => ({ packId: x.packId, cardId: x.cardId, copyId: x.copyId }))
    );
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('ALCHEMY FURNACE', res.reason, { durationMs: 2400 });
      return;
    }
    sound.call('dismantleCrystal');
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'STARDUST REFINED · 批量分解完成',
      `已提炼 ${res.dismantledCount} 张冗余副本，凝结 +${res.stardustGain} 璀璨星尘！`,
      { durationMs: 2800, tier: 'ultra' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 900);
    }
    return;
  }

  const modeBtn = e.target.closest('[data-alch-mode]');
  if (modeBtn) {
    sound.call('click');
    alchemyMode = modeBtn.dataset.alchMode || 'tradeup';
    renderAchModal();
    return;
  }

  const tierBtn = e.target.closest('[data-alch-tier]');
  if (tierBtn) {
    sound.call('click');
    const nextTier = tierBtn.dataset.alchTier || 'common';
    if (nextTier !== alchemyTradeRarity) {
      alchemyTradeRarity = nextTier;
      alchemyTradeSlots = [];
    }
    renderAchModal();
    return;
  }

  const autofillBtn = e.target.closest('[data-alch-autofill]');
  if (autofillBtn) {
    sound.call('click');
    const act = autofillBtn.dataset.alchAutofill;
    if (act === 'clear') {
      alchemyTradeSlots = [];
    } else {
      autoFillAlchemyTradeSlots(act === 'high' ? 'high' : 'low');
    }
    renderAchModal();
    return;
  }

  const unslotBtn = e.target.closest('[data-alch-unslot]');
  if (unslotBtn) {
    sound.call('click');
    const idx = Number(unslotBtn.dataset.alchUnslot);
    if (Number.isInteger(idx) && idx >= 0 && idx < alchemyTradeSlots.length) {
      alchemyTradeSlots.splice(idx, 1);
      renderAchModal();
    }
    return;
  }

  const pickBtn = e.target.closest('[data-alch-pick]');
  if (pickBtn && !pickBtn.disabled) {
    sound.call('click');
    const [pId, cId, cpId] = (pickBtn.dataset.alchPick || '').split('::');
    const existIdx = alchemyTradeSlots.findIndex((s) => s.copyId === cpId);
    if (existIdx >= 0) {
      alchemyTradeSlots.splice(existIdx, 1);
    } else if (alchemyTradeSlots.length < 5) {
      alchemyTradeSlots.push({ packId: pId, cardId: cId, copyId: cpId });
    }
    renderAchModal();
    return;
  }

  const execTradeBtn = e.target.closest('#alchExecTradeUpBtn');
  if (execTradeBtn && !execTradeBtn.disabled) {
    const res = executeTradeUpSynthesis(profile, alchemyTradeSlots);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('ALCHEMY TRADE-UP', res.reason, { durationMs: 2500 });
      return;
    }
    alchemyTradeSlots = [];
    lastAlchemyResult = {
      kicker: `5合1 升阶成功 · ${RARITY_FILTER_LABELS[res.targetRarity] || res.targetRarity}`,
      packId: res.outPack.id,
      def: res.outDef,
      appraisal: res.appraisal,
      isNew: res.isNew,
      beforeWearStr: null,
    };
    sound.call('alchemyForge', res.targetRarity);
    if (res.appraisal.conditionGrade === 'SSS') {
      setTimeout(() => sound.call('gradeSssChime'), 260);
    }
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'TRADE-UP FORGED · 升阶跃迁完成',
      `合出【${getCardCnName(res.outDef)}】· 磨损 ${res.appraisal.wearPctStr} · 珍稀 ${res.appraisal.rarityScore.toLocaleString()}分（超越 ${res.appraisal.beatPctStr}）`,
      {
        durationMs: 3600,
        tier: res.targetRarity === 'live' ? 'live' : res.targetRarity === 'secret' ? 'secret' : 'ultra',
      }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 950);
    }
    return;
  }

  const polishCardBtn = e.target.closest('[data-alch-polish-card]');
  if (polishCardBtn) {
    sound.call('click');
    const [pId, cId] = (polishCardBtn.dataset.alchPolishCard || '').split('::');
    alchemyPolishSelection = { packId: pId, cardId: cId, mainCopyId: '', subCopyId: '' };
    renderAchModal();
    return;
  }

  const execPolishBtn = e.target.closest('#alchExecPolishBtn');
  if (execPolishBtn && !execPolishBtn.disabled && alchemyPolishSelection) {
    const { packId, cardId, mainCopyId, subCopyId } = alchemyPolishSelection;
    const res = executeCardPolishFusion(profile, packId, cardId, mainCopyId, subCopyId);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('CARD POLISH', res.reason, { durationMs: 2500 });
      return;
    }
    lastAlchemyResult = {
      kicker: `2合1 融合精修 · 珍稀分 ▲+${res.scoreGain}`,
      packId: res.pack.id,
      def: res.def,
      appraisal: res.afterApp,
      isNew: false,
      beforeWearStr: res.beforeApp.wearPctStr,
    };
    alchemyPolishSelection = {
      packId: res.pack.id,
      cardId: res.def.id,
      mainCopyId: res.copy.i,
      subCopyId: '',
    };
    sound.call('alchemyForge', res.def.rarity);
    if (res.afterApp.conditionGrade === 'SSS') {
      setTimeout(() => sound.call('gradeSssChime'), 260);
    }
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'CARD POLISHED · 融合降磨完成',
      `【${getCardCnName(res.def)}】磨损 ${res.beforeApp.wearPctStr} → ${res.afterApp.wearPctStr} · 珍稀 ${res.afterApp.rarityScore.toLocaleString()}分（超越 ${res.afterApp.beatPctStr}）`,
      { durationMs: 3600, tier: res.afterApp.conditionGrade === 'SSS' ? 'live' : 'ultra' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 950);
    }
    return;
  }

  const fscopeBtn = e.target.closest('[data-alch-fscope]');
  if (fscopeBtn) {
    sound.call('click');
    alchemyForgeScope = fscopeBtn.dataset.alchFscope === 'all' ? 'all' : 'active';
    renderAchModal();
    return;
  }

  const forgeBtn = e.target.closest('[data-alch-forge]');
  if (forgeBtn && !forgeBtn.disabled) {
    const [pId, cId] = (forgeBtn.dataset.alchForge || '').split('::');
    const res = executeTargetedCardCraft(profile, pId, cId);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('TARGETED FORGE', res.reason, { durationMs: 2500 });
      return;
    }
    lastAlchemyResult = {
      kicker: '图鉴定向锻造完成',
      packId: res.pack.id,
      def: res.def,
      appraisal: res.appraisal,
      isNew: true,
      beforeWearStr: null,
    };
    sound.call('alchemyForge', res.def.rarity);
    if (res.appraisal.conditionGrade === 'SSS') {
      setTimeout(() => sound.call('gradeSssChime'), 260);
    }
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'TARGETED FORGE · 新卡收录',
      `【${getCardCnName(res.def)}】· 磨损 ${res.appraisal.wearPctStr} · 珍稀 ${res.appraisal.rarityScore.toLocaleString()}分（超越 ${res.appraisal.beatPctStr}）`,
      { durationMs: 3400, tier: res.def.rarity === 'secret' ? 'secret' : 'ultra' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 950);
    }
  }
});

paneMilestones.addEventListener('click', (e) => {
  const claimAllBtn = e.target.closest('#claimAllAchBtn');
  if (claimAllBtn) {
    const res = claimAllAchievementRewards(profile);
    if (!res.ok) {
      sound.call('boing');
      return;
    }
    sound.call('cardFlip', 'ultra', 2);
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'REWARDS CLAIMED · 成就奖励已全部领取',
      `成功领取 ${res.count} 项成就奖励，快去看看库存与背包吧！`,
      { durationMs: 2800, tier: 'ultra' }
    );
    if (res.newlyUnlockedParticles) {
      queueUnlockGuides(['shakeParticles'], { delayMs: 420 });
    }
    if (res.newlyUnlocked?.length > 0) {
      setTimeout(() => announceNewAchievements(res.newlyUnlocked), 900);
    }
    return;
  }

  const claimOneBtn = e.target.closest('[data-claim-ach]');
  if (claimOneBtn) {
    const achId = claimOneBtn.dataset.claimAch;
    const res = claimAchievementReward(profile, achId);
    if (!res.ok) {
      sound.call('boing');
      return;
    }
    sound.call('cardFlip', 'ultra', 2);
    persistProfile({ immediate: true });
    updateHud();
    renderAchModal();
    showPullBanner(
      'ACHIEVEMENT CLAIMED · 领取成功',
      `【${res.ach.title}】${res.rewardText ? ` · 获得 ${res.rewardText}` : ''}`,
      { durationMs: 2600, tier: 'ultra' }
    );
    if (res.newlyUnlockedParticles) {
      queueUnlockGuides(['shakeParticles'], { delayMs: 420 });
    }
    if (res.newlyUnlocked?.length > 0) {
      setTimeout(() => announceNewAchievements(res.newlyUnlocked), 900);
    }
    return;
  }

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

  const toggleClaimedBtn = e.target.closest('[data-toggle-claimed-ach]');
  if (toggleClaimedBtn) {
    sound.call('click');
    achClaimedExpanded = !achClaimedExpanded;
    renderAchModal();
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
    if (createBtn.disabled) return;
    createBtn.disabled = true;
    const buffKey = createBtn.dataset.buffKey;
    const noteEl = $('#shareNoteInput');
    const senderName = cloudSync.getUser()?.displayName || '藏家好友';
    try {
      const res = await createWeeklyLuckyShare(profile, {
        buff: buffKey,
        senderName,
        note: noteEl?.value || '',
        publishDb: (rec) => cloudSync.publishLuckyShare(rec),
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
      const skGainTxt = res.shopkeeperAffinityGain > 0 ? `（店老板好感 +${res.shopkeeperAffinityGain}）` : '';
      showPullBanner(
        'LUCKY CODE · 好运口令已生成',
        `已生成【${bName} ×${res.record.amount}】好运口令${skGainTxt}，复制发给好友在收件箱粘贴即可！`,
        { durationMs: 3200, tier: 'ultra' }
      );
      if (res.unlockedAchievements?.length > 0) {
        setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1000);
      }
    } finally {
      createBtn.disabled = false;
    }
    return;
  }

  const copyBtn = e.target.closest('[data-copy-share]');
  if (copyBtn) {
    const last = profile.share?.lastSharedCard;
    if (!last?.code) return;
    try {
      await navigator.clipboard.writeText(last.code);
      sound.call('click');
      showPullBanner('COPIED · 好运口令已复制', '直接发给好友，在「好友好运收件箱」粘贴即可领取！', { durationMs: 2600 });
    } catch {
      showPullBanner('COPY TIP', '请手动长按选中上方口令复制', { durationMs: 2400 });
    }
    return;
  }

  const recvBtn = e.target.closest('#receiveShareBtn');
  if (recvBtn) {
    if (recvBtn.disabled) return;
    recvBtn.disabled = true;
    const inp = $('#receiveShareInput');
    try {
      const res = await receiveLuckyShareToInbox(profile, inp?.value || '', {
        lookupDb: (shortKey) => cloudSync.lookupLuckyShare(shortKey),
      });
      if (!res.ok) {
        sound.call('boing');
        showPullBanner('LUCKY SHARE', res.message, { durationMs: 2800 });
        return;
      }
      if (inp) inp.value = '';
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
    } finally {
      recvBtn.disabled = false;
    }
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
  syncShopClosedUi();
  setTimeout(() => {
    maybeGreetFriendReferralOnStage();
    flushPendingFeatureGuides();
  }, 260);
});
achModalBackdrop.addEventListener('click', () => {
  achModal.hidden = true;
  syncMobileBottomNav();
  syncShopClosedUi();
  setTimeout(() => {
    maybeGreetFriendReferralOnStage();
    flushPendingFeatureGuides();
  }, 260);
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
    return;
  }
  if (isPackBoxUnlocked(profile) && !profile.shopkeeper?.day3GiftClaimed) {
    setTimeout(() => {
      if (appView !== 'pack' || isAnyModalOpen()) return;
      const dlg = evaluateShopkeeperArrival(profile, {
        missedDays: 0,
        activePack,
        packState: getActivePackState(),
      });
      if (dlg) showShopkeeperDialog(dlg);
    }, 280);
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
  devSimShareBtn?.addEventListener('click', async () => {
    sound.call('click');
    const pool = ['luck', 'regret', 'selector', 'god'];
    const pickBuff = pool[Math.floor(Math.random() * pool.length)];
    const mockCode = encodeLuckyShareCode({
      tokenId: `BUFF${Date.now().toString(36).slice(-5).toUpperCase()}`,
      buff: pickBuff,
      amount: 1,
      source: '好友每日开运祝福',
      senderName: '测试好友·芙莉莲',
      friendCard: '葬送的芙莉莲',
      luckMood: 'white',
      note: `把今天领到的【${BUFF_META[pickBuff].name}】分你一份，48 小时冷却就绪即可激活！`,
      createdAt: Date.now(),
    });
    await receiveLuckyShareToInbox(profile, mockCode);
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
    if (appView !== 'pack') setAppView('pack');
    syncMobileBottomNav();
    updateHud();
    renderPackBoxTray();
    const arrivalDlg = evaluateShopkeeperArrival(profile, {
      missedDays: 0,
      activePack,
      packState: getActivePackState(),
    });
    if (arrivalDlg) {
      setTimeout(() => showShopkeeperDialog(arrivalDlg), 260);
    } else {
      showPullBanner('PACK BOX UNLOCKED', '典藏卡包盒已解锁（当前 IP 初始 2 包槽位），可在抽卡台挑选卡包并摇包验包！', { durationMs: 3000, tier: 'ultra' });
    }
  });
  devSimDay3GiftBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.packBoxUnlocked = true;
    profile.stats.loginDays = Math.max(profile.stats.loginDays || 0, GAME_CONFIG.packBox?.unlockLoginDays || 3);
    if (!profile.shopkeeper) profile.shopkeeper = {};
    if (!profile.unlocks) profile.unlocks = { shake: false, shakeParticles: false, guidedFeatures: [] };
    profile.shopkeeper.day3GiftClaimed = false;
    profile.shopkeeper.closedDate = null;
    profile.unlocks.shake = false;
    profile.unlocks.guidedFeatures = (profile.unlocks.guidedFeatures || []).filter(
      (k) => k !== 'packBox' && k !== 'shake' && k !== 'soundChallenge'
    );
    persistProfile();
    ensureActiveBoxSession();
    achModal.hidden = true;
    if (appView !== 'pack') setAppView('pack');
    syncMobileBottomNav();
    updateHud();
    renderPackBoxTray();
    const dlg = evaluateShopkeeperArrival(profile, {
      missedDays: 0,
      activePack,
      packState: getActivePackState(),
    });
    if (dlg) setTimeout(() => showShopkeeperDialog(dlg), 180);
  });
  devSimFriendGossipBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.packBoxUnlocked = true;
    profile.stats.loginDays = Math.max(profile.stats.loginDays || 0, GAME_CONFIG.packBox?.unlockLoginDays || 3);
    if (!profile.shopkeeper) profile.shopkeeper = {};
    profile.shopkeeper.closedDate = null;
    recordFriendReferralForShopkeeper(profile, {
      senderName: '阿星',
      friendCard: '葬送的芙莉莲',
      luckMood: 'white',
      buff: 'luck',
    });
    persistProfile();
    ensureActiveBoxSession();
    achModal.hidden = true;
    if (appView !== 'pack') setAppView('pack');
    syncMobileBottomNav();
    updateHud();
    renderPackBoxTray();
    setTimeout(() => maybeGreetFriendReferralOnStage(), 180);
  });
  devSimBossStrikeBtn?.addEventListener('click', () => {
    sound.call('click');
    profile.packBoxUnlocked = true;
    profile.stats.loginDays = Math.max(profile.stats.loginDays || 0, GAME_CONFIG.packBox?.unlockLoginDays || 3);
    if (!profile.shopkeeper) profile.shopkeeper = {};
    profile.shopkeeper.closedDate = null;
    profile.shopkeeper.reopenedDate = null;
    if ((profile.stardust || 0) < 40) {
      profile.stardust = 40;
    }
    const sess = ensureActiveBoxSession();
    sess.fussCount = 16;
    achModal.hidden = true;
    if (appView !== 'pack') setAppView('pack');
    syncMobileBottomNav();
    updateHud();
    renderPackBoxTray();
    setTimeout(() => maybeTriggerShopkeeperNag(sess), 180);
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

/* ---------- 后悔卡一键回退重抽（含二次确认） ---------- */
regretBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!canRegretCurrentSpread || !lastPrePullSnapshot) return;
  sound.call('click');
  const regretQty = profile.buffs?.regret || 0;
  openInfoBubble(regretBtn, {
    title: '确认使用后悔卡',
    badge: `消耗 ×1 · 当前持有 ×${regretQty}`,
    body: '确认消耗 1 张「后悔卡」撤销本包全部卡牌与星尘收益，并免费换上一包全新补充包？',
    iconHtml: getBuffIconSvg('regret', 20),
    cancelLabel: '取消',
    actionLabel: '确认重抽',
    actionTone: 'primary',
    onAction: () => {
      if (!canRegretCurrentSpread || !lastPrePullSnapshot) return;
      const res = consumeRegretAndRollback(profile, lastPrePullSnapshot);
      if (!res?.ok) {
        sound.call('boing');
        showPullBanner('TIME REWIND', res?.reason || '当前不可使用后悔卡', { durationMs: 2400 });
        return;
      }

      canRegretCurrentSpread = false;
      lastPrePullSnapshot = null;
      activePackContext = null;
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
      if (spreadResultFooter) spreadResultFooter.hidden = true;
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
    },
  });
});

function syncPackGodVisual() {
  const isGod = Boolean(currentPackRoll?.isGodPack);
  packRenderer.applyTheme(currentTheme, isGod, coverEmblemImg, activePack.brand);
  packRenderer.setGodAura(isGod && (stageState === 'enter' || stageState === 'idle'));
  if (!prefersReducedMotion) {
    vfxRenderer.preloadConfettiPool(isGod, activeIp.id);
  }
}

/* ---------- 新卡包入场与撕包流程 ---------- */
function enterFreshPack() {
  multiStage.reset();
  document.body.classList.remove('multi-stage-active');
  pendingMultiPullMeta = null;
  activePackContext = null;
  stageState = 'enter';
  clearStageCards();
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
    resetBoxSessionFuss(sess);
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
  if (spreadResultFooter) spreadResultFooter.hidden = true;
  packA11yBtn.disabled = false;
  lastShakeTelemetry = null;
  vfxRenderer?.clearPendingTearEmitters();
  updateHud();
  renderDevShakeInspector();
  syncImmersiveChrome();
  syncShopClosedUi();

  lightJetRenderer.init(vw, vh, packWidth, packHeight, activeIp.id);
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
  syncShopClosedUi();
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
  syncShopClosedUi();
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

  // 撕包瞬间仅扣券并记录非剧透拆包次数/时段；单卡入库、保底推进、高罕统计与卡片成就全部延后至翻开那一张卡的瞬间
  const burstRes = settlePackBurst(profile, activePack, currentPackRoll, {
    freeReroll: usingDevFree,
    consumeLuck: armedLuckBuff,
    consumeGod: usingGodBuff,
  });
  activePackContext = burstRes.packContext || null;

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
    bgm.setGodMode(true);
  }
  // 仅弹出与卡面内容无关的纯拆包次数/时段/节日成就，绝不提前剧透包内稀有度或保底结果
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
    const ipBurst = IP_BURST_PALETTES[activeIp.id] || IP_BURST_PALETTES.frieren;
    // 撕包冲击环仅反映 IP 配色与金色欧皇封皮，绝不泄露包内是否藏有 LIVE / SECRET 卡
    vfxRenderer.pushShockRing({
      x: mx,
      y: my,
      r0: packWidth * 0.22,
      r1: packWidth * 1.35,
      age: 0,
      life: 0.46,
      color: currentPackRoll.isGodPack ? '#ffd454' : ipBurst.rings[0],
      width: 4.2,
    });
    vfxRenderer.pushShockRing({
      x: mx,
      y: my,
      r0: packWidth * 0.18,
      r1: packWidth * 1.65,
      age: -0.05,
      life: 0.52,
      color: ipBurst.rings[1],
      width: 2.8,
    });
    vfxRenderer.emitScreenSparks(mx, my, {
      count: isCoarsePointer ? 24 : 42,
      colors: currentPackRoll.isGodPack
        ? ['#ffd454', '#fff4b8', ...ipBurst.sparks]
        : ipBurst.sparks,
      speedMin: 180,
      speedMax: 620,
      gravity: 540,
      lifeMin: 0.36,
      lifeMax: 0.78,
      scaleMin: 0.75,
      scaleMax: 1.5,
    });
    backdropRenderer.triggerImpact(
      currentPackRoll.isGodPack ? 'secret' : 'ultra',
      prefersReducedMotion
    );
  }

  spawnPackCards();
  sound.call('setRip', 0, activeIp.id);
  sound.call('burst', currentPackRoll.isGodPack, activeIp.id);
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
  returnToNextPack();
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
  syncShopClosedUi();
  setTimeout(() => {
    maybeGreetFriendReferralOnStage();
    flushPendingFeatureGuides();
  }, 260);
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
  setTimeout(() => flushPendingFeatureGuides(), 220);
});
mobileProfileBackdrop?.addEventListener('click', () => {
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  syncMobileBottomNav();
  setTimeout(() => flushPendingFeatureGuides(), 220);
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
mpShopkeeperBtn?.addEventListener('click', () => {
  openShopkeeperModal();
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

function returnToNextPack() {
  sound.call('click');
  // 若玩家提前退出尚未翻完全部卡牌，静默补录未翻卡并结算保底，确保已消耗卡包绝不丢失
  finalizePendingSinglePack({ silent: true });
  deferredFortune = null;
  clearTimeout(deferredFortuneTimer);
  notifyCenter.dismissByKind('fortune', { immediate: true });
  voice?.stop?.();
  clearStageCards();
  if (singleNextBtn) singleNextBtn.hidden = true;
  flipAllBtn.hidden = true;
  regretBtn.hidden = true;
  againBtn.hidden = true;
  if (spreadResultFooter) spreadResultFooter.hidden = true;
  enterFreshPack();
  if (!canOpenCurrentPack()) {
    nudgeNoTicketsFeedback();
  }
  if (openedByKeyboard) packA11yBtn.focus();
  setTimeout(() => flushPendingFeatureGuides(), 420);
}

againBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  returnToNextPack();
});
spreadResultFooter?.addEventListener('click', (e) => {
  e.stopPropagation();
  returnToNextPack();
});

/* ---------- 全新独立玩法场景：「听声鉴卡 · 声纹试音室」（纯听觉盲测、无粒子提示、每日 3 次） ---------- */
let activeSoundRound = null;
let lastSoundPeakRarity = null;
let soundWaveTimer = null;

function renderSoundRefDrawer() {
  if (soundRefToggleBtn) soundRefToggleBtn.hidden = true;
  if (soundRefDrawer) soundRefDrawer.hidden = true;
}

function triggerAcousticPackShakeVisual() {
  const packBtn = soundStageMain?.querySelector('#acousticPackBtn');
  const waveEl = soundStageMain?.querySelector('#acousticWaveMeter');
  if (packBtn) {
    packBtn.classList.remove('is-shaking');
    void packBtn.offsetWidth;
    packBtn.classList.add('is-shaking');
  }
  if (waveEl) {
    waveEl.classList.add('is-active');
    clearTimeout(soundWaveTimer);
    soundWaveTimer = setTimeout(() => {
      waveEl.classList.remove('is-active');
    }, 950);
  }
}

function renderSoundStage() {
  if (!soundStageMain) return;
  const status = getSoundChallengeStatus(profile);
  if (soundStageQuotaPill) {
    soundStageQuotaPill.textContent = `剩余 ${status.remaining}/${status.limit}`;
  }
  if (soundRefToggleBtn) soundRefToggleBtn.hidden = true;
  if (soundRefDrawer) soundRefDrawer.hidden = true;

  if (!activeSoundRound && status.canPlay) {
    activeSoundRound = createSoundChallengeRound(lastSoundPeakRarity);
  }

  const stageHeaderHtml = `
    <header class="sound-stage-title-wrap sound-stage-hero-title">
      <span class="sound-stage-kicker">ACOUSTIC ATELIER · 听声鉴卡</span>
      <h2 class="sound-stage-title">声纹试音室</h2>
    </header>`;

  // 1. 当日次数用尽且没有待查看的本轮揭封结果
  if (!status.canPlay && (!activeSoundRound || !activeSoundRound.settled)) {
    const played = profile.stats?.soundQuizPlayed || 0;
    const correct = profile.stats?.soundQuizCorrect || 0;
    const bestStreak = profile.stats?.soundQuizMaxStreak || 0;
    soundStageMain.innerHTML = `
      ${stageHeaderHtml}
      <div class="acoustic-exhausted-card">
        ${getRarityCrestSvg('live', 34)}
        <h3>今日 3 场声纹盲测已圆满收官</h3>
        <p>每日 00:00 刷新 3 次免费听声鉴卡机会，明天再来凭耳赢星尘吧！</p>
        <div class="acoustic-stat-strip">
          <span class="acoustic-stat-chip">累计鉴卡 ${played} 次</span>
          <span class="acoustic-stat-chip">精准命中 ${correct} 次</span>
          <span class="acoustic-stat-chip">最高连胜 ${bestStreak} 场</span>
        </div>
        <div class="acoustic-action-bar">
          <button type="button" class="dock-btn primary" data-sound-action="exit">返回主抽卡台</button>
        </div>
      </div>`;
    return;
  }

  const round = activeSoundRound;

  // 2. 揭封结算标本卡展示态
  if (round && round.settled && round.result) {
    const res = round.result;
    const spec = res.actualSpec;
    const compositionHtml = [...round.cardRarities]
      .sort((a, b) => ACOUSTIC_SPECIMEN_CARDS[b].rank - ACOUSTIC_SPECIMEN_CARDS[a].rank)
      .map((r) => {
        const sp = ACOUSTIC_SPECIMEN_CARDS[r];
        return `<span class="acoustic-mini-dot" style="--ac-col:${sp.color};--ac-day-col:${sp.dayColor || sp.color}">${getRarityCrestSvg(r, 12)}<span>${sp.cnLabel}</span></span>`;
      })
      .join('');

    soundStageMain.innerHTML = `
      ${stageHeaderHtml}
      <div class="acoustic-reveal-card">
        <div class="acoustic-specimen-frame" style="--ac-col:${spec.color}">
          <img class="acoustic-specimen-art" src="${spec.art}" alt="${escapeAttr(spec.cardTitle)}" style="filter:${spec.artFilter}">
          <div class="acoustic-specimen-overlay">
            <span class="acoustic-specimen-badge">${getRarityCrestSvg(spec.rarity, 13)}<span>${spec.label} · ${spec.cnLabel}</span></span>
            <strong class="acoustic-specimen-title">${spec.cardTitle}</strong>
            <span class="acoustic-specimen-sub">${spec.cardSub} · ${spec.code}</span>
          </div>
        </div>
        <div class="acoustic-verdict-box tone-${res.verdictTone}">
          <strong class="acoustic-verdict-title">${res.verdictTitle}</strong>
          <span class="acoustic-verdict-reward">✦ 获得 +${res.stardustGain} 璀璨星尘</span>
          <p class="acoustic-verdict-desc">${res.verdictDesc}</p>
          <div class="acoustic-pack-breakdown" aria-label="本包 5 张暗盒卡构成">${compositionHtml}</div>
        </div>
        <div class="acoustic-action-bar">
          <button type="button" class="dock-btn secondary" data-sound-action="replay-peak">重听原声</button>
          ${
            status.canPlay
              ? `<button type="button" class="dock-btn primary" data-sound-action="next-round">下一包盲测 (${status.remaining}/${status.limit})</button>`
              : `<button type="button" class="dock-btn primary" data-sound-action="exit">今日完成 · 返回抽卡台</button>`
          }
        </div>
      </div>`;
    return;
  }

  // 3. 暗盒密封盲听阶段（绝对零粒子、零稀有度色光剧透，极简去除提示文案与选项中文）
  const listensLeft = Math.max(0, round.maxListens - round.listensUsed);
  const canGuess = round.listensUsed > 0 && Boolean(round.selectedGuess);
  const waveBars = Array.from({ length: 12 }, () => '<i></i>').join('');
  const tierButtonsHtml = SOUND_RARITY_ORDER.map((r) => {
    const spec = ACOUSTIC_SPECIMEN_CARDS[r];
    const selected = round.selectedGuess === r ? ' is-selected' : '';
    return `<button type="button" class="acoustic-tier-btn${selected}" data-sound-guess="${r}" aria-label="${spec.label}" style="--ac-col:${spec.color};--ac-day-col:${spec.dayColor || spec.color}">
      ${getRarityCrestSvg(r, 20)}
      <strong>${spec.label}</strong>
    </button>`;
  }).join('');

  const submitLabel =
    round.listensUsed <= 0 ? '请先摇包听声' : !round.selectedGuess ? '请选择稀有度' : '揭封鉴卡';

  soundStageMain.innerHTML = `
    ${stageHeaderHtml}
    <div class="acoustic-pack-stage">
      <div class="acoustic-pedestal">
        <button type="button" class="acoustic-pack-btn" id="acousticPackBtn" data-sound-action="listen" aria-label="点击摇晃试音包听声辨卡">
          <img class="acoustic-pack-img" src="${ACOUSTIC_PACK_ART}" alt="声纹盲听神秘试音包">
        </button>
      </div>
      <div class="acoustic-wave-meter" id="acousticWaveMeter" aria-hidden="true">${waveBars}</div>
    </div>
    <div class="acoustic-guess-grid" role="radiogroup" aria-label="选择本包最高稀有度">${tierButtonsHtml}</div>
    <div class="acoustic-action-bar">
      <button type="button" class="dock-btn secondary" data-sound-action="listen" ${listensLeft <= 0 ? 'disabled aria-disabled="true"' : 'aria-disabled="false"'}>摇包听声 (${listensLeft})</button>
      <button type="button" class="dock-btn primary" data-sound-action="submit" ${canGuess ? 'aria-disabled="false"' : 'disabled aria-disabled="true"'}>${submitLabel}</button>
    </div>`;
}

function openSoundStageView() {
  if (!isShakeUnlocked(profile)) {
    sound.call('boing');
    showPullBanner('听声鉴卡', '累计登录第 3 天解锁摇包后开放', { durationMs: 2400 });
    return;
  }
  sound.call('click');
  closeAllModals();
  renderSoundRefDrawer();
  const st = getSoundChallengeStatus(profile);
  if (activeSoundRound?.settled && st.canPlay) {
    activeSoundRound = createSoundChallengeRound(lastSoundPeakRarity);
  }
  renderSoundStage();
  if (soundRefDrawer) soundRefDrawer.hidden = true;
  if (soundStageView) soundStageView.hidden = false;
}

function closeSoundStageView() {
  clearTimeout(soundWaveTimer);
  if (soundRefDrawer) soundRefDrawer.hidden = true;
  if (soundStageView) soundStageView.hidden = true;
  updateHud();
  syncImmersiveChrome();
  setTimeout(() => flushPendingFeatureGuides(), 260);
}

soundChallengeBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  openSoundStageView();
});

soundStageBackBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.call('click');
  closeSoundStageView();
});

soundStageMain?.addEventListener('click', (e) => {
  const guessBtn = e.target.closest('[data-sound-guess]');
  if (guessBtn && activeSoundRound && !activeSoundRound.settled) {
    sound.call('click');
    activeSoundRound.selectedGuess = guessBtn.dataset.soundGuess;
    renderSoundStage();
    return;
  }

  const actBtn = e.target.closest('[data-sound-action]');
  if (!actBtn || actBtn.disabled || actBtn.getAttribute('aria-disabled') === 'true') return;
  const action = actBtn.dataset.soundAction;

  if (action === 'listen' && activeSoundRound && !activeSoundRound.settled) {
    if (activeSoundRound.listensUsed >= activeSoundRound.maxListens) {
      sound.call('boing');
      showPullBanner('试听上限', '本轮已听满 3 次，请选择最高稀有度并揭封', { durationMs: 2000 });
      return;
    }
    const shakeIdx = activeSoundRound.listensUsed;
    activeSoundRound.listensUsed += 1;
    try {
      navigator.vibrate?.(12);
    } catch {}
    // 纯听声盲测：按预设 3 摇全覆盖排期精确播报本摇 2 张卡声纹，保证 3 摇内 5 张卡全部发声至少一次
    const scheduledRarities = getSoundChallengeShakeRarities(activeSoundRound, shakeIdx);
    sound.call('shakeBlindTest', scheduledRarities, 1.05);
    renderSoundStage();
    triggerAcousticPackShakeVisual();
    return;
  }

  if (action === 'submit' && activeSoundRound && !activeSoundRound.settled) {
    if (activeSoundRound.listensUsed <= 0) {
      sound.call('boing');
      showPullBanner('LISTEN FIRST', '先点击试音包摇晃听一次声纹，再做判断吧！', { durationMs: 2200 });
      return;
    }
    if (!activeSoundRound.selectedGuess) {
      sound.call('boing');
      showPullBanner('SELECT TIER', '请先选择你听出的最高稀有度等级', { durationMs: 2000 });
      return;
    }
    const res = settleSoundChallengeRound(profile, activeSoundRound, activeSoundRound.selectedGuess);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('ACOUSTIC ATELIER', res.message, { durationMs: 2400 });
      return;
    }
    lastSoundPeakRarity = activeSoundRound.peakRarity;
    sound.call('cardFlip', res.actualRarity, 2);
    persistProfile({ immediate: true });
    updateHud();
    renderSoundStage();
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 520);
    }
    if (res.claimableParticleAch) {
      showPullBanner(
        'ACHIEVEMENT READY · 粒子光效待领取',
        `已达成【${res.claimableParticleAch.title}】！前往「工坊 → 成就」手动领取奖励即可解锁摇包粒子光效`,
        { durationMs: 3600, tier: 'secret' }
      );
    }
    return;
  }

  if (action === 'replay-peak' && activeSoundRound?.peakRarity) {
    sound.call('peekTestRarity', activeSoundRound.peakRarity);
    return;
  }

  if (action === 'next-round') {
    sound.call('click');
    activeSoundRound = createSoundChallengeRound(lastSoundPeakRarity);
    renderSoundStage();
    return;
  }

  if (action === 'exit') {
    sound.call('click');
    closeSoundStageView();
  }
});

/* ---------- 默认测试账号（admin / 112233）专属一键验收集成条 ---------- */
function ensureAdminReadyOnPackStage() {
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  closeAllModals();
  if (appView !== 'pack') setAppView('pack');
  if (stageState !== 'idle' && stageState !== 'enter') {
    enterFreshPack();
  }
  syncMobileBottomNav();
  updateHud();
  renderPackBoxTray();
}

adminPreviewGuideBtn?.addEventListener('click', () => {
  if (!cloudSync.isAdminAccount()) return;
  sound.call('click');
  profile.packBoxUnlocked = true;
  if (!profile.unlocks) profile.unlocks = { shake: true, shakeParticles: true, guidedFeatures: [] };
  profile.unlocks.shake = true;
  ensureAdminReadyOnPackStage();
  const keys = ['packBox', 'shake', 'soundChallenge'];
  if (isGradingAlchemyEnabled()) keys.push('grading');
  queueUnlockGuides(keys, { force: true, delayMs: 180 });
});

adminToggleParticlesBtn?.addEventListener('click', () => {
  if (!cloudSync.isAdminAccount()) return;
  sound.call('click');
  if (!profile.unlocks) profile.unlocks = { shake: true, shakeParticles: false, guidedFeatures: [] };
  profile.unlocks.shakeParticles = !profile.unlocks.shakeParticles;
  persistProfile({ immediate: true });
  updateHud();
  syncMobileMenuState();
  showPullBanner(
    'ADMIN TEST · 摇包粒子模式切换',
    profile.unlocks.shakeParticles
      ? '已切换为【听声 + 荧光粒子提示】模式'
      : '已切换为【首次解锁 · 纯听声无粒子】模式',
    { durationMs: 2400, tier: profile.unlocks.shakeParticles ? 'secret' : 'ultra' }
  );
});

adminResetSoundBtn?.addEventListener('click', () => {
  if (!cloudSync.isAdminAccount()) return;
  sound.call('click');
  profile.daily.soundChallengeDate = null;
  profile.daily.soundChallengeCount = 0;
  activeSoundRound = null;
  persistProfile({ immediate: true });
  updateHud();
  showPullBanner('ADMIN TEST · 鉴卡已重置', '今日「听声鉴卡」挑战次数已重置为 3/3 次！', { durationMs: 2200, tier: 'ultra' });
});

adminDay3GiftBtn?.addEventListener('click', () => {
  if (!cloudSync.isAdminAccount()) return;
  sound.call('click');
  profile.packBoxUnlocked = true;
  profile.stats.loginDays = Math.max(profile.stats.loginDays || 0, GAME_CONFIG.packBox?.unlockLoginDays || 3);
  if (!profile.shopkeeper) profile.shopkeeper = {};
  if (!profile.unlocks) profile.unlocks = { shake: false, shakeParticles: false, guidedFeatures: [] };
  profile.shopkeeper.day3GiftClaimed = false;
  profile.shopkeeper.closedDate = null;
  profile.unlocks.shake = false;
  profile.unlocks.guidedFeatures = (profile.unlocks.guidedFeatures || []).filter(
    (k) => k !== 'packBox' && k !== 'shake' && k !== 'soundChallenge'
  );
  persistProfile();
  ensureAdminReadyOnPackStage();
  const dlg = evaluateShopkeeperArrival(profile, {
    missedDays: 0,
    activePack,
    packState: getActivePackState(),
  });
  if (dlg) setTimeout(() => showShopkeeperDialog(dlg), 180);
});

adminFriendGossipBtn?.addEventListener('click', () => {
  if (!cloudSync.isAdminAccount()) return;
  sound.call('click');
  profile.packBoxUnlocked = true;
  if (!profile.shopkeeper) profile.shopkeeper = {};
  profile.shopkeeper.closedDate = null;
  recordFriendReferralForShopkeeper(profile, {
    senderName: '阿星',
    friendCard: '葬送的芙莉莲',
    luckMood: 'white',
    buff: 'luck',
  });
  persistProfile();
  ensureAdminReadyOnPackStage();
  setTimeout(() => maybeGreetFriendReferralOnStage(), 180);
});

adminBossStrikeBtn?.addEventListener('click', () => {
  if (!cloudSync.isAdminAccount()) return;
  sound.call('click');
  profile.packBoxUnlocked = true;
  if (!profile.shopkeeper) profile.shopkeeper = {};
  profile.shopkeeper.closedDate = null;
  profile.shopkeeper.reopenedDate = null;
  if ((profile.stardust || 0) < 40) profile.stardust = 40;
  ensureAdminReadyOnPackStage();
  const sess = ensureActiveBoxSession();
  sess.fussCount = 16;
  setTimeout(() => maybeTriggerShopkeeperNag(sess), 180);
});

function runAdminClearPackCollection(scope = 'current') {
  const isAll = scope === 'all';
  const targetPackId = isAll ? 'all' : activePack.id;
  const res = clearPackCollectionProgress(profile, targetPackId);
  if (!res?.ok) return;
  if (isAll) {
    ipBoxSessions.clear();
  } else {
    ipBoxSessions.delete(activePack.id);
  }
  resetCompanionWhisperGreeting();
  if (appView === 'gallery') {
    setAppView('pack');
  }
  if ((stageState === 'enter' || stageState === 'idle') && tearState.p.to === 0) {
    rerollUnopenedStagePack();
  }
  persistProfile({ immediate: true });
  updateHud();
  renderBinderGrid();
  renderPackBoxTray();
  syncMobileMenuState();
  showPullBanner(
    '测试工具',
    isAll
      ? `已清空全部 ${res.clearedPacks} 个卡包系列收集度（清除 ${res.clearedCards} 张图鉴记录，保底与定轨已归零）`
      : `已清空【${activePack.name}】收集度（清除 ${res.clearedCards} 张图鉴记录，保底与定轨已归零）`,
    { durationMs: 3000, tier: 'ultra' }
  );
}

adminClearPackBtn?.addEventListener('click', (e) => {
  if (!cloudSync.isAdminAccount()) return;
  e.stopPropagation();
  sound.call('click');
  const st = getActivePackState();
  const ownedCnt = Object.keys(st?.owned || {}).length;
  openInfoBubble(adminClearPackBtn, {
    title: '清空当前卡包收集度',
    badge: `${activePack.name} · ${ownedCnt}/${activePack.cards.length}`,
    body: `确认清空【${activePack.name}】的已收录卡牌、保底计数与心愿定轨？道具、星尘与卡包库存将完整保留。`,
    cancelLabel: '取消',
    actionLabel: '确认清空',
    actionTone: 'primary',
    onAction: () => runAdminClearPackCollection('current'),
  });
});

adminClearAllPacksBtn?.addEventListener('click', (e) => {
  if (!cloudSync.isAdminAccount()) return;
  e.stopPropagation();
  sound.call('click');
  const totalOwned = getAllPacks().reduce(
    (sum, p) => sum + Object.keys(profile?.packs?.[p.id]?.owned || {}).length,
    0
  );
  openInfoBubble(adminClearAllPacksBtn, {
    title: '清空全部系列收集度',
    badge: `全馆当前收录 ${totalOwned} 张`,
    body: '确认清空所有卡包系列的已收录卡牌、保底计数与心愿定轨？道具、星尘、好感度与卡包库存将完整保留。',
    cancelLabel: '取消',
    actionLabel: '确认清空全部',
    actionTone: 'primary',
    onAction: () => runAdminClearPackCollection('all'),
  });
});

adminToggleGradingBtn?.addEventListener('click', (e) => {
  if (!cloudSync.isAdminAccount()) return;
  e.stopPropagation();
  sound.call('click');
  const nextOn = !isGradingGlobalEnabled();
  setGradingGlobalEnabled(nextOn);
  syncGradingFeatureGates();
  updateHud();
  if (!binderModal.hidden) renderBinderGrid();
  if (!packModal.hidden) renderPackModal();
  if (!codexModal.hidden) renderCodexModal();
  showPullBanner(
    '测试工具 · 品相总开关',
    nextOn ? '已开启全局品相评级、五档着色器与藏友展馆' : '已关闭全局品相开关（所有评级徽章、磨损效果与社交入口已隐藏）',
    { durationMs: 2800, tier: nextOn ? 'ultra' : 'info' }
  );
});

adminSeedDemoGradesBtn?.addEventListener('click', (e) => {
  if (!cloudSync.isAdminAccount()) return;
  e.stopPropagation();
  sound.call('click');
  setGradingGlobalEnabled(true);
  const res = seedDemoFiveTierGrades(profile, activePack.id);
  if (!res.ok) return;
  persistProfile({ immediate: true });
  syncGradingFeatureGates();
  updateHud();
  if (mobileProfileModal) mobileProfileModal.hidden = true;
  galleryReturnContext = 'profile';
  setAppView('gallery', res.hero?.id || null);
  showPullBanner(
    '演示五档品相就绪',
    `已为【${getCardCnName(res.hero)}】注入 无瑕(10★)/崭新(9)/轻痕(7)/战痕(5)/遗物(R10) 全五档品相，点击顶部评级标切换对比！`,
    { durationMs: 3600, tier: 'live' }
  );
});

/* ---------- 品相 2.0：典藏鉴定卡（#appraisalModal）与亚克力鉴卡海报（#posterModal） ---------- */
let appraisalCtx = null; // { packId, cardId, copyId, polishCode, showGuide }
let lastPosterDataUrl = '';
let lastPosterFilename = 'prism-slab-card.png';

function syncAppraisalLiveInset() {
  if (!appraisalModal || appraisalModal.hidden || !appraisalModal.classList.contains('is-gallery-live')) {
    galleryStudio?.setLiveOverlayBottomInset?.(0);
    return;
  }
  requestAnimationFrame(() => {
    const sheet = appraisalModal.querySelector('.appraisal-sheet');
    const h = sheet ? Math.ceil(sheet.getBoundingClientRect().height) : 320;
    galleryStudio?.setLiveOverlayBottomInset?.(Math.min(Math.round(window.innerHeight * 0.58), h + 10));
  });
}

function syncAppraisalHeaderChrome() {
  const showGuide = Boolean(appraisalCtx?.showGuide);
  if (appraisalModalTitle) {
    appraisalModalTitle.textContent = showGuide ? '品相评级 · 玩法指引' : '典藏鉴定卡';
  }
  if (appraisalGuideBtnText) {
    appraisalGuideBtnText.textContent = showGuide ? '返回鉴定' : '玩法指引';
  }
  appraisalGuideBtn?.classList.toggle('is-active', showGuide);
}

function closeAppraisalModal() {
  if (appraisalModal) {
    appraisalModal.hidden = true;
    appraisalModal.classList.remove('is-gallery-live');
  }
  $('#galleryView')?.classList.remove('is-appraisal-live');
  galleryStudio?.setLiveOverlayBottomInset?.(0);
  closeInfoBubble();
}

function closePosterModal() {
  if (posterModal) posterModal.hidden = true;
}

appraisalGuideBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!appraisalCtx) return;
  sound.call('click');
  appraisalCtx.showGuide = !appraisalCtx.showGuide;
  syncAppraisalHeaderChrome();
  renderAppraisalModal();
  syncAppraisalLiveInset();
});
closeAppraisalModalBtn?.addEventListener('click', () => {
  sound.call('click');
  closeAppraisalModal();
});
appraisalModalBackdrop?.addEventListener('click', () => {
  if (appraisalModal?.classList.contains('is-gallery-live')) return;
  closeAppraisalModal();
});
closePosterModalBtn?.addEventListener('click', () => {
  sound.call('click');
  closePosterModal();
});
posterModalBackdrop?.addEventListener('click', () => {
  closePosterModal();
});
posterDownloadBtn?.addEventListener('click', () => {
  if (!lastPosterDataUrl) return;
  sound.call('click');
  downloadPosterDataUrl(lastPosterDataUrl, lastPosterFilename);
  showPullBanner('海报已保存', '亚克力封盒典藏鉴卡海报已开始下载', { durationMs: 2200, tier: 'ultra' });
});

function getGradeEmblemSvg(gradeVisual) {
  if (gradeVisual === 'black-gold') {
    return `<svg class="v-icon ahb-crest" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M3.5 17.5 5 7.5l4.4 4L12 5l2.6 6.5 4.4-4 1.5 10Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4.5 19.5h15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
  if (gradeVisual === 'gold') {
    return `<svg class="v-icon ahb-crest" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2.8 14.8 9l6.7.6-5.1 4.4 1.6 6.6L12 17l-6 3.6 1.6-6.6-5.1-4.4L9.2 9Z" fill="currentColor"/></svg>`;
  }
  if (gradeVisual === 'relic') {
    return `<svg class="v-icon ahb-crest" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6.5 3.8h11M6.5 20.2h11M8 3.8c0 3.7 2.6 5.6 4 8.2-1.4 2.6-4 4.5-4 8.2M16 3.8c0 3.7-2.6 5.6-4 8.2 1.4 2.6 4 4.5 4 8.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  return `<svg class="v-icon ahb-crest" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 3 20 12 12 21 4 12Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
}

function renderAppraisalModal() {
  if (!appraisalModalBody || !appraisalCtx) return;
  syncAppraisalHeaderChrome();

  if (appraisalCtx.showGuide) {
    appraisalModalBody.innerHTML = `
      <div class="appraisal-guide-panel">
        <section class="ag-card">
          <h4>① 数字黑金标评级（10★ / 10 / R10 / 9~1）</h4>
          <p>每张卡牌抽到时都会随机生成独立磨损度，并据此评定数字评级：<b>10★ 黑金典范</b>为极低磨损巅峰孤品；<b>10 璀璨金标</b>为近乎完美的满评卡；<b>R10 千年遗物</b>为 98%~100% 极端做旧孤品；其余按磨损高低依次评为 <b>9~1</b> 级。</p>
        </section>
        <section class="ag-card">
          <h4>② 五档品相收藏与磨损百分比</h4>
          <div class="ag-tier-list">
            <span class="ag-tier-chip is-pristine"><b>无瑕</b> 0% ~ 1.0%</span>
            <span class="ag-tier-chip is-mint"><b>崭新</b> 1.0% ~ 10%</span>
            <span class="ag-tier-chip is-light"><b>轻痕</b> 10% ~ 35%</span>
            <span class="ag-tier-chip is-worn"><b>战痕</b> 35% ~ 98%</span>
            <span class="ag-tier-chip is-relic"><b>遗物</b> 98% ~ 100%</span>
          </div>
          <p>同一张卡在五个品相档位中<b>各自独立保留最佳 1 张</b>；在下方点击任意已收录档位即可<b>实时预览上方 3D 卡面光学质感变化</b>，无需关闭窗口。</p>
        </section>
        <section class="ag-card">
          <h4>③ 馆藏分（收藏总实力）</h4>
          <p><b>馆藏分</b>综合了卡牌稀有度、数字评级与异画闪膜工艺倍率，是衡量单张藏品与全馆珍稀度的核心分数，会同步计入你的藏家头衔晋升与「藏友展馆」趣味榜单。</p>
        </section>
        <section class="ag-card">
          <h4>④ 养护、时光封印与吉祥靓号</h4>
          <ul>
            <li><b>品相养护</b>：消耗星尘轻柔抛光降磨（每日限额随店老板好感度提升）。</li>
            <li><b>老板大师精修</b>：店老板好感 Lv.3 起每周免费 1 次，可冲刺 <b>10★ 黑金</b>。</li>
            <li><b>好友帮擦卡</b>：生成 8 位短口令求助好友互助降磨，好友立得星尘奖励。</li>
            <li><b>时光封印</b>：<b>R10 遗物</b>受历史印记保护，不可抛光养护，永存自然沧桑质感。</li>
            <li><b>吉祥靓号</b>：如 6.66%、8.88%、5.20% 等特殊磨损尾数将自动加盖靓号印记。</li>
          </ul>
        </section>
        <button type="button" class="appraisal-act-btn is-poster ag-back-btn" data-app-close-guide="1">
          <strong>← 返回典藏鉴定卡</strong>
        </button>
      </div>
    `;
    return;
  }

  const pack = getPackById(appraisalCtx.packId);
  const def = pack?.cards?.find((c) => c.id === appraisalCtx.cardId);
  const st = pack ? getPackState(profile, pack.id) : null;
  const rec = def && st ? st.owned?.[def.id] : null;
  if (!pack || !def || !rec) {
    closeAppraisalModal();
    return;
  }

  const copies = sortCopiesByRarityScore(def, rec.copies || []);
  const activeCopy = copies.find((c) => c.i === appraisalCtx.copyId) || getBestCopyForRecord(def, rec) || copies[0];
  if (!activeCopy) {
    closeAppraisalModal();
    return;
  }
  appraisalCtx.copyId = activeCopy.i;
  const app = evaluateCardAppraisal(def, activeCopy);
  const cnName = getCardCnName(def);
  const serialShort = String(def.serial || '').split('/')[0];
  const skLv = getShopkeeperAffinityInfo(profile)?.level || 1;
  const careQuota = getCardCareQuota(profile, skLv);
  const normalCarePrev = previewCardCare(def, activeCopy, { isMaster: false });
  const masterCarePrev = previewCardCare(def, activeCopy, { isMaster: true });
  const canShowCare = isPolishCareEnabled();
  const canShowPoster = isSlabPosterEnabled();
  const canShowSocial = isSocialHubActive();
  const isPinnedShowcase = Boolean(
    profile.showcaseCards?.some((x) => x.packId === pack.id && x.cardId === def.id && (!x.copyId || x.copyId === activeCopy.i))
  );

  // 五档品相收藏切换栏（每档最多保留最佳 1 张，实时切换上方 3D 卡面质感）
  const copyByCat = new Map();
  for (const cp of copies) {
    copyByCat.set(getWearCategoryMeta(cp.w).key, cp);
  }
  const activeCatMeta = getWearCategoryMeta(activeCopy.w);
  const catPillsHtml = WEAR_CATEGORIES.map((cat) => {
    const cp = copyByCat.get(cat.key);
    if (!cp) {
      return `<div class="appraisal-cat-pill is-locked" title="${cat.label}（${cat.rangeText}）暂未收录">
        <span class="acp-name">${cat.label}</span>
        <small>未收录</small>
      </div>`;
    }
    const cApp = evaluateCardAppraisal(def, cp);
    const isSel = cp.i === activeCopy.i;
    return `<button type="button" class="appraisal-cat-pill is-owned${isSel ? ' is-active' : ''}" data-app-switch-copy="${cp.i}" title="实时预览 ${cat.label} 品相（${cApp.wearPctStr}）">
      <span class="acp-top">
        <span class="acp-name">${cat.label}</span>
        <span class="grade-inline-pill grade-vis-${cApp.gradeVisual}">${cApp.gradeShort}</span>
      </span>
      <small>${cApp.wearPctStr}</small>
    </button>`;
  }).join('');

  const specialChips = [
    app.isBlackGold ? '<span class="appraisal-tag is-gold">黑金典范</span>' : '',
    app.isRelic ? '<span class="appraisal-tag is-relic">时光封印 · 不可抛光</span>' : '',
    app.isLuckyWear ? '<span class="appraisal-tag is-lucky">吉祥靓号</span>' : '',
    app.foilCode > 0 ? `<span class="appraisal-tag is-foil">${foilCodeToLabel(app.foilCode)}</span>` : '',
  ].filter(Boolean).join('');

  const careBtnDisabled = !normalCarePrev?.canCare || careQuota.remainingToday <= 0;
  const careBtnSub = app.isRelic
    ? '遗物受时光封印保护'
    : !normalCarePrev?.canCare
      ? app.isBlackGold
        ? '已达 10★ 黑金巅峰'
        : '已达 10 金标上限'
      : careQuota.remainingToday <= 0
        ? `今日已用完 (0/${careQuota.dailyLimit})`
        : `消耗 ${normalCarePrev.dustCost} 尘 · 余 ${careQuota.remainingToday}/${careQuota.dailyLimit}`;

  const showMasterRow = canShowCare && !app.isRelic && app.wearBps > 0 && app.wearBps <= (GAME_CONFIG.cardCare?.masterEligibleMaxBps ?? 300);
  const masterBtnDisabled = !masterCarePrev?.canCare || !careQuota.masterAvailable;
  const masterBtnSub = !careQuota.masterUnlocked
    ? `需好感 Lv.${careQuota.masterMinLv} 解锁`
    : careQuota.masterUsedThisWeek
      ? '本周免费已用完'
      : '免费 · 可冲 10★ 黑金';

  const canFriendPolish = canShowCare && !app.isRelic && app.wearBps > 100;
  const polishCodeBoxHtml = appraisalCtx.polishCode
    ? `<div class="appraisal-polish-code-box">
        <div>
          <small>好友擦卡求助口令（24小时有效）</small>
          <strong id="appraisalPolishCodeVal">${appraisalCtx.polishCode}</strong>
        </div>
        <button type="button" class="appraisal-copy-code-btn" data-app-copy-code="${appraisalCtx.polishCode}">复制口令</button>
      </div>`
    : '';

  appraisalModalBody.innerHTML = `
    <section class="appraisal-hero grade-vis-${app.gradeVisual}">
      <div class="appraisal-hero-badge">
        ${getGradeEmblemSvg(app.gradeVisual)}
        <strong>${app.gradeShort}</strong>
        <span>${app.gradeTitle}</span>
      </div>
      <div class="appraisal-hero-info">
        <div class="appraisal-hero-title-row">
          <h3>${getRarityCrestSvg(def.rarity, 14)}<span>${cnName}</span></h3>
          <span class="appraisal-hero-serial">NO.${serialShort}</span>
        </div>
        <div class="appraisal-metrics-trio">
          <div class="app-metric-cell is-wear">
            <span class="amc-label">磨损度</span>
            <strong class="amc-val">${app.wearPctStr}</strong>
            <div class="appraisal-wear-bar" aria-hidden="true">
              <i style="width:${Math.max(2, Math.min(100, app.wearPct))}%"></i>
            </div>
          </div>
          <div class="app-metric-cell is-cat cat-${activeCatMeta.key}">
            <span class="amc-label">品相档位</span>
            <strong class="amc-val">${app.wearCategoryLabel}</strong>
            <small class="amc-sub">${activeCatMeta.rangeText || ''}</small>
          </div>
          <div class="app-metric-cell is-score">
            <span class="amc-label">馆藏分</span>
            <strong class="amc-val">${app.pointScore}<small>分</small></strong>
            <small class="amc-sub">${app.foilCode > 0 ? '含异画加成' : '基准评级'}</small>
          </div>
        </div>
        ${specialChips ? `<div class="appraisal-tags-row">${specialChips}</div>` : ''}
      </div>
    </section>

    <section class="appraisal-section">
      <div class="appraisal-section-head">
        <strong>五档品相收藏（${copies.length}/5）</strong>
        <small>点击上方 3D 卡面实时预览质感</small>
      </div>
      <div class="appraisal-cat-grid">${catPillsHtml}</div>
    </section>

    <section class="appraisal-actions-grid">
      ${
        canShowCare
          ? `<button type="button" class="appraisal-act-btn is-care" id="appraisalCareBtn" data-app-care="normal" ${careBtnDisabled ? 'disabled' : ''}>
              <strong>品相养护</strong>
              <small>${careBtnSub}</small>
            </button>`
          : ''
      }
      ${
        showMasterRow
          ? `<button type="button" class="appraisal-act-btn is-master" id="appraisalMasterCareBtn" data-app-care="master" ${masterBtnDisabled ? 'disabled' : ''}>
              <strong>老板大师精修</strong>
              <small>${masterBtnSub}</small>
            </button>`
          : ''
      }
      ${
        canShowPoster
          ? `<button type="button" class="appraisal-act-btn is-poster" id="appraisalPosterBtn" data-app-poster="1">
              <strong>生成鉴卡海报</strong>
              <small>稀有度×评级定制封盒</small>
            </button>`
          : ''
      }
      ${
        canFriendPolish
          ? `<button type="button" class="appraisal-act-btn is-friend" id="appraisalFriendPolishBtn" data-app-friend-polish="1">
              <strong>求好友帮擦卡</strong>
              <small>8位短口令 · 好友 +15 尘</small>
            </button>`
          : ''
      }
      ${
        canShowSocial
          ? `<button type="button" class="appraisal-act-btn is-showcase${isPinnedShowcase ? ' is-pinned' : ''}" id="appraisalShowcaseBtn" data-app-showcase="1">
              <strong>${isPinnedShowcase ? '已入镇馆展柜' : '陈列至镇馆展柜'}</strong>
              <small>${isPinnedShowcase ? '点击移出 3 卡展柜' : `展柜 ${profile.showcaseCards?.length || 0}/3`}</small>
            </button>`
          : ''
      }
    </section>
    ${polishCodeBoxHtml}
  `;
}

function openAppraisalModal(packId, cardId, copyId = null) {
  if (!isGradingAlchemyEnabled() || !appraisalModal) return;
  appraisalCtx = { packId, cardId, copyId, polishCode: '', showGuide: false };
  const isLiveGallery = appView === 'gallery';
  appraisalModal.classList.toggle('is-gallery-live', isLiveGallery);
  $('#galleryView')?.classList.toggle('is-appraisal-live', isLiveGallery);
  renderAppraisalModal();
  appraisalModal.hidden = false;
  syncAppraisalLiveInset();
}

appraisalModalBody?.addEventListener('click', async (e) => {
  if (!appraisalCtx) return;
  if (e.target.closest('[data-app-close-guide]')) {
    sound.call('click');
    appraisalCtx.showGuide = false;
    syncAppraisalHeaderChrome();
    renderAppraisalModal();
    syncAppraisalLiveInset();
    return;
  }
  const switchBtn = e.target.closest('[data-app-switch-copy]');
  if (switchBtn) {
    sound.call('click');
    const cid = switchBtn.dataset.appSwitchCopy;
    appraisalCtx.copyId = cid;
    appraisalCtx.polishCode = '';
    setPrimaryCardCopy(profile, appraisalCtx.packId, appraisalCtx.cardId, cid);
    persistProfile();
    galleryStudio?.selectCopyById(cid);
    renderAppraisalModal();
    syncAppraisalLiveInset();
    if (!binderModal.hidden) renderBinderGrid();
    return;
  }

  const careBtn = e.target.closest('[data-app-care]');
  if (careBtn && !careBtn.disabled) {
    e.stopPropagation();
    sound.call('click');
    const isMaster = careBtn.dataset.appCare === 'master';
    const pack = getPackById(appraisalCtx.packId);
    const def = pack?.cards?.find((c) => c.id === appraisalCtx.cardId);
    const rec = pack ? getPackState(profile, pack.id).owned?.[appraisalCtx.cardId] : null;
    const copy = rec?.copies?.find((c) => c.i === appraisalCtx.copyId);
    if (!def || !copy) return;
    const prev = previewCardCare(def, copy, { isMaster });
    if (!prev?.canCare) {
      showPullBanner('暂不可养护', prev?.blockedReason || '当前品相无法继续养护', { durationMs: 2400 });
      return;
    }
    const dust = profile.stardust || 0;
    const canAfford = isMaster || dust >= prev.dustCost;
    openInfoBubble(careBtn, {
      title: isMaster ? `老板大师精修 · ${getCardCnName(def)}` : `品相养护 · ${getCardCnName(def)}`,
      badge: isMaster ? '店老板每周免费 1 次' : `消耗 ${prev.dustCost} 星尘 · 余额 ${dust}`,
      body: canAfford
        ? `当前磨损 ${prev.curApp.wearPctStr}（${prev.curApp.gradeShort}），本次预计降至 ${prev.estMinWearStr} ~ ${prev.estMaxWearStr}（最高可达 ${prev.estBestGrade}）。确认开始养护吗？`
        : `品相养护需消耗 ${prev.dustCost} 星尘，当前星尘不足（差 ${prev.dustCost - dust}）。`,
      cancelLabel: '取消',
      actionLabel: canAfford ? (isMaster ? '确认大师精修' : `消耗 ${prev.dustCost} 星尘养护`) : '星尘不足',
      actionTone: 'primary',
      actionDisabled: !canAfford,
      onAction: () => {
        const skLv = getShopkeeperAffinityInfo(profile)?.level || 1;
        const res = executeCardCare(profile, appraisalCtx.packId, appraisalCtx.cardId, appraisalCtx.copyId, {
          useMasterCare: isMaster,
          shopkeeperLv: skLv,
        });
        if (!res.ok) {
          sound.call('boing');
          showPullBanner('养护未完成', res.reason, { durationMs: 2600 });
          return;
        }
        sound.call(res.afterApp.isTopTier ? 'gradeSssChime' : 'cardFlip', 'secret', 2);
        appraisalCtx.copyId = res.copy?.i || appraisalCtx.copyId;
        persistProfile({ immediate: true });
        updateHud();
        galleryStudio?.selectCopyById(appraisalCtx.copyId);
        renderAppraisalModal();
        if (!binderModal.hidden) renderBinderGrid();
        showPullBanner(
          isMaster ? '大师精修完成' : '品相养护完成',
          `${getCardCnName(res.def)} 磨损 ${res.beforeApp.wearPctStr} → ${res.afterApp.wearPctStr}（${res.afterApp.gradeShort} ${res.afterApp.gradeTitle}）`,
          { durationMs: 3200, tier: res.afterApp.isBlackGold ? 'live' : 'ultra' }
        );
        if (res.unlockedAchievements?.length > 0) {
          setTimeout(() => announceNewAchievements(res.unlockedAchievements), 700);
        }
      },
    });
    return;
  }

  const posterBtn = e.target.closest('[data-app-poster]');
  if (posterBtn) {
    sound.call('click');
    const pack = getPackById(appraisalCtx.packId);
    const def = pack?.cards?.find((c) => c.id === appraisalCtx.cardId);
    const rec = pack ? getPackState(profile, pack.id).owned?.[appraisalCtx.cardId] : null;
    const copy = rec?.copies?.find((c) => c.i === appraisalCtx.copyId);
    if (!pack || !def || !copy) return;
    posterBtn.disabled = true;
    try {
      const user = cloudSync.getUser();
      const rankInfo = getCollectorRankInfo(profile);
      const dataUrl = await renderSlabPosterDataUrl({
        pack,
        def,
        copy,
        collectorName: user?.displayName || rankInfo.current.title || '星光藏家',
      });
      if (!dataUrl) {
        showPullBanner('生成失败', '暂无法生成鉴卡海报，请稍后再试', { durationMs: 2400 });
        return;
      }
      lastPosterDataUrl = dataUrl;
      lastPosterFilename = `PRISM-${getCardCnName(def)}-${evaluateCardAppraisal(def, copy).gradeShort}.png`;
      if (posterPreviewImg) posterPreviewImg.src = dataUrl;
      if (posterModal) posterModal.hidden = false;
    } finally {
      posterBtn.disabled = false;
    }
    return;
  }

  const friendPolishBtn = e.target.closest('[data-app-friend-polish]');
  if (friendPolishBtn) {
    sound.call('click');
    const pack = getPackById(appraisalCtx.packId);
    const def = pack?.cards?.find((c) => c.id === appraisalCtx.cardId);
    const rec = pack ? getPackState(profile, pack.id).owned?.[appraisalCtx.cardId] : null;
    const copy = rec?.copies?.find((c) => c.i === appraisalCtx.copyId) || rec?.copies?.[0];
    if (!def || !copy) return;
    friendPolishBtn.disabled = true;
    try {
      const res = await cloudSync.createPolishRequest(
        {
          packId: appraisalCtx.packId,
          cardId: appraisalCtx.cardId,
          cardCnName: getCardCnName(def),
          copyId: copy.i || appraisalCtx.copyId,
          wearBps: copy.w,
        },
        profile
      );
      if (res?.code) {
        appraisalCtx.polishCode = res.code;
        renderAppraisalModal();
        navigator.clipboard?.writeText?.(res.code).catch(() => {});
        showPullBanner(
          '擦卡口令已生成',
          `口令 ${res.code} 已复制！发给好友在「藏友展馆」输入即可帮你擦卡`,
          { durationMs: 3600, tier: 'ultra' }
        );
      }
    } catch (err) {
      if (err?.requireLogin) {
        closeAppraisalModal();
        openAuthModal();
      } else {
        showPullBanner('暂不可发起', err?.message || '发起擦卡求助失败', { durationMs: 2800 });
      }
    } finally {
      friendPolishBtn.disabled = false;
    }
    return;
  }

  const copyCodeBtn = e.target.closest('[data-app-copy-code]');
  if (copyCodeBtn) {
    const code = copyCodeBtn.dataset.appCopyCode || '';
    sound.call('click');
    navigator.clipboard?.writeText?.(code).catch(() => {});
    showPullBanner('已复制口令', `口令 ${code} 已复制，发给好友帮你擦卡吧！`, { durationMs: 2200, tier: 'ultra' });
    return;
  }

  const showcaseBtn = e.target.closest('[data-app-showcase]');
  if (showcaseBtn) {
    sound.call('click');
    const res = toggleShowcaseCard(profile, appraisalCtx.packId, appraisalCtx.cardId, appraisalCtx.copyId);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('镇馆展柜已满', res.reason, { durationMs: 2600 });
      return;
    }
    persistProfile({ immediate: true });
    renderAppraisalModal();
    showPullBanner(
      res.pinned ? '已陈列至镇馆展柜' : '已移出镇馆展柜',
      res.pinned ? '其他藏友可在「藏友展馆」欣赏并为你沾欧气！' : '可随时在「我的展柜」重新挑选展品',
      { durationMs: 2600, tier: res.pinned ? 'ultra' : 'info' }
    );
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 700);
    }
  }
});

/* ---------- 社交展馆控制器（#socialModal） ---------- */
const socialHub = createSocialHubController({
  modalEl: socialModal,
  bodyEl: socialModalBody,
  tabsEl: socialTabs,
  getProfile: () => profile,
  getUser: () => cloudSync.getUser(),
  cloudSync,
  onToggleShowcase: (packId, cardId, copyId) => {
    sound.call('click');
    const res = toggleShowcaseCard(profile, packId, cardId, copyId);
    if (!res.ok) {
      sound.call('boing');
      showPullBanner('镇馆展柜已满', res.reason, { durationMs: 2400 });
      return res;
    }
    persistProfile({ immediate: true });
    updateHud();
    if (res.unlockedAchievements?.length > 0) {
      setTimeout(() => announceNewAchievements(res.unlockedAchievements), 700);
    }
    return res;
  },
  onProfileSynced: (nextProfileData) => {
    profile = normalizeProfile(nextProfileData);
    saveLocalProfile(cloudSync.getUser()?.id || null, profile);
    syncGradingFeatureGates();
    updateHud();
  },
  onOpenGalleryCard: async (packId, cardId, copyId) => {
    if (packId && packId !== activePack.id && isPackAllowed(packId)) {
      await switchActivePack(packId);
    }
    galleryReturnContext = null;
    setAppView('gallery', cardId, copyId || null);
  },
  onRequireLogin: () => {
    openAuthModal();
  },
  onNotify: (title, body, tier = 'ultra') => {
    showPullBanner(title, body, { durationMs: 3000, tier });
  },
});

function openSocialHubModal(tab = 'mine') {
  if (!isSocialHubActive()) return;
  sound.call('click');
  pushModalReturnContext();
  closeAllModals({ clearStack: false });
  socialHub.open(tab);
  syncMobileBottomNav();
}

topSocialBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  openSocialHubModal('mine');
});
mpSocialBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  openSocialHubModal('mine');
});
closeSocialModalBtn?.addEventListener('click', () => {
  sound.call('click');
  closeSubModal(socialModal);
});
socialModalBackdrop?.addEventListener('click', () => {
  closeSubModal(socialModal);
});
refreshSocialBtn?.addEventListener('click', () => {
  sound.call('click');
  socialHub.refresh();
});

packA11yBtn.addEventListener('click', (e) => {
  if (stageState !== 'idle' && stageState !== 'enter') return;
  if (isShopClosedToday(profile)) {
    nudgeShopClosedFeedback();
    return;
  }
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
    if (isShopClosedToday(profile)) {
      nudgeShopClosedFeedback();
      return;
    }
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
    if (isShopClosedToday(profile)) {
      nudgeShopClosedFeedback();
      return;
    }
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
      } else if (zoomedCard) {
        sound.call('click');
        zoomedCard = null;
        syncSingleStageHud();
      } else if (
        cards.length > 0 &&
        cards.every((c) => c.revealed && c.phase === 'fanned') &&
        e.clientY >= vh * 0.48
      ) {
        returnToNextPack();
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
window.visualViewport?.addEventListener('resize', () => {
  if (!window.innerWidth || !window.innerHeight) return;
  measureStage();
});
window.addEventListener('orientationchange', () => {
  setTimeout(measureStage, 180);
  setTimeout(measureStage, 520);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && featureGuide.isOpen()) {
    featureGuide.dismissAll();
    return;
  }
  if (e.key === 'Escape' && soundStageView && !soundStageView.hidden) {
    closeSoundStageView();
    return;
  }
  if (e.key === 'Escape' && infoPopoverLayer && !infoPopoverLayer.hidden) {
    closeInfoBubble();
    return;
  }
  if (e.key === 'Escape' && audioMixerPopover && !audioMixerPopover.hidden) {
    closeAudioMixer();
    return;
  }
  if (e.key === 'Escape' && posterModal && !posterModal.hidden) {
    closePosterModal();
    return;
  }
  if (e.key === 'Escape' && appraisalModal && !appraisalModal.hidden) {
    closeAppraisalModal();
    return;
  }
  if (e.key === 'Escape' && socialModal && !socialModal.hidden) {
    closeSubModal(socialModal);
    return;
  }
  if (e.key === 'Escape' && !codexModal.hidden) {
    closeSubModal(codexModal);
    return;
  }
  if (e.key === 'Escape' && shopkeeperModal && !shopkeeperModal.hidden) {
    closeSubModal(shopkeeperModal);
    return;
  }
  if (e.key === 'Escape' && mailModal && !mailModal.hidden) {
    closeSubModal(mailModal);
    return;
  }
  if (e.key === 'Escape' && redeemModal && !redeemModal.hidden) {
    closeSubModal(redeemModal);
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

    sound.call('setRip', dp > 0 ? Math.pow(dp / Math.max(dt, 0.004) / 4, 0.6) : 0, activeIp.id);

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
        const ipSparkColors = IP_BURST_PALETTES[activeIp.id]?.sparks || ['#ffffff', '#dce8ff', '#ffd454', '#00f5d4', '#ff66dc'];
        vfxRenderer.emitScreenSparks(sx, sy, {
          count: emitCount,
          colors: ipSparkColors,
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

      const escCurve = !c.revealed && c.chargeState?.active
        ? sampleEscalationCurve(c.chargeState, clockSec)
        : null;
      if (c.releaseState && !sampleReleaseTail(c.releaseState, clockSec)) {
        c.releaseState = null;
      }
      const chargeLiftZ = escCurve ? 88 * escCurve.liftNorm * motionScale : 0;
      const chargeScaleMul = escCurve ? 1 + 0.072 * escCurve.liftNorm * motionScale : 1;
      const suspenseTremor =
        escCurve && motionScale
          ? Math.sin(clockSec * 46 + c.idx) * escCurve.tremorAmp * 1.25
          : 0;
      const windupRy = escCurve && motionScale ? -10 * escCurve.climaxWindow : 0;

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
          p.ry.to =
            (isTop && active ? (c.hx - 0.5) * 24 * tiltSign : isTop ? Math.sin(idleWave) * 5 * motionScale : 0) +
            (isTop ? windupRy : 0);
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
          p.ry.to = (active ? (c.hx - 0.5) * 26 * tiltSign : Math.sin(idleWave) * 5 * motionScale) + windupRy;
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
          p.ry.to = (active ? (c.hx - 0.5) * 36 * tiltSign : Math.sin(idleWave) * 8 * motionScale) + windupRy;
        }
      }
    }

    const isFree = c.phase === 'fanned' || c.phase === 'orbit';
    const rx = isFree ? p.rx.x - clamp(p.y.v * 0.006, -8, 8) : packPose.rx.x;
    const tiltRy = isFree ? p.ry.x + clamp(p.x.v * 0.008, -12, 12) : packPose.ry.x;

    if (isFree) {
      c.elevated =
        zoomedCard === c ||
        (!zoomedCard && (c.hovered || c.chargeState?.active || c.releaseState || (c.elevated && p.z.x > c.fan.z + 30)));
    }

    const renderPressProg = c.pressState?.active
      ? clamp((clockSec - c.pressState.downAt) / PRESS_SINK_SEC, 0, 1)
      : 0;

    const inMobileGridView = isMobileStackLayout() && singleMobilePhase === 'grid';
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
      releaseState: c.releaseState || null,
      pressProgress: renderPressProg,
      compactShadow: inMobileGridView && zoomedCard !== c,
    });
  }

  if (cards.length) {
    const inMobileGridSort = isMobileStackLayout() && singleMobilePhase === 'grid';
    const sorted = [...cards].sort((a, b) => {
      if (inMobileGridSort && zoomedCard !== a && zoomedCard !== b && !a.elevated && !b.elevated) {
        return getMobileOrderIdx(a) - getMobileOrderIdx(b);
      }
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
    if (openedByKeyboard) (flipAllBtn.hidden ? spreadStockChip || packA11yBtn : flipAllBtn)?.focus?.();
  }

  // 翻卡阶段收集正在连续蓄力跃迁或释放尾光的单卡，驱动与卡背/音频同源同相位的丝滑光场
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
        escalatingCards.push({
          sx,
          sy,
          w: screenW,
          chargeState: c.chargeState,
        });
        continue;
      }
      if (c.releaseState) {
        escalatingCards.push({
          sx,
          sy,
          w: screenW,
          releaseState: c.releaseState,
        });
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

  // 1.5 从 prism-admin 后端拉取严格卡包白名单、动态卡池、稀有度/保底、签语、道具与未读邮件汇总（纯静态模式自动静默降级）
  const desiredPackAtBoot = nfcEntryInfo.packParam || profile.activePackId;
  await syncRemoteBootstrapConfig({ announceMail: false, preferredPackId: desiredPackAtBoot });

  const visiblePacksAtBoot = getAllPacks();
  activePack =
    visiblePacksAtBoot.length > 0 && isPackAllowed(desiredPackAtBoot)
      ? getPackById(desiredPackAtBoot)
      : getPackById(visiblePacksAtBoot[0]?.id || desiredPackAtBoot);
  activeIp = getIpForPack(activePack.id);
  profile.activePackId = activePack.id;

  // 2. 结算今日签到、自动补给（无上限累积）与每日首次 NFC 碰一碰随机好礼
  const dailyEvents = settleDailyAndNfc(profile, { isNfc: nfcEntryInfo.isNfc });
  syncGradingFeatureGates();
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
      resetCompanionWhisperGreeting();
      persistProfile();
      updateHud();
      if (res.isFavorite) {
        showPullBanner('COMPANION BOUND · 本命缔结', `已将【${getCardCnName(def)}】设为你的本命守护卡`, {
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
      const cnName = getCardCnName(def);
      openInfoBubble(anchorBtn, {
        title: `解锁【${vObj.label}】`,
        badge: `消耗 ${cost} 星尘 · 余额 ${dust}`,
        body: canAfford
          ? `是否花费 ${cost} 星尘，为「${cnName}」永久解锁【${vObj.label}】？`
          : `解锁「${cnName}」的【${vObj.label}】需 ${cost} 星尘，当前星尘不足（差 ${cost - dust}）。`,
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
            `已为【${cnName}】永久解锁【${res.variant.label}】！`,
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
        `已为【${getCardCnName(def)}】永久点亮【${res.variant.label}】光学闪膜！`,
        { durationMs: 3200, tier: 'secret' }
      );
      if (res.unlockedAchievements?.length > 0) {
        setTimeout(() => announceNewAchievements(res.unlockedAchievements), 1000);
      }
      return true;
    },
    onOpenAppraisal: (def, activeCopy) => {
      openAppraisalModal(activePack.id, def.id, activeCopy?.i || null);
    },
    onPlayCardVoice: (def) => {
      voice.playCardVoice(def);
    },
    onActiveCardChange: (def, activeCopy) => {
      voice.stop();
      lastGalleryVoicePayload = null;
      if (galleryVoiceSubtitle) {
        galleryVoiceSubtitle.hidden = true;
        galleryVoiceSubtitle.classList.remove('is-playing');
      }
      galleryVoiceBtnEl?.classList.remove('is-playing');
      if (appraisalModal && !appraisalModal.hidden && appView === 'gallery' && def) {
        appraisalCtx = {
          packId: activePack.id,
          cardId: def.id,
          copyId: activeCopy?.i || null,
          polishCode: '',
          showGuide: Boolean(appraisalCtx?.showGuide),
        };
        renderAppraisalModal();
        syncAppraisalLiveInset();
      }
    },
    onBackToBinder: () => {
      voice.stop();
      closeAppraisalModal();
      closePosterModal();
      const target = galleryReturnContext;
      galleryReturnContext = null;
      if (multiStage.isActive()) {
        finalizePendingMultiPull({ silent: true });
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
      closeAppraisalModal();
      closePosterModal();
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

  syncGradingFeatureGates();

  let savedLight = 'dark';
  try {
    savedLight = localStorage.getItem(LIGHT_STORAGE_KEY) === 'day' ? 'day' : 'dark';
  } catch {}
  applyStudioLight(savedLight, true);

  measureStage();
  if (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    window.navigator?.standalone
  ) {
    // iOS 独立 PWA 首次竖屏冷启动后 0.4~0.9s 会补全视口高度，补测确保 WebGL 舞台铺满到底边无黑条
    setTimeout(measureStage, 450);
    setTimeout(measureStage, 1050);
  }
  warmupCardShaders(activePack);
  bgm.setIpTheme(activeIp.id);
  enterFreshPack();
  prefetchIdleThumbs(activePack.cards);

  // 页面意外关闭/刷新时静默补录已撕开但尚未翻完的卡牌与保底，确保绝不吞包丢卡
  const flushPendingPacksOnExit = () => {
    finalizePendingSinglePack({ silent: true });
    finalizePendingMultiPull({ silent: true });
  };
  window.addEventListener('pagehide', flushPendingPacksOnExit);
  window.addEventListener('beforeunload', flushPendingPacksOnExit);

  // 若玩家通过实体礼盒二维码（?redeem=CODE）直达，优先拉起礼盒核销弹窗
  const openedPendingRedeem = redeemController.consumePendingIfAny({ promptLoginIfGuest: true });

  // 弹出每日 NFC 首次触碰奖励、首次赠礼纪念信笺或补给横幅
  pendingGiftLetterAfterNfc = Boolean(dailyEvents.shouldOpenGiftLetter);
  if (openedPendingRedeem) {
    pendingGiftLetterAfterNfc = false;
  } else if (dailyEvents.nfcReward) {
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

  // 新手首登（welcomeAdded > 0）只展示 1 条简洁欢迎补给，不叠加店老板问候和邮件弹窗造成开局轰炸；红点保持静默提示
  const isFirstDayWelcome = Boolean(dailyEvents.welcomeAdded > 0 || (profile.stats?.packsOpened || 0) === 0);
  if (!openedPendingRedeem && !dailyEvents.nfcReward && !dailyEvents.shouldOpenGiftLetter && !isFirstDayWelcome) {
    // 严格沿用卡包盒 3 天解锁门槛：第 3 天初解锁触发见面礼 +1 补充包，日常触发多维动态问候/打烊提示
    setTimeout(() => {
      if (appView !== 'pack' || isAnyModalOpen() || multiStage.isActive()) return;
      const specialShown = announceRemoteShopkeeperSpecialIfNeeded(restored.user?.id);
      if (!specialShown) {
        const arrivalDlg = evaluateShopkeeperArrival(profile, {
          missedDays: dailyEvents.missedDays || 0,
          activePack,
          packState: getActivePackState(),
        });
        if (arrivalDlg) {
          showShopkeeperDialog(arrivalDlg);
        }
      }
      syncShopClosedUi();
      mailInbox.announceSummaryIfNeeded(restored.user?.id);
    }, 950);
  } else {
    syncShopClosedUi();
    mailInbox.syncBadges();
  }

  lastFrameMs = performance.now();
  app.ticker.add(tick);
}

bootstrap().catch((err) => {
  console.error('Failed to initialize PRISM PixiJS stage:', err);
  gestureHint.textContent = 'WebGL 舞台初始化失败，请检查浏览器硬件加速设置。';
});
