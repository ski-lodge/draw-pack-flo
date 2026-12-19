"""
PRISM 多 IP 典藏卡素材批处理脚本
- 增量生成葬送的芙莉莲新增 7 张卡（034~040，保留既有 001~033 不变）
- 批量生成咒术回战（JJK · J01，19 张含 1 段 MP4 视频 LIVE 卡）与鬼灭之刃（KNY · K01，34 张含 1 段 MP4 视频 LIVE 卡）
- 所有 MP4 视频统一转为 720x1280 30fps H.264 yuv420p 无声 +faststart，确保桌面与手机端秒开流畅循环
"""
from __future__ import annotations

import subprocess
from pathlib import Path
from PIL import Image, ImageOps
import imageio_ffmpeg

ASSET_ROOT = Path(r"D:\AI-coding\draw-pack-flo\pic-download\asset")
OUT_ROOT = Path(__file__).resolve().parent.parent / "public" / "assets"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

FRIEREN_NEW_CARDS = [
    {"serial": "034", "id": "frieren-snowman-pact", "rarity": "common", "fullArt": False, "src": "imgi_59_7f6a2c691c3087310e79f07d8289eec1.jpg"},
    {"serial": "035", "id": "frieren-mimic-trauma", "rarity": "common", "fullArt": False, "src": "imgi_67_6ff33041f0a7a8f8c379fefcce901fd3.jpg"},
    {"serial": "036", "id": "frieren-silent-mana", "rarity": "rare", "fullArt": False, "src": "imgi_57_d0bde77760ac87591bcf6ce4f1e506bf.jpg"},
    {"serial": "037", "id": "frieren-winter-footsteps", "rarity": "holo", "fullArt": False, "src": "1010633.jpeg"},
    {"serial": "038", "id": "frieren-crystalline-gaze", "rarity": "holo", "fullArt": False, "src": "Frieren.jpg"},
    {"serial": "039", "id": "hero-party-meadow", "rarity": "ultra", "fullArt": False, "src": "imgi_65_dc443170bdb08b80667d85485aade862.jpg"},
    {"serial": "040", "id": "secret-prism-resonance", "rarity": "secret", "fullArt": True, "src": "imgi_83_970392a8bac0383057562f0a09fccd79.jpg"},
]

JJK_CARDS = [
    # Common (4)
    {"serial": "001", "id": "jjk-higuruma-dossier", "rarity": "common", "fullArt": False, "src": "hiromi-higuruma-dark-manga-collage-mobile-4k-wallpaper-25595.jpg"},
    {"serial": "002", "id": "jjk-higuruma-panels", "rarity": "common", "fullArt": False, "src": "jujutsu-kaisen-higuruma-yuta-manga-collage-4k-wallpaper-25573.jpg"},
    {"serial": "003", "id": "jjk-storm-watchers", "rarity": "common", "fullArt": False, "src": "jujutsu-kaisen-stormy-night-meme-wallpaper-79894_still.jpg"},
    {"serial": "004", "id": "jjk-nanami-cleaver", "rarity": "common", "fullArt": False, "src": "sharp-nanami-kento-wallpaper-67303.jpg"},
    # Rare (4)
    {"serial": "005", "id": "jjk-gojo-rose", "rarity": "rare", "fullArt": False, "src": "1010684.jpeg"},
    {"serial": "006", "id": "jjk-higuruma-wanted", "rarity": "rare", "fullArt": False, "src": "higuruma-hiromi-jujutsu-kaisen-wanted-suit-wallpapers-25610.jpg"},
    {"serial": "007", "id": "jjk-higuruma-guilt", "rarity": "rare", "fullArt": False, "src": "imgi_75_0ac067208207feb83f12b01a67a98fb8.jpg"},
    {"serial": "008", "id": "jjk-nanami-overtime", "rarity": "rare", "fullArt": False, "src": "imgi_105_bc89b5e44eeae78b9b3131404f43031d.jpg"},
    # Holo (4)
    {"serial": "009", "id": "jjk-gojo-ink", "rarity": "holo", "fullArt": False, "src": "gojo-satoru-live-wallpaper-hd-iphone-20847_still.jpg"},
    {"serial": "010", "id": "jjk-higuruma-verdict", "rarity": "holo", "fullArt": False, "src": "hiromi-higuruma-aura-4k-wallpaper-25552.jpg"},
    {"serial": "011", "id": "jjk-judgeman-decree", "rarity": "holo", "fullArt": False, "src": "imgi_77_9a8c710e629f4fa67402738af3ef519b.jpg"},
    {"serial": "012", "id": "jjk-nanami-ratio", "rarity": "holo", "fullArt": False, "src": "qhd-hardcore-tuff-wall-66868.jpg"},
    # Ultra (3)
    {"serial": "013", "id": "jjk-choso-blood", "rarity": "ultra", "fullArt": False, "src": "imgi_73_b4c27a9884c2cf1d6b732de0f0ba148c.jpg"},
    {"serial": "014", "id": "jjk-higuruma-sentence", "rarity": "ultra", "fullArt": False, "src": "hiromi-higuruma-yellow-4k-wallpaper-25612.jpg"},
    {"serial": "015", "id": "jjk-toji-restriction", "rarity": "ultra", "fullArt": False, "src": "the-sorcerer-killer-chains-scars-toji-fushiguro-gritty-aesthetic-live-wallpaper-20786.jpg"},
    # Secret (3 fullArt)
    {"serial": "016", "id": "jjk-secret-gojo-six-eyes", "rarity": "secret", "fullArt": True, "cropY": 0.30, "src": "1008716.png"},
    {"serial": "017", "id": "jjk-secret-gojo-nebula", "rarity": "secret", "fullArt": True, "cropY": 0.30, "src": "1013145.png"},
    {"serial": "018", "id": "jjk-secret-toji-abyss", "rarity": "secret", "fullArt": True, "cropY": 0.35, "src": "toji-fushiguro-smirking-wallpaper-87591.jpg"},
    # LIVE Video (1 fullArt)
    {"serial": "019", "id": "jjk-live-yuji-divergent", "rarity": "live", "fullArt": True, "video": True, "reencode_30fps": True, "poster_sec": "1.6", "src": "limike mikeliwuwuwu - 个人资料 Pinterest.mp4"},
]

KNY_CARDS = [
    # Common (6)
    {"serial": "001", "id": "kny-nezuko-inosuke", "rarity": "common", "fullArt": False, "src": "1013151.jpeg"},
    {"serial": "002", "id": "kny-nezuko-doorway", "rarity": "common", "fullArt": False, "src": "802937.jpg"},
    {"serial": "003", "id": "kny-inosuke-tempura", "rarity": "common", "fullArt": False, "src": r"hashibira inosuke\352a239210aa7fe16dd68d6d8a240517.jpg"},
    {"serial": "004", "id": "kny-inosuke-manga", "rarity": "common", "fullArt": False, "src": "imgi_97_03421fc492448ed854290b5f2cf366d6.jpg"},
    {"serial": "005", "id": "kny-rengoku-lineart", "rarity": "common", "fullArt": False, "src": r"rengoku kyoujurou\c7fb2b90744168595302109e3a1463d7.jpg"},
    {"serial": "006", "id": "kny-swirl-kimono", "rarity": "common", "fullArt": False, "src": "957110.jpg"},
    # Rare (7)
    {"serial": "007", "id": "kny-daki-oiran", "rarity": "rare", "fullArt": False, "src": "1000957.jpg"},
    {"serial": "008", "id": "kny-tokito-twins", "rarity": "rare", "fullArt": False, "src": "784440.jpg"},
    {"serial": "009", "id": "kny-zenitsu-zap", "rarity": "rare", "fullArt": False, "src": "973870.png"},
    {"serial": "010", "id": "kny-gyomei-tears", "rarity": "rare", "fullArt": False, "src": "997685.png"},
    {"serial": "011", "id": "kny-rui-threads", "rarity": "rare", "fullArt": False, "src": r"rui (kimetsu no yaiba)\6079282de985e0e2608965d77ea8891a.jpg"},
    {"serial": "012", "id": "kny-sanemi-snow", "rarity": "rare", "fullArt": False, "src": r"shinazugawa sanemi\6a3c390e7b93b2d0b3a8c9f416c3ad85.jpg"},
    {"serial": "013", "id": "kny-inosuke-king", "rarity": "rare", "fullArt": False, "src": r"hashibira inosuke\ca87e8cd92f61a950c32abd352b4b4c2.jpg"},
    # Holo (8)
    {"serial": "014", "id": "kny-inosuke-gale", "rarity": "holo", "fullArt": False, "src": "1009588.png"},
    {"serial": "015", "id": "kny-inosuke-fangs", "rarity": "holo", "fullArt": False, "src": "862973.png"},
    {"serial": "016", "id": "kny-zenitsu-flash", "rarity": "holo", "fullArt": False, "src": "914215.jpg"},
    {"serial": "017", "id": "kny-tengen-sound", "rarity": "holo", "fullArt": False, "src": "962125.jpg"},
    {"serial": "018", "id": "kny-akaza-compass", "rarity": "holo", "fullArt": False, "src": "999513.jpg"},
    {"serial": "019", "id": "kny-inosuke-sumie", "rarity": "holo", "fullArt": False, "src": "imgi_101_1b4caf973d09e1e69c885a02591ad3d3.png"},
    {"serial": "020", "id": "kny-shinobu-hydrangea", "rarity": "holo", "fullArt": False, "src": r"kochou shinobu\90f349a51436821a2dbf12bfd93f02c8.jpg"},
    {"serial": "021", "id": "kny-rengoku-woodblock", "rarity": "holo", "fullArt": False, "src": r"rengoku kyoujurou\1d54b641477353fdd555aa11f1428d53.jpg"},
    # Ultra (7)
    {"serial": "022", "id": "kny-giyu-starlit", "rarity": "ultra", "fullArt": False, "src": r"tomioka giyuu\2c7efa49130830d6ba5df18c17f5db67.jpg"},
    {"serial": "023", "id": "kny-tsugikuni-twins", "rarity": "ultra", "fullArt": False, "src": r"tsugikuni michikatsu+tsugikuni yoriichi\c3cda8aa37fe03db9aded28f17f9bd2a.jpg"},
    {"serial": "024", "id": "kny-zenitsu-godspeed", "rarity": "ultra", "fullArt": False, "src": r"agatsuma zenitsu\a1ed61876071bd56184c9e72ed2aa4e9.jpg"},
    {"serial": "025", "id": "kny-inosuke-charcoal", "rarity": "ultra", "fullArt": False, "src": "imgi_91_bf98ebfbe3d622963792c3b4cd0b6f7b.png"},
    {"serial": "026", "id": "kny-shinobu-wisteria", "rarity": "ultra", "fullArt": False, "src": r"kochou shinobu\b710e0bd88c833a5bdb89e846b9357c1.png"},
    {"serial": "027", "id": "kny-giyu-wave", "rarity": "ultra", "fullArt": False, "src": r"tomioka giyuu\32f2d44dd1d6d1f2cdf8342cbe555d9c.jpg"},
    {"serial": "028", "id": "kny-giyu-abyss", "rarity": "ultra", "fullArt": False, "src": r"tomioka giyuu\6f3059084dca1607db0488afaeb240a7.jpg"},
    # Secret (5 fullArt)
    {"serial": "029", "id": "kny-secret-tanjiro-pop", "rarity": "secret", "fullArt": True, "cropY": 0.35, "src": "1008214.png"},
    {"serial": "030", "id": "kny-secret-rengoku-ember", "rarity": "secret", "fullArt": True, "cropY": 0.35, "src": "1009169.png"},
    {"serial": "031", "id": "kny-secret-tanjiro-hinokami", "rarity": "secret", "fullArt": True, "cropY": 0.35, "src": "853957.png"},
    {"serial": "032", "id": "kny-secret-kokushibo", "rarity": "secret", "fullArt": True, "cropY": 0.35, "src": "998382.png"},
    {"serial": "033", "id": "kny-secret-tengen-prism", "rarity": "secret", "fullArt": True, "cropY": 0.35, "src": r"uzui tengen\12ca93a6c078b404e23da10338e00599.jpg"},
    # LIVE Video (1 fullArt)
    {"serial": "034", "id": "kny-live-inosuke-tempest", "rarity": "live", "fullArt": True, "video": True, "reencode_30fps": False, "poster_sec": "2.4", "src": "f6981566-f558-43a7-9f4b-69decf1ad0f9.mp4"},
]


def save_image_card(src_path: Path, full_out: Path, thumb_out: Path, full_art: bool, crop_y: float = 0.5) -> tuple[int, int]:
    full_out.parent.mkdir(parents=True, exist_ok=True)
    thumb_out.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        if full_art:
            full_im = ImageOps.fit(im, (720, 1280), method=Image.Resampling.LANCZOS, centering=(0.5, crop_y))
            full_im.save(full_out, "WEBP", quality=86, method=6)
        else:
            target_w = 600
            target_h = round(im.height * (target_w / im.width))
            full_im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
            full_im.save(full_out, "WEBP", quality=84, method=6)

        tw = 240
        th = round(full_im.height * (tw / full_im.width))
        thumb_im = full_im.resize((tw, th), Image.Resampling.LANCZOS)
        thumb_im.save(thumb_out, "WEBP", quality=78, method=6)
    return full_out.stat().st_size, thumb_out.stat().st_size


def save_video_card(
    src_path: Path,
    video_out: Path,
    poster_full_out: Path,
    thumb_out: Path,
    reencode_30fps: bool = False,
    poster_sec: str = "1.5",
) -> tuple[int, int]:
    video_out.parent.mkdir(parents=True, exist_ok=True)
    poster_full_out.parent.mkdir(parents=True, exist_ok=True)
    thumb_out.parent.mkdir(parents=True, exist_ok=True)

    if reencode_30fps:
        # 120fps 高帧率视频重编码为标准 30fps H.264 720x1280，大幅提升移动端硬件解码兼容性与流式起播速度
        cmd = [
            FFMPEG, "-y", "-i", str(src_path),
            "-vf", "fps=30,scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280",
            "-c:v", "libx264", "-preset", "medium", "-crf", "21",
            "-pix_fmt", "yuv420p", "-profile:v", "main", "-level:v", "4.0",
            "-an", "-movflags", "+faststart",
            str(video_out),
        ]
    else:
        # 已是标准 30fps 720x1280 H.264 yuv420p：无损封装并开启 faststart + 去除多余音轨
        cmd = [
            FFMPEG, "-y", "-i", str(src_path),
            "-c:v", "copy", "-an", "-movflags", "+faststart",
            str(video_out),
        ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed for {src_path}: {res.stderr[-400:]}")

    # 抽取高光帧作为高清静态兜底图（720x1280 WebP）与典藏册缩略图（240x427 WebP）
    tmp_frame = video_out.with_suffix(".tmp.png")
    fcmd = [FFMPEG, "-y", "-ss", poster_sec, "-i", str(video_out), "-vframes", "1", str(tmp_frame)]
    subprocess.run(fcmd, capture_output=True)
    if not tmp_frame.exists():
        subprocess.run([FFMPEG, "-y", "-i", str(video_out), "-vframes", "1", str(tmp_frame)], capture_output=True)
    assert tmp_frame.exists(), f"Failed to extract poster frame from {video_out}"

    with Image.open(tmp_frame) as im:
        im = im.convert("RGB")
        full_im = ImageOps.fit(im, (720, 1280), method=Image.Resampling.LANCZOS)
        full_im.save(poster_full_out, "WEBP", quality=86, method=6)
        thumb_im = full_im.resize((240, 427), Image.Resampling.LANCZOS)
        thumb_im.save(thumb_out, "WEBP", quality=80, method=6)
    tmp_frame.unlink(missing_ok=True)
    return video_out.stat().st_size, thumb_out.stat().st_size


def save_cover_emblem(src_path: Path, out_path: Path, focus_y: float = 0.35) -> int:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        em = ImageOps.fit(im, (512, 512), method=Image.Resampling.LANCZOS, centering=(0.5, focus_y))
        em.save(out_path, "WEBP", quality=86, method=6)
    return out_path.stat().st_size


def process_pack(src_folder: str, cards: list[dict], pack_subdir: str | None) -> None:
    src_base = ASSET_ROOT / src_folder
    total_main = 0
    total_thumb = 0
    for item in cards:
        src_path = src_base / item["src"]
        assert src_path.exists(), f"Missing source: {src_path}"
        rar = item["rarity"]
        base_name = f"{item['serial']}_{item['id']}"
        cards_dir = OUT_ROOT / "cards" / (f"{pack_subdir}/{rar}" if pack_subdir else rar)
        thumbs_dir = OUT_ROOT / "thumbs" / (f"{pack_subdir}/{rar}" if pack_subdir else rar)

        if item.get("video"):
            v_sz, t_sz = save_video_card(
                src_path,
                cards_dir / f"{base_name}.mp4",
                cards_dir / f"{base_name}.webp",
                thumbs_dir / f"{base_name}.webp",
                reencode_30fps=bool(item.get("reencode_30fps")),
                poster_sec=str(item.get("poster_sec", "1.5")),
            )
            total_main += v_sz
            total_thumb += t_sz
            print(f"  [VIDEO] {base_name}.mp4 -> {v_sz / 1024:.1f} KB | thumb {t_sz / 1024:.1f} KB")
        else:
            f_sz, t_sz = save_image_card(
                src_path,
                cards_dir / f"{base_name}.webp",
                thumbs_dir / f"{base_name}.webp",
                full_art=bool(item.get("fullArt")),
                crop_y=float(item.get("cropY", 0.5)),
            )
            total_main += f_sz
            total_thumb += t_sz
    print(f"[OK] {src_folder}: {len(cards)} items | main={total_main / (1024 * 1024):.2f} MB | thumbs={total_thumb / 1024:.1f} KB")


def main() -> None:
    process_pack("sousou no frieren", FRIEREN_NEW_CARDS, pack_subdir=None)
    process_pack("Jujutsu Kaisen", JJK_CARDS, pack_subdir="jjk")
    process_pack("kimetsu no yaiba", KNY_CARDS, pack_subdir="kny")

    em_jjk = save_cover_emblem(ASSET_ROOT / "Jujutsu Kaisen" / "1008716.png", OUT_ROOT / "pack" / "cover-emblem-jjk.webp", focus_y=0.30)
    em_kny = save_cover_emblem(ASSET_ROOT / "kimetsu no yaiba" / "853957.png", OUT_ROOT / "pack" / "cover-emblem-kny.webp", focus_y=0.32)
    print(f"[OK] Pack emblems: jjk={em_jjk / 1024:.1f} KB, kny={em_kny / 1024:.1f} KB")


if __name__ == "__main__":
    main()
