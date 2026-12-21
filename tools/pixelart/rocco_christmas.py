"""Bake an independent Christmas bank from read-only Rocco grids. No image dependencies."""
from pathlib import Path
import sys
from rocco_art import BACK, COLORS, FAR_FOOT, FLYING_EAR, FOOT, PROFILE, RUN_TAIL, build_frames, compose

ROOT = Path(__file__).resolve().parents[2]
HEADER = ROOT / "src/variants/christmas/sprites.h"
WIDTH, HEIGHT = 32, 42
PALETTE = dict(COLORS, r="eb2441", c="991c3b", l="ff7159", i="aaceed",
               u="5587b8", b="304568", n="19203b", g="1e956c", y="ffc646", o="f77a20")

# Folded red stocking cap. The pompom has its own anchor for bounce and stride.
CAP = [
    "...........KKKKKK",
    ".........KKrrrrrrKK",
    ".......KKrrllllrrrrK",
    ".....KKrllrrrrrccrrrK",
    "....KrrlrrrrrrccKcrrK",
    "...KrrlrrrrrrcK.KcrrrK",
    "..KrlrrrrrrrrcK..KcrrK",
    ".KrrrrrrrrrrrrcK..KccK",
    ".KrrrKKKKKrrrrccK..KK",
    ".KKKKWWWWWKKKKccKK",
    "KWWWWWWWWWWWWWKKWWK",
    "KWWWWWWWWWWWWWWWWWK",
    "KiWWiiWWWWWiiWWWWiK",
    ".KKKiiKKKKKiiKKiiK",
    "....KK.....KK..KK",
]
PUFF = [
    "..KKK", ".KWWWK", "KWWWWWK", "KWWWWWK", ".KiWWiK", "..KiiK", "...KK",
]
# Crown heights in the unmodified 32x32 frames, in the original animation order.
CROWNS = {
    "idle": (2, 1, 1, 2), "happy": (3, 1, 0, 1), "eat": (5, 8, 5, 8),
    "sleep": (10, 10, 9, 9), "sad": (4, 4), "sick": (4, 4),
    "walk": (5, 4, 5, 4), "hungry": (2, 2), "leap": (4, 3),
}

# Two new side poses for the snowball. Reach forward and tuck the hind paws in flight.
REACH = [
    "...KKKKKKK", "..KMMHHMHDK", "KKMMDDMKMK", "KDDDMMDMDK",
    "KMDDKKKKK", ".KKK",
]
TUCK = [
    "KKMMMMK", "KMDHHMK", ".KDMHDK", "KKMMDDK", "KHMKMK", ".KKKK",
]


def leap(airborne):
    """Raise the muzzle to meet the ball and lift both ears as the paws leave the ground."""
    rear = (4, 23, TUCK) if airborne else (4, 25, FOOT)
    return compose(
        (0, 12+airborne, RUN_TAIL), (9, 24-airborne, FAR_FOOT), (4, 17, BACK),
        rear, (17, 24-airborne, FAR_FOOT), (19, 22-airborne, REACH),
        (11, 4-airborne, PROFILE), (6, 11-airborne, FLYING_EAR),
    )

# Snowman facing left, with a navy top hat, carrot nose and a striped scarf.
SNOWMAN = [
    "............nnnnnnnnnnnn",
    "...........nbbbbbbbbbbbbn",
    "...........nbbnnnnnnnnnbn",
    "...........nbbnnnnnnnnnbn",
    "...........nbbnnnnnnnnnbn",
    "...........nggggggggggggn",
    "...........nggggggggyyygn",
    "........nnnnnnnnnnnnnnnnnnn",
    ".......nbbbbbbbbbbbbbbbbbbbn",
    "........nnnnnnnnnnnnnnnnnnn",
    "..........biiiiiiiiiiiiib",
    ".........bWWWWWWWWWWWWWiib",
    "........bWWWWWWWWWWWWWWWiib",
    "........bWWnnWWWWWnnWWWWiib",
    ".......bWWWnnWWWWWnnWWWWiiib",
    ".......bWWWWWWWWWWWWWWWWiiib",
    ".....oooooooyyWWWWWWWWWWiiib",
    "...oyyyyyyyyyoWWWWWWWWWWiiib",
    ".....oooooooWWWWWWWWWWWWiiib",
    ".......bWWnWWWWWWWWnWWWWiiib",
    "........bWWnnWWWWnnWWWWiiib",
    ".........bWWWnnnnWWWWWiiib",
    "..........biiWWWWWWiiiibb",
    ".........cccccccccccccccc",
    "........crrrWWrrrWWrrrrrrc",
    "........crrrWWrrrWWrrrrrcc",
    "........bccccccccccccccccb",
    ".......bWWWWWWWWWWWcrrrciib",
    "......bWWWWWWWWWiiWcWWWciiib",
    ".....bWWWWWWWWnnWWWcrrrciiiib",
    ".....bWWWWWWWWnnWWWcrrrciiiib",
    "....bWWWWWWWWWWWWWWcWWWciiiib",
    "....bWWWWWWWWWWWWWWcrrrciiiib",
    "....bWWWWWWWWnnWWWWcccciiiiib",
    "....bWWWWWWWWnnWWWWWWWWiiiiib",
    "....bWWWWWWWWWWWWWWWWWiiiiiib",
    ".....biWWWWWWnnWWWWWWiiiiiib",
    ".....biiWWWWWnnWWWWiiiiiiiib",
    "......biiiiiiiiiiiiiiiiuuub",
    ".......buuuuuuuuuuuuuuuuub",
    "........bbbbbbbbbbbbbbbbb",
]


def stamp(grid, rows, x, y, flip=False):
    """Layer nontransparent pixels at a left or right anchor. Reject all clipping."""
    for dy, row in enumerate(rows):
        for dx, key in enumerate(row):
            if key == ".":
                continue
            px = x - dx if flip else x + dx
            if key not in PALETTE or not (0 <= px < WIDTH and 0 <= y+dy < HEIGHT):
                raise ValueError(f"Bad pixel {key} at {px},{y+dy}")
            grid[y+dy][px] = key


def tile(state, index, source):
    """Keep the original pose and place the cuff above the eyes, including profiles."""
    grid = [list("." * WIDTH) for _ in range(HEIGHT)]
    if state == "snowman":
        stamp(grid, SNOWMAN, 0, 0)
        return grid
    stamp(grid, source, 0, 10)
    flip = state in ("walk", "sleep", "leap")
    anchor = {"walk": 29, "leap": 29, "sleep": 25}.get(state, 6)
    top = CROWNS[state][index]
    bob = (0, -1, 0, 1)[index]
    stamp(grid, CAP, anchor, top, flip)
    stamp(grid, PUFF, anchor + (-19 if flip else 19), top+7+bob, flip)
    # The food bowl uses three extra colors. Merge only the cap highlight if necessary.
    if len(set("".join(map("".join, grid)))) > 16:
        grid = [list("".join(row).replace("l", "r")) for row in grid]
    return grid


def encode(grid):
    """Crop each row to a span, storing the empty margins in one byte."""
    keys = sorted(set("".join(map("".join, grid))))
    if keys[0] != "." or len(keys) > 16:
        raise ValueError(f"Tile palette overflow: {keys}")
    packed = []
    for line in grid:
        row = "".join(line)
        if not row.strip("."):
            packed.append(255)
            continue
        left = min(15, WIDTH - len(row.lstrip(".")))
        right = min(15, WIDTH - len(row.rstrip(".")))
        if left == right == 15:
            right -= 1
        packed.append(left * 16 + right)
        span = row[left:WIDTH-right]
        for a, b in zip(span[::2], (span+".")[1::2]):
            packed.append(keys.index(a)*16 + keys.index(b))
    return "".join(keys), packed


def decode(keys, packed):
    """Independently check all rows and verify the packed length."""
    data = iter(packed)
    output = []
    for _ in range(HEIGHT):
        margins = next(data)
        row = ["."] * WIDTH
        if margins != 255:
            for col in range(margins >> 4, WIDTH-(margins & 15), 2):
                pair = next(data)
                row[col] = keys[pair >> 4]
                if col+1 < WIDTH:
                    row[col+1] = keys[pair & 15]
        output.append(row)
    if next(data, None) is not None:
        raise ValueError("Unexpected trailing pixels")
    return output


def rgb565(key):
    """Pack colors identically to the original palette."""
    r, g, b = bytes.fromhex(PALETTE[key])
    return (r >> 3) << 11 | (g >> 2) << 5 | (b >> 3)


def generate():
    """Use unique palettes and keep all tile bytes in flash."""
    states = build_frames()
    states["leap"] = (6, [leap(0), leap(1)])
    if tuple(states) != tuple(CROWNS):
        raise ValueError("Recheck anchor order against the original poses")
    states["snowman"] = (1, [None])
    out = ["#pragma once", "// Generated by tools/pixelart/rocco_christmas.py",
           "#include <stdint.h>", "namespace christmas {",
           "struct Tile { const uint8_t* pixels; const uint16_t* palette; };",
           "struct Motion { uint8_t first, count, fps; };",
           f"constexpr int WIDTH = {WIDTH}, HEIGHT = {HEIGHT};"]
    colors, refs, animations = {}, [], []
    total = 0
    for state, (fps, frames) in states.items():
        animations.append(f"  {{{len(refs)},{len(frames)},{fps}}}, // {state}")
        for i, frame in enumerate(frames):
            grid = tile(state, i, frame)
            keys, data = encode(grid)
            if decode(keys, data) != grid:
                raise ValueError(f"Damaged frame {state} {i}")
            if keys not in colors:
                colors[keys] = f"COLORS_{len(colors)}"
                values = ",".join(f"0x{rgb565(k):04x}" for k in keys)
                out.append(f"constexpr uint16_t {colors[keys]}[] = {{{values}}};")
                total += len(keys)*2
            name = f"TILE_{len(refs)}"
            out.append(f"constexpr uint8_t {name}[] = {{")
            for start in range(0,len(data),120):
                out.append("  " + ",".join(f"0x{b:02x}" for b in data[start:start+120]) + ",")
            out.append("};")
            refs.append(f"  {{{name},{colors[keys]}}},")
            total += len(data)
    out += ["constexpr Tile TILES[] = {", *refs, "};", "constexpr Motion MOTIONS[] = {",
            *animations, "};", "}  // namespace christmas", ""]
    print(f"Christmas: {len(refs)} tiles, {total} bytes including palettes")
    return "\n".join(out)


if __name__ == "__main__":
    content = generate()
    if sys.argv[1:] == ["--check"]:
        if HEADER.read_text() != content:
            raise SystemExit("Regenerate the Christmas sprites")
    elif len(sys.argv) == 1:
        HEADER.write_text(content)
    else:
        raise SystemExit("Expected --check or no arguments")
