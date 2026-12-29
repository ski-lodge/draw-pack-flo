/**
 * 多动漫 IP 专属纯音乐背景引擎（真·双轨 Deck A/B 流式等功率交叉淡入淡出架构）
 * - 真实 AI / 自定义 MP3 模式（`PACK_BGM_CONFIG[ipId].customUrl` / `godCustomUrl`）：
 *   每个 Deck 持有独立 `<audio loop>` 通过 `MediaElementAudioSourceNode` 直通独立 Web Audio `GainNode`
 *   （绕过合成器低通与混响，100% 保留 48 kHz 原曲母带全频质感；HTTP 206 流式秒开低内存，
 *   且在 iOS Safari / Android / 桌面端全平台实现真·1.35s 等功率重叠交叉淡入淡出与语音柔和闪避）。
 * - 兜底纯音乐模式：若 MP3 缺失或加载失败，自动无感降级为双轨 Web Audio 器乐合成。
 * - 支持欧皇全闪包进阶主题切换：`setGodMode(true/false)`（配置 `godCustomUrl` 后自动平滑切入/切回）。
 */

import { PACK_BGM_CONFIG } from '../config/voice-lines.js';

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const TRACK_SCORES = {
  celtic: {
    stepSec: 0.34,
    stepsPerBar: 6,
    chords: [
      [50, 57, 61, 66], [47, 54, 57, 62], [43, 50, 54, 59], [45, 52, 57, 61],
      [47, 54, 59, 61], [42, 49, 52, 57], [43, 50, 54, 59], [45, 52, 57, 62],
    ],
    arpPattern: [0, 1, 2, 3, 2, 1],
    melody: [
      74, 0, 73, 71, 69, 0, 71, 0, 66, 0, 0, 0,
      67, 69, 71, 74, 73, 0, 69, 0, 0, 0, 71, 73,
      74, 0, 78, 76, 74, 0, 73, 0, 69, 0, 0, 0,
      71, 73, 74, 76, 73, 0, 74, 0, 0, 0, 0, 0,
    ],
  },
  darkjazz: {
    stepSec: 0.31,
    stepsPerBar: 8,
    chords: [
      [41, 48, 51, 55, 60], [37, 44, 48, 51, 56], [34, 41, 44, 48, 53], [36, 43, 46, 52, 55],
      [41, 48, 51, 55, 60], [39, 46, 50, 53, 58], [37, 44, 48, 51, 56], [36, 42, 46, 51, 55],
    ],
    melody: [
      0, 0, 68, 0, 72, 70, 68, 0, 65, 0, 0, 63, 65, 0, 0, 0,
      0, 68, 70, 72, 75, 0, 72, 0, 70, 0, 67, 0, 0, 0, 68, 70,
      72, 0, 0, 75, 72, 70, 68, 0, 70, 0, 67, 0, 65, 0, 0, 0,
      68, 0, 70, 68, 65, 0, 63, 0, 67, 0, 0, 0, 0, 0, 0, 0,
    ],
  },
  wagakki: {
    stepSec: 0.35,
    stepsPerBar: 8,
    chords: [
      [38, 45, 50, 53], [46, 50, 53, 57], [45, 50, 52, 57], [38, 45, 50, 53],
      [41, 45, 50, 53], [46, 53, 57, 58], [45, 52, 57, 61], [38, 45, 50, 57],
    ],
    koto: [
      62, 0, 65, 69, 70, 0, 69, 65, 62, 64, 65, 0, 69, 0, 65, 0,
      69, 0, 70, 74, 70, 0, 69, 64, 62, 0, 0, 65, 64, 0, 62, 0,
      65, 0, 69, 70, 74, 0, 70, 69, 70, 0, 69, 65, 64, 0, 62, 0,
      64, 65, 69, 0, 70, 69, 64, 0, 62, 0, 69, 0, 62, 0, 0, 0,
    ],
    melody: [
      74, 0, 0, 0, 76, 77, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
      81, 0, 0, 82, 81, 0, 77, 0, 76, 0, 74, 0, 0, 0, 0, 0,
      77, 0, 0, 81, 82, 0, 81, 0, 77, 0, 76, 0, 74, 0, 0, 0,
      76, 0, 77, 0, 81, 0, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0,
    ],
  },
};

const CROSSFADE_SEC = 1.35;
const MP3_MAX_VOL = 0.62;
const SYNTH_MAX_VOL = 0.42;
const MAX_CACHED_BUFFERS = 3;

function perceptualGain(vol) {
  const v = Math.max(0, Math.min(1, Number(vol) || 0));
  if (v <= 0.001) return 0;
  return Math.pow(v, 1.85);
}

function buildEqualPowerCurve(fadeIn, steps = 32) {
  const arr = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const val = fadeIn ? Math.sin(u * Math.PI * 0.5) : Math.cos(u * Math.PI * 0.5);
    arr[i] = Math.max(0.0001, val);
  }
  return arr;
}
const CURVE_IN = buildEqualPowerCurve(true);
const CURVE_OUT = buildEqualPowerCurve(false);

export function createBgmController({ getMuted = () => false, getVolume = () => 0.72 } = {}) {
  let ctx = null;
  let masterGain = null;
  let duckGain = null;
  let synthMixBus = null;
  let noiseBuf = null;
  let decks = null; // [deckA, deckB]
  let activeDeckIdx = 0;

  let currentIpId = 'frieren';
  let godMode = false;
  let activeTrackKey = null;
  let unlocked = false;
  let schedTimer = null;
  let duckCount = 0;
  let duckTimeout = null;
  let hiddenPaused = false;
  let loadSeq = 0;
  const failedUrls = new Set();
  const decodedCache = new Map(); // url -> AudioBuffer (LRU)
  const inflightDecodes = new Map(); // url -> Promise<AudioBuffer|null>

  function getClampedVolume() {
    const raw = Number(getVolume?.());
    if (!Number.isFinite(raw)) return 0.72;
    return Math.max(0, Math.min(1, raw));
  }

  function isEffectivelySilent() {
    return Boolean(getMuted()) || hiddenPaused || getClampedVolume() <= 0.001;
  }

  function computeMasterTarget() {
    if (isEffectivelySilent()) return 0;
    return MP3_MAX_VOL * perceptualGain(getClampedVolume());
  }

  function resolveTrackSpec(ipId, isGod) {
    const cfg = PACK_BGM_CONFIG[ipId] || PACK_BGM_CONFIG.frieren;
    const rawUrl = isGod && cfg.godCustomUrl ? cfg.godCustomUrl : cfg.customUrl;
    const url = rawUrl && !failedUrls.has(rawUrl) ? rawUrl : null;
    return {
      ipId: cfg.ipId,
      style: cfg.style || 'celtic',
      url,
      trackKey: `${cfg.ipId}:${url || 'synth'}`,
    };
  }

  function cacheDecodedBuffer(url, buf) {
    if (!url || !buf) return;
    if (decodedCache.has(url)) decodedCache.delete(url);
    decodedCache.set(url, buf);
    while (decodedCache.size > MAX_CACHED_BUFFERS) {
      const oldestKey = decodedCache.keys().next().value;
      if (oldestKey) decodedCache.delete(oldestKey);
      else break;
    }
  }

  async function loadAudioBuffer(url) {
    if (!url || !ctx) return null;
    if (decodedCache.has(url)) {
      const cached = decodedCache.get(url);
      decodedCache.delete(url);
      decodedCache.set(url, cached);
      return cached;
    }
    if (inflightDecodes.has(url)) {
      return inflightDecodes.get(url);
    }
    const task = (async () => {
      try {
        const resp = await fetch(url, { credentials: 'same-origin' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const arrayBuf = await resp.arrayBuffer();
        if (!ctx) return null;
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        cacheDecodedBuffer(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        inflightDecodes.delete(url);
      }
    })();
    inflightDecodes.set(url, task);
    return task;
  }

  function createDeck() {
    // 1. 真实 MP3 全频直通路径（AudioBufferSourceNode -> mediaGain -> duckGain -> masterGain）
    //    彻底规避移动端浏览器（如夸克/UC/X5 WebView）<audio> 绕过 GainNode 导致音量滑块无效的问题
    const mediaGain = ctx.createGain();
    mediaGain.gain.value = 0.0001;
    mediaGain.connect(duckGain);

    // 2. 兜底合成器路径：synthLp -> synthGain -> synthMixBus（带大厅混响）
    const synthGain = ctx.createGain();
    synthGain.gain.value = 0.0001;
    const synthLp = ctx.createBiquadFilter();
    synthLp.type = 'lowpass';
    synthLp.frequency.value = 4200;
    synthLp.Q.value = 0.55;
    synthLp.connect(synthGain).connect(synthMixBus);

    // 3. 极端解码失败时的轻量直出 <audio> 兜底（直接按感知曲线控 audioEl.volume）
    const fallbackAudio = new Audio();
    fallbackAudio.crossOrigin = 'anonymous';
    fallbackAudio.loop = true;
    fallbackAudio.preload = 'auto';

    return {
      mediaGain,
      synthBus: synthLp,
      synthGain,
      fallbackAudio,
      bufSource: null,
      buffer: null,
      startedAtCtx: 0,
      pausedOffset: 0,
      playing: false,
      loadingToken: 0,
      mode: 'none', // 'none' | 'mp3' | 'fallback_el' | 'synth'
      active: false,
      fadingOutUntil: 0,
      ipId: null,
      url: null,
      style: 'celtic',
      stepIndex: 0,
      nextStepTime: 0,
      stopTimer: null,
    };
  }

  function stopDeckBufferSource(deck, { saveOffset = false } = {}) {
    if (deck.bufSource) {
      if (saveOffset && deck.buffer && ctx && deck.playing) {
        const dur = Math.max(0.01, deck.buffer.duration || 1);
        const elapsed = Math.max(0, ctx.currentTime - deck.startedAtCtx);
        deck.pausedOffset = (deck.pausedOffset + elapsed) % dur;
      }
      try {
        deck.bufSource.onended = null;
        deck.bufSource.stop();
        deck.bufSource.disconnect();
      } catch {}
      deck.bufSource = null;
    }
    deck.playing = false;
  }

  function safeApplyGainFade(param, { from, to, curve, durationSec }) {
    if (!ctx || !param) return;
    const t = ctx.currentTime;
    try {
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(t);
      } else {
        param.cancelScheduledValues(t);
      }
    } catch {
      try { param.cancelScheduledValues(t); } catch {}
    }
    try {
      param.setValueAtTime(from, t);
      if (curve && durationSec > 0.05) {
        param.setValueCurveAtTime(curve, t + 0.002, durationSec);
      } else {
        param.linearRampToValueAtTime(to, t + Math.max(0.02, durationSec));
      }
    } catch {
      try {
        param.cancelScheduledValues(t);
        param.setValueAtTime(from, t);
        param.linearRampToValueAtTime(to, t + Math.max(0.04, durationSec));
      } catch {
        param.value = to;
      }
    }
  }

  function startDeckBufferSource(deck, { fadeDur = 0.45 } = {}) {
    if (!ctx || !deck.buffer || !deck.active || deck.mode !== 'mp3') return false;
    if (isEffectivelySilent()) return false;
    stopDeckBufferSource(deck, { saveOffset: false });
    try {
      const src = ctx.createBufferSource();
      src.buffer = deck.buffer;
      src.loop = true;
      src.connect(deck.mediaGain);
      const dur = Math.max(0.01, deck.buffer.duration || 1);
      const offset = deck.pausedOffset % dur;
      const t = ctx.currentTime;
      if (fadeDur > 0.05) {
        safeApplyGainFade(deck.mediaGain.gain, { from: 0.0001, to: 1.0, curve: CURVE_IN, durationSec: fadeDur });
      } else {
        safeApplyGainFade(deck.mediaGain.gain, { from: 1.0, to: 1.0, durationSec: 0.02 });
      }
      src.start(t, offset);
      deck.bufSource = src;
      deck.startedAtCtx = t;
      deck.playing = true;
      return true;
    } catch {
      deck.playing = false;
      return false;
    }
  }

  function fallbackDeckToSynth(deck) {
    if (!ctx || !deck.active) return;
    stopDeckBufferSource(deck, { saveOffset: false });
    try {
      if (!deck.fallbackAudio.paused) deck.fallbackAudio.pause();
    } catch {}
    deck.mode = 'synth';
    deck.url = null;
    deck.buffer = null;
    deck.stepIndex = 0;
    deck.nextStepTime = ctx.currentTime + 0.05;
    deck.playing = true;
    deck.mediaGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
    deck.synthGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.25);
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && !hiddenPaused) {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx({ latencyHint: 'playback' });
      const sr = ctx.sampleRate;

      duckGain = ctx.createGain();
      masterGain = ctx.createGain();
      synthMixBus = ctx.createGain();
      synthMixBus.gain.value = SYNTH_MAX_VOL / MP3_MAX_VOL;

      const reverb = ctx.createConvolver();
      const revLen = Math.floor(sr * 1.45);
      const revBuf = ctx.createBuffer(2, revLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = revBuf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < revLen; i++) {
          const u = i / revLen;
          lp += (Math.random() * 2 - 1 - lp) * (0.35 - 0.25 * u);
          d[i] = lp * Math.pow(1 - u, 2.6);
        }
      }
      reverb.buffer = revBuf;

      const revSend = ctx.createGain();
      revSend.gain.value = 0.34;

      duckGain.gain.value = 1.0;
      masterGain.gain.value = computeMasterTarget();

      synthMixBus.connect(duckGain);
      synthMixBus.connect(revSend).connect(reverb).connect(duckGain);
      duckGain.connect(masterGain).connect(ctx.destination);

      noiseBuf = ctx.createBuffer(1, Math.floor(sr * 1.0), sr);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

      decks = [createDeck(), createDeck()];
      ctx.onstatechange = () => {
        if (!ctx || hiddenPaused) return;
        if (ctx.state === 'running') {
          unlocked = true;
          ensurePlaybackRunning({ instant: true });
        }
      };
      startScheduler();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function syncMasterVolume(fadeSec = 0.12) {
    if (!ctx || !masterGain) return;
    const silent = isEffectivelySilent();
    const target = computeMasterTarget();
    const t = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    const tc = Math.max(0.012, fadeSec * 0.28);
    masterGain.gain.setTargetAtTime(target, t, tc);

    if (decks) {
      const duckFactor = duckCount > 0 ? 0.22 : 1.0;
      for (const d of decks) {
        if (!d.active) continue;
        if (d.mode === 'mp3') {
          if (silent && d.playing) {
            stopDeckBufferSource(d, { saveOffset: true });
          } else if (!silent && unlocked && d.buffer && !d.playing && d.fadingOutUntil === 0) {
            startDeckBufferSource(d, { fadeDur: 0.22 });
          }
        } else if (d.mode === 'fallback_el') {
          d.fallbackAudio.volume = Math.max(0, Math.min(1, target * duckFactor));
          if (silent && !d.fallbackAudio.paused) {
            try { d.fallbackAudio.pause(); } catch {}
          } else if (!silent && unlocked && d.fallbackAudio.paused && d.fadingOutUntil === 0) {
            d.fallbackAudio.play().catch(() => {});
          }
        }
      }
    }
  }

  function applyDuckLevel() {
    if (!ctx || !duckGain) return;
    const level = duckCount > 0 ? 0.22 : 1.0;
    const t = ctx.currentTime;
    duckGain.gain.cancelScheduledValues(t);
    duckGain.gain.setTargetAtTime(level, t, duckCount > 0 ? 0.08 : 0.34);
    if (decks) {
      const baseVol = computeMasterTarget();
      for (const d of decks) {
        if (d.active && d.mode === 'fallback_el') {
          d.fallbackAudio.volume = Math.max(0, Math.min(1, baseVol * level));
        }
      }
    }
  }

  function stopDeckImmediate(deck) {
    clearTimeout(deck.stopTimer);
    deck.stopTimer = null;
    deck.loadingToken++;
    deck.active = false;
    deck.mode = 'none';
    deck.fadingOutUntil = 0;
    deck.pausedOffset = 0;
    stopDeckBufferSource(deck, { saveOffset: false });
    try {
      if (!deck.fallbackAudio.paused) deck.fallbackAudio.pause();
    } catch {}
  }

  function getDeckGainNode(deck) {
    return deck.mode === 'mp3' ? deck.mediaGain : deck.synthGain;
  }

  function fadeOutDeck(deck, durationSec = CROSSFADE_SEC) {
    if (!ctx || !deck.active) return;
    clearTimeout(deck.stopTimer);
    const t = ctx.currentTime;
    if (deck.mode === 'fallback_el') {
      deck.fadingOutUntil = t + durationSec;
      deck.stopTimer = setTimeout(() => {
        stopDeckImmediate(deck);
      }, 180);
      return;
    }
    const gNode = getDeckGainNode(deck);
    const curVal = Math.max(0.0001, gNode.gain.value);
    const scaledOut = new Float32Array(CURVE_OUT.length);
    for (let i = 0; i < CURVE_OUT.length; i++) scaledOut[i] = Math.max(0.0001, curVal * CURVE_OUT[i]);
    safeApplyGainFade(gNode.gain, { from: curVal, to: 0.0001, curve: scaledOut, durationSec });
    deck.fadingOutUntil = t + durationSec;
    deck.stopTimer = setTimeout(() => {
      stopDeckImmediate(deck);
    }, Math.ceil(durationSec * 1000) + 90);
  }

  function crossfadeToCurrent({ instant = false, fadeSec = CROSSFADE_SEC } = {}) {
    if (!ensureContext()) return;
    if (!unlocked && ctx.state !== 'running') return;
    if (ctx.state === 'running') unlocked = true;

    const spec = resolveTrackSpec(currentIpId, godMode);
    const curDeck = decks[activeDeckIdx];
    if (activeTrackKey === spec.trackKey && curDeck?.active) {
      if (!isEffectivelySilent()) {
        if (curDeck.mode === 'mp3' && curDeck.buffer && !curDeck.playing) {
          startDeckBufferSource(curDeck, { fadeDur: 0.25 });
        } else if (curDeck.mode === 'fallback_el' && curDeck.fallbackAudio.paused) {
          curDeck.fallbackAudio.play().catch(() => {});
        }
      }
      return;
    }

    const oldDeck = curDeck;
    const nextIdx = activeDeckIdx === 0 ? 1 : 0;
    const newDeck = decks[nextIdx];
    activeDeckIdx = nextIdx;
    activeTrackKey = spec.trackKey;

    const fadeDur = instant ? 0.55 : fadeSec;
    const t = ctx.currentTime;

    if (oldDeck && oldDeck.active) {
      fadeOutDeck(oldDeck, fadeDur);
    }

    stopDeckImmediate(newDeck);
    newDeck.ipId = spec.ipId;
    newDeck.style = spec.style;
    newDeck.url = spec.url;
    newDeck.active = true;
    newDeck.fadingOutUntil = 0;
    newDeck.pausedOffset = 0;

    safeApplyGainFade(newDeck.mediaGain.gain, { from: 0.0001, to: 0.0001, durationSec: 0.01 });
    safeApplyGainFade(newDeck.synthGain.gain, { from: 0.0001, to: 0.0001, durationSec: 0.01 });

    if (spec.url) {
      newDeck.mode = 'mp3';
      const myToken = ++loadSeq;
      newDeck.loadingToken = myToken;

      const kickBuffer = (buf) => {
        if (!newDeck.active || newDeck.loadingToken !== myToken) return;
        if (buf) {
          newDeck.buffer = buf;
          if (!isEffectivelySilent() && unlocked) {
            startDeckBufferSource(newDeck, { fadeDur });
          }
          syncMasterVolume(0.08);
          return;
        }
        // 解码失败时先尝试轻量直出 <audio>，彻底失败再回退内置纯音乐
        newDeck.mode = 'fallback_el';
        newDeck.fallbackAudio.src = spec.url;
        newDeck.fallbackAudio.volume = computeMasterTarget();
        if (!isEffectivelySilent() && unlocked) {
          newDeck.fallbackAudio.play().catch(() => {
            if (!newDeck.active || newDeck.loadingToken !== myToken) return;
            failedUrls.add(spec.url);
            fallbackDeckToSynth(newDeck);
          });
        }
      };

      const cached = decodedCache.get(spec.url);
      if (cached) {
        kickBuffer(cached);
      } else {
        loadAudioBuffer(spec.url).then(kickBuffer);
      }
    } else {
      newDeck.mode = 'synth';
      newDeck.stepIndex = 0;
      newDeck.nextStepTime = t + 0.04;
      newDeck.playing = true;
      safeApplyGainFade(newDeck.synthGain.gain, { from: 0.0001, to: 1.0, curve: CURVE_IN, durationSec: fadeDur });
    }

    syncMasterVolume(0.15);
  }

  function ensurePlaybackRunning({ instant = true } = {}) {
    if (!ensureContext()) return;
    if (ctx.state === 'suspended' && !hiddenPaused) {
      ctx.resume().catch(() => {});
    }
    if (isEffectivelySilent()) return;
    const curDeck = decks?.[activeDeckIdx];
    const spec = resolveTrackSpec(currentIpId, godMode);
    if (!curDeck || !curDeck.active || activeTrackKey !== spec.trackKey) {
      crossfadeToCurrent({ instant });
      return;
    }
    if (curDeck.mode === 'mp3' && curDeck.buffer && !curDeck.playing) {
      startDeckBufferSource(curDeck, { fadeDur: 0.25 });
    } else if (curDeck.mode === 'fallback_el' && curDeck.fallbackAudio.paused) {
      curDeck.fallbackAudio.volume = computeMasterTarget();
      curDeck.fallbackAudio.play().catch(() => {});
    }
    syncMasterVolume(0.08);
  }

  /* ---------- 兜底内置合成器（仅 MP3 缺失或异常时启用） ---------- */
  function playPadChord(bus, midis, at, dur, { gain = 0.055, wave = 'triangle', cutoff = 1150 } = {}) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.65, dur * 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.35);
    lp.connect(g).connect(bus);
    for (const m of midis) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToHz(m), at);
      osc.connect(lp);
      osc.start(at);
      osc.stop(at + dur + 0.4);
    }
  }

  function playPluck(bus, midi, at, { gain = 0.095, dur = 1.1, bright = 2600, wave = 'triangle', pan = 0, bend = 0 } = {}) {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const panner = ctx.createStereoPanner();
    osc.type = wave;
    const hz = midiToHz(midi);
    if (bend) {
      osc.frequency.setValueAtTime(hz * Math.pow(2, bend / 12), at);
      osc.frequency.exponentialRampToValueAtTime(hz, at + 0.065);
    } else {
      osc.frequency.setValueAtTime(hz, at);
    }
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright, at);
    lp.frequency.exponentialRampToValueAtTime(Math.max(420, bright * 0.24), at + dur * 0.75);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    panner.pan.value = pan;
    osc.connect(lp).connect(g).connect(panner).connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.04);
  }

  function playFluteNote(bus, midi, at, dur, { gain = 0.075, breath = 0.008, vib = 4.8, slideFrom = 0, pan = 0.08 } = {}) {
    const hz = midiToHz(midi);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const panner = ctx.createStereoPanner();
    osc.type = 'sine';
    if (slideFrom) {
      osc.frequency.setValueAtTime(hz * Math.pow(2, slideFrom / 12), at);
      osc.frequency.exponentialRampToValueAtTime(hz, at + 0.09);
    } else {
      osc.frequency.setValueAtTime(hz, at);
    }
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.value = vib;
    lfoG.gain.value = hz * 0.006;
    lfo.connect(lfoG).connect(osc.frequency);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.14, dur * 0.28));
    g.gain.setTargetAtTime(gain * 0.72, at + dur * 0.4, 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur + 0.14);
    panner.pan.value = pan;
    osc.connect(g).connect(panner).connect(bus);
    lfo.start(at);
    osc.start(at);
    lfo.stop(at + dur + 0.18);
    osc.stop(at + dur + 0.18);
  }

  function playRhodesChord(bus, midis, at, dur, gain = 0.052) {
    for (let i = 0; i < midis.length; i++) {
      const hz = midiToHz(midis[i]);
      const t0 = at + i * 0.018;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(bus);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    }
  }

  function playDrumHit(bus, type, at, gain = 0.12) {
    if (type === 'kick' || type === 'taiko') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const f0 = type === 'taiko' ? 116 : 92;
      const f1 = type === 'taiko' ? 52 : 42;
      const dur = type === 'taiko' ? 0.42 : 0.22;
      osc.frequency.setValueAtTime(f0, at);
      osc.frequency.exponentialRampToValueAtTime(f1, at + dur * 0.65);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(gain, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(g).connect(bus);
      osc.start(at);
      osc.stop(at + dur + 0.03);
    } else if (type === 'hat' && noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(gain, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
      src.connect(hp).connect(g).connect(bus);
      src.start(at, Math.random() * 0.5);
      src.stop(at + 0.07);
    }
  }

  function scheduleDeckStep(deck, at) {
    const style = deck.style;
    const score = TRACK_SCORES[style] || TRACK_SCORES.celtic;
    const totalSteps = score.melody.length;
    const s = deck.stepIndex % totalSteps;
    const barIdx = Math.floor(s / score.stepsPerBar);
    const beatInBar = s % score.stepsPerBar;
    const chord = score.chords[barIdx % score.chords.length];
    const barDur = score.stepSec * score.stepsPerBar;
    const bus = deck.synthBus;

    if (style === 'celtic') {
      if (beatInBar === 0) playPadChord(bus, chord, at, barDur * 0.96, { gain: 0.044, wave: 'triangle', cutoff: 980 });
      const arpNote = chord[score.arpPattern[beatInBar] % chord.length] + (beatInBar >= 3 ? 12 : 0);
      playPluck(bus, arpNote, at, { gain: beatInBar === 0 ? 0.088 : 0.058, dur: 1.15, bright: 2400, wave: 'triangle', pan: -0.26 + beatInBar * 0.1 });
      const mel = score.melody[s];
      if (mel > 0) {
        let holdSteps = 1;
        while (holdSteps < 4 && score.melody[(s + holdSteps) % totalSteps] === 0) holdSteps++;
        playFluteNote(bus, mel, at, score.stepSec * Math.min(holdSteps, 3.2), { gain: 0.068, pan: 0.14 });
      }
    } else if (style === 'darkjazz') {
      if (beatInBar === 0) {
        playRhodesChord(bus, chord, at, barDur * 0.72, 0.046);
        playPluck(bus, chord[0] - 12, at, { gain: 0.11, dur: barDur * 0.65, bright: 480, wave: 'triangle', pan: 0 });
      } else if (beatInBar === 5) {
        playRhodesChord(bus, chord.slice(1), at, score.stepSec * 2.4, 0.032);
      }
      if (beatInBar === 0 || beatInBar === 3) playDrumHit(bus, 'kick', at, beatInBar === 0 ? 0.11 : 0.075);
      if (beatInBar % 2 === 1) playDrumHit(bus, 'hat', at, 0.018);
      const mel = score.melody[s];
      if (mel > 0) {
        let holdSteps = 1;
        while (holdSteps < 3 && score.melody[(s + holdSteps) % totalSteps] === 0) holdSteps++;
        playFluteNote(bus, mel, at, score.stepSec * Math.min(holdSteps, 2.5), { gain: 0.056, pan: -0.15 });
      }
    } else {
      if (beatInBar === 0) {
        playPadChord(bus, chord.slice(0, 3), at, barDur * 0.94, { gain: 0.038, wave: 'sine', cutoff: 820 });
        playDrumHit(bus, 'taiko', at, barIdx % 2 === 0 ? 0.12 : 0.075);
      }
      const kotoNote = score.koto[s];
      if (kotoNote > 0) {
        playPluck(bus, kotoNote, at, { gain: beatInBar === 0 ? 0.095 : 0.068, dur: 0.92, bright: 3200, wave: 'sawtooth', pan: beatInBar % 2 === 0 ? -0.22 : 0.22 });
      }
      const mel = score.melody[s];
      if (mel > 0) {
        let holdSteps = 1;
        while (holdSteps < 4 && score.melody[(s + holdSteps) % totalSteps] === 0) holdSteps++;
        playFluteNote(bus, mel, at, score.stepSec * Math.min(holdSteps, 3.4), { gain: 0.066, slideFrom: -1.0, pan: 0.12 });
      }
    }
  }

  function startScheduler() {
    if (schedTimer || !ctx) return;
    schedTimer = setInterval(() => {
      if (!ctx || ctx.state !== 'running' || isEffectivelySilent() || !decks) return;
      const nowT = ctx.currentTime;
      const lookAhead = nowT + 0.24;
      for (const deck of decks) {
        if (!deck.active || deck.mode !== 'synth') continue;
        if (deck.fadingOutUntil > 0 && nowT >= deck.fadingOutUntil) continue;
        const score = TRACK_SCORES[deck.style] || TRACK_SCORES.celtic;
        if (deck.nextStepTime < nowT - 0.5) deck.nextStepTime = nowT + 0.04;
        while (deck.nextStepTime < lookAhead) {
          scheduleDeckStep(deck, deck.nextStepTime);
          deck.nextStepTime += score.stepSec;
          deck.stepIndex++;
        }
      }
    }, 80);
  }

  function unlockFromGesture() {
    if (hiddenPaused) return;
    if (!ensureContext()) return;
    if (ctx.state === 'running') {
      unlocked = true;
      ensurePlaybackRunning({ instant: true });
      return;
    }
    try {
      const p = ctx.resume();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (ctx && ctx.state === 'running' && !hiddenPaused) {
            unlocked = true;
            ensurePlaybackRunning({ instant: true });
          }
        }).catch(() => {});
      }
    } catch {}
  }

  for (const evt of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) {
    window.addEventListener(evt, unlockFromGesture, { capture: true, passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    hiddenPaused = Boolean(document.hidden);
    if (ctx) {
      if (hiddenPaused && ctx.state === 'running') ctx.suspend().catch(() => {});
      else if (!hiddenPaused && unlocked && ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
    syncMasterVolume(0.2);
  });

  return {
    unlock() {
      unlockFromGesture();
    },
    setIpTheme(ipId) {
      const nextId = PACK_BGM_CONFIG[ipId] ? ipId : 'frieren';
      currentIpId = nextId;
      godMode = false;
      // 首次进入即预热解码当前 IP 音轨；若浏览器允许自动播放则直接开播，无需等待切歌或调音量
      if (ensureContext()) {
        const spec = resolveTrackSpec(currentIpId, godMode);
        if (spec.url && !decodedCache.has(spec.url)) {
          loadAudioBuffer(spec.url).then((buf) => {
            if (buf && ctx && ctx.state === 'running' && !hiddenPaused && !isEffectivelySilent()) {
              unlocked = true;
              ensurePlaybackRunning({ instant: true });
            }
          });
        }
        if (ctx.state === 'running') {
          unlocked = true;
          crossfadeToCurrent({ instant: !activeTrackKey, fadeSec: CROSSFADE_SEC });
        } else if (!hiddenPaused) {
          ctx.resume().then(() => {
            if (ctx && ctx.state === 'running' && !hiddenPaused) {
              unlocked = true;
              crossfadeToCurrent({ instant: !activeTrackKey, fadeSec: CROSSFADE_SEC });
            }
          }).catch(() => {});
        }
      }
    },
    setGodMode(flag) {
      const next = Boolean(flag);
      if (next === godMode) return;
      godMode = next;
      crossfadeToCurrent({ instant: false, fadeSec: next ? 0.95 : CROSSFADE_SEC });
    },
    setMuted() {
      if (!isEffectivelySilent()) unlockFromGesture();
      syncMasterVolume(0.14);
    },
    setVolume() {
      if (!isEffectivelySilent()) unlockFromGesture();
      syncMasterVolume(0.04);
    },
    duck(active, autoReleaseSec = 0) {
      clearTimeout(duckTimeout);
      if (active) {
        duckCount++;
        if (autoReleaseSec > 0) {
          duckTimeout = setTimeout(() => {
            duckCount = Math.max(0, duckCount - 1);
            applyDuckLevel();
          }, autoReleaseSec * 1000);
        }
      } else {
        duckCount = Math.max(0, duckCount - 1);
      }
      applyDuckLevel();
    },
    getDebugState() {
      return {
        unlocked,
        ctxState: ctx?.state || 'none',
        masterGain: masterGain ? Number(masterGain.gain.value.toFixed(4)) : 0,
        targetMasterGain: Number(computeMasterTarget().toFixed(4)),
        currentIpId,
        godMode,
        activeTrackKey,
        activeDeckIdx,
        decks: decks
          ? decks.map((d) => ({
              ipId: d.ipId,
              mode: d.mode,
              url: d.url,
              active: d.active,
              playing: d.playing,
              hasBuffer: Boolean(d.buffer),
              gain: Number((d.mode === 'mp3' ? d.mediaGain.gain.value : d.synthGain.gain.value).toFixed(3)),
            }))
          : [],
      };
    },
  };
}
