/**
 * 按当前 IP 卡包分包预加载 + Cache API 本地持久化 + Service Worker 注册管理
 * - 首次启动全量加载当前默认 IP 卡包素材，切换其他 IP 时二次按需全量加载目标 IP 卡包素材
 * - 所有已拉取素材写入 `prism-media-v2` Cache Storage，并申请 `navigator.storage.persist()` 持久化保护
 * - 下次启动或切回已缓存卡包时自动命中本地缓存，跳过加载进度条直接秒进，弱网环境翻卡零卡顿
 */

import { getCardVoiceEntry, PACK_BGM_CONFIG } from './config/voice-lines.js';

export const MEDIA_CACHE_NAME = 'prism-media-v2';

const SHARED_SFX_URLS = [
  'assets/audio/sfx/pack-shake-1.mp3',
  'assets/audio/sfx/pack-shake-2.mp3',
  'assets/audio/sfx/pack-shake-3.mp3',
  'assets/audio/sfx/pack-shake-heavy.mp3',
  'assets/audio/sfx/pack-foil-grab.mp3',
  'assets/audio/sfx/pack-cards-rattle.mp3',
  'assets/audio/sfx/card-peek-common.mp3',
  'assets/audio/sfx/card-peek-ultra.mp3',
  'assets/audio/sfx/pack-peek-gem.mp3',
  'assets/audio/sfx/pack-peek-gem-long.mp3',
  'assets/audio/sfx/pack-peek-aura.mp3',
];

const sessionLoadedPackIds = new Set();

function toAbsoluteUrl(relPath) {
  try {
    return new URL(relPath, window.location.origin + '/').href;
  } catch {
    return relPath;
  }
}

export function initPersistentMediaCache() {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith('prism-media-') && k !== MEDIA_CACHE_NAME)
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => {});
    }
  } catch {}

  try {
    if (
      !import.meta.env.PROD &&
      'serviceWorker' in navigator &&
      (window.isSecureContext || window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
  } catch {}

  try {
    if (navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  } catch {}
}

export function collectPackAssetUrls(pack, ipId, { includeSharedSfx = true } = {}) {
  const urls = new Set();
  if (pack?.brand?.coverEmblem) urls.add(pack.brand.coverEmblem);

  const bgmCfg = PACK_BGM_CONFIG[ipId];
  if (bgmCfg?.customUrl) urls.add(bgmCfg.customUrl);
  if (bgmCfg?.godCustomUrl) urls.add(bgmCfg.godCustomUrl);

  if (includeSharedSfx) {
    for (const sfx of SHARED_SFX_URLS) urls.add(sfx);
  }

  for (const card of pack?.cards || []) {
    if (card.thumb) urls.add(card.thumb);
    if (card.image) urls.add(card.image);
    if (card.liveMedia?.url) urls.add(card.liveMedia.url);
    else if (typeof card.liveMedia === 'string') urls.add(card.liveMedia);
    const voiceEntry = getCardVoiceEntry(card);
    if (voiceEntry?.voiceUrl) urls.add(voiceEntry.voiceUrl);
  }

  return [...urls].map(toAbsoluteUrl);
}

/**
 * 按卡包确保全部素材已落盘至 Cache API：
 * - 若本地缓存已全部命中，直接返回 `{ fromCache: true }`，零等待不弹出进度条
 * - 若首次访问或切至未缓存的新 IP 卡包，以 6 路并发拉取并实时回报进度
 */
export async function ensurePackAssetsCached(
  pack,
  ipId,
  { onStart = null, onProgress = null, onComplete = null, includeSharedSfx = true } = {}
) {
  if (!pack) return { fromCache: true, total: 0, fetched: 0 };
  if (sessionLoadedPackIds.has(pack.id)) {
    return { fromCache: true, total: 0, fetched: 0 };
  }

  const urls = collectPackAssetUrls(pack, ipId, { includeSharedSfx });
  const total = urls.length;
  if (total === 0) {
    sessionLoadedPackIds.add(pack.id);
    return { fromCache: true, total: 0, fetched: 0 };
  }

  const canUseCacheApi = typeof window !== 'undefined' && 'caches' in window;
  let cache = null;
  let missingUrls = urls;

  if (canUseCacheApi) {
    try {
      cache = await caches.open(MEDIA_CACHE_NAME);
      const checks = await Promise.all(
        urls.map(async (u) => ({ url: u, hit: Boolean(await cache.match(u)) }))
      );
      missingUrls = checks.filter((c) => !c.hit).map((c) => c.url);
    } catch {
      cache = null;
      missingUrls = urls;
    }
  }

  // 已全部命中持久化缓存：直接秒开，完全跳过加载条
  if (missingUrls.length === 0) {
    sessionLoadedPackIds.add(pack.id);
    return { fromCache: true, total, fetched: 0 };
  }

  const alreadyCached = total - missingUrls.length;
  onStart?.({ total, alreadyCached, toFetch: missingUrls.length });
  onProgress?.({ done: alreadyCached, total, pct: Math.round((alreadyCached / total) * 100) });

  let done = alreadyCached;
  let cursor = 0;
  const concurrency = 6;

  async function worker() {
    while (cursor < missingUrls.length) {
      const targetUrl = missingUrls[cursor++];
      try {
        const isCrossOrigin = !targetUrl.startsWith(window.location.origin);
        const res = await fetch(targetUrl, {
          mode: isCrossOrigin ? 'cors' : 'same-origin',
          cache: 'default',
        });
        if (res && res.ok && res.status === 200) {
          if (cache) {
            await cache.put(targetUrl, res.clone()).catch(() => {});
          } else {
            // 无 Cache API 环境也完整读取响应体以触发浏览器 HTTP 缓存
            await res.arrayBuffer().catch(() => {});
          }
        }
      } catch {
        // 单个资源偶发失败不阻塞进场
      } finally {
        done += 1;
        onProgress?.({
          done,
          total,
          pct: Math.min(100, Math.round((done / total) * 100)),
        });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, missingUrls.length) }, () => worker()));
  sessionLoadedPackIds.add(pack.id);
  onComplete?.({ total, fetched: missingUrls.length });
  return { fromCache: false, total, fetched: missingUrls.length };
}
