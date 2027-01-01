/**
 * 移动端手机推送信标式统一通知中心（顶部下滑弹出 + 叠加排队 + 独立成就通道）
 * - 所有通知（系统提示、高罕出货、心愿达成、店老板对话、每日首签）统一走顶部手机通知样式
 * - 多条同时触发时采用「前方主卡 + 后方叠层预览（最多露 2 层）」队列：
 *   1. 仅最前方主卡倒计时，避免多条同时出现又同时消失
 *   2. 叠层仅向下延展 ~17px，杜绝堆叠过长遮挡中间卡包/卡牌
 *   3. 错峰入场 + 逐条上滑离场并平滑递补下一条，支持点击/上滑手动关闭
 * - 成就通知（#achToast）保持原有样式与独立队列：
 *   1. 无其他通知时在顶部按原位置出现
 *   2. 有其他通知展示时，自动实时贴靠在通知叠层下方 10px 处，零遮挡零重叠
 */

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

const MAX_VISIBLE_DECK = 3;
const MAX_PENDING_QUEUE = 4;
const STAGGER_MS = 150;
const EXIT_ANIM_MS = 250;
const ACH_EXIT_MS = 280;
const SOUND_COOLDOWN_MS = 650;

const ICON_SVG = {
  default:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 2.2 12.2 7.8 17.8 10 12.2 12.2 10 17.8 7.8 12.2 2.2 10 7.8 7.8Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>',
  ultra:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 2 12.4 7.3 18 8.1 13.9 12 14.9 17.6 10 14.9 5.1 17.6 6.1 12 2 8.1 7.6 7.3Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  secret:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 2.1 16.5 7.4 10 17.9 3.5 7.4Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><path d="M3.8 7.5h12.4M10 2.3l2.2 5.2L10 17.5 7.8 7.5Z" fill="none" stroke="currentColor" stroke-width="1.15" stroke-opacity="0.72"/></svg>',
  live:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 1.8 12.1 7.9 18.2 10 12.1 12.1 10 18.2 7.9 12.1 1.8 10 7.9 7.9Z" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="15.4" cy="4.6" r="1.4" fill="currentColor"/><circle cx="4.6" cy="15.4" r="1.15" fill="currentColor"/></svg>',
  wish:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M10 16.8s-6-3.7-7.2-7.5C1.9 6.5 3.6 4 6.2 4c1.6 0 3 .9 3.8 2.2C10.8 4.9 12.2 4 13.8 4c2.6 0 4.3 2.5 3.4 5.3-1.2 3.8-7.2 7.5-7.2 7.5Z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>',
  god:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M3.2 14.6 4.6 6.4 8 9.8 10 4.2 12 9.8 15.4 6.4 16.8 14.6Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M4.2 16.8h11.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  fortune:
    '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><rect x="4.6" y="2.4" width="10.8" height="15.2" rx="2.4" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.45"/><path d="M7.6 6.6h4.8M7.6 10h4.8M8.4 13.4h3.2" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>',
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createNotificationCenter({
  stackRootEl,
  achToastEl,
  achKickerEl,
  achTitleEl,
  achMoreEl,
  prefersReducedMotion = false,
  onPlaySound = null,
  onShopkeeperAction = null,
  onVisibilityChange = null,
} = {}) {
  let seq = 0;
  let lastChimeAt = 0;
  let lastEnqueueAt = 0;
  let staggerDepth = 0;

  // 推送通知队列：items[0] 为最前方主卡（仅此项运行倒计时），items[1..2] 作为叠层预览露出
  const visibleItems = []; // [{ id, kind, ..., el, entered, exiting }]
  const pendingQueue = []; // 超出 MAX_VISIBLE_DECK 的待入栈通知
  let frontTimer = null;
  let frontTimerItemId = null;

  // 成就独立队列（使用原有 #achToast 视觉元素）
  const achQueue = [];
  let activeAch = null;
  let achHideTimer = null;
  let achExitTimer = null;

  const deckEl = document.createElement('div');
  deckEl.className = 'm-notify-deck';
  if (stackRootEl) {
    stackRootEl.innerHTML = '';
    stackRootEl.appendChild(deckEl);
  }

  let observedFrontEl = null;
  let resizeObserver = null;
  if (typeof ResizeObserver === 'function' && stackRootEl) {
    resizeObserver = new ResizeObserver(() => {
      syncDeckLayout();
    });
  }

  function playNotifySound(variant = 'default', { force = false } = {}) {
    const now = performance.now();
    if (!force && now - lastChimeAt < SOUND_COOLDOWN_MS) return;
    lastChimeAt = now;
    onPlaySound?.(variant);
  }

  function notifyVisibilityChanged() {
    const hasPush = visibleItems.some((it) => !it.exiting);
    const hasAch = Boolean(activeAch && achToastEl && !achToastEl.hidden);
    document.body.classList.toggle('has-top-toast', hasPush || hasAch);
    document.body.classList.toggle('has-mobile-notify', hasPush);
    onVisibilityChange?.({ hasPush, hasAch });
  }

  function syncAchOffset(measuredTotalH = null) {
    if (!achToastEl) return;
    const activeVisible = visibleItems.filter((it) => !it.exiting);
    if (!activeVisible.length || !stackRootEl) {
      achToastEl.classList.remove('is-below-notify');
      achToastEl.style.removeProperty('--ach-dynamic-top');
      return;
    }
    const frontEl = activeVisible[0]?.el;
    if (!frontEl) return;
    const peekCount = Math.min(2, Math.max(0, activeVisible.length - 1));
    const peekExtra = peekCount === 2 ? 17 : peekCount === 1 ? 9 : 0;
    const totalH =
      typeof measuredTotalH === 'number' && measuredTotalH > 0
        ? measuredTotalH
        : Math.max(54, Math.ceil(frontEl.offsetHeight || frontEl.scrollHeight || 64)) + peekExtra;
    const deckTop = deckEl.getBoundingClientRect().top;
    const bottomPx = Math.ceil(deckTop + totalH);
    if (bottomPx > 12) {
      achToastEl.classList.add('is-below-notify');
      achToastEl.style.setProperty('--ach-dynamic-top', `${bottomPx + 10}px`);
    }
  }

  function syncDeckLayout() {
    const activeVisible = visibleItems.filter((it) => !it.exiting);
    const frontItem = activeVisible[0] || null;
    const frontEl = frontItem?.el || null;

    if (resizeObserver && observedFrontEl !== frontEl) {
      if (observedFrontEl) resizeObserver.unobserve(observedFrontEl);
      observedFrontEl = frontEl;
      if (observedFrontEl) resizeObserver.observe(observedFrontEl);
    }

    const totalPendingCount = Math.max(0, activeVisible.length - 1 + pendingQueue.length);

    activeVisible.forEach((item, pos) => {
      if (!item.el) return;
      item.el.dataset.stackPos = String(pos);
      const countEl = item.el.querySelector('.m-notify-queue-count');
      if (countEl) {
        if (pos === 0 && totalPendingCount > 0) {
          countEl.textContent = `+${totalPendingCount} 条`;
          countEl.hidden = false;
        } else {
          countEl.hidden = true;
        }
      }
    });

    const frontH = frontEl ? Math.max(54, Math.ceil(frontEl.scrollHeight || frontEl.offsetHeight)) : 0;
    const peekCount = Math.min(2, Math.max(0, activeVisible.length - 1));
    const totalH = activeVisible.length ? frontH + (peekCount === 2 ? 17 : peekCount === 1 ? 9 : 0) : 0;
    deckEl.style.setProperty('--m-front-h', `${Math.max(54, frontH)}px`);
    deckEl.style.height = `${totalH}px`;

    if (stackRootEl) {
      stackRootEl.classList.toggle('has-items', visibleItems.length > 0);
    }

    syncAchOffset(totalH);
    notifyVisibilityChanged();
  }

  function computeEffectiveDuration(item) {
    const hasWaiting = visibleItems.filter((it) => !it.exiting).length > 1 || pendingQueue.length > 0;
    const base = item.durationMs || 2600;
    if (!hasWaiting) return base;
    // 多条排队时保持独立阅读窗口但略微收紧纯短提示，确保队列流畅不拖沓且永不同时消失
    if (item.kind === 'shopkeeper') {
      return clamp(Math.round(base * 0.82), 2600, 6200);
    }
    if (item.kind === 'fortune') {
      return clamp(Math.round(base * 0.78), 3200, 4800);
    }
    return clamp(Math.round(base * 0.8), 1850, 2700);
  }

  function scheduleFrontTimer() {
    const activeVisible = visibleItems.filter((it) => !it.exiting);
    const front = activeVisible[0] || null;
    if (!front) {
      clearTimeout(frontTimer);
      frontTimer = null;
      frontTimerItemId = null;
      return;
    }
    if (frontTimerItemId === front.id && frontTimer) return;
    clearTimeout(frontTimer);
    frontTimerItemId = front.id;
    const ms = computeEffectiveDuration(front);
    frontTimer = setTimeout(() => {
      dismissItem(front.id, { userTriggered: false });
    }, ms);
  }

  function bindCardInteractions(cardEl, item) {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let deltaX = 0;
    let deltaY = 0;
    let axis = null; // 'x' | 'y' | null
    let dragging = false;
    let activePointerId = null;
    let suppressNextClick = false;

    cardEl.addEventListener('pointerdown', (e) => {
      if (cardEl.dataset.stackPos !== '0') return;
      if (e.target.closest('button')) return;
      dragging = true;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startTime = performance.now();
      deltaX = 0;
      deltaY = 0;
      axis = null;
      suppressNextClick = false;
      cardEl.classList.add('is-dragging');
      try {
        cardEl.setPointerCapture?.(e.pointerId);
      } catch {}
    });

    cardEl.addEventListener('pointermove', (e) => {
      if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      const rawDx = e.clientX - startX;
      const rawDy = e.clientY - startY;
      if (!axis && Math.hypot(rawDx, rawDy) > 6) {
        axis = Math.abs(rawDx) > Math.abs(rawDy) * 1.12 ? 'x' : 'y';
        suppressNextClick = true;
      }
      if (axis === 'x') {
        deltaX = Math.min(14, rawDx);
        deltaY = 0;
        const dragX = deltaX < 0 ? deltaX : deltaX * 0.25;
        const fade = deltaX < 0 ? clamp(1 + deltaX / 220, 0.28, 1) : 1;
        cardEl.style.transform = `translate3d(${dragX}px, 0, 0)`;
        cardEl.style.opacity = String(fade);
      } else if (axis === 'y') {
        deltaY = Math.min(14, rawDy);
        deltaX = 0;
        const dragY = deltaY < 0 ? deltaY : deltaY * 0.22;
        const fade = deltaY < 0 ? clamp(1 + deltaY / 95, 0.32, 1) : 1;
        cardEl.style.transform = `translate3d(0, ${dragY}px, 0)`;
        cardEl.style.opacity = String(fade);
      }
    });

    const endDrag = (e) => {
      if (!dragging) return;
      if (activePointerId !== null && e?.pointerId !== undefined && e.pointerId !== activePointerId) return;
      dragging = false;
      try {
        if (activePointerId !== null) cardEl.releasePointerCapture?.(activePointerId);
      } catch {}
      activePointerId = null;
      cardEl.classList.remove('is-dragging');

      const dt = Math.max(16, performance.now() - startTime);
      const vx = deltaX / dt;
      const vy = deltaY / dt;
      const dismissUp = axis === 'y' && (deltaY <= -22 || (deltaY <= -12 && vy < -0.35));
      const dismissLeft = axis === 'x' && (deltaX <= -48 || (deltaX <= -22 && vx < -0.4));

      if (dismissLeft) {
        suppressNextClick = true;
        cardEl.style.transform = '';
        cardEl.style.opacity = '';
        dismissItem(item.id, { userTriggered: true, direction: 'left' });
        return;
      }
      if (dismissUp) {
        suppressNextClick = true;
        cardEl.style.transform = '';
        cardEl.style.opacity = '';
        dismissItem(item.id, { userTriggered: true, direction: 'up' });
        return;
      }

      cardEl.style.transform = '';
      cardEl.style.opacity = '';
    };

    cardEl.addEventListener('pointerup', endDrag);
    cardEl.addEventListener('pointercancel', endDrag);

    cardEl.addEventListener('click', (e) => {
      if (cardEl.dataset.stackPos !== '0') return;
      const cta = e.target.closest('[data-notify-action="reopen"]');
      if (cta) {
        e.stopPropagation();
        dismissItem(item.id, { userTriggered: true, direction: 'up' });
        onShopkeeperAction?.(item);
        return;
      }
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 8) {
        dismissItem(item.id, { userTriggered: true, direction: 'up' });
      }
    });
  }

  function buildCardElement(item) {
    const el = document.createElement('article');
    el.className = 'm-notify-card';
    el.dataset.kind = item.kind;
    el.dataset.tier = item.tier || 'default';
    if (item.mood) el.dataset.mood = item.mood;
    if (item.fortuneTier) el.dataset.fortuneTier = item.fortuneTier;
    el.dataset.notifyId = String(item.id);
    el.setAttribute('role', 'status');

    let iconHtml = '';
    let senderText = '';
    let badgeHtml = '';
    let bodyText = '';
    let extraHtml = '';

    if (item.kind === 'shopkeeper') {
      iconHtml = '<span class="m-notify-icon is-shopkeeper" aria-hidden="true">店</span>';
      senderText = '店老板';
      if (item.badge) {
        badgeHtml = `<span class="m-notify-pill is-mood">${escapeHtml(item.badge)}</span>`;
      }
      bodyText = item.text || '';
      if (item.rewardLabel) {
        extraHtml += `<div class="m-notify-reward">✦ 获得 ${escapeHtml(item.rewardLabel)}</div>`;
      }
      if (item.actionLabel) {
        extraHtml += `<div class="m-notify-actions"><button type="button" class="m-notify-cta" data-notify-action="reopen">${escapeHtml(item.actionLabel)}</button></div>`;
      }
    } else if (item.kind === 'fortune') {
      iconHtml = `<span class="m-notify-icon is-fortune" aria-hidden="true">${ICON_SVG.fortune}</span>`;
      senderText = '今日首签';
      if (item.seal) {
        badgeHtml = `<span class="m-notify-pill is-fortune">${escapeHtml(item.seal)}</span>`;
      }
      bodyText = item.text || '';
    } else {
      const iconKey = ICON_SVG[item.tier] ? item.tier : 'default';
      iconHtml = `<span class="m-notify-icon is-${iconKey}" aria-hidden="true">${ICON_SVG[iconKey]}</span>`;
      senderText = item.kicker || 'PRISM 典藏';
      bodyText = item.title || '';
    }

    el.innerHTML = `
      ${iconHtml}
      <div class="m-notify-content">
        <div class="m-notify-head">
          <span class="m-notify-sender">${escapeHtml(senderText)}</span>
          ${badgeHtml}
          <span class="m-notify-meta">
            <span class="m-notify-queue-count" hidden></span>
            <span class="m-notify-time">刚刚</span>
          </span>
        </div>
        <p class="m-notify-body">${escapeHtml(bodyText)}</p>
        ${extraHtml}
      </div>
    `;

    bindCardInteractions(el, item);
    return el;
  }

  function mountIntoDeck(item, { staggerMs = 0, playSound = true } = {}) {
    const el = buildCardElement(item);
    item.el = el;
    item.exiting = false;

    const targetPos = visibleItems.filter((it) => !it.exiting).length;
    el.dataset.stackPos = String(targetPos);
    el.classList.add('is-entering');
    visibleItems.push(item);
    deckEl.appendChild(el);

    const activate = () => {
      if (item.exiting || !el.isConnected) return;
      void el.offsetWidth;
      el.classList.remove('is-entering');
      el.classList.add('is-entered');
      if (playSound && !item.silentSound) {
        playNotifySound(item.soundVariant || 'default');
      }
      syncDeckLayout();
      scheduleFrontTimer();
    };

    if (staggerMs > 0 && !prefersReducedMotion) {
      item._enterTid = setTimeout(activate, staggerMs);
    } else {
      requestAnimationFrame(activate);
    }

    syncDeckLayout();
  }

  function pumpPendingIntoDeck() {
    while (visibleItems.filter((it) => !it.exiting).length < MAX_VISIBLE_DECK && pendingQueue.length > 0) {
      const next = pendingQueue.shift();
      mountIntoDeck(next, { staggerMs: 0, playSound: false });
    }
  }

  function dismissItem(itemId, { immediate = false, userTriggered = false, direction = 'up' } = {}) {
    const idx = visibleItems.findIndex((it) => it.id === itemId);
    if (idx < 0) return;
    const item = visibleItems[idx];
    if (item.exiting) return;
    item.exiting = true;
    clearTimeout(item._enterTid);

    const wasFront = frontTimerItemId === itemId;
    if (wasFront) {
      clearTimeout(frontTimer);
      frontTimer = null;
      frontTimerItemId = null;
    }

    const finalizeRemoval = () => {
      const removeIdx = visibleItems.indexOf(item);
      if (removeIdx >= 0) visibleItems.splice(removeIdx, 1);
      item.el?.remove();
      pumpPendingIntoDeck();
      syncDeckLayout();
      const nextFront = visibleItems.find((it) => !it.exiting);
      if (nextFront) {
        if (!userTriggered && !nextFront.silentSound) {
          playNotifySound('promote');
        }
        scheduleFrontTimer();
      }
    };

    if (immediate || prefersReducedMotion || !item.el) {
      finalizeRemoval();
      return;
    }

    // 立即让后方叠层开始向前平滑递补，避免退出后出现空白停顿
    item.el.classList.add(direction === 'left' ? 'is-leaving-left' : 'is-leaving');
    item.el.style.pointerEvents = 'none';
    pumpPendingIntoDeck();
    syncDeckLayout();
    const nextFront = visibleItems.find((it) => !it.exiting);
    if (nextFront) {
      if (!userTriggered && !nextFront.silentSound) {
        playNotifySound('promote');
      }
      scheduleFrontTimer();
    }

    setTimeout(() => {
      const removeIdx = visibleItems.indexOf(item);
      if (removeIdx >= 0) visibleItems.splice(removeIdx, 1);
      item.el?.remove();
      syncDeckLayout();
    }, EXIT_ANIM_MS);
  }

  function isDuplicateRecent(spec) {
    const key = `${spec.kind}|${spec.kicker || ''}|${spec.title || ''}|${spec.text || ''}`;
    const check = (it) =>
      !it.exiting && `${it.kind}|${it.kicker || ''}|${it.title || ''}|${it.text || ''}` === key;
    return visibleItems.some(check) || pendingQueue.some(check);
  }

  function pushNotification(spec) {
    if (!spec || !stackRootEl) return null;
    if (isDuplicateRecent(spec)) return null;

    const now = performance.now();
    if (now - lastEnqueueAt < 220) {
      staggerDepth = Math.min(4, staggerDepth + 1);
    } else {
      staggerDepth = 0;
    }
    lastEnqueueAt = now;

    const item = {
      id: ++seq,
      ...spec,
    };

    const activeCount = visibleItems.filter((it) => !it.exiting).length;
    if (activeCount < MAX_VISIBLE_DECK) {
      const delay = activeCount === 0 ? 0 : staggerDepth * STAGGER_MS;
      mountIntoDeck(item, { staggerMs: delay, playSound: true });
    } else {
      // 队列过长时淘汰最旧的普通提示，防止新手期或连续操作造成通知堆叠轰炸
      if (pendingQueue.length >= MAX_PENDING_QUEUE) {
        const dropIdx = pendingQueue.findIndex((q) => q.kind === 'banner' && q.tier !== 'live' && q.tier !== 'secret' && q.tier !== 'wish');
        if (dropIdx >= 0) pendingQueue.splice(dropIdx, 1);
        else pendingQueue.shift();
      }
      pendingQueue.push(item);
      syncDeckLayout();
    }
    return item.id;
  }

  function dismissByKind(kind, { immediate = false } = {}) {
    for (let i = pendingQueue.length - 1; i >= 0; i--) {
      if (pendingQueue[i].kind === kind) pendingQueue.splice(i, 1);
    }
    const matches = visibleItems.filter((it) => !it.exiting && it.kind === kind);
    matches.forEach((it) => dismissItem(it.id, { immediate, userTriggered: true }));
    syncDeckLayout();
  }

  function clearAllPush({ immediate = true } = {}) {
    pendingQueue.length = 0;
    clearTimeout(frontTimer);
    frontTimer = null;
    frontTimerItemId = null;
    const copy = [...visibleItems];
    copy.forEach((it) => dismissItem(it.id, { immediate, userTriggered: true }));
    syncDeckLayout();
  }

  /* ---------- 独立成就浮标通道（无其他通知时按原顶部位置出现；有通知时自动紧贴通知下方） ---------- */
  function hideAchImmediate() {
    clearTimeout(achHideTimer);
    clearTimeout(achExitTimer);
    if (achToastEl) {
      achToastEl.hidden = true;
      achToastEl.classList.remove('is-showing', 'is-leaving');
    }
    activeAch = null;
    notifyVisibilityChanged();
  }

  function dismissActiveAch({ pumpNext = true, immediate = false } = {}) {
    clearTimeout(achHideTimer);
    clearTimeout(achExitTimer);
    if (!achToastEl || achToastEl.hidden) {
      activeAch = null;
      if (pumpNext) pumpAchQueue();
      notifyVisibilityChanged();
      return;
    }
    const finalize = () => {
      achToastEl.hidden = true;
      achToastEl.classList.remove('is-showing', 'is-leaving');
      activeAch = null;
      notifyVisibilityChanged();
      if (pumpNext && achQueue.length > 0) {
        achExitTimer = setTimeout(pumpAchQueue, immediate ? 0 : 120);
      }
    };
    if (immediate || prefersReducedMotion) {
      finalize();
      return;
    }
    achToastEl.classList.add('is-leaving');
    achExitTimer = setTimeout(finalize, ACH_EXIT_MS);
  }

  function presentAch(item) {
    if (!item || !achToastEl) return;
    clearTimeout(achHideTimer);
    clearTimeout(achExitTimer);

    achToastEl.dataset.tier = item.tier || 'bronze';
    if (achKickerEl) achKickerEl.textContent = item.kicker || '成就达成 · 可领取';
    if (achTitleEl) achTitleEl.textContent = item.title || '隐藏成就';
    if (achMoreEl) {
      if (item.moreCount > 0) {
        achMoreEl.textContent = `+${item.moreCount}`;
        achMoreEl.hidden = false;
      } else {
        achMoreEl.hidden = true;
      }
    }

    syncAchOffset();
    achToastEl.hidden = false;
    achToastEl.classList.remove('is-showing', 'is-leaving');
    void achToastEl.offsetWidth;
    achToastEl.classList.add('is-showing');
    activeAch = item;
    playNotifySound('achievement');
    notifyVisibilityChanged();

    achHideTimer = setTimeout(() => {
      dismissActiveAch({ pumpNext: true });
    }, item.durationMs || 2800);
  }

  function pumpAchQueue() {
    if (activeAch || achQueue.length === 0) return;
    const next = achQueue.shift();
    presentAch(next);
  }

  const ACH_TIER_WEIGHT = { bronze: 1, silver: 2, gold: 3, aurora: 4 };

  function enqueueAchievements(items = []) {
    if (!Array.isArray(items) || !items.length) return;
    const valid = items.filter((it) => it && it.title);
    if (!valid.length) return;

    // 同一波次同时达成多项成就时，智能聚合为 1 条最高阶提示 + "+N" 数量角标，避免新手期连续连弹刷屏
    const sorted = [...valid].sort(
      (a, b) => (ACH_TIER_WEIGHT[b.tier] || 0) - (ACH_TIER_WEIGHT[a.tier] || 0)
    );
    const lead = {
      ...sorted[0],
      moreCount: Math.max(Number(sorted[0].moreCount) || 0, sorted.length - 1),
    };

    if (activeAch && achToastEl && !achToastEl.hidden) {
      // 若当前已有一条成就正在展示，直接累加到 "+N" 计数上，不再二次打断
      if (activeAch.id === lead.id && sorted.length === 1) return;
      const addCount = sorted.filter((x) => x.id !== activeAch.id).length;
      if (addCount > 0) {
        activeAch.moreCount = (Number(activeAch.moreCount) || 0) + addCount;
        if (achMoreEl) {
          achMoreEl.textContent = `+${activeAch.moreCount}`;
          achMoreEl.hidden = false;
        }
      }
      return;
    }

    if (achQueue.length > 0) {
      const head = achQueue[0];
      const addCount = sorted.filter((x) => x.id !== head.id).length;
      head.moreCount = (Number(head.moreCount) || 0) + addCount;
      return;
    }

    achQueue.push(lead);
    pumpAchQueue();
  }

  window.addEventListener('resize', syncDeckLayout, { passive: true });

  return {
    pushBanner({ kicker = '', title = '', tier = 'ultra', durationMs = 2600, silentSound = false } = {}) {
      const soundVariant =
        tier === 'live' || tier === 'secret' || tier === 'ultra' || tier === 'wish' || tier === 'god'
          ? 'high'
          : 'default';
      return pushNotification({
        kind: 'banner',
        kicker,
        title,
        tier,
        durationMs,
        soundVariant,
        silentSound,
      });
    },
    pushShopkeeper({
      text = '',
      badge = '',
      mood = 'normal',
      rewardLabel = '',
      actionLabel = '',
      durationMs = 4200,
      silentSound = false,
    } = {}) {
      return pushNotification({
        kind: 'shopkeeper',
        text,
        badge,
        mood,
        tier: mood || 'normal',
        rewardLabel,
        actionLabel,
        durationMs,
        soundVariant: 'shopkeeper',
        silentSound,
      });
    },
    pushFortune({ seal = '', text = '', fortuneTier = 'good', durationMs = 5600 } = {}) {
      return pushNotification({
        kind: 'fortune',
        seal,
        text,
        fortuneTier,
        tier: 'fortune',
        durationMs,
        soundVariant: 'fortune',
      });
    },
    enqueueAchievements,
    dismissByKind,
    clearAllPush,
    dismissActiveAch,
    hideAll({ immediate = true } = {}) {
      clearAllPush({ immediate });
      achQueue.length = 0;
      hideAchImmediate();
    },
    hasAnyVisible() {
      return visibleItems.some((it) => !it.exiting) || Boolean(activeAch && achToastEl && !achToastEl.hidden);
    },
    hasPushVisible() {
      return visibleItems.some((it) => !it.exiting);
    },
    hasKindVisible(kind) {
      return visibleItems.some((it) => !it.exiting && it.kind === kind);
    },
    syncLayout: syncDeckLayout,
  };
}
