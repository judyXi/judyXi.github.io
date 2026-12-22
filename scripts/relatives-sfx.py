"""過年親戚連環問自己加的音效：python -I -X utf8 scripts/relatives-sfx.py 音檔的資料夾 [只做哪幾個]
借那個資料夾裡做音樂用的合成器和鑼鼓，全部是算出來的；只有紅包疊了一點 CC0 的翻紙聲。
都用 D 調，跟音樂 2 同調；播放的時候 game-sound.ts 會跟著音樂一起升高。出處寫在 app/relatives/sound/SOURCES.md。"""
import os, sys
KIT = os.path.abspath(sys.argv[1])
sys.path.insert(0, os.path.join(KIT, "make"))
import numpy as np
from dsp import *
from sfx import lay, rec, soft
import build

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "sounds", "relatives")


def glide(points, dur):
    """音高照著 [(第幾秒, 音)] 滑過去，回傳相位"""
    t = T(dur)
    m = np.interp(t, [p[0] for p in points], [midi(p[1]) for p in points])
    return 2 * np.pi * np.cumsum(440 * 2 ** ((m - 69) / 12)) / SR


def ding():
    """擋下一句：小鐘一聲，音高很清楚，才聽得出一次比一次高"""
    n = "A5"
    return lay(.46, (0, .9, vibes(n, .46, trem=0)), (0, .22, vibes(midi(n) + 12, .3, trem=0)), (0, .30, string(n, .3, pos=.12, d0=5)), (0, .16, rim(1, 1900)))


def thump(low, dur, v):
    """心跳的一下。手機喇叭放不出 100Hz，所以 200～500Hz 的悶響也要夠"""
    t = T(dur)
    ph = 2 * np.pi * np.cumsum(low * (1 + 1.1 * np.exp(-t * 34))) / SR
    y = np.sin(ph) * np.exp(-t * 15) + .75 * np.sin(ph * 2.02 + .5) * np.exp(-t * 19) + .6 * np.sin(ph * 3.9 + 1) * np.exp(-t * 26) + .35 * np.sin(ph * 6.1) * np.exp(-t * 34)
    y += .55 * noise(dur, mul(bell(430, 9, 1), hp(140), lp(900, 2)), 42, 5)
    return edges(y, .003, .05) * v


heart = lambda: lay(.44, (0, 1, thump(66, .26, 1)), (.17, .8, thump(80, .24, 1)))


def rise(dur=1.0):
    """最後十秒的前一秒：倒著放的鈸，音往上爬，收在最大聲的地方"""
    t = T(dur)
    up = (t / dur) ** 2.6
    n = rng(12).standard_normal(len(t))
    y = np.zeros(len(t))
    for k, f in enumerate((700, 1500, 3000)):
        w = np.clip(1 - np.abs(t / dur - (.25 + .35 * k)) / .42, 0, 1)
        b = padded(n, mul(bell(f, 16, 1.2), hp(350), lp(5200)))
        y += w * b / np.abs(b).max()
    ph = glide([(0, "D4"), (dur, "D5")], dur)
    roll = .6 + .4 * np.sin(2 * np.pi * np.cumsum(9 + 13 * t / dur) / SR)
    s = (np.sin(ph) + .5 * np.sin(2 * ph) + .3 * np.sin(3 * ph)) * roll
    return edges((.8 * y + .42 * s) * up, .01, .006)


def boom():
    """縮緊的那一刻：大鼓加悶鑼，低低地沉下去"""
    t = T(1.25)
    ph = 2 * np.pi * np.cumsum(48 + 95 * np.exp(-t * 13)) / SR
    deep = (np.sin(ph) + .55 * np.sin(2.01 * ph) + .32 * np.sin(4.03 * ph)) * np.exp(-t * 4.2)
    gong = padded(daluo(1, 220, 1.25), lp(1300, 2))
    return edges(lay(1.25, (0, 1, deep), (0, .7, tanggu(1, 92)), (0, .8, gong), (0, .35, noise(.18, mul(hp(300), lp(2600)), 26, 3))), .001, .25)


def gift():
    """紅包：抽出來的紙聲，接一串往上跳的銅錢"""
    coin = lambda f, v: modes([(f, 1, 9), (f * 1.49, .5, 13), (f * 2.76, .28, 22)], .3, seed=int(f)) * v
    parts = [(0, .34, rec("paper_04", soft, .22))]
    for i, n in enumerate(("D6", "F#6", "A6", "D7")):
        parts += [(.07 + i * .062, .5, vibes(n, .42, trem=0)), (.07 + i * .062, .16, coin(hz(n) * 1.5, 1))]
    parts += [(.37, .34, vibes("A6", .4, trem=0)), (.37, .34, vibes("D7", .4, trem=0))]
    return space(lay(.8, *parts), .10, .3)


def clear():
    """六句全擋下：鏘鏘鏘、一路撥上去、笛子拉長音"""
    parts = []
    for at, v in ((0, .75), (.15, .75), (.30, 1)):
        parts += [(at, .55 * v, bo(1, .3, 13)), (at, .6 * v, tanggu(1, 118)), (at, .5 * v, xiaoluo(1, 740, .45))]
    parts += [(.30, .55, daluo(1, 292, 1.4))]
    for i, n in enumerate(("D5", "F#5", "A5", "D6", "F#6")):
        parts += [(.30 + i * .07, .55, string(n, .8, pos=.14, pick=.14)), (.30 + i * .07, .28, vibes(n, .8, trem=0))]
    parts += [(.62, .42, flute("D6", .95, vib=.35, grace="B5")), (.62, .22, flute("A5", .95, vib=.35))]
    return space(lay(1.75, *parts), .11, .4)


def sag():
    """斷連擊：氣球洩氣，音一路掉下去，最後噗一聲"""
    d = .62
    t = T(d)
    m = np.interp(t, [0, .08, d], [midi("G5"), midi("A5"), midi("A3")]) + (.25 + 1.6 * t / d) * np.sin(2 * np.pi * np.cumsum(17 - 9 * t / d) / SR)
    ph = 2 * np.pi * np.cumsum(440 * 2 ** ((m - 69) / 12)) / SR
    y = sum(a * np.sin(h * ph) for h, a in ((1, 1), (2, .5), (3, .42), (5, .2)))
    y = padded(y, lp(3200)) * np.minimum(1, t / .015) * np.clip((d - t) / .09, 0, 1) * np.exp(-t * .9)
    air = noise(d, mul(bell(1900, 10, 1), hp(600), lp(4500)), 2.2, 8, .02)
    return space(lay(.82, (0, .5, y), (0, .3, air), (.60, .8, tanggu(1, 96, .2)), (.60, .3, reed("D3", .16, slide=2))), .06, .25)


def doorbell():
    """叮咚：老式電鈴，兩個音"""
    k = lambda n, d: vibes(n, d, trem=.06, hard=1.4) + .35 * vibes(midi(n) - 12, d, trem=0)
    return space(lay(1.1, (0, .9, k("F#5", .75)), (.34, 1, k("D5", .76))), .09, .4)


# 名稱 → (聲音, 最大聲那 0.1 秒的響度, 最長幾秒, kbps)
SFX = {
    "ding": (ding, -17, .46, 48), "heart": (heart, -12.5, .44, 40), "rise": (rise, -17, 1, 48), "boom": (boom, -12, 1.25, 40),
    "gift": (gift, -16, .95, 48), "clear": (clear, -14.5, 1.85, 48), "break": (sag, -16, .92, 40), "doorbell": (doorbell, -16, 1.15, 40),
}

only = sys.argv[2:]
total = 0
for name, (f, want, longest, kbps) in SFX.items():
    if only and name not in only:
        continue
    x = np.asarray(f(), float)[: int(longest * SR)]
    if longest > .5 and name != "rise":
        x = edges(x, .0005, .12)      # 尾音收乾淨
    x = build.level(build.for_phone(x, 5, False, .1), want, False, .1)
    path = os.path.join(OUT, f"{name}.mp3")
    build.save(path, x, False, kbps)
    total += os.path.getsize(path)
    print(f"{name:9} {len(x) / SR:.2f} 秒  響度 {build.loud(x, .1):6.1f}  手機 {build.loud(build.phone(x), .1):6.1f}  最高 {20 * np.log10(np.abs(x).max()):5.1f} dB  {os.path.getsize(path) / 1024:.1f} KB")
print(f"合計 {total / 1024:.1f} KB")
