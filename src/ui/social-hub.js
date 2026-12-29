/**
 * PRISM 社交展馆控制器（#socialModal）
 * - 我的展柜：总馆藏品相分 + 3 槽位「镇馆展品」自由配置与一键跳转 3D 展台
 * - 藏友展馆：好友镇馆卡墙 + 每日「沾欧气 👍」（+5 星尘）+ 8 位口令「帮好友擦擦卡」（+15 星尘）
 * - 趣味榜单：4 项非氪金趣味吉尼斯榜（最洁净无瑕 / 千年遗物 / 靓号收藏家 / 金标收藏家）
 */

import { getCardCnName } from '../cards-config.js';
import {
  computeTotalCollectionRarityScore,
  evaluateCardAppraisal,
  getBestCopyForRecord,
} from '../game/card-grading.js';
import { getAllPacks, getPackById } from '../packs-registry.js';

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildCardLookup() {
  const map = new Map();
  for (const pack of getAllPacks()) {
    for (const def of pack.cards || []) {
      map.set(`${pack.id}::${def.id}`, { pack, def });
      if (!map.has(def.id)) map.set(def.id, { pack, def });
    }
  }
  return map;
}

export function createSocialHubController({
  modalEl,
  bodyEl,
  tabsEl,
  getProfile,
  getUser,
  cloudSync,
  onToggleShowcase,
  onProfileSynced,
  onOpenGalleryCard,
  onRequireLogin,
  onNotify,
}) {
  let activeTab = 'mine'; // 'mine' | 'gallery' | 'ranks'
  let activeRankKey = 'cleanest'; // 'cleanest' | 'mostRelic' | 'luckyCollectors' | 'goldCollectors'
  let pickingSlotMode = false;
  let remoteLoading = false;
  let remoteError = '';
  let remoteData = {
    showcases: [],
    leaderboards: { cleanest: [], mostRelic: [], luckyCollectors: [], goldCollectors: [] },
    myLikesGivenToday: [],
  };
  let polishCodeInput = '';
  let polishSubmitting = false;

  function resolveCardMeta(lookup, packId, cardId) {
    return lookup.get(`${packId}::${cardId}`) || lookup.get(cardId) || null;
  }

  function listAllOwnedCards(profile) {
    const out = [];
    for (const pack of getAllPacks()) {
      const st = profile?.packs?.[pack.id];
      if (!st?.owned) continue;
      for (const def of pack.cards || []) {
        const rec = st.owned[def.id];
        if (!rec) continue;
        const best = getBestCopyForRecord(def, rec);
        if (!best) continue;
        const app = evaluateCardAppraisal(def, best);
        out.push({ pack, def, copy: best, app });
      }
    }
    out.sort((a, b) => {
      if (b.app.gradePriority !== a.app.gradePriority) return b.app.gradePriority - a.app.gradePriority;
      if (b.app.pointScore !== a.app.pointScore) return b.app.pointScore - a.app.pointScore;
      return a.copy.w - b.copy.w;
    });
    return out;
  }

  function renderMineTab() {
    const profile = getProfile();
    const allPacks = getAllPacks();
    const colStats = computeTotalCollectionRarityScore(profile, allPacks);
    const lookup = buildCardLookup();
    const pinned = Array.isArray(profile?.showcaseCards) ? profile.showcaseCards : [];

    const slotsHtml = [0, 1, 2]
      .map((slotIdx) => {
        const entry = pinned[slotIdx];
        if (!entry) {
          return `
            <button type="button" class="social-slot-card is-empty" data-social-open-picker="1">
              <span class="social-slot-plus" aria-hidden="true">＋</span>
              <strong>镇馆槽位 ${slotIdx + 1}</strong>
              <small>点击选择陈列卡牌</small>
            </button>
          `;
        }
        const meta = resolveCardMeta(lookup, entry.packId, entry.cardId);
        const rec = profile?.packs?.[entry.packId]?.owned?.[entry.cardId];
        const copy =
          (entry.copyId && rec?.copies?.find((c) => c.i === entry.copyId)) ||
          (meta ? getBestCopyForRecord(meta.def, rec) : null);
        const app = meta && copy ? evaluateCardAppraisal(meta.def, copy) : null;
        const cnName = meta ? getCardCnName(meta.def) : entry.cardId;
        const imgUrl = meta?.def?.image || '';
        return `
          <article class="social-slot-card is-filled">
            <button type="button" class="social-slot-art-btn" data-social-view-card="${escHtml(entry.packId)}::${escHtml(entry.cardId)}::${escHtml(copy?.i || '')}">
              ${imgUrl ? `<img src="${escHtml(imgUrl)}" alt="${escHtml(cnName)}" loading="lazy">` : '<div class="social-slot-placeholder"></div>'}
              ${app ? `<span class="grade-micro-badge grade-vis-${app.gradeVisual}">${escHtml(app.gradeShort)}</span>` : ''}
            </button>
            <div class="social-slot-info">
              <strong title="${escHtml(cnName)}">${escHtml(cnName)}</strong>
              <small>${app ? `${app.wearCategoryLabel} · ${app.wearPctStr}` : '已收录'}</small>
            </div>
            <button type="button" class="social-slot-remove" data-social-unpin="${escHtml(entry.packId)}::${escHtml(entry.cardId)}" title="移出展柜" aria-label="移出展柜">移出</button>
          </article>
        `;
      })
      .join('');

    let pickerHtml = '';
    if (pickingSlotMode) {
      const ownedList = listAllOwnedCards(profile);
      const pinnedSet = new Set(pinned.map((x) => `${x.packId}::${x.cardId}`));
      const itemsHtml = ownedList.length
        ? ownedList
            .slice(0, 60)
            .map(({ pack, def, copy, app }) => {
              const isPinned = pinnedSet.has(`${pack.id}::${def.id}`);
              return `
                <button type="button" class="social-picker-item${isPinned ? ' is-pinned' : ''}" data-social-pick-card="${escHtml(pack.id)}::${escHtml(def.id)}::${escHtml(copy.i)}">
                  <img src="${escHtml(def.image || '')}" alt="${escHtml(getCardCnName(def))}" loading="lazy">
                  <span class="grade-micro-badge grade-vis-${app.gradeVisual}">${escHtml(app.gradeShort)}</span>
                  <span class="social-picker-name">${escHtml(getCardCnName(def))}</span>
                  <small>${app.wearPctStr}${isPinned ? ' · 已陈列' : ''}</small>
                </button>
              `;
            })
            .join('')
        : '<p class="social-empty-tip">尚未收录卡牌，先去拆几包再来装点镇馆展柜吧。</p>';

      pickerHtml = `
        <section class="social-picker-panel">
          <div class="social-picker-head">
            <strong>选择镇馆展品（最多 3 张）</strong>
            <button type="button" class="social-link-btn" data-social-close-picker="1">完成</button>
          </div>
          <div class="social-picker-grid">${itemsHtml}</div>
        </section>
      `;
    }

    return `
      <div class="social-summary-strip">
        <div class="social-stat-box">
          <span>馆藏品相分</span>
          <strong>${colStats.totalPointScore.toLocaleString()}</strong>
        </div>
        <div class="social-stat-box">
          <span>满评金标</span>
          <strong>${colStats.sssCount}</strong>
        </div>
        <div class="social-stat-box">
          <span>千年遗物</span>
          <strong>${colStats.relicCount}</strong>
        </div>
        <div class="social-stat-box">
          <span>吉祥靓号</span>
          <strong>${colStats.luckyCount}</strong>
        </div>
      </div>

      <div class="social-section-head">
        <div>
          <strong>我的镇馆展柜（${pinned.length}/3）</strong>
          <small>登录云端账号后，其他藏友可在「藏友展馆」欣赏并为你沾欧气</small>
        </div>
        <button type="button" class="social-pill-cta" data-social-open-picker="1">${pickingSlotMode ? '收起选卡' : '更换展品'}</button>
      </div>

      <div class="social-slots-grid">${slotsHtml}</div>
      ${pickerHtml}
    `;
  }

  function renderGalleryTab() {
    const user = getUser();
    const isCloud = cloudSync?.isCloudAuthenticated?.();
    const lookup = buildCardLookup();
    const likedSet = new Set(remoteData.myLikesGivenToday || []);

    const assistBoxHtml = `
      <section class="social-assist-card">
        <div class="social-assist-head">
          <strong>帮好友擦擦卡</strong>
          <span class="social-assist-bonus">帮擦立得 +15 星尘</span>
        </div>
        <p class="social-assist-desc">输入好友发来的 8 位擦卡口令，帮对方削减 16% 磨损度，自己立刻收获 15 星尘！</p>
        <form class="social-assist-form" id="socialAssistForm" autocomplete="off">
          <input
            type="text"
            class="social-assist-input"
            id="socialAssistInput"
            maxlength="20"
            placeholder="例如 PR7A9K2M"
            value="${escHtml(polishCodeInput)}"
            spellcheck="false"
            aria-label="好友擦卡求助口令"
          >
          <button type="submit" class="social-assist-submit" ${polishSubmitting ? 'disabled' : ''}>
            ${polishSubmitting ? '擦拭中…' : '帮擦卡'}
          </button>
        </form>
      </section>
    `;

    if (remoteLoading) {
      return `${assistBoxHtml}<div class="social-loading-box">正在同步全服藏友展馆…</div>`;
    }

    const authNotice = !isCloud
      ? `<div class="social-guest-bar">
          <span>${user ? '当前为离线演示模式，登录云端账号后可同步展柜并参与全服互动' : '登录云端账号后即可给藏友沾欧气、互助擦卡并登上全服展馆'}</span>
          <button type="button" class="social-pill-cta" data-social-login="1">登录账号</button>
        </div>`
      : '';

    const list = remoteData.showcases || [];
    if (!list.length) {
      return `
        ${assistBoxHtml}
        ${authNotice}
        <div class="social-empty-box">
          <strong>${remoteError || '暂时还没有其他藏友展示镇馆卡'}</strong>
          <p>先去「我的展柜」放上你的 3 张得意藏品，成为第一位开馆藏家吧！</p>
        </div>
      `;
    }

    const cardsHtml = list
      .map((item) => {
        const isSelf = Boolean(item.isSelf) || Boolean(user && item.userId === user.id);
        const liked = Boolean(item.likedToday) || likedSet.has(item.userId);
        const colScore = Number(item.collectionScore ?? item.totalScore) || 0;
        const uniqCnt = Number(item.totalUnique ?? item.uniqueCount) || 0;
        const miniCardsHtml = (item.cards || [])
          .slice(0, 3)
          .map((c) => {
            const meta = resolveCardMeta(lookup, c.packId, c.cardId);
            const cnName = c.cnName || (meta ? getCardCnName(meta.def) : c.cardId);
            const imgUrl = meta?.def?.image || c.thumbUrl || '';
            return `
              <div class="social-wall-mini-card">
                <div class="social-wall-mini-art">
                  ${imgUrl ? `<img src="${escHtml(imgUrl)}" alt="${escHtml(cnName)}" loading="lazy">` : '<div class="social-slot-placeholder"></div>'}
                  <span class="grade-micro-badge grade-vis-${escHtml(c.gradeVisual || 'silver')}">${escHtml(c.gradeShort || '9')}</span>
                </div>
                <span class="social-wall-mini-name">${escHtml(cnName)}</span>
                <small>${escHtml(c.wearPctStr || '')}</small>
              </div>
            `;
          })
          .join('');

        return `
          <article class="social-wall-card${isSelf ? ' is-self' : ''}">
            <header class="social-wall-head">
              <div class="social-wall-user">
                <strong>${escHtml(item.nickname || '星光藏家')}${isSelf ? ' <em>我</em>' : ''}</strong>
                <small>馆藏分 ${colScore.toLocaleString()} · 收录 ${uniqCnt} 张</small>
              </div>
              <button
                type="button"
                class="social-like-btn${liked ? ' is-liked' : ''}"
                data-social-like="${escHtml(item.userId)}"
                ${isSelf || liked ? 'disabled' : ''}
              >
                <span>${isSelf ? `获赞 ${Number(item.likesCount) || 0}` : liked ? `已沾欧气 · ${Number(item.likesCount) || 0}` : `沾欧气 · ${Number(item.likesCount) || 0}`}</span>
              </button>
            </header>
            <div class="social-wall-cards">${miniCardsHtml}</div>
          </article>
        `;
      })
      .join('');

    return `${assistBoxHtml}${authNotice}<div class="social-wall-list">${cardsHtml}</div>`;
  }

  function renderRanksTab() {
    const lookup = buildCardLookup();
    const rankTabs = [
      { key: 'cleanest', label: '最洁净无瑕' },
      { key: 'mostRelic', label: '千年遗物' },
      { key: 'luckyCollectors', label: '靓号藏家' },
      { key: 'goldCollectors', label: '金标藏家' },
    ];
    const subNavHtml = `
      <div class="social-rank-pills" role="tablist">
        ${rankTabs
          .map(
            (t) =>
              `<button type="button" class="social-rank-pill${activeRankKey === t.key ? ' active' : ''}" data-social-rank="${t.key}">${t.label}</button>`
          )
          .join('')}
      </div>
    `;

    if (remoteLoading) {
      return `${subNavHtml}<div class="social-loading-box">正在加载趣味榜单…</div>`;
    }

    const rows = remoteData.leaderboards?.[activeRankKey] || [];
    if (!rows.length) {
      return `
        ${subNavHtml}
        <div class="social-empty-box">
          <strong>${remoteError || '本榜暂时虚位以待'}</strong>
          <p>登录云端账号并抽到对应稀有品相后，即可自动登上趣味榜单！</p>
        </div>
      `;
    }

    const listHtml = rows
      .map((row, idx) => {
        const medal = idx === 0 ? '①' : idx === 1 ? '②' : idx === 2 ? '③' : `${idx + 1}`;
        const topClass = idx < 3 ? ` is-top-${idx + 1}` : '';
        if (activeRankKey === 'cleanest' || activeRankKey === 'mostRelic') {
          const meta = resolveCardMeta(lookup, row.packId, row.cardId);
          const cnName = row.cnName || (meta ? getCardCnName(meta.def) : row.cardId);
          return `
            <div class="social-rank-row${topClass}">
              <span class="social-rank-pos">${medal}</span>
              <div class="social-rank-main">
                <strong>${escHtml(row.nickname || '藏家')}</strong>
                <small>${escHtml(cnName)}</small>
              </div>
              <div class="social-rank-metric">
                <span class="grade-inline-pill grade-vis-${escHtml(row.gradeVisual || 'gold')}">${escHtml(row.gradeShort || '10')}</span>
                <b>${escHtml(row.wearPctStr || '')}</b>
              </div>
            </div>
          `;
        }
        const metricLabel =
          activeRankKey === 'luckyCollectors'
            ? `${Number(row.count) || 0} 张靓号`
            : `${Number(row.count) || 0} 张金标`;
        const subText =
          Number(row.collectionScore) > 0
            ? `馆藏品相分 ${Number(row.collectionScore).toLocaleString()}`
            : '全馆品相统计';
        return `
          <div class="social-rank-row${topClass}">
            <span class="social-rank-pos">${medal}</span>
            <div class="social-rank-main">
              <strong>${escHtml(row.nickname || '藏家')}</strong>
              <small>${subText}</small>
            </div>
            <div class="social-rank-metric">
              <b>${metricLabel}</b>
            </div>
          </div>
        `;
      })
      .join('');

    return `${subNavHtml}<div class="social-rank-list">${listHtml}</div>`;
  }

  function render() {
    if (!bodyEl) return;
    if (tabsEl) {
      tabsEl.querySelectorAll('[data-social-tab]').forEach((btn) => {
        const isAct = btn.dataset.socialTab === activeTab;
        btn.classList.toggle('active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
    }
    if (activeTab === 'mine') {
      bodyEl.innerHTML = renderMineTab();
    } else if (activeTab === 'gallery') {
      bodyEl.innerHTML = renderGalleryTab();
    } else {
      bodyEl.innerHTML = renderRanksTab();
    }
  }

  async function loadRemoteData() {
    if (!cloudSync?.fetchSocialShowcase) return;
    remoteLoading = true;
    remoteError = '';
    render();
    const res = await cloudSync.fetchSocialShowcase();
    remoteLoading = false;
    if (res?.ok) {
      remoteData = {
        showcases: res.showcases || [],
        leaderboards: res.leaderboards || { cleanest: [], mostRelic: [], luckyCollectors: [], goldCollectors: [] },
        myLikesGivenToday: res.myLikesGivenToday || [],
      };
    } else {
      remoteError = res?.message || '当前暂未连接到云端展馆';
    }
    render();
  }

  function open(tab = 'mine') {
    activeTab = tab;
    pickingSlotMode = false;
    if (modalEl) modalEl.hidden = false;
    render();
    if (tab !== 'mine') {
      loadRemoteData();
    }
  }

  function close() {
    if (modalEl) modalEl.hidden = true;
    pickingSlotMode = false;
  }

  tabsEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-social-tab]');
    if (!btn) return;
    const next = btn.dataset.socialTab;
    if (!next || next === activeTab) return;
    activeTab = next;
    pickingSlotMode = false;
    render();
    if (activeTab !== 'mine') {
      loadRemoteData();
    }
  });

  bodyEl?.addEventListener('click', async (e) => {
    const openPickerBtn = e.target.closest('[data-social-open-picker]');
    if (openPickerBtn) {
      pickingSlotMode = !pickingSlotMode;
      render();
      return;
    }

    const closePickerBtn = e.target.closest('[data-social-close-picker]');
    if (closePickerBtn) {
      pickingSlotMode = false;
      render();
      return;
    }

    const unpinBtn = e.target.closest('[data-social-unpin]');
    if (unpinBtn) {
      const [packId, cardId] = (unpinBtn.dataset.socialUnpin || '').split('::');
      onToggleShowcase?.(packId, cardId, null);
      render();
      return;
    }

    const pickBtn = e.target.closest('[data-social-pick-card]');
    if (pickBtn) {
      const [packId, cardId, copyId] = (pickBtn.dataset.socialPickCard || '').split('::');
      const res = onToggleShowcase?.(packId, cardId, copyId);
      if (res?.ok && (getProfile()?.showcaseCards?.length || 0) >= 3) {
        pickingSlotMode = false;
      }
      render();
      return;
    }

    const viewCardBtn = e.target.closest('[data-social-view-card]');
    if (viewCardBtn) {
      const [packId, cardId, copyId] = (viewCardBtn.dataset.socialViewCard || '').split('::');
      close();
      onOpenGalleryCard?.(packId, cardId, copyId);
      return;
    }

    const loginBtn = e.target.closest('[data-social-login]');
    if (loginBtn) {
      close();
      onRequireLogin?.();
      return;
    }

    const rankBtn = e.target.closest('[data-social-rank]');
    if (rankBtn) {
      activeRankKey = rankBtn.dataset.socialRank || 'cleanest';
      render();
      return;
    }

    const likeBtn = e.target.closest('[data-social-like]');
    if (likeBtn && !likeBtn.disabled) {
      const targetUserId = likeBtn.dataset.socialLike;
      if (!targetUserId) return;
      likeBtn.disabled = true;
      try {
        const res = await cloudSync.likeSocialShowcase(targetUserId, getProfile());
        if (res?.profileData) {
          onProfileSynced?.(res.profileData);
        }
        if (!remoteData.myLikesGivenToday.includes(targetUserId)) {
          remoteData.myLikesGivenToday.push(targetUserId);
        }
        const target = remoteData.showcases.find((x) => x.userId === targetUserId);
        if (target) {
          target.likedToday = true;
          target.likesCount = Number(res?.likesCount) || (Number(target.likesCount) || 0) + 1;
        }
        onNotify?.(
          res?.dustBonus > 0 ? '沾欧气成功' : '已为藏友点赞',
          res?.message || '沾欧气成功！',
          'gold'
        );
      } catch (err) {
        if (err?.requireLogin) {
          close();
          onRequireLogin?.();
          return;
        }
        onNotify?.('暂不可操作', err?.message || '点赞失败，请稍后再试', 'info');
      } finally {
        render();
      }
    }
  });

  bodyEl?.addEventListener('input', (e) => {
    if (e.target?.id === 'socialAssistInput') {
      polishCodeInput = e.target.value;
    }
  });

  bodyEl?.addEventListener('submit', async (e) => {
    if (e.target?.id !== 'socialAssistForm') return;
    e.preventDefault();
    if (polishSubmitting) return;
    const code = String(polishCodeInput || '').trim().toUpperCase();
    if (!code) {
      onNotify?.('请输入口令', '请先粘贴好友发来的 8 位擦卡口令', 'info');
      return;
    }
    polishSubmitting = true;
    render();
    try {
      const res = await cloudSync.assistPolishRequest(code, getProfile());
      if (res?.profileData) {
        onProfileSynced?.(res.profileData);
      }
      polishCodeInput = '';
      const targetPack = getPackById(res?.packId);
      const targetDef = targetPack?.cards?.find((c) => c.id === res?.cardId);
      const cardName = targetDef ? getCardCnName(targetDef) : '典藏卡';
      onNotify?.(
        '帮擦卡成功！',
        `已帮【${res?.ownerName || '好友'}】将【${cardName}】磨损擦至 ${res?.afterWearPct || ''}，你获得 +${res?.helperDust || 15} 星尘！`,
        'gold'
      );
    } catch (err) {
      if (err?.requireLogin) {
        close();
        onRequireLogin?.();
        return;
      }
      onNotify?.('擦卡未成功', err?.message || '口令无效或已失效', 'info');
    } finally {
      polishSubmitting = false;
      render();
    }
  });

  return {
    open,
    close,
    render,
    refresh: loadRemoteData,
  };
}
