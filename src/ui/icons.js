/**
 * PRISM 典藏级矢量图标、6 阶稀有度宝石纹章与 5 阶藏家头衔徽章库
 * - 彻底取代粗糙的操作系统默认 Emoji，保持暗房黑金/极光流彩统一美术风格
 * - 所有 SVG 均采用独立命名渐变或 currentColor，支持任意尺寸无损缩放
 */

export const UI_ICONS = {
  trophy: `<svg class="v-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <path d="M6 3.2h8v4.2a4 4 0 0 1-8 0V3.2Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M6 4.6H3.8a1.6 1.6 0 0 0 0 3.2c.5 0 1.2.4 1.6 1.1M14 4.6h2.2a1.6 1.6 0 0 1 0 3.2c-.5 0-1.2.4-1.6 1.1M10 11.5v3.3M6.8 16.6h6.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  stardust: `<svg class="v-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <path d="M10 2.2 12.1 7.9 17.8 10 12.1 12.1 10 17.8 7.9 12.1 2.2 10 7.9 7.9Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="15.4" cy="4.6" r="1.1" fill="currentColor"/>
    <circle cx="4.6" cy="15.2" r="0.9" fill="currentColor"/>
  </svg>`,

  pack: `<svg class="v-icon" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
    <rect x="4.2" y="2.4" width="11.6" height="15.2" rx="1.8" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5"/>
    <path d="M4.2 5.4h11.6M4.2 14.8h11.6" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.65"/>
    <path d="M10 7.2 11.3 9.4 13.5 10.2 11.3 11 10 13.2 8.7 11 6.5 10.2 8.7 9.4Z" fill="currentColor"/>
  </svg>`,

  codex: `<svg class="v-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <path d="M3.5 4.2c2.2-.6 4.5-.2 6.5 1.1 2-1.3 4.3-1.7 6.5-1.1v11.4c-2.2-.5-4.5-.1-6.5 1.1-2-1.2-4.3-1.6-6.5-1.1V4.2Z" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M10 5.3v11.4" stroke="currentColor" stroke-width="1.3"/>
  </svg>`,

  luck: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M10 9.4C8.2 6.4 4.8 6.8 5.2 9.5c.3 1.8 2.6 2 4.8.5Zm0 0c1.8-3 5.2-2.6 4.8.1-.3 1.8-2.6 2-4.8-.1Zm0 .6c-3 1.8-2.6 5.2.1 4.8 1.8-.3 2-2.6-.1-4.8Zm0 0c-1.8 3 1.2 5.4 2.8 3.6 1.2-1.3-.2-3-2.8-3.6Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M10 3.2 10.8 5.2 12.8 6 10.8 6.8 10 8.8 9.2 6.8 7.2 6 9.2 5.2Z" fill="currentColor"/>
  </svg>`,

  regret: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M6.2 6.4H3.4V3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4 6.4A6.5 6.5 0 1 1 4.5 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M10 6.8v3.6l2.4 1.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  selector: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <circle cx="10" cy="10" r="6.8" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.4"/>
    <path d="M10 4.4 11.5 8.5 15.6 10 11.5 11.5 10 15.6 8.5 11.5 4.4 10 8.5 8.5Z" fill="currentColor"/>
  </svg>`,

  god: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M3.2 14.8 4.6 6.6l3.6 3.2L10 5l1.8 4.8 3.6-3.2 1.4 8.2H3.2Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/>
    <path d="M4 16.8h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  heart: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M10 16.4s-6.2-3.9-6.2-8.3A3.5 3.5 0 0 1 10 5.8a3.5 3.5 0 0 1 6.2 2.3c0 4.4-6.2 8.3-6.2 8.3Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`,

  heartSolid: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M10 16.4s-6.2-3.9-6.2-8.3A3.5 3.5 0 0 1 10 5.8a3.5 3.5 0 0 1 6.2 2.3c0 4.4-6.2 8.3-6.2 8.3Z" fill="currentColor"/>
  </svg>`,

  wish: `<svg class="v-icon" viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
    <path d="M10 2.5 11.8 7.6 17 8.2 13 11.6 14.2 16.8 10 13.9 5.8 16.8 7 11.6 3 8.2 8.2 7.6Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>
  </svg>`,

  letter: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <rect x="2.6" y="4.4" width="14.8" height="11.2" rx="2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.45"/>
    <path d="m3.4 5.4 6.6 5.1 6.6-5.1" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  share: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <circle cx="14.6" cy="4.6" r="2.2" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.4"/>
    <circle cx="5.2" cy="10" r="2.2" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.4"/>
    <circle cx="14.6" cy="15.4" r="2.2" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.4"/>
    <path d="m7.2 8.9 5.3-3.1M7.2 11.1l5.3 3.1" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,

  gift: `<svg class="v-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <rect x="3.2" y="7.4" width="13.6" height="9.4" rx="1.6" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.45"/>
    <path d="M2.6 7.4h14.8v2.6H2.6z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M10 7.4v9.4M10 7.4c-.6-2.4-3.6-3.2-4.2-1.4-.5 1.4 1.7 1.4 4.2 1.4Zm0 0c.6-2.4 3.6-3.2 4.2-1.4.5 1.4-1.7 1.4-4.2 1.4Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  cloudOk: `<svg class="v-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M6.2 14.8h8.2a3.2 3.2 0 0 0 .3-6.4A4.6 4.6 0 0 0 5.8 7a3.6 3.6 0 0 0 .4 7.8Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.45"/>
    <path d="m8.2 11.2 1.5 1.5 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  oracle: `<svg class="v-icon" viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
    <circle cx="10" cy="9.2" r="5.6" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.4"/>
    <path d="M10 5.6 11.1 8.1 13.6 9.2 11.1 10.3 10 12.8 8.9 10.3 6.4 9.2 8.9 8.1Z" fill="currentColor"/>
    <path d="M6.4 16.4h7.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,
};

/**
 * 异画闪膜工艺专属纯图标纹章 SVG（逆闪异画 / 棱镜星尘，与卡面 3D 纯图标徽章严格一致）
 */
export function getFoilCraftSvg(craftKey, size = 24) {
  const uid = `fc-${craftKey}-${size}`;
  if (craftKey === 'prism') {
    return `<svg class="foil-crest crest-prism" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#00f5d4"/>
          <stop offset="50%" stop-color="#ffd86e"/>
          <stop offset="100%" stop-color="#ff66dc"/>
        </linearGradient>
      </defs>
      <polygon points="18,2.5 32.5,18 18,33.5 3.5,18" fill="#0d1324" stroke="url(#${uid}-rim)" stroke-width="1.8"/>
      <polygon points="18,6.8 25.5,18 18,18" fill="#00f5d4" fill-opacity="0.92"/>
      <polygon points="18,6.8 10.5,18 18,18" fill="#ffe68c" fill-opacity="0.92"/>
      <polygon points="18,29.2 25.5,18 18,18" fill="#ff66dc" fill-opacity="0.90"/>
      <polygon points="18,29.2 10.5,18 18,18" fill="#7c96ff" fill-opacity="0.88"/>
      <polygon points="18,11.5 22.2,18 18,24.5 13.8,18" fill="#ffffff" fill-opacity="0.72"/>
    </svg>`;
  }
  return `<svg class="foil-crest crest-reverse" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f4f8ff"/>
        <stop offset="52%" stop-color="#c39bff"/>
        <stop offset="100%" stop-color="#58e0ff"/>
      </linearGradient>
    </defs>
    <polygon points="12,3.5 24,3.5 32.5,12 32.5,24 24,32.5 12,32.5 3.5,24 3.5,12" fill="#13162a" stroke="url(#${uid}-rim)" stroke-width="1.8"/>
    <path d="M8.5 24.5 21.5 8.5h4.2L12.7 24.5Z" fill="url(#${uid}-rim)" fill-opacity="0.92"/>
    <path d="M15.2 27.5 25.8 14.2h3.4L18.6 27.5Z" fill="#ffffff" fill-opacity="0.72"/>
    <circle cx="11.5" cy="12" r="1.8" fill="#fff3c4"/>
  </svg>`;
}

export function getBuffIconSvg(buffKey) {
  return UI_ICONS[buffKey] || UI_ICONS.stardust;
}

/**
 * 6 阶稀有度专属精雕宝石纹章 SVG（用于等级图鉴说明、典藏册筛选、展台徽章与奖励展示）
 */
export function getRarityCrestSvg(rarity, size = 28) {
  const uid = `${rarity}-${size}`;
  switch (rarity) {
    case 'live':
      return `<svg class="rarity-crest crest-live" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="rg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00f5d4"/>
            <stop offset="48%" stop-color="#a78bfa"/>
            <stop offset="100%" stop-color="#ff66dc"/>
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="15" fill="url(#rg-${uid})" fill-opacity="0.16" stroke="url(#rg-${uid})" stroke-width="1.6"/>
        <circle cx="18" cy="18" r="11.5" fill="none" stroke="#ffe58f" stroke-opacity="0.55" stroke-width="1" stroke-dasharray="2.5 2.5"/>
        <path d="M18 4.5 21.2 14.8 31.5 18 21.2 21.2 18 31.5 14.8 21.2 4.5 18 14.8 14.8Z" fill="url(#rg-${uid})"/>
        <circle cx="18" cy="18" r="3.1" fill="#ffffff"/>
      </svg>`;

    case 'secret':
      return `<svg class="rarity-crest crest-secret" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="rg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffe28a"/>
            <stop offset="52%" stop-color="#ff66dc"/>
            <stop offset="100%" stop-color="#6ae4ff"/>
          </linearGradient>
        </defs>
        <polygon points="18,3 29,9.5 29,26.5 18,33 7,26.5 7,9.5" fill="url(#rg-${uid})" fill-opacity="0.16" stroke="url(#rg-${uid})" stroke-width="1.6"/>
        <path d="M18 6.5 20.8 15.2 29.5 18 20.8 20.8 18 29.5 15.2 20.8 6.5 18 15.2 15.2Z" fill="url(#rg-${uid})"/>
        <path d="M18 11.5 24.5 18 18 24.5 11.5 18Z" fill="#fff7df" fill-opacity="0.78"/>
      </svg>`;

    case 'ultra':
      return `<svg class="rarity-crest crest-ultra" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="rg-${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#fff6cc"/>
            <stop offset="50%" stop-color="#ffbe2e"/>
            <stop offset="100%" stop-color="#b8730e"/>
          </linearGradient>
        </defs>
        <polygon points="18,3.5 31,18 18,32.5 5,18" fill="url(#rg-${uid})" fill-opacity="0.18" stroke="url(#rg-${uid})" stroke-width="1.7"/>
        <path d="M18 7.2 20.7 14.3 28.2 14.8 22.3 19.5 24.3 26.8 18 22.6 11.7 26.8 13.7 19.5 7.8 14.8 15.3 14.3Z" fill="url(#rg-${uid})"/>
      </svg>`;

    case 'holo':
      return `<svg class="rarity-crest crest-holo" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="rg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#9cf6ff"/>
            <stop offset="55%" stop-color="#3ad8ff"/>
            <stop offset="100%" stop-color="#6b8aff"/>
          </linearGradient>
        </defs>
        <polygon points="18,4.5 30,11.5 30,24.5 18,31.5 6,24.5 6,11.5" fill="url(#rg-${uid})" fill-opacity="0.16" stroke="url(#rg-${uid})" stroke-width="1.6"/>
        <polygon points="18,8.5 25.5,18 18,27.5 10.5,18" fill="url(#rg-${uid})"/>
        <polygon points="18,12.5 22,18 18,23.5 14,18" fill="#efffff" fill-opacity="0.72"/>
      </svg>`;

    case 'rare':
      return `<svg class="rarity-crest crest-rare" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="rg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#c6bdff"/>
            <stop offset="100%" stop-color="#7c6bff"/>
          </linearGradient>
        </defs>
        <rect x="6.5" y="6.5" width="23" height="23" rx="6" fill="url(#rg-${uid})" fill-opacity="0.15" stroke="url(#rg-${uid})" stroke-width="1.5"/>
        <polygon points="14.5,10.5 20,18 14.5,25.5 9,18" fill="url(#rg-${uid})"/>
        <polygon points="21.5,10.5 27,18 21.5,25.5 16,18" fill="#dfd9ff" fill-opacity="0.85"/>
      </svg>`;

    default:
      return `<svg class="rarity-crest crest-common" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="18" cy="18" r="13.5" fill="#b4c3dc" fill-opacity="0.12" stroke="#b4c3dc" stroke-opacity="0.65" stroke-width="1.4"/>
        <polygon points="18,10 25,18 18,26 11,18" fill="#d0dae8"/>
      </svg>`;
  }
}

/**
 * 5 阶藏家头衔纹章 SVG（随图鉴收集与成就自动晋升）
 */
export function getRankCrestSvg(level = 1, size = 20) {
  const palettes = {
    1: ['#d8b38c', '#8c5e3c'],
    2: ['#e6eefc', '#829ab8'],
    3: ['#8cf2ff', '#4b7bec'],
    4: ['#fff0a8', '#d99318'],
    5: ['#00f5d4', '#ff66dc'],
  };
  const [c1, c2] = palettes[level] || palettes[1];
  const uid = `rk-${level}-${size}`;
  return `<svg class="rank-crest" viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <path d="M14 2.5 23.5 6.8v7.4c0 5.6-4 9.6-9.5 11.4C8.5 23.8 4.5 19.8 4.5 14.2V6.8L14 2.5Z" fill="url(#${uid})" fill-opacity="0.22" stroke="url(#${uid})" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M14 6.8 16.1 11.9 21.2 14 16.1 16.1 14 21.2 11.9 16.1 6.8 14 11.9 11.9Z" fill="url(#${uid})"/>
  </svg>`;
}
