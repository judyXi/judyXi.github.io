"""「我只是想買個東西」自己加的四個聲音：python -I -B -X utf8 scripts/just-a-drink-sfx.py 聲音包的資料夾 [只做哪幾個]
tug、tug-2：插頭拉第一下、第二下。special：拔掉。end：收銀機加印收據。
借聲音包 make/ 裡的合成器，大部分是算出來的；疊了幾個 rubberduck 錄的 CC0 聲音，用到哪幾個寫在下面的 USES。"""
import os, sys
KIT = os.path.abspath(sys.argv[1])
sys.path.insert(0, os.path.join(KIT, "make"))
import numpy as np
from dsp import *
from sfx import lay, printer, rec, soft
import build

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "sounds", "drink")
USES = {"tug": ["switch_02", "spring_04"], "tug-2": ["switch_02", "spring_04"], "special": ["switch_02"], "end": ["slam_03", "metal_01", "bell_02", "paper_04"]}


def strain(dur, low, high, seed, grit=1.0):
    """用力拉：黏住、滑一下、再黏住。每滑一下，插頭的塑膠就響一聲；越拉越緊，所以越來越密、越來越高"""
    t = T(dur)
    r = rng(seed)
    y = np.zeros(len(t) + SR // 10)
    at = 0.0
    while at < dur - .004:
        k = at / dur
        tight = 2 ** (.55 * k)
        s = modes([(330 * tight, .6, 55), (640 * tight, 1, 70), (1180 * tight, .95, 90), (1960 * tight, .65, 120), (2900 * tight, .32, 160)], .05, seed=int(at * 1e4))
        i = int(at * SR)
        y[i:i + len(s)] += s * (.35 + .65 * k ** .7) * r.uniform(.7, 1.15)
        at += 1 / (low * (high / low) ** k) * r.uniform(.86, 1.16)
    y = y[: len(t)]
    rub = padded(r.standard_normal(len(t)), mul(bell(1500, 12, 1.2), hp(500), lp(4200)))
    # 線被拉長的嗚一聲，墊在底下才有重量
    pull = 2 * np.pi * np.cumsum(low * 1.9 * 2 ** (1.0 * t / dur)) / SR
    swell = (t / dur) ** .8
    y = y / np.abs(y).max() + .28 * grit * rub / np.abs(rub).max() * swell + .34 * swell * (np.sin(pull) + .5 * np.sin(2 * pull) + .3 * np.sin(3 * pull))
    return edges(y, .003, .012)


def grab(v=1.0):
    """手抓上去、插頭在插座裡晃一下"""
    return lay(.12, (0, .9 * v, rec("switch_02", soft, .1)), (0, .8 * v, modes([(172, 1, 34), (318, .8, 42), (560, .55, 60), (910, .3, 90)], .12, seed=3)))


def snap(v=1.0, low=1.0):
    """沒拔出來，彈回去撞一下"""
    return lay(.24, (0, v, modes([(148 * low, 1, 24), (262 * low, .9, 28), (455 * low, .7, 40), (780 * low, .4, 60)], .22, seed=5)),
               (0, .5 * v, noise(.05, mul(bell(900, 8, 1), lp(3000), hp(200)), 70, 9)), (.01, .34 * v, rec("spring_04", soft, .2)))


def pop():
    """啵：瓶塞拔開那種，音往上衝，很短"""
    t = T(.13)
    f = 230 * (1 + 2.6 * np.clip(t / .05, 0, 1) ** 1.3)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * np.exp(-t * 30) + .5 * np.sin(2 * ph + .3) * np.exp(-t * 42) + .25 * np.sin(3 * ph) * np.exp(-t * 60)
    return edges(y, .0012, .03)


def ching(v=1.0, f=2110):
    """收銀機頂上那顆鈴"""
    return modes([(f / 2, .30, 5), (f, 1, 3.6), (f * 1.004, .6, 3.9), (f * 1.52, .42, 6), (f * 2.01, .5, 7), (f * 2.76, .28, 10), (f * 3.6, .12, 16)], 1.25, seed=11) * .5 * v


def coins(count=15, dur=.62):
    """零錢掉進抽屜，越來越少"""
    r = rng(21)
    y = np.zeros(int((dur + .2) * SR))
    for i in range(count):
        at = dur * (i / count) ** 1.25 + r.uniform(0, .018)
        f = r.uniform(2700, 4300)
        s = modes([(f, 1, 34), (f * 1.43, .6, 46), (f * 2.1, .25, 70), (f * .41, .35, 60)], .16, seed=i)
        k = int(at * SR)
        y[k:k + len(s)] += s * (1 - .62 * i / count) * r.uniform(.6, 1)
    return y / np.abs(y).max()


V = lambda n, d=.8: vibes(n, d, trem=0)

# 名稱 → (聲音, 最大聲的 0.1 秒要多大聲, 低音最多比手機放得出來的多幾 dB)。普通按鍵是 -19，拉插頭一下比一下大聲
SFX = {
    "tug": (lambda: lay(.50, (0, .8, grab()), (.035, 1.35, strain(.24, 62, 128, 1)), (.285, .75, snap())), -14, 1.5),
    "tug-2": (lambda: lay(.60, (0, 1, grab(1.1)), (.03, 1.6, strain(.36, 74, 205, 2, 1.5)), (.21, .30, rec("switch_02", soft, .12)), (.40, .95, snap(1, .86))), -12.2, 1.5),
    "special": (lambda: space(lay(.40, (0, .75, strain(.06, 190, 330, 3, 1.6)), (.05, 1.5, pop()), (.05, .8, rec("switch_02", soft, .2)), (.052, .9, modes([(118, 1, 20), (205, .9, 24), (372, .8, 34), (640, .5, 50)], .3, seed=8)), (.075, .4, noise(.05, mul(hp(1200), lp(5000)), 80, 4))), .08, .16), -12, 2),
    "end": (lambda: space(lay(1.95,
                              (0, .75, rec("slam_03", soft, .28)), (0, .55, rec("metal_01", soft, .3)), (0, .6, modes([(128, 1, 20), (236, .8, 26), (420, .6, 38)], .3, seed=6)),
                              (.10, .85, ching()), (.10, .4, rec("bell_02", soft)), (.19, .70, ching(1, 2110 * 1.26)),
                              (.10, .50, V("E6")), (.10, .42, V("G#6")), (.19, .50, V("B6")), (.19, .28, V("E5")),
                              (.27, .62, coins()), (.70, .44, printer(.85)), (1.56, .85, rec("paper_04", soft, .4))), .08, .45), -12, 3),
}

if __name__ == "__main__":
    for name in sys.argv[2:] or SFX:
        make, target, gap = SFX[name]
        x = build.level(build.for_phone(make(), gap, False, .1), target, False, .1)
        path = os.path.join(OUT, name + ".mp3")
        build.save(path, x, False, 64)
        print(f"{name}\t{len(x) / SR:.2f} 秒\t最大聲的 0.1 秒 {build.loud(x, .1):.1f}\t手機聽到的 {build.loud(build.phone(x), .1):.1f}\t最高點 {20 * np.log10(np.abs(x).max()):.1f} dB\t{os.path.getsize(path) / 1024:.0f} KB")
