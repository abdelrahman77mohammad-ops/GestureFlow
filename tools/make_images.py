"""Draws the sample X-ray and CT pictures. They are computer drawings, not pictures of real patients."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'images')
rng = np.random.default_rng(251)


def blur(a, r):
    """Gaussian blur along both directions."""
    if not r:
        return a
    n = int(3 * r) + 1
    k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * r * r))
    k /= k.sum()
    a = a.astype(np.float32)
    for axis in (0, 1):
        m = a.shape[axis] + 2 * n
        p = np.pad(a, [(n, n) if q == axis else (0, 0) for q in (0, 1)], mode='edge')
        f = np.fft.rfft(p, m * 2, axis) * np.fft.rfft(k, m * 2).reshape((-1, 1) if axis == 0 else (1, -1))
        a = np.take(np.fft.irfft(f, m * 2, axis), range(2 * n, 2 * n + a.shape[axis]), axis).astype(np.float32)
    return a


def poly(size, pts, r=0):
    w, h = size
    im = Image.new('L', size, 0)
    ImageDraw.Draw(im).polygon([(x * w, y * h) for x, y in pts], fill=255)
    return blur(np.asarray(im).astype(np.float32) / 255, r)


def ell(size, cx, cy, rx, ry, rot=0, r=0):
    w, h = size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = x - cx * w, y - cy * h
    t = np.deg2rad(rot)
    u, v = x * np.cos(t) + y * np.sin(t), -x * np.sin(t) + y * np.cos(t)
    return blur(((u / (rx * w)) ** 2 + (v / (ry * h)) ** 2 <= 1).astype(np.float32), r)


def line(size, pts, width, r=0):
    w, h = size
    im = Image.new('L', size, 0)
    q = [(x * w, y * h) for x, y in pts]
    ImageDraw.Draw(im).line(q, fill=255, width=int(width), joint='curve')
    return blur(np.asarray(im).astype(np.float32) / 255, r)


def noise(size, r, amount):
    n = blur(rng.normal(0, 1, (size[1], size[0])).astype(np.float32), r)
    return n / n.std() * amount


def smooth(pts, n=12):
    """Catmull-Rom curve through the points."""
    p = [pts[0], *pts, pts[-1]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = (np.array(p[i + k]) for k in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)))
    return [*out, pts[-1]]


def closed(pts, n=12):
    q = smooth([pts[-1], *pts, pts[0], pts[1]], n)
    return q[n:-n]


def save(a, name, gamma=1.0, mark=None):
    a = np.clip(a, 0, 1) ** gamma
    im = Image.fromarray((a * 255).astype(np.uint8))
    if mark:
        ImageDraw.Draw(im).text(mark[1], mark[0], fill=225, font_size=44)
    im.save(os.path.join(OUT, name), quality=90)


def tree(a, size, x, y, ang, length, width, depth, strength):
    """Lung vessels: a branching line that becomes thinner."""
    if depth == 0 or length < 0.012:
        return
    x2, y2 = x + np.cos(ang) * length, y + np.sin(ang) * length
    a += line(size, [(x, y), ((x + x2) / 2 + rng.normal(0, .004), (y + y2) / 2 + rng.normal(0, .004)), (x2, y2)], max(1, width), 1.6) * strength
    for s in (-1, 1):
        tree(a, size, x2, y2, ang + s * rng.uniform(.2, .62), length * rng.uniform(.68, .88), width * .7, depth - 1, strength * .86)


def chest(name, nodule):
    global rng
    rng = np.random.default_rng(7)
    S = (1100, 1200)
    body = poly(S, closed([(.36, .03), (.40, .10), (.22, .15), (.06, .22), (.05, .45), (.09, .75), (.08, 1.05), (.92, 1.05), (.91, .75), (.95, .45), (.94, .22), (.78, .15), (.60, .10), (.64, .03)]), 14)
    a = body * .52
    L = closed([(.40, .16), (.31, .19), (.215, .33), (.165, .52), (.145, .70), (.17, .775), (.27, .725), (.385, .735), (.425, .70), (.43, .50), (.435, .30)])
    R = closed([(.60, .16), (.69, .19), (.785, .33), (.835, .52), (.858, .715), (.825, .80), (.75, .765), (.675, .755), (.655, .66), (.60, .52), (.565, .40), (.565, .28)])
    lungs = np.maximum(poly(S, L, 9), poly(S, R, 9))
    a -= lungs * .37
    ves = np.zeros_like(a)
    for cx, sgn in ((.405, -1), (.60, 1)):
        for k, ang in enumerate(np.linspace(-1.25, 1.3, 8)):
            tree(ves, S, cx, .43 + k * .012, np.pi - ang if sgn < 0 else ang, .085, 8, 5, .10)
    a += ves * lungs
    a += (ell(S, .405, .445, .035, .075, 12, 16) + ell(S, .60, .42, .033, .07, -14, 16)) * .13          # lung roots
    a += poly(S, closed([(.455, .20), (.55, .20), (.575, .28), (.60, .36), (.62, .47), (.685, .60), (.70, .70), (.63, .765), (.47, .755), (.405, .70), (.41, .58), (.445, .45)]), 12) * .24   # heart
    a += line(S, [(.5, 0), (.5, 1)], 78, 9) * .10
    for i in range(17):                                                                                 # spine
        y = .04 + i * .056
        a += poly(S, [(.463, y), (.537, y), (.533, y + .041), (.467, y + .041)], 4) * .05
    a -= line(S, smooth([(.5, .02), (.5, .2), (.503, .33)]), 34, 8) * .12                                # airway
    for i in range(10):                                                                                 # ribs: back part and front part
        y, w = .145 + i * .062, min(.345, .175 + i * .032)
        for s in (-1, 1):
            back = smooth([(.5 + s * .035, y), (.5 + s * w * .55, y - .012 + i * .002), (.5 + s * w * .92, y + .045), (.5 + s * w * 1.03, y + .115)])
            a += (line(S, back, 25, 3) * .055 + (line(S, back, 27, 1.5) - line(S, back, 21, 1.5)) * .06) * body
            if i < 7:
                front = smooth([(.5 + s * w * 1.03, y + .115), (.5 + s * w * .86, y + .175), (.5 + s * w * .5, y + .20)])
                a += line(S, front, 24, 4) * .045 * body
    for s in (-1, 1):
        c = smooth([(.5 + s * .045, .185), (.5 + s * .15, .155), (.5 + s * .27, .135), (.5 + s * .385, .105)])
        a += line(S, c, 32, 3) * .10 + (line(S, c, 34, 1.5) - line(S, c, 26, 1.5)) * .08                 # collar bones
        a += poly(S, closed([(.5 + s * .30, .18), (.5 + s * .41, .16), (.5 + s * .42, .27), (.5 + s * .365, .43), (.5 + s * .33, .30)]), 7) * .07  # shoulder blades
        a += ell(S, .5 + s * .435, .165, .045, .045, 0, 5) * .12
    a += poly(S, closed([(.09, .80), (.18, .765), (.28, .725), (.40, .74), (.5, .80), (.66, .775), (.77, .765), (.90, .81), (.92, 1.1), (.08, 1.1)]), 8) * .13                           # below the diaphragm
    a -= ell(S, .70, .835, .045, .022, 0, 8) * .14
    if nodule:
        a += ell(S, .292, .335, .030, .026, 20, 5) * .20 + ell(S, .288, .338, .016, .014, 0, 5) * .06
    a += noise(S, 5, .008) + noise(S, 1.1, .011)
    save(a, name, 1.05, ('L', (1010, 60)))


def ct_chest():
    S = (1000, 1000)
    body = ell(S, .5, .52, .455, .335, 0, 3)
    a = body * .30
    inner = ell(S, .5, .51, .415, .29, 0, 3)
    a += inner * .18
    lung = np.maximum(poly(S, closed([(.43, .30), (.30, .27), (.16, .36), (.115, .52), (.15, .68), (.27, .765), (.39, .73), (.425, .62), (.40, .50), (.44, .40)]), 3),
                      poly(S, closed([(.55, .29), (.70, .27), (.84, .36), (.885, .52), (.85, .68), (.73, .765), (.60, .735), (.585, .66), (.69, .56), (.665, .43), (.57, .36)]), 3))
    a = a * (1 - lung) + lung * .055
    v = np.zeros_like(a)
    for x, ang in ((.40, np.pi), (.62, 0)):
        for k in np.linspace(-1.2, 1.2, 8):
            tree(v, S, x, .50, ang + k, .075, 8, 5, .42)
    a += v * lung * 1.1
    a = np.where(ell(S, .55, .455, .145, .115, 25, 0) > .5, .56, a)                                       # heart
    a = blur(a, 1.5)
    for x, y, r, c in ((.50, .395, .045, .66), (.585, .37, .038, .64), (.565, .645, .034, .66), (.455, .42, .022, .62)):
        m = ell(S, x, y, r, r, 0, 1.5)
        a = a * (1 - m) + c * m
    for x in (.475, .53):
        a = a * (1 - ell(S, x, .545, .014, .017, 0, 1)) + .03 * ell(S, x, .545, .014, .017, 0, 1)
    ring = ell(S, .5, .51, .425, .30, 0, 1.5) - ell(S, .5, .51, .405, .28, 0, 1.5)
    y, x = np.mgrid[0:1000, 0:1000]
    th = np.arctan2((y - 510) / .70, x - 500)
    a += ring * (np.sin(th * 11 + .6) > -.25) * .50
    spine = poly(S, closed([(.455, .695), (.50, .675), (.545, .695), (.55, .745), (.50, .765), (.45, .745)]), 2)
    a = np.maximum(a, spine * .86)
    for pts in ([(.45, .775), (.36, .79)], [(.55, .775), (.64, .79)], [(.5, .78), (.5, .85)]):
        a = np.maximum(a, line(S, pts, 20, 2.5) * .84)
    a = a * (1 - ell(S, .5, .772, .018, .014, 0, 1.5)) + .4 * ell(S, .5, .772, .018, .014, 0, 1.5)
    a = np.maximum(a, ell(S, .5, .225, .05, .016, 0, 2) * .8)
    m = ell(S, .255, .42, .030, .027, 15, 2)
    a = a * (1 - m) + .50 * m                                                                             # nodule
    save(a + noise(S, 1.2, .016) * (body + .1), 'ct-chest.jpg', 1, ('L', (930, 60)))


def ct_head(name, low):
    S = (1000, 1000)
    a = np.zeros((1000, 1000), np.float32)
    skin, skull, brain = ell(S, .5, .5, .362, .442, 0, 2), ell(S, .5, .5, .345, .425, 0, 1.5), ell(S, .5, .5, .315, .392, 0, 1.5)
    a += skin * .30
    a = a * (1 - skull) + .97 * skull
    a = a * (1 - brain) + .44 * brain
    folds = np.abs(noise(S, 13, 1))
    edge = brain - ell(S, .5, .5, .262, .338, 0, 30)
    a -= np.clip(.45 - folds, 0, .45) * edge * .42
    a += blur(np.clip(.4 - folds, 0, .4), 2) * brain * .05
    a -= (ell(S, .40, .5, .10, .25, 8, 22) + ell(S, .60, .5, .10, .25, -8, 22)) * .045                    # white matter
    a -= line(S, [(.5, .115), (.5, .30)], 5, 2) * .20 + line(S, [(.5, .70), (.5, .885)], 5, 2) * .20
    if low:
        for s in (-1, 1):
            a -= poly(S, closed([(.5 + s * .02, .47), (.5 + s * .13, .41), (.5 + s * .10, .46), (.5 + s * .03, .50)]), 4) * .28
        a -= poly(S, closed([(.5, .60), (.535, .63), (.5, .66), (.465, .63)]), 4) * .30
        a += (ell(S, .33, .64, .085, .03, 30, 8) + ell(S, .67, .64, .085, .03, -30, 8)) * .45             # skull base
    else:
        for s in (-1, 1):
            a -= poly(S, closed([(.5 + s * .012, .37), (.5 + s * .075, .33), (.5 + s * .07, .38), (.5 + s * .035, .47), (.5 + s * .012, .48)]), 4) * .30
            a -= poly(S, closed([(.5 + s * .04, .56), (.5 + s * .09, .60), (.5 + s * .12, .69), (.5 + s * .085, .68), (.5 + s * .05, .61)]), 4) * .28
        a -= ell(S, .5, .525, .008, .035, 0, 3) * .28
        a = np.maximum(a, ell(S, .5, .575, .009, .009, 0, 1.5) * .95)
        edema = ell(S, .655, .335, .098, .088, 30, 20)
        a -= edema * .12
        m = ell(S, .70, .30, .055, .062, 35, 3)
        a = a * (1 - m) + .66 * m                                                                         # the tumour
    save(a + noise(S, 1.3, .013) * skull, name, 1, ('L', (900, 60)))


def leg(name, fracture):
    S = (800, 1200)
    a = poly(S, closed([(.20, -.05), (.17, .25), (.22, .55), (.31, .85), (.30, 1.05), (.72, 1.05), (.70, .85), (.80, .55), (.84, .25), (.80, -.05)]), 12) * .24
    a += poly(S, closed([(.30, .0), (.27, .3), (.34, .6), (.40, .85), (.62, .85), (.69, .6), (.73, .3), (.70, 0)]), 30) * .10

    def bone(top, bot, w, ends):
        n = 220
        t = np.linspace(0, 1, n)
        cx = top[0] + (bot[0] - top[0]) * t + .008 * np.sin(t * np.pi)
        cy = top[1] + (bot[1] - top[1]) * t
        ww = w * (1 + ends * (np.exp(-t / .07) + np.exp(-(1 - t) / .06)))
        o = poly(S, [*zip(cx - ww, cy), *zip((cx + ww)[::-1], cy[::-1])], 2)
        i = poly(S, [*zip(cx - ww * .52, cy), *zip((cx + ww * .52)[::-1], cy[::-1])], 4)
        return o * .50 - i * .20

    tib, fib = bone((.46, .12), (.50, .92), .062, 1.25), bone((.70, .17), (.655, .95), .026, .7)
    if fracture:
        y, x = np.mgrid[0:1200, 0:800]
        cut = y > 690 - (x - 380) * .55 + 7 * np.sin(x / 9)
        low = np.roll(np.roll(tib, 24, 1), 10, 0)
        tib = np.where(cut, low, tib)
        gap = np.abs(y - (694 - (x - 380) * .55 + 7 * np.sin(x / 9))) < 7
        tib = tib * (1 - blur(gap.astype(np.float32), 2.0) * .95)
    a += tib + fib
    for s in (-1, 1):                                                                                     # end of the thigh bone
        a += ell(S, .46 + s * .085, .035, .105, .065, 0, 4) * .42
    a += ell(S, .46, -.02, .13, .06, 0, 6) * .12
    a += poly(S, closed([(.39, .945), (.62, .945), (.66, 1.05), (.36, 1.05)]), 4) * .40                   # ankle
    a += noise(S, 5, .010) + noise(S, 1.1, .012)
    save(a, name, 1, ('L' if not fracture else 'R', (710, 50)))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    chest('chest-nodule.jpg', True)
    chest('chest-normal.jpg', False)
    ct_chest()
    ct_head('ct-head.jpg', False)
    ct_head('ct-head-low.jpg', True)
    leg('leg-fracture.jpg', True)
    leg('leg-normal.jpg', False)
    s = 256                                                                                                # app icon
    ic = Image.new('RGBA', (s * 4, s * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(ic)
    d.rounded_rectangle((0, 0, s * 4, s * 4), 210, fill='#101314')
    d.arc((150, 150, 874, 874), -90, 190, fill='#12a594', width=74)
    for x, top, bot in ((372, 430, 640), (462, 350, 640), (552, 350, 640), (642, 400, 640)):
        d.line((x, top, x, bot), fill='white', width=58)
        d.ellipse((x - 29, top - 29, x + 29, top + 29), fill='white')
    d.rounded_rectangle((343, 540, 671, 742), 70, fill='white')
    ic = ic.resize((s, s), Image.LANCZOS)
    ic.save(os.path.join(OUT, 'icon-256.png'))
    ic.save(os.path.join(OUT, 'icon.ico'), sizes=[(16, 16), (32, 32), (48, 48), (256, 256)])
