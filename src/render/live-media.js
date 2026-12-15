/**
 * Tier-6 `LIVE RARE` 动态图媒体驱动器
 * - 原生支持 `.gif`（基于 PixiJS v8 内置 `pixi.js/gif` `GifSource` 解码至常驻 GPU 帧队列，零每帧重绘）
 * - 原生支持 `.mp4` / `.webm` 循环视频（离屏 `<video>` -> 持久化 `CanvasSource` 按帧增量更新）
 * - 自动按 9:16 卡面比例无失真裁切非标尺寸动态图，并按 URL 全局复用缓存，防止重复解码与显存浪费
 */

import { Texture } from 'pixi.js';
import { GifSource } from 'pixi.js/gif';

const CARD_ASPECT = 9 / 16;

const mediaCache = new Map(); // url -> controller
const mediaPending = new Map(); // url -> Promise<controller>

function drawCoverToCanvas(source, targetW, targetH) {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  const sw0 = source.videoWidth || source.width || targetW;
  const sh0 = source.videoHeight || source.height || targetH;
  const srcRatio = sw0 / Math.max(1, sh0);
  const dstRatio = targetW / targetH;
  let sx = 0, sy = 0, sw = sw0, sh = sh0;
  if (srcRatio > dstRatio) {
    sw = sh0 * dstRatio;
    sx = (sw0 - sw) * 0.5;
  } else {
    sh = sw0 / dstRatio;
    sy = (sh0 - sh) * 0.5;
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return canvas;
}

async function fetchArrayBufferWithRetry(url, retries = 2) {
  let lastErr = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
      return await res.arrayBuffer();
    } catch (err) {
      lastErr = err;
      if (i < retries) {
        await new Promise((r) => setTimeout(r, (i + 1) * 320));
      }
    }
  }
  throw lastErr;
}

async function loadGifController(url) {
  const buf = await fetchArrayBufferWithRetry(url, 2);
  const gifSource = GifSource.from(buf, { autoGarbageCollect: false });

  // 如果素材本身非 9:16（例如后续用户上传方形/横版 GIF），在解码阶段一次性裁剪为 9:16，保证卡面无拉伸
  const ratio = gifSource.width / Math.max(1, gifSource.height);
  const needsCrop = Math.abs(ratio - CARD_ASPECT) > 0.045;
  let frames;

  if (needsCrop) {
    const outW = Math.min(540, Math.max(270, Math.round(Math.min(gifSource.width, gifSource.height * CARD_ASPECT))));
    const outH = Math.round(outW / CARD_ASPECT);
    let cursor = 0;
    frames = gifSource.frames.map((f) => {
      const delay = Math.max(30, f.end - f.start || 80);
      const croppedCanvas = drawCoverToCanvas(f.texture.source.resource, outW, outH);
      const tex = Texture.from(croppedCanvas);
      tex.source.autoGarbageCollect = false;
      const item = { start: cursor, end: cursor + delay, texture: tex };
      cursor += delay;
      return item;
    });
    gifSource.destroy();
  } else {
    let cursor = 0;
    frames = gifSource.frames.map((f) => {
      const delay = Math.max(30, f.end - f.start || 80);
      f.texture.source.autoGarbageCollect = false;
      const item = { start: cursor, end: cursor + delay, texture: f.texture };
      cursor += delay;
      return item;
    });
  }

  const durationMs = Math.max(100, frames[frames.length - 1]?.end || 1000);

  return {
    kind: 'gif',
    url,
    frameCount: frames.length,
    durationMs,
    getFrame(clockSec) {
      if (!frames.length) return null;
      const tMs = ((clockSec * 1000) % durationMs + durationMs) % durationMs;
      // 线性扫描（通常 12~48 帧，极快且缓存命中率极高）
      for (let i = 0; i < frames.length; i++) {
        if (tMs < frames[i].end) {
          return { index: i, texture: frames[i].texture, updated: false };
        }
      }
      const last = frames.length - 1;
      return { index: last, texture: frames[last].texture, updated: false };
    },
  };
}

function loadVideoController(url) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';

    const onError = () => reject(new Error(`Failed to load live video: ${url}`));
    const onReady = () => {
      video.removeEventListener('error', onError);
      const outW = 360;
      const outH = 640;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      const texture = Texture.from(canvas);
      texture.source.autoGarbageCollect = false;

      let lastVideoTime = -1;
      let tickId = 0;

      const drawNow = () => {
        const vw = video.videoWidth || outW;
        const vh = video.videoHeight || outH;
        const srcRatio = vw / Math.max(1, vh);
        const dstRatio = outW / outH;
        let sx = 0, sy = 0, sw = vw, sh = vh;
        if (srcRatio > dstRatio) {
          sw = vh * dstRatio;
          sx = (vw - sw) * 0.5;
        } else {
          sh = vw / dstRatio;
          sy = (vh - sh) * 0.5;
        }
        ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
        texture.source.update();
      };

      drawNow();
      video.play().catch(() => {});

      resolve({
        kind: 'video',
        url,
        frameCount: 0,
        durationMs: (video.duration || 2) * 1000,
        getFrame() {
          if (video.paused && video.readyState >= 2) {
            video.play().catch(() => {});
          }
          if (video.readyState >= 2 && Math.abs(video.currentTime - lastVideoTime) > 0.008) {
            lastVideoTime = video.currentTime;
            drawNow();
            tickId++;
            return { index: tickId, texture, updated: true };
          }
          return { index: tickId, texture, updated: false };
        },
      });
    };

    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.load();
  });
}

export function getCachedLiveMedia(def) {
  const url = def?.liveMedia?.url;
  if (!url) return null;
  return mediaCache.get(url) || null;
}

export function getOrLoadLiveMedia(def) {
  const spec = def?.liveMedia;
  if (!spec || !spec.url) return Promise.resolve(null);
  const { url, type } = spec;

  if (mediaCache.has(url)) return Promise.resolve(mediaCache.get(url));
  if (mediaPending.has(url)) return mediaPending.get(url);

  const inferredType =
    type ||
    (/\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'video' : 'gif');

  const job = (async () => {
    try {
      const ctrl = inferredType === 'video' ? await loadVideoController(url) : await loadGifController(url);
      mediaCache.set(url, ctrl);
      return ctrl;
    } finally {
      mediaPending.delete(url);
    }
  })();

  mediaPending.set(url, job);
  return job;
}
