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

let iconUidSeq = 0;

/**
 * 异画闪膜工艺专属纯图标纹章 SVG（逆闪异画 / 棱镜星尘，与卡面 3D 纯图标徽章严格一致）
 */
export function getFoilCraftSvg(craftKey, size = 24) {
  const uid = `fc-${craftKey}-${size}-${++iconUidSeq}`;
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

/**
 * 典藏级多色全息道具宝石徽标（每个道具独立渐变、高光切面与星芒点缀，自动生成唯一 gradient ID 避免同页冲突）
 */
export function getBuffIconSvg(buffKey, size = 24) {
  const uid = `bi-${buffKey || 'dust'}-${++iconUidSeq}`;
  switch (buffKey) {
    case 'pack':
      return `<svg class="v-icon relic-svg relic-pack" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#4ade80"/>
            <stop offset="52%" stop-color="#10b981"/>
            <stop offset="100%" stop-color="#065f46"/>
          </linearGradient>
          <linearGradient id="${uid}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="50%" stop-color="#6ee7b7"/>
            <stop offset="100%" stop-color="#f59e0b"/>
          </linearGradient>
        </defs>
        <rect x="7" y="3.5" width="22" height="29" rx="3.4" fill="url(#${uid}-bg)" fill-opacity="0.28" stroke="url(#${uid}-rim)" stroke-width="1.7"/>
        <path d="M7 8.4h22M7 27.6h22" stroke="url(#${uid}-rim)" stroke-width="1.35" stroke-opacity="0.88"/>
        <path d="M9.5 11.2 21 8.4l-9 18.6Z" fill="#ffffff" fill-opacity="0.16"/>
        <path d="M18 11.2 20.3 16.1 25.2 18 20.3 19.9 18 24.8 15.7 19.9 10.8 18 15.7 16.1Z" fill="url(#${uid}-rim)"/>
        <circle cx="18" cy="18" r="2.1" fill="#ffffff"/>
      </svg>`;

    case 'luck':
      return `<svg class="v-icon relic-svg relic-luck" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-leaf" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#a7f3d0"/>
            <stop offset="48%" stop-color="#00f5d4"/>
            <stop offset="100%" stop-color="#10b981"/>
          </linearGradient>
          <linearGradient id="${uid}-gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff8d6"/>
            <stop offset="55%" stop-color="#ffd454"/>
            <stop offset="100%" stop-color="#f59e0b"/>
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="14.5" fill="url(#${uid}-leaf)" fill-opacity="0.12" stroke="url(#${uid}-leaf)" stroke-opacity="0.45" stroke-width="1.2" stroke-dasharray="3 2.5"/>
        <path d="M18 17.5C15.2 11.6 9.4 11.8 10.2 16.8c.5 3.1 4.2 3.3 7.8.7Zm0 0c2.8-5.9 8.6-5.7 7.8-.7-.5 3.1-4.2 3.3-7.8-.7Zm0 1c-5.9 2.8-5.7 8.6-.7 7.8 3.1-.5 3.3-4.2.7-7.8Zm0 0c5.9 2.8 5.7 8.6.7 7.8-3.1-.5-3.3-4.2-.7-7.8Z" fill="url(#${uid}-leaf)" fill-opacity="0.78" stroke="#d1fae5" stroke-width="1.15" stroke-linejoin="round"/>
        <path d="M18 5.4 19.6 9.4 23.6 11 19.6 12.6 18 16.6 16.4 12.6 12.4 11 16.4 9.4Z" fill="url(#${uid}-gold)"/>
        <circle cx="18" cy="18" r="2.6" fill="#fffbeb"/>
        <circle cx="28.2" cy="8.5" r="1.4" fill="#ffe58f"/>
        <circle cx="8" cy="27.2" r="1.2" fill="#5eead4"/>
      </svg>`;

    case 'regret':
      return `<svg class="v-icon relic-svg relic-regret" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-arc" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f5d0fe"/>
            <stop offset="50%" stop-color="#c084fc"/>
            <stop offset="100%" stop-color="#6366f1"/>
          </linearGradient>
          <linearGradient id="${uid}-hand" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff4cc"/>
            <stop offset="100%" stop-color="#f5b841"/>
          </linearGradient>
        </defs>
        <circle cx="18.5" cy="18.5" r="11.5" fill="url(#${uid}-arc)" fill-opacity="0.18"/>
        <path d="M11.6 11.4H6.2V6" fill="none" stroke="url(#${uid}-arc)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M7.4 11.4A12.4 12.4 0 1 1 8.3 25.8" fill="none" stroke="url(#${uid}-arc)" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="18.5" cy="18.5" r="7.2" fill="none" stroke="#e9d5ff" stroke-opacity="0.45" stroke-width="1.1" stroke-dasharray="2 2"/>
        <path d="M18.5 12.6v6.2l4.4 2.7" fill="none" stroke="url(#${uid}-hand)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="18.5" cy="18.5" r="2.1" fill="#fff7dc"/>
      </svg>`;

    case 'wish':
      return `<svg class="v-icon relic-svg relic-wish" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-ring" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fde68a"/>
            <stop offset="50%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#f472b6"/>
          </linearGradient>
          <linearGradient id="${uid}-star" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fffbeb"/>
            <stop offset="55%" stop-color="#ffd454"/>
            <stop offset="100%" stop-color="#fb7185"/>
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="14.2" fill="url(#${uid}-ring)" fill-opacity="0.16" stroke="url(#${uid}-ring)" stroke-width="1.5"/>
        <circle cx="18" cy="18" r="9.6" fill="none" stroke="#fde68a" stroke-opacity="0.52" stroke-width="1.05" stroke-dasharray="2.4 2.4"/>
        <path d="M18 6.2 21.1 13.7 29.2 14.5 23 19.8 24.9 27.8 18 23.6 11.1 27.8 13 19.8 6.8 14.5 14.9 13.7Z" fill="url(#${uid}-star)" stroke="#fff7d6" stroke-width="1.1" stroke-linejoin="round"/>
        <circle cx="18" cy="17.8" r="2.2" fill="#ffffff" fill-opacity="0.92"/>
      </svg>`;

    case 'selector':
      return `<svg class="v-icon relic-svg relic-selector" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-sky" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#bae6fd"/>
            <stop offset="48%" stop-color="#38bdf8"/>
            <stop offset="100%" stop-color="#6366f1"/>
          </linearGradient>
          <linearGradient id="${uid}-gold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fff6d1"/>
            <stop offset="55%" stop-color="#ffd454"/>
            <stop offset="100%" stop-color="#d97706"/>
          </linearGradient>
        </defs>
        <polygon points="18,3 30.8,10.5 30.8,25.5 18,33 5.2,25.5 5.2,10.5" fill="url(#${uid}-sky)" fill-opacity="0.2" stroke="url(#${uid}-sky)" stroke-width="1.7"/>
        <circle cx="18" cy="18" r="9.4" fill="none" stroke="url(#${uid}-gold)" stroke-width="1.35" stroke-opacity="0.88"/>
        <path d="M18 6.8 20.6 15.4 29.2 18 20.6 20.6 18 29.2 15.4 20.6 6.8 18 15.4 15.4Z" fill="url(#${uid}-gold)"/>
        <polygon points="18,12.8 23.2,18 18,23.2 12.8,18" fill="#ffffff" fill-opacity="0.86"/>
      </svg>`;

    case 'god':
      return `<svg class="v-icon relic-svg relic-god" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-crown" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00f5d4"/>
            <stop offset="42%" stop-color="#ffd454"/>
            <stop offset="78%" stop-color="#ff66dc"/>
            <stop offset="100%" stop-color="#fff2a8"/>
          </linearGradient>
          <linearGradient id="${uid}-band" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#ffd454"/>
            <stop offset="50%" stop-color="#ffffff"/>
            <stop offset="100%" stop-color="#00f5d4"/>
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="15.2" fill="url(#${uid}-crown)" fill-opacity="0.14"/>
        <path d="M5.5 25.6 8 11.4l6.2 5.4L18 8.2l3.8 8.6 6.2-5.4 2.5 14.2H5.5Z" fill="url(#${uid}-crown)" fill-opacity="0.85" stroke="#fff9e2" stroke-width="1.4" stroke-linejoin="round"/>
        <rect x="7" y="27.2" width="22" height="3.2" rx="1.6" fill="url(#${uid}-band)"/>
        <circle cx="18" cy="6.2" r="2.2" fill="#00f5d4" stroke="#ffffff" stroke-width="0.9"/>
        <circle cx="7.4" cy="9.6" r="1.7" fill="#ff66dc" stroke="#ffffff" stroke-width="0.8"/>
        <circle cx="28.6" cy="9.6" r="1.7" fill="#ffd454" stroke="#ffffff" stroke-width="0.8"/>
        <path d="M18 15.2 19.6 18.8 23.2 20.4 19.6 22 18 25.6 16.4 22 12.8 20.4 16.4 18.8Z" fill="#ffffff" fill-opacity="0.92"/>
      </svg>`;

    case 'boxExpand':
      return `<svg class="v-icon relic-svg relic-boxExpand" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-box" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffe58f"/>
            <stop offset="48%" stop-color="#ff5e7e"/>
            <stop offset="100%" stop-color="#9333ea"/>
          </linearGradient>
          <linearGradient id="${uid}-key" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff"/>
            <stop offset="45%" stop-color="#ffd454"/>
            <stop offset="100%" stop-color="#00f5d4"/>
          </linearGradient>
        </defs>
        <polygon points="18,3.2 31.2,10.2 31.2,25.8 18,32.8 4.8,25.8 4.8,10.2" fill="url(#${uid}-box)" fill-opacity="0.24" stroke="url(#${uid}-box)" stroke-width="1.75" stroke-linejoin="round"/>
        <path d="M5.5 11.2 18 17.8l12.5-6.6M18 17.8v14.2" fill="none" stroke="url(#${uid}-box)" stroke-opacity="0.72" stroke-width="1.35"/>
        <path d="M18 7.6 20.1 12.2 24.8 14.3 20.1 16.4 18 21 15.9 16.4 11.2 14.3 15.9 12.2Z" fill="url(#${uid}-key)"/>
        <circle cx="18" cy="14.3" r="1.9" fill="#ffffff"/>
        <path d="M24.2 23.2h5.2M26.8 20.6v5.2" stroke="#ffe58f" stroke-width="2" stroke-linecap="round"/>
      </svg>`;

    case 'stardust':
      return `<svg class="v-icon relic-svg relic-stardust" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-star" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fffbeb"/>
            <stop offset="48%" stop-color="#ffd454"/>
            <stop offset="100%" stop-color="#f59e0b"/>
          </linearGradient>
        </defs>
        <path d="M18 3.6 21.8 14.2 32.4 18 21.8 21.8 18 32.4 14.2 21.8 3.6 18 14.2 14.2Z" fill="url(#${uid}-star)" stroke="#fff7d6" stroke-width="1.2" stroke-linejoin="round"/>
        <polygon points="18,10.5 22.5,18 18,25.5 13.5,18" fill="#ffffff" fill-opacity="0.72"/>
        <circle cx="28.2" cy="8.2" r="2.1" fill="#fde68a"/>
        <circle cx="8.2" cy="27.8" r="1.7" fill="#fbbf24"/>
      </svg>`;

    case 'gift':
    case 'share':
      return `<svg class="v-icon relic-svg relic-gift" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}-box" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ff99c8"/>
            <stop offset="55%" stop-color="#ffd454"/>
            <stop offset="100%" stop-color="#00f5d4"/>
          </linearGradient>
        </defs>
        <rect x="6.5" y="13.8" width="23" height="16.4" rx="3" fill="url(#${uid}-box)" fill-opacity="0.24" stroke="url(#${uid}-box)" stroke-width="1.7"/>
        <rect x="5" y="12.2" width="26" height="5" rx="1.8" fill="url(#${uid}-box)" fill-opacity="0.44" stroke="#fff6db" stroke-width="1.2"/>
        <path d="M18 12.2v18M18 12.2c-1.1-4.5-6.6-6-7.7-2.6-.9 2.6 3.1 2.6 7.7 2.6Zm0 0c1.1-4.5 6.6-6 7.7-2.6.9 2.6-3.1 2.6-7.7 2.6Z" fill="none" stroke="#ffe799" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    default:
      return UI_ICONS[buffKey] || UI_ICONS.stardust;
  }
}

/**
 * 6 阶稀有度专属精雕宝石纹章 SVG（用于等级图鉴说明、典藏册筛选、展台徽章与奖励展示）
 */
export function getRarityCrestSvg(rarity, size = 28) {
  const uid = `${rarity}-${size}-${++iconUidSeq}`;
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
            <stop offset="0%" stop-color="#f3d8ff"/>
            <stop offset="52%" stop-color="#a855f7"/>
            <stop offset="100%" stop-color="#6366f1"/>
          </linearGradient>
        </defs>
        <polygon points="18,4.5 30,11.5 30,24.5 18,31.5 6,24.5 6,11.5" fill="url(#rg-${uid})" fill-opacity="0.18" stroke="url(#rg-${uid})" stroke-width="1.6"/>
        <polygon points="18,8.5 25.5,18 18,27.5 10.5,18" fill="url(#rg-${uid})"/>
        <polygon points="18,12.5 22,18 18,23.5 14,18" fill="#fbf2ff" fill-opacity="0.78"/>
      </svg>`;

    case 'rare':
      return `<svg class="rarity-crest crest-rare" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="rg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#7ee8ff"/>
            <stop offset="52%" stop-color="#1cb8ff"/>
            <stop offset="100%" stop-color="#1d4ed8"/>
          </linearGradient>
        </defs>
        <rect class="crest-rare-frame" x="6.5" y="6.5" width="23" height="23" rx="6" fill="url(#rg-${uid})" fill-opacity="0.2" stroke="url(#rg-${uid})" stroke-width="1.6"/>
        <polygon class="crest-rare-facet-main" points="14.5,10.5 20,18 14.5,25.5 9,18" fill="url(#rg-${uid})"/>
        <polygon class="crest-rare-facet-light" points="21.5,10.5 27,18 21.5,25.5 16,18" fill="#bceeff" fill-opacity="0.92" stroke="#1d8fe1" stroke-opacity="0.58" stroke-width="0.9"/>
      </svg>`;

    default:
      return `<svg class="rarity-crest crest-common" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="18" cy="18" r="13.5" fill="#b4c3dc" fill-opacity="0.12" stroke="#b4c3dc" stroke-opacity="0.65" stroke-width="1.4"/>
        <polygon points="18,10 25,18 18,26 11,18" fill="#d0dae8"/>
      </svg>`;
  }
}

/**
 * 成就四阶徽章 SVG（铜章 / 银章 / 金章 / 极光），用于重构后成就卡片左侧纹章
 */
export function getAchievementTierCrestSvg(tier = 'bronze', size = 26) {
  const uid = `ach-${tier}-${size}-${++iconUidSeq}`;
  switch (tier) {
    case 'aurora':
      return `<svg class="ach-tier-svg is-aurora" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#00f5d4"/>
            <stop offset="50%" stop-color="#a78bfa"/>
            <stop offset="100%" stop-color="#ff66dc"/>
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="13" fill="url(#${uid})" fill-opacity="0.18" stroke="url(#${uid})" stroke-width="1.7"/>
        <path d="M16 5.2 18.8 13.2 26.8 16 18.8 18.8 16 26.8 13.2 18.8 5.2 16 13.2 13.2Z" fill="url(#${uid})"/>
        <circle cx="16" cy="16" r="2.4" fill="#ffffff"/>
      </svg>`;
    case 'gold':
      return `<svg class="ach-tier-svg is-gold" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#fff1b3"/>
            <stop offset="52%" stop-color="#f7b924"/>
            <stop offset="100%" stop-color="#b4690e"/>
          </linearGradient>
        </defs>
        <polygon points="16,3.2 28.2,16 16,28.8 3.8,16" fill="url(#${uid})" fill-opacity="0.2" stroke="url(#${uid})" stroke-width="1.7"/>
        <path d="M16 7.4 18.4 13.4 24.8 13.9 19.9 18 21.4 24.3 16 20.8 10.6 24.3 12.1 18 7.2 13.9 13.6 13.4Z" fill="url(#${uid})"/>
      </svg>`;
    case 'silver':
      return `<svg class="ach-tier-svg is-silver" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e8f3ff"/>
            <stop offset="55%" stop-color="#8ab8e6"/>
            <stop offset="100%" stop-color="#3e6a9c"/>
          </linearGradient>
        </defs>
        <path d="M16 3.8 26.2 7.8v7.6c0 5.9-4.3 10.4-10.2 12.8C10.1 25.8 5.8 21.3 5.8 15.4V7.8L16 3.8Z" fill="url(#${uid})" fill-opacity="0.2" stroke="url(#${uid})" stroke-width="1.65" stroke-linejoin="round"/>
        <polygon points="16,9.2 21.6,15.6 16,22.2 10.4,15.6" fill="url(#${uid})"/>
      </svg>`;
    default:
      return `<svg class="ach-tier-svg is-bronze" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f2cba5"/>
            <stop offset="55%" stop-color="#c9874f"/>
            <stop offset="100%" stop-color="#7c471f"/>
          </linearGradient>
        </defs>
        <polygon points="16,4.2 26.5,10.2 26.5,21.8 16,27.8 5.5,21.8 5.5,10.2" fill="url(#${uid})" fill-opacity="0.18" stroke="url(#${uid})" stroke-width="1.65" stroke-linejoin="round"/>
        <polygon points="16,10 21.8,16 16,22 10.2,16" fill="url(#${uid})"/>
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
  const uid = `rk-${level}-${size}-${++iconUidSeq}`;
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
