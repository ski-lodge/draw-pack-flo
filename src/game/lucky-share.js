/**
 * 好运分享系统（Lucky Buff Share System · 数据库短口令 + 零明文加密密文双模版）
 * 核心规则：
 *   1. 每周一次（东八区周一 00:00 重置），玩家可将「当天获得的 Buff」打包分享给好友（不扣自身库存）。
 *   2. 口令彻底去除 URL 链接格式，仅输出社媒友好的「字母 + 数字 + 符号」组合，不会被微信/小红书/抖音屏蔽：
 *      - 数据库短口令模式（后端在线且已登录）：`PR#XXXX-XXXX@XXXX`（仅 16 位随机索引键，零明文；好友卡片与手气八卦直接存入数据库 `lucky_shares` 表，收件箱粘贴时 O(1) 唯一索引查询，对服务器影响极小）。
 *      - 零明文加密密文模式（游客/离线/静态预览无缝回退）：`PR$...`（随机双字节盐 + Xorshift32 流加密 + 雪崩反馈 + FNV-1a 校验 + Base62 + 符号分组，绝不暴露明文 JSON 或 URL）。
 *   3. 必须进入「好友好运收件箱」粘贴口令领取；每 48 小时可激活 1 份，并额外附赠 +15 星尘，同时触发卡牌店老板熟人引荐八卦彩蛋！
 */

import { getCardCnName } from '../cards-config.js';
import { BUFF_META } from '../config/game-config.js';
import { getAllPacks } from '../packs-registry.js';
import { formatDurationCn, msUntilNextMonday, todayKey, weekKey } from './date-utils.js';
import { evaluateAchievements, getTodayObtainedBuffs, recordDailyBuffObtained } from './engine.js';
import {
  recordFriendReferralForShopkeeper,
  recordShareForShopkeeper,
} from './shopkeeper.js';

export const LUCKY_REDEEM_COOLDOWN_MS = 48 * 60 * 60 * 1000; // 48 小时
export const LUCKY_DB_PREFIX = 'PR#';
export const LUCKY_CIPHER_PREFIX = 'PR$';
export const LUCKY_CODE_PREFIX = LUCKY_CIPHER_PREFIX;

export const BUFF_DESC_MAP = {
  luck: '下一包高罕与异画出现概率大幅提升',
  regret: '对某一包结果不满意时，可一键回退整包重抽',
  wish: '在典藏册锁定 1 张未拥有卡，抽中同阶时 60% 优先命中',
  selector: '在典藏册里任选 1 张未拥有卡直接收录',
  god: '不消耗普通库存，直接开启一包五张全高罕欧皇包',
  boxExpand: '为指定 IP 卡包盒永久扩容 +1 可选卡包槽位（上限 5 包）',
};

const RARITY_RANK_SHARE = { common: 1, rare: 2, holo: 3, ultra: 4, secret: 5, live: 6 };
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const SHORT_KEY_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 去除 0/O/1/I 易混字符
const GROUP_SEPARATORS = ['-', '@', '!', '&'];
const CIPHER_DOMAIN_SEED = 0x7a3f9c51;

function resolveSenderLuckSnapshot(profile) {
  const sk = profile?.shopkeeper || {};
  let friendCard = '';
  let luckMood = 'steady';
  if (sk.lastPull?.topCardCn && (sk.lastPull.isGod || (sk.lastPull.topRank || 0) >= 4)) {
    friendCard = String(sk.lastPull.topCardCn).slice(0, 20);
    luckMood = 'white';
  } else if ((sk.dryStreak || 0) >= 3) {
    luckMood = 'black';
  } else {
    let bestRank = 0;
    for (const pack of getAllPacks()) {
      const owned = profile?.packs?.[pack.id]?.owned || {};
      for (const c of pack.cards) {
        if (!owned[c.id]) continue;
        const rk = RARITY_RANK_SHARE[c.rarity] || 1;
        if (rk >= 4 && rk > bestRank) {
          bestRank = rk;
          friendCard = getCardCnName(c).slice(0, 20);
        }
      }
    }
    if (bestRank >= 5) luckMood = 'white';
  }
  return { friendCard, luckMood };
}

function makeTokenId(nowMs = Date.now()) {
  const randPart = Math.random().toString(36).slice(2, 8);
  return `${nowMs.toString(36)}-${randPart}`;
}

export function generateDbShortKey(len = 12) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += SHORT_KEY_ALPHABET[Math.floor(Math.random() * SHORT_KEY_ALPHABET.length)];
  }
  return out;
}

/** 将 12 位数据库索引键格式化为社媒友好的字母数字符号口令（零明文、零 URL） */
export function formatDbShareCode(shortKey) {
  const clean = String(shortKey || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length < 8) return LUCKY_DB_PREFIX + clean;
  const g1 = clean.slice(0, 4);
  const g2 = clean.slice(4, 8);
  const g3 = clean.slice(8);
  return `${LUCKY_DB_PREFIX}${g1}-${g2}@${g3}`;
}

/* ---------- 零明文流加密 + Base62 + 符号分组编解码（离线/静态环境零服务器压力） ---------- */

function bytesToBase62(bytes) {
  if (!bytes.length) return '';
  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) leadingZeros++;

  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 62;
      carry = (carry / 62) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 62);
      carry = (carry / 62) | 0;
    }
  }
  let res = '0'.repeat(leadingZeros);
  for (let i = digits.length - 1; i >= 0; i--) {
    res += BASE62[digits[i]];
  }
  return res;
}

function base62ToBytes(str) {
  if (!str) return null;
  let leadingZeros = 0;
  while (leadingZeros < str.length && str[leadingZeros] === '0') leadingZeros++;

  const bytes = [0];
  for (let i = 0; i < str.length; i++) {
    const val = BASE62.indexOf(str[i]);
    if (val < 0) return null;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 62;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(leadingZeros + bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[leadingZeros + i] = bytes[bytes.length - 1 - i];
  }
  return out;
}

function computeIntegrity16(bytes) {
  let h = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return [(h >>> 8) & 0xff, h & 0xff];
}

function nextStreamByte(stateObj) {
  let x = stateObj.s >>> 0;
  x ^= (x << 13) >>> 0;
  x ^= x >>> 17;
  x ^= (x << 5) >>> 0;
  stateObj.s = x >>> 0;
  return stateObj.s & 0xff;
}

function encryptBytesWithSalt(plainBytes) {
  const s0 = Math.floor(Math.random() * 256);
  const s1 = Math.floor(Math.random() * 256);
  const st = { s: (CIPHER_DOMAIN_SEED ^ ((s0 << 16) | (s1 << 8) | plainBytes.length)) >>> 0 };
  if (st.s === 0) st.s = 0x13579bdf;

  const body = new Uint8Array(2 + plainBytes.length);
  body[0] = s0;
  body[1] = s1;
  let prev = (s0 ^ s1) & 0xff;
  for (let i = 0; i < plainBytes.length; i++) {
    const ks = nextStreamByte(st);
    const enc = (plainBytes[i] ^ ks ^ prev) & 0xff;
    body[2 + i] = enc;
    prev = enc;
  }
  const [c0, c1] = computeIntegrity16(body);
  const full = new Uint8Array(body.length + 2);
  full.set(body, 0);
  full[body.length] = c0;
  full[body.length + 1] = c1;
  return full;
}

function decryptBytesWithSalt(fullBytes) {
  if (!fullBytes || fullBytes.length < 6) return null;
  const body = fullBytes.subarray(0, fullBytes.length - 2);
  const [c0, c1] = computeIntegrity16(body);
  if (fullBytes[fullBytes.length - 2] !== c0 || fullBytes[fullBytes.length - 1] !== c1) {
    return null;
  }
  const s0 = body[0];
  const s1 = body[1];
  const plainLen = body.length - 2;
  const st = { s: (CIPHER_DOMAIN_SEED ^ ((s0 << 16) | (s1 << 8) | plainLen)) >>> 0 };
  if (st.s === 0) st.s = 0x13579bdf;

  const plain = new Uint8Array(plainLen);
  let prev = (s0 ^ s1) & 0xff;
  for (let i = 0; i < plainLen; i++) {
    const enc = body[2 + i];
    const ks = nextStreamByte(st);
    plain[i] = (enc ^ ks ^ prev) & 0xff;
    prev = enc;
  }
  return plain;
}

const COMPACT_BUFF_LIST = ['luck', 'regret', 'selector', 'god', 'boxExpand', 'wish'];
const COMPACT_MOOD_LIST = ['steady', 'white', 'black'];
const COMPACT_ALIAS_LIST = [
  '星旅藏家',
  '欧皇挚友',
  '秘典同好',
  '流光藏客',
  '全息旅伴',
  '极光行者',
  '银辉好友',
  '典藏知音',
];
const COMPACT_CIPHER_LEN = 11; // 8 bytes (64 bit) -> fixed 11 Base62 chars -> PR$XXXX-XXXX@XXX (16 chars total)

function getFlatCardCatalog() {
  const out = [];
  for (const pack of getAllPacks()) {
    for (const c of pack.cards) out.push(c);
  }
  return out;
}

function findCardCatalogIndex(cardName) {
  if (!cardName) return 0;
  const flat = getFlatCardCatalog();
  const idx = flat.findIndex((c) => getCardCnName(c) === cardName || c.name === cardName);
  return idx >= 0 && idx < 255 ? idx + 1 : 0;
}

function hashSenderByte(senderName) {
  const str = String(senderName || '').trim();
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h & 0xff;
}

function fixed8BytesToBase62(bytes) {
  let v = 0n;
  for (let i = 0; i < 8; i++) {
    v = (v << 8n) | BigInt(bytes[i] & 0xff);
  }
  const chars = new Array(COMPACT_CIPHER_LEN);
  for (let i = COMPACT_CIPHER_LEN - 1; i >= 0; i--) {
    chars[i] = BASE62[Number(v % 62n)];
    v /= 62n;
  }
  return chars.join('');
}

function base62ToFixed8Bytes(str) {
  if (!str || str.length !== COMPACT_CIPHER_LEN) return null;
  let v = 0n;
  for (let i = 0; i < str.length; i++) {
    const idx = BASE62.indexOf(str[i]);
    if (idx < 0) return null;
    v = v * 62n + BigInt(idx);
  }
  if (v >= (1n << 64n)) return null;
  const out = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
}

function encryptCompact5Bytes(plain5) {
  const s0 = Math.floor(Math.random() * 256);
  const st = { s: (CIPHER_DOMAIN_SEED ^ ((s0 << 16) | (plain5.length << 8) | 0xa5)) >>> 0 };
  if (st.s === 0) st.s = 0x13579bdf;

  const body = new Uint8Array(6);
  body[0] = s0;
  let prev = (s0 ^ 0x5c) & 0xff;
  for (let i = 0; i < 5; i++) {
    const ks = nextStreamByte(st);
    const enc = (plain5[i] ^ ks ^ prev) & 0xff;
    body[1 + i] = enc;
    prev = enc;
  }
  const [c0, c1] = computeIntegrity16(body);
  const full = new Uint8Array(8);
  full.set(body, 0);
  full[6] = c0;
  full[7] = c1;
  return full;
}

function decryptCompact8Bytes(full8) {
  if (!full8 || full8.length !== 8) return null;
  const body = full8.subarray(0, 6);
  const [c0, c1] = computeIntegrity16(body);
  if (full8[6] !== c0 || full8[7] !== c1) return null;
  const s0 = body[0];
  const st = { s: (CIPHER_DOMAIN_SEED ^ ((s0 << 16) | (5 << 8) | 0xa5)) >>> 0 };
  if (st.s === 0) st.s = 0x13579bdf;

  const plain = new Uint8Array(5);
  let prev = (s0 ^ 0x5c) & 0xff;
  for (let i = 0; i < 5; i++) {
    const enc = body[1 + i];
    const ks = nextStreamByte(st);
    plain[i] = (enc ^ ks ^ prev) & 0xff;
    prev = enc;
  }
  return plain;
}

function formatCompactCipher(b62) {
  // 11 chars -> PR$XXXX-XXXX@XXX (严格 16 字符，<= 20 字符)
  return `${LUCKY_CIPHER_PREFIX}${b62.slice(0, 4)}-${b62.slice(4, 8)}@${b62.slice(8, 11)}`;
}

function extractCompactNonce(tokenId) {
  const m = String(tokenId || '').match(/^C([0-9A-Z]{1,4})$/i);
  if (m) {
    const n = parseInt(m[1], 36);
    if (Number.isFinite(n) && n >= 1 && n <= 65535) return n;
  }
  return 1 + Math.floor(Math.random() * 65535);
}

/** 编码为严格 16 字符（<= 20 字符）的零明文短口令（PR$XXXX-XXXX@XXX） */
export function encodeLuckyShareCode(payload) {
  const buffIdx = Math.max(0, COMPACT_BUFF_LIST.indexOf(payload.buff || 'luck'));
  const amt = Math.max(1, Math.min(3, Number(payload.amount) || 1));
  const moodIdx = Math.max(0, COMPACT_MOOD_LIST.indexOf(payload.luckMood || 'steady'));
  const cardIdx = findCardCatalogIndex(payload.friendCard);
  const nonce = extractCompactNonce(payload.tokenId);
  const senderTag = hashSenderByte(payload.senderName || '星旅藏家');

  const plain5 = new Uint8Array(5);
  plain5[0] = (buffIdx & 0x07) | (((amt - 1) & 0x03) << 3) | ((moodIdx & 0x03) << 5);
  plain5[1] = cardIdx & 0xff;
  plain5[2] = (nonce >>> 8) & 0xff;
  plain5[3] = nonce & 0xff;
  plain5[4] = senderTag & 0xff;

  const full8 = encryptCompact5Bytes(plain5);
  return formatCompactCipher(fixed8BytesToBase62(full8));
}

function decodeCompact5Bytes(plain5) {
  const buffIdx = plain5[0] & 0x07;
  const buffKey = COMPACT_BUFF_LIST[buffIdx];
  if (!buffKey || !BUFF_META[buffKey]) return null;
  const amount = Math.max(1, Math.min(3, ((plain5[0] >>> 3) & 0x03) + 1));
  const moodIdx = (plain5[0] >>> 5) & 0x03;
  const luckMood = COMPACT_MOOD_LIST[moodIdx] || 'steady';
  const cardIdx = plain5[1];
  const flatCards = getFlatCardCatalog();
  const cardObj = cardIdx > 0 && cardIdx <= flatCards.length ? flatCards[cardIdx - 1] : null;
  const friendCard = cardObj ? getCardCnName(cardObj).slice(0, 20) : '';
  const nonce = ((plain5[2] << 8) | plain5[3]) & 0xffff;
  const tokenId = `C${nonce.toString(36).toUpperCase().padStart(4, '0')}`;
  const senderByte = plain5[4];
  const alias = COMPACT_ALIAS_LIST[senderByte % COMPACT_ALIAS_LIST.length];
  const tagHex = (senderByte & 0x1f).toString(16).toUpperCase().padStart(2, '0');
  const senderName = `${alias}#${tagHex}`;

  return {
    tokenId,
    buff: buffKey,
    amount,
    source: '好友好运祝福',
    senderName,
    note: `好友把【${BUFF_META[buffKey].name}】的好运传递给你啦！`,
    friendCard,
    luckMood,
    week: weekKey(),
    date: todayKey(),
    createdAt: Date.now(),
  };
}

function normalizeDecodedPayload(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const buffKey = obj.b && BUFF_META[obj.b] ? obj.b : 'luck';
  return {
    tokenId: String(obj.id || makeTokenId()),
    buff: buffKey,
    amount: Math.max(1, Math.min(3, Number(obj.a) || 1)),
    source: String(obj.src || '好友好运祝福').slice(0, 24),
    senderName: String(obj.s || '神秘藏家').slice(0, 18),
    note: String(obj.n || '').slice(0, 40),
    friendCard: obj.fc ? String(obj.fc).slice(0, 20) : '',
    luckMood: obj.fm === 'white' || obj.fm === 'black' || obj.fm === 'steady' ? obj.fm : '',
    week: String(obj.w || ''),
    date: String(obj.d || ''),
    createdAt: Number(obj.at) || Date.now(),
  };
}

/** 识别口令类型：数据库短口令（PR#...）返回 { kind: 'db', shortKey }，密文口令（PR$...）返回解密后的 payload */
export function parseLuckyShareInput(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  // 从社媒复制的带文案句子中自动提取口令本体
  const text = rawInput.trim();
  if (!text) return null;

  const dbMatch = text.match(/PR#([A-Za-z0-9\-@!&]{8,28})/i);
  if (dbMatch && dbMatch[1]) {
    const shortKey = dbMatch[1].replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (shortKey.length >= 8) {
      return { kind: 'db', shortKey };
    }
  }

  const cipherMatch = text.match(/PR\$([A-Za-z0-9\-@!&+]+)/);
  if (cipherMatch && cipherMatch[1]) {
    const stripped = cipherMatch[1].replace(/[^A-Za-z0-9]/g, '');
    // 新版 16 字符紧凑二进制短口令（11 位 Base62）
    if (stripped.length === COMPACT_CIPHER_LEN) {
      const full8 = base62ToFixed8Bytes(stripped);
      const plain5 = decryptCompact8Bytes(full8);
      if (!plain5) return null;
      const payload = decodeCompact5Bytes(plain5);
      return payload ? { kind: 'cipher', payload } : null;
    }
    // 兼容历史长密文口令
    const rawBytes = base62ToBytes(stripped);
    const plainBytes = decryptBytesWithSalt(rawBytes);
    if (!plainBytes) return null;
    try {
      const obj = JSON.parse(new TextDecoder().decode(plainBytes));
      const payload = normalizeDecodedPayload(obj);
      return payload ? { kind: 'cipher', payload } : null;
    } catch {
      return null;
    }
  }

  return null;
}

/** 同步解析本地密文口令（用于单元测试或离线密文解析） */
export function decodeLuckyShareCode(rawInput) {
  const parsed = parseLuckyShareInput(rawInput);
  if (parsed?.kind === 'cipher') return parsed.payload;
  return null;
}

/** 异步解析好友输入的好运口令：PR#... 走数据库 O(1) 唯一索引查询，PR$... 本地解密 */
export async function resolveLuckyShareCode(rawInput, { lookupDb } = {}) {
  const parsed = parseLuckyShareInput(rawInput);
  if (!parsed) {
    return {
      ok: false,
      reason: 'invalid_code',
      message: '口令格式无效或校验未通过，请确认已完整复制好友的 PR# 或 PR$ 好运口令',
    };
  }
  if (parsed.kind === 'db') {
    if (typeof lookupDb !== 'function') {
      return {
        ok: false,
        reason: 'db_offline',
        message: '该口令为云端数据库短口令，请连接云存档服务后再试',
      };
    }
    const remote = await lookupDb(parsed.shortKey);
    if (!remote) {
      return {
        ok: false,
        reason: 'not_found',
        message: '未在数据库中查到该好运口令，请核对字符或确认云端服务已在线',
      };
    }
    return { ok: true, payload: remote };
  }
  return { ok: true, payload: parsed.payload };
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

/**
 * 每周一次：分享当天获得的 Buff（不扣自身库存）
 * - 优先写入数据库 `lucky_shares` 生成 16 位零明文短口令（`PR#XXXX-XXXX@XXXX`）
 * - 若未连接后端/游客状态，自动降级为本地流加密密文口令（`PR$...`），完全不依赖链接地址
 */
export async function createWeeklyLuckyShare(
  profile,
  { buff, amount = 1, source = '今日开运祝福', senderName = '神秘藏家', note = '', publishDb = null },
  nowMs = Date.now()
) {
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
  const senderSnap = resolveSenderLuckSnapshot(profile);

  const compactNonce = 1 + Math.floor(Math.random() * 65535);
  const compactTokenId = `C${compactNonce.toString(36).toUpperCase().padStart(4, '0')}`;
  const shortKey = generateDbShortKey(12);
  const payload = {
    tokenId: compactTokenId,
    shortKey,
    buff: chosenBuff,
    amount: finalAmount,
    source: finalSource,
    senderName: (senderName || '神秘藏家').slice(0, 18),
    note: (note || `把今天抽到的【${BUFF_META[chosenBuff].name}】好运分你一份！`).slice(0, 40),
    friendCard: senderSnap.friendCard,
    luckMood: senderSnap.luckMood,
    week: status.week,
    date: todayKey(new Date(nowMs)),
    createdAt: nowMs,
  };

  let code = '';
  let storedInDb = false;
  if (typeof publishDb === 'function') {
    const dbPayload = { ...payload, tokenId: makeTokenId(nowMs) };
    const dbRec = await publishDb(dbPayload).catch(() => null);
    if (dbRec) {
      payload.tokenId = dbPayload.tokenId;
      code = formatDbShareCode(shortKey);
      storedInDb = true;
    }
  }
  if (!code) {
    code = encodeLuckyShareCode(payload);
  }

  const record = { ...payload, code, storedInDb };

  if (!profile.share) profile.share = {};
  profile.share.lastSharedWeek = status.week;
  profile.share.lastSharedAt = nowMs;
  profile.share.lastSharedCard = record;
  profile.share.sentHistory = [record, ...(profile.share.sentHistory || [])].slice(0, 20);
  profile.stats.luckShared = (profile.stats.luckShared || 0) + 1;
  const shopkeeperShareRes = recordShareForShopkeeper(profile, new Date(nowMs));
  profile.updatedAt = nowMs;

  const unlockedAchievements = evaluateAchievements(profile);
  return {
    ok: true,
    record,
    storedInDb,
    shopkeeperAffinityGain: shopkeeperShareRes?.added || 0,
    unlockedAchievements,
  };
}

/** 接收好友好运 Buff 口令（仅支持在收件箱手动粘贴，支持数据库短口令与密文口令） */
export async function receiveLuckyShareToInbox(profile, rawCodeOrPayload, { lookupDb = null, nowMs = Date.now() } = {}) {
  let payload = null;
  if (typeof rawCodeOrPayload === 'string') {
    const resolved = await resolveLuckyShareCode(rawCodeOrPayload, { lookupDb });
    if (!resolved.ok) return resolved;
    payload = resolved.payload;
  } else {
    payload = rawCodeOrPayload;
  }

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
  recordFriendReferralForShopkeeper(profile, item, new Date(nowMs));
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
  recordFriendReferralForShopkeeper(profile, item, new Date(nowMs));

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
