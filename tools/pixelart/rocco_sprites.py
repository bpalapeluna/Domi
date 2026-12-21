#!/usr/bin/env python3
"""Export the hand-drawn tiles in rocco_art.py for the browser and ESP32."""
import base64
import io
import json
from pathlib import Path

from PIL import Image, ImageDraw

from rocco_art import COLORS, build_frames

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "rocco"
HEADER = ROOT / "src" / "rocco_sprites.h"
W = H = 32
CREAM_RGB = (0xF5, 0xE6, 0xC8)
CHAR_IDX = {key: index for index, key in enumerate(COLORS)}
PAL_RGB = [tuple(bytes.fromhex(value)) for value in COLORS.values()]


def to_image(grid, bg=None, scale=1):
    """Grid -> RGBA PIL image (transparent unless bg given), nearest-neighbour scaled."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0) if bg is None else bg + (255,))
    px = img.load()
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch != ".":
                px[x, y] = PAL_RGB[CHAR_IDX[ch]] + (255,)
    return img.resize((W * scale, H * scale), Image.Resampling.NEAREST) if scale > 1 else img


def sheet_image(frames, scale=1, bg=None, labels=False):
    """One row per state, frames left to right."""
    cols = max(len(fl) for _, fl in frames.values())
    pad = 88 if labels else 0
    img = Image.new("RGBA", (pad + cols * W * scale, len(frames) * W * scale),
                    (0, 0, 0, 0) if bg is None else bg + (255,))
    draw = ImageDraw.Draw(img)
    for row, (state, (fps, fl)) in enumerate(frames.items()):
        for col, grid in enumerate(fl):
            tile = to_image(grid, bg, scale)
            img.paste(tile, (pad + col * W * scale, row * W * scale))
        if labels:
            draw.text((4, row * W * scale + 4), f"{NAMES_ES[state]}\n{len(fl)} · {fps} fps", fill=(40, 40, 50, 255))
    return img


def write_pngs(frames):
    """Export a transparent base pose and both animation atlases."""
    OUT.mkdir(parents=True, exist_ok=True)
    to_image(frames["idle"][1][0]).save(OUT / "rocco.png")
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

NAMES_ES = {"idle": "Inquieto", "happy": "Feliz", "eat": "Comiendo", "sleep": "Durmiendo",
            "sad": "Triste", "sick": "Enfermo", "walk": "Trotando", "hungry": "Hambriento"}


def write_html(frames):
    """Embed the same PNG in a standalone animation viewer."""
    buf = io.BytesIO()
    sheet_image(frames).save(buf, "PNG")
    states = [[s, len(fl), fps] for s, (fps, fl) in frames.items()]
    (OUT / "preview.html").write_text(HTML % {
        "bg": "#f5e6c8", "b64": base64.b64encode(buf.getvalue()).decode(),
        "states": json.dumps(states), "names": json.dumps(NAMES_ES)}, encoding="utf-8")


# ---------------------------------------------------------------- C HEADER
def rgb565(rgb):
    """Quantize a swatch to match the LCD pixel format."""
    r, g, b = rgb
    return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)


def pack4bpp(grid):
    """32x32 grid -> 512 bytes, 2 px per byte, high nibble first."""
    nib = [CHAR_IDX[ch] for row in grid for ch in row]
    return [(nib[i] << 4) | nib[i + 1] for i in range(0, len(nib), 2)]


def c_array(name, data):
    """Emit four blocks of eight scan lines per frame."""
    lines = [", ".join(f"0x{b:02X}" for b in data[i:i + 128]) for i in range(0, len(data), 128)]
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
    """Store pixels in flash and keep the original animation table layout."""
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
    """Generate all outputs from the same indexed grids."""
    if len(COLORS) != 16 or CHAR_IDX["."] != 0:
        raise ValueError("Expected a 4-bit palette with transparent index zero")
    frames = build_frames()
    write_pngs(frames)
    write_gifs(frames)
    write_html(frames)
    write_header(frames)
    total = sum(len(fl) for _, fl in frames.values())
    print(f"{len(frames)} estados, {total} cuadros, {HEADER.stat().st_size} bytes de encabezado")


if __name__ == "__main__":
    main()
