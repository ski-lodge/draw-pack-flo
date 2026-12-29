/**
 * 多包实景抽卡舞台控制器（100% 复用原生 PixiJS WebGL FoilPackRenderer 与 Card3DView）
 * - 阶段 1（staging）：在 WebGL 舞台上直接生成 2~5 个与单包完全一致的 3D 镀铝复合膜卡包（FoilPackRenderer），
 *   具备同款全息高光、3D 随动倾斜、欧皇金光、弹性逐包入场动画以及支持直接横划同步撕开全部卡包。
 * - 阶段 2（bursting → reveal）：同步 WebGL 爆包后，所有等级 I（COMMON）与等级 II（RARE）卡片
 *   从对应卡包位置沿弧线自动飞入旁侧典藏卡池（#stageCardPool）；其余高阶卡（Tier III HOLO 及以上）
 *   以原生 WebGL Card3DView 实景 3D 叠放在主舞台中央，完整保留原版动态卡背流光、悬念颤动、
 *   3D 翻牌全息着色器、LIVE 动态图、延迟浮现卡名、左上角点亮徽章与重复卡星尘上浮渐隐。
 * - 阶段 3（interactive stack）：翻开顶层卡后，可点击「下一张」/轻点卡面，或直接按住 3D 卡面拖向旁侧卡池
 *   （3D 随动倾侧 + 传送口磁吸防遮挡 + 高层级弧线飞入卡池弹跳落位）。
 */

import { Container } from 'pixi.js';
import { getCardCnName, RARITY_META } from '../cards-config.js';
import { isGradingAlchemyEnabled } from '../config/game-config.js';
import { getCardVoiceEntry } from '../config/voice-lines.js';
import {
  clamp,
  createSpringGroup,
  DEG2RAD,
  generateTearLineData,
  PERSPECTIVE,
  rand,
  SpringValue,
  stageToScreen,
  steerRemainingTear,
} from '../physics.js';
import { CARD_ASPECT, Card3DView } from '../render/card-renderer.js';
import {
  cancelCardChoreography,
  PRESS_SINK_SEC,
  runCardFlipChoreography,
  sampleEscalationCurve,
  sampleReleaseTail,
} from '../game/reveal-choreography.js';
import { FoilPackRenderer, PACK_ASPECT } from '../render/stage-pack.js';
import { getRarityCrestSvg, getFoilCraftSvg } from './icons.js';

function isMobileViewport(vw = window.innerWidth) {
  return vw <= 860;
}

export function createMultiStageController({
  layerEl,
  rackEl,
  arenaEl,
  poolEl,
  flightEl,
  sound,
  voice,
  isCoarsePointer = false,
  prefersReducedMotion = false,
  getActiveIp = () => ({ id: 'frieren', name: '芙莉莲', accent: '#34d399' }),
  getActivePack = () => ({ id: 'frieren-s01', name: 'S01', code: 'S01', brand: null, coverThumb: '' }),
  getCoverEmblem = () => null,
  getTicketCount = () => 0,
  onBurstStaged = null,
  onCancelStaged = null,
  onFlipStackCard = null,
  onAllCollected = null,
  onInspectCard = null,
  onPullFiveAgain = null,
  onExitToSingle = null,
} = {}) {
  let phase = 'idle'; // 'idle' | 'staging' | 'bursting' | 'reveal' | 'complete'
  let stagedPlan = null;
  let session = null;
  let stackCursor = 0;
  let isAdvancing = false;
  let isQuickCascading = false;
  let collectedCards = [];
  let hiddenForGallery = false;

  // PixiJS WebGL 绑定对象
  let multiPacksRoot = null;
  let mpAuraLayer = null;
  let mpBackLayer = null;
  let mpFrontLayer = null;
  let cardsContainer = null;
  let vfxRenderer = null;
  let backdropRenderer = null;

  // 舞台尺寸快照
  let vw = Math.max(320, window.innerWidth);
  let vh = Math.max(320, window.innerHeight);
  let packWidth = 265;
  let packHeight = 420;
  let baseCardWidth = 212;
  let lastClockSec = 0;

  // WebGL 多包实例数组
  let multiPacks = [];
  let multiPackDims = { mPackW: 160, mPackH: 254, slots: [] };
  let multiTearDrag = null;
  let multiTearDone = false;

  // WebGL 叠放 3D 卡牌窗口（最多同屏维持顶层 5 张原生 Card3DView）
  const VISIBLE_STACK_DEPTH = 5;
  let stackViews = new Map(); // uid -> stackCardObj
  let stackDrag = null;

  const activeTimers = new Set();
  const activeRafs = new Set();

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, ms);
    activeTimers.add(id);
    return id;
  }

  function clearAllTimers() {
    for (const id of activeTimers) clearTimeout(id);
    activeTimers.clear();
    for (const id of activeRafs) cancelAnimationFrame(id);
    activeRafs.clear();
    if (flightEl) flightEl.innerHTML = '';
    isAdvancing = false;
    isQuickCascading = false;
  }

  function attachPixi({ multiPacksLayer, cardsLayer, vfx, backdrop }) {
    multiPacksRoot = multiPacksLayer;
    cardsContainer = cardsLayer;
    vfxRenderer = vfx;
    backdropRenderer = backdrop;
    if (multiPacksRoot && !mpAuraLayer) {
      mpAuraLayer = new Container();
      mpBackLayer = new Container();
      mpFrontLayer = new Container();
      multiPacksRoot.addChild(mpAuraLayer, mpBackLayer, mpFrontLayer);
    }
  }

  function destroyMultiPacks() {
    for (const p of multiPacks) {
      try {
        p.renderer.destroy();
      } catch {}
    }
    multiPacks = [];
    mpAuraLayer?.removeChildren();
    mpBackLayer?.removeChildren();
    mpFrontLayer?.removeChildren();
    multiTearDrag = null;
    multiTearDone = false;
  }

  function destroyStackViews() {
    for (const obj of stackViews.values()) {
      try {
        cancelCardChoreography(obj);
        obj.view.destroy();
      } catch {}
    }
    stackViews.clear();
    if (phase === 'reveal' || phase === 'complete' || phase === 'bursting') {
      cardsContainer?.removeChildren();
    }
    stackDrag = null;
    vfxRenderer?.clearCardMist?.();
  }

  function isActive() {
    return phase !== 'idle';
  }

  function getPhase() {
    return phase;
  }

  function setHiddenForView(shouldHide) {
    hiddenForGallery = Boolean(shouldHide);
    if (multiPacksRoot) multiPacksRoot.visible = !hiddenForGallery && (phase === 'staging' || phase === 'bursting');
    if (!layerEl) return;
    if (phase === 'idle') {
      layerEl.hidden = true;
      return;
    }
    layerEl.hidden = hiddenForGallery;
  }

  function reset() {
    clearAllTimers();
    destroyMultiPacks();
    destroyStackViews();
    voice?.stop?.();
    phase = 'idle';
    stagedPlan = null;
    session = null;
    stackCursor = 0;
    collectedCards = [];
    if (rackEl) {
      rackEl.hidden = true;
      rackEl.innerHTML = '';
    }
    if (arenaEl) {
      arenaEl.hidden = true;
      arenaEl.innerHTML = '';
    }
    if (poolEl) {
      poolEl.hidden = true;
      poolEl.innerHTML = '';
      poolEl.classList.remove('is-drop-target', 'is-drop-ready', 'is-entering', 'is-receiving');
    }
    if (layerEl) {
      layerEl.hidden = true;
      layerEl.dataset.phase = 'idle';
    }
  }

  /* ---------- 响应式几何布局计算（保证 1280×800 与 390×844 全视口零裁切） ---------- */
  function computeMultiPackLayout(count) {
    const isMob = isMobileViewport(vw);
    const mid = (count - 1) / 2;
    let mPackW, mPackH, stepX, baseY, rotPerUnit, arcYPerUnit;

    if (isMob) {
      // 390px 宽时 safeSpan = 354px，5 包严格落在 [18px, 372px] 安全区，左右均留足旋转余量
      const safeSpan = vw - 36;
      const wRatio = count <= 2 ? 0.44 : count === 3 ? 0.34 : count === 4 ? 0.28 : 0.252;
      mPackW = clamp(safeSpan * wRatio, 74, 154);
      mPackH = Math.min(mPackW / PACK_ASPECT, vh * 0.34);
      mPackW = mPackH * PACK_ASPECT;
      const maxCenterSpan = Math.max(0, safeSpan - mPackW * 1.14);
      stepX = count > 1 ? Math.min(mPackW * 0.96, maxCenterSpan / (count - 1)) : 0;
      baseY = -12;
      rotPerUnit = count <= 2 ? 4.2 : 2.9;
      arcYPerUnit = count <= 2 ? 5 : 4.2;
    } else {
      const safeSpan = Math.min(vw - 140, 1020);
      const maxH = count <= 2 ? 365 : count === 3 ? 342 : count === 4 ? 308 : 284;
      mPackH = Math.min(maxH, vh * (count <= 3 ? 0.46 : 0.39));
      mPackW = mPackH * PACK_ASPECT;
      const desiredStep = mPackW * (count <= 3 ? 1.12 : 0.98);
      const maxStep = count > 1 ? Math.max(mPackW * 0.65, (safeSpan - mPackW * 1.14) / (count - 1)) : 0;
      stepX = Math.min(desiredStep, maxStep);
      baseY = -16;
      rotPerUnit = count <= 2 ? 4.6 : 3.2;
      arcYPerUnit = count <= 2 ? 6 : 5.2;
    }

    const slots = [];
    for (let i = 0; i < count; i++) {
      const offset = i - mid;
      const dist = Math.abs(offset);
      slots.push({
        x: offset * stepX,
        y: baseY + dist * dist * arcYPerUnit,
        z: (mid - dist) * 22,
        rz: offset * rotPerUnit,
      });
    }
    return { mPackW, mPackH, slots };
  }

  function computeStackMetrics() {
    const isMob = isMobileViewport(vw);
    const persp = PERSPECTIVE / (PERSPECTIVE - 64);
    if (isMob) {
      // 沉浸态下顶/底全局栏已隐藏：顶部超薄卡池 84px + 进度胶囊 34px = 122px，底部字幕与双钮 ~112px
      const topSafe = 126;
      const botSafe = 114;
      const availH = Math.max(220, vh - topSafe - botSafe);
      const targetW = Math.min(vw * 0.64, availH * 0.90 * CARD_ASPECT, 276);
      const targetH = targetW / CARD_ASPECT;
      const scale = clamp(targetW / (Math.max(80, baseCardWidth) * persp), 0.72, 1.45);
      const targetScreenY = topSafe + availH * 0.48;
      const centerY = (targetScreenY - vh * 0.4) / persp - vh * 0.1;
      return {
        centerX: 0,
        centerY,
        scale,
        cardScreenW: targetW,
        cardScreenH: targetH,
      };
    }
    // 桌面端：右侧卡池占 ~284px，舞台视觉中心左移 ~134px；为顶部横幅与底部字幕/按钮留出充足净空
    const availH = Math.max(300, vh - 300);
    const targetH = clamp(availH * 0.74, 268, 360);
    const targetW = targetH * CARD_ASPECT;
    const scale = clamp(targetW / (Math.max(80, baseCardWidth) * persp), 0.80, 1.24);
    return {
      centerX: -134,
      centerY: -22,
      scale,
      cardScreenW: targetW,
      cardScreenH: targetH,
    };
  }

  function resize(nextVw, nextVh, nextPackW, nextPackH, nextBaseCardW) {
    vw = Math.max(320, nextVw);
    vh = Math.max(320, nextVh);
    packWidth = nextPackW;
    packHeight = nextPackH;
    baseCardWidth = nextBaseCardW;

    if (multiPacks.length > 0) {
      multiPackDims = computeMultiPackLayout(multiPacks.length);
      multiPacks.forEach((p, idx) => {
        const slot = multiPackDims.slots[idx];
        p.slot = slot;
        p.renderer.resize(vw, vh, multiPackDims.mPackW, multiPackDims.mPackH);
        if (phase === 'staging' && p.entered) {
          p.pose.x.x = p.pose.x.to = slot.x;
          p.pose.y.x = p.pose.y.to = slot.y;
          p.pose.rz.x = p.pose.rz.to = slot.rz;
        }
      });
    }

    for (const obj of stackViews.values()) {
      obj.view.resize(vw, vh, baseCardWidth);
    }
  }

  /* ---------- 阶段 1：WebGL 实景排布 K 个原版 3D 镀铝复合膜卡包 ---------- */
  function stagePacks(plan) {
    clearAllTimers();
    destroyMultiPacks();
    destroyStackViews();
    voice?.stop?.();

    stagedPlan = plan;
    session = null;
    stackCursor = 0;
    collectedCards = [];
    phase = 'staging';

    if (arenaEl) {
      arenaEl.hidden = true;
      arenaEl.innerHTML = '';
    }
    if (poolEl) {
      poolEl.hidden = true;
      poolEl.innerHTML = '';
      poolEl.classList.remove('is-drop-target', 'is-drop-ready', 'is-entering', 'is-receiving');
    }

    const packDef = getActivePack();
    const emblemImg = getCoverEmblem();
    const count = plan.packSpecs.length;
    multiPackDims = computeMultiPackLayout(count);

    // 按景深从两侧向中间排序加入容器，确保扇形重叠时居中包自然位于前层
    const orderByDepth = Array.from({ length: count }, (_, idx) => idx).sort(
      (a, b) => multiPackDims.slots[a].z - multiPackDims.slots[b].z
    );

    const created = new Array(count);
    for (let idx = 0; idx < count; idx++) {
      const spec = plan.packSpecs[idx];
      const slot = multiPackDims.slots[idx];
      const renderer = new FoilPackRenderer(isCoarsePointer);
      renderer.applyTheme(spec.theme, Boolean(spec.isGod), emblemImg, packDef.brand);
      renderer.resize(vw, vh, multiPackDims.mPackW, multiPackDims.mPackH);
      renderer.resetTearVisuals();
      renderer.setGodAura(Boolean(spec.isGod));

      const tearData = generateTearLineData();
      const pose = createSpringGroup(
        {
          x: prefersReducedMotion ? slot.x : vw * 0.62 + idx * 85,
          y: prefersReducedMotion ? slot.y : -65 - idx * 14,
          rx: 0,
          ry: prefersReducedMotion ? 0 : -190,
          rz: prefersReducedMotion ? slot.rz : 18,
        },
        0.64,
        0.26
      );
      if (prefersReducedMotion) {
        pose.x.x = pose.x.to = slot.x;
        pose.y.x = pose.y.to = slot.y;
        pose.rz.x = pose.rz.to = slot.rz;
      }

      created[idx] = {
        idx,
        spec,
        slot,
        renderer,
        pose,
        squeeze: new SpringValue(0, 0.25, 0.5),
        tearVertices: tearData.vertices,
        curlTightness: tearData.curlTightness,
        tearState: {
          p: new SpringValue(0, 0.14, 0.8),
          prevP: 0,
          dir: 1,
          zAngle: new SpringValue(0, 0.24, 0.45),
          xAngle: new SpringValue(0, 0.24, 0.45),
        },
        stripFlight: null,
        packFall: null,
        entered: prefersReducedMotion,
        bursted: false,
      };
    }

    multiPacks = created;
    if (multiPacksRoot && mpAuraLayer && mpBackLayer && mpFrontLayer) {
      for (const idx of orderByDepth) {
        const p = multiPacks[idx];
        mpAuraLayer.addChild(p.renderer.auraContainer);
        mpBackLayer.addChild(p.renderer.backContainer);
        mpFrontLayer.addChild(p.renderer.frontContainer);
      }
      multiPacksRoot.visible = !hiddenForGallery;
    }

    // 逐包弹性入场
    if (!prefersReducedMotion) {
      sound.call('packArrive');
      multiPacks.forEach((p, idx) => {
        scheduleTimer(() => {
          if (phase !== 'staging') return;
          p.entered = true;
          p.pose.x.to = p.slot.x;
          p.pose.y.to = p.slot.y;
          p.pose.ry.to = 0;
          p.pose.rz.to = p.slot.rz;
          if (idx > 0) sound.call('grab');
        }, idx * 80);
      });
    }

    // 仅渲染轻量悬浮标题与底部按钮（中间区域完全透明透传给真实 WebGL 3D 卡包！）
    rackEl.innerHTML = `
      <div class="mp-rack-header">
        <span class="mp-rack-kicker">${plan.mode === 'box' ? 'CARD BOX MULTI-OPEN' : 'PRISM 5-PACK BURST'}</span>
        <strong class="mp-rack-title">${plan.title}</strong>
        <p class="mp-rack-sub">已在抽卡台陈列 <b>${count}</b> 个原版 3D 铝箔卡包 · 直接横划撕开或点击下方一次连拆</p>
      </div>
      <div class="mp-rack-actions">
        <button type="button" class="dock-btn secondary icon-back-pill" id="multiCancelStageBtn" aria-label="返回" title="返回">
          <svg class="v-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5M7.5 10h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button type="button" class="dock-btn primary mp-tear-all-btn" id="multiTearAllBtn">
          <span>✦ 一次撕开全部 ${count} 包</span>
        </button>
      </div>
    `;
    rackEl.hidden = false;
    layerEl.dataset.phase = 'staging';
    layerEl.hidden = hiddenForGallery;
  }

  function autoCompleteMultiTear(dir = 1) {
    if (phase !== 'staging' || multiTearDone) return;
    multiTearDone = true;
    const tearBtn = rackEl?.querySelector('#multiTearAllBtn');
    if (tearBtn) tearBtn.disabled = true;

    for (const p of multiPacks) {
      p.entered = true;
      p.pose.x.to = p.slot.x;
      p.pose.y.to = p.slot.y;
      p.pose.rz.to = p.slot.rz;
      if (!p.tearState.p.to) p.tearState.dir = dir;
      p.tearState.p.configure(prefersReducedMotion ? 0.04 : 0.24);
      p.tearState.p.to = 1;
      p.tearState.zAngle.to = rand(14, 28);
      p.tearState.xAngle.to = -rand(20, 40);
    }
    sound.call('ouch');
    sound.call('setRip', 0.72);
  }

  function triggerStagedBurst() {
    if (phase !== 'staging' || !stagedPlan) return;
    autoCompleteMultiTear(Math.random() < 0.5 ? -1 : 1);
  }

  function executeBurstTransition() {
    if (phase !== 'staging' || !stagedPlan) return;
    phase = 'bursting';
    layerEl.dataset.phase = 'bursting';
    sound.call('setRip', 0);

    const plan = stagedPlan;
    const nextSession = onBurstStaged?.(plan);
    if (!nextSession) {
      reset();
      onCancelStaged?.();
      return;
    }

    session = nextSession;
    stackCursor = 0;
    collectedCards = [];

    // 隐藏顶部/底部待拆提示，让所有 WebGL 卡包同步炸裂退场
    rackEl.hidden = true;
    rackEl.innerHTML = '';

    // 记录每个卡包爆包瞬间的屏幕中心，用作低阶卡起飞源点
    const packOrigins = multiPacks.map((p) => {
      const [sx, sy] = stageToScreen(p.pose.x.x, p.pose.y.x - multiPackDims.mPackH * 0.2, p.slot.z, vw, vh);
      return { x: sx, y: sy };
    });

    multiPacks.forEach((p, idx) => {
      p.bursted = true;
      p.renderer.setGodAura(false);
      p.tearState.p.x = p.tearState.p.to = 1;
      p.renderer.updateTearGeometry(1, p.tearState.dir, p.tearVertices);

      if (prefersReducedMotion) {
        p.renderer.visible = false;
        p.renderer.backContainer.visible = false;
        p.renderer.frontContainer.visible = false;
      } else {
        p.stripFlight = {
          x: 0,
          y: 0,
          vx: p.tearState.dir * rand(180, 290),
          vy: -rand(1680, 2050),
          rz: p.tearState.zAngle.x,
          vrz: rand(440, 580),
          rx: p.tearState.xAngle.x,
          vrx: -rand(260, 360),
        };
        p.packFall = { y: 0, vy: rand(220, 340) + idx * 32 };
        p.pose.rz.v -= p.tearState.dir * rand(32, 55);
      }
    });

    if (!prefersReducedMotion && vfxRenderer && multiPacks[0]) {
      vfxRenderer.launchConfetti(vw, multiPacks[0].tearVertices);
    }

    // 立即滑入旁侧典藏卡池，并发射等级 I + 等级 II 卡片弧线飞入卡池！
    enterRevealPhase(packOrigins);

    // 0.72 秒后销毁已落出屏幕的 WebGL 卡包释放 GPU 资源
    scheduleTimer(() => {
      if (phase === 'reveal' || phase === 'complete') {
        destroyMultiPacks();
      }
    }, prefersReducedMotion ? 40 : 760);
  }

  /* ---------- 阶段 2 & 3：等级 I/II 自动弧线入池 + 高阶卡原生 WebGL Card3DView 主台叠放 ---------- */
  function enterRevealPhase(packOrigins = []) {
    if (!session) return;
    phase = 'reveal';
    layerEl.dataset.phase = 'reveal';

    renderPoolShell();
    poolEl.hidden = false;
    poolEl.classList.add('is-entering');
    scheduleTimer(() => poolEl?.classList.remove('is-entering'), 460);

    // 1. 等级 I (COMMON) + 等级 II (RARE) 卡片从各自爆开的 WebGL 卡包位置沿弧线飞入旁侧卡池
    const lows = session.lowCards || [];
    if (lows.length > 0) {
      const stepDelay = prefersReducedMotion ? 0 : Math.min(44, Math.max(22, Math.floor(720 / lows.length)));
      lows.forEach((cardRec, idx) => {
        scheduleTimer(() => {
          if (phase !== 'reveal' && phase !== 'complete') return;
          const orig = packOrigins[cardRec.packIndex % Math.max(1, packOrigins.length)] || {
            x: vw * 0.5,
            y: vh * 0.44,
          };
          const jx = (Math.random() - 0.5) * 44;
          const jy = (Math.random() - 0.5) * 34;
          flyCardToPool(cardRec, {
            fromRect: {
              left: orig.x + jx - 54,
              top: orig.y + jy - 76,
              width: 108,
              height: 152,
            },
            fromRot: (Math.random() - 0.5) * 26,
            durationMs: prefersReducedMotion ? 10 : 440,
            playLandSfx: idx % 3 === 0 || idx === lows.length - 1,
          });
        }, 120 + idx * stepDelay);
      });
    }

    // 2. 初始化原生 WebGL Card3DView 叠放手翻卡堆
    arenaEl.hidden = false;
    if ((session.stackCards || []).length === 0) {
      const waitMs = prefersReducedMotion ? 40 : Math.min(760, lows.length * 36 + 380);
      scheduleTimer(() => enterCompletePhase(), waitMs);
    } else {
      syncStackWebGLWindow({ animateSpawn: true });
      renderStackHud();
    }
  }

  function createStackCardObject(cardRec, depthIdx, { animateSpawn = false } = {}) {
    const packDef = getActivePack();
    const metrics = computeStackMetrics();
    const targetPose = getStackTargetPose(depthIdx, metrics);

    const view = new Card3DView(cardRec.def, {
      foilVariant: cardRec.foilVariant,
      copy: cardRec.copy || null,
      packBrand: packDef.brand,
      isCoarsePointer,
      cardW: baseCardWidth,
      vw,
      vh,
      animateReveal: !prefersReducedMotion,
      onBadgeIgnite: ({ sx, sy, def: ignitedDef }) => {
        sound.call('badgeDing', ignitedDef.rarity, cardRec.slotIndex ?? 2);
        vfxRenderer?.spawnBadgeIgnite(sx, sy, ignitedDef.rarity);
      },
      onGlintSweep: ({ def: glintDef }) => {
        sound.call('foilGlintSweep', glintDef.rarity, cardRec.slotIndex ?? 2);
      },
    });

    const startX = animateSpawn ? 0 : targetPose.x;
    const startY = animateSpawn ? 68 : targetPose.y + 18;
    const startZ = animateSpawn ? -80 - depthIdx * 24 : targetPose.z - 28;
    const startS = animateSpawn ? metrics.scale * 0.56 : targetPose.s * 0.9;

    const pose = createSpringGroup(
      {
        x: prefersReducedMotion ? targetPose.x : startX,
        y: prefersReducedMotion ? targetPose.y : startY,
        z: prefersReducedMotion ? targetPose.z : startZ,
        rx: 0,
        ry: prefersReducedMotion ? 0 : animateSpawn ? -36 : 0,
        rz: prefersReducedMotion ? targetPose.rz : targetPose.rz * 1.4,
        s: prefersReducedMotion ? targetPose.s : startS,
      },
      0.48,
      0.24
    );

    return {
      rec: cardRec,
      def: cardRec.def,
      foilVariant: cardRec.foilVariant,
      slot: cardRec.slotIndex ?? 2,
      idx: depthIdx,
      view,
      phase: 'fanned',
      settled: true,
      revealed: false,
      flippedAt: -10,
      hovered: false,
      wasHovered: false,
      hx: 0.5,
      hy: 0.5,
      flip: new SpringValue(180, 0.46, 0.24),
      pose,
    };
  }

  function getStackTargetPose(depthIdx, metrics) {
    const isMob = isMobileViewport(vw);
    if (depthIdx === 0) {
      return {
        x: metrics.centerX,
        y: metrics.centerY,
        z: 64,
        rz: 0,
        s: metrics.scale,
      };
    }
    const sign = depthIdx % 2 === 1 ? -1 : 1;
    return {
      x: metrics.centerX + sign * depthIdx * (isMob ? 4.5 : 6),
      y: metrics.centerY + depthIdx * (isMob ? 8.5 : 11),
      z: 64 - depthIdx * 28,
      rz: sign * depthIdx * 2.1,
      s: metrics.scale * (1 - depthIdx * 0.036),
    };
  }

  function syncStackWebGLWindow({ animateSpawn = false } = {}) {
    if (!session || !cardsContainer) return;
    const stack = session.stackCards || [];
    const neededUids = new Set();
    const endIdx = Math.min(stack.length, stackCursor + VISIBLE_STACK_DEPTH);

    for (let i = stackCursor; i < endIdx; i++) {
      const rec = stack[i];
      neededUids.add(rec.uid);
      if (!stackViews.has(rec.uid)) {
        const obj = createStackCardObject(rec, i - stackCursor, { animateSpawn });
        stackViews.set(rec.uid, obj);
        cardsContainer.addChild(obj.view.container);
      }
    }

    for (const [uid, obj] of stackViews.entries()) {
      if (!neededUids.has(uid)) {
        try {
          cancelCardChoreography(obj);
          cardsContainer.removeChild(obj.view.container);
          obj.view.destroy();
        } catch {}
        stackViews.delete(uid);
      }
    }
  }

  function getCurrentTopCardObj() {
    if (!session) return null;
    const rec = session.stackCards?.[stackCursor];
    if (!rec) return null;
    return stackViews.get(rec.uid) || null;
  }

  /* ---------- 主舞台轻量化悬浮控制条（仅保留计数胶囊与底部操作按钮，中间完全透出 WebGL 3D 卡堆） ---------- */
  function renderStackHud() {
    if (!arenaEl || !session) return;
    const stack = session.stackCards || [];
    const remaining = stack.length - stackCursor;
    if (remaining <= 0) {
      enterCompletePhase();
      return;
    }

    const current = stack[stackCursor];
    const topObj = getCurrentTopCardObj();
    const topFlipped = Boolean(topObj?.revealed);
    const r = current.def.rarity;
    const rMeta = RARITY_META[r] || RARITY_META.common;
    const isMob = isMobileViewport(vw);
    const isLast = remaining === 1;

    const actionText = !topFlipped ? '翻开这张卡' : isLast ? '收入卡池 ✓' : '下一张 →';
    const guideText = !topFlipped
      ? `轻点中央 3D 卡面翻开 · 余 ${remaining} 张`
      : isMob
        ? `轻点「${isLast ? '收入卡池' : '下一张'}」或上滑入池`
        : `点击「${isLast ? '收入卡池' : '下一张'}」或按住 3D 卡面拖向右侧卡池`;

    arenaEl.innerHTML = `
      <div class="ms-stack-topmeta">
        <span class="ms-stack-pill">
          <i class="ms-pill-dot" style="background:${topFlipped ? rMeta.shockColor || '#c084fc' : '#cbd5e1'}"></i>
          <span>高阶待翻卡堆 <b>${stackCursor + 1} / ${stack.length}</b></span>
        </span>
        ${current.packLabel ? `<span class="ms-pack-origin">${current.packLabel}</span>` : ''}
      </div>

      <div class="ms-stack-bottomhud">
        <p class="ms-guide-hint" id="msGuideHint">${guideText}</p>
        <div class="ms-stack-controls">
          <button type="button" class="dock-btn primary ms-next-btn" id="multiStackActionBtn">${actionText}</button>
          <button type="button" class="dock-btn secondary ms-quick-all-btn" id="multiQuickAllBtn">一键全翻入池 (${remaining})</button>
        </div>
      </div>
    `;
  }

  function startChoreographedTopFlip({ withAutoPressSink = false, instant = false } = {}) {
    if (phase !== 'reveal' || !session || isAdvancing) return;
    const cardObj = getCurrentTopCardObj();
    if (!cardObj || cardObj.revealed) return;
    const targetUid = cardObj.rec?.uid;

    // 仅在按下/开始翻开该卡时才按需拉取其高清卡面与 LIVE 媒体（翻开前零网络剧透）
    cardObj.view.ensureTextureLoaded();

    runCardFlipChoreography(cardObj, {
      instant,
      prefersReducedMotion,
      getClockSec: () => lastClockSec,
      isStillValid: () => phase === 'reveal' && getCurrentTopCardObj()?.rec?.uid === targetUid,
      withAutoPressSink,
      onPressSinkStart: (c) => {
        sound.call('cardPressCharge', c.slot);
        const [sx, sy, persp] = stageToScreen(c.pose.x.x, c.pose.y.x, c.pose.z.x, vw, vh);
        vfxRenderer?.emitInwardCharge(sx, sy, baseCardWidth * c.pose.s.x * persp);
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
        const [sx, sy, persp] = stageToScreen(c.pose.x.x, c.pose.y.x, c.pose.z.x, vw, vh);
        vfxRenderer?.spawnEscalationPulse(sx, sy, baseCardWidth * c.pose.s.x * persp, step.rarity, stepIdx);
        if (!prefersReducedMotion) {
          c.pose.z.v += 62 + stepIdx * 24;
        }
      },
      onCommitFlip: (_c, { fromEscalation = false } = {}) => {
        flipTopStackCard({ fromEscalation });
      },
    });
  }

  function flipTopStackCard({ fromEscalation = false } = {}) {
    if (phase !== 'reveal' || !session || isAdvancing) return;
    const cardObj = getCurrentTopCardObj();
    if (!cardObj || cardObj.revealed) return;
    cancelCardChoreography(cardObj, { keepRelease: fromEscalation, resolveAudio: fromEscalation });

    cardObj.revealed = true;
    cardObj.rec.revealed = true;
    cardObj.flippedAt = lastClockSec;

    const { def, rec } = cardObj;
    const rank = RARITY_META[def.rarity]?.rank || 3;

    // 翻开这一张卡的那一刻才正式入库并触发该卡的提醒与成就
    const commitMeta = onFlipStackCard?.(rec, { silentBanner: false });
    if (commitMeta && typeof commitMeta === 'object') {
      Object.assign(rec, commitMeta);
      if (commitMeta.copy) cardObj.view.setCardCopy(commitMeta.copy);
    }

    const gradingOn = isGradingAlchemyEnabled();
    const app = gradingOn ? rec.appraisal || null : null;
    if (rec.wishFulfilled) {
      cardObj.view.setStatusBadge('wish', '★ 心愿达成');
    } else if (app?.isBlackGold) {
      cardObj.view.setStatusBadge('sss', `10★ ${app.wearPctStr}`);
      sound.call('gradeSssChime');
    } else if (app?.isGoldOrBetter) {
      cardObj.view.setStatusBadge('sss', `10 ${app.wearPctStr}`);
      sound.call('gradeSssChime');
    } else if (app?.isRelic) {
      cardObj.view.setStatusBadge('relic', `R10 ${app.wearPctStr}`);
    } else if (app?.isLuckyWear) {
      cardObj.view.setStatusBadge('sss', `靓号 ${app.wearPctStr}`);
    } else if (rec.isNew) {
      cardObj.view.setStatusBadge('new', 'NEW');
    } else if (rec.gradeEvolution?.outcome === 'upgraded' && app) {
      cardObj.view.setStatusBadge('sss', `${app.gradeShort} ▲ +${rec.stardustGain || 0}尘`);
    } else if (rec.stardustGain > 0) {
      cardObj.view.setStatusBadge('dust', `+${rec.stardustGain} 星尘`);
    } else if (app) {
      cardObj.view.setStatusBadge('dust', `${app.gradeShort} · ${app.wearPctStr}`);
    }
    cardObj.view.ensureTextureLoaded();

    cardObj.flip.configure(rank >= 4 ? 0.56 : 0.44, 0.25);
    cardObj.flip.to = 0;

    if (!prefersReducedMotion) {
      cardObj.pose.z.v += rank >= 6 ? 560 : rank >= 4 ? 460 : 280;
      cardObj.pose.y.v -= rank >= 6 ? 220 : rank >= 4 ? 190 : 125;
    } else {
      cardObj.flip.x = 0;
    }

    sound.call('cardFlip', def.rarity, cardObj.slot, { fromEscalation });
    vfxRenderer?.spawnFlipBurst(cardObj, packWidth, vw, vh);
    backdropRenderer?.triggerImpact(def.rarity, prefersReducedMotion);

    if (getCardVoiceEntry(def)) {
      const targetUid = rec.uid;
      scheduleTimer(() => {
        if (phase === 'reveal' && getCurrentTopCardObj()?.rec?.uid === targetUid) {
          voice?.playCardVoice(def);
        }
      }, 240);
    }

    renderStackHud();
  }

  function projectCardScreenRect(cardObj) {
    const p = cardObj.pose;
    const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
    const w = baseCardWidth * p.s.x * persp;
    const h = w / CARD_ASPECT;
    return {
      left: sx - w * 0.5,
      top: sy - h * 0.5,
      width: w,
      height: h,
      cx: sx,
      cy: sy,
    };
  }

  function sendTopStackCardToPool({ fromRect = null, fromRot = null } = {}) {
    if (phase !== 'reveal' || !session || isAdvancing) return;
    const cardObj = getCurrentTopCardObj();
    if (!cardObj || !cardObj.revealed) return;

    isAdvancing = true;
    const rect = fromRect || projectCardScreenRect(cardObj);
    const rot = fromRot !== null ? fromRot : cardObj.pose.rz.x;
    const rec = cardObj.rec;

    // 销毁飞离的顶层 WebGL 卡，由高层级飞行层 (#cardFlightLayer, z=62) 丝滑飞越卡池边框落池
    try {
      cardsContainer?.removeChild(cardObj.view.container);
      cardObj.view.destroy();
    } catch {}
    stackViews.delete(rec.uid);
    poolEl?.classList.remove('is-drop-target', 'is-drop-ready');

    sound.call('cardSwipe', isMobileViewport(vw) ? 0 : 0.62);

    stackCursor += 1;
    syncStackWebGLWindow({ animateSpawn: false });

    // 让下一张刚升至顶层的 WebGL 卡带轻微跃升反馈
    const nextTop = getCurrentTopCardObj();
    if (nextTop && !prefersReducedMotion) {
      nextTop.pose.z.v += 190;
      nextTop.pose.y.v -= 85;
    }

    flyCardToPool(rec, {
      fromRect: rect,
      fromRot: rot,
      durationMs: prefersReducedMotion ? 10 : 390,
      playLandSfx: true,
    });

    if (stackCursor >= session.stackCards.length) {
      scheduleTimer(() => {
        isAdvancing = false;
        if (phase === 'reveal') enterCompletePhase();
      }, prefersReducedMotion ? 20 : 280);
    } else {
      isAdvancing = false;
      renderStackHud();
    }
  }

  function quickRevealAllRemaining() {
    if (phase !== 'reveal' || !session || isQuickCascading) return;
    const stack = session.stackCards || [];
    const rest = stack.slice(stackCursor);
    if (!rest.length) {
      enterCompletePhase();
      return;
    }

    isQuickCascading = true;
    isAdvancing = true;
    const topObj = getCurrentTopCardObj();
    const baseRect = topObj
      ? projectCardScreenRect(topObj)
      : { left: vw * 0.4 - 90, top: vh * 0.42 - 126, width: 180, height: 252 };

    // 清理当前 WebGL 叠放卡，转为连贯瀑布飞入卡池
    destroyStackViews();
    const quickBtn = arenaEl?.querySelector('#multiQuickAllBtn');
    const actBtn = arenaEl?.querySelector('#multiStackActionBtn');
    if (quickBtn) quickBtn.disabled = true;
    if (actBtn) actBtn.disabled = true;

    const topVoiced = [...rest]
      .filter((c) => Boolean(getCardVoiceEntry(c.def)))
      .sort((a, b) => (RARITY_META[b.def.rarity]?.rank || 1) - (RARITY_META[a.def.rarity]?.rank || 1))[0];
    if (topVoiced) {
      scheduleTimer(() => {
        if (phase === 'reveal' || phase === 'complete') voice?.playCardVoice(topVoiced.def);
      }, 150);
    }

    const stepMs = prefersReducedMotion ? 0 : Math.min(82, Math.max(42, Math.floor(560 / rest.length)));
    rest.forEach((cardRec, idx) => {
      scheduleTimer(() => {
        if (phase !== 'reveal' && phase !== 'complete') return;
        if (!cardRec.revealed) {
          cardRec.revealed = true;
          const commitMeta = onFlipStackCard?.(cardRec, { silentBanner: idx < rest.length - 1 });
          if (commitMeta && typeof commitMeta === 'object') {
            Object.assign(cardRec, commitMeta);
          }
        }
        if (idx < 5) sound.call('cardFlip', cardRec.def.rarity, cardRec.slotIndex ?? 2);
        flyCardToPool(cardRec, {
          fromRect: {
            left: baseRect.left + (Math.random() - 0.5) * 36,
            top: baseRect.top + (Math.random() - 0.5) * 26,
            width: baseRect.width * 0.72,
            height: baseRect.height * 0.72,
          },
          fromRot: (Math.random() - 0.5) * 18,
          durationMs: prefersReducedMotion ? 10 : 380,
          playLandSfx: idx % 2 === 0 || idx === rest.length - 1,
        });
      }, idx * stepMs);
    });

    stackCursor = stack.length;

    const finishDelay = prefersReducedMotion ? 30 : rest.length * stepMs + 400;
    scheduleTimer(() => {
      isQuickCascading = false;
      isAdvancing = false;
      if (phase === 'reveal') enterCompletePhase();
    }, finishDelay);
  }

  /* ---------- 旁侧典藏卡池渲染与单卡弧线入池 ---------- */
  function renderPoolShell() {
    if (!poolEl || !session) return;
    const isMob = isMobileViewport(vw);
    poolEl.innerHTML = `
      <div class="scp-head">
        <div class="scp-title-row">
          <strong class="scp-title">已收卡池</strong>
          <span class="scp-count" id="scpCountBadge">0 / ${session.totalCards}</span>
        </div>
        <div class="scp-stats" id="scpStatsRow">
          <span class="scp-stat is-new">NEW <b>0</b></span>
          <span class="scp-stat is-dust">星尘 <b>+0</b></span>
        </div>
      </div>
      <div class="scp-drop-banner" aria-hidden="true">✦ 松手将卡牌收入卡池</div>
      <div class="scp-list" id="scpCardList" data-layout="${isMob ? 'row' : 'grid'}">
        <div class="scp-empty-hint" id="scpEmptyHint">I / II 级卡自动飞入此处 · 高阶卡翻开后点击或拖入</div>
      </div>
    `;
  }

  function updatePoolCounters() {
    if (!poolEl || !session) return;
    const countEl = poolEl.querySelector('#scpCountBadge');
    const statsEl = poolEl.querySelector('#scpStatsRow');
    const curNew = collectedCards.filter((c) => c.isNew).length;
    const curDust = collectedCards.reduce((sum, c) => sum + (c.stardustGain || 0), 0);
    if (countEl) {
      countEl.textContent = `${collectedCards.length} / ${session.totalCards}`;
      countEl.classList.remove('is-bumped');
      void countEl.offsetWidth;
      countEl.classList.add('is-bumped');
    }
    if (statsEl) {
      statsEl.innerHTML = `
        <span class="scp-stat is-new">NEW <b>+${curNew}</b></span>
        <span class="scp-stat is-dust">星尘 <b>+${curDust}</b></span>
      `;
    }
  }

  function buildPoolCardTileHtml(cardRec) {
    const r = cardRec.def.rarity;
    const rMeta = RARITY_META[r] || RARITY_META.common;
    const cnName = getCardCnName(cardRec.def);
    return `<button
      type="button"
      class="scp-card rarity-${r}${cardRec.foilVariant ? ' has-foil' : ''} is-arriving"
      data-pool-inspect="${cardRec.def.id}"
      data-uid="${cardRec.uid}"
      style="--scp-rar:${rMeta.shockColor || '#cbd5e1'}"
      title="点击进入 3D 赏卡展台鉴赏【${cnName}】"
    >
      <img class="scp-card-art" src="${cardRec.def.thumb}" alt="${cnName}" loading="lazy" decoding="async" draggable="false">
      <span class="scp-card-crest">${getRarityCrestSvg(r, 15)}</span>
      ${cardRec.foilVariant ? `<span class="scp-card-foil">${getFoilCraftSvg(cardRec.foilVariant.key, 12)}</span>` : ''}
      <span class="scp-card-tag ${cardRec.isNew ? 'is-new' : 'is-dust'}">${cardRec.isNew ? 'NEW' : `+${cardRec.stardustGain}`}</span>
      <span class="scp-card-name">${cnName}</span>
    </button>`;
  }

  function appendCardToPool(cardRec, { playLandSfx = true } = {}) {
    if (!poolEl || !session) return;
    if (collectedCards.some((c) => c.uid === cardRec.uid)) return;
    collectedCards.unshift(cardRec);

    const listEl = poolEl.querySelector('#scpCardList');
    const emptyEl = poolEl.querySelector('#scpEmptyHint');
    if (emptyEl) emptyEl.remove();

    if (listEl) {
      listEl.insertAdjacentHTML('afterbegin', buildPoolCardTileHtml(cardRec));
      const newNode = listEl.firstElementChild;
      if (newNode) {
        scheduleTimer(() => newNode.classList.remove('is-arriving'), 520);
      }
      if (isMobileViewport(vw)) {
        listEl.scrollTo({ left: 0, behavior: 'smooth' });
      } else {
        listEl.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }

    poolEl.classList.remove('is-receiving');
    void poolEl.offsetWidth;
    poolEl.classList.add('is-receiving');
    scheduleTimer(() => poolEl?.classList.remove('is-receiving'), 340);

    updatePoolCounters();
    if (playLandSfx) {
      sound.call('cardLand', cardRec.slotIndex ?? 2);
    }
  }

  function getPoolLandingPoint() {
    if (!poolEl) return { x: vw - 120, y: 180 };
    const listEl = poolEl.querySelector('#scpCardList') || poolEl;
    const rect = listEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      const pr = poolEl.getBoundingClientRect();
      return { x: pr.left + pr.width * 0.5, y: pr.top + pr.height * 0.5 };
    }
    if (isMobileViewport(vw)) {
      return {
        x: rect.left + Math.min(44, rect.width * 0.2),
        y: rect.top + rect.height * 0.5,
      };
    }
    return {
      x: rect.left + Math.min(64, rect.width * 0.3),
      y: rect.top + Math.min(82, rect.height * 0.22),
    };
  }

  function flyCardToPool(
    cardRec,
    { fromRect, fromRot = 0, durationMs = 420, playLandSfx = true, onLanded = null } = {}
  ) {
    if (prefersReducedMotion || !flightEl || !fromRect) {
      appendCardToPool(cardRec, { playLandSfx });
      onLanded?.();
      return;
    }

    const target = getPoolLandingPoint();
    const startW = Math.max(80, fromRect.width);
    const startH = Math.max(114, fromRect.height);
    const startX = fromRect.left + startW * 0.5;
    const startY = fromRect.top + startH * 0.5;

    const r = cardRec.def.rarity;
    const rMeta = RARITY_META[r] || RARITY_META.common;

    const ghost = document.createElement('div');
    ghost.className = `card-flight-ghost rarity-${r}${cardRec.foilVariant ? ' has-foil' : ''}`;
    ghost.style.width = `${startW}px`;
    ghost.style.height = `${startH}px`;
    ghost.style.setProperty('--flt-rar', rMeta.shockColor || '#cbd5e1');
    ghost.innerHTML = `
      <img src="${cardRec.def.thumb}" alt="" draggable="false">
      <span class="flt-crest">${getRarityCrestSvg(r, 18)}</span>
    `;
    flightEl.appendChild(ghost);

    const dx = target.x - startX;
    const dy = target.y - startY;
    const ctrlX = startX + dx * 0.45 + (isMobileViewport(vw) ? -Math.sign(dx || 1) * 26 : 0);
    const ctrlY = Math.min(startY, target.y) - Math.min(130, Math.max(46, Math.hypot(dx, dy) * 0.24));
    const endScale = clamp((isMobileViewport(vw) ? 50 : 96) / startW, 0.26, 0.56);
    const endRot = fromRot + (dx >= 0 ? 12 : -12);

    const startTime = performance.now();
    const step = (nowMs) => {
      const rawT = clamp((nowMs - startTime) / durationMs, 0, 1);
      const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      const omt = 1 - t;
      const x = omt * omt * startX + 2 * omt * t * ctrlX + t * t * target.x;
      const y = omt * omt * startY + 2 * omt * t * ctrlY + t * t * target.y;
      const sc = 1 + (endScale - 1) * t;
      const rot = fromRot + (endRot - fromRot) * t;
      const op = rawT > 0.82 ? 1 - (rawT - 0.82) / 0.18 : 1;

      ghost.style.transform = `translate3d(${(x - startW * 0.5).toFixed(1)}px, ${(y - startH * 0.5).toFixed(1)}px, 0) scale(${sc.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      ghost.style.opacity = op.toFixed(3);

      if (rawT < 1) {
        const rafId = requestAnimationFrame(step);
        activeRafs.add(rafId);
      } else {
        ghost.remove();
        appendCardToPool(cardRec, { playLandSfx });
        onLanded?.();
      }
    };

    const rafId = requestAnimationFrame(step);
    activeRafs.add(rafId);
  }

  /* ---------- 阶段 4：全部收池完成总览 ---------- */
  function enterCompletePhase() {
    if (!session || phase === 'complete') return;
    phase = 'complete';
    layerEl.dataset.phase = 'complete';
    destroyStackViews();

    for (const c of [...(session.lowCards || []), ...(session.stackCards || [])]) {
      if (!collectedCards.some((x) => x.uid === c.uid)) {
        appendCardToPool(c, { playLandSfx: false });
      }
    }

    const topCard = session.topCard || collectedCards[0];
    const topRar = topCard?.def?.rarity || session.topRarity || 'common';
    const topMeta = RARITY_META[topRar] || RARITY_META.common;
    const topCn = topCard ? getCardCnName(topCard.def) : topMeta.label;
    const canFiveAgain = session.mode === 'five' && getTicketCount() >= 5;
    const isMob = isMobileViewport(vw);

    arenaEl.innerHTML = `
      <div class="ms-complete-card rarity-${topRar}" style="--comp-rar:${topMeta.shockColor || '#ffd454'}">
        <div class="ms-complete-kicker">${session.mode === 'box' ? `卡盒连拆 · ${session.packCount} 包` : `五连拆包总览`}</div>
        <h2 class="ms-complete-title art-foil-heading">本次连抽全部收纳入池</h2>

        ${
          topCard
            ? `<button type="button" class="ms-complete-hero" data-pool-inspect="${topCard.def.id}" title="点击进入 3D 赏卡展台鉴赏最高稀有度卡牌">
                <img src="${topCard.def.image}" alt="${topCn}" draggable="false">
                <span class="ms-hero-crest">${getRarityCrestSvg(topRar, 22)}</span>
                <div class="ms-hero-info">
                  <small>最高出货 · ${topMeta.label}</small>
                  <strong>${topCn}</strong>
                  <span>NO. ${topCard.def.serial}</span>
                </div>
              </button>`
            : ''
        }

        <div class="ms-complete-stats">
          <div class="ms-cstat"><span>拆包数</span><b>${session.packCount} 包</b></div>
          <div class="ms-cstat is-new"><span>新收录</span><b>+${session.totalNew}</b></div>
          <div class="ms-cstat is-dust"><span>转化星尘</span><b>+${session.totalDust}</b></div>
          ${session.godCount > 0 ? `<div class="ms-cstat is-god"><span>欧皇包</span><b>×${session.godCount}</b></div>` : ''}
        </div>

        <p class="ms-complete-tip">点击${isMob ? '上方' : '右侧'}卡池中任意卡牌，可立即进入 3D 赏卡展台细赏</p>

        <div class="ms-complete-actions">
          ${
            session.mode === 'five'
              ? `<button type="button" class="dock-btn primary" id="multiAgainFiveBtn" ${canFiveAgain ? '' : 'disabled'}>
                  ${canFiveAgain ? `✦ 再来五连 (余${getTicketCount()}包)` : `库存不足5包 (余${getTicketCount()})`}
                </button>`
              : ''
          }
          <button type="button" class="dock-btn ${session.mode === 'five' && canFiveAgain ? 'secondary' : 'primary'} icon-back-pill" id="multiExitStageBtn" aria-label="返回抽卡台" title="返回抽卡台">
            <svg class="v-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5M7.5 10h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </div>
    `;

    onAllCollected?.(session);
  }

  /* ---------- WebGL 舞台命中测试与直接拖拽/撕包指针交互 ---------- */
  function isPointOnMultiPackRow(px, py) {
    if (phase !== 'staging' || !multiPacks.length) return false;
    for (const p of multiPacks) {
      const [sx, sy, persp] = stageToScreen(p.pose.x.x, p.pose.y.x, p.slot.z, vw, vh);
      const hw = multiPackDims.mPackW * 0.52 * persp + 14;
      const hh = multiPackDims.mPackH * 0.52 * persp + 18;
      if (px >= sx - hw && px <= sx + hw && py >= sy - hh && py <= sy + hh) return true;
    }
    return false;
  }

  function hitTestTopStackCard(px, py) {
    if (phase !== 'reveal') return null;
    const topObj = getCurrentTopCardObj();
    if (!topObj) return null;
    const p = topObj.pose;
    const [cx, cy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
    const w = baseCardWidth * p.s.x * persp;
    const h = w / CARD_ASPECT;
    const rad = p.rz.x * DEG2RAD;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = px - cx;
    const dy = py - cy;
    const hx = (dx * cos + dy * sin) / w + 0.5;
    const hy = (dy * cos - dx * sin) / h + 0.5;
    if (hx >= -0.05 && hx <= 1.05 && hy >= -0.05 && hy <= 1.05) {
      topObj.hx = clamp(hx, 0, 1);
      topObj.hy = clamp(hy, 0, 1);
      return topObj;
    }
    return null;
  }

  function isPointerReadyForPool(clientX, clientY, dx, dy, vx, vy) {
    if (poolEl) {
      const pr = poolEl.getBoundingClientRect();
      const pad = 44;
      if (
        clientX >= pr.left - pad &&
        clientX <= pr.right + pad &&
        clientY >= pr.top - pad &&
        clientY <= pr.bottom + pad
      ) {
        return true;
      }
    }
    if (isMobileViewport(vw)) {
      return dy < -68 || dx > 82 || vy < -0.42 || vx > 0.45;
    }
    return dx > 84 || vx > 0.44;
  }

  function handlePointerDown(e, stageEl) {
    if (!isActive() || hiddenForGallery) return false;

    if (phase === 'staging' && !multiTearDone && isPointOnMultiPackRow(e.clientX, e.clientY)) {
      try {
        stageEl.setPointerCapture?.(e.pointerId);
      } catch {}
      sound.call('grab');
      multiTearDrag = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        moved: false,
        dir: 1,
        steer: 0,
      };
      return true;
    }

    if (phase === 'reveal' && !isAdvancing) {
      const hit = hitTestTopStackCard(e.clientX, e.clientY);
      if (!hit) return false;
      try {
        stageEl.setPointerCapture?.(e.pointerId);
      } catch {}
      stackDrag = {
        id: e.pointerId,
        cardObj: hit,
        wasRevealed: hit.revealed,
        x0: e.clientX,
        y0: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: performance.now(),
        dx: 0,
        dy: 0,
        vx: 0,
        vy: 0,
        moved: false,
        ready: false,
      };
      if (!hit.revealed && !hit.isAnticipating) {
        hit.pressState = { active: true, downAt: lastClockSec };
        hit.view.ensureTextureLoaded();
        sound.call('cardPressCharge', hit.slot);
        const [sx, sy, persp] = stageToScreen(hit.pose.x.x, hit.pose.y.x, hit.pose.z.x, vw, vh);
        vfxRenderer?.emitInwardCharge(sx, sy, baseCardWidth * hit.pose.s.x * persp);
        try {
          navigator.vibrate?.(8);
        } catch {}
      }
      return true;
    }

    return false;
  }

  function createDragProxyEl(cardObj, startRect) {
    if (!flightEl) return null;
    const { def, foilVariant } = cardObj;
    const r = def.rarity;
    const rMeta = RARITY_META[r] || RARITY_META.common;
    const cnName = getCardCnName(def);
    const el = document.createElement('div');
    el.className = `card-flight-ghost is-drag-proxy rarity-${r}${foilVariant ? ' has-foil' : ''}`;
    el.style.width = `${startRect.width.toFixed(1)}px`;
    el.style.height = `${startRect.height.toFixed(1)}px`;
    el.style.setProperty('--flt-rar', rMeta.shockColor || '#ffd454');
    el.style.transform = `translate3d(${startRect.left.toFixed(1)}px, ${startRect.top.toFixed(1)}px, 0)`;
    el.innerHTML = `
      <img src="${def.thumb}" alt="${cnName}" draggable="false">
      <span class="flt-crest">${getRarityCrestSvg(r, 24)}</span>
      ${foilVariant ? `<span class="flt-foil">${getFoilCraftSvg(foilVariant.key, 16)}</span>` : ''}
      <div class="flt-caption">
        <strong>${cnName}</strong>
        <span>NO. ${def.serial}</span>
      </div>
    `;
    flightEl.appendChild(el);
    return el;
  }

  function handlePointerMove(e) {
    if (!isActive() || hiddenForGallery) return false;

    if (multiTearDrag && e.pointerId === multiTearDrag.id && phase === 'staging' && !multiTearDone) {
      const dx = e.clientX - multiTearDrag.x0;
      const dy = e.clientY - multiTearDrag.y0;
      if (!multiTearDrag.moved) {
        if (Math.hypot(dx, dy) < 7) return true;
        multiTearDrag.moved = true;
        multiTearDrag.dir = dx < 0 ? -1 : 1;
        sound.call('ouch');
      }
      const pTarget = clamp(Math.abs(dx) / Math.max(120, multiPackDims.mPackW * 0.92), 0, 1);
      const targetSteer = clamp(dy / Math.max(60, Math.abs(dx)), -0.7, 0.7) * PACK_ASPECT;
      multiTearDrag.steer += (targetSteer - multiTearDrag.steer) * 0.3;

      for (const p of multiPacks) {
        p.entered = true;
        p.tearState.dir = multiTearDrag.dir;
        p.tearState.p.configure(0.1);
        p.tearState.p.to = Math.max(p.tearState.p.to, pTarget);
        p.tearState.zAngle.to = 6 + pTarget * 15 + clamp(-dy * 0.14, -6, 20);
        p.tearState.xAngle.to = -(8 + pTarget * 22);
        steerRemainingTear(p.tearVertices, multiTearDrag.steer, p.tearState.p.x, p.tearState.dir);
      }
      return true;
    }

    if (stackDrag && e.pointerId === stackDrag.id && phase === 'reveal') {
      const now = performance.now();
      const dt = Math.max(8, now - stackDrag.lastT);
      const dx = e.clientX - stackDrag.x0;
      const dy = e.clientY - stackDrag.y0;
      stackDrag.vx = (e.clientX - stackDrag.lastX) / dt;
      stackDrag.vy = (e.clientY - stackDrag.lastY) / dt;
      stackDrag.lastX = e.clientX;
      stackDrag.lastY = e.clientY;
      stackDrag.lastT = now;
      stackDrag.dx = dx;
      stackDrag.dy = dy;

      if (!stackDrag.wasRevealed) return true;

      if (!stackDrag.moved && Math.hypot(dx, dy) > 8) {
        stackDrag.moved = true;
        stackDrag.startRect = projectCardScreenRect(stackDrag.cardObj);
        stackDrag.proxyEl = createDragProxyEl(stackDrag.cardObj, stackDrag.startRect);
        if (stackDrag.proxyEl) {
          stackDrag.cardObj.view.container.visible = false;
        }
        poolEl?.classList.add('is-drop-target');
      }
      if (stackDrag.moved) {
        const ready = isPointerReadyForPool(e.clientX, e.clientY, dx, dy, stackDrag.vx, stackDrag.vy);
        stackDrag.ready = ready;
        poolEl?.classList.toggle('is-drop-ready', ready);
        if (stackDrag.proxyEl && stackDrag.startRect) {
          const rot = clamp(dx * 0.055, -20, 20);
          const sc = ready ? 0.88 : 1.03;
          stackDrag.rot = rot;
          const tx = stackDrag.startRect.left + dx;
          const ty = stackDrag.startRect.top + dy;
          stackDrag.proxyEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc}) rotate(${rot.toFixed(1)}deg)`;
        }
      }
      return true;
    }

    return false;
  }

  function handlePointerUp(e, stageEl) {
    if (multiTearDrag && (e.pointerId === undefined || e.pointerId === multiTearDrag.id)) {
      const drag = multiTearDrag;
      multiTearDrag = null;
      try {
        stageEl?.releasePointerCapture?.(drag.id);
      } catch {}

      if (phase === 'staging' && !multiTearDone) {
        const maxP = Math.max(...multiPacks.map((p) => p.tearState.p.to), 0);
        if (!drag.moved || maxP > 0.44) {
          autoCompleteMultiTear(drag.moved ? drag.dir : Math.random() < 0.5 ? -1 : 1);
        } else {
          sound.call('relief');
          sound.call('setRip', 0);
          for (const p of multiPacks) {
            p.tearState.zAngle.to = 3 + p.tearState.p.to * 8;
            p.tearState.xAngle.to = -p.tearState.p.to * 12;
          }
        }
      }
      return true;
    }

    if (stackDrag && (e.pointerId === undefined || e.pointerId === stackDrag.id)) {
      const drag = stackDrag;
      stackDrag = null;
      try {
        stageEl?.releasePointerCapture?.(drag.id);
      } catch {}

      if (phase !== 'reveal') {
        drag.proxyEl?.remove();
        if (drag.cardObj?.view?.container && !drag.cardObj.view.destroyed) {
          drag.cardObj.view.container.visible = true;
        }
        poolEl?.classList.remove('is-drop-target', 'is-drop-ready');
        return true;
      }

      const dist = Math.hypot(drag.dx, drag.dy);
      if (drag.cardObj) drag.cardObj.pressState = null;
      if (!drag.wasRevealed) {
        if (dist < 16) startChoreographedTopFlip({ withAutoPressSink: false });
        return true;
      }

      if (!drag.moved || dist < 10) {
        drag.proxyEl?.remove();
        if (drag.cardObj?.view?.container && !drag.cardObj.view.destroyed) {
          drag.cardObj.view.container.visible = true;
        }
        poolEl?.classList.remove('is-drop-target', 'is-drop-ready');
        sendTopStackCardToPool();
        return true;
      }

      if (drag.ready || isPointerReadyForPool(e.clientX, e.clientY, drag.dx, drag.dy, drag.vx, drag.vy)) {
        const releaseRect = drag.proxyEl ? drag.proxyEl.getBoundingClientRect() : null;
        drag.proxyEl?.remove();
        sendTopStackCardToPool({
          fromRect: releaseRect,
          fromRot: drag.rot || 0,
        });
      } else {
        // 未达拖入阈值：高层级代理卡丝滑弹回原位后无痕切回原生 WebGL 3D 卡
        poolEl?.classList.remove('is-drop-target', 'is-drop-ready');
        sound.call('boing');
        if (drag.proxyEl && drag.startRect) {
          drag.proxyEl.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
          drag.proxyEl.style.transform = `translate3d(${drag.startRect.left.toFixed(1)}px, ${drag.startRect.top.toFixed(1)}px, 0) scale(1) rotate(0deg)`;
          scheduleTimer(() => {
            drag.proxyEl?.remove();
            if (drag.cardObj?.view?.container && !drag.cardObj.view.destroyed) {
              drag.cardObj.view.container.visible = true;
            }
          }, 240);
        } else if (drag.cardObj?.view?.container && !drag.cardObj.view.destroyed) {
          drag.cardObj.view.container.visible = true;
        }
      }
      return true;
    }

    return false;
  }

  function getCursor(pointer) {
    if (multiTearDrag || stackDrag?.moved) return 'grabbing';
    if (phase === 'staging' && isPointOnMultiPackRow(pointer.x, pointer.y)) return 'grab';
    if (phase === 'reveal') {
      const hit = hitTestTopStackCard(pointer.x, pointer.y);
      if (hit) return hit.revealed ? 'grab' : 'pointer';
    }
    return 'default';
  }

  /* ---------- 每帧 60fps+ WebGL 物理与着色器驱动 ---------- */
  function tick({ dt, clockSec, pointer, dayMix, stageShakeX, stageShakeY }) {
    lastClockSec = clockSec;
    const auraCards = [];
    if (!isActive() || hiddenForGallery) return auraCards;

    const motionScale = prefersReducedMotion ? 0 : 1;

    // 1. 驱动真实 WebGL 多卡包（入场弹簧、实时 3D 随动反光、同步撕裂与爆包飞散）
    if (multiPacks.length > 0 && (phase === 'staging' || phase === 'bursting' || phase === 'reveal')) {
      const nx = pointer.inside ? clamp((pointer.x / vw) * 2 - 1, -1, 1) : 0;
      const ny = pointer.inside ? clamp((pointer.y / vh) * 2 - 1, -1, 1) : 0;

      let maxRipSpeed = 0;
      let readyToBurst = false;

      for (const p of multiPacks) {
        if (phase === 'staging' && p.entered) {
          const dragDamp = multiTearDrag?.moved ? 0.28 : 1;
          const bob = Math.sin(clockSec * 1.45 + p.idx * 0.72) * 6 * motionScale;
          p.pose.x.to = p.slot.x;
          p.pose.y.to = p.slot.y + bob;
          p.pose.ry.to = nx * 20 * dragDamp * (prefersReducedMotion ? 0.5 : 1);
          p.pose.rx.to = -ny * 14 * dragDamp * (prefersReducedMotion ? 0.5 : 1);
          p.pose.rz.to = p.slot.rz + Math.sin(clockSec * 0.9 + p.idx) * 1.2 * motionScale;
        }

        p.squeeze.to = multiTearDrag?.moved ? 0.85 * motionScale : 0;

        const packSprings = [
          p.tearState.p,
          p.tearState.zAngle,
          p.tearState.xAngle,
          p.squeeze,
          ...Object.values(p.pose),
        ];
        const pSubsteps = Math.max(1, Math.ceil(dt * 240));
        const pSubDt = dt / pSubsteps;
        for (let st = 0; st < pSubsteps; st++) {
          for (const s of packSprings) s.step(pSubDt);
        }

        if (p.packFall) {
          p.packFall.vy += 3200 * dt;
          p.packFall.y += p.packFall.vy * dt;
        }
        if (p.stripFlight) {
          p.stripFlight.vy += 2400 * dt;
          p.stripFlight.x += p.stripFlight.vx * dt;
          p.stripFlight.y += p.stripFlight.vy * dt;
          p.stripFlight.rz += p.stripFlight.vrz * dt;
          p.stripFlight.rx += p.stripFlight.vrx * dt;
        }

        if (phase === 'staging' && p.tearState.p.x > 0.001) {
          const dp = Math.abs(p.tearState.p.x - p.tearState.prevP);
          p.tearState.prevP = p.tearState.p.x;
          maxRipSpeed = Math.max(maxRipSpeed, clamp((dp / dt) * 0.55, 0, 1));
          p.renderer.updateTearGeometry(Math.min(1, p.tearState.p.x), p.tearState.dir, p.tearVertices);
          if (p.tearState.p.x > 0.985 && p.tearState.p.to === 1) {
            readyToBurst = true;
          }
        }

        p.renderer.updateFrame({
          dt,
          clockSec,
          stageState: phase === 'staging' ? 'multi-staged' : 'open',
          packPose: p.pose,
          squeeze: p.squeeze.x,
          packFall: p.packFall,
          tearState: p.tearState,
          tearVertices: p.tearVertices,
          curlTightness: p.curlTightness,
          stripFlight: p.stripFlight,
          dragSession: multiTearDrag,
          prefersReducedMotion,
          dayMix,
          stageShakeX,
          stageShakeY,
          baseX: p.slot.x,
          baseY: p.slot.y,
          baseZ: p.slot.z,
        });
      }

      if (phase === 'staging' && multiTearDrag?.moved) {
        sound.call('setRip', maxRipSpeed);
      }
      if (phase === 'staging' && readyToBurst) {
        executeBurstTransition();
      }
    }

    // 2. 驱动原生 WebGL 叠放 3D 卡牌（完全复用原版动态卡背、悬念颤动、3D 翻转与全息着色器！）
    if (phase === 'reveal' && session && stackViews.size > 0) {
      const metrics = computeStackMetrics();
      const stack = session.stackCards || [];
      const topObj = getCurrentTopCardObj();
      const hoveredTop = !stackDrag && (pointer.inside || pointer.tapped) ? hitTestTopStackCard(pointer.x, pointer.y) : null;
      const isMob = isMobileViewport(vw);

      // 计算卡池传送口边缘上限，防止被拖拽的 WebGL 3D 卡面滑到卡池 DOM 面板下方被遮挡！
      let maxDragX = vw * 0.34;
      let minDragY = -vh * 0.3;
      if (poolEl) {
        const pr = poolEl.getBoundingClientRect();
        if (!isMob && pr.width > 0) {
          const limitScreenX = pr.left - metrics.cardScreenW * 0.36;
          maxDragX = limitScreenX - vw * 0.5;
        } else if (isMob && pr.height > 0) {
          const limitScreenY = pr.bottom + metrics.cardScreenH * 0.24;
          minDragY = limitScreenY - vh * 0.5;
        }
      }

      const activeList = [];
      for (let depth = 0; depth < VISIBLE_STACK_DEPTH; depth++) {
        const rec = stack[stackCursor + depth];
        if (!rec) break;
        const c = stackViews.get(rec.uid);
        if (!c) continue;
        c.idx = depth;
        activeList.push(c);

        const p = c.pose;
        const tPose = getStackTargetPose(depth, metrics);

        if (depth === 0) {
          const isBeingDragged = Boolean(stackDrag && stackDrag.cardObj === c && stackDrag.moved);
          const active = isBeingDragged || c === hoveredTop;
          c.hovered = active;

          if (active !== c.wasHovered) {
            c.wasHovered = active;
            if (active && !isBeingDragged) {
              sound.call('cardHover', c.slot);
            }
          }

          if (isBeingDragged) {
            // 带柔和橡皮筋阻尼的传送口防遮挡限位：接近卡池边缘时悬停蓄势、松手即高 z-index 飞越入池
            let rawX = tPose.x + stackDrag.dx * 0.94;
            let rawY = tPose.y + stackDrag.dy * 0.94;
            if (!isMob && rawX > maxDragX) {
              rawX = maxDragX + (rawX - maxDragX) * 0.16;
            }
            if (isMob && rawY < minDragY) {
              rawY = minDragY + (rawY - minDragY) * 0.16;
            }
            p.x.to = rawX;
            p.y.to = rawY;
            p.z.to = stackDrag.ready ? 118 : 148;
            p.s.to = stackDrag.ready ? tPose.s * 0.92 : tPose.s * 1.03;
            p.rz.to = clamp(stackDrag.dx * 0.055, -20, 20);
            p.ry.to = clamp(stackDrag.vx * 18 + stackDrag.dx * 0.05, -28, 28);
            p.rx.to = clamp(-stackDrag.vy * 14 - stackDrag.dy * 0.035, -20, 20);
          } else {
            const idleWave = clockSec * 0.85;
            const tiltSign = c.revealed ? 1 : -1;
            const pressProg = c.pressState?.active
              ? clamp((clockSec - c.pressState.downAt) / PRESS_SINK_SEC, 0, 1)
              : 0;
            const pressEase = pressProg > 0 ? 1 - Math.pow(1 - pressProg, 2.2) : 0;
            const sinkZ = -52 * pressEase * motionScale;
            const sinkScale = 1 - 0.056 * pressEase * motionScale;

            const esc = !c.revealed && c.chargeState?.active ? sampleEscalationCurve(c.chargeState, clockSec) : null;
            const rel = !esc && c.releaseState ? sampleReleaseTail(c.releaseState, clockSec) : null;
            if (c.releaseState && !rel) c.releaseState = null;

            const chargeZ = esc ? (18 + esc.liftNorm * 46) * motionScale : 0;
            const chargeScale = esc ? 1 + (0.018 + esc.liftNorm * 0.048) * motionScale : 1;
            const suspenseTremor =
              esc && motionScale
                ? Math.sin(clockSec * (44 + esc.u * 18)) * esc.tremorAmp * 1.18
                : 0;
            const windupRy = esc && motionScale ? -esc.climaxWindow * 16 : 0;

            p.x.to = tPose.x;
            p.y.to = tPose.y + (active ? -14 : Math.sin(idleWave * 1.2) * 4.5 * motionScale);
            p.z.to = tPose.z + (active ? 82 : 0) + sinkZ + chargeZ;
            p.s.to = tPose.s * (active && c.revealed ? 1.04 : 1.0) * sinkScale * chargeScale;
            p.rz.to = suspenseTremor;
            p.rx.to = active ? (0.5 - c.hy) * 30 : Math.cos(idleWave * 0.9) * 3.5 * motionScale;
            p.ry.to = (active ? (c.hx - 0.5) * 34 * tiltSign : Math.sin(idleWave) * 7 * motionScale) + windupRy;
          }
        } else {
          // 底层叠放卡：自然静置微呼吸，清晰透出原版动态卡背
          const wave = clockSec * 0.65 + depth * 1.1;
          c.hovered = false;
          p.x.to = tPose.x;
          p.y.to = tPose.y + Math.sin(wave) * 2.2 * motionScale;
          p.z.to = tPose.z;
          p.s.to = tPose.s;
          p.rz.to = tPose.rz;
          p.rx.to = 0;
          p.ry.to = Math.sin(wave * 0.8) * 3.5 * motionScale;
        }

        const cSprings = [c.flip, ...Object.values(p)];
        const cSubsteps = Math.max(1, Math.ceil(dt * 240));
        const cSubDt = dt / cSubsteps;
        for (let st = 0; st < cSubsteps; st++) {
          for (const s of cSprings) s.step(cSubDt);
        }

        const rx = p.rx.x - clamp(p.y.v * 0.005, -7, 7);
        const ry = p.ry.x + clamp(p.x.v * 0.006, -10, 10);

        const renderPressProg =
          depth === 0 && c.pressState?.active
            ? clamp((clockSec - c.pressState.downAt) / PRESS_SINK_SEC, 0, 1)
            : 0;

        c.view.updateTransform({
          x: p.x.x,
          y: p.y.x,
          z: p.z.x,
          rx,
          ry,
          rz: p.rz.x,
          scale: p.s.x,
          flipDeg: c.flip.x,
          settled: depth === 0,
          revealed: c.revealed,
          hovered: c.hovered,
          clockSec,
          stageShakeX,
          stageShakeY,
          chargeState: depth === 0 ? c.chargeState || null : null,
          releaseState: depth === 0 ? c.releaseState || null : null,
          pressProgress: renderPressProg,
        });

        if (depth === 0 && !c.revealed && c.chargeState?.active) {
          const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
          auraCards.push({
            isEscalating: true,
            sx,
            sy,
            w: baseCardWidth * p.s.x * persp,
            chargeState: c.chargeState,
          });
        } else if (depth === 0 && c.releaseState) {
          const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
          auraCards.push({
            isEscalating: true,
            sx,
            sy,
            w: baseCardWidth * p.s.x * persp,
            releaseState: c.releaseState,
          });
        } else if (depth === 0 && c.revealed) {
          const [sx, sy, persp] = stageToScreen(p.x.x, p.y.x, p.z.x, vw, vh);
          const cardHBase = baseCardWidth / CARD_ASPECT;
          const rk = RARITY_META[c.def.rarity]?.rank || 3;
          auraCards.push({
            sx,
            sy,
            w: baseCardWidth * p.s.x * persp,
            h: cardHBase * p.s.x * persp,
            rz: p.rz.x,
            rarity: c.def.rarity,
            rank: c.foilVariant ? Math.max(rk, 3) : rk,
          });
        }
      }

      // 按 Z 深度从后往前排列 WebGL 卡牌子层级
      if (cardsContainer && activeList.length) {
        activeList.sort((a, b) => a.pose.z.x - b.pose.z.x);
        for (let i = 0; i < activeList.length; i++) {
          cardsContainer.setChildIndex(activeList[i].view.container, i);
        }
      }

      void topObj;
    }

    return auraCards;
  }

  /* ---------- DOM 悬浮按钮事件绑定 ---------- */
  function bindUiEvents() {
    rackEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('#multiCancelStageBtn')) {
        sound.call('click');
        reset();
        onCancelStaged?.();
        return;
      }
      if (e.target.closest('#multiTearAllBtn')) {
        triggerStagedBurst();
      }
    });

    arenaEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      const inspectBtn = e.target.closest('[data-pool-inspect]');
      if (inspectBtn) {
        sound.call('click');
        onInspectCard?.(inspectBtn.dataset.poolInspect);
        return;
      }
      if (e.target.closest('#multiAgainFiveBtn')) {
        sound.call('click');
        onPullFiveAgain?.();
        return;
      }
      if (e.target.closest('#multiExitStageBtn')) {
        sound.call('click');
        reset();
        onExitToSingle?.();
        return;
      }
      if (e.target.closest('#multiQuickAllBtn')) {
        sound.call('click');
        quickRevealAllRemaining();
        return;
      }
      if (e.target.closest('#multiStackActionBtn')) {
        const topObj = getCurrentTopCardObj();
        if (topObj && !topObj.revealed) {
          startChoreographedTopFlip({ withAutoPressSink: !topObj.isAnticipating });
        } else {
          sendTopStackCardToPool();
        }
      }
    });

    poolEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      const cardBtn = e.target.closest('[data-pool-inspect]');
      if (cardBtn) {
        sound.call('click');
        onInspectCard?.(cardBtn.dataset.poolInspect);
      }
    });
  }

  bindUiEvents();

  return {
    attachPixi,
    resize,
    tick,
    isActive,
    getPhase,
    setHiddenForView,
    stagePacks,
    triggerStagedBurst,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    getCursor,
    reset,
    refreshTicketDisplay() {
      if (phase === 'complete' && session?.mode === 'five') {
        const btn = arenaEl?.querySelector('#multiAgainFiveBtn');
        if (btn) {
          const canFive = getTicketCount() >= 5;
          btn.disabled = !canFive;
          btn.textContent = canFive ? `✦ 再来五连 (余${getTicketCount()}包)` : `库存不足5包 (余${getTicketCount()})`;
        }
      }
    },
  };
}
