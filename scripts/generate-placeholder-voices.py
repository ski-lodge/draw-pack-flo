"""
为全部 19 张 Tier V (SECRET) & Tier VI (LIVE) 典藏卡生成占位人物台词语音 MP3
- 优先使用 Microsoft Edge Neural TTS（日语声优风格占位语音，按角色调校音高与语速）
- 若离线无法连接 Edge TTS，自动降级至本地 Windows SAPI（中文）+ ffmpeg 转码为统一响度 MP3
- 输出路径：public/assets/audio/voices/<cardId>.mp3（后期直接覆盖同名 MP3 即可无缝替换真实动画原声）
"""
from __future__ import annotations

import asyncio
import subprocess
from pathlib import Path
import edge_tts
import imageio_ffmpeg

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "assets" / "audio" / "voices"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

VOICES = [
    # Frieren S01
    ("secret-frieren-elven-mage", "ja-JP-NanamiNeural", "-8%", "-4Hz", "人をよく知ろうと思うきっかけをくれたのは、ヒンメルなんだ。", "让我想要去了解人类的契机，正是辛美尔啊。"),
    ("secret-winter-forest", "ja-JP-NanamiNeural", "-10%", "-3Hz", "魔法は、探している時が一番楽しいんだよ。", "魔法啊，在寻找它的时候才是最快乐的。"),
    ("secret-symphony-of-shadows", "ja-JP-NanamiNeural", "-2%", "-8Hz", "服従させる魔法。お前の魔力はもう私のものよ。", "服从之天平，你的魔力已经是我的囊中之物了。"),
    ("secret-fern-blue-field", "ja-JP-NanamiNeural", "-4%", "+2Hz", "ゾルトラーク。フリーレン様、私にお任せください。", "一般攻击魔法，芙莉莲大人，这里请交给我吧。"),
    ("secret-fern-stark-waterfall", "ja-JP-KeitaNeural", "+4%", "+2Hz", "俺だって、仲間を守るためなら前へ踏み出せるんだ！", "就算是我，为了守护同伴也能勇敢迈出这一步！"),
    ("secret-aura-scales", "ja-JP-NanamiNeural", "-12%", "-6Hz", "アウラ、お前の前にいるのは、千年以上生きた魔法使いだ。", "阿乌拉，站在你面前的，是活了一千年以上的魔法使。"),
    ("secret-prism-resonance", "ja-JP-NanamiNeural", "-6%", "-3Hz", "綺麗な光だね。きっと、また新しい旅の始まりだよ。", "好耀眼的光芒啊，这一定又是崭新旅途的起点吧。"),
    ("live-frieren-astral-bloom", "ja-JP-NanamiNeural", "-8%", "-2Hz", "花畑を出す魔法。ヒンメルが一番好きだった魔法だよ。", "变出花田的魔法，那是辛美尔最喜欢的魔法哦。"),
    ("live-winter-aurora", "ja-JP-NanamiNeural", "-9%", "-4Hz", "雪の森の向こうに、きっとまた大切な思い出が待っている。", "在霜雪森林的彼方，一定还有珍贵的回忆在等待着我们。"),
    # JJK J01
    ("jjk-secret-gojo-six-eyes", "ja-JP-KeitaNeural", "-2%", "+0Hz", "大丈夫。僕、最強だから。領域展開、無量空処。", "没关系，因为我是最强的。领域展开，无量空处。"),
    ("jjk-secret-gojo-nebula", "ja-JP-KeitaNeural", "-6%", "-3Hz", "天上天下、唯我独尊。虚式、むらさき。", "天上天下，唯我独尊。虚式，茈。"),
    ("jjk-secret-toji-abyss", "ja-JP-KeitaNeural", "-10%", "-14Hz", "俺に呪力は必要ない。その首、もらっていくぜ。", "我根本不需要咒力。你的项上人头，我就收下了。"),
    ("jjk-live-yuji-divergent", "ja-JP-KeitaNeural", "+8%", "+4Hz", "ここが正念場だ！径庭拳、そして黒閃、決めてやる！", "这里就是决胜时刻！径庭拳，还有黑闪，由我来轰碎！"),
    # KNY K01
    ("kny-secret-tanjiro-pop", "ja-JP-KeitaNeural", "+4%", "+5Hz", "頑張れ炭治郎、頑張れ！俺は今までよくやってきた！", "加油啊炭治郎！一直以来我都做得很好！"),
    ("kny-secret-rengoku-ember", "ja-JP-KeitaNeural", "+2%", "-4Hz", "心を燃やせ！俺は俺の責務を全うする！", "点燃心火吧！我会履行我的职责！"),
    ("kny-secret-tanjiro-hinokami", "ja-JP-KeitaNeural", "+3%", "+3Hz", "ヒノカミ神楽、円舞！この絆は、誰にも引き裂けない！", "火之神神乐，圆舞！这份羁绊，谁也无法斩断！"),
    ("kny-secret-kokushibo", "ja-JP-KeitaNeural", "-14%", "-16Hz", "月の呼吸、壱ノ型、闇月、宵の宮。", "月之呼吸，壹之型，暗月，宵之宫。"),
    ("kny-secret-tengen-prism", "ja-JP-KeitaNeural", "+4%", "-8Hz", "ここから先は、ド派手に行くぜ！譜面は完成した！", "从这里开始，就华丽地大干一场吧！谱面已经完成了！"),
    ("kny-live-inosuke-tempest", "ja-JP-KeitaNeural", "+12%", "-2Hz", "猪突猛進！獣の呼吸、俺様が山の王だぁ！", "猪突猛进！兽之呼吸，本大爷可是山大王啊！"),
]


def fallback_sapi_mp3(card_id: str, text_cn: str, out_mp3: Path) -> None:
    tmp_wav = out_mp3.with_suffix(".tmp.wav")
    escaped = text_cn.replace("'", "''")
    ps = (
        "Add-Type -AssemblyName System.Speech; "
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        "$s.Rate = 0; "
        f"$s.SetOutputToWaveFile('{tmp_wav}'); "
        f"$s.Speak('{escaped}'); "
        "$s.Dispose();"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], check=True, capture_output=True)
    subprocess.run(
        [FFMPEG, "-y", "-i", str(tmp_wav), "-af", "silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=11", "-b:a", "96k", str(out_mp3)],
        check=True,
        capture_output=True,
    )
    tmp_wav.unlink(missing_ok=True)


async def synth_one(card_id: str, voice: str, rate: str, pitch: str, text_jp: str, text_cn: str) -> str:
    out_mp3 = OUT_DIR / f"{card_id}.mp3"
    tmp_raw = OUT_DIR / f"{card_id}.raw.mp3"
    try:
        comm = edge_tts.Communicate(text_jp, voice=voice, rate=rate, pitch=pitch)
        await comm.save(str(tmp_raw))
        subprocess.run(
            [
                FFMPEG, "-y", "-i", str(tmp_raw),
                "-af", "silenceremove=start_periods=1:start_threshold=-48dB,loudnorm=I=-16:TP=-1.5:LRA=11",
                "-c:a", "libmp3lame", "-b:a", "96k",
                str(out_mp3),
            ],
            check=True,
            capture_output=True,
        )
        tmp_raw.unlink(missing_ok=True)
        return f"edge-tts ({out_mp3.stat().st_size // 1024}KB)"
    except Exception as exc:
        tmp_raw.unlink(missing_ok=True)
        fallback_sapi_mp3(card_id, text_cn, out_mp3)
        return f"sapi-fallback ({out_mp3.stat().st_size // 1024}KB, err={type(exc).__name__})"


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(4)

    async def worker(row):
        async with sem:
            mode = await synth_one(*row)
            print(f"[OK] {row[0]} -> {mode}")

    await asyncio.gather(*(worker(r) for r in VOICES))
    print(f"Done: {len(VOICES)} voice files in {OUT_DIR}")


if __name__ == "__main__":
    asyncio.run(main())
