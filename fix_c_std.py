# LovyanGFX's lgfx_qrcode.c typedefs bool; it breaks under -std=gnu23.
# Compile that single file as gnu17 (appended last so it wins).
Import("env")

def _gnu17(node):
    return env.Object(node, CCFLAGS=env["CCFLAGS"] + ["-std=gnu17"])

env.AddBuildMiddleware(_gnu17, "*lgfx_qrcode.c")
