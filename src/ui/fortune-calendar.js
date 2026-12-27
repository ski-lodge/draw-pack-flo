/**
 * 签语手札 · 典藏日历视图渲染器
 * - 默认仅展示「今日」签语（未开启则引导拆开今日首包）；往日签语需在日历上手动点选日期查看
 * - 8 大签类专属色彩与特效在日历日期格与上方签票卡之间 1:1 严格同步
 * - 零外部框架依赖，原生支持 Asia/Shanghai YYYY-MM-DD 键值、跨月翻页与暗房/白昼双模式
 */

import {
  FORTUNE_TIER_ORDER,
  FORTUNE_TIERS,
  TOTAL_FORTUNE_COUNT,
  getFortuneTierMeta,
} from '../config/fortunes.js';

const WEEKDAYS_CN = ['一', '二', '三', '四', '五', '六', '日'];

export function parseDateKey(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!m) {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

export function formatDateKey(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function shiftCalendarMonth(year, month, delta) {
  let y = year;
  let m = month + delta;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  while (m > 12) {
    m -= 12;
    y += 1;
  }
  return { year: y, month: m };
}

export function shiftDateKey(dateKey, deltaDays) {
  const { year, month, day } = parseDateKey(dateKey);
  const d = new Date(year, month - 1, day + deltaDays);
  return formatDateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function buildMonthGrid(year, month) {
  const firstDow = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstDow + 6) % 7; // 周一为首列
  const daysInMonth = new Date(year, month, 0).getDate();
  const prev = shiftCalendarMonth(year, month, -1);
  const daysInPrev = new Date(prev.year, prev.month, 0).getDate();
  const next = shiftCalendarMonth(year, month, 1);

  const cells = [];
  for (let i = leadingBlanks - 1; i >= 0; i--) {
    const day = daysInPrev - i;
    cells.push({ dateKey: formatDateKey(prev.year, prev.month, day), day, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ dateKey: formatDateKey(year, month, d), day: d, inMonth: true });
  }
  const trailing = (7 - (cells.length % 7)) % 7;
  for (let d = 1; d <= trailing; d++) {
    cells.push({ dateKey: formatDateKey(next.year, next.month, d), day: d, inMonth: false });
  }
  return cells;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderFeaturedFortuneHtml({ selectedDate, todayDate, fortuneByDate }) {
  const isToday = selectedDate === todayDate;
  const entry = fortuneByDate.get(selectedDate) || null;
  const latestRecord = [...fortuneByDate.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;

  if (!entry) {
    return `
      <div class="fortune-stage-card is-empty">
        <div class="fortune-stage-head">
          <span class="fortune-stage-pill">${isToday ? '今日命运签票 · 待开启' : `${escapeHtml(selectedDate)} · 未留签`}</span>
          ${
            !isToday
              ? `<button type="button" class="fortune-back-today-btn" data-cal-action="today">回到今日</button>`
              : ''
          }
        </div>
        <div class="fortune-empty-inner">
          <div class="fortune-empty-orb" aria-hidden="true">✦</div>
          <h3 class="fortune-empty-title">${isToday ? '今日签语尚未开启' : '这一天还没有收录签语'}</h3>
          <p class="fortune-empty-desc">
            ${
              isToday
                ? '拆开今天的第一包补充包并翻完 5 张卡牌，即可点亮今日专属运势签票并烙印在日历上。'
                : '点选下方日历中带有星辉色标的日期，即可回味当时抽中的命运签语与幸运指引。'
            }
          </p>
          ${
            isToday && latestRecord
              ? `<button type="button" class="fortune-jump-recent-btn" data-cal-select="${escapeHtml(latestRecord.date)}">回看最近一次签语（${escapeHtml(latestRecord.date)}）</button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  const tierMeta = getFortuneTierMeta(entry.tier);
  const seal = escapeHtml(entry.seal || tierMeta.label);
  const omen = escapeHtml(entry.omen || tierMeta.desc);
  const text = escapeHtml(entry.text || '');
  const todo = escapeHtml(entry.todo || '');

  return `
    <article class="fortune-stage-card fortune-fx-${tierMeta.key}" data-fortune-tier="${tierMeta.key}">
      <div class="fortune-stage-sheen" aria-hidden="true"></div>
      <div class="fortune-stage-head">
        <div class="fortune-stage-badges">
          <span class="fortune-tier-chip fortune-fx-${tierMeta.key}">
            <i class="fortune-tier-dot" aria-hidden="true"></i>
            <span>${escapeHtml(tierMeta.label)}</span>
            <em>${escapeHtml(tierMeta.grade)}</em>
          </span>
          <span class="fortune-seal-stamp">${seal}</span>
        </div>
        <div class="fortune-stage-right">
          <span class="fortune-date-tag">${isToday ? `今日 · ${escapeHtml(selectedDate)}` : escapeHtml(selectedDate)}</span>
          ${
            !isToday
              ? `<button type="button" class="fortune-back-today-btn" data-cal-action="today">返回今日</button>`
              : ''
          }
        </div>
      </div>
      <p class="fortune-stage-quote">“${text}”</p>
      <div class="fortune-stage-footer">
        <span class="fortune-omen-tag">✦ 今日星象：${omen}</span>
        ${todo ? `<p class="fortune-stage-todo">${todo}</p>` : ''}
      </div>
    </article>
  `;
}

/**
 * 渲染完整的签语手札界面（顶部当日/选中日特写签票 + 交互式月历 + 8 阶签类特效图例）
 */
export function renderFortuneCalendarHtml({
  history = [],
  todayDate,
  selectedDate,
  viewYear,
  viewMonth,
}) {
  const fortuneByDate = new Map();
  const uniqueIds = new Set();
  for (const item of history) {
    if (!item?.date) continue;
    fortuneByDate.set(item.date, item);
    if (item.id) uniqueIds.add(item.id);
    else if (item.seal) uniqueIds.add(`${item.tier}:${item.seal}`);
  }

  const activeDate = selectedDate || todayDate;
  const cells = buildMonthGrid(viewYear, viewMonth);
  const monthPrefix = `${String(viewYear).padStart(4, '0')}-${String(viewMonth).padStart(2, '0')}-`;
  let monthCollected = 0;
  for (const k of fortuneByDate.keys()) {
    if (k.startsWith(monthPrefix)) monthCollected++;
  }

  const todayParsed = parseDateKey(todayDate);
  const isCurrentMonth = viewYear === todayParsed.year && viewMonth === todayParsed.month;

  const weekdayHtml = WEEKDAYS_CN.map((w) => `<span class="fcal-weekday">${w}</span>`).join('');

  const cellsHtml = cells
    .map((cell) => {
      const f = fortuneByDate.get(cell.dateKey) || null;
      const tierMeta = f ? getFortuneTierMeta(f.tier) : null;
      const isToday = cell.dateKey === todayDate;
      const isSelected = cell.dateKey === activeDate;
      const isFuture = cell.dateKey > todayDate;
      const classes = [
        'fcal-cell',
        cell.inMonth ? 'in-month' : 'out-month',
        isToday ? 'is-today' : '',
        isSelected ? 'is-selected' : '',
        f ? `has-fortune fortune-fx-${tierMeta.key}` : '',
        isFuture ? 'is-future' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const ariaLabel = f
        ? `${cell.dateKey} ${tierMeta.label} ${f.seal || ''}`
        : `${cell.dateKey}${isToday ? ' 今日' : ''} 暂无签语`;

      return `<button
        type="button"
        class="${classes}"
        data-cal-select="${cell.dateKey}"
        ${f ? `data-fortune-tier="${tierMeta.key}"` : ''}
        title="${escapeHtml(ariaLabel)}"
        aria-label="${escapeHtml(ariaLabel)}"
        aria-pressed="${isSelected ? 'true' : 'false'}"
        ${isFuture && !f ? 'disabled' : ''}
      >
        <span class="fcal-day-num">${cell.day}</span>
        ${isToday ? '<i class="fcal-today-tag">今</i>' : ''}
        ${f ? `<span class="fcal-tier-badge">${escapeHtml(tierMeta.shortLabel)}</span>` : '<span class="fcal-empty-dot" aria-hidden="true"></span>'}
      </button>`;
    })
    .join('');

  const legendHtml = FORTUNE_TIER_ORDER.map((tierKey) => {
    const t = FORTUNE_TIERS[tierKey];
    let cnt = 0;
    for (const f of fortuneByDate.values()) {
      if ((f.tier || 'good') === tierKey) cnt++;
    }
    return `<span class="fcal-legend-pill fortune-fx-${tierKey}${cnt > 0 ? ' has-hit' : ''}" title="${escapeHtml(t.desc)}">
      <i class="fcal-legend-gem" aria-hidden="true"></i>
      <span>${escapeHtml(t.label)}</span>
      ${cnt > 0 ? `<b>${cnt}</b>` : ''}
    </span>`;
  }).join('');

  return `
    <div class="fortune-journal-layout">
      ${renderFeaturedFortuneHtml({ selectedDate: activeDate, todayDate, fortuneByDate })}

      <section class="fcal-card" aria-label="签语手札月历">
        <div class="fcal-head">
          <div class="fcal-title-group">
            <h3 class="fcal-month-title">${viewYear}年 ${String(viewMonth).padStart(2, '0')}月</h3>
            <span class="fcal-stats-pill">本月收录 <b>${monthCollected}</b> 天 · 累计 <b>${fortuneByDate.size}</b> 日 · 签库 ${uniqueIds.size}/${TOTAL_FORTUNE_COUNT}</span>
          </div>
          <div class="fcal-nav" role="group" aria-label="日期与月份切换">
            <button type="button" class="fcal-nav-btn is-month" data-cal-action="prev-month" aria-label="上一个月" title="上一个月">«</button>
            <button type="button" class="fcal-nav-btn is-day" data-cal-action="prev-day" aria-label="前一天" title="前一天">‹</button>
            <button type="button" class="fcal-nav-today${isCurrentMonth && activeDate === todayDate ? ' active' : ''}" data-cal-action="today">今日</button>
            <button type="button" class="fcal-nav-btn is-day" data-cal-action="next-day" aria-label="后一天" title="后一天"${activeDate >= todayDate ? ' disabled' : ''}>›</button>
            <button type="button" class="fcal-nav-btn is-month" data-cal-action="next-month" aria-label="下一个月" title="下一个月">»</button>
          </div>
        </div>

        <div class="fcal-weekdays">${weekdayHtml}</div>
        <div class="fcal-grid">${cellsHtml}</div>

        <div class="fcal-legend">
          <span class="fcal-legend-caption">8 阶签运光效图例（点选日期查看往日签票）：</span>
          <div class="fcal-legend-list">${legendHtml}</div>
        </div>
      </section>
    </div>
  `;
}
