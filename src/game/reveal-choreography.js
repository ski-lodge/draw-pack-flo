/**
 * 零剧透分层翻卡演出编排器（单包抽卡台 & 多包实景舞台共用）
 * - 翻开前所有未翻卡保持 100% 未知神秘感
 * - 按下时提供 0.15s 下沉聚光蓄力 -> 松手弹性回弹 -> 连续丝滑的多阶色谱跃迁与光强递增
 * - 支持一键翻开/二次点击瞬间跳过，绝不阻塞速刷体验
 */

export const PRESS_SINK_SEC = 0.15;

export const REVEAL_ESCALATION = {
  common: {
    totalMs: 36,
    steps: [],
  },
  rare: {
    totalMs: 210,
    steps: [{ atMs: 0, rarity: 'rare', rank: 2, intensity: 0.76, tremor: 0.24, vibe: 10 }],
  },
  holo: {
    totalMs: 440,
    steps: [
      { atMs: 0, rarity: 'rare', rank: 2, intensity: 0.65, tremor: 0.28, vibe: 10 },
      { atMs: 200, rarity: 'holo', rank: 3, intensity: 0.98, tremor: 0.62, vibe: 16 },
    ],
  },
  ultra: {
    totalMs: 720,
    steps: [
      { atMs: 0, rarity: 'rare', rank: 2, intensity: 0.60, tremor: 0.26, vibe: 10 },
      { atMs: 210, rarity: 'holo', rank: 3, intensity: 0.88, tremor: 0.58, vibe: 14 },
      { atMs: 430, rarity: 'ultra', rank: 4, intensity: 1.22, tremor: 1.05, vibe: 22 },
    ],
  },
  secret: {
    totalMs: 980,
    steps: [
      { atMs: 0, rarity: 'holo', rank: 3, intensity: 0.72, tremor: 0.38, vibe: 12 },
      { atMs: 290, rarity: 'ultra', rank: 4, intensity: 1.04, tremor: 0.85, vibe: 18 },
      { atMs: 600, rarity: 'secret', rank: 5, intensity: 1.35, tremor: 1.45, vibe: [18, 28, 26] },
    ],
  },
  live: {
    totalMs: 1260,
    steps: [
      { atMs: 0, rarity: 'rare', rank: 2, intensity: 0.62, tremor: 0.28, vibe: 10 },
      { atMs: 240, rarity: 'holo', rank: 3, intensity: 0.86, tremor: 0.56, vibe: 14 },
      { atMs: 520, rarity: 'ultra', rank: 4, intensity: 1.14, tremor: 1.02, vibe: 20 },
      { atMs: 840, rarity: 'live', rank: 6, intensity: 1.48, tremor: 1.72, vibe: [20, 26, 20, 26, 32] },
    ],
  },
};

export function getEscalationPlan(rarity) {
  return REVEAL_ESCALATION[rarity] || REVEAL_ESCALATION.common;
}

export function cancelCardChoreography(cardObj) {
  if (!cardObj) return;
  if (cardObj._choreoTimers && cardObj._choreoTimers.length) {
    for (const id of cardObj._choreoTimers) clearTimeout(id);
    cardObj._choreoTimers.length = 0;
  }
  cardObj.isAnticipating = false;
  cardObj.chargeState = null;
  cardObj.pressState = null;
}

/**
 * 启动单张卡牌的停拍 + 连续丝滑多阶色谱跃迁 + 翻开编排
 * - 全程仅维护一条连续时间线，着色器与粒子层逐帧按平滑进度插值色谱与光强，杜绝阶跃卡顿或暗隙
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
    cancelCardChoreography(cardObj);
    onCommitFlip?.(cardObj);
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
        onCommitFlip?.(cardObj);
      }, plan.totalMs);
      cardObj._choreoTimers.push(tid);
      return;
    }

    const startSec = getClockSec();
    const totalSec = plan.totalMs / 1000;
    const stageRarities = plan.steps.map((s) => s.rarity);
    const stageTimes = plan.steps.map((s) => s.atMs / 1000);
    const first = plan.steps[0];

    // 连续平滑跃迁状态对象：每帧由渲染器与 VFX 连续插值，绝不中断归零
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

    onEscalationStart?.(cardObj, plan);

    plan.steps.forEach((step, idx) => {
      const tid = setTimeout(() => {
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
      }, step.atMs);
      cardObj._choreoTimers.push(tid);
    });

    const endTid = setTimeout(() => {
      if (!isStillValid() || cardObj.revealed) return;
      cancelCardChoreography(cardObj);
      onCommitFlip?.(cardObj);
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
