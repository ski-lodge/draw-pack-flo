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
    return muted || volume <= 0.001 ? 0 : SFX_MAX_GAIN * volume;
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

      const master = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 6;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.1;

      const reverb = ctx.createConvolver();
      const wet = ctx.createGain();
      wet.gain.value = 0.3;
      master.gain.value = effectiveGain();

      master.connect(compressor).connect(ctx.destination);
      reverb.connect(wet).connect(master);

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
        node.connect(master);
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
          master.gain.setTargetAtTime(effectiveGain(), now(), 0.015);
        },
        setMuted() {
          master.gain.setTargetAtTime(effectiveGain(), now(), 0.015);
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
          const t = now();
          const notes = [
            { freq: 987.77, delay: 0, gain: 0.068, dur: 0.19 }, // B5
            { freq: 1318.51, delay: 0.072, gain: 0.076, dur: 0.32 }, // E6
          ];
          for (const n of notes) {
            const at = t + n.delay;
            // 主纯正弦玻璃泛音 + 极轻二倍泛音，还原 iOS 通知水滴清脆质感
            const osc1 = ctx.createOscillator();
            const g1 = ctx.createGain();
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(n.freq, at);
            envelope(g1.gain, at, n.gain, 0.004, n.dur);
            osc1.connect(g1);
            route(g1, 0.24);
            osc1.start(at);
            osc1.stop(at + n.dur + 0.03);

            const osc2 = ctx.createOscillator();
            const g2 = ctx.createGain();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(n.freq * 2, at);
            envelope(g2.gain, at, n.gain * 0.22, 0.003, n.dur * 0.48);
            osc2.connect(g2);
            route(g2, 0.18);
            osc2.start(at);
            osc2.stop(at + n.dur * 0.55 + 0.02);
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
        cardFlip(rarity, slotIndex) {
          const t = now();
          const pan = (slotIndex - 2) * 0.18;
          playFilteredNoise({ at: t, freqStart: 900, freqEnd: 2900, q: 0.75, gain: 0.11, attack: 0.008, dur: 0.14, panStart: pan, panEnd: pan });

          if (rarity === 'common') {
            playToneContour(520, [[0, 0.92], [0.05, 1.08]], { at: t + 0.03, gain: 0.032, pan, wave: 'sine' });
          } else if (rarity === 'rare') {
            playBell(pentatonicFreq(5), { at: t + 0.04, gain: 0.05, dur: 0.4, send: 0.6, pan });
            playBell(pentatonicFreq(7), { at: t + 0.1, gain: 0.045, dur: 0.45, send: 0.65, pan });
          } else if (rarity === 'holo') {
            [5, 7, 9].forEach((st, idx) => {
              playBell(pentatonicFreq(st), { at: t + 0.03 + idx * 0.055, gain: 0.055, dur: 0.52, send: 0.75, pan });
            });
          } else if (rarity === 'ultra') {
            playToneContour(196, [[0, 1], [0.22, 2]], { at: t, gain: 0.09, send: 0.5, pan, wave: 'triangle' });
            [5, 7, 9, 12].forEach((st, idx) => {
              playBell(pentatonicFreq(st), { at: t + 0.02 + idx * 0.055, gain: 0.07, dur: 0.7, send: 0.85, pan });
            });
          } else if (rarity === 'secret') {
            playToneContour(164.8, [[0, 1], [0.32, 2.5]], { at: t, gain: 0.11, send: 0.6, pan });
            playFilteredNoise({ at: t + 0.02, freqStart: 600, freqEnd: 4200, q: 0.9, gain: 0.09, attack: 0.08, dur: 0.55, send: 0.8 });
            [5, 7, 9, 11, 12, 14].forEach((st, idx) => {
              playBell(pentatonicFreq(st), { at: t + 0.02 + idx * 0.05, gain: 0.075, dur: 0.85, send: 0.92, pan: clamp(pan + (idx - 2.5) * 0.12, -1, 1) });
            });
          } else if (rarity === 'live') {
            playToneContour(130.8, [[0, 1], [0.42, 3.0]], { at: t, gain: 0.125, send: 0.72, pan, wave: 'triangle' });
            playFilteredNoise({ at: t + 0.01, freqStart: 480, freqEnd: 5400, q: 0.85, gain: 0.105, attack: 0.1, dur: 0.72, send: 0.88, panStart: -0.5, panEnd: 0.5 });
            [5, 7, 9, 10, 12, 14, 15, 17].forEach((st, idx) => {
              playBell(pentatonicFreq(st), {
                at: t + 0.02 + idx * 0.048,
                gain: 0.078,
                dur: 1.02,
                send: 0.95,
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
          // 触感按下咔嗒 + 0.15s 向内聚光蓄力低鸣
          playToneContour(290, [[0, 1.05], [0.045, 0.72], [0.15, 1.24]], {
            at: t,
            gain: 0.048,
            attack: 0.004,
            send: 0.36,
            pan,
            wave: 'sine',
          });
          playFilteredNoise({
            at: t,
            filterType: 'bandpass',
            freqStart: 2200,
            freqEnd: 780,
            q: 1.15,
            gain: 0.042,
            attack: 0.012,
            dur: 0.15,
            send: 0.28,
            panStart: pan,
            panEnd: pan,
          });
        },
        cardAnticipateSwell(finalRarity = 'ultra', totalSec = 0.7, slotIndex = 2) {
          const t = now();
          const pan = clamp((slotIndex - 2) * 0.18, -0.8, 0.8);
          const dur = clamp(totalSec, 0.18, 1.35);
          const topMult = finalRarity === 'live' ? 2.6 : finalRarity === 'secret' ? 2.3 : finalRarity === 'ultra' ? 2.0 : 1.65;
          // 贯穿整段多阶跃迁的连续丝滑滑升音流（消除阶跃停顿感）
          playToneContour(220, [[0, 0.9], [dur, topMult]], {
            at: t,
            gain: finalRarity === 'live' || finalRarity === 'secret' ? 0.056 : 0.042,
            attack: Math.min(0.14, dur * 0.25),
            send: 0.72,
            pan,
            wave: 'sine',
          });
          playFilteredNoise({
            at: t,
            filterType: 'bandpass',
            freqStart: 480,
            freqEnd: finalRarity === 'live' ? 5600 : finalRarity === 'secret' ? 4800 : 3600,
            q: 1.55,
            gain: 0.042,
            attack: Math.min(0.18, dur * 0.3),
            dur,
            send: 0.78,
            panStart: clamp(pan - 0.22, -0.9, 0.9),
            panEnd: clamp(pan + 0.22, -0.9, 0.9),
          });
        },
        cardAnticipateStep(stageRarity = 'rare', stepIdx = 0, slotIndex = 2) {
          const t = now();
          const pan = clamp((slotIndex - 2) * 0.18, -0.8, 0.8);
          const cfgMap = {
            rare: { base: 440, bell: 5, gain: 0.044, noiseEnd: 2400 },
            holo: { base: 554, bell: 7, gain: 0.056, noiseEnd: 3200 },
            ultra: { base: 659, bell: 9, gain: 0.072, noiseEnd: 4200 },
            secret: { base: 784, bell: 11, gain: 0.084, noiseEnd: 5200 },
            live: { base: 880, bell: 13, gain: 0.094, noiseEnd: 6200 },
          };
          const cfg = cfgMap[stageRarity] || cfgMap.rare;
          // 蓄能升调冲击 + 水晶共鸣递增音
          playToneContour(cfg.base * 0.5, [[0, 0.88], [0.18, 1.38]], {
            at: t,
            gain: cfg.gain * 0.72,
            attack: 0.015,
            send: 0.62,
            pan,
            wave: stageRarity === 'live' || stageRarity === 'secret' ? 'triangle' : 'sine',
          });
          playFilteredNoise({
            at: t,
            filterType: 'bandpass',
            freqStart: 620 + stepIdx * 240,
            freqEnd: cfg.noiseEnd,
            q: 1.4,
            gain: 0.036 + stepIdx * 0.012,
            attack: 0.04,
            dur: 0.22,
            send: 0.68,
            panStart: pan,
            panEnd: pan,
          });
          playBell(pentatonicFreq(cfg.bell), {
            at: t + 0.015,
            gain: cfg.gain,
            dur: 0.34 + stepIdx * 0.07,
            send: 0.82,
            pan,
          });
          if (stageRarity === 'ultra' || stageRarity === 'secret' || stageRarity === 'live') {
            playBell(pentatonicFreq(cfg.bell + 2), {
              at: t + 0.045,
              gain: cfg.gain * 0.65,
              dur: 0.42,
              send: 0.88,
              pan: clamp(pan + 0.14, -0.9, 0.9),
            });
          }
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
