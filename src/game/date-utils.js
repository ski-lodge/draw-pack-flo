/**
 * 日期工具：统一按配置时区（默认北京时间）计算「今天」与天数差
 */
import { GAME_CONFIG } from '../config/game-config.js';

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: GAME_CONFIG.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 返回 'YYYY-MM-DD' */
export function todayKey(now = new Date()) {
  return fmt.format(now);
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
