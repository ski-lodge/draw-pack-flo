/**
 * 馆长邮件信箱控制器（对接 prism-admin 后端邮件系统）
 * - 支持全服公告 / 定向邮件查收、标为已读、事务级原子领取道具/卡牌/卡包白名单解锁附件
 * - 自动维护桌面顶栏、大厅右侧工具栏、手机「我的」入口与底部导航红点角标
 * - 严格遵守纯中文卡名（getCardCnName）与双主题（暗房/白昼）UI 规范
 */

import { getCardCnName } from '../cards-config.js';
import { BUFF_META } from '../config/game-config.js';
import { findAnyCardById, getBuiltinPackName } from '../packs-registry.js';
import { getBuffIconSvg } from './icons.js';

const GRANT_PACK_SVG = `<svg class="v-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M3.4 7.4 10 3.6l6.6 3.8v5.2L10 16.4l-6.6-3.8Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3.4 7.4 10 11l6.6-3.6M10 11v5.4" fill="none" stroke="currentColor" stroke-width="1.35"/></svg>`;
const CARD_ATT_SVG = `<svg class="v-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><rect x="4.5" y="2.6" width="11" height="14.8" rx="1.9" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5"/><path d="M10 6.5 11.4 9.2 14 10 11.4 10.8 10 13.5 8.6 10.8 6 10 8.6 9.2Z" fill="currentColor"/></svg>`;

const CATEGORY_LABELS = {
  reward: { label: '福利发放', cls: 'cat-reward' },
  notice: { label: '系统公告', cls: 'cat-notice' },
  compensation: { label: '维护补偿', cls: 'cat-compensation' },
  event: { label: '限时活动', cls: 'cat-event' },
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMailTime(isoStr) {
  if (!isoStr) return '';
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

export function buildAttachmentChips(att = {}) {
  const chips = [];
  if (!att || typeof att !== 'object') return chips;

  const tickets = Math.max(0, Math.floor(Number(att.tickets) || 0));
  if (tickets > 0) chips.push({ text: `补充包 ×${tickets}`, cls: 'is-pack-ticket', iconHtml: getBuffIconSvg('pack', 14) });

  const stardust = Math.max(0, Math.floor(Number(att.stardust) || 0));
  if (stardust > 0) chips.push({ text: `璀璨星尘 ×${stardust}`, cls: 'is-dust', iconHtml: getBuffIconSvg('stardust', 14) });

  if (att.buffs && typeof att.buffs === 'object') {
    for (const [k, rawVal] of Object.entries(att.buffs)) {
      const n = Math.max(0, Math.floor(Number(rawVal) || 0));
      if (n <= 0) continue;
      const meta = BUFF_META[k];
      chips.push({
        text: `${meta?.name || k} ×${n}`,
        cls: `is-buff-${k}`,
        iconHtml: getBuffIconSvg(meta?.iconKey || k, 14),
      });
    }
  }

  if (Array.isArray(att.grantPacks)) {
    for (const pid of att.grantPacks) {
      const packName = att.grantPackNames?.[pid] || getBuiltinPackName(pid);
      chips.push({ text: `解锁卡包 · ${packName}`, cls: 'is-pack', iconHtml: GRANT_PACK_SVG });
    }
  }

  if (Array.isArray(att.cards)) {
    for (const c of att.cards) {
      if (!c?.cardId) continue;
      const def = findAnyCardById(c.cardId);
      const cnName = c.cnName || att.cardNames?.[c.cardId] || (def ? getCardCnName(def) : c.cardId);
      const foilText = c.foil === 'prism' ? '（棱镜星尘）' : c.foil === 'reverse' ? '（逆闪异画）' : '';
      chips.push({ text: `典藏卡 · ${cnName}${foilText}`, cls: 'is-card', iconHtml: CARD_ATT_SVG });
    }
  }

  return chips;
}

export function formatGrantedSummaryText(granted = {}, fallbackText = '邮件附件已入库') {
  const parts = [];
  if (granted.tickets > 0) parts.push(`补充包 ×${granted.tickets}`);
  if (granted.stardust > 0) parts.push(`星尘 ×${granted.stardust}`);
  if (granted.buffs && typeof granted.buffs === 'object') {
    for (const [k, n] of Object.entries(granted.buffs)) {
      if (n > 0) parts.push(`${BUFF_META[k]?.name || k} ×${n}`);
    }
  }
  if (Array.isArray(granted.cards) && granted.cards.length > 0) {
    const names = granted.cards.map((c) => {
      const def = findAnyCardById(c.cardId);
      return c.cnName || granted.cardNames?.[c.cardId] || (def ? getCardCnName(def) : c.cardId);
    });
    parts.push(`典藏卡【${names.join('、')}】`);
  }
  if (Array.isArray(granted.grantPacks) && granted.grantPacks.length > 0) {
    const pNames = granted.grantPacks.map((pid) => granted.grantPackNames?.[pid] || getBuiltinPackName(pid));
    parts.push(`已解锁卡包「${pNames.join('、')}」`);
  }
  return parts.length > 0 ? parts.join(' · ') : fallbackText;
}

export function createMailInboxController({
  cloudSync,
  modalEl,
  backdropEl,
  bodyEl,
  refreshBtn,
  closeBtn,
  topBtn,
  topBadge,
  stageBtn,
  stageBadge,
  mpBtn,
  mpBadge,
  mTabBadge,
  getProfile,
  onBeforeOpen,
  onClose,
  onOpenAuth,
  onPlaySound,
  onClaimSuccess,
  onNotify,
}) {
  let mails = [];
  let loading = false;
  let errorMsg = '';
  let summary = { unreadCount: 0, unclaimedCount: 0 };
  let announcedUserKey = '';
  let claimingId = null;

  function computeBadgeCount() {
    return Math.max(summary.unclaimedCount || 0, summary.unreadCount || 0);
  }

  function syncBadges() {
    const authed = cloudSync.isCloudAuthenticated();
    const count = authed ? computeBadgeCount() : 0;
    const badgeText = count > 99 ? '99+' : String(count);

    if (topBadge) {
      topBadge.textContent = badgeText;
      topBadge.hidden = count <= 0;
    }
    if (stageBtn) {
      stageBtn.hidden = !authed;
    }
    if (stageBadge) {
      stageBadge.textContent = badgeText;
      stageBadge.hidden = count <= 0;
    }
    if (mpBadge) {
      mpBadge.textContent = badgeText;
      mpBadge.hidden = count <= 0;
    }
    if (mpBtn) {
      mpBtn.classList.toggle('has-unread', count > 0);
    }
    if (mTabBadge) {
      mTabBadge.textContent = badgeText;
      mTabBadge.hidden = count <= 0;
    }
  }

  function setSummary(nextSummary) {
    summary = {
      unreadCount: Math.max(0, Number(nextSummary?.unreadCount) || 0),
      unclaimedCount: Math.max(0, Number(nextSummary?.unclaimedCount) || 0),
    };
    syncBadges();
  }

  function recalcSummaryFromMails() {
    let unread = 0;
    let unclaimed = 0;
    for (const m of mails) {
      if (!m.isRead) unread++;
      if (m.hasAttachments && !m.isClaimed) unclaimed++;
    }
    setSummary({ unreadCount: unread, unclaimedCount: unclaimed });
  }

  function announceSummaryIfNeeded(userId) {
    if (!cloudSync.isCloudAuthenticated()) return;
    const count = computeBadgeCount();
    const key = `${userId || 'anon'}:${summary.unclaimedCount}:${summary.unreadCount}`;
    if (count <= 0 || announcedUserKey === key) return;
    announcedUserKey = key;
    const msg =
      summary.unclaimedCount > 0
        ? `你有 ${summary.unclaimedCount} 封含道具附件的新邮件待领取，请前往信箱查收`
        : `你有 ${summary.unreadCount} 封未读馆长通知，请前往邮件信箱查收`;
    onNotify?.('MAILBOX', msg, { durationMs: 3600 });
  }

  function render() {
    if (!bodyEl) return;

    if (!cloudSync.isCloudAuthenticated()) {
      const localUser = cloudSync.getUser();
      const desc = localUser
        ? '当前为离线或本地演示模式，连接云端服务后即可查收馆长通知与专属道具福利。'
        : '登录云端藏家账号后，即可查收馆长发送的通知公告、道具补给与专属卡包解锁邮件。';
      bodyEl.innerHTML = `
        <div class="mail-empty-card">
          <div class="mail-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <rect x="3" y="5" width="18" height="14" rx="2.6" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/>
              <path d="m4 6.6 8 6.2 8-6.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <strong>${localUser ? '未连接云端信箱' : '登录后开启邮件信箱'}</strong>
          <p>${escapeHtml(desc)}</p>
          ${!localUser ? '<button type="button" class="dock-btn primary" id="mailGoLoginBtn">立即登录云端账号</button>' : ''}
        </div>
      `;
      bodyEl.querySelector('#mailGoLoginBtn')?.addEventListener('click', () => {
        onPlaySound?.('click');
        onOpenAuth?.();
      });
      return;
    }

    if (loading && mails.length === 0) {
      bodyEl.innerHTML = `
        <div class="mail-empty-card">
          <strong>正在同步信箱...</strong>
          <p>正在获取最新馆长来信与附件状态</p>
        </div>
      `;
      return;
    }

    if (errorMsg && mails.length === 0) {
      bodyEl.innerHTML = `
        <div class="mail-empty-card">
          <strong>暂时无法读取邮件</strong>
          <p>${escapeHtml(errorMsg)}</p>
          <button type="button" class="dock-btn secondary" id="mailRetryBtn">重新加载</button>
        </div>
      `;
      bodyEl.querySelector('#mailRetryBtn')?.addEventListener('click', () => {
        onPlaySound?.('click');
        refresh();
      });
      return;
    }

    if (mails.length === 0) {
      bodyEl.innerHTML = `
        <div class="mail-empty-card">
          <div class="mail-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22">
              <rect x="3" y="5" width="18" height="14" rx="2.6" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.7"/>
              <path d="m4 6.6 8 6.2 8-6.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <strong>信箱空空如也</strong>
          <p>馆长有新公告、维护补给或新卡包解锁邀请时，会第一时间送到这里。</p>
        </div>
      `;
      return;
    }

    bodyEl.innerHTML = mails
      .map((m) => {
        const cat = CATEGORY_LABELS[m.category] || CATEGORY_LABELS.notice;
        const chips = buildAttachmentChips(m.attachments);
        const canClaim = Boolean(m.hasAttachments && !m.isClaimed);
        const cardClasses = [
          'mail-card',
          !m.isRead ? 'is-unread' : '',
          canClaim ? 'is-claimable' : '',
          m.isClaimed ? 'is-claimed' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const statePill = canClaim
          ? '<span class="mail-state-tag is-pending">待领附件</span>'
          : !m.isRead
            ? '<span class="mail-state-tag is-pending">未读</span>'
            : m.isClaimed
              ? '<span class="mail-state-tag is-done">已领取</span>'
              : '<span class="mail-state-tag is-done">已读</span>';

        const expText = m.expiresAt ? ` · 截止 ${formatMailTime(m.expiresAt)}` : '';

        let actionHtml = '';
        if (canClaim) {
          const busy = claimingId === m.id;
          actionHtml = `<button type="button" class="mail-action-btn is-claim" data-mail-claim="${escapeHtml(m.id)}" ${busy ? 'disabled' : ''}>${busy ? '领取中...' : '领取附件'}</button>`;
        } else if (m.isClaimed) {
          actionHtml = '<span class="mail-claimed-stamp">✓ 已领取入库</span>';
        } else if (!m.isRead) {
          actionHtml = `<button type="button" class="mail-action-btn is-read" data-mail-read="${escapeHtml(m.id)}">标为已读</button>`;
        } else {
          actionHtml = '<span class="mail-sender">已阅读</span>';
        }

        return `
          <article class="${cardClasses}" data-mail-id="${escapeHtml(m.id)}">
            <div class="mail-card-top">
              <div class="mail-card-badges">
                <span class="mail-cat-tag ${cat.cls}">${cat.label}</span>
                ${statePill}
              </div>
              <span class="mail-time">${escapeHtml(formatMailTime(m.created))}${escapeHtml(expText)}</span>
            </div>
            <h3 class="mail-card-title">${escapeHtml(m.title)}</h3>
            <p class="mail-card-content">${escapeHtml(m.content || '')}</p>
            ${
              chips.length > 0
                ? `<div class="mail-attachments">${chips
                    .map(
                      (c) =>
                        `<span class="mail-att-chip ${c.cls}"><span class="mail-att-icon" aria-hidden="true">${c.iconHtml || ''}</span><span>${escapeHtml(c.text)}</span></span>`
                    )
                    .join('')}</div>`
                : ''
            }
            <div class="mail-card-foot">
              <span class="mail-sender">发件人：${escapeHtml(m.senderName || 'PRISM 典藏馆长')}</span>
              ${actionHtml}
            </div>
          </article>
        `;
      })
      .join('');
  }

  async function refresh() {
    if (!cloudSync.isCloudAuthenticated()) {
      mails = [];
      errorMsg = '';
      setSummary({ unreadCount: 0, unclaimedCount: 0 });
      render();
      return;
    }
    loading = true;
    errorMsg = '';
    refreshBtn?.classList.add('is-spinning');
    render();
    try {
      const res = await cloudSync.fetchMails();
      if (res.ok) {
        mails = res.items;
        recalcSummaryFromMails();
      } else {
        errorMsg = res.message || '连接邮件服务失败';
      }
    } finally {
      loading = false;
      refreshBtn?.classList.remove('is-spinning');
      render();
    }
  }

  async function handleRead(mailId) {
    const target = mails.find((m) => m.id === mailId);
    if (!target || target.isRead) return;
    target.isRead = true;
    recalcSummaryFromMails();
    render();
    await cloudSync.markMailRead(mailId);
  }

  async function handleClaim(mailId) {
    if (claimingId) return;
    const target = mails.find((m) => m.id === mailId);
    if (!target || target.isClaimed) return;
    claimingId = mailId;
    render();
    try {
      const res = await cloudSync.claimMail(mailId, getProfile?.());
      target.isRead = true;
      target.isClaimed = true;
      target.claimedAt = res?.claimedAt || new Date().toISOString();
      recalcSummaryFromMails();
      onPlaySound?.('ultra');
      const summaryText = formatGrantedSummaryText(res?.granted || {});
      await onClaimSuccess?.(res, summaryText);
    } catch (err) {
      if (err?.status === 409) {
        target.isRead = true;
        target.isClaimed = true;
        recalcSummaryFromMails();
      }
      onNotify?.('MAILBOX', err?.message || '领取邮件附件失败，请稍后重试', { durationMs: 2800 });
    } finally {
      claimingId = null;
      render();
    }
  }

  function open() {
    onPlaySound?.('click');
    onBeforeOpen?.();
    if (modalEl) modalEl.hidden = false;
    refresh();
  }

  function close() {
    onPlaySound?.('click');
    onClose?.(modalEl);
  }

  function resetOnLogout() {
    mails = [];
    errorMsg = '';
    announcedUserKey = '';
    setSummary({ unreadCount: 0, unclaimedCount: 0 });
  }

  // 事件绑定
  topBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    open();
  });
  stageBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    open();
  });
  mpBtn?.addEventListener('click', () => {
    open();
  });
  refreshBtn?.addEventListener('click', () => {
    onPlaySound?.('click');
    refresh();
  });
  closeBtn?.addEventListener('click', close);
  backdropEl?.addEventListener('click', close);

  bodyEl?.addEventListener('click', (e) => {
    const claimBtn = e.target.closest?.('[data-mail-claim]');
    if (claimBtn) {
      const id = claimBtn.getAttribute('data-mail-claim');
      if (id) handleClaim(id);
      return;
    }
    const readBtn = e.target.closest?.('[data-mail-read]');
    if (readBtn) {
      const id = readBtn.getAttribute('data-mail-read');
      if (id) handleRead(id);
    }
  });

  syncBadges();

  return {
    open,
    close,
    refresh,
    setSummary,
    syncBadges,
    announceSummaryIfNeeded,
    resetOnLogout,
    isOpen: () => Boolean(modalEl && !modalEl.hidden),
  };
}
