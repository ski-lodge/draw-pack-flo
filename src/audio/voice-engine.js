/**
 * Tier III (HOLO) ~ Tier VI (LIVE) 高阶典藏卡牌人物台词语音引擎
 * - 自动按 `CARD_VOICE_LINES` 播放 `public/assets/audio/voices/<cardId>.mp3`
 * - 播放时自动平滑压低 BGM（Ducking），同步触发顶部电影感双语台词字幕回调
 * - 静音或音频受限时优雅降级为静默台词展示，零控制台报错
 */

import { getCardVoiceEntry } from '../config/voice-lines.js';

const VOICE_MAX_GAIN = 0.96;
const MAX_VOICE_CACHE = 6;

function perceptualGain(vol) {
  const v = Math.max(0, Math.min(1, Number(vol) || 0));
  if (v <= 0.001) return 0;
  return Math.pow(v, 1.85);
}

export function createVoiceController({
  getMuted = () => false,
  getVolume = () => 0.85,
  onDuckBgm = null,
  onCaptionChange = null,
} = {}) {
  let ctx = null;
  let gainNode = null;
  let activeSource = null;
  let activeAudio = null;
  let hideTimer = null;
  let isDucking = false;
  let playSeq = 0;
  const preloadSet = new Set();
  const decodedCache = new Map();

  function getClampedVolume() {
    const raw = Number(getVolume?.());
    if (!Number.isFinite(raw)) return 0.85;
    return Math.max(0, Math.min(1, raw));
  }

  function computeVoiceGain() {
    if (getMuted()) return 0;
    return VOICE_MAX_GAIN * perceptualGain(getClampedVolume());
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      gainNode = ctx.createGain();
      gainNode.gain.value = computeVoiceGain();
      gainNode.connect(ctx.destination);
      return true;
    } catch {
      ctx = null;
      gainNode = null;
      return false;
    }
  }

  function syncVoiceGain() {
    const g = computeVoiceGain();
    if (ctx && gainNode) {
      const t = ctx.currentTime;
      gainNode.gain.cancelScheduledValues(t);
      gainNode.gain.setTargetAtTime(g, t, 0.015);
    }
    if (activeAudio) {
      activeAudio.volume = Math.max(0, Math.min(1, g));
    }
  }

  async function loadVoiceBuffer(url) {
    if (!url || !ctx) return null;
    if (decodedCache.has(url)) {
      const buf = decodedCache.get(url);
      decodedCache.delete(url);
      decodedCache.set(url, buf);
      return buf;
    }
    try {
      const resp = await fetch(url, { credentials: 'same-origin' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      if (!ctx) return null;
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      decodedCache.set(url, decoded);
      while (decodedCache.size > MAX_VOICE_CACHE) {
        const oldest = decodedCache.keys().next().value;
        if (oldest) decodedCache.delete(oldest);
        else break;
      }
      return decoded;
    } catch {
      return null;
    }
  }

  function releaseDuck() {
    if (!isDucking) return;
    isDucking = false;
    onDuckBgm?.(false);
  }

  function stopPlaybackOnly() {
    if (activeSource) {
      try {
        activeSource.onended = null;
        activeSource.stop();
        activeSource.disconnect();
      } catch {}
      activeSource = null;
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch {}
      activeAudio = null;
    }
  }

  function stop() {
    playSeq++;
    clearTimeout(hideTimer);
    stopPlaybackOnly();
    releaseDuck();
    onCaptionChange?.(null);
  }

  function preloadForCards(cardDefs = []) {
    for (const def of cardDefs) {
      const entry = getCardVoiceEntry(def);
      if (entry?.voiceUrl) preloadSet.add(entry.voiceUrl);
    }
  }

  function playCardVoice(def) {
    const entry = getCardVoiceEntry(def);
    if (!entry) return false;

    stop();
    const mySeq = ++playSeq;

    onCaptionChange?.({
      speaker: entry.speaker,
      lineJp: entry.lineJp,
      lineCn: entry.lineCn,
      rarity: entry.rarity,
      cardName: def.name,
    });

    const scheduleSilentDismiss = (ms = 3600) => {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => {
        if (mySeq !== playSeq) return;
        releaseDuck();
        onCaptionChange?.(null);
      }, ms);
    };

    const g = computeVoiceGain();
    if (getMuted() || g <= 0.0001 || !entry.voiceUrl) {
      scheduleSilentDismiss(3400);
      return true;
    }

    const startedAtMs = performance.now();
    const finish = () => {
      if (mySeq !== playSeq) return;
      activeSource = null;
      activeAudio = null;
      releaseDuck();
      const elapsedMs = performance.now() - startedAtMs;
      scheduleSilentDismiss(Math.max(950, 2600 - elapsedMs));
    };

    const playFallbackHtmlAudio = () => {
      if (mySeq !== playSeq) return;
      try {
        const audio = new Audio(entry.voiceUrl);
        audio.volume = Math.max(0.005, Math.min(1, computeVoiceGain()));
        audio.preload = 'auto';
        activeAudio = audio;
        audio.addEventListener('ended', finish, { once: true });
        audio.addEventListener(
          'error',
          () => {
            if (mySeq !== playSeq) return;
            if (activeAudio === audio) activeAudio = null;
            releaseDuck();
            scheduleSilentDismiss(3200);
          },
          { once: true }
        );
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (mySeq !== playSeq) return;
            if (activeAudio === audio) activeAudio = null;
            releaseDuck();
            scheduleSilentDismiss(3200);
          });
        }
      } catch {
        releaseDuck();
        scheduleSilentDismiss(3200);
      }
    };

    if (!isDucking) {
      isDucking = true;
      onDuckBgm?.(true);
    }

    // 优先走 Web Audio GainNode 播放，保证 iOS/Android 夸克等全平台音量百分比滑块精准生效
    if (ensureContext() && ctx && gainNode) {
      syncVoiceGain();
      loadVoiceBuffer(entry.voiceUrl).then((buf) => {
        if (mySeq !== playSeq) return;
        if (!buf || !ctx || !gainNode) {
          playFallbackHtmlAudio();
          return;
        }
        try {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(gainNode);
          src.onended = finish;
          activeSource = src;
          syncVoiceGain();
          src.start(0);
        } catch {
          playFallbackHtmlAudio();
        }
      });
    } else {
      playFallbackHtmlAudio();
    }

    scheduleSilentDismiss(11500);
    return true;
  }

  return {
    playCardVoice,
    preloadForCards,
    stop,
    setMuted(muted) {
      syncVoiceGain();
      if (muted && (activeSource || activeAudio)) {
        stopPlaybackOnly();
        releaseDuck();
      }
    },
    setVolume(v) {
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      syncVoiceGain();
      if (clamped <= 0.001 && (activeSource || activeAudio)) {
        stopPlaybackOnly();
        releaseDuck();
      }
    },
  };
}
