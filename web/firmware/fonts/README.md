# Domi display fonts

The firmware contains the Domi Sans and Domi Serif Latin-1 subsets under the accompanying IPA Font License Agreement v1.0. The Domi Pixel subset uses the terms in COPYRIGHT.txt. The editable byte tables are in domi_fonts.h.

The PlatformIO pre-build script runs tools/latin_fonts.py on the U8g2 arrays in LovyanGFX 1.3.1. It keeps the Latin-1 section and replaces the remaining lookup table with a terminator.

To restore the original tables, install LovyanGFX 1.3.1. Replace the following symbols in src/fonts.cpp and src/pet_render.cpp, then rebuild with PlatformIO. The full fonts can require a larger application slot.

| Subset | Original |
| --- | --- |
| `domi_fonts::sans` | `lgfx::fonts::lgfxJapanGothicP_32` |
| `domi_fonts::serif` | `lgfx::fonts::lgfxJapanMinchoP_32` |
| `domi_fonts::pixel` | `lgfx::fonts::efontJA_16_b` |
