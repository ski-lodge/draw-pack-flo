/**
 * 好运分享系统（Lucky Buff Share System）
 * 核心规则：
 *   1. 每周一次（东八区周一 00:00 重置），玩家可将「当天获得的 Buff」打包分享给好友（生成口令 + 链接）
 *      —— 分享仅传递一份「好运祝福副本」，不会扣除发送者自身的 Buff 数量。
 *   2. 好友收到口令或打开 `?luck=...` 链接后，好运 Buff 会存入「好运收件箱」。
 *   3. 每 48 小时仅能激活使用 1 次收到的好友好运 Buff（超过 1 份会暂存收件箱等待冷却结束）。
 *   4. 激活后立即获得对应的 Buff + 额外 15 星尘赠礼，并推进分享与羁绊隐藏成就。
 */

import { BUFF_META } from '../config/game-config.js';
import { formatDurationCn, msUntilNextMonday, todayKey, weekKey } from './date-utils.js';
import { evaluateAchievements, getTodayObtainedBuffs, recordDailyBuffObtained } from './engine.js';

export const LUCKY_REDEEM_COOLDOWN_MS = 48 * 60 * 60 * 1000; // 48 小时
export const LUCKY_CODE_PREFIX = 'PRISM-BUFF-';

export const BUFF_DESC_MAP = {
  luck: '下一包高罕与异画出现概率大幅提升',
  regret: '对某一包结果不满意时，可一键回退整包重抽',
  selector: '在典藏册里任选 1 张未拥有卡直接收录',
  god: '不消耗普通库存，直接开启一包五张全高罕欧皇包',
  boxExpand: '为指定 IP 卡包盒永久扩容 +1 可选卡包槽位（上限 5 包）',
};

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function makeTokenId(nowMs = Date.now()) {
  const randPart = Math.random().toString(36).slice(2, 8);
  return `${nowMs.toString(36)}-${randPart}`;
}

export function encodeLuckyShareCode(payload) {
  const compact = {
    v: 2,
    t: 'buff',
    id: payload.tokenId,
    b: payload.buff,
    a: payload.amount || 1,
    src: payload.source || '今日开运祝福',
    s: (payload.senderName || '神秘藏家').slice(0, 18),
    n: (payload.note || '').slice(0, 40),
    w: payload.week || weekKey(),
    d: payload.date || todayKey(),
    at: payload.createdAt || Date.now(),
  };
  return LUCKY_CODE_PREFIX + toBase64Url(JSON.stringify(compact));
}

export function decodeLuckyShareCode(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  let text = rawInput.trim();
  if (!text) return null;

  try {
    if (text.includes('luck=')) {
      const m = text.match(/[?&#]luck=([A-Za-z0-9_\-]+)/);
      if (m && m[1]) text = m[1];
    }
  } catch {}

  if (text.toUpperCase().startsWith(LUCKY_CODE_PREFIX)) {
    text = text.slice(LUCKY_CODE_PREFIX.length).trim();
  } else if (text.toUpperCase().startsWith('PRISM-LUCK-')) {
    text = text.slice('PRISM-LUCK-'.length).trim();
  }

  try {
    const obj = JSON.parse(fromBase64Url(text));
    if (!obj || typeof obj !== 'object') return null;
    // 兼容旧版卡片口令自动转为幸运加持 Buff
    const buffKey = obj.b && BUFF_META[obj.b] ? obj.b : 'luck';
    return {
      tokenId: String(obj.id || makeTokenId()),
      buff: buffKey,
      amount: Math.max(1, Math.min(3, Number(obj.a) || 1)),
      source: String(obj.src || '好友好运祝福').slice(0, 24),
      senderName: String(obj.s || '神秘藏家').slice(0, 18),
      note: String(obj.n || '').slice(0, 40),
      week: String(obj.w || ''),
      date: String(obj.d || ''),
      createdAt: Number(obj.at) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function buildLuckyShareUrl(code) {
  const bare = code.startsWith(LUCKY_CODE_PREFIX) ? code.slice(LUCKY_CODE_PREFIX.length) : code;
  try {
    const u = new URL(window.location.href);
    u.search = '';
    u.hash = '';
    u.searchParams.set('luck', bare);
    return u.toString();
  } catch {
    return `?luck=${bare}`;
  }
}

export function detectAndConsumeLuckyShareUrl() {
  try {
    const u = new URL(window.location.href);
    const token = u.searchParams.get('luck');
    if (!token) return null;
    u.searchParams.delete('luck');
    window.history.replaceState({}, '', u.pathname + u.search + u.hash);
    return decodeLuckyShareCode(token);
  } catch {
    return null;
  }
}

export function getWeeklyShareStatus(profile, nowMs = Date.now()) {
  const curWeek = weekKey(new Date(nowMs));
  const usedThisWeek = profile?.share?.lastSharedWeek === curWeek;
  return {
    week: curWeek,
    canShare: !usedThisWeek,
    usedThisWeek,
    msUntilReset: msUntilNextMonday(new Date(nowMs)),
    resetLabel: formatDurationCn(msUntilNextMonday(new Date(nowMs))),
    lastShared: profile?.share?.lastSharedCard || null,
  };
}

export function getRedeemCooldownMs(profile, nowMs = Date.now()) {
  const lastAt = Number(profile?.share?.lastRedeemedAt || 0);
  if (!lastAt) return 0;
  return Math.max(0, LUCKY_REDEEM_COOLDOWN_MS - (nowMs - lastAt));
}

/** 每周一次：分享当天获得的 Buff（不扣除发送者自身的 Buff） */
export function createWeeklyLuckyShare(profile, { buff, amount = 1, source = '今日开运祝福', senderName = '神秘藏家', note = '' }, nowMs = Date.now()) {
  const status = getWeeklyShareStatus(profile, nowMs);
  if (!status.canShare) {
    return {
      ok: false,
      reason: 'weekly_limit',
      message: `本周好运分享额度已使用，将在 ${status.resetLabel}后（下周一 00:00）重置`,
    };
  }

  const todayBuffs = getTodayObtainedBuffs(profile);
  const chosenBuff = buff && BUFF_META[buff] ? buff : todayBuffs[0]?.buff;
  if (!chosenBuff || !BUFF_META[chosenBuff]) {
    return {
      ok: false,
      reason: 'no_today_buff',
      message: '今天尚未获得可分享的 Buff，完成每日签到、碰一碰玩具或达成成就即可获得今日 Buff',
    };
  }

  const matched = todayBuffs.find((b) => b.buff === chosenBuff);
  const finalAmount = Math.max(1, Number(amount || matched?.amount || 1));
  const finalSource = source || matched?.source || '今日开运祝福';

  const tokenId = makeTokenId(nowMs);
  const payload = {
    tokenId,
    buff: chosenBuff,
    amount: finalAmount,
    source: finalSource,
    senderName: (senderName || '神秘藏家').slice(0, 18),
    note: (note || `把今天抽到的【${BUFF_META[chosenBuff].name}】好运分你一份！`).slice(0, 40),
    week: status.week,
    date: todayKey(new Date(nowMs)),
    createdAt: nowMs,
  };

  const code = encodeLuckyShareCode(payload);
  const shareUrl = buildLuckyShareUrl(code);
  const record = { ...payload, code, shareUrl };

  if (!profile.share) profile.share = {};
  profile.share.lastSharedWeek = status.week;
  profile.share.lastSharedAt = nowMs;
  profile.share.lastSharedCard = record;
  profile.share.sentHistory = [record, ...(profile.share.sentHistory || [])].slice(0, 20);
  profile.stats.luckShared = (profile.stats.luckShared || 0) + 1;
  profile.updatedAt = nowMs;

  const unlockedAchievements = evaluateAchievements(profile);
  return { ok: true, record, unlockedAchievements };
}

/** 接收好友好运 Buff 口令/链接并暂存至收件箱 */
export function receiveLuckyShareToInbox(profile, rawCodeOrPayload, nowMs = Date.now()) {
  const payload =
    typeof rawCodeOrPayload === 'string'
      ? decodeLuckyShareCode(rawCodeOrPayload)
      : rawCodeOrPayload;

  if (!payload || !payload.tokenId || !BUFF_META[payload.buff]) {
    return { ok: false, reason: 'invalid_code', message: '口令无效或已损坏，请检查是否完整复制了好友的好运口令' };
  }

  if (!profile.share) profile.share = {};
  const redeemed = new Set(profile.share.redeemedTokens || []);
  if (redeemed.has(payload.tokenId)) {
    return { ok: false, reason: 'already_redeemed', message: '这份好友好运 Buff 你已经激活使用过了' };
  }

  const sentIds = new Set((profile.share.sentHistory || []).map((s) => s.tokenId));
  if (sentIds.has(payload.tokenId)) {
    return { ok: false, reason: 'self_share', message: '不能领取自己发出的好运 Buff 哦，快发给好友试试吧！' };
  }

  const inbox = Array.isArray(profile.share.inbox) ? profile.share.inbox : [];
  if (inbox.some((item) => item.tokenId === payload.tokenId)) {
    return { ok: false, reason: 'already_in_inbox', message: '这份好友好运 Buff 已经在你的收件箱里了' };
  }

  const item = {
    ...payload,
    receivedAt: nowMs,
  };
  profile.share.inbox = [item, ...inbox].slice(0, 30);
  profile.updatedAt = nowMs;
  return { ok: true, item };
}

/** 从收件箱激活使用 1 份收到的好运 Buff（严格校验 48 小时冷却） */
export function redeemInboxLuckyCard(profile, tokenId, nowMs = Date.now()) {
  const cooldownMs = getRedeemCooldownMs(profile, nowMs);
  if (cooldownMs > 0) {
    return {
      ok: false,
      reason: 'cooldown',
      cooldownMs,
      message: `每 48 小时仅能使用 1 份收到的好运 Buff，距离下次可用还需 ${formatDurationCn(cooldownMs)}`,
    };
  }

  const inbox = Array.isArray(profile?.share?.inbox) ? profile.share.inbox : [];
  const idx = inbox.findIndex((item) => item.tokenId === tokenId);
  if (idx < 0) {
    return { ok: false, reason: 'not_found', message: '未在收件箱中找到这份好运 Buff' };
  }

  const item = inbox[idx];
  const buffKey = BUFF_META[item.buff] ? item.buff : 'luck';
  const amount = Math.max(1, Number(item.amount) || 1);

  profile.buffs[buffKey] = (profile.buffs[buffKey] || 0) + amount;
  recordDailyBuffObtained(profile, buffKey, amount, `好友 ${item.senderName} 分享`);

  const bonusStardust = 15;
  profile.stardust = (profile.stardust || 0) + bonusStardust;
  profile.stats.stardustEarned = (profile.stats.stardustEarned || 0) + bonusStardust;
  profile.stats.luckRedeemed = (profile.stats.luckRedeemed || 0) + 1;
  if (buffKey !== 'luck') {
    profile.stats.luckHighRedeemed = (profile.stats.luckHighRedeemed || 0) + 1;
  }

  profile.share.inbox.splice(idx, 1);
  profile.share.lastRedeemedAt = nowMs;
  profile.share.redeemedTokens = [item.tokenId, ...(profile.share.redeemedTokens || [])].slice(0, 200);
  profile.updatedAt = nowMs;

  const unlockedAchievements = evaluateAchievements(profile);
  return {
    ok: true,
    item,
    buffKey,
    buffMeta: BUFF_META[buffKey],
    amount,
    bonusStardust,
    unlockedAchievements,
  };
}
