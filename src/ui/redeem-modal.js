/**
 * 礼盒 / 活动兑换码核销弹窗与 ?redeem=CODE 深链自动接力控制器
 * - 支持直接扫描实体礼盒二维码（?redeem=CODE 或 ?code=CODE），自动清理地址栏并缓存至 sessionStorage
 * - 游客扫码或未登录时提示并一键跳转登录；登录完成后自动弹出核销弹窗并回填兑换码
 * - 核销成功后即时入账补充包、星尘、道具、典藏卡与卡包白名单解锁，全程纯中文结果反馈
 */

import { buildAttachmentChips, formatGrantedSummaryText } from './mail-inbox.js';

const PENDING_REDEEM_KEY = 'prism_pending_redeem_code';

export function consumePendingRedeemCodeFromUrl() {
  try {
    const url = new URL(window.location.href);
    const sp = url.searchParams;
    const raw = sp.get('redeem') || sp.get('code') || '';
    const cleaned = String(raw).trim().toUpperCase();
    if (!cleaned) return getPendingRedeemCode();

    sp.delete('redeem');
    sp.delete('code');
    const cleanSearch = sp.toString();
    const cleanUrl = url.pathname + (cleanSearch ? `?${cleanSearch}` : '') + url.hash;
    window.history.replaceState({}, '', cleanUrl);

    setPendingRedeemCode(cleaned);
    return cleaned;
  } catch {
    return getPendingRedeemCode();
  }
}

export function setPendingRedeemCode(code) {
  const cleaned = String(code || '').trim().toUpperCase();
  try {
    if (cleaned) sessionStorage.setItem(PENDING_REDEEM_KEY, cleaned);
    else sessionStorage.removeItem(PENDING_REDEEM_KEY);
  } catch {}
}

export function getPendingRedeemCode() {
  try {
    return String(sessionStorage.getItem(PENDING_REDEEM_KEY) || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export function clearPendingRedeemCode() {
  try {
    sessionStorage.removeItem(PENDING_REDEEM_KEY);
  } catch {}
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createRedeemModalController({
  cloudSync,
  modalEl,
  backdropEl,
  closeBtn,
  formEl,
  inputEl,
  submitBtn,
  feedbackEl,
  resultEl,
  guestHintEl,
  guestLoginBtn,
  topBtn,
  mpBtn,
  getProfile,
  onBeforeOpen,
  onClose,
  onOpenAuth,
  onPlaySound,
  onRedeemSuccess,
}) {
  let submitting = false;

  function setFeedback(text = '', tone = 'error') {
    if (!feedbackEl) return;
    if (!text) {
      feedbackEl.hidden = true;
      feedbackEl.textContent = '';
      feedbackEl.className = 'redeem-feedback';
      return;
    }
    feedbackEl.hidden = false;
    feedbackEl.textContent = text;
    feedbackEl.className = `redeem-feedback is-${tone}`;
  }

  function renderResultCard(res, summaryText) {
    if (!resultEl) return;
    if (!res) {
      resultEl.hidden = true;
      resultEl.innerHTML = '';
      return;
    }
    const batchLine = res.batchName ? `<div class="redeem-result-batch">${escapeHtml(res.batchName)}</div>` : '';
    const chips = buildAttachmentChips(res.granted || {});
    const rewardHtml =
      chips.length > 0
        ? `<div class="mail-attachments redeem-result-chips">${chips
            .map(
              (c) =>
                `<span class="mail-att-chip ${c.cls}"><span class="mail-att-icon" aria-hidden="true">${c.iconHtml || ''}</span><span>${escapeHtml(c.text)}</span></span>`
            )
            .join('')}</div>`
        : `<div class="redeem-result-summary">${escapeHtml(summaryText)}</div>`;
    resultEl.hidden = false;
    resultEl.innerHTML = `
      <div class="redeem-result-head">
        <span class="redeem-result-badge">核销成功</span>
        <span class="redeem-result-code">${escapeHtml(res.code || '')}</span>
      </div>
      ${batchLine}
      ${rewardHtml}
    `;
  }

  function syncAuthPrompt() {
    const authed = cloudSync.isCloudAuthenticated();
    if (guestHintEl) guestHintEl.hidden = authed;
    if (submitBtn) {
      submitBtn.textContent = submitting
        ? '正在核销...'
        : authed
          ? '立即核销领取'
          : '登录后核销';
    }
  }

  function open(prefillCode = '') {
    if (!modalEl) return;
    onPlaySound?.('click');
    onBeforeOpen?.();
    modalEl.hidden = false;
    setFeedback('');
    renderResultCard(null, '');
    const code = String(prefillCode || getPendingRedeemCode() || '').trim().toUpperCase();
    if (inputEl) {
      if (code) inputEl.value = code;
      setTimeout(() => {
        try {
          inputEl.focus();
          if (code) inputEl.select();
        } catch {}
      }, 60);
    }
    syncAuthPrompt();
  }

  function close() {
    if (!modalEl || modalEl.hidden) return;
    onClose?.(modalEl);
  }

  function triggerLoginWithPendingCode() {
    const typed = String(inputEl?.value || '').trim().toUpperCase();
    if (typed) setPendingRedeemCode(typed);
    if (modalEl) modalEl.hidden = true;
    onOpenAuth?.();
  }

  async function handleSubmit(e) {
    e?.preventDefault?.();
    if (submitting) return;
    const rawCode = String(inputEl?.value || '').trim().toUpperCase();
    if (!rawCode) {
      setFeedback('请先输入实体礼盒或活动兑换码', 'error');
      inputEl?.focus?.();
      return;
    }

    if (!cloudSync.isCloudAuthenticated()) {
      setPendingRedeemCode(rawCode);
      setFeedback('兑换码需要绑定至你的云端藏家账号，请先登录后继续核销', 'info');
      triggerLoginWithPendingCode();
      return;
    }

    submitting = true;
    if (submitBtn) submitBtn.disabled = true;
    syncAuthPrompt();
    setFeedback('正在与云端核验礼盒码...', 'info');
    renderResultCard(null, '');

    try {
      const res = await cloudSync.redeemCode(rawCode, getProfile?.());
      clearPendingRedeemCode();
      const summaryText = formatGrantedSummaryText(res?.granted || {}, '礼盒奖励已入库');
      setFeedback('');
      renderResultCard(res, summaryText);
      if (inputEl) inputEl.value = '';
      onPlaySound?.('ultra');
      await onRedeemSuccess?.(res, summaryText);
    } catch (err) {
      onPlaySound?.('click');
      if (err?.requireLogin) {
        setPendingRedeemCode(rawCode);
        triggerLoginWithPendingCode();
        return;
      }
      setFeedback(err?.message || '核销失败，请确认兑换码无误或稍后重试', 'error');
    } finally {
      submitting = false;
      if (submitBtn) submitBtn.disabled = false;
      syncAuthPrompt();
    }
  }

  /**
   * 检查是否有来自二维码深链（?redeem=CODE）的待核销兑换码：
   * - 已登录：直接弹出兑换码窗口并自动填入
   * - 未登录：自动打开登录弹窗并提示登录后立即核销
   */
  function consumePendingIfAny({ promptLoginIfGuest = true } = {}) {
    const pending = getPendingRedeemCode();
    if (!pending) return false;
    if (cloudSync.isCloudAuthenticated()) {
      open(pending);
      return true;
    }
    if (promptLoginIfGuest) {
      open(pending);
      setFeedback(`已识别礼盒兑换码 ${pending}，请先登录云端账号完成领奖`, 'info');
      return true;
    }
    return false;
  }

  topBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    open();
  });
  mpBtn?.addEventListener('click', () => {
    open();
  });
  closeBtn?.addEventListener('click', () => {
    onPlaySound?.('click');
    close();
  });
  backdropEl?.addEventListener('click', () => {
    close();
  });
  guestLoginBtn?.addEventListener('click', () => {
    onPlaySound?.('click');
    triggerLoginWithPendingCode();
  });
  formEl?.addEventListener('submit', handleSubmit);
  inputEl?.addEventListener('input', () => {
    const pos = inputEl.selectionStart;
    const upper = inputEl.value.toUpperCase();
    if (inputEl.value !== upper) {
      inputEl.value = upper;
      try {
        inputEl.setSelectionRange(pos, pos);
      } catch {}
    }
  });

  return {
    open,
    close,
    syncAuthPrompt,
    consumePendingIfAny,
  };
}
