"""Check the U8g2 subset boundary without requiring a PlatformIO install."""
import unittest
from tools.latin_fonts import latin_subset


def sample():
    """Synthetic U8g2 table with printable glyphs and a dummy Unicode section."""
    glyphs = b''.join(bytes([code, 3, 42]) for code in range(32, 256)) + b'\0\0'
    header = bytearray(23)
    header[17:19] = (3 * (65 - 32)).to_bytes(2, 'big')
    header[19:21] = (3 * (97 - 32)).to_bytes(2, 'big')
    header[21:23] = len(glyphs).to_bytes(2, 'big')
    return header + glyphs + b'other glyphs'


class LatinFontTests(unittest.TestCase):
    def test_keeps_latin_and_terminates_lookup(self):
        data = sample()
        subset = latin_subset(data)
        self.assertEqual(subset[:-6], data[:-12])
        self.assertEqual(subset[-6:], b'\0\4\xff\xff\0\0')

    def test_rejects_truncation_invalid_stride_and_missing_spanish(self):
        for data in [sample()[:22], sample()[:32], bytearray()]:
            with self.assertRaises(ValueError):
                latin_subset(data)
        for offset in [24, 23 + (ord('ñ') - 32) * 3]:
            data = sample()
            data[offset] = 0
            with self.assertRaises(ValueError):
                latin_subset(data)
