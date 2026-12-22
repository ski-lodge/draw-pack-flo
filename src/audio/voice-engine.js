/**
 * Tier III (HOLO) ~ Tier VI (LIVE) 高阶典藏卡牌人物台词语音引擎
 * - 自动按 `CARD_VOICE_LINES` 播放 `public/assets/audio/voices/<cardId>.mp3`
 * - 播放时自动平滑压低 BGM（Ducking），同步触发顶部电影感双语台词字幕回调
 * - 静音或音频受限时优雅降级为静默台词展示，零控制台报错
 */

import { getCardVoiceEntry } from '../config/voice-lines.js';

export function createVoiceController({
  getMuted = () => false,
  getVolume = () => 0.85,
  onDuckBgm = null,
  onCaptionChange = null,
} = {}) {
  let activeAudio = null;
  let hideTimer = null;
  let isDucking = false;
  let playSeq = 0;
  const preloadSet = new Set();

  function getClampedVolume() {
    const raw = Number(getVolume?.());
    if (!Number.isFinite(raw)) return 0.85;
    return Math.max(0, Math.min(1, raw));
  }

  function releaseDuck() {
    if (!isDucking) return;
    isDucking = false;
    onDuckBgm?.(false);
  }

  function stop() {
    playSeq++;
    clearTimeout(hideTimer);
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.currentTime = 0;
      } catch {}
      activeAudio = null;
    }
    releaseDuck();
    onCaptionChange?.(null);
  }

  function preloadForCards(cardDefs = []) {
    // 仅记录可播语音清单，按需在翻面或展台点播时加载，避免切包时未完成的预载音频流触发 net::ERR_ABORTED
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

    const vol = getClampedVolume();
    if (getMuted() || vol <= 0.001 || !entry.voiceUrl) {
      scheduleSilentDismiss(3400);
      return true;
    }

    try {
      const audio = new Audio(entry.voiceUrl);
      audio.volume = Math.min(1, Math.max(0.01, vol * 0.96));
      audio.preload = 'auto';
      activeAudio = audio;

      if (!isDucking) {
        isDucking = true;
        onDuckBgm?.(true);
      }

      const startedAtMs = performance.now();
      const finish = () => {
        if (mySeq !== playSeq) return;
        if (activeAudio === audio) activeAudio = null;
        releaseDuck();
        const elapsedMs = performance.now() - startedAtMs;
        scheduleSilentDismiss(Math.max(950, 2600 - elapsedMs));
      };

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
      // 安全兜底超时（覆盖最长 ~8.5s 原声切片），防止异常流卡死字幕
      scheduleSilentDismiss(11500);
      return true;
    } catch {
      releaseDuck();
      scheduleSilentDismiss(3200);
      return true;
    }
  }

  return {
    playCardVoice,
    preloadForCards,
    stop,
    setMuted(muted) {
      if (muted && activeAudio) {
        try {
          activeAudio.pause();
        } catch {}
        activeAudio = null;
        releaseDuck();
      }
    },
    setVolume(v) {
      const clamped = Math.max(0, Math.min(1, Number(v) || 0));
      if (!activeAudio) return;
      if (clamped <= 0.001) {
        try {
          activeAudio.pause();
        } catch {}
        activeAudio = null;
        releaseDuck();
      } else {
        activeAudio.volume = Math.min(1, clamped * 0.96);
      }
    },
  };
}
