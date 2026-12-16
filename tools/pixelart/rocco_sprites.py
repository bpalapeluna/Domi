#!/usr/bin/env python3
"""Rocco sprite generator: hand-authored 32x32 pixel art for a black curly puppy.

Every pixel is placed by hand as characters in grids (see ART section).  Frames
are built from shared layers (head, body, bowl...) plus small patches so the
silhouette stays stable between frames.  Running the script writes the PNG
sheets, GIFs, HTML preview and the C header used by the firmware.

Usage: python3 tools/pixelart/rocco_sprites.py
"""
import base64
import io
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "rocco"
HEADER = ROOT / "src" / "rocco_sprites.h"
W = H = 32
CREAM_RGB = (0xF5, 0xE6, 0xC8)

# ---------------------------------------------------------------- PALETTE
# char -> (index, hex).  Index 0 is transparent.
PALETTE_DEF = [
    (".", "#000000"),  # 0 transparent
    ("K", "#0b0b12"),  # 1 outline
    ("D", "#1c1c26"),  # 2 fur dark
    ("M", "#2e2e3e"),  # 3 fur mid
    ("H", "#4a4a62"),  # 4 fur highlight (curl strokes)
    ("R", "#6a6a88"),  # 5 fur rim light
    ("W", "#ffffff"),  # 6 eye specular
    ("N", "#4b4b55"),  # 7 nose
    ("T", "#ff6f91"),  # 8 tongue
    ("t", "#c94a6c"),  # 9 tongue dark
    ("B", "#5b7fc7"),  # 10 bowl
    ("L", "#ff3b5c"),  # 11 heart
    ("Q", "#7ec8ff"),  # 12 z / tear
    ("F", "#b0703a"),  # 13 food
    ("G", "#8fd16a"),  # 14 sick green
    ("C", "#f5e6c8"),  # 15 cream
]
CHAR_IDX = {c: i for i, (c, _) in enumerate(PALETTE_DEF)}
PAL_RGB = [tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) for _, h in PALETTE_DEF]

# ---------------------------------------------------------------- GRID TOOLS
def blank(w=W, h=H):
    """Empty transparent grid."""
    return ["." * w for _ in range(h)]


def patch(grid, x, y, rows):
    """Return a copy of grid with `rows` stamped at (x, y).

    '.' in the patch keeps the underlying pixel; '~' erases it.
    """
    out = [list(r) for r in grid]
    for dy, row in enumerate(rows):
        for dx, ch in enumerate(row):
            if ch == ".":
                continue
            out[y + dy][x + dx] = "." if ch == "~" else ch
    return ["".join(r) for r in out]


def compose(*layers):
    """Stack (grid, x, y) layers on a 32x32 canvas; later layers draw on top."""
    canvas = blank()
    for grid, x, y in layers:
        canvas = patch(canvas, x, y, grid)
    return canvas


def shift_cols(grid, cols, y0, y1, dy):
    """Move the pixels of columns `cols` in rows [y0, y1) down by dy (ear flop).

    The vacated row(s) at the top repeat the first row of the block, so the ear
    stretches instead of tearing away from the head.
    """
    out = [list(r) for r in grid]
    for c in cols:
        col = [grid[y][c] for y in range(y0, y1)]
        moved = [col[0]] * dy + col[: len(col) - dy] if dy > 0 else col
        for i, y in enumerate(range(y0, y1)):
            out[y][c] = moved[i]
    return ["".join(r) for r in out]


# ================================================================ ART
# Legend: . clear  K outline  D fur dark  M fur mid  H curl highlight  R rim light
#         W eye spark  N nose  T/t tongue  B bowl  L heart  Q z/tear  F food  G sick  C cream

#            00000000001111111111222222
#            01234567890123456789012345
HEAD_FUR = [  # 28x25 round head: scalloped crown, long ear lobes outside the face, calm face
    ".......KKK..KKKK..KKK.......",  # 0
    ".....KKRDDKKDDDDKKDDDKK.....",  # 1
    "...KKHHDDDDDDDHHDDDDDDDKK...",  # 2
    "..KRDHMDDHHDDDHMDDMMDDDDDK..",  # 3
    "...KRHHDDHMDDDHHDDMMDDDDK...",  # 4
    "..KRDDDDDHHDHHDDDDMMDMMDDK..",  # 5
    ".KRDDDDHHDDDHDDDMMDDDMMDDDK.",  # 6
    ".KRDDDDHDDDDDDDDMDDDDMMDDDK.",  # 7
    "KRMMMDKDHHDDDDDDDDHHDKDMMMMK",  # 8
    "KRHHMDKDDDDDDDDDDDDDDKDDDMMK",  # 9
    ".KHMMDKDDDDDDDDDDDDDDKDDMMMK",  # 10
    "KRHHMDKDDDDDDDDDDDDDDKDDDMK.",  # 11
    "KRMMMDKDDDDHHHHMMDDDDKDMMMMK",  # 12
    ".KMHHDKHHDHMRNNNMMDMMKDDMMMK",  # 13
    "KMMHMDKHDDMMMNNMMMDMDKDMMMK.",  # 14
    "KMMHHDKDDDDMKMMKMDDDDKDDMMMK",  # 15
    ".KMMMDKDDDDDMKKMDDDDDKDMMMK.",  # 16
    ".KMMHHMKDDDDDDDDDDDDKMDDMMK.",  # 17
    "..KMHMMMKDDDDDDDDDDKMMDMMK..",  # 18
    "..KMMHHMKKKKKKKKKKKKMDDMMK..",  # 19
    "...KMHMMK..........KMDMMK...",  # 20
    "....KKKKK..........KKKKK....",  # 21
    "............................",  # 22
    "............................",  # 23
    "............................",  # 24
    "............................",  # 25
]

BODY_SIT = [  # y20..y31: chest tuft, two front legs with toes, left haunch bump
    "................................",  # 20
    "................................",  # 21
    "..........KRHHMMMMMMMK..........",  # 22
    "..........KRHMMMMMMMMK..........",  # 23
    "..........KRHHMMMMMMMK..........",  # 24
    "........KRDMMMMMMMMMMDDK........",  # 25
    ".......KRDMHHMMDDMMMMMDDK.......",  # 26
    ".....KHHDKMHMMMKKMMMMMKDDK......",  # 27
    ".....KHDDKMMMMMKKMMMMMKDDK......",  # 28
    ".....KDDDMMMKMMKKMMKMMMDDK......",  # 29
    "......KKKKKKKKKKKKKKKKKKK.......",  # 30
    "................................",  # 31
]

SLEEP_MOUND = [  # curled body, y12..y30
    "................................",  # 0
    "................................",  # 1
    "................................",  # 2
    "................................",  # 3
    "................................",  # 4
    "................................",  # 5
    "................................",  # 6
    "................................",  # 7
    "................................",  # 8
    "................................",  # 9
    "................................",  # 10
    "................................",  # 11
    "...........KKKKKKKKKK...........",  # 12
    "........KKKDDDHHDDHHDKKK........",  # 13
    "......KKHHDDDDHMDDHDDMMDKK......",  # 14
    "....KKDDHMDDDDHHDDDDDMMDDDKK....",  # 15
    "...KRHDDHHDDDDDDDDDDDMMDDDDDK...",  # 16
    "..KRHMDDDDDHHDDDDMMDDDDDDDDDDK..",  # 17
    "..KRHHDDDDDHMDDDDMDDDDDDMMDDK...",  # 18
    "...KHDDDDDDHHDDDDDDDDDDDMMDDDK..",  # 19
    "..KHDDDHHDDDDDDDDDDDDDDDMMDDDK..",  # 20
    "..KHDDDHMDDDDDDDDDDDDDDDDDDDK...",  # 21
    "...KHDDHHDDDDDDDDDDDDDMMDDDDDK..",  # 22
    "..KHDDDDDDDDDDDDDDDDDDMMDDMMDK..",  # 23
    "..KHHDDDDDDDDDDDDDDDDDMMDDMDK...",  # 24
    "...KMDDDDDDDDDDDDDDDDDDDDDDDDK..",  # 25
    "..KHHDDDDDDDDDDDDDDDDDDDDDDDDK..",  # 26
    "..KDDDDDDDDDDDDDDDDDDDDDDDDDK...",  # 27
    "...KDDDDDDDDDDDDDDDDDDDDDDDDDK..",  # 28
    "...KDDDDDDDDDDDDDDDDDDDDDDDDK...",  # 29
    "....KKKKKKKKKKKKKKKKKKKKKKKK....",  # 30
    "................................",  # 31
]

SLEEP_HEAD = [  # 16x12 head resting on its paws, eyes closed
    "....KKK..KKK....",
    "..KKRDDKKDDDKK..",
    ".KRHHDDDHHDDDDK.",
    "KRDHMDDDHDDMMDDK",
    "KRMMMMMDDMMMMMDK",
    "KRMKMKMDDMKMKMDK",
    "KRMMKMMMMMMKMMDK",
    ".KDDDMRNNNMDDDK.",
    ".KDDDMMNNMMDDDK.",
    "..KDDMMKKMMDDK..",
    "...KKDDDDDDKK...",
    ".....KKKKKK.....",
]

TORSO = [  # walk body (curly oval), side view
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    ".........KKKKKKKK...............",
    "......KKKRHHDDDDDKKK............",
    "....KKRDDDHMDDDDDDDMKK..........",
    "...KRHHDDDHHDDDDDDDMDKK.........",
    "..KRDHMDDDDDDHHDDDDDDDK.........",
    "...KRHHDDDDDDHMDDDDDDDK.........",
    "..KRDDDDDDDDDHHDDDDDDDK.........",
    "..KRDDDDHHDDDDDDMMDDDDK.........",
    "...KDDDDHMDDDDDDMMDDDDK.........",
    "..KDHHDDHHDDDDDDMMDDDDK.........",
    "..KDHMDDDDDMMDDDDDDDDDK.........",
    "...KHHDMMDDMMDDDDDDDDDK.........",
    "....KKKKKKKKKKKKKKKKKK..........",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
    "................................",
]

SIDE_HEAD = [  # 16x13 round profile head, short muzzle and nose point right
    "...KKKKKK.......",
    "..KKRDDHHDKK....",
    ".KRHHDDHHHDDK...",
    "KRDHMDDDHMDDDK..",
    "KRDHHDDDHHDDDK..",
    "KDHHDDDDDDDDDDK.",
    "KDHDDDDDDDDHHHRN",
    "KDDDDDDDDDDMMMNN",
    ".KDDDDDDDDDKKKKK",
    ".KDDDDDDDDDDDK..",
    "..KDDDDDDDDDK...",
    "...KKDDDDDKK....",
    ".....KKKKK......",
]

# ---- face patches (head coordinates; '.' keeps the pixel underneath)
EYE_OPEN = ["WK", "KK", "KK"]
EYE_BLINK = ["DD", "KK", "DD"]
EYE_DOWN = ["KK", "KK", "WK"]  # glint low: looking down
EYE_SICK = ["MM", "KK", "DD"]  # heavy lids, no glint
EYE_HAPPY = ["MMMMM", "MMKMM", "MKMKM", "MMMMM"]  # ^ arc on a lighter lid (5 wide, at x-2, y-1)
BROW_SAD_L = ["..H", "HHD"]  # slanted worried brows (inner end raised)
BROW_SAD_R = ["H..", "DHH"]
MOUTH_CLOSED = ["K..K", ".KK."]
MOUTH_SAD = ["MKKM", "KMMK"]
MOUTH_SICK = ["KMKM", "MKMK"]
MOUTH_OPEN = ["KKKKKK", "KttttK", ".KTTK.", "..TT..", "..Tt.."]  # tongue out (at x=11)
MOUTH_CHEW_A = ["KKKK", "KttK", ".KK."]
MOUTH_CHEW_B = ["KKKK", "MMMM"]
LICK_R = ["TT", "tT"]  # tongue at the right corner (at 15,16)
LICK_L = ["TT", "Tt"]  # and the left corner (at 11,16)
TEAR = ["Q", "Q", "Q"]
CHEEK_G_L = ["GG", ".G"]
CHEEK_G_R = ["GG", "G."]
EYE_L, EYE_R = 8, 18  # x of the two eyes in the head grid


def face(eyes=EYE_OPEN, mouth=None, mouth_at=(12, 15), eye_at=(0, 9)):
    """Head with eye patch on both eyes (offset eye_at[0] from EYE_L/EYE_R) and optional mouth patch."""
    h = patch(HEAD_FUR, EYE_L + eye_at[0], eye_at[1], eyes)
    h = patch(h, EYE_R + eye_at[0], eye_at[1], eyes)
    return patch(h, mouth_at[0], mouth_at[1], mouth) if mouth else h


def with_tear(h):
    return patch(h, 8, 12, TEAR)


def with_cheeks(h):
    return patch(patch(h, 8, 13, CHEEK_G_L), 18, 13, CHEEK_G_R)


# ---- small props and shared layers
HEART = [".L.L.", "LLLLL", "LLLLL", ".LLL.", "..L.."]
SWIRL_A = [".GGG.", "G...G", "G.G.G", "G.GG.", ".G..."]
SWIRL_B = [".GGG.", "G...G", "G.G.G", ".GG.G", "...G."]
Z_SMALL = ["QQQ", "..Q", ".Q.", "QQQ"]
Z_BIG = ["QQQQ", "...Q", "..Q.", ".Q..", "QQQQ"]
TAIL = [".KKK.", "KRHHK", "KHMDK", "KRDDK", ".KKK."]  # poodle pom (front view)
TAIL_UP = [  # walk: upright pom on a stalk that lands on the rump
    ".KKK.",
    "KRHHK",
    "KHMDK",
    "KRDDK",
    ".KDDK",
    "..KDK",
    "..KDK",
    "..KDK",
]
TAIL_CURL = [  # sleep: tail wrapped around the front, tip near the paws
    "........KKK",
    ".......KRHK",
    "......KRHDK",
    ".....KRHDDK",
    "..KKKRHDDK.",
    ".KRHHDDDK..",
    "KRHDDDKK...",
    "KDDDKK.....",
    "KKKK.......",
]
PAW = ["KRHDK", "KDDDK", "KKKKK"]
SLEEP_EAR = [  # floppy ear draped beside the sleeping head (left; mirrored for right)
    ".KKK.",
    "KRHDK",
    "KHMDK",
    ".KRDK",
    "KHDMK",
    "KRDDK",
    ".KDMK",
    ".KDDK",
    ".KKK.",
]
EAR_SIDE = [  # 7x13 long floppy ear over the profile head, reaching below the jaw
    ".KKKKK.",
    "KRHHMDK",
    "KHMDDMK",
    ".KRDMDK",
    "KHMMDDK",
    "KRDMHMK",
    ".KHDMDK",
    "KRMDDMK",
    ".KHDMDK",
    "..KMDDK",
    "..KDMDK",
    "..KKDDK",
    "...KKK.",
]
LEG = [  # 6x10 fluffy leg + paw with toe separation (far legs are darkened)
    "KRHDK.",
    "KHDDK.",
    "KDMDK.",
    "KRDDK.",
    "KHDMK.",
    "KDDDK.",
    "KRDDDK",
    "KHDDDK",
    "KRDKDK",
    "KKKKKK",
]
BOWL = [  # 20 wide
    "KKKKKKKKKKKKKKKKKKKK",
    "KBBBBBBBBBBBBBBBBBBK",
    ".KBBBBBBBBBBBBBBBBK.",
    "..KBBBBBBBBBBBBBBK..",
    "...KKKKKKKKKKKKKK...",
]
BOWL_EMPTY_TOP = "KDDDDDDDDDDDDDDDDDDK"
FOOD_FULL = [
    "......FFFFFFFF......",
    "....FFFFFFFFFFFF....",
    "KFFFFFFFFFFFFFFFFFFK",
]
FOOD_LESS = [
    "....................",
    ".......FFFFFF.......",
    "KFFFFFFFFFFFFFFFFFFK",
]
SLEEP_EYES = None  # eyes are already drawn in SLEEP_HEAD


def bowl():
    """Empty bowl (5 rows): the rim row shows the dark inside."""
    return [BOWL_EMPTY_TOP] + BOWL[1:]


def bowl_with_food(food):
    """Bowl topped with a food mound; `food` is 3 rows (2 above the rim + the rim row)."""
    return food + BOWL[1:]


def sit_body():
    """Front-facing sitting body: chest tuft, two front legs, haunch bump."""
    return blank()[:20] + BODY_SIT


def front(head, hy, ear_dy=0, extra=(), body_dy=0, tail=None):
    """Front-view frame: tail behind, body, head (outer ear columns shifted by ear_dy), extras on top."""
    h = head
    if ear_dy:
        h = shift_cols(h, list(range(0, 6)) + list(range(22, 28)), 8, 25, ear_dy)
    layers = [(TAIL, *tail)] if tail else []
    layers += [(sit_body(), 0, body_dy), (h, 2, hy)]
    return compose(*layers, *extra)


def lift_top(grid, y0, y1):
    """Breathing: stretch rows y0..y1 one pixel upwards (row y1 repeats)."""
    out = list(grid)
    for y in range(y0 - 1, y1):
        out[y] = grid[y + 1]
    return out


def sleep_frame(lift, *extra):
    """Curled donut: back mound, head on its paws at the left, draped ears, tail wrapped round the front."""
    mound = lift_top(SLEEP_MOUND, 12, 17) if lift else SLEEP_MOUND
    mirrored = [r[::-1] for r in SLEEP_EAR]
    return compose((mound, 0, 0), (SLEEP_HEAD, 4, 17), (SLEEP_EAR, 1, 19), (mirrored, 18, 19),
                   (TAIL_CURL, 19, 21), (PAW, 6, 28), (PAW, 13, 28), *extra)


def far_leg():
    """Darker copy of the leg for the limbs on the far side of the body."""
    return [r.translate(str.maketrans("RH", "MM")) for r in LEG]


def walk_frame(dx_a, lift_a, dx_b, lift_b, dy, ear_dy, tail_dy):
    """Side view walk. Phase A = near-front + far-back legs, phase B = the other pair."""
    ya, yb = 21 - 2 * lift_a, 21 - 2 * lift_b
    head = patch(SIDE_HEAD, 8, 3, ["WK", "KK", "KK"])
    return compose(
        (far_leg(), 7 + dx_a, ya), (far_leg(), 18 + dx_b, yb),
        (LEG, 4 + dx_b, yb), (LEG, 15 + dx_a, ya),
        (TORSO, 0, dy), (TAIL_UP, 1, 7 + dy + tail_dy),
        (head, 15, 5 + dy), (EAR_SIDE, 16, 8 + dy + ear_dy),
    )


def build_frames():
    """All states: name -> (fps, [frames])."""
    tail = (26, 25)
    idle = [
        front(face(), 4, tail=tail),
        front(face(), 3, ear_dy=1, tail=tail),
        front(face(EYE_BLINK), 3, tail=tail),
        front(face(), 4, tail=tail),
    ]
    happy_face = face(EYE_HAPPY, MOUTH_OPEN, (11, 15), eye_at=(-2, 8))
    happy = [
        front(happy_face, 4, tail=(26, 24)),
        front(happy_face, 2, ear_dy=1, body_dy=-1, tail=(27, 22), extra=[(HEART, 27, 1)]),
        front(happy_face, 4, tail=(26, 24), extra=[(HEART, 27, 0)]),
        front(happy_face, 2, ear_dy=1, body_dy=-1, tail=(27, 22)),
    ]
    sad_face = patch(patch(face(EYE_OPEN, MOUTH_SAD), 7, 7, BROW_SAD_L), 18, 7, BROW_SAD_R)
    sad = [front(sad_face, 5, ear_dy=3), front(with_tear(sad_face), 5, ear_dy=3)]
    sick_face = with_cheeks(face(EYE_SICK, MOUTH_SICK))
    sick = [
        front(sick_face, 5, ear_dy=2, extra=[(SWIRL_A, 14, 0)]),
        front(sick_face, 5, ear_dy=2, extra=[(SWIRL_B, 14, 0)]),
    ]
    chew_a = face(EYE_BLINK, MOUTH_CHEW_A)
    chew_b = face(EYE_BLINK, MOUTH_CHEW_B)
    eat = [
        front(chew_a, 6, extra=[(bowl_with_food(FOOD_FULL), 6, 24)]),
        front(chew_b, 7, extra=[(bowl_with_food(FOOD_FULL), 6, 24)]),
        front(chew_a, 6, extra=[(bowl_with_food(FOOD_LESS), 6, 24)]),
        front(chew_b, 7, extra=[(bowl_with_food(FOOD_LESS), 6, 24)]),
    ]
    hungry = [
        front(patch(face(EYE_DOWN), 15, 16, LICK_R), 4, tail=tail, extra=[(bowl(), 6, 26)]),
        front(patch(face(EYE_DOWN), 11, 16, LICK_L), 4, tail=tail, extra=[(bowl(), 6, 26)]),
    ]
    sleep = [
        sleep_frame(False, (Z_SMALL, 21, 9)),
        sleep_frame(False, (Z_SMALL, 22, 7)),
        sleep_frame(True, (Z_SMALL, 23, 5), (Z_BIG, 27, 3)),
        sleep_frame(True, (Z_SMALL, 24, 3), (Z_BIG, 27, 1)),
    ]
    walk = [  # contact, passing (body up 1px), contact (legs swapped), passing
        walk_frame(2, 0, -2, 0, 0, 0, 0),
        walk_frame(0, 0, 0, 1, -1, 1, -1),
        walk_frame(-2, 0, 2, 0, 0, 0, 0),
        walk_frame(0, 1, 0, 0, -1, 1, 1),
    ]
    return {
        "idle": (4, idle), "happy": (8, happy), "eat": (6, eat), "sleep": (2, sleep),
        "sad": (2, sad), "sick": (2, sick), "walk": (8, walk), "hungry": (3, hungry),
    }


# ---------------------------------------------------------------- VALIDATION
def validate(frames):
    """Fail loudly if any frame is not exactly 32 rows of 32 known characters."""
    for state, (_, frame_list) in frames.items():
        for fi, grid in enumerate(frame_list):
            if len(grid) != H:
                sys.exit(f"[{state}] frame {fi}: {len(grid)} rows, expected {H}")
            for ri, row in enumerate(grid):
                if len(row) != W:
                    sys.exit(f"[{state}] frame {fi} row {ri}: {len(row)} chars, expected {W}: {row!r}")
                bad = set(row) - set(CHAR_IDX)
                if bad:
                    sys.exit(f"[{state}] frame {fi} row {ri}: unknown chars {bad}")


# ---------------------------------------------------------------- RENDERING
def to_image(grid, bg=None, scale=1):
    """Grid -> RGBA PIL image (transparent unless bg given), nearest-neighbour scaled."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0) if bg is None else bg + (255,))
    px = img.load()
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch != ".":
                px[x, y] = PAL_RGB[CHAR_IDX[ch]] + (255,)
    return img.resize((W * scale, H * scale), Image.NEAREST) if scale > 1 else img


def sheet_image(frames, scale=1, bg=None, labels=False):
    """One row per state, frames left to right."""
    cols = max(len(fl) for _, fl in frames.values())
    pad = 70 if labels else 0
    img = Image.new("RGBA", (pad + cols * W * scale, len(frames) * W * scale),
                    (0, 0, 0, 0) if bg is None else bg + (255,))
    draw = ImageDraw.Draw(img)
    for row, (state, (fps, fl)) in enumerate(frames.items()):
        for col, grid in enumerate(fl):
            tile = to_image(grid, bg, scale)
            img.paste(tile, (pad + col * W * scale, row * W * scale))
        if labels:
            draw.text((4, row * W * scale + 4), f"{state}\n{len(fl)}f @{fps}", fill=(40, 40, 50, 255))
    return img


def write_pngs(frames):
    OUT.mkdir(parents=True, exist_ok=True)
    sheet_image(frames).save(OUT / "rocco_sheet.png")
    sheet_image(frames, 8, CREAM_RGB, labels=True).convert("RGB").save(OUT / "rocco_sheet_x8.png")


def write_gifs(frames):
    """8x scaled looping GIF per state on cream background."""
    (OUT / "gif").mkdir(parents=True, exist_ok=True)
    for state, (fps, fl) in frames.items():
        imgs = [to_image(g, CREAM_RGB, 8).convert("RGB") for g in fl]
        imgs[0].save(OUT / "gif" / f"{state}.gif", save_all=True, append_images=imgs[1:],
                     duration=round(1000 / fps), loop=0, disposal=2)


HTML = """<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Rocco - vista previa</title>
<style>
body{font-family:system-ui,sans-serif;margin:16px;background:%(bg)s;color:#222}
.grid{display:flex;flex-wrap:wrap;gap:16px}
.card{text-align:center;font-size:13px}
canvas{image-rendering:pixelated;border:1px solid #8884}
button{padding:6px 12px;margin-bottom:12px}
</style></head><body>
<h2>Rocco - animaciones</h2>
<button id="bg">Cambiar fondo (crema / negro)</button>
<div class="grid" id="grid"></div>
<script>
const SHEET="data:image/png;base64,%(b64)s";
const STATES=%(states)s;
const NAMES=%(names)s;
let bg="#f5e6c8";
const img=new Image();
img.onload=()=>{
  const grid=document.getElementById("grid");
  const cards=STATES.map(([name,count,fps],row)=>{
    const d=document.createElement("div");d.className="card";
    const c=document.createElement("canvas");c.width=c.height=256;
    d.append(c,document.createElement("br"),NAMES[name]+" ("+count+" cuadros, "+fps+" fps)");
    grid.append(d);return {c,count,fps,row,f:0};
  });
  const draw=a=>{
    const x=a.c.getContext("2d");x.imageSmoothingEnabled=false;
    x.fillStyle=bg;x.fillRect(0,0,256,256);
    x.drawImage(img,a.f*32,a.row*32,32,32,0,0,256,256);
  };
  cards.forEach(a=>{draw(a);setInterval(()=>{a.f=(a.f+1)%%a.count;draw(a)},1000/a.fps);});
  document.getElementById("bg").onclick=()=>{
    bg=bg==="#f5e6c8"?"#000000":"#f5e6c8";
    document.body.style.background=bg;document.body.style.color=bg==="#000000"?"#eee":"#222";
    cards.forEach(draw);
  };
};
img.src=SHEET;
</script></body></html>
"""

NAMES_ES = {"idle": "Reposo", "happy": "Feliz", "eat": "Comiendo", "sleep": "Durmiendo",
            "sad": "Triste", "sick": "Enfermo", "walk": "Caminando", "hungry": "Hambriento"}


def write_html(frames):
    buf = io.BytesIO()
    sheet_image(frames).save(buf, "PNG")
    states = [[s, len(fl), fps] for s, (fps, fl) in frames.items()]
    import json
    (OUT / "preview.html").write_text(HTML % {
        "bg": "#f5e6c8", "b64": base64.b64encode(buf.getvalue()).decode(),
        "states": json.dumps(states), "names": json.dumps(NAMES_ES)}, encoding="utf-8")


# ---------------------------------------------------------------- C HEADER
def rgb565(rgb):
    r, g, b = rgb
    return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)


def pack4bpp(grid):
    """32x32 grid -> 512 bytes, 2 px per byte, high nibble first."""
    nib = [CHAR_IDX[ch] for row in grid for ch in row]
    return [(nib[i] << 4) | nib[i + 1] for i in range(0, len(nib), 2)]


def c_array(name, data):
    lines = [", ".join(f"0x{b:02X}" for b in data[i:i + 16]) for i in range(0, len(data), 16)]
    body = ",\n    ".join(lines)
    return f"static const uint8_t {name}[{len(data)}] PROGMEM = {{\n    {body}\n}};\n"


HEADER_DOC = """/*
 * Rocco sprites - GENERATED by tools/pixelart/rocco_sprites.py. Do not edit.
 *
 * Each frame is 32x32 px, 4 bits per pixel, 2 px per byte, HIGH nibble first,
 * row-major (512 bytes). Nibble = index into ROCCO_PALETTE (RGB565).
 * Index 0 is transparent: skip it. Draw at scale S (4 on the T-Display):
 *
 *   const RoccoAnim& a = ROCCO_ANIMS[ROCCO_IDLE];
 *   const uint8_t* f = a.frames[frameIdx];      // PROGMEM / flash const
 *   for (int i = 0; i < 32 * 32; i++) {
 *     uint8_t b = f[i >> 1];
 *     uint8_t n = (i & 1) ? (b & 0x0F) : (b >> 4);
 *     if (!n) continue;
 *     gfx.fillRect(x0 + (i % 32) * S, y0 + (i / 32) * S, S, S, ROCCO_PALETTE[n]);
 *   }
 *
 * Walk frames face right; mirror horizontally in firmware to walk left.
 */
"""


def write_header(frames):
    out = [HEADER_DOC, "#pragma once\n#include <stdint.h>\n",
           "#ifndef PROGMEM\n#define PROGMEM\n#endif\n",
           "#define ROCCO_FRAME_W 32\n#define ROCCO_FRAME_H 32\n#define ROCCO_FRAME_BYTES 512\n",
           "static const uint16_t ROCCO_PALETTE[16] = {"
           + ", ".join(f"0x{rgb565(c):04X}" for c in PAL_RGB) + "};\n"]
    for state, (fps, fl) in frames.items():
        for i, g in enumerate(fl):
            out.append(c_array(f"ROCCO_{state.upper()}_{i}", pack4bpp(g)))
        names = ", ".join(f"ROCCO_{state.upper()}_{i}" for i in range(len(fl)))
        out.append(f"static const uint8_t* const ROCCO_{state.upper()}_FRAMES[] = {{{names}}};\n")
    out.append("struct RoccoAnim { const uint8_t* const* frames; uint8_t count; uint8_t fps; };\n")
    out.append("enum RoccoState { " + ", ".join(f"ROCCO_{s.upper()}" for s in frames) + ", ROCCO_STATE_COUNT };\n")
    rows = ",\n".join(f"    {{ROCCO_{s.upper()}_FRAMES, {len(fl)}, {fps}}}" for s, (fps, fl) in frames.items())
    out.append(f"static const RoccoAnim ROCCO_ANIMS[ROCCO_STATE_COUNT] = {{\n{rows}\n}};\n")
    HEADER.write_text("\n".join(out), encoding="utf-8")


def main():
    frames = build_frames()
    validate(frames)
    write_pngs(frames)
    write_gifs(frames)
    write_html(frames)
    write_header(frames)
    total = sum(len(fl) for _, fl in frames.values())
    print(f"OK: {len(frames)} states, {total} frames, header {HEADER.stat().st_size} bytes")


if __name__ == "__main__":
    main()
