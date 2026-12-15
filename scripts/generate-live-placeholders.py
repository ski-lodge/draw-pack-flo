"""
Generate 3 seamless looping animated GIF placeholder cards for Tier-6 `LIVE RARE`
using existing Frieren Secret Rare artworks (non-destructive, writes only into
public/assets/cards/live/ and public/assets/thumbs/live/).
"""
from __future__ import annotations

import math
import os
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "public" / "assets" / "cards" / "secret"
OUT_CARDS = ROOT / "public" / "assets" / "cards" / "live"
OUT_THUMBS = ROOT / "public" / "assets" / "thumbs" / "live"

LIVE_SPECS = [
    {
        "src": "026_secret-frieren-elven-mage.webp",
        "out": "032_live-frieren-astral-bloom",
        "accent": (110, 245, 224),   # Aurora cyan
        "accent2": (255, 198, 112),  # Astral gold
        "seed": 101,
    },
    {
        "src": "027_secret-winter-forest.webp",
        "out": "033_live-winter-aurora",
        "accent": (132, 232, 255),   # Frost ice blue
        "accent2": (214, 152, 255),  # Northern aurora violet
        "seed": 202,
    },
    {
        "src": "029_secret-fern-blue-field.webp",
        "out": "034_live-fern-starlight",
        "accent": (162, 178, 255),   # Starlight sapphire
        "accent2": (96, 255, 218),   # Mana turquoise
        "seed": 303,
    },
]

W, H = 306, 544
THUMB_W, THUMB_H = 270, 480
NUM_FRAMES = 18
FRAME_MS = 85  # smooth seamless 1.53s loop, compact for instant WebGL decode


def fit_cover(im: Image.Image, target_w: int, target_h: int) -> Image.Image:
    im = im.convert("RGBA")
    src_ratio = im.width / im.height
    dst_ratio = target_w / target_h
    if src_ratio > dst_ratio:
        new_w = int(im.height * dst_ratio)
        left = (im.width - new_w) // 2
        im = im.crop((left, 0, left + new_w, im.height))
    else:
        new_h = int(im.width / dst_ratio)
        top = (im.height - new_h) // 2
        im = im.crop((0, top, im.width, top + new_h))
    return im.resize((target_w, target_h), Image.Resampling.LANCZOS)


def draw_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, color: tuple[int, int, int, int]):
    c = r * 0.24
    pts = [
        (cx, cy - r),
        (cx + c, cy - c),
        (cx + r, cy),
        (cx + c, cy + c),
        (cx, cy + r),
        (cx - c, cy + c),
        (cx - r, cy),
        (cx - c, cy - c),
    ]
    draw.polygon(pts, fill=color)


def generate_live_gif(spec: dict) -> None:
    src_path = SRC_DIR / spec["src"]
    if not src_path.exists():
        raise FileNotFoundError(f"Missing source artwork: {src_path}")

    raw = Image.open(src_path).convert("RGBA")
    base = fit_cover(raw, W, H)

    rng = random.Random(spec["seed"])
    ac1 = spec["accent"]
    ac2 = spec["accent2"]

    # Seamless periodic particles (all motion uses integer cycles over NUM_FRAMES)
    particles = []
    for i in range(26):
        particles.append({
            "x0": rng.uniform(22, W - 22),
            "y0": rng.uniform(0, H),
            "speed_y": rng.choice([1, 1, 2]) * (H / 2.0),  # wraps cleanly on integer cycles
            "sway_amp": rng.uniform(6, 16),
            "sway_freq": rng.choice([1, 2]),
            "phase": rng.uniform(0, 1),
            "r": rng.uniform(2.0, 4.8),
            "is_star": i < 12,
            "use_ac2": i % 3 == 0,
            "alpha": rng.uniform(0.5, 0.94),
        })

    # Fixed ornamental glints along card corners/mid-frame
    glints = [
        (34, 48, 0.0, 9.5),
        (W - 36, 66, 0.33, 8.5),
        (40, H - 130, 0.62, 10.0),
        (W - 38, H - 118, 0.18, 9.0),
        (W * 0.5, 36, 0.50, 8.5),
    ]

    frames_rgb: list[Image.Image] = []

    for fi in range(NUM_FRAMES):
        t = fi / NUM_FRAMES  # 0 .. (N-1)/N
        tau = 2.0 * math.pi * t

        # Start from razor-sharp static base artwork (massively improves GIF LZW compression & clarity)
        frame = base.copy()

        # 1. Drifting aurora sheen ribbon + pulsing prismatic inner border
        aurora_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        adraw = ImageDraw.Draw(aurora_layer)
        sweep_y = int(H * (0.20 + 0.58 * (0.5 + 0.5 * math.sin(tau))))
        sweep_x = int(W * (0.5 + 0.28 * math.cos(tau)))

        for k in range(2):
            offset = (k - 0.5) * 34
            col = ac1 if k == 0 else ac2
            alpha = int(32 + 16 * math.sin(tau + k * 1.8))
            adraw.ellipse(
                [sweep_x - 165 + offset, sweep_y - 78 + offset, sweep_x + 165 + offset, sweep_y + 78 + offset],
                fill=(col[0], col[1], col[2], max(0, alpha)),
            )

        border_a = int(52 + 34 * (0.5 + 0.5 * math.sin(tau)))
        adraw.rounded_rectangle(
            [8, 8, W - 9, H - 9],
            radius=18,
            outline=(ac1[0], ac1[1], ac1[2], border_a),
            width=3,
        )
        aurora_layer = aurora_layer.filter(ImageFilter.GaussianBlur(radius=12))
        frame = Image.alpha_composite(frame, aurora_layer)

        # 2. Crisp floating mana particles & starlight glints
        pt_glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pg_draw = ImageDraw.Draw(pt_glow)
        pt_core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        pc_draw = ImageDraw.Draw(pt_core)

        for p in particles:
            cy = (p["y0"] - t * p["speed_y"]) % H
            cx = p["x0"] + math.sin(tau * p["sway_freq"] + p["phase"] * 2.0 * math.pi) * p["sway_amp"]
            twinkle = 0.35 + 0.65 * (0.5 + 0.5 * math.sin(tau * 2.0 + p["phase"] * 2.0 * math.pi))
            col = ac2 if p["use_ac2"] else ac1
            a_glow = int(140 * p["alpha"] * twinkle)
            a_core = int(245 * p["alpha"] * twinkle)
            r = p["r"] * (0.85 + 0.35 * twinkle)

            pg_draw.ellipse([cx - r * 2.4, cy - r * 2.4, cx + r * 2.4, cy + r * 2.4], fill=(col[0], col[1], col[2], a_glow))
            if p["is_star"]:
                draw_star(pc_draw, cx, cy, r * 2.15, (255, 255, 255, a_core))
            else:
                pc_draw.ellipse([cx - r * 0.78, cy - r * 0.78, cx + r * 0.78, cy + r * 0.78], fill=(255, 255, 255, a_core))

        for gx, gy, ph, max_r in glints:
            pulse = max(0.0, math.sin(tau + ph * 2.0 * math.pi)) ** 2.6
            if pulse > 0.05:
                r = max_r * (0.35 + 0.95 * pulse)
                a = int(242 * pulse)
                pg_draw.ellipse([gx - r * 1.6, gy - r * 1.6, gx + r * 1.6, gy + r * 1.6], fill=(ac1[0], ac1[1], ac1[2], int(155 * pulse)))
                draw_star(pc_draw, gx, gy, r, (255, 255, 255, a))

        pt_glow = pt_glow.filter(ImageFilter.GaussianBlur(radius=3.5))
        frame = Image.alpha_composite(frame, pt_glow)
        frame = Image.alpha_composite(frame, pt_core)

        frames_rgb.append(frame.convert("RGB"))

    # Build a shared 192-color palette so frame deltas compress dramatically with zero flicker
    montage = Image.new("RGB", (W * 2, H * 2))
    montage.paste(frames_rgb[0], (0, 0))
    montage.paste(frames_rgb[NUM_FRAMES // 4], (W, 0))
    montage.paste(frames_rgb[NUM_FRAMES // 2], (0, H))
    montage.paste(frames_rgb[(3 * NUM_FRAMES) // 4], (W, H))
    pal_img = montage.quantize(colors=192, method=Image.Quantize.MEDIANCUT)

    frames_p = [f.quantize(palette=pal_img, dither=Image.Dither.NONE) for f in frames_rgb]

    OUT_CARDS.mkdir(parents=True, exist_ok=True)
    OUT_THUMBS.mkdir(parents=True, exist_ok=True)

    gif_path = OUT_CARDS / f"{spec['out']}.gif"
    frames_p[0].save(
        gif_path,
        save_all=True,
        append_images=frames_p[1:],
        duration=FRAME_MS,
        loop=0,
        optimize=True,
        disposal=1,
    )

    # Save crisp static WebP thumbnail from peak-glow keyframe
    thumb_path = OUT_THUMBS / f"{spec['out']}.webp"
    frames_rgb[6].resize((THUMB_W, THUMB_H), Image.Resampling.LANCZOS).save(
        thumb_path, format="WEBP", quality=86, method=5
    )

    gif_kb = gif_path.stat().st_size / 1024
    thumb_kb = thumb_path.stat().st_size / 1024
    print(f"[OK] {gif_path.name}: {NUM_FRAMES} frames, {gif_kb:.1f} KB | thumb: {thumb_kb:.1f} KB")


def main() -> None:
    for spec in LIVE_SPECS:
        generate_live_gif(spec)
    print("All LIVE RARE placeholder GIFs generated successfully.")


if __name__ == "__main__":
    main()
