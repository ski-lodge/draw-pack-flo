/**
 * 真实 CC0 采集音效驱动的摇包验包声学引擎
 * 素材来源：
 *   - 铝箔袋揉捏与摇晃拟音：OpenGameArt CC0 "Chips Bag Sounds" (JumboSizedFish)
 *   - 卡叠摩擦、木质轻叩、金币金属鸣响与晶石/灵韵：OpenGameArt CC0 "80 CC0 RPG SFX" (rubberduck)
 * 核心玩法设计：
 *   - 6 阶稀有度（common / rare / holo / ultra / secret / live）各拥有独立辨识度的卡片验包音效
 *   - 每次摇包时播放轻盈的铝箔袋身摇晃底噪，同时从包内 5 张卡中随机抽取 1~3 张卡片，
 *     以 0.10s~0.20s 随机错峰延迟叠加播放各自对应稀有度的专属卡片音效，供藏家凭耳“听声验包”
 */

const SFX_URLS = {
  shake1: 'assets/audio/sfx/pack-shake-1.mp3',
  shake2: 'assets/audio/sfx/pack-shake-2.mp3',
  shake3: 'assets/audio/sfx/pack-shake-3.mp3',
  shakeHeavy: 'assets/audio/sfx/pack-shake-heavy.mp3',
  foilGrab: 'assets/audio/sfx/pack-foil-grab.mp3',
  cardsRattle: 'assets/audio/sfx/pack-cards-rattle.mp3',
  peekCommon: 'assets/audio/sfx/card-peek-common.mp3',
  peekUltra: 'assets/audio/sfx/card-peek-ultra.mp3',
  peekGem: 'assets/audio/sfx/pack-peek-gem.mp3',
  peekGemLong: 'assets/audio/sfx/pack-peek-gem-long.mp3',
  peekAura: 'assets/audio/sfx/pack-peek-aura.mp3',
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const rand = (min, max) => min + Math.random() * (max - min);

export function createShakeSfxBank() {
  const buffers = new Map();
  let loadingStarted = false;
  let lastShakeIdx = -1;

  function preload(ctx) {
    if (!ctx || loadingStarted) return;
    loadingStarted = true;
    for (const [key, url] of Object.entries(SFX_URLS)) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
        .then((buf) => {
          if (buf) buffers.set(key, buf);
        })
        .catch(() => {});
    }
  }

  function playSample(
    ctx,
    route,
    key,
    { at = ctx.currentTime, gain = 0.42, rate = 1.0, panStart = 0, panEnd = 0, send = 0.16, hpFreq = 0, lpFreq = 0 } = {}
  ) {
    const buf = buffers.get(key);
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(clamp(rate, 0.5, 2.0), at);

    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gain), at);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(clamp(panStart, -1, 1), at);
    const dur = Math.max(0.08, buf.duration / Math.max(0.5, rate));
    panner.pan.linearRampToValueAtTime(clamp(panEnd, -1, 1), at + dur);

    let chain = src;
    if (hpFreq > 20) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = hpFreq;
      chain.connect(hp);
      chain = hp;
    }
    if (lpFreq > 80) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = lpFreq;
      chain.connect(lp);
      chain = lp;
    }
    chain.connect(g).connect(panner);
    route(panner, send);
    src.start(at);
    return true;
  }

  /** 为 6 种稀有度分别触发可辨识的独立卡片声纹（真实 CC0 采样 + 阶梯音色共鸣叠加） */
  function playRarityCardSfx(ctx, route, playBell, rarity, at, pan) {
    switch (rarity) {
      case 'common': {
        // Tier I · 常驻纸卡：干脆短促的纸卡微叩声
        const hit = playSample(ctx, route, 'peekCommon', {
          at,
          gain: 0.36,
          rate: rand(0.95, 1.12),
          panStart: pan,
          panEnd: pan * 0.6,
          send: 0.08,
          lpFreq: 3200,
        });
        if (!hit) {
          playBell?.(440, { at, gain: 0.022, dur: 0.14, send: 0.18, pan });
        }
        break;
      }

      case 'rare': {
        // Tier II · 星轨紫稀有：清凉低沉的紫晶单叮
        playSample(ctx, route, 'peekGem', {
          at,
          gain: 0.28,
          rate: rand(0.76, 0.84),
          panStart: pan,
          panEnd: pan * 0.5,
          send: 0.48,
        });
        playBell?.(783.99, { at: at + 0.01, gain: 0.032, dur: 0.34, send: 0.6, pan });
        break;
      }

      case 'holo': {
        // Tier III · 全息棱镜：双音折射清脆玻璃晶响
        playSample(ctx, route, 'peekGem', {
          at,
          gain: 0.34,
          rate: rand(1.10, 1.18),
          panStart: pan,
          panEnd: -pan * 0.4,
          send: 0.66,
        });
        playBell?.(987.77, { at, gain: 0.034, dur: 0.42, send: 0.72, pan });
        playBell?.(1174.66, { at: at + 0.048, gain: 0.028, dur: 0.44, send: 0.76, pan: clamp(pan + 0.15, -0.85, 0.85) });
        break;
      }

      case 'ultra': {
        // Tier IV · 皇家鎏金：清越金属金币脆鸣 + 暖金双音钟声
        playSample(ctx, route, 'peekUltra', {
          at,
          gain: 0.42,
          rate: rand(0.96, 1.05),
          panStart: pan,
          panEnd: pan * 0.3,
          send: 0.68,
        });
        playSample(ctx, route, 'peekGemLong', {
          at: at + 0.02,
          gain: 0.28,
          rate: 0.96,
          panStart: -pan * 0.3,
          panEnd: pan * 0.3,
          send: 0.74,
        });
        playBell?.(1318.51, { at: at + 0.025, gain: 0.042, dur: 0.56, send: 0.84, pan });
        break;
      }

      case 'secret': {
        // Tier V · 秘藏全幅：玫红空灵灵韵 + 高阶长晶石和鸣
        playSample(ctx, route, 'peekAura', {
          at,
          gain: 0.38,
          rate: rand(0.94, 1.02),
          panStart: pan,
          panEnd: -pan * 0.6,
          send: 0.84,
        });
        playSample(ctx, route, 'peekGemLong', {
          at: at + 0.03,
          gain: 0.36,
          rate: 1.12,
          panStart: -pan * 0.4,
          panEnd: pan * 0.5,
          send: 0.88,
        });
        playBell?.(1567.98, { at: at + 0.02, gain: 0.044, dur: 0.68, send: 0.9, pan });
        playBell?.(1975.53, { at: at + 0.065, gain: 0.036, dur: 0.72, send: 0.92, pan: clamp(-pan, -0.85, 0.85) });
        break;
      }

      case 'live': {
        // Tier VI · 动态极光神迹：天籁极光三连音 + 闪耀高频灵韵
        playSample(ctx, route, 'peekAura', {
          at,
          gain: 0.46,
          rate: rand(1.12, 1.2),
          panStart: -0.45,
          panEnd: 0.45,
          send: 0.92,
        });
        playSample(ctx, route, 'peekGemLong', {
          at: at + 0.02,
          gain: 0.4,
          rate: 1.24,
          panStart: 0.4,
          panEnd: -0.4,
          send: 0.92,
        });
        [1567.98, 1975.53, 2349.32].forEach((freq, idx) => {
          playBell?.(freq, {
            at: at + 0.015 + idx * 0.048,
            gain: 0.044,
            dur: 0.82,
            send: 0.94,
            pan: clamp(pan + (idx - 1) * 0.28, -0.88, 0.88),
          });
        });
        break;
      }

      default:
        break;
    }
  }

  return {
    preload,

    playGrab(ctx, route) {
      preload(ctx);
      return playSample(ctx, route, 'foilGrab', {
        gain: 0.44,
        rate: rand(0.94, 1.09),
        panStart: rand(-0.2, 0.2),
        panEnd: 0,
        send: 0.08,
      });
    },

    /**
     * 摇包验包主入口：
     * - 底层：真实铝箔袋身摇晃 + 袋内卡叠轻擦
     * - 卡片层：从包内 5 张卡中随机抽取 1~3 张，间隔 0.10~0.20s 叠加播放各等级卡片音效
     */
    playShake(
      ctx,
      route,
      { cardRarities = [], intensity = 1, playBell = null, guaranteePeak = false, exactSequence = false } = {}
    ) {
      preload(ctx);
      const now = ctx.currentTime;
      const swing = Math.random() < 0.5 ? -1 : 1;
      const boost = clamp(intensity, 0.75, 1.35);

      // 1. 轻盈克制的真实铝箔袋身摇晃 + 袋内卡片滑动底音（留足空间听清各等级卡片声纹）
      const shakeKeys = ['shake1', 'shake2', 'shake3'];
      let idx = Math.floor(Math.random() * shakeKeys.length);
      if (idx === lastShakeIdx) idx = (idx + 1) % shakeKeys.length;
      lastShakeIdx = idx;

      const playedFoil = playSample(ctx, route, shakeKeys[idx], {
        at: now,
        gain: 0.34 * boost,
        rate: rand(0.96, 1.08),
        panStart: -0.4 * swing,
        panEnd: 0.38 * swing,
        send: 0.1,
      });

      playSample(ctx, route, 'cardsRattle', {
        at: now + 0.035,
        gain: 0.22 * boost,
        rate: rand(0.96, 1.1),
        panStart: 0.25 * swing,
        panEnd: -0.25 * swing,
        send: 0.1,
      });

      // 2. 卡片声纹层：听声鉴卡按预设 3 摇全覆盖排期精确发声；普通摇包随机抽取 1~3 张错峰叠加
      const rankMap = { common: 1, rare: 2, holo: 3, ultra: 4, secret: 5, live: 6 };
      const pool = Array.isArray(cardRarities) && cardRarities.length > 0 ? [...cardRarities] : ['common', 'rare'];
      let selected = [];
      if (exactSequence) {
        selected = pool;
      } else if (guaranteePeak && pool.length > 0) {
        let peakIdx = 0;
        for (let i = 1; i < pool.length; i++) {
          if ((rankMap[pool[i]] || 1) > (rankMap[pool[peakIdx]] || 1)) peakIdx = i;
        }
        const peak = pool.splice(peakIdx, 1)[0];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const extra = Math.min(pool.length, 1 + Math.floor(Math.random() * 2));
        selected = [peak, ...pool.slice(0, extra)];
        for (let i = selected.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [selected[i], selected[j]] = [selected[j], selected[i]];
        }
      } else {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const triggerCount = Math.min(pool.length, 1 + Math.floor(Math.random() * 3));
        selected = pool.slice(0, triggerCount);
      }

      let cursor = now + rand(0.035, 0.065);
      const triggered = [];

      for (let k = 0; k < selected.length; k++) {
        const rarity = selected[k];
        const delayMs = Math.round((cursor - now) * 1000);
        const pan = clamp((k % 2 === 0 ? -1 : 1) * swing * rand(0.22, 0.58), -0.78, 0.78);
        playRarityCardSfx(ctx, route, playBell, rarity, cursor, pan);
        triggered.push({ rarity, delayMs });
        cursor += exactSequence ? rand(0.16, 0.22) : rand(0.11, 0.21);
      }

      return { playedFoil, triggered };
    },

    /** 开发核查面板专用：单测某一稀有度的独立卡片验包声纹 */
    playSingleRarityTest(ctx, route, rarity, playBell) {
      preload(ctx);
      playRarityCardSfx(ctx, route, playBell, rarity, ctx.currentTime + 0.01, 0);
      return { triggered: [{ rarity, delayMs: 10 }] };
    },
  };
}
