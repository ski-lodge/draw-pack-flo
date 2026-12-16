/**
 * 日期与周期工具：统一按配置时区（默认北京时间）计算「今天」、天数差、ISO 周次与倒计时
 */
import { GAME_CONFIG } from '../config/game-config.js';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: GAME_CONFIG.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const hourFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: GAME_CONFIG.timeZone,
  hour: '2-digit',
  hour12: false,
});

/** 返回 'YYYY-MM-DD' */
export function todayKey(now = new Date()) {
  return fmt.format(now);
}

/** 返回配置时区下的当前小时（0..23） */
export function currentLocalHour(now = new Date()) {
  const h = Number(hourFmt.format(now));
  return Number.isFinite(h) ? h % 24 : now.getHours();
}

function keyToUtcDays(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/** b - a 的天数差（a、b 均为 'YYYY-MM-DD'） */
export function daysBetween(a, b) {
  if (!a || !b) return Infinity;
  return keyToUtcDays(b) - keyToUtcDays(a);
}

/** 返回配置时区下的 ISO 周标识，例如 '2026-W51'（每周一 00:00 刷新） */
export function weekKey(now = new Date()) {
  const [y, m, d] = todayKey(now).split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** 计算距离下周一 00:00（配置时区）还剩多少毫秒（近似值，用于界面倒计时展示） */
export function msUntilNextMonday(now = new Date()) {
  const [y, m, d] = todayKey(now).split('-').map(Number);
  const curUtc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = curUtc.getUTCDay() || 7; // 1=Mon .. 7=Sun
  const daysLeft = 8 - dayNum;
  const h = currentLocalHour(now);
  const min = now.getMinutes();
  const msIntoDay = (h * 60 + min) * 60000;
  return Math.max(60000, daysLeft * 86400000 - msIntoDay);
}

/** 将毫秒格式化为易读中文剩余时长 */
export function formatDurationCn(ms) {
  const safe = Math.max(0, Math.floor(ms));
  const totalMin = Math.ceil(safe / 60000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin % (60 * 24)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${mins} 分钟`;
  return `${Math.max(1, mins)} 分钟`;
}

/** 检测今日（Asia/Shanghai）是否处于传统/现代节日窗口，支持开发模式模拟 */
export function detectFestivalToday(date = new Date()) {
  if (typeof window !== 'undefined' && window.__PRISM_DEBUG_FESTIVAL) {
    return window.__PRISM_DEBUG_FESTIVAL;
  }
  const key = todayKey(date); // YYYY-MM-DD
  const [, mm, dd] = key.split('-');
  const md = `${mm}-${dd}`;

  // 固定阳历节日
  if (md === '01-01' || md === '12-31') return { key: 'new_year', category: 'spring', name: '元旦跨年' };
  if (md === '02-14') return { key: 'valentine', category: 'love', name: '情人节' };
  if (md === '10-31') return { key: 'halloween', category: 'winter', name: '万圣夜' };
  if (md === '12-21' || md === '12-22') return { key: 'winter_solstice', category: 'winter', name: '冬至' };
  if (md === '12-24' || md === '12-25') return { key: 'christmas', category: 'winter', name: '圣诞节' };

  // 2025-2028 农历主要节日映射（春节/元宵/端午/七夕/中秋）
  const LUNAR_MAP = {
    '2025-01-28': { key: 'spring_festival', category: 'spring', name: '除夕新春' },
    '2025-01-29': { key: 'spring_festival', category: 'spring', name: '春节' },
    '2025-01-30': { key: 'spring_festival', category: 'spring', name: '新春佳节' },
    '2025-02-12': { key: 'lantern', category: 'spring', name: '元宵节' },
    '2025-05-31': { key: 'dragon_boat', category: 'moon', name: '端午节' },
    '2025-08-29': { key: 'qixi', category: 'love', name: '七夕节' },
    '2025-10-06': { key: 'mid_autumn', category: 'moon', name: '中秋节' },
    '2026-02-16': { key: 'spring_festival', category: 'spring', name: '除夕新春' },
    '2026-02-17': { key: 'spring_festival', category: 'spring', name: '春节' },
    '2026-02-18': { key: 'spring_festival', category: 'spring', name: '新春佳节' },
    '2026-03-03': { key: 'lantern', category: 'spring', name: '元宵节' },
    '2026-06-19': { key: 'dragon_boat', category: 'moon', name: '端午节' },
    '2026-08-19': { key: 'qixi', category: 'love', name: '七夕节' },
    '2026-09-25': { key: 'mid_autumn', category: 'moon', name: '中秋节' },
    '2027-02-05': { key: 'spring_festival', category: 'spring', name: '除夕新春' },
    '2027-02-06': { key: 'spring_festival', category: 'spring', name: '春节' },
    '2027-02-07': { key: 'spring_festival', category: 'spring', name: '新春佳节' },
    '2027-02-20': { key: 'lantern', category: 'spring', name: '元宵节' },
    '2027-06-09': { key: 'dragon_boat', category: 'moon', name: '端午节' },
    '2027-08-08': { key: 'qixi', category: 'love', name: '七夕节' },
    '2027-09-15': { key: 'mid_autumn', category: 'moon', name: '中秋节' },
    '2028-01-25': { key: 'spring_festival', category: 'spring', name: '除夕新春' },
    '2028-01-26': { key: 'spring_festival', category: 'spring', name: '春节' },
    '2028-02-10': { key: 'lantern', category: 'spring', name: '元宵节' },
    '2028-05-28': { key: 'dragon_boat', category: 'moon', name: '端午节' },
    '2028-08-26': { key: 'qixi', category: 'love', name: '七夕节' },
    '2028-10-03': { key: 'mid_autumn', category: 'moon', name: '中秋节' },
  };
  return LUNAR_MAP[key] || null;
}
