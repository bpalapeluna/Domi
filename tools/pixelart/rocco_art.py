"""Rocco's hand-placed pixels. Each character is one pixel, dots leave the layer below visible."""

# Fur from ink through charcoal to the bright edges of loose curls.
COLORS = {
    ".": "000000", "K": "0c0b10", "D": "18171e", "M": "26252e",
    "H": "3c3b46", "R": "575765", "S": "858798", "W": "fff9e6",
    "A": "ca8650", "P": "ff9087", "T": "da5055", "L": "fd4743",
    "B": "3468ae", "Q": "78dcff", "F": "f5b041", "C": "e2c59a",
}


def compose(*layers):
    """Stack (x, y, rows) patches on a transparent tile and reject clipped pixels."""
    tile = [list("." * 32) for _ in range(32)]
    for x, y, rows in layers:
        for dy, row in enumerate(rows):
            for dx, color in enumerate(row):
                if color == ".":
                    continue
                if color not in COLORS or not (0 <= x + dx < 32 and 0 <= y + dy < 32):
                    raise ValueError(f"Invalid pixel {color} at {x + dx}, {y + dy}")
                tile[y + dy][x + dx] = color
    return ["".join(row) for row in tile]


# Three-quarter view, nose left of centre. The far ear peeks out under the crown.
HEAD = [
    ".............KKK",
    ".........KK.KSRHKK.KKK",
    ".......KKRHHRHMMMDKRHKK",
    "......KSRHMMDDMHHHMMMDKK",
    "...KKKRHMDDKDMRRHMDDHMDKK",
    "....KSRMDMHHMDKMHMDHHMDHHK",
    "...KHMHRMDMHRHMDKMRHHMDKK",
    "..KRHMHMDKMRHMDDMMDMDMDKK",
    "...KMMMDMMHMDDHKMMHHMDKDK",
    "..KHDMMMMDDMDKDMHMMDDDKDK",
    "...KDDMMMMMDDMDMMMMMMDKK",
    "...KMDDMMMMMMHMMMMMMDDK",
    "...KHMDMMMHHHHHMMMMMMDK",
    "...KMMMDMHRRHHHMDDMMMDK",
    "...KDMHHHHHHHHMHHMHMDDK",
    "...KDMHHHHHMMHHMHMDDK",
    "....KKHMMMDKDDMMHMMDK",
    ".....KDMDDKKKKDDMMDK",
    "......KKKKKDDDMMDDK",
    "...........KKKKKKK",
]
FAR_EAR = [
    "...KKKK", "..KRHMDK", ".KRHMDK", ".KHMDDK", "KRMMDK",
    ".KHDMDK", "KHMDDK", "KDMMDK", ".KDDK", "..KK",
]
EAR = [
    "..KKK", ".KHHMKK", "KMMMHHMK", "KDDMMMRHK", ".KDMHDKK",
    "KDMMHMDK", "KDMDDMMDK", "KDHMDMDK", "KDMHHMDK",
    ".KDDMMDK", ".KMHMDK", "..KDDK", "...KK",
]
BOUNCING_EAR = [
    "..KKK", ".KHHMKK", "KMMMRHHKK", "KDDMMMRHMK", ".KDMHDDDMK",
    ".KDMMHMDK", "..KDDMMMDK", "..KDHMDMDK", "...KMMHMDK",
    "....KDDDK", ".....KKK",
]
EYES = {
    "alert": ["HKKH", "KWKK", "KKKK", "MKAM"],
    "down":  ["MKKM", "KKKK", "KKWK", "MKKM"],
    "blink": ["MMMM", "MMMM", "KKKK", "MDDM"],
    "grin":  ["HHHH", "HKKH", "KHHK", "MMMH"],
    "sleep": ["MMMM", "HHHH", "KHHK", "HKKH"],
    "sick":  ["KHHH", "HKKH", "HHHK", "KKKH"],
}
NOSE = ["KKKKK", "KSRKK", ".KKK"]
MOUTH = {
    "pant": ["....K..K", "KKKKKKKK", ".KTTPK", ".KPPPK", "KPPPK", ".KKK"],
    "short": ["....K..K", "KKKKKKKK", "..KTPK", "..KPPK", "...KK"],
    "shut": ["....K..K", ".KKKKKK."],
    "frown": ["....K", "..KKKK", ".K....K"],
    "lick": ["PT..K..K", ".PTKKKK", "..KKK"],
}


def face(y, eyes="alert", mouth="pant", ear=0, x=0):
    """Position the eyes, nose, jaw and swinging ears relative to the crown."""
    left = EYES[eyes]
    right = [row[::-1] for row in left] if eyes == "sick" else left
    near_ear = BOUNCING_EAR if ear < 0 and eyes == "grin" else EAR
    return [
        (1+x, y+8+ear, FAR_EAR), (3+x, y, HEAD), (22+x, y+7+ear, near_ear),
        (8+x, y+9, left), (17+x, y+8, right),
        (10+x, y+13, NOSE), (8+x, y+16, MOUTH[mouth]),
    ]


BODY = [
    "......KKKKKKKKKKK",
    "....KKMMDMMDDMMMHK",
    "...KHMDKDDDMMKDMHHK",
    "..KHMMDMMDDDDKMMMDKK",
    "..KMDKMMHMMDDMMDDMHKK",
    ".KHDKMHMMDDMHMMDKMHMHK",
    ".KMDKMMDDMMHMDDKKDMMDK",
    ".KDDKDDMDMMDHDMKKDMDK",
    "KMDKDMDDDKDMDDDKKDMDHK",
    "KHDKDDKDDDKDDMKKDMHMK",
    ".KKKKK.KKKKKKKKKDDMDK",
    "................KKKK",
]
PAW = ["..KMMMK", ".KHHMDK", ".KMMHDK", "..KHMDK", ".KMMDDK",
       "KRHMMMDK", "KHMKMKDK", ".KKKKKK"]
RAISED_PAW = [
    "......KHMMDK", "..KKKKHMMHDK", ".KRHHMMDMDK",
    "KHMHMMDDDK", "KMDKMDKKK", ".KKKKK",
]
TAILS = [
    ["....KKK", "...KRHMK", ".KKHMDK", "KMMMDK", "KDDKK", ".KK"],
    ["....KK", "...KRHK", "...KHMDK", "..KMMMK", "KKHMDK", "KDDDK", ".KKK"],
    [".....KK", "....KSHK", "....KHMDK", "....KMDK", "...KHMDK", ".KKMMDK", "KDDDK", ".KKK"],
]


def puppy(y=2, eyes="alert", mouth="pant", wag=0, lift=0, ear=0, jump=0, extra=()):
    """A forward lean with one loose paw, a wagging tail and floppy ears."""
    paw = (6, 23-jump, PAW) if not lift else (4-lift, 23-lift-jump, RAISED_PAW)
    return compose(
        (23, 23-wag-jump, TAILS[wag]), (5, 18-jump, BODY),
        paw, (15, 23-jump, PAW),
        *face(y-jump, eyes, mouth, ear), *extra,
    )


# Profile for a bouncy four-beat stride. The free ear trails behind the cheek.
PROFILE = [
    ".......KKK..KK", "....KKKRHKKKHK", "...KSRHMMMDMHKK",
    "..KRHMDDHHRHMMDK", "..KMMHHDKMMDMDHK", ".KKHHMMMHMDKHMKKK",
    "KHHMMDMHRHMMDMMHHK", ".KDMMDKHMMDDMMMDK", ".KDDMMMDMMHKKHHMK",
    "..KMMMDMMHKWKKMKKK", "..KDDMMMMMKKKKMHHKKK", "...KMDMHHHMKAHRHKKSK",
    "...KDMHHMHHHHMHHHKKK", "...KMDMMDMMHKMMHHKK", "....KDDMMMMDKKKKKK",
    ".....KKDDDDDKKTPK", ".......KKKKKKKPPK", ".............KPK", "..............K",
]
FLYING_EAR = [
    "........KKKK", "....KKKKRHHMK", "..KKRHHMMDMMDK", "KKSMDMHDDMHMDK",
    ".KHMDDMHMMMDK", "KHMHMDDDDMDDK", ".KKMMDMMDDKK", "...KKKDDKK", "......KK",
]
BACK = [
    "....KKKKKKKKKKKKKK", "..KKSRHMMHMMHHMDMMK",
    ".KRHMDMHHMDDMMDDDDKK", "KHMMDKMMDDMHHMDMDDMK",
    "KHMDMMDDMMMDKMMMDHMDK", ".KMMHMDDHMMDDMDHHMDK",
    "KDMMMDMMMDMDDMMMDMDK", "KDMDKDDDDMDDDMDMDKK",
    ".KDDKKKKKKKKDDDMDK", "..KK........KKKKK",
]
FOOT = [".KMMK", ".KHMDK", ".KMDK", "KHMMDK", "KMKDMK", ".KKKK"]
FAR_FOOT = [row.translate(str.maketrans("HM", "MD")) for row in FOOT]


RUN_TAIL = [
    ".KKK", "KRHHK", "KHMMDK", ".KMMMK", ".KDMDK",
    "..KMHMK", "...KMDKK", "....KMMHK", ".....KDDK", "......KK",
]


def stride(reach, bounce, lift, wag):
    """Alternate the two diagonal pairs of feet and lift the passing feet."""
    rear_lift = 2 * bounce - lift
    return compose(
        (0, 11+wag-bounce, RUN_TAIL),
        (5+reach, 24-lift, FAR_FOOT), (18-reach, 24-rear_lift, FAR_FOOT),
        (4, 17-bounce, BACK),
        (5-reach, 25-rear_lift, FOOT), (18+reach, 25-lift, FOOT),
        (11, 5-bounce, PROFILE), (8, 12-bounce+wag, FLYING_EAR),
    )


BOWL = [
    ".KKKKKKKKKKKKKKKKK", "KQQWWQQQQQQQQQQQQQK", "KBBBBBBBBBBBBBBBBBK",
    ".KQBQQQQQQQQQQQQBK", "KQQBQQQQQQQQQQQQBBK", "KBBBBBBBBBBBBBBBBBK", ".KKKKKKKKKKKKKKKKK",
]
KIBBLE = ["....KK..KK", ".KKKFFKKCFKKK", "KFAFAAFFAAFCFK", "KAAFAAAFAAAFAK"]
BONE = ["WW..WW", "WWWWWW", "WW..WW"]
DROP = [".Q", "QWQ", "BQQ", ".B"]
STEAM = [".Q", "Q", ".Q"]
THERMOMETER = ["......KK", "....KKWK", "..KKWWK", "KKWWKK", "KLLK", "KLLK", ".KK"]
HEART = [".LL.LL", "LPLLLLL", "LLLLLLL", ".LLLLL", "..LLL", "...L"]
SPEED = ["....F", "F..F", ".F", "...FF"]


def meal(dip, bites):
    """Duck into the bowl, then come back up chewing."""
    return puppy(5+dip, "sleep" if dip else "down", "shut", wag=bites, extra=[
        (6, 21+bites, KIBBLE[bites:]), (4, 25, BOWL), (10, 27, BONE),
    ])


def nap(rise, drift):
    """Rest the muzzle between the paws while the flank rises."""
    return compose(
        (11, 17-rise, BACK),
        *face(10-rise, "sleep", "shut", -1, -1),
        (3, 28, PAW[-3:]), (17, 28, PAW[-3:]),
        (22+drift, 7-drift, ["QQQ", ".Q", "QQQ"]),
        (27, 3-drift, ["BBBB", "..B", ".B", "BBBB"]),
    )


def build_frames():
    """Return named loops in the stable firmware order with integer frame rates."""
    idle = [
        puppy(lift=1), puppy(1, wag=1, lift=2, ear=1),
        puppy(1, mouth="short", wag=2, lift=1), puppy(2, "blink", "short", wag=1),
    ]
    happy = [
        puppy(3, "grin", "short", lift=1),
        puppy(2, wag=2, lift=2, jump=1, ear=1, extra=[(0, 3, SPEED)]),
        puppy(3, "grin", wag=1, lift=1, jump=3, ear=-2, extra=[(0, 1, HEART)]),
        puppy(3, "grin", wag=2, jump=2, ear=-1, extra=[(1, 0, HEART)]),
    ]
    sad = [puppy(4, "down", "frown", ear=1, extra=[
        (18, 16+dy, DROP), (7, 11, ["..KK", "KK"]), (18, 10, ["KK", "..KK"]),
    ]) for dy in (0, 3)]
    sick = [puppy(4, "sick", "frown", ear=1, extra=[
        (5, 21, THERMOMETER), (6+dy, 3-dy, STEAM), (26, 1+dy, STEAM),
    ]) for dy in (0, 1)]
    hungry = [puppy(2, "down", jaw, wag=wag, lift=2, extra=[
        (4, 25, BOWL), (10, 27, BONE), (1, 3-wag, SPEED),
    ]) for jaw, wag in (("lick", 0), ("shut", 2))]
    return {
        "idle": (3, idle), "happy": (7, happy),
        "eat": (5, [meal(dip, bites) for bites in (0, 2) for dip in (0, 3)]),
        "sleep": (2, [nap(i//2, i) for i in range(4)]),
        "sad": (2, sad), "sick": (2, sick),
        "walk": (8, [stride(2, 0, 0, 0), stride(0, 1, 2, -1),
                     stride(-2, 0, 0, 0), stride(0, 1, 0, 1)]),
        "hungry": (3, hungry),
    }
