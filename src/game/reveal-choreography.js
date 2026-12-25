/**
 * 零剧透分层翻卡演出编排器（单包抽卡台 & 多包实景舞台共用）
 * -----------------------------------------------------------------------------
 * 丝滑跃迁核心机制：
 * 1. 按压蓄力（0.15s）无缝衔接跃迁起光（pressTailDecay 平滑淡出，杜绝暗隙）
 * 2. 颜色/光强/上浮/微震统一由 `sampleEscalationCurve()` 按各阶真实 `atMs` 关键帧做
 *    五次平滑插值（smootherstep）+ 破阶瞬时能量波峰，与 Web Audio 采样级精确时钟 100% 锁定同步
 * 3. 抵达终点翻牌瞬间不直接清零光效，而是转入 `releaseState`（0.36s 余辉贯穿 180°→90°→0° 翻面全程），
 *    与爆光及翻后流光边框无缝交接，彻底消除生硬断档与闪黑
 */

export const PRESS_SINK_SEC = 0.15;
export const RELEASE_TAIL_SEC = 0.36;

export const REVEAL_ESCALATION = {
  common: {
    totalMs: 32,
    steps: [],
  },
  rare: {
    totalMs: 240,
    steps: [{ atMs: 0, rarity: 'rare', rank: 2, intensity: 0.84, tremor: 0.22, vibe: 8 }],
  },
  holo: {
    totalMs: 520,
    steps: [
      { atMs: 0, rarity: 'rare', rank: 2, intensity: 0.68, tremor: 0.24, vibe: 8 },
      { atMs: 225, rarity: 'holo', rank: 3, intensity: 1.04, tremor: 0.56, vibe: 14 },
    ],
  },
  ultra: {
    totalMs: 820,
    steps: [
      { atMs: 0, rarity: 'rare', rank: 2, intensity: 0.62, tremor: 0.22, vibe: 8 },
      { atMs: 220, rarity: 'holo', rank: 3, intensity: 0.92, tremor: 0.54, vibe: 12 },
      { atMs: 475, rarity: 'ultra', rank: 4, intensity: 1.26, tremor: 0.96, vibe: 20 },
    ],
  },
  secret: {
    totalMs: 1120,
    steps: [
      { atMs: 0, rarity: 'holo', rank: 3, intensity: 0.74, tremor: 0.34, vibe: 10 },
      { atMs: 300, rarity: 'ultra', rank: 4, intensity: 1.08, tremor: 0.78, vibe: 16 },
      { atMs: 660, rarity: 'secret', rank: 5, intensity: 1.38, tremor: 1.32, vibe: [16, 26, 24] },
    ],
  },
  live: {
    totalMs: 1420,
    steps: [
      { atMs: 0, rarity: 'rare', rank: 2, intensity: 0.64, tremor: 0.24, vibe: 8 },
      { atMs: 240, rarity: 'holo', rank: 3, intensity: 0.90, tremor: 0.52, vibe: 12 },
      { atMs: 520, rarity: 'ultra', rank: 4, intensity: 1.18, tremor: 0.92, vibe: 18 },
      { atMs: 860, rarity: 'live', rank: 6, intensity: 1.52, tremor: 1.58, vibe: [18, 24, 18, 26, 32] },
    ],
  },
};

export const ESCALATION_RGB_PALETTES = {
  rare: {
    a: [0.22, 0.84, 1.0],
    b: [0.56, 0.94, 1.0],
    c: [0.92, 0.99, 1.0],
    aura: [0.23, 0.85, 1.0],
    mainInt: 0x38bdf8,
    subInt: 0xbae6fd,
    rank: 2,
    mul: 0.98,
  },
  holo: {
    a: [0.68, 0.40, 1.0],
    b: [0.94, 0.56, 1.0],
    c: [0.98, 0.93, 1.0],
    aura: [0.64, 0.42, 1.0],
    mainInt: 0xa855f7,
    subInt: 0xe9d5ff,
    rank: 3,
    mul: 1.14,
  },
  ultra: {
    a: [1.0, 0.82, 0.28],
    b: [0.99, 0.62, 0.16],
    c: [1.0, 0.98, 0.84],
    aura: [1.0, 0.77, 0.20],
    mainInt: 0xffd454,
    subInt: 0xfff4c2,
    rank: 4,
    mul: 1.28,
  },
  secret: {
    a: [0.99, 0.38, 0.92],
    b: [0.30, 0.86, 1.0],
    c: [1.0, 0.94, 0.82],
    aura: [1.0, 0.38, 0.84],
    mainInt: 0xff5cd6,
    subInt: 0xffe28a,
    rank: 5,
    mul: 1.38,
  },
  live: {
    a: [0.02, 0.96, 0.85],
    b: [1.0, 0.42, 0.86],
    c: [0.96, 1.0, 0.98],
    aura: [0.0, 0.96, 0.83],
    mainInt: 0x00f5d4,
    subInt: 0xff66dc,
    rank: 6,
    mul: 1.50,
  },
};

function clamp01(v) {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function smootherstep(v) {
  const t = clamp01(v);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function getEscalationPlan(rarity) {
  return REVEAL_ESCALATION[rarity] || REVEAL_ESCALATION.common;
}

/**
 * 统一采样连续丝滑跃迁曲线（着色器、VFX 光场与 3D 物理上浮共用同一时间源）
 * - 精准对齐 `stageTimes` 关键帧：在每个升阶时刻的 [-0.03s, +0.16s] 窗口内丝滑绽放过渡到下一阶色域
 * - 输出平滑的 `liftNorm` / `tremorAmp` / `breakPulse` / `climaxBoost` 与连续 `isSecretWeight` / `isLiveWeight`
 */
export function sampleEscalationCurve(chargeState, clockSec) {
  if (!chargeState) return null;
  const stages = chargeState.stages?.length ? chargeState.stages : [chargeState.stageRarity || 'rare'];
  const stageTimes =
    chargeState.stageTimes?.length === stages.length
      ? chargeState.stageTimes
      : stages.map((_, i) => (i / Math.max(1, stages.length)) * (chargeState.totalSec || 0.45));
  const totalSec = Math.max(0.14, chargeState.totalSec || 0.45);
  const elapsed = Math.max(0, clockSec - (chargeState.startedAt || 0));
  const u = clamp01(elapsed / totalSec);

  let idx0 = 0;
  let idx1 = 0;
  let blend = 0;
  let breakPulse = 0;

  if (stages.length > 1) {
    // 查找当前处于哪一阶或正跨越哪两个阶的平滑过渡窗
    let activeIdx = 0;
    for (let i = 1; i < stageTimes.length; i++) {
      const tStep = stageTimes[i];
      const lead = 0.032;
      const win = 0.175;
      if (elapsed >= tStep - lead) {
        if (elapsed < tStep - lead + win) {
          idx0 = i - 1;
          idx1 = i;
          blend = smootherstep((elapsed - (tStep - lead)) / win);
          activeIdx = -1;
        } else {
          activeIdx = i;
        }
      }
      // 每次升阶瞬间的平滑能量波峰（零跳变、自然指数回落）
      const dtSince = elapsed - tStep;
      if (dtSince >= -0.02 && dtSince < 0.28) {
        const rise = smootherstep((dtSince + 0.02) / 0.055);
        const decay = Math.exp(-Math.max(0, dtSince - 0.02) * 8.2);
        breakPulse = Math.max(breakPulse, rise * decay);
      }
    }
    if (activeIdx >= 0) {
      idx0 = activeIdx;
      idx1 = activeIdx;
      blend = 0;
    }
  } else {
    const dtSince = elapsed;
    if (dtSince < 0.24) {
      breakPulse = smootherstep(dtSince / 0.05) * Math.exp(-Math.max(0, dtSince - 0.03) * 7.5) * 0.65;
    }
  }

  const p0 = ESCALATION_RGB_PALETTES[stages[idx0]] || ESCALATION_RGB_PALETTES.rare;
  const p1 = ESCALATION_RGB_PALETTES[stages[idx1]] || p0;

  // 起光柔和渐入（前 0.11s 无缝承接按压聚光）+ 终段蓄爆加速爬升
  const easeIn = smootherstep(elapsed / 0.11);
  const climaxWindow = smootherstep((u - 0.78) / 0.22);
  const breath = 0.965 + 0.035 * Math.sin(clockSec * 14.0);
  const surge = easeIn * (0.62 + 0.68 * Math.pow(u, 0.78) + breakPulse * 0.34 + climaxWindow * 0.32) * breath;

  // 物理层平滑连续参数（彻底取代 stepIndex 阶梯跳变）
  const stageProgress = stages.length > 1 ? (idx0 + blend) / (stages.length - 1) : u;
  const liftNorm = easeIn * (0.28 + 0.72 * (stageProgress * 0.65 + u * 0.35) + breakPulse * 0.18 + climaxWindow * 0.16);
  const maxTremor =
    chargeState.finalRarity === 'live'
      ? 1.48
      : chargeState.finalRarity === 'secret'
        ? 1.24
        : chargeState.finalRarity === 'ultra'
          ? 0.92
          : chargeState.finalRarity === 'holo'
            ? 0.56
            : 0.24;
  const tremorAmp = easeIn * (0.14 + 0.86 * Math.pow(u, 1.15)) * maxTremor * (1 + breakPulse * 0.28);

  // 按压释放过渡残光（0.18s 内由纯白聚光平滑融化进稀有度色谱，杜绝暗隙）
  const pressHandover = Math.max(0, 1 - smootherstep(elapsed / 0.18));

  return {
    u,
    elapsed,
    p0,
    p1,
    blend,
    surge,
    breakPulse,
    climaxWindow,
    liftNorm,
    tremorAmp,
    pressHandover,
    rank: p0.rank + (p1.rank - p0.rank) * blend,
    mul: p0.mul + (p1.mul - p0.mul) * blend,
    isSecretWeight: (stages[idx0] === 'secret' ? 1 - blend : 0) + (stages[idx1] === 'secret' ? blend : 0),
    isLiveWeight: (stages[idx0] === 'live' ? 1 - blend : 0) + (stages[idx1] === 'live' ? blend : 0),
  };
}

/**
 * 翻牌瞬间的平滑释放尾光采样（0.36s 贯穿翻面 180°→90°→0°，让蓄能光场自然融解进爆光与流光边框）
 */
export function sampleReleaseTail(releaseState, clockSec) {
  if (!releaseState) return null;
  const dur = Math.max(0.16, releaseState.durationSec || RELEASE_TAIL_SEC);
  const elapsed = Math.max(0, clockSec - (releaseState.startedAt || 0));
  if (elapsed >= dur) return null;
  const u = clamp01(elapsed / dur);
  const fade = Math.pow(1 - u, 1.85);
  const pal = ESCALATION_RGB_PALETTES[releaseState.finalRarity] || ESCALATION_RGB_PALETTES.rare;
  return {
    u,
    fade,
    pal,
    expand: 1 + u * 0.42,
    isSecretWeight: releaseState.finalRarity === 'secret' ? 1 : 0,
    isLiveWeight: releaseState.finalRarity === 'live' ? 1 : 0,
  };
}

export function cancelCardChoreography(cardObj, { keepRelease = false, resolveAudio = false } = {}) {
  if (!cardObj) return;
  if (cardObj._choreoTimers && cardObj._choreoTimers.length) {
    for (const id of cardObj._choreoTimers) clearTimeout(id);
    cardObj._choreoTimers.length = 0;
  }
  if (cardObj._escalationAudioHandle) {
    try {
      if (resolveAudio) cardObj._escalationAudioHandle.resolve?.();
      else cardObj._escalationAudioHandle.cancel?.();
    } catch {}
    cardObj._escalationAudioHandle = null;
  }
  cardObj.isAnticipating = false;
  cardObj.chargeState = null;
  cardObj.pressState = null;
  if (!keepRelease) {
    cardObj.releaseState = null;
  }
}

/**
 * 启动单张卡牌的按压下沉 + 连续丝滑多阶色谱跃迁 + 翻开编排
 */
export function runCardFlipChoreography(
  cardObj,
  {
    instant = false,
    prefersReducedMotion = false,
    getClockSec = () => performance.now() / 1000,
    isStillValid = () => true,
    onPressSinkStart = null,
    onRebound = null,
    onEscalationStart = null,
    onStageStep = null,
    onCommitFlip = null,
    withAutoPressSink = false,
  } = {}
) {
  if (!cardObj || cardObj.revealed) return;

  if (instant || prefersReducedMotion || cardObj.isAnticipating) {
    const wasAnticipating = Boolean(cardObj.isAnticipating);
    cancelCardChoreography(cardObj, { keepRelease: false, resolveAudio: false });
    onCommitFlip?.(cardObj, { fromEscalation: wasAnticipating });
    return;
  }

  const rarity = cardObj.def?.rarity || 'common';
  const plan = getEscalationPlan(rarity);
  cardObj._choreoTimers = cardObj._choreoTimers || [];
  cardObj.isAnticipating = true;

  const startEscalation = () => {
    if (!isStillValid() || cardObj.revealed) {
      cancelCardChoreography(cardObj);
      return;
    }
    cardObj.pressState = null;
    onRebound?.(cardObj);

    if (plan.steps.length === 0) {
      const tid = setTimeout(() => {
        if (!isStillValid() || cardObj.revealed) return;
        cancelCardChoreography(cardObj);
        onCommitFlip?.(cardObj, { fromEscalation: false });
      }, plan.totalMs);
      cardObj._choreoTimers.push(tid);
      return;
    }

    const startSec = getClockSec();
    const totalSec = plan.totalMs / 1000;
    const stageRarities = plan.steps.map((s) => s.rarity);
    const stageTimes = plan.steps.map((s) => s.atMs / 1000);
    const first = plan.steps[0];

    cardObj.chargeState = {
      active: true,
      startedAt: startSec,
      totalSec,
      stages: stageRarities,
      stageTimes,
      finalRarity: rarity,
      stageRarity: first.rarity,
      stageRank: first.rank,
      intensity: first.intensity,
      tremor: first.tremor,
      stepIndex: 0,
    };

    const audioHandle = onEscalationStart?.(cardObj, plan);
    if (audioHandle) {
      cardObj._escalationAudioHandle = audioHandle;
    }

    plan.steps.forEach((step, idx) => {
      const fireStep = () => {
        if (!isStillValid() || cardObj.revealed || !cardObj.chargeState) return;
        cardObj.chargeState.stageRarity = step.rarity;
        cardObj.chargeState.stageRank = step.rank;
        cardObj.chargeState.intensity = step.intensity;
        cardObj.chargeState.tremor = step.tremor;
        cardObj.chargeState.stepIndex = idx;
        try {
          if (step.vibe) navigator.vibrate?.(step.vibe);
        } catch {}
        onStageStep?.(cardObj, step, idx);
      };
      if (step.atMs <= 0) {
        fireStep();
      } else {
        const tid = setTimeout(fireStep, step.atMs);
        cardObj._choreoTimers.push(tid);
      }
    });

    const endTid = setTimeout(() => {
      if (!isStillValid() || cardObj.revealed) return;
      const nowSec = getClockSec();
      // 保留 0.36s 释放尾光，让蓄能光场无缝贯穿翻面旋转交接至翻后流光与爆光
      cardObj.releaseState = {
        startedAt: nowSec,
        durationSec: RELEASE_TAIL_SEC,
        finalRarity: rarity,
      };
      cancelCardChoreography(cardObj, { keepRelease: true, resolveAudio: true });
      onCommitFlip?.(cardObj, { fromEscalation: true });
    }, plan.totalMs);
    cardObj._choreoTimers.push(endTid);
  };

  if (withAutoPressSink) {
    cardObj.pressState = {
      active: true,
      downAt: getClockSec(),
    };
    onPressSinkStart?.(cardObj);
    const sinkTid = setTimeout(startEscalation, Math.round(PRESS_SINK_SEC * 1000));
    cardObj._choreoTimers.push(sinkTid);
  } else {
    startEscalation();
  }
}
