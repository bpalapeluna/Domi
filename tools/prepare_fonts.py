"""PlatformIO pre-build hook for local font subsets."""
from pathlib import Path
from runpy import run_path

Import("env")

if not env.IsCleanTarget():
    source = Path(env.subst("$PROJECT_LIBDEPS_DIR/$PIOENV/LovyanGFX/src/lgfx/Fonts"))
    output = Path(env.subst("$BUILD_DIR/fonts"))
    generator = run_path(env.subst("$PROJECT_DIR/tools/latin_fonts.py"))
    generator["generate"](source, output)
    env.Append(CPPPATH=[str(output)])
