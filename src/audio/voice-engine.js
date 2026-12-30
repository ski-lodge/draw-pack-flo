/**
 * Tier III (HOLO) ~ Tier VI (LIVE) 高阶典藏卡牌人物台词语音引擎
 * - 支持内置静态语音（`assets/audio/voices/<cardId>.mp3`）与 PocketBase 托管语音（`/api/files/...`）
 * - 内置【双阶人声门限有效响度自动均衡 + 动态防爆音限幅器】：
 *   1. 解码后自动按 50ms 帧剔除静音与气声底噪，精确测算有效人声 RMS 并对齐至广播语音目标（-16 dBFS）
 *   2. 串联 DynamicsCompressorNode 软限幅防削波失真，确保新旧所有不同来源音频听感音量一致，无需人工手动调音
 * - 播放时自动平滑压低 BGM（Ducking），同步触发双语台词字幕回调
 * - 静音或音频受限时优雅降级为静默台词展示，零控制台报错
 */

import { getCardVoiceEntry } from '../config/voice-lines.js';

const VOICE_MAX_GAIN = 0.96;
const MAX_VOICE_CACHE = 12;

// 广播级语音响度目标：有效人声 RMS = 0.16（约 -15.9 dBFS，贴近 EBU R128 -16 LUFS 移动设备人声标准）
const TARGET_SPEECH_RMS = 0.16;
const ABS_SILENCE_GATE_MS = 3.162e-5; // -45 dBFS 绝对静音门限
const REL_SPEECH_GATE_RATIO = 0.1;    // -10 dB 相对人声门限（过滤前后静音与轻呼吸）
const MIN_AUTO_GAIN = 0.32;           // 最大衰减约 -10 dB（压制过爆素材）
const MAX_AUTO_GAIN = 7.5;            // 最大增益约 +17.5 dB（将 -32 dB 极轻台词完整拉升至 -16 dB 标准）
const MAX_PEAK_CEILING = 1.25;        // 给下游动态限幅器保留安全余量，避免过度压缩产生抽吸感

function perceptualGain(vol) {
  const v = Math.max(0, Math.min(1, Number(vol) || 0));
  if (v <= 0.001) return 0;
  return Math.pow(v, 1.85);
}

/**
 * 双阶人声门限有效响度分析（ITU-R BS.1770 / EBU R128 思路）：
 * 返回应施加给该条音频的自动增益倍数 `normGain` 以及诊断用 `activeDbfs` / `peak`
 */
export function analyzeVoiceBufferGain(buffer) {
  if (!buffer || !buffer.numberOfChannels || !buffer.length) {
    return { normGain: 1, activeDbfs: -16, peak: 0 };
  }
  const channels = buffer.numberOfChannels;
  const totalLen = buffer.length;
  const sr = buffer.sampleRate || 44100;
  const frameSize = Math.max(256, Math.round(sr * 0.05)); // 50ms 分析窗口

  const chData = [];
  for (let c = 0; c < channels; c++) {
    chData.push(buffer.getChannelData(c));
  }

  const activeFrameMs = [];
  let peak = 0;

  for (let offset = 0; offset < totalLen; offset += frameSize) {
    const end = Math.min(totalLen, offset + frameSize);
    const len = end - offset;
    if (len <= 0) continue;

    let sumSq = 0;
    for (let c = 0; c < channels; c++) {
      const data = chData[c];
      for (let i = offset; i < end; i++) {
        const s = data[i];
        const a = s < 0 ? -s : s;
        if (a > peak) peak = a;
        sumSq += s * s;
      }
    }
    const ms = sumSq / (len * channels);
    if (ms >= ABS_SILENCE_GATE_MS) {
      activeFrameMs.push(ms);
    }
  }

  // 纯静音或极微弱底噪片段不做放大，防止抬高白噪
  if (activeFrameMs.length === 0) {
    return { normGain: 1, activeDbfs: -60, peak };
  }

  let ungatedSum = 0;
  for (let i = 0; i < activeFrameMs.length; i++) ungatedSum += activeFrameMs[i];
  const ungatedMean = ungatedSum / activeFrameMs.length;
  const relGate = ungatedMean * REL_SPEECH_GATE_RATIO;

  let gatedSum = 0;
  let gatedCount = 0;
  for (let i = 0; i < activeFrameMs.length; i++) {
    if (activeFrameMs[i] >= relGate) {
      gatedSum += activeFrameMs[i];
      gatedCount++;
    }
  }

  const effectiveMs = gatedCount > 0 ? gatedSum / gatedCount : ungatedMean;
  const activeRms = Math.sqrt(Math.max(effectiveMs, 1e-12));
  const activeDbfs = 20 * Math.log10(activeRms);

  let normGain = TARGET_SPEECH_RMS / activeRms;
  normGain = Math.max(MIN_AUTO_GAIN, Math.min(MAX_AUTO_GAIN, normGain));

  if (peak > 0.001 && peak * normGain > MAX_PEAK_CEILING) {
    normGain = Math.max(MIN_AUTO_GAIN, MAX_PEAK_CEILING / peak);
  }

  return {
    normGain: Number(normGain.toFixed(4)),
    activeDbfs: Number(activeDbfs.toFixed(2)),
    peak: Number(peak.toFixed(4)),
  };
}

export function createVoiceController({
  getMuted = () => false,
  getVolume = () => 0.85,
  onDuckBgm = null,
  onCaptionChange = null,
} = {}) {
  let ctx = null;
  let gainNode = null;
  let limiterNode = null;
  let activeSource = null;
  let activeClipGain = null;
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

      // 动态防爆音限幅器：所有语音经过单条自动响度增益后先过限幅器再进主音量节点
      if (typeof ctx.createDynamicsCompressor === 'function') {
        limiterNode = ctx.createDynamicsCompressor();
        limiterNode.threshold.value = -2.5;
        limiterNode.knee.value = 6;
        limiterNode.ratio.value = 12;
        limiterNode.attack.value = 0.002;
        limiterNode.release.value = 0.08;
        limiterNode.connect(gainNode);
      } else {
        limiterNode = null;
      }
      return true;
    } catch {
      ctx = null;
      gainNode = null;
      limiterNode = null;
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
      const cached = decodedCache.get(url);
      decodedCache.delete(url);
      decodedCache.set(url, cached);
      return cached;
    }
    try {
      const resp = await fetch(url, { credentials: 'same-origin' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      if (!ctx) return null;
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      const metrics = analyzeVoiceBufferGain(decoded);
      const entry = { buffer: decoded, ...metrics };
      decodedCache.set(url, entry);
      while (decodedCache.size > MAX_VOICE_CACHE) {
        const oldest = decodedCache.keys().next().value;
        if (oldest) decodedCache.delete(oldest);
        else break;
      }
      return entry;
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
    if (activeClipGain) {
      try {
        activeClipGain.disconnect();
      } catch {}
      activeClipGain = null;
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
      if (activeClipGain) {
        try {
          activeClipGain.disconnect();
        } catch {}
        activeClipGain = null;
      }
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

    // 优先走 Web Audio（自动人声响度均衡 + 限幅器 + GainNode），保证不同来源音频响度一致且全平台滑块精准生效
    if (ensureContext() && ctx && gainNode) {
      syncVoiceGain();
      loadVoiceBuffer(entry.voiceUrl).then((loaded) => {
        if (mySeq !== playSeq) return;
        if (!loaded?.buffer || !ctx || !gainNode) {
          playFallbackHtmlAudio();
          return;
        }
        try {
          if (ctx.state === 'suspended') ctx.resume().catch(() => {});
          const src = ctx.createBufferSource();
          src.buffer = loaded.buffer;

          const clipGain = ctx.createGain();
          clipGain.gain.value = loaded.normGain ?? 1;

          src.connect(clipGain);
          clipGain.connect(limiterNode || gainNode);
          src.onended = finish;
          activeSource = src;
          activeClipGain = clipGain;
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
