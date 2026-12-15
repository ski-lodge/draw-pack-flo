"""Organize, rename, and compress Sousou no Frieren card assets into WebP tiers."""
from __future__ import annotations

import json
import os
from pathlib import Path
from PIL import Image, ImageOps

SRC_ROOT = Path(r"D:\AI-coding\draw-pack-flo\pic-download\asset\sousou no frieren")
OUT_ROOT = Path(r"d:\AI-coding\draw-pack-flo\project\public\assets")

# 31 unique artworks:
# - 6 root-level framed collector cards -> SECRET RARE (strictly highest tier)
# - 25 unique subfolder artworks -> ULTRA (4), HOLO (6), RARE (7), COMMON (8)
# (6 unframed duplicates of the 6 root cards are excluded to avoid duplicate art in the binder.)
CARD_MANIFEST = [
    # --- COMMON (8) ---
    {
        "serial": "001/031",
        "id": "party-porch-dusk",
        "name": "Twilight Rest",
        "tag": "JOURNEY",
        "trait": "暮色檐下 · Quiet Porch",
        "rarity": "common",
        "src": r"fern (sousou no frieren)+frieren+stark (sousou no frieren)\73520a771bcd9163e2e9fd1159f4b39f.jpg",
        "cropY": 0.42,
        "palette": ("#e5d6cc", "#c7ab9a", "#8f7162", "#785d50", "#221611", "light"),
    },
    {
        "serial": "002/031",
        "id": "party-willow-lake",
        "name": "Willow Shore",
        "tag": "FLORA",
        "trait": "垂柳湖畔 · Summer Breeze",
        "rarity": "common",
        "src": r"fern (sousou no frieren)+frieren+stark (sousou no frieren)\d71d1293d5707de73e5844199e8b8112.jpg",
        "cropY": 0.45,
        "palette": ("#d9ebd6", "#a9cca4", "#6e9469", "#5c8058", "#132315", "light"),
    },
    {
        "serial": "003/031",
        "id": "frieren-fern-woods",
        "name": "Flower Trail",
        "tag": "WOODLAND",
        "trait": "幽林花径 · Dusk Blossom",
        "rarity": "common",
        "src": r"fern (sousou no frieren)+frieren\f4260ecb0613cbdb8af19f27ba888d85.jpg",
        "cropY": 0.40,
        "palette": ("#d5e5dc", "#a4c2b2", "#698a7a", "#567566", "#12221a", "light"),
    },
    {
        "serial": "004/031",
        "id": "fern-quiet-night",
        "name": "Fern · Solitude",
        "tag": "MAGE",
        "trait": "静夜微澜 · Quiet Vigil",
        "rarity": "common",
        "src": r"fern (sousou no frieren)\d4b924cfad78093c6fa3ba7a0110eab0.jpg",
        "cropY": 0.28,
        "palette": ("#e2d8ea", "#bcabcd", "#867299", "#6f5d80", "#1e1628", "light"),
    },
    {
        "serial": "005/031",
        "id": "fern-moonlit-profile",
        "name": "Fern · Reverie",
        "tag": "MOONLIT",
        "trait": "月影侧颜 · Silver Gaze",
        "rarity": "common",
        "src": r"fern (sousou no frieren)\d78f9351056d7c5b984b6511814dac59.jpg",
        "cropY": 0.28,
        "palette": ("#dce5f2", "#aec2dd", "#728aad", "#5e7596", "#141f2e", "light"),
    },
    {
        "serial": "006/031",
        "id": "frieren-meadow-swing",
        "name": "Meadow Swing",
        "tag": "ZEPHYR",
        "trait": "暮原秋千 · Drifting Dandelion",
        "rarity": "common",
        "src": r"frieren\31bdaa6f7996b481830a1f9ebb23ea99.jpg",
        "cropY": 0.44,
        "palette": ("#ebe3cf", "#ccbda0", "#948466", "#7d6e54", "#231d12", "light"),
    },
    {
        "serial": "007/031",
        "id": "frieren-candlelight",
        "name": "Candlelight",
        "tag": "MEMORY",
        "trait": "微光回眸 · Warm Ember",
        "rarity": "common",
        "src": r"frieren\8c3c7523db858f1e3edb2fe505d114a3.jpg",
        "cropY": 0.28,
        "palette": ("#ead9d0", "#c9aea0", "#917466", "#7a6053", "#241712", "light"),
    },
    {
        "serial": "008/031",
        "id": "frieren-winter-coat",
        "name": "Winter Journey",
        "tag": "NORTH",
        "trait": "冬装小憩 · Frost Cloak",
        "rarity": "common",
        "src": r"frieren\d45e518aef835fe5cb759ef4c4acdd97.jpg",
        "cropY": 0.35,
        "palette": ("#dde7f0", "#b2c6db", "#758ea8", "#617992", "#14202c", "light"),
    },
    # --- RARE (7) ---
    {
        "serial": "009/031",
        "id": "frieren-fern-autumn",
        "name": "Autumn Stroll",
        "tag": "COMPANION",
        "trait": "秋阳并肩 · Golden Steps",
        "rarity": "rare",
        "src": r"fern (sousou no frieren)+frieren\668ccbecbd6895c6fcdc04c61e09e706.jpg",
        "cropY": 0.38,
        "palette": ("#593c1e", "#2e1e0e", "#170e06", "#221509", "#fff6e6", "dark"),
    },
    {
        "serial": "010/031",
        "id": "frieren-fern-camp",
        "name": "Midnight Camp",
        "tag": "VIGIL",
        "trait": "深林夜宿 · Lantern Glow",
        "rarity": "rare",
        "src": r"fern (sousou no frieren)+frieren\c93df59bcd4d9b603ead3e912a3ea429.jpg",
        "cropY": 0.45,
        "palette": ("#184459", "#0c2533", "#06131c", "#081924", "#e8faff", "dark"),
    },
    {
        "serial": "011/031",
        "id": "fern-rooftop-tea",
        "name": "Fern · Sky Tea",
        "tag": "SERENE",
        "trait": "晴空茶歇 · Cloud Terrace",
        "rarity": "rare",
        "src": r"fern (sousou no frieren)\145553ddb92c0c00649968134bd2afa0.jpg",
        "cropY": 0.25,
        "palette": ("#1f3c68", "#10213d", "#071020", "#0a172b", "#edf4ff", "dark"),
    },
    {
        "serial": "012/031",
        "id": "fern-crimson-breeze",
        "name": "Fern · Dusk Wind",
        "tag": "ZOLTRAAK",
        "trait": "绯风拂袖 · Crimson Gale",
        "rarity": "rare",
        "src": r"fern (sousou no frieren)\7d68ae79f2ca9be39cdb86b082c427d7.jpg",
        "cropY": 0.26,
        "palette": ("#59202b", "#2e0f17", "#17070c", "#1f080e", "#fff0f2", "dark"),
    },
    {
        "serial": "013/031",
        "id": "fern-sunlit-glade",
        "name": "Fern · Glade",
        "tag": "CANOPY",
        "trait": "林间日光 · Emerald Shade",
        "rarity": "rare",
        "src": r"fern (sousou no frieren)\b1961d848ed353e7d80f7b6f7850da1b.jpg",
        "cropY": 0.34,
        "palette": ("#1d4a3a", "#0e2920", "#06140f", "#0a1d16", "#ebfff6", "dark"),
    },
    {
        "serial": "014/031",
        "id": "frieren-white-dove",
        "name": "White Dove",
        "tag": "GRACE",
        "trait": "白鸽掠影 · Silent Wing",
        "rarity": "rare",
        "src": r"frieren\e9da77e6f55386387dc23138a97756e6.jpg",
        "cropY": 0.36,
        "palette": ("#27494e", "#13282c", "#081417", "#0c1d21", "#ecfdff", "dark"),
    },
    {
        "serial": "015/031",
        "id": "sense-sunlit-tea",
        "name": "Sense",
        "tag": "FIRST-CLASS",
        "trait": "一阶考官 · Pacifist Proctor",
        "rarity": "rare",
        "src": r"sense (sousou no frieren)\94b6996cf1b5d797788be57093ba7d98.jpg",
        "cropY": 0.28,
        "palette": ("#372975", "#1b1440", "#0e0a24", "#110c2b", "#f2efff", "dark"),
    },
    # --- HOLO RARE (6) ---
    {
        "serial": "016/031",
        "id": "party-starlight-hill",
        "name": "Starlight Hill",
        "tag": "COSMOS",
        "trait": "星穹夜原 · Astral Horizon",
        "rarity": "holo",
        "src": r"fern (sousou no frieren)+frieren+stark (sousou no frieren)\34d3e34fb4f0e2d41346b6347ece3753.jpg",
        "cropY": 0.50,
        "palette": ("#2b3f8c", "#152052", "#0b102e", "#0c1336", "#edf3ff", "dark"),
    },
    {
        "serial": "017/031",
        "id": "party-stone-bridge",
        "name": "Valley Bridge",
        "tag": "ODYSSEY",
        "trait": "古桥远行 · Across the Vale",
        "rarity": "holo",
        "src": r"fern (sousou no frieren)+frieren+stark (sousou no frieren)\62f910c3e556ce9bd127cd6097239ee5.jpg",
        "cropY": 0.42,
        "palette": ("#1d576e", "#0e2d3b", "#071720", "#09212c", "#ebfbff", "dark"),
    },
    {
        "serial": "018/031",
        "id": "fern-stark-sunset",
        "name": "Fern & Stark",
        "tag": "SOLSTICE",
        "trait": "斜阳林道 · Amber Footsteps",
        "rarity": "holo",
        "src": r"fern (sousou no frieren)+stark (sousou no frieren)\b5f58b53ce172777ec678a2afa3b0c12.jpg",
        "cropY": 0.44,
        "palette": ("#54206e", "#260d38", "#12051c", "#160624", "#fcedff", "dark"),
    },
    {
        "serial": "019/031",
        "id": "frieren-lotus-lake",
        "name": "Swan Sanctuary",
        "tag": "MIRAGE",
        "trait": "莲池白羽 · Ethereal Ripple",
        "rarity": "holo",
        "src": r"frieren\b66b8be3bdcc9495246da2d704ae0a48.jpg",
        "cropY": 0.34,
        "palette": ("#175c63", "#0b3036", "#05191d", "#082429", "#e8ffff", "dark"),
    },
    {
        "serial": "020/031",
        "id": "frieren-crimson-eclipse",
        "name": "Crimson Eclipse",
        "tag": "ARCANA",
        "trait": "绯月魔杖 · Slayer's Stance",
        "rarity": "holo",
        "src": r"frieren\d1122c7c7212c7b95dce47fd1bf10552.jpg",
        "cropY": 0.36,
        "palette": ("#6b1d2e", "#380d18", "#1b050b", "#260810", "#fff0f4", "dark"),
    },
    {
        "serial": "021/031",
        "id": "ubel-emerald-blade",
        "name": "Übel",
        "tag": "REELSEIDEN",
        "trait": "断念之刃 · Severing Gaze",
        "rarity": "holo",
        "src": r"ubel (sousou no frieren)\79bca1d9d17dda7d53a7c57bea2e670b.jpg",
        "cropY": 0.28,
        "palette": ("#195944", "#0c2e23", "#051711", "#082119", "#eafff6", "dark"),
    },
    # --- ULTRA RARE (4) ---
    {
        "serial": "022/031",
        "id": "stained-glass-legacy",
        "name": "Timeless Legacy",
        "tag": "HEROES",
        "trait": "圣窗映忆 · Two Generations",
        "rarity": "ultra",
        "src": r"eisen (sousou no frieren)+fern (sousou no frieren)+flamme (sousou no frieren)+frieren+heiter+himmel (sousou no frieren)+stark (sousou no frieren)\90e9729e608913f7bf7ad18097eb8786.jpg",
        "cropY": 0.45,
        "palette": ("#fff0ba", "#d9a136", "#bd821c", "#8c5e14", "#2e1c00", "gold"),
    },
    {
        "serial": "023/031",
        "id": "northern-snow-party",
        "name": "Northern Slumber",
        "tag": "FELLOWSHIP",
        "trait": "雪境同眠 · Four Travelers",
        "rarity": "ultra",
        "src": r"fern (sousou no frieren)+frieren+sein (sousou no frieren)+stark (sousou no frieren)\853a40efa2b91e0b9fd628ed689ce9da.jpg",
        "cropY": 0.40,
        "palette": ("#f4f7ff", "#c5d6ff", "#d8c7ff", "#7b8ec4", "#161d36", "prism"),
    },
    {
        "serial": "024/031",
        "id": "frieren-himmel-memory",
        "name": "Blue-Moon Weed",
        "tag": "ETERNITY",
        "trait": "苍月草之约 · Himmel's Echo",
        "rarity": "ultra",
        "src": r"frieren+himmel (sousou no frieren)\26da4d298b6122165a51fd8ac8fd45e4.jpg",
        "cropY": 0.36,
        "palette": ("#fff0ba", "#d9a136", "#bd821c", "#8c5e14", "#2e1c00", "gold"),
    },
    {
        "serial": "025/031",
        "id": "frieren-beyond-end",
        "name": "Beyond the End",
        "tag": "ARCHMAGE",
        "trait": "葬送银辉 · Silver Horizon",
        "rarity": "ultra",
        "src": r"frieren\5476b801654eb24fe7dc983bf612ad2a.jpg",
        "cropY": 0.30,
        "palette": ("#f4f7ff", "#c5d6ff", "#d8c7ff", "#7b8ec4", "#161d36", "prism"),
    },
    # --- SECRET RARE (6 — ALL 6 ROOT PRE-FRAMED COLLECTOR CARDS) ---
    {
        "serial": "026/031",
        "id": "secret-frieren-elven-mage",
        "name": "Frieren · Elven Mage",
        "tag": "SECRET",
        "trait": "千年大魔法使 · Sovereign Relic",
        "rarity": "secret",
        "fullArt": True,
        "src": "8f2085b688373d6d4661c837f2536582.jpg_70434e3e.jpg",
        "cropY": 0.5,
        "palette": ("#242033", "#40325e", "#181526", "#d4af5a", "#fff5d6", "secret"),
    },
    {
        "serial": "027/031",
        "id": "secret-winter-forest",
        "name": "Frieren & Fern",
        "tag": "WINTER",
        "trait": "霜林漫旅 · Winter Forest",
        "rarity": "secret",
        "fullArt": True,
        "src": "65d8929f2f195955cbfb840bb3256047.jpg_faecb061.jpg",
        "cropY": 0.5,
        "palette": ("#1f283d", "#33476e", "#111829", "#b8d6ff", "#eef6ff", "secret"),
    },
    {
        "serial": "028/031",
        "id": "secret-symphony-of-shadows",
        "name": "Symphony of Shadows",
        "tag": "DEMONS",
        "trait": "暗影协奏 · Aura's Executioners",
        "rarity": "secret",
        "fullArt": True,
        "src": "0b226a2685132d56806aaabdc7351e99.jpg_c7564f9a.jpg",
        "cropY": 0.5,
        "palette": ("#331820", "#592230", "#1a0a0f", "#d4af5a", "#fff3dc", "secret"),
    },
    {
        "serial": "029/031",
        "id": "secret-fern-blue-field",
        "name": "Fern · Blue Field",
        "tag": "AZURE",
        "trait": "苍原魔导 · Mage of the Blue Field",
        "rarity": "secret",
        "fullArt": True,
        "src": "c0f869b3e96a2b0921a0ef30fe787f55.jpg_ba3f5945.jpg",
        "cropY": 0.5,
        "palette": ("#1b2442", "#2e3d70", "#0e1326", "#a8c0ff", "#f0f4ff", "secret"),
    },
    {
        "serial": "030/031",
        "id": "secret-fern-stark-waterfall",
        "name": "Fern & Stark",
        "tag": "CASCADE",
        "trait": "飞瀑流光 · At the Waterfall",
        "rarity": "secret",
        "fullArt": True,
        "src": "95e43dd58529e9f0ffdc8bf65312c8e8.jpg_ea40176f.jpg",
        "cropY": 0.5,
        "palette": ("#19303b", "#2a5263", "#0c1920", "#9ee6e0", "#ecfffd", "secret"),
    },
    {
        "serial": "031/031",
        "id": "secret-aura-scales",
        "name": "Aura · The Scales",
        "tag": "GUILLOTINE",
        "trait": "断头台阿乌拉 · Verdict of Mana",
        "rarity": "secret",
        "fullArt": True,
        "src": "226e715c3bf2f08c4b75a3c0875fc00c.jpg_b471db0c.jpg",
        "cropY": 0.5,
        "palette": ("#2c1f33", "#4c3259", "#160f1c", "#d8b4e8", "#fcedff", "secret"),
    },
]


def main() -> None:
    total_src_bytes = 0
    total_full_bytes = 0
    total_thumb_bytes = 0

    for item in CARD_MANIFEST:
        src_path = SRC_ROOT / item["src"]
        assert src_path.exists(), f"Missing source image: {src_path}"
        total_src_bytes += src_path.stat().st_size

        rarity = item["rarity"]
        serial_num = item["serial"].split("/")[0]
        base_name = f"{serial_num}_{item['id']}"

        full_dir = OUT_ROOT / "cards" / rarity
        thumb_dir = OUT_ROOT / "thumbs" / rarity
        full_dir.mkdir(parents=True, exist_ok=True)
        thumb_dir.mkdir(parents=True, exist_ok=True)

        full_out = full_dir / f"{base_name}.webp"
        thumb_out = thumb_dir / f"{base_name}.webp"

        with Image.open(src_path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            # Secret full-art cards keep sharp 720x1280 (exact 9:16); framed cards 600px wide
            if item.get("fullArt"):
                full_im = ImageOps.fit(im, (720, 1280), method=Image.Resampling.LANCZOS)
                full_im.save(full_out, "WEBP", quality=85, method=6)
            else:
                target_w = 600
                target_h = round(im.height * (target_w / im.width))
                full_im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
                full_im.save(full_out, "WEBP", quality=83, method=6)

            # Binder thumbnail (240px wide, ultra fast)
            tw = 240
            th = round(full_im.height * (tw / full_im.width))
            thumb_im = full_im.resize((tw, th), Image.Resampling.LANCZOS)
            thumb_im.save(thumb_out, "WEBP", quality=78, method=6)

        total_full_bytes += full_out.stat().st_size
        total_thumb_bytes += thumb_out.stat().st_size

    # Generate booster pack cover medallion from the stained-glass heroes artwork (#09)
    pack_dir = OUT_ROOT / "pack"
    pack_dir.mkdir(parents=True, exist_ok=True)
    emblem_src = SRC_ROOT / CARD_MANIFEST[21]["src"]  # stained-glass-legacy
    with Image.open(emblem_src) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        # Focus squarely on Frieren + Fern + Stark in the middle of the stained glass
        w, h = im.size
        side = int(w * 0.96)
        cx = w // 2
        cy = int(h * 0.56)
        top = max(0, min(h - side, cy - side // 2))
        left = max(0, (w - side) // 2)
        crop = im.crop((left, top, left + side, top + side)).resize((512, 512), Image.Resampling.LANCZOS)
        emblem_out = pack_dir / "cover-emblem.webp"
        crop.save(emblem_out, "WEBP", quality=86, method=6)

    print(f"Processed {len(CARD_MANIFEST)} unique cards.")
    print(f"Original source total : {total_src_bytes / (1024*1024):.2f} MB")
    print(f"Optimized full WebP   : {total_full_bytes / (1024*1024):.2f} MB ({100 - total_full_bytes / total_src_bytes * 100:.1f}% saved)")
    print(f"Optimized thumbs WebP : {total_thumb_bytes / 1024:.1f} KB")
    print(f"Pack cover emblem     : {emblem_out.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
