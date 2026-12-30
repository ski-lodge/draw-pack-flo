/**
 * 通用新功能解锁聚焦引导引擎（Spotlight Feature Onboarding Guide）
 * - 所有新功能/新能力解锁（典藏卡包盒、摇包听声、听声鉴卡、摇包粒子光效等）统一复用此动画引导
 * - 自动定位真实入口按钮边界，渲染柔光镂空聚光圈 + 呼吸脉冲波纹 + 指向气泡卡片，帮助玩家一眼记住入口
 */

export const FEATURE_GUIDE_CATALOG = {
  packBox: {
    key: 'packBox',
    selector: '#packBoxTray',
    badge: '新功能解锁',
    title: '典藏卡包盒 · 柜台上线',
    desc: '可自由切换多包挑选心仪手感；点击标题栏小铜铃还能随时找卡牌店老板聊两句、听秘闻或领惊喜礼。',
    cta: '记住入口',
  },
  shake: {
    key: 'shake',
    selector: '#shakeBtn',
    badge: '新功能解锁 · 听声篇',
    title: '摇包听声验包',
    desc: '拆包前轻点此处（或开启体感摇手机）倾听包内 6 阶稀有度声纹。首次解锁为纯听声模式，达成成就后将进一步解锁粒子光效提示！',
    cta: '去听听看',
  },
  soundChallenge: {
    key: 'soundChallenge',
    selector: '#soundChallengeBtn',
    badge: '新玩法同步开启',
    title: '听声鉴卡 · 声纹试音室',
    desc: '入口位于右侧道具背包下方！每天 3 次纯听觉盲测挑战（无粒子剧透），凭耳辨识神秘试音包赢取丰厚星尘。',
    cta: '我知道了',
  },
  shakeParticles: {
    key: 'shakeParticles',
    selector: '#shakeBtn',
    badge: '成就奖励解锁',
    title: '摇包粒子光效已激活',
    desc: '恭喜达成听声验包成就！今后在主抽卡台摇包验包时，铝箔封口两端将同步绽放对应稀有度色彩的荧光粒子提示。',
    cta: '太棒了',
  },
  grading: {
    key: 'grading',
    selector: '#mTabBinder',
    badge: '新系统解锁 · 品相评级',
    title: '数字黑金标与五档品相',
    desc: '每张卡牌现已拥有独立磨损度与数字评级（10★ / 10 / R10 / 9~1）。进入 3D 展台点击编号行末的评级徽章，可实时切换五档卡面质感、养护降磨或生成鉴卡海报！',
    cta: '我知道了',
  },
  socialHub: {
    key: 'socialHub',
    selector: '#topSocialBtn',
    badge: '新玩法解锁 · 藏友展馆',
    title: '镇馆展柜与好友擦卡',
    desc: '最多陈列 3 张得意藏品供藏友点赞沾欧气，还能发起好友擦卡求助口令互助降磨、冲刺四大趣味收藏榜单！',
    cta: '去逛逛看',
  },
};

export function createFeatureGuideController({
  overlayEl,
  ringEl,
  cardEl,
  badgeEl,
  titleEl,
  descEl,
  stepEl,
  nextBtnEl,
  skipBtnEl,
  onMarkGuided,
  onClickSound,
  onVisibilityChange,
} = {}) {
  let queue = [];
  let activeSpec = null;
  let totalBatch = 0;
  let currentStepNum = 0;
  let highlightedTarget = null;
  let resizeRaf = 0;

  function clearHighlight() {
    if (highlightedTarget) {
      highlightedTarget.classList.remove('feature-guide-target-pulse');
      highlightedTarget = null;
    }
  }

  function positionSpotlight(targetEl) {
    if (!overlayEl || !ringEl || !cardEl || !targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pad = 7;
    const rx = Math.max(4, rect.left - pad);
    const ry = Math.max(4, rect.top - pad);
    const rw = rect.width + pad * 2;
    const rh = rect.height + pad * 2;

    ringEl.style.left = `${rx}px`;
    ringEl.style.top = `${ry}px`;
    ringEl.style.width = `${rw}px`;
    ringEl.style.height = `${rh}px`;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(312, vw - 24);
    cardEl.style.width = `${cardW}px`;

    const cardRect = cardEl.getBoundingClientRect();
    const cardH = cardRect.height || 148;

    // 优先放在目标下方；若下方空间不够则放在上方；若目标靠右则卡片向左让开
    const spaceBelow = vh - (ry + rh) - 22;
    let cardTop = spaceBelow >= cardH + 14 ? ry + rh + 14 : Math.max(16, ry - cardH - 14);
    cardTop = Math.max(16, Math.min(vh - cardH - 16, cardTop));

    const targetCx = rx + rw * 0.5;
    let cardLeft = targetCx - cardW * 0.5;
    if (rect.right > vw - 80 && ry > 84 && ry < vh - 180) {
      // 右侧悬浮工具列：优先贴紧图标左侧展示，绝不挡住图标本身
      const leftBeside = rx - cardW - 14;
      if (leftBeside >= 12) {
        cardLeft = leftBeside;
        cardTop = Math.max(16, Math.min(vh - cardH - 16, ry + rh * 0.5 - cardH * 0.5));
      }
    }
    cardLeft = Math.max(12, Math.min(vw - cardW - 12, cardLeft));

    cardEl.style.left = `${cardLeft}px`;
    cardEl.style.top = `${cardTop}px`;
  }

  function showNext() {
    clearHighlight();
    if (!overlayEl || !queue.length) {
      const wasOpen = Boolean(activeSpec);
      activeSpec = null;
      totalBatch = 0;
      currentStepNum = 0;
      if (overlayEl) overlayEl.hidden = true;
      if (wasOpen) onVisibilityChange?.(false);
      return;
    }

    while (queue.length) {
      const key = queue.shift();
      const spec = FEATURE_GUIDE_CATALOG[key];
      if (!spec) continue;
      const target = document.querySelector(spec.selector);
      if (!target || target.hidden) continue;

      const wasOpen = Boolean(activeSpec);
      activeSpec = spec;
      currentStepNum += 1;
      highlightedTarget = target;
      highlightedTarget.classList.add('feature-guide-target-pulse');

      if (!wasOpen) onVisibilityChange?.(true);

      if (badgeEl) badgeEl.textContent = spec.badge;
      if (titleEl) titleEl.textContent = spec.title;
      if (descEl) descEl.textContent = spec.desc;
      if (stepEl) {
        if (totalBatch > 1) {
          stepEl.textContent = `${currentStepNum} / ${totalBatch}`;
          stepEl.hidden = false;
        } else {
          stepEl.hidden = true;
        }
      }
      if (nextBtnEl) {
        nextBtnEl.textContent = queue.length > 0 ? '下一步 →' : spec.cta || '我知道了';
      }
      if (skipBtnEl) {
        skipBtnEl.hidden = queue.length === 0;
      }

      overlayEl.hidden = false;
      overlayEl.classList.remove('is-open');
      void overlayEl.offsetWidth;
      overlayEl.classList.add('is-open');
      positionSpotlight(target);
      requestAnimationFrame(() => positionSpotlight(target));
      onMarkGuided?.(spec.key);
      return;
    }

    const wasOpen = Boolean(activeSpec);
    activeSpec = null;
    if (overlayEl) overlayEl.hidden = true;
    if (wasOpen) onVisibilityChange?.(false);
  }

  function enqueue(keys = [], { force = false, guidedList = [] } = {}) {
    const doneSet = new Set(guidedList || []);
    const incoming = [];
    for (const k of keys) {
      if (!FEATURE_GUIDE_CATALOG[k]) continue;
      if (!force && doneSet.has(k)) continue;
      if (queue.includes(k) || activeSpec?.key === k) continue;
      incoming.push(k);
    }
    if (!incoming.length) return false;
    queue.push(...incoming);
    if (!activeSpec) {
      totalBatch = queue.length;
      currentStepNum = 0;
      showNext();
    } else {
      totalBatch += incoming.length;
      if (stepEl && totalBatch > 1) {
        stepEl.textContent = `${currentStepNum} / ${totalBatch}`;
        stepEl.hidden = false;
      }
      if (nextBtnEl && queue.length > 0) nextBtnEl.textContent = '下一步 →';
      if (skipBtnEl) skipBtnEl.hidden = queue.length === 0;
    }
    return true;
  }

  function dismissAll() {
    const wasOpen = Boolean(activeSpec);
    clearHighlight();
    for (const k of queue) onMarkGuided?.(k);
    queue = [];
    activeSpec = null;
    totalBatch = 0;
    currentStepNum = 0;
    if (overlayEl) {
      overlayEl.classList.remove('is-open');
      overlayEl.hidden = true;
    }
    if (wasOpen) onVisibilityChange?.(false);
  }

  nextBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    onClickSound?.();
    showNext();
  });

  skipBtnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    onClickSound?.();
    dismissAll();
  });

  overlayEl?.addEventListener('click', (e) => {
    if (e.target === overlayEl || e.target === ringEl) {
      onClickSound?.();
      showNext();
    }
  });

  window.addEventListener('resize', () => {
    if (!activeSpec || !highlightedTarget) return;
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => positionSpotlight(highlightedTarget));
  });

  return {
    enqueue,
    dismissAll,
    isOpen: () => Boolean(activeSpec && overlayEl && !overlayEl.hidden),
  };
}
