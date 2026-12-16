#!/usr/bin/env python3
"""Generate the Christmas-tree point cloud (seed 42, deterministic, stdlib only).

Outputs:
  src/xmas_points.h              C++ data for the firmware (flash, const).
  christmas_tree/xmas_points.js  same data for the browser preview.

Coordinates are world units * 256 (int16). Time is in 1/20 s ticks (uint8).
Geometry mirrors the original ASCII reference (christmas_tree/index.html).
"""
import math
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
M32 = 0xFFFFFFFF
TAU = 2 * math.pi

TOP, BASE, FLOOR = 8.8, -3.4, -7.6
WHORLS = 24
NEEDLE_K = 0.78       # scales needles per branch (tunes the point budget)
SNOW_P = 0.17         # snow-cap probability per needle on upper branches
GARLAND_N = 850
TRUNK_N = 300
LIGHTS_N = 170
ORNAMENTS_N = 30
STAR_Y, STAR_R, STAR_T0 = TOP + 1.3, 0.85, 190


class Rng:
    """mulberry32, same generator as the reference."""

    def __init__(self, seed):
        self.a = seed & M32

    def __call__(self):
        self.a = (self.a + 0x6D2B79F5) & M32
        a = self.a
        t = ((a ^ (a >> 15)) * (1 | a)) & M32
        t = (((t + (((t ^ (t >> 7)) * (61 | t)) & M32)) & M32) ^ t)
        return ((t ^ (t >> 14)) & M32) / 4294967296


rng = Rng(42)


def rand(a, b):
    return a + (b - a) * rng()


def pick(seq):
    return seq[int(rng() * len(seq))]


def clamp(v, a, b):
    return a if v < a else b if v > b else v


def q256(v):
    """World units -> int16 fixed point."""
    return int(round(v * 256))


def ticks(sec):
    """Seconds -> 1/20 s ticks (0..240)."""
    return int(clamp(round(sec * 20), 0, 240))


# ---- palette --------------------------------------------------------------
PALETTE = []   # (r, g, b)


def mat(hexcol, b=1.0):
    """Palette index for hexcol scaled by brightness b (deduplicated)."""
    n = int(hexcol[1:], 16)
    rgb = tuple(int(round(((n >> s) & 255) * b)) for s in (16, 8, 0))
    if rgb not in PALETTE:
        PALETTE.append(rgb)
    return PALETTE.index(rgb)


# Lights first so they form one contiguous material range.
LIGHT_MATS = [mat("#ffd36b"), mat("#ffb84d"), mat("#fff4dc")]
M_SNOW = mat("#ffffff")
M_STAR = mat("#ffe27a")
M_HILITE = mat("#fff6e0")

POINTS = []   # (x, y, z, mat, t0)


def add(x, y, z, m, t):
    POINTS.append((q256(x), q256(y), q256(z), m, ticks(t)))


# ---- tree geometry (same formulas as the reference) ------------------------
def whorl_y(u):
    return TOP - 0.3 - u * (TOP - BASE)


def whorl_len(u):
    return 0.7 + u * 4.8


def branch_point(y0, ang, length, s):
    r = length * s
    return (math.cos(ang) * r, y0 + 0.18 * length * s - 0.55 * length * s * s, math.sin(ang) * r)


def grow_time(y):
    return 2 + 4 * clamp((TOP - y) / (TOP - BASE + 2), 0, 1)


def envelope(y):
    def r(yy):
        return 0.7 + 4.8 * clamp((TOP - 0.3 - yy) / (TOP - BASE), 0, 1)
    return r(y + 0.4 * r(y))


def quant(b, levels):
    return min(levels, key=lambda v: abs(v - b))


def gen_needles():
    greens = ["#2e8b3d", "#3da34a", "#24702f"]
    for i in range(WHORLS):
        u = i / (WHORLS - 1)
        y0, length = whorl_y(u), whorl_len(u)
        nb = 5 + round(u * 6)
        n = max(1, round((10 + round(u * 22)) * NEEDLE_K))
        twist = rand(0, TAU)
        for b in range(nb):
            ang = twist + (b / nb) * TAU + rand(-0.12, 0.12)
            for _ in range(n):
                s = 0.12 + 0.88 * rng() ** 0.8
                p = branch_point(y0, ang, length, s)
                j = 0.5 * (0.3 + s)
                x, y, z = p[0] + rand(-j, j), p[1] + rand(-0.2, 0.2), p[2] + rand(-j, j)
                bright = quant(0.55 + rng() * 0.25, (0.55, 0.67, 0.8))
                add(x, y, z, mat(pick(greens), bright), grow_time(y))
                if u < 0.85 and s > 0.25 and rng() < SNOW_P:
                    sy = y + 0.1 + rng() * 0.08
                    add(x, sy, z, M_SNOW, grow_time(sy) + 0.05)


def gen_trunk():
    streak = [rng() for _ in range(14)]
    browns = ["#8a5a33", "#6e4524"]
    for _ in range(TRUNK_N):
        a = rand(0, TAU)
        y = rand(FLOOR, BASE + 0.5)
        r = 0.75 + rand(-0.05, 0.05)
        b = 0.4 + 0.5 * streak[int(a / TAU * 14) % 14] * (0.6 + rng() * 0.4)
        b = quant(b, (0.4, 0.55, 0.7, 0.85))
        add(r * math.cos(a), y, r * math.sin(a), mat(pick(browns), b),
            6 + 0.9 * (y - FLOOR) / (BASE - FLOOR))


def gen_garland(turns=7):
    gold = mat("#f2b632", 0.85)
    for k in range(GARLAND_N):
        h = k / GARLAND_N
        y = TOP - 0.5 - h * (TOP - BASE + 1.8)
        r = envelope(y) * 0.95 + 0.15
        a = h * turns * TAU
        add(r * math.cos(a) + rand(-0.05, 0.05), y + rand(-0.05, 0.05),
            r * math.sin(a) + rand(-0.05, 0.05), gold, 7 + 1.9 * h)


def gen_lights():
    for _ in range(LIGHTS_N):
        u = 0.1 + 0.9 * rng()
        p = branch_point(whorl_y(u), rand(0, TAU), whorl_len(u), rand(0.8, 1))
        m = LIGHT_MATS[2] if rng() < 0.15 else pick(LIGHT_MATS[:2])
        add(p[0], p[1] - 0.1, p[2], m, 9 + 1.95 * rng())


def gen_ornaments():
    out = []
    for k in range(ORNAMENTS_N):
        u = 0.12 + 0.85 * rng()
        c = branch_point(whorl_y(u), rand(0, TAU), whorl_len(u), rand(0.5, 0.9))
        t0 = 7 + 1.65 * rng()
        r = 0.22 + 0.15 * u
        m = mat("#e0343c" if k % 2 else "#f5c542", 0.9)
        out.append((q256(c[0] * 1.03), q256(c[1] - 0.15), q256(c[2] * 1.03), q256(r), m, ticks(t0)))
    return out


def gen_presents():
    cols = {"red": "#d63a3a", "gold": "#f5c542", "white": "#f2f2f2", "green": "#2f9e4f"}
    combos = [("red", "gold"), ("white", "red"), ("green", "red"),
              ("gold", "red"), ("red", "white"), ("green", "gold")]
    out = []
    for i, (box, rib) in enumerate(combos):
        w, d, h = rand(1, 1.8), rand(1, 1.8), rand(0.8, 1.4)
        yaw = rand(0, TAU)
        ang = i / 6 * TAU + 0.4
        dist = rand(3.2, 4.6)   # reference used 4..5.6; narrower so it fits 135 px
        cx, cy, cz = math.cos(ang) * dist, FLOOR + h / 2, math.sin(ang) * dist
        out.append((q256(cx), q256(cy), q256(cz), q256(w), q256(h), q256(d),
                    int(yaw / TAU * 256) & 255, mat(cols[box], 0.8), mat(cols[rib], 0.95),
                    ticks(11 + 0.14 * i)))
    return out


# ---- output ---------------------------------------------------------------
def rgb565(rgb):
    r, g, b = rgb
    return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)


def write_header(path, ornaments, presents):
    pal = ",".join("0x%04X" % rgb565(c) for c in PALETTE)
    rows = ",\n".join("{%d,%d,%d,%d,%d}" % p for p in POINTS)
    orn = ",\n".join("{%d,%d,%d,%d,%d,%d}" % o for o in ornaments)
    pre = ",\n".join("{%d,%d,%d,%d,%d,%d,%d,%d,%d,%d}" % o for o in presents)
    txt = f"""#pragma once
// GENERATED by tools/xmas/gen_xmas.py (seed 42) - do not edit.
// Coordinates = world units * 256. Times = 1/20 s ticks. Const data lives in flash.
#include <stdint.h>

/** One tree point. Array is sorted by t0 ascending. */
struct XmasPoint {{ int16_t x, y, z; uint8_t mat; uint8_t t0; }};
/** Ornament sphere (drawn as a filled circle). */
struct XmasOrnament {{ int16_t x, y, z, r; uint8_t mat; uint8_t t0; }};
/** Present box on the floor; yaw = 0..255 for 0..2*pi. */
struct XmasPresent {{ int16_t cx, cy, cz, w, h, d; uint8_t yaw, boxMat, ribMat, t0; }};

inline constexpr uint16_t XMAS_PALETTE[] = {{{pal}}};
inline constexpr uint8_t XMAS_MAT_COUNT = {len(PALETTE)};
inline constexpr uint8_t XMAS_MAT_LIGHT_FIRST = {LIGHT_MATS[0]}, XMAS_MAT_LIGHT_LAST = {LIGHT_MATS[-1]};
inline constexpr uint8_t XMAS_MAT_SNOW = {M_SNOW}, XMAS_MAT_STAR = {M_STAR}, XMAS_MAT_HILITE = {M_HILITE};
inline constexpr int16_t XMAS_TOP_Y = {q256(STAR_Y + STAR_R)}, XMAS_FLOOR_Y = {q256(FLOOR)};
inline constexpr int16_t XMAS_STAR_Y = {q256(STAR_Y)}, XMAS_STAR_R = {q256(STAR_R)};
inline constexpr uint8_t XMAS_STAR_T0 = {STAR_T0};
inline constexpr int16_t XMAS_RIBBON_HALF = {q256(0.14)};

inline constexpr uint16_t XMAS_COUNT = {len(POINTS)};
inline constexpr XmasPoint XMAS_POINTS[] = {{
{rows}
}};

inline constexpr uint8_t XMAS_ORNAMENT_COUNT = {len(ornaments)};
inline constexpr XmasOrnament XMAS_ORNAMENTS[] = {{
{orn}
}};

inline constexpr uint8_t XMAS_PRESENT_COUNT = {len(presents)};
inline constexpr XmasPresent XMAS_PRESENTS[] = {{
{pre}
}};
"""
    with open(path, "w") as f:
        f.write(txt)


def flat(rows):
    return ",".join(str(v) for r in rows for v in r)


def write_js(path, ornaments, presents):
    pal = ",".join('"#%02x%02x%02x"' % c for c in PALETTE)
    txt = f"""// GENERATED by tools/xmas/gen_xmas.py (seed 42) - do not edit.
// points: x,y,z (world*256), mat, t0 (1/20 s). Sorted by t0.
window.XMAS = {{
  palette: [{pal}],
  lightFirst: {LIGHT_MATS[0]}, lightLast: {LIGHT_MATS[-1]}, matSnow: {M_SNOW}, matStar: {M_STAR}, matHilite: {M_HILITE},
  topY: {q256(STAR_Y + STAR_R)}, floorY: {q256(FLOOR)}, starY: {q256(STAR_Y)}, starR: {q256(STAR_R)}, starT0: {STAR_T0},
  ribbonHalf: {q256(0.14)},
  points: Int16Array.from([{flat(POINTS)}]),
  ornaments: Int16Array.from([{flat(ornaments)}]),
  presents: Int16Array.from([{flat(presents)}]),
}};
"""
    with open(path, "w") as f:
        f.write(txt)


def main():
    for g in (gen_needles, gen_trunk, gen_garland, gen_lights):
        g()
    ornaments, presents = gen_ornaments(), gen_presents()
    POINTS.sort(key=lambda p: p[4])   # stable: keeps generation order per tick
    assert len(PALETTE) <= 64, "too many materials"
    write_header(os.path.join(ROOT, "src", "xmas_points.h"), ornaments, presents)
    write_js(os.path.join(ROOT, "christmas_tree", "xmas_points.js"), ornaments, presents)
    print("points=%d materials=%d bytes=%d" % (len(POINTS), len(PALETTE), len(POINTS) * 8))


if __name__ == "__main__":
    main()
