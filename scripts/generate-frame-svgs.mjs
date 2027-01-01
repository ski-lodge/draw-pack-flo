#!/usr/bin/env node
/**
 * 将 6 阶稀有度精雕边框整套模板 + 独立可混搭透明镂空图层素材导出至 public/assets/frames/
 * 方便设计师/运营直接浏览、复用或导入 PS/Figma 进行二次创意设计。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACCENT_LAYER_OPTIONS,
  buildCardFrameSvgString,
  CORNER_LAYER_OPTIONS,
  FRAME_LAYER_OPTIONS,
  FRAME_MATERIALS,
  PLAQUE_LAYER_OPTIONS,
  RARITY_DEFAULT_FRAME_PRESETS,
} from '../src/render/card-frame-composer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outBase = path.join(rootDir, 'public', 'assets', 'frames');

fs.mkdirSync(path.join(outBase, 'presets'), { recursive: true });
fs.mkdirSync(path.join(outBase, 'layers'), { recursive: true });

let count = 0;

// 1. 导出 6 阶稀有度完整透明镂空整套边框 SVG
for (const [rarity, preset] of Object.entries(RARITY_DEFAULT_FRAME_PRESETS)) {
  const mat = FRAME_MATERIALS[preset.material];
  const svg = buildCardFrameSvgString(
    {
      enabled: true,
      materialKey: preset.material,
      material: mat,
      frameLayer: preset.frameLayer,
      cornerLayer: preset.cornerLayer,
      plaqueLayer: preset.plaqueLayer,
      accentLayer: preset.accentLayer,
    },
    { includeVectorText: false, uid: `preset-${rarity}` }
  );
  fs.writeFileSync(path.join(outBase, 'presets', `frame-${rarity}-${preset.material}.svg`), svg, 'utf8');
  count++;
}

// 2. 导出单图层透明镂空素材（外框 × 6 / 角花 × 6 / 铭牌座 × 6 / 光效 × 4）
const goldMat = FRAME_MATERIALS.gold;
for (const opt of FRAME_LAYER_OPTIONS) {
  if (opt.key === 'none') continue;
  const svg = buildCardFrameSvgString(
    { enabled: true, materialKey: 'gold', material: goldMat, frameLayer: opt.key, cornerLayer: 'none', plaqueLayer: 'none', accentLayer: 'none' },
    { uid: `layer-f-${opt.key}` }
  );
  fs.writeFileSync(path.join(outBase, 'layers', `frame-${opt.key}.svg`), svg, 'utf8');
  count++;
}
for (const opt of CORNER_LAYER_OPTIONS) {
  if (opt.key === 'none') continue;
  const svg = buildCardFrameSvgString(
    { enabled: true, materialKey: 'gold', material: goldMat, frameLayer: 'none', cornerLayer: opt.key, plaqueLayer: 'none', accentLayer: 'none' },
    { uid: `layer-c-${opt.key}` }
  );
  fs.writeFileSync(path.join(outBase, 'layers', `corner-${opt.key}.svg`), svg, 'utf8');
  count++;
}
for (const opt of PLAQUE_LAYER_OPTIONS) {
  if (opt.key === 'none') continue;
  const svg = buildCardFrameSvgString(
    { enabled: true, materialKey: 'gold', material: goldMat, frameLayer: 'none', cornerLayer: 'none', plaqueLayer: opt.key, accentLayer: 'none' },
    { uid: `layer-p-${opt.key}` }
  );
  fs.writeFileSync(path.join(outBase, 'layers', `plaque-${opt.key}.svg`), svg, 'utf8');
  count++;
}
for (const opt of ACCENT_LAYER_OPTIONS) {
  if (opt.key === 'none') continue;
  const svg = buildCardFrameSvgString(
    { enabled: true, materialKey: 'aurora', material: FRAME_MATERIALS.aurora, frameLayer: 'none', cornerLayer: 'none', plaqueLayer: 'none', accentLayer: opt.key },
    { uid: `layer-a-${opt.key}` }
  );
  fs.writeFileSync(path.join(outBase, 'layers', `accent-${opt.key}.svg`), svg, 'utf8');
  count++;
}

console.log(`Generated ${count} transparent SVG frame assets in ${outBase}`);
