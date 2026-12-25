/**
 * 零外部音频文件的 Web Audio 实时音效合成器（1:1 复刻原项目声学架构）
 * 含铝箔揉捏、随手速变化的撕裂声、摇包验包声、悬念感应音与五阶稀有度翻牌和弦爆发
 */

import { createShakeSfxBank } from './audio/shake-sfx.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function pentatonicFreq(step) {
  const scale = [0, 2, 4, 7, 9];
  const octave = Math.floor(step / 5);
  const midi = 72 + octave * 12 + scale[((step % 5) + 5) % 5];
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const SFX_MAX_GAIN = 0.92;

export function createSoundController({
  initialMuted = null,
  initialVolume = 0.85,
  onDuckBgm = null,
  onMuteChange = null,
  onVolumeChange = null,
} = {}) {
  let ctx = null;
  let api = null;
  let muted = false;
  let volume = clamp(Number.isFinite(Number(initialVolume)) ? Number(initialVolume) : 0.85, 0, 1);
  const shakeBank = createShakeSfxBank();

  if (typeof initialMuted === 'boolean') {
    muted = initialMuted;
  } else {
    try {
      muted = localStorage.getItem('prism-frieren-muted') === '1';
    } catch {}
  }

  function effectiveGain() {
    if (muted || volume <= 0.001) return 0;
    return SFX_MAX_GAIN * Math.pow(volume, 1.85);
  }

  function initAudio() {
    if (api) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      ctx = new AudioCtx({ latencyHint: 'interactive' });
      const sr = ctx.sampleRate;
      const now = () => ctx.currentTime;

      // mixBus -> compressor -> master -> destination：
      // master 放在压缩器之后，彻底消除滑块调节 40%~100% 时被压缩器拉平导致响度变化不明显的问题
      const mixBus = ctx.createGain();
      mixBus.gain.value = 1.0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 6;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.1;

      const master = ctx.createGain();
      master.gain.value = effectiveGain();

      const reverb = ctx.createConvolver();
      const wet = ctx.createGain();
      wet.gain.value = 0.3;

      mixBus.connect(compressor).connect(master).connect(ctx.destination);
      reverb.connect(wet).connect(mixBus);

      const buildBuffer = (channels, seconds, filler) => {
        const buf = ctx.createBuffer(channels, Math.floor(seconds * sr), sr);
        for (let ch = 0; ch < channels; ch++) filler(buf.getChannelData(ch));
        return buf;
      };

      const whiteNoise = buildBuffer(1, 2.0, (data) => {
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      });

      const foilCrackle = buildBuffer(1, 2.0, (data) => {
        for (let n = 0; n < 880; n++) {
          const offset = Math.floor(Math.random() * (data.length - 380));
          const amp = Math.pow(Math.random(), 2.9) * (Math.random() < 0.5 ? -1 : 1);
          const span = 28 + Math.floor(Math.random() * 240);
          for (let i = 0; i < span; i++) {
            data[offset + i] += amp * (Math.random() * 2 - 1) * Math.exp((-i / span) * 4.8);
          }
        }
      });

      reverb.buffer = buildBuffer(2, 0.85, (data) => {
        let lp = 0;
        for (let i = 0; i < data.length; i++) {
          const u = i / data.length;
          lp += (Math.random() * 2 - 1 - lp) * (0.48 - 0.4 * u);
          data[i] = lp * Math.pow(1 - u, 3);
        }
      });

      const route = (node, sendLevel = 0) => {
        node.connect(mixBus);
        if (sendLevel > 0) {
          const send = ctx.createGain();
          send.gain.value = sendLevel;
          node.connect(send).connect(reverb);
        }
      };

      const envelope = (param, start, peak, attack, duration) => {
        param.setValueAtTime(0.0001, start);
        param.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + attack);
        param.exponentialRampToValueAtTime(0.0001, start + duration);
      };

      const playFilteredNoise = ({
        at = now(),
        buffer = whiteNoise,
        filterType = 'bandpass',
        freqStart = 1200,
        freqEnd = 2400,
        q = 0.9,
        gain = 0.1,
        attack = 0.004,
        dur = 0.15,
        send = 0,
        panStart = 0,
        panEnd = 0,
        smoothBell = false,
      }) => {
        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        const panner = ctx.createStereoPanner();

        src.buffer = buffer;
        src.loop = true;
        filter.type = filterType;
        filter.Q.value = q;
        filter.frequency.setValueAtTime(freqStart, at);
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), at + dur);

        if (smoothBell) {
          const curve = Float32Array.from({ length: 40 }, (_, i) => gain * Math.pow(Math.sin((Math.PI * i) / 39), 2));
          g.gain.setValueCurveAtTime(curve, at, dur);
        } else {
          envelope(g.gain, at, gain, attack, dur);
        }

        panner.pan.setValueAtTime(clamp(panStart, -1, 1), at);
        panner.pan.linearRampToValueAtTime(clamp(panEnd, -1, 1), at + dur);

        src.connect(filter).connect(g).connect(panner);
        route(panner, send);
        src.start(at, Math.random() * 1.5);
        src.stop(at + dur + 0.02);
      };

      const playToneContour = (baseFreq, points, { at = now(), gain = 0.06, attack = 0.008, vibrato = 0, send = 0.25, pan = 0, wave = 'triangle' } = {}) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const panner = ctx.createStereoPanner();
        const dur = points[points.length - 1][0] + 0.05;

        osc.type = wave;
        panner.pan.value = clamp(pan, -1, 1);
        for (const [sec, mult] of points) {
          if (sec === 0) osc.frequency.setValueAtTime(baseFreq * mult, at);
          else osc.frequency.exponentialRampToValueAtTime(baseFreq * mult, at + sec);
        }
        envelope(g.gain, at, gain, attack, dur);

        if (vibrato > 0) {
          const lfo = ctx.createOscillator();
          const lfoGain = ctx.createGain();
          lfo.frequency.value = 23;
          lfoGain.gain.value = baseFreq * vibrato;
          lfo.connect(lfoGain).connect(osc.frequency);
          lfo.start(at);
          lfo.stop(at + dur + 0.02);
        }

        osc.connect(g).connect(panner);
        route(panner, send);
        osc.start(at);
        osc.stop(at + dur + 0.02);
      };

      const playBell = (freq, { at = now(), gain = 0.09, dur = 0.45, send = 0.55, pan = 0 } = {}) => {
        const g = ctx.createGain();
        const panner = ctx.createStereoPanner();
        g.gain.value = gain;
        panner.pan.value = clamp(pan, -1, 1);
        g.connect(panner);
        route(panner, send);

        for (const [harmonic, amp, decayRatio] of [[1, 1, 1], [3.95, 0.17, 0.22], [9.1, 0.05, 0.08]]) {
          const osc = ctx.createOscillator();
          const og = ctx.createGain();
          const life = Math.max(0.03, dur * decayRatio);
          osc.frequency.value = freq * harmonic;
          envelope(og.gain, at, amp, 0.002, life);
          osc.connect(og).connect(g);
          osc.start(at);
          osc.stop(at + life + 0.02);
        }
      };

      const ripSource = ctx.createBufferSource();
      const ripBand = ctx.createBiquadFilter();
      const ripLowpass = ctx.createBiquadFilter();
      const ripGain = ctx.createGain();

      ripSource.buffer = foilCrackle;
      ripSource.loop = true;
      ripBand.type = 'bandpass';
      ripBand.Q.value = 0.65;
      ripLowpass.type = 'lowpass';
      ripLowpass.frequency.value = 6200;
      ripGain.gain.value = 0;

      ripSource.connect(ripBand).connect(ripLowpass).connect(ripGain);
      route(ripGain, 0.12);
      ripSource.start();

      let currentRip = 0;
      let lastDingAt = 0;
      shakeBank.preload(ctx);

      api = {
        syncGain() {
          const t = now();
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(effectiveGain(), t, 0.012);
        },
        setMuted() {
          const t = now();
          master.gain.cancelScheduledValues(t);
          master.gain.setTargetAtTime(effectiveGain(), t, 0.012);
        },
        getMasterGainValue() {
          return master.gain.value;
        },
        setRip(intensity, ipId = 'frieren') {
          const v = clamp(intensity, 0, 1);
          if (Math.abs(v - currentRip) < 0.01 && (v > 0 || currentRip === 0)) return;
          const t = now();
          const rising = v > currentRip;
          currentRip = v;
          if (ipId === 'jjk') {
            // 咒术回战：更低沉带撕裂封印电感摩擦的咒印铝箔撕声
            ripBand.Q.setTargetAtTime(1.25, t, 0.03);
            ripGain.gain.setTargetAtTime(Math.pow(v, 0.78) * 0.17, t, rising ? 0.008 : 0.05);
            ripBand.frequency.setTargetAtTime(1180 + 1850 * v, t, 0.02);
            ripSource.playbackRate.setTargetAtTime(0.58 + 0.74 * v, t, 0.02);
          } else if (ipId === 'kny') {
            // 鬼灭之刃：高频冷冽如日轮刀锋利划破封口的金属脆嘶声
            ripBand.Q.setTargetAtTime(0.95, t, 0.03);
            ripGain.gain.setTargetAtTime(Math.pow(v, 0.8) * 0.165, t, rising ? 0.006 : 0.042);
            ripBand.frequency.setTargetAtTime(2250 + 2550 * v, t, 0.018);
            ripSource.playbackRate.setTargetAtTime(0.92 + 0.92 * v, t, 0.018);
          } else {
            // 葬送的芙莉莲：清亮典雅铝箔撕拉声
            ripBand.Q.setTargetAtTime(0.65, t, 0.03);
            ripGain.gain.setTargetAtTime(Math.pow(v, 0.8) * 0.16, t, rising ? 0.008 : 0.048);
            ripBand.frequency.setTargetAtTime(1750 + 2100 * v, t, 0.02);
            ripSource.playbackRate.setTargetAtTime(0.72 + 0.82 * v, t, 0.02);
          }
        },
        grab() {
          if (!shakeBank.playGrab(ctx, route)) {
            playFilteredNoise({ buffer: foilCrackle, freqStart: 3100, freqEnd: 2100, q: 0.7, gain: 0.28, attack: 0.003, dur: 0.09 });
          }
        },
        shake(cardRarities = [], isGodPack = false, intensity = 1) {
          const t = now();
          const rarities = Array.isArray(cardRarities)
            ? cardRarities
            : [cardRarities >= 6 ? 'live' : cardRarities >= 5 ? 'secret' : cardRarities >= 4 ? 'ultra' : cardRarities >= 3 ? 'holo' : cardRarities >= 2 ? 'rare' : 'common'];
          const res = shakeBank.playShake(ctx, route, {
            cardRarities: rarities,
            intensity: isGodPack ? Math.max(1.12, intensity) : intensity,
            playBell,
          });
          if (!res?.playedFoil) {
            playFilteredNoise({ at: t, buffer: foilCrackle, freqStart: 2400, freqEnd: 3500, q: 0.8, gain: 0.16, attack: 0.005, dur: 0.1, panStart: -0.35, panEnd: 0.35 });
          }
          return res;
        },
        shakeBlindTest(cardRarities = [], intensity = 1.04) {
          const t = now();
          const rarities = Array.isArray(cardRarities) ? cardRarities : ['common'];
          const res = shakeBank.playShake(ctx, route, {
            cardRarities: rarities,
            intensity,
            playBell,
            exactSequence: true,
          });
          if (!res?.playedFoil) {
            playFilteredNoise({ at: t, buffer: foilCrackle, freqStart: 2400, freqEnd: 3500, q: 0.8, gain: 0.15, attack: 0.005, dur: 0.1, panStart: -0.35, panEnd: 0.35 });
          }
          return res;
        },
        /** 类似 iPhone 系统通知的清脆晶莹双音提示（短促通透不刺耳） */
        shopkeeperNotify() {
          this.pushNotify('shopkeeper');
        },
        /** 统一手机顶部通知提醒音效（按消息类型细分清脆水滴音色） */
        pushNotify(variant = 'default') {
          const t = now();
          const playGlassNote = (freq, delay, gain, dur, pan = 0, send = 0.26) => {
            const at = t + delay;
            const panner = ctx.createStereoPanner();
            panner.pan.value = clamp(pan, -0.6, 0.6);

            const osc1 = ctx.createOscillator();
            const g1 = ctx.createGain();
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(freq, at);
            envelope(g1.gain, at, gain, 0.0035, dur);
            osc1.connect(g1).connect(panner);

            const osc2 = ctx.createOscillator();
            const g2 = ctx.createGain();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(freq * 2, at);
            envelope(g2.gain, at, gain * 0.2, 0.0025, dur * 0.45);
            osc2.connect(g2).connect(panner);

            route(panner, send);
            osc1.start(at);
            osc1.stop(at + dur + 0.03);
            osc2.start(at);
            osc2.stop(at + dur * 0.52 + 0.02);
          };

          if (variant === 'promote') {
            // 队列递补时的轻盈水滴微声
            playGlassNote(1318.51, 0, 0.032, 0.16, 0, 0.22);
          } else if (variant === 'achievement') {
            // 成就达成清亮金星三音提示
            playGlassNote(880.0, 0, 0.044, 0.22, -0.1, 0.36);
            playGlassNote(1174.66, 0.065, 0.052, 0.28, 0.06, 0.42);
            playGlassNote(1760.0, 0.13, 0.048, 0.42, 0.16, 0.5);
          } else if (variant === 'high') {
            // 高罕 / 心愿达成星耀三音通知
            playGlassNote(987.77, 0, 0.054, 0.2, -0.12, 0.34);
            playGlassNote(1318.51, 0.062, 0.064, 0.28, 0.04, 0.4);
            playGlassNote(1975.53, 0.125, 0.05, 0.38, 0.14, 0.48);
          } else if (variant === 'fortune') {
            // 今日首签柔和风铃双音
            playGlassNote(880.0, 0, 0.052, 0.24, -0.08, 0.36);
            playGlassNote(1318.51, 0.082, 0.062, 0.36, 0.1, 0.44);
          } else if (variant === 'shopkeeper') {
            // 店老板消息：经典 iOS 清脆双音（B5 -> E6）
            playGlassNote(987.77, 0, 0.068, 0.19, -0.06, 0.26);
            playGlassNote(1318.51, 0.072, 0.076, 0.32, 0.06, 0.3);
          } else {
            // 标准手机推送提醒：短促通透玻璃双音（A5 -> D6）
            playGlassNote(880.0, 0, 0.052, 0.17, -0.05, 0.24);
            playGlassNote(1174.66, 0.068, 0.06, 0.28, 0.05, 0.28);
          }
        },
        peekTestRarity(rarity = 'rare') {
          return shakeBank.playSingleRarityTest(ctx, route, rarity, playBell);
        },
        godPackArmed() {
          const t = now();
          onDuckBgm?.(true, 1.8);
          playFilteredNoise({ at: t, freqStart: 800, freqEnd: 4600, q: 0.9, gain: 0.085, attack: 0.14, dur: 0.65, send: 0.8 });
          // 天籁鎏金竖琴滑音 + 温暖圣光和弦
          [2, 4, 5, 7, 9, 10, 12, 14].forEach((st, idx) => {
            playBell(pentatonicFreq(st), {
              at: t + 0.02 + idx * 0.042,
              gain: 0.052,
              dur: 0.82,
              send: 0.94,
              pan: clamp(-0.6 + idx * 0.17, -0.8, 0.8),
            });
          });
        },
        ouch() {
          playToneContour(1220, [[0, 0.84], [0.05, 1.26], [0.13, 1.02]], { gain: 0.05, vibrato: 0.04 });
        },
        relief() {
          const t = now();
          playToneContour(880, [[0, 1.1], [0.24, 0.62]], { at: t, gain: 0.05, send: 0.42 });
          playFilteredNoise({ at: t, freqStart: 1500, freqEnd: 680, q: 0.6, gain: 0.03, attack: 0.02, dur: 0.25 });
        },
        boing() {
          playToneContour(330, [[0, 0.82], [0.05, 1.58], [0.12, 0.86], [0.21, 1.24], [0.3, 1]], { gain: 0.11, send: 0.2 });
        },
        burst(isGodPack = false, ipId = 'frieren') {
          const t = now();
          if (ipId === 'jjk') {
            // 咒术回战：领域展开破封低频重击 + 咒力电弧爆裂 + 暗黑小九和弦晶鸣
            playToneContour(96, [[0, 1.0], [0.26, 0.42]], { at: t, gain: 0.24, attack: 0.004, send: 0.35, wave: 'sine' });
            playFilteredNoise({ at: t, freqStart: 3600, freqEnd: 920, q: 1.4, gain: 0.16, attack: 0.002, dur: 0.14 });
            playFilteredNoise({ at: t + 0.015, freqStart: 420, freqEnd: 4200, q: 1.1, gain: 0.1, attack: 0.14, dur: 0.62, send: 0.68 });
            const jjkNotes = [311.13, 369.99, 466.16, 554.37, 622.25];
            jjkNotes.forEach((hz, i) => {
              playBell(hz, {
                at: t + 0.055 + i * 0.045,
                gain: isGodPack ? 0.046 : 0.036,
                dur: 0.56,
                send: 0.88,
                pan: -0.6 + i * 0.3,
              });
            });
          } else if (ipId === 'kny') {
            // 鬼灭之刃：日轮刀出鞘清越剑鸣 + 太鼓沉响 + 和风五声筝鸣
            playToneContour(138, [[0, 1.0], [0.18, 0.48]], { at: t, gain: 0.2, attack: 0.003, send: 0.25, wave: 'triangle' });
            playFilteredNoise({ at: t, freqStart: 6200, freqEnd: 1900, q: 1.2, gain: 0.15, attack: 0.001, dur: 0.11 });
            // 金属剑刃清啸泛音
            playBell(2637.02, { at: t + 0.006, gain: 0.032, dur: 0.42, send: 0.72, pan: -0.25 });
            playBell(1975.53, { at: t + 0.018, gain: 0.026, dur: 0.36, send: 0.7, pan: 0.25 });
            // 火焰与水呼吸扫风 + 和风音阶
            playFilteredNoise({ at: t + 0.02, freqStart: 780, freqEnd: 3800, q: 0.75, gain: 0.095, attack: 0.12, dur: 0.58, send: 0.64 });
            const knyNotes = [293.66, 329.63, 440.0, 493.88, 587.33];
            knyNotes.forEach((hz, i) => {
              playBell(hz, {
                at: t + 0.07 + i * 0.048,
                gain: isGodPack ? 0.044 : 0.034,
                dur: 0.46,
                send: 0.86,
                pan: -0.55 + i * 0.27,
              });
            });
          } else {
            // 葬送的芙莉莲：魔法风铃星光竖琴开包声
            playFilteredNoise({ at: t, freqStart: 4800, freqEnd: 1750, q: 0.9, gain: 0.15, attack: 0.002, dur: 0.1 });
            playToneContour(310, [[0, 0.8], [0.05, 3.3]], { at: t, gain: 0.28, send: 0.15 });
            playFilteredNoise({ at: t + 0.01, freqStart: 520, freqEnd: 3300, q: 0.8, gain: 0.09, attack: 0.2, dur: 0.68, send: 0.6 });
            if (!isGodPack) {
              for (let i = 0; i < 4; i++) {
                const step = 7 + Math.floor(Math.random() * 6);
                playBell(pentatonicFreq(step), {
                  at: t + 0.08 + i * 0.055,
                  gain: 0.032,
                  dur: 0.42,
                  send: 0.85,
                  pan: Math.random() * 1.4 - 0.7,
                });
              }
            }
          }

          if (isGodPack) {
            // 欧皇全闪包专属爆包号角：柔和压低 BGM + 深沉次低音冲击 + 圣光铜管和弦铺底 + 12 音立体声竖琴瀑布
            onDuckBgm?.(true, 2.7);
            playToneContour(120, [[0, 1.0], [0.32, 0.44]], { at: t, gain: 0.22, attack: 0.006, send: 0.35, wave: 'sine' });

            const chordHz = [261.63, 392.0, 493.88, 587.33, 659.25]; // Cmaj9 鎏金凯旋和弦
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(520, t + 0.04);
            lp.frequency.exponentialRampToValueAtTime(3400, t + 0.55);
            lp.frequency.exponentialRampToValueAtTime(1100, t + 1.85);
            const cg = ctx.createGain();
            cg.gain.setValueAtTime(0.0001, t + 0.04);
            cg.gain.linearRampToValueAtTime(0.068, t + 0.24);
            cg.gain.exponentialRampToValueAtTime(0.0001, t + 1.95);
            lp.connect(cg);
            route(cg, 0.78);
            for (const f of chordHz) {
              const o1 = ctx.createOscillator();
              o1.type = 'sawtooth';
              o1.frequency.setValueAtTime(f, t + 0.04);
              o1.connect(lp);
              o1.start(t + 0.04);
              o1.stop(t + 2.02);
            }

            const steps = [5, 6, 7, 8, 9, 10, 11, 12, 10, 12, 13, 14];
            steps.forEach((step, i) => {
              playBell(pentatonicFreq(step), {
                at: t + 0.06 + i * 0.052,
                gain: 0.048,
                dur: 0.78,
                send: 0.94,
                pan: clamp(-0.72 + (i / (steps.length - 1)) * 1.44, -0.85, 0.85),
              });
            });
          }
        },
        godSpreadSting() {
          const t = now();
          [7, 9, 10, 12, 14].forEach((st, idx) => {
            playBell(pentatonicFreq(st), {
              at: t + idx * 0.048,
              gain: 0.052,
              dur: 0.9,
              send: 0.95,
              pan: -0.45 + idx * 0.22,
            });
          });
        },
        swirl(duration) {
          playFilteredNoise({ freqStart: 720, freqEnd: 1850, q: 0.9, gain: 0.11, attack: duration * 0.38, dur: duration, send: 0.4, panStart: -0.65, panEnd: 0.55 });
        },
        cardLand(slotIndex) {
          const pan = (slotIndex - 2) * 0.18;
          playFilteredNoise({ freqStart: 2500, freqEnd: 1250, q: 0.6, gain: 0.065, attack: 0.002, dur: 0.05, panStart: pan, panEnd: pan });
        },
        cardTease(rarity, slotIndex) {
          const pan = (slotIndex - 2) * 0.18;
          const stepMap = { rare: 5, holo: 7, ultra: 9, secret: 11, live: 13 };
          const step = stepMap[rarity] || 5;
          playBell(pentatonicFreq(step), { gain: rarity === 'live' ? 0.032 : 0.022, dur: rarity === 'live' ? 0.38 : 0.28, send: 0.82, pan });
        },
        cardFlip(rarity, slotIndex, { fromEscalation = false } = {}) {
          const t = now();
          const pan = clamp((slotIndex - 2) * 0.18, -0.75, 0.75);
          // 翻牌瞬间的丝绸/铝箔翻动气浪（承接蓄能尾音，更顺滑清脆）
          playFilteredNoise({
            at: t,
            freqStart: fromEscalation ? 1400 : 920,
            freqEnd: rarity === 'live' ? 5800 : rarity === 'secret' ? 4800 : 3200,
            q: 0.72,
            gain: fromEscalation ? 0.088 : 0.105,
            attack: 0.006,
            dur: rarity === 'live' || rarity === 'secret' ? 0.22 : 0.14,
            send: fromEscalation ? 0.45 : 0.18,
            panStart: pan,
            panEnd: pan,
          });

          if (rarity === 'common') {
            playToneContour(523.25, [[0, 0.94], [0.055, 1.08]], { at: t + 0.02, gain: 0.032, pan, wave: 'sine', send: 0.2 });
          } else if (rarity === 'rare') {
            playBell(pentatonicFreq(5), { at: t + 0.02, gain: 0.052, dur: 0.44, send: 0.65, pan });
            playBell(pentatonicFreq(7), { at: t + 0.075, gain: 0.048, dur: 0.5, send: 0.72, pan: clamp(pan + 0.08, -1, 1) });
          } else if (rarity === 'holo') {
            playToneContour(261.63, [[0, 1.0], [0.18, 1.5]], { at: t, gain: 0.048, attack: 0.006, send: 0.52, pan, wave: 'sine' });
            [5, 7, 9, 10].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + 0.015 + idx * 0.045,
                gain: 0.056 - idx * 0.004,
                dur: 0.56 + idx * 0.04,
                send: 0.78,
                pan: clamp(pan + (idx - 1.5) * 0.1, -1, 1),
              });
            });
          } else if (rarity === 'ultra') {
            // 暖厚低频主音落点 + 鎏金 Maj9 竖琴解决和弦（完美承接跃迁上升音）
            playToneContour(130.81, [[0, 1.15], [0.06, 1.0], [0.28, 0.98]], { at: t, gain: 0.11, attack: 0.004, send: 0.42, pan, wave: 'sine' });
            playToneContour(261.63, [[0, 1.0], [0.24, 1.5]], { at: t, gain: 0.068, attack: 0.006, send: 0.6, pan, wave: 'triangle' });
            [5, 7, 9, 10, 12].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + 0.012 + idx * 0.044,
                gain: 0.068,
                dur: 0.74 + idx * 0.04,
                send: 0.88,
                pan: clamp(pan + (idx - 2) * 0.12, -1, 1),
              });
            });
          } else if (rarity === 'secret') {
            playToneContour(130.81, [[0, 1.12], [0.05, 1.0], [0.36, 0.98]], { at: t, gain: 0.125, attack: 0.004, send: 0.5, pan, wave: 'sine' });
            playToneContour(196.0, [[0, 1.0], [0.28, 2.0]], { at: t, gain: 0.075, attack: 0.008, send: 0.68, pan, wave: 'triangle' });
            playFilteredNoise({ at: t + 0.01, freqStart: 900, freqEnd: 5200, q: 0.95, gain: 0.075, attack: 0.05, dur: 0.52, send: 0.84 });
            [5, 7, 9, 10, 12, 14].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + 0.012 + idx * 0.042,
                gain: 0.074,
                dur: 0.88 + idx * 0.04,
                send: 0.93,
                pan: clamp(pan + (idx - 2.5) * 0.14, -1, 1),
              });
            });
          } else if (rarity === 'live') {
            playToneContour(130.81, [[0, 1.18], [0.06, 1.0], [0.46, 0.98]], { at: t, gain: 0.14, attack: 0.004, send: 0.56, pan, wave: 'sine' });
            playToneContour(196.0, [[0, 1.0], [0.36, 2.0]], { at: t, gain: 0.082, attack: 0.008, send: 0.74, pan, wave: 'triangle' });
            playFilteredNoise({ at: t + 0.01, freqStart: 780, freqEnd: 6400, q: 0.9, gain: 0.088, attack: 0.06, dur: 0.68, send: 0.9, panStart: -0.5, panEnd: 0.5 });
            [5, 7, 9, 10, 12, 14, 15, 17].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + 0.01 + idx * 0.04,
                gain: 0.076,
                dur: 1.06 + idx * 0.04,
                send: 0.96,
                pan: clamp(pan + (idx - 3.5) * 0.15, -1, 1),
              });
            });
          }
        },
        cardHover(slotIndex) {
          const pan = (slotIndex - 2) * 0.18;
          playFilteredNoise({ filterType: 'lowpass', freqStart: 760, freqEnd: 480, q: 0.32, gain: 0.04, smoothBell: true, dur: 0.2, panStart: pan, panEnd: pan });
        },
        cardPressCharge(slotIndex = 2) {
          const t = now();
          const pan = clamp((slotIndex - 2) * 0.18, -0.75, 0.75);
          // 清脆轻盈的铝箔按压触感与极微高频星芒，彻底去除低频嗡鸣声
          playFilteredNoise({
            at: t,
            filterType: 'highpass',
            freqStart: 2200,
            freqEnd: 4600,
            q: 0.9,
            gain: 0.022,
            attack: 0.004,
            dur: 0.065,
            send: 0.24,
            panStart: pan,
            panEnd: pan,
          });
          playBell(2637.02, {
            at: t + 0.008,
            gain: 0.016,
            dur: 0.11,
            send: 0.35,
            pan,
          });
        },
        /**
         * 采样级精确同步的多阶光效跃迁晶莹泛音（无持续嗡鸣底噪，仅保留纯正 C Maj9 晶莹上行琶音与轻盈高光碎闪）
         * - 每个升阶节点在 Web Audio 硬件时钟上精准触发晶莹破阶泛音，直抵终点无痕汇入 cardFlip 爆发和弦
         * - 返回 { resolve(), cancel() } 句柄：自然结束优雅淡交至爆开，二次点按跳过时 30ms 无爆音淡出
         */
        startCardEscalation(plan, finalRarity = 'ultra', slotIndex = 2) {
          if (!plan || !plan.steps?.length) return null;
          const t0 = now();
          const totalSec = clamp((plan.totalMs || 500) / 1000, 0.18, 1.8);
          const pan = clamp((slotIndex - 2) * 0.18, -0.75, 0.75);
          const isHigh = finalRarity === 'ultra' || finalRarity === 'secret' || finalRarity === 'live';

          if (isHigh) {
            onDuckBgm?.(true, totalSec + 0.45);
          }

          // 总控淡出母线（用于平滑解决或即时取消防爆音）
          const bus = ctx.createGain();
          bus.gain.setValueAtTime(0.0001, t0);
          bus.gain.linearRampToValueAtTime(1.0, t0 + 0.03);
          const panner = ctx.createStereoPanner();
          panner.pan.value = pan;
          bus.connect(panner);
          route(panner, 0.72);

          // 硬件时钟精准编排每一阶「破阶升华」晶莹和声泛音（纯正清透，零持续嗡鸣）
          const stepChordMap = {
            rare: { notes: [783.99, 1046.5], gain: 0.038, dur: 0.32, shimmer: false }, // G5, C6
            holo: { notes: [1046.5, 1174.66, 1318.51], gain: 0.044, dur: 0.38, shimmer: false }, // C6, D6, E6
            ultra: { notes: [1318.51, 1567.98, 1760.0], gain: 0.052, dur: 0.46, shimmer: true }, // E6, G6, A6
            secret: { notes: [1567.98, 1760.0, 1975.53, 2349.32], gain: 0.058, dur: 0.56, shimmer: true }, // G6, A6, B6, D7
            live: { notes: [2093.0, 2349.32, 2637.02, 3135.96], gain: 0.062, dur: 0.66, shimmer: true }, // C7, D7, E7, G7
          };

          const scheduledNodes = [];
          const scheduleCrystal = (freq, at, gPeak, dur, notePan = 0) => {
            const pNode = ctx.createStereoPanner();
            pNode.pan.value = clamp(notePan, -0.85, 0.85);
            const gNode = ctx.createGain();
            gNode.gain.value = gPeak;
            gNode.connect(pNode).connect(bus);

            for (const [harm, amp, dRatio] of [[1, 1, 1], [3.0, 0.14, 0.25]]) {
              const o = ctx.createOscillator();
              const og = ctx.createGain();
              const life = Math.max(0.05, dur * dRatio);
              o.type = 'sine';
              o.frequency.setValueAtTime(freq * harm, at);
              envelope(og.gain, at, amp, 0.004, life);
              o.connect(og).connect(gNode);
              o.start(at);
              o.stop(at + life + 0.03);
              scheduledNodes.push(o);
            }
          };

          const scheduleSparkle = (at, gPeak = 0.016) => {
            const src = ctx.createBufferSource();
            src.buffer = whiteNoise;
            const hp = ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.setValueAtTime(4600, at);
            const g = ctx.createGain();
            envelope(g.gain, at, gPeak, 0.006, 0.095);
            src.connect(hp).connect(g).connect(bus);
            src.start(at, Math.random() * 1.4);
            src.stop(at + 0.12);
            scheduledNodes.push(src);
          };

          plan.steps.forEach((step) => {
            const at = t0 + Math.max(0, (step.atMs || 0) / 1000);
            const spec = stepChordMap[step.rarity] || stepChordMap.rare;
            if (spec.shimmer) {
              scheduleSparkle(at, step.rarity === 'live' ? 0.02 : 0.014);
            }
            spec.notes.forEach((hz, nIdx) => {
              const notePan = clamp(pan + (nIdx - (spec.notes.length - 1) * 0.5) * 0.14, -0.85, 0.85);
              scheduleCrystal(hz, at + nIdx * 0.026, spec.gain * (1 - nIdx * 0.08), spec.dur, notePan);
            });
          });

          let closed = false;
          const shutdown = (fadeSec) => {
            if (closed) return;
            closed = true;
            const cur = now();
            try {
              bus.gain.cancelScheduledValues(cur);
              bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), cur);
              bus.gain.exponentialRampToValueAtTime(0.0001, cur + fadeSec);
              const killAt = cur + fadeSec + 0.03;
              for (const n of scheduledNodes) {
                try {
                  n.stop(killAt);
                } catch {}
              }
            } catch {}
          };

          return {
            resolve: () => shutdown(0.09),
            cancel: () => shutdown(0.032),
          };
        },
        cardAnticipateSwell(finalRarity = 'ultra', totalSec = 0.7, slotIndex = 2) {
          return this.startCardEscalation(
            { totalMs: Math.round(totalSec * 1000), steps: [{ atMs: 0, rarity: finalRarity }] },
            finalRarity,
            slotIndex
          );
        },
        cardAnticipateStep() {
          // 现已由 startCardEscalation 在 Web Audio 硬件时钟内精确同步调度，避免 JS 定时器抖动与调性错位
        },
        foilGlintSweep(rarity = 'holo', slotIndex = 2) {
          const t = now();
          const pan = clamp((slotIndex - 2) * 0.18, -0.8, 0.8);
          const isTop = rarity === 'live' || rarity === 'secret';
          const isUltra = rarity === 'ultra';
          // 徽章点亮后斜切高光扫掠的清越金属/水晶掠音
          playFilteredNoise({
            at: t,
            filterType: 'bandpass',
            freqStart: isTop ? 2600 : 2100,
            freqEnd: isTop ? 7400 : isUltra ? 6200 : 5200,
            q: 2.2,
            gain: isTop ? 0.056 : isUltra ? 0.046 : 0.036,
            attack: 0.04,
            dur: isTop ? 0.36 : 0.28,
            send: 0.74,
            panStart: clamp(pan - 0.38, -0.95, 0.95),
            panEnd: clamp(pan + 0.38, -0.95, 0.95),
          });
          const shimmerStep = rarity === 'live' ? 15 : rarity === 'secret' ? 14 : rarity === 'ultra' ? 13 : 12;
          playBell(pentatonicFreq(shimmerStep), {
            at: t + 0.03,
            gain: isTop ? 0.048 : isUltra ? 0.04 : 0.03,
            dur: isTop ? 0.56 : 0.42,
            send: 0.88,
            pan: clamp(pan + 0.18, -0.9, 0.9),
          });
        },
        badgeDing(rarity = 'common', slotIndex = 2) {
          let t = now();
          if (t < lastDingAt + 0.055) {
            t = Math.min(now() + 0.18, lastDingAt + 0.055);
          }
          lastDingAt = t;
          const pan = clamp((slotIndex - 2) * 0.18, -0.8, 0.8);

          // 六阶鲜明听觉分化：I 级轻巧微叮 -> II 级冰晶清鸣 -> III 级紫晶双和弦 -> IV 级鎏金共鸣钟 -> V 级秘藏天籁三连音 -> VI 级极光四连钻瀑
          if (rarity === 'common') {
            playBell(pentatonicFreq(6), { at: t, gain: 0.038, dur: 0.28, send: 0.48, pan });
          } else if (rarity === 'rare') {
            const f = pentatonicFreq(8);
            playToneContour(f * 2, [[0, 1.0], [0.045, 1.006]], { at: t, gain: 0.022, attack: 0.001, send: 0.55, pan, wave: 'sine' });
            playBell(f, { at: t, gain: 0.056, dur: 0.44, send: 0.72, pan });
            playBell(pentatonicFreq(10), { at: t + 0.032, gain: 0.024, dur: 0.34, send: 0.78, pan });
          } else if (rarity === 'holo') {
            const f = pentatonicFreq(9);
            playToneContour(f * 2, [[0, 1.0], [0.055, 1.01]], { at: t, gain: 0.030, attack: 0.001, send: 0.65, pan, wave: 'sine' });
            playBell(f, { at: t, gain: 0.068, dur: 0.56, send: 0.82, pan });
            playBell(pentatonicFreq(11), { at: t + 0.03, gain: 0.038, dur: 0.48, send: 0.86, pan: clamp(pan + 0.1, -1, 1) });
            playBell(pentatonicFreq(13), { at: t + 0.068, gain: 0.024, dur: 0.42, send: 0.88, pan: clamp(pan - 0.1, -1, 1) });
          } else if (rarity === 'ultra') {
            const f = pentatonicFreq(10);
            playToneContour(f * 0.5, [[0, 0.98], [0.14, 1.0]], { at: t, gain: 0.052, attack: 0.003, send: 0.72, pan, wave: 'triangle' });
            playToneContour(f * 2, [[0, 1.0], [0.065, 1.012]], { at: t, gain: 0.038, attack: 0.001, send: 0.74, pan, wave: 'sine' });
            playBell(f, { at: t, gain: 0.082, dur: 0.72, send: 0.88, pan });
            playBell(pentatonicFreq(12), { at: t + 0.032, gain: 0.050, dur: 0.60, send: 0.92, pan: clamp(pan + 0.14, -1, 1) });
            playBell(pentatonicFreq(14), { at: t + 0.072, gain: 0.036, dur: 0.54, send: 0.92, pan: clamp(pan - 0.14, -1, 1) });
          } else if (rarity === 'secret') {
            const f = pentatonicFreq(10);
            playToneContour(f * 0.5, [[0, 0.95], [0.20, 1.02]], { at: t, gain: 0.062, attack: 0.003, send: 0.8, pan, wave: 'triangle' });
            playFilteredNoise({ at: t, freqStart: 2200, freqEnd: 5800, q: 1.5, gain: 0.038, attack: 0.01, dur: 0.24, send: 0.78, panStart: pan, panEnd: pan });
            [10, 12, 13, 15].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + idx * 0.04,
                gain: 0.084 - idx * 0.012,
                dur: 0.84 - idx * 0.06,
                send: 0.94,
                pan: clamp(pan + (idx - 1.5) * 0.14, -1, 1),
              });
            });
          } else {
            const f = pentatonicFreq(10);
            playToneContour(f * 0.5, [[0, 0.92], [0.24, 1.06]], { at: t, gain: 0.070, attack: 0.003, send: 0.86, pan, wave: 'triangle' });
            playFilteredNoise({ at: t, freqStart: 1800, freqEnd: 7200, q: 1.3, gain: 0.048, attack: 0.015, dur: 0.34, send: 0.86, panStart: -0.4, panEnd: 0.4 });
            [10, 12, 14, 15, 17].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + idx * 0.038,
                gain: 0.088 - idx * 0.01,
                dur: 0.96 - idx * 0.05,
                send: 0.96,
                pan: clamp(pan + (idx - 2) * 0.16, -1, 1),
              });
            });
          }
        },
        packArrive() {
          const t = now();
          playFilteredNoise({ at: t, freqStart: 900, freqEnd: 2550, gain: 0.06, attack: 0.28, dur: 0.72, send: 0.4, panStart: 0.7, panEnd: 0 });
          playFilteredNoise({ at: t + 0.7, buffer: foilCrackle, freqStart: 3000, freqEnd: 2150, q: 0.7, gain: 0.15, attack: 0.003, dur: 0.09 });
          playToneContour(pentatonicFreq(3), [[0, 0.9], [0.05, 1.03]], { at: t + 0.76, gain: 0.048 });
          playToneContour(pentatonicFreq(5), [[0, 0.9], [0.06, 1.03]], { at: t + 0.85, gain: 0.048 });
        },
        cardSwipe(panEnd = 0.55) {
          const t = now();
          playFilteredNoise({
            at: t,
            freqStart: 1350,
            freqEnd: 3200,
            q: 0.78,
            gain: 0.095,
            attack: 0.01,
            dur: 0.16,
            send: 0.32,
            panStart: 0,
            panEnd: clamp(panEnd, -0.85, 0.85),
          });
          playToneContour(680, [[0, 0.92], [0.09, 1.32]], {
            at: t + 0.015,
            gain: 0.032,
            send: 0.38,
            pan: clamp(panEnd * 0.6, -0.7, 0.7),
            wave: 'sine',
          });
        },
        click() {
          playToneContour(880, [[0, 0.9], [0.045, 1.14]], { gain: 0.04, send: 0 });
        },
        shopBell() {
          const t = now();
          playBell(1760, { at: t, gain: 0.075, dur: 0.42, send: 0.55, pan: -0.25 });
          playBell(2637, { at: t + 0.065, gain: 0.048, dur: 0.36, send: 0.62, pan: -0.15 });
        },
        shopWelcome() {
          const t = now();
          const notes = [1046.5, 1318.5, 1567.98, 2093];
          notes.forEach((f, idx) => {
            playBell(f, {
              at: t + idx * 0.075,
              gain: idx === notes.length - 1 ? 0.08 : 0.056,
              dur: 0.48 + idx * 0.06,
              send: 0.68,
              pan: -0.22 + idx * 0.14,
            });
          });
        },
        shopSlam() {
          const t = now();
          // 柜台重拍低频冲击 + 卷帘门拉下金属滑音
          playToneContour(155, [[0, 1.15], [0.09, 0.42], [0.24, 0.28]], {
            at: t,
            gain: 0.145,
            attack: 0.004,
            send: 0.38,
            wave: 'triangle',
          });
          playFilteredNoise({
            at: t + 0.03,
            filterType: 'bandpass',
            freqStart: 2200,
            freqEnd: 380,
            q: 1.4,
            gain: 0.125,
            attack: 0.015,
            dur: 0.36,
            send: 0.45,
            panStart: -0.35,
            panEnd: 0.35,
          });
          playToneContour(340, [[0, 1.0], [0.16, 0.68]], {
            at: t + 0.28,
            gain: 0.068,
            attack: 0.01,
            send: 0.4,
            wave: 'sawtooth',
          });
        },
        shopReopen() {
          const t = now();
          // 卷帘门拉起 + 铜铃迎客 + 明亮和弦（赔礼复工专属新音效）
          playFilteredNoise({
            at: t,
            filterType: 'bandpass',
            freqStart: 420,
            freqEnd: 2650,
            q: 1.25,
            gain: 0.09,
            attack: 0.02,
            dur: 0.32,
            send: 0.5,
            panStart: 0.3,
            panEnd: -0.25,
          });
          const chord = [783.99, 987.77, 1174.66, 1567.98];
          chord.forEach((f, idx) => {
            playBell(f, {
              at: t + 0.24 + idx * 0.07,
              gain: idx === 3 ? 0.088 : 0.062,
              dur: 0.56 + idx * 0.07,
              send: 0.74,
              pan: -0.24 + idx * 0.16,
            });
          });
        },
        alchemyForge(targetRarity = 'ultra') {
          const t = now();
          const isTop = targetRarity === 'live' || targetRarity === 'secret';
          playFilteredNoise({
            at: t,
            filterType: 'bandpass',
            freqStart: 620,
            freqEnd: isTop ? 5800 : 4200,
            q: 1.75,
            gain: 0.075,
            attack: 0.04,
            dur: 0.34,
            send: 0.72,
            panStart: -0.32,
            panEnd: 0.32,
          });
          const notes = isTop
            ? [587.33, 880.0, 1174.66, 1760.0]
            : [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((f, idx) => {
            playBell(f, {
              at: t + 0.06 + idx * 0.065,
              gain: idx === 3 ? 0.095 : 0.068,
              dur: 0.52 + idx * 0.08,
              send: 0.85,
              pan: -0.22 + idx * 0.15,
            });
          });
        },
        dismantleCrystal() {
          const t = now();
          playFilteredNoise({
            at: t,
            filterType: 'highpass',
            freqStart: 2400,
            freqEnd: 6400,
            q: 1.4,
            gain: 0.048,
            attack: 0.01,
            dur: 0.22,
            send: 0.68,
            panStart: -0.18,
            panEnd: 0.18,
          });
          [1046.5, 1318.5, 1567.98].forEach((f, idx) => {
            playBell(f, {
              at: t + idx * 0.045,
              gain: 0.056,
              dur: 0.36,
              send: 0.76,
              pan: -0.14 + idx * 0.14,
            });
          });
        },
        gradeSssChime() {
          const t = now();
          [1174.66, 1479.98, 1760.0, 2349.32].forEach((f, idx) => {
            playBell(f, {
              at: t + idx * 0.05,
              gain: idx === 3 ? 0.092 : 0.064,
              dur: 0.62,
              send: 0.9,
              pan: -0.2 + idx * 0.13,
            });
          });
        },
      };
    } catch {
      api = null;
    }
  }

  for (const evt of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(evt, initAudio, { capture: true, passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) api?.setRip(0);
  });

  return {
    get isMuted() {
      return muted;
    },
    get volume() {
      return volume;
    },
    setMuted(flag) {
      initAudio();
      muted = Boolean(flag);
      api?.syncGain();
      onMuteChange?.(muted);
      try {
        localStorage.setItem('prism-frieren-muted', muted ? '1' : '0');
      } catch {}
      return muted;
    },
    setVolume(nextVol) {
      initAudio();
      volume = clamp(Number.isFinite(Number(nextVol)) ? Number(nextVol) : volume, 0, 1);
      api?.syncGain();
      onVolumeChange?.(volume);
      return volume;
    },
    toggleMute() {
      const next = !muted;
      this.setMuted(next);
      if (!next && volume > 0.01) api?.click();
      return next;
    },
    call(method, ...args) {
      try {
        return api?.[method]?.(...args);
      } catch {
        return undefined;
      }
    },
  };
}
