import csv
import os
import urllib.request
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.subset import Subsetter, Options

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO, "game", "assets", "fonts")
DL_DIR = os.path.join(REPO, "build", "fonts_dl")
CSV_PATH = os.path.join(REPO, "game", "lang", "strings.csv")

LILITA_URL = "https://github.com/google/fonts/raw/main/ofl/lilitaone/LilitaOne-Regular.ttf"
LILITA_OFL = "https://github.com/google/fonts/raw/main/ofl/lilitaone/OFL.txt"
NOTO_URL = "https://github.com/google/fonts/raw/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf"
NOTO_OFL = "https://github.com/google/fonts/raw/main/ofl/notosanssc/OFL.txt"


def download(url: str, dst: str):
    if os.path.exists(dst) and os.path.getsize(dst) > 1000:
        return
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    print(f"Downloading {url} -> {dst}")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as resp, open(dst, "wb") as f:
        f.write(resp.read())


def collect_chars() -> str:
    chars = set()
    # Printable ASCII
    for cp in range(0x20, 0x7F):
        chars.add(chr(cp))
    # Common symbols + card suits + punctuation
    for ch in "—…·•×÷±≠≤≥€£¥$¢♠♥♦♣🎫🔥⭐⚡✓✕！，。、：；？（）【】《》“”‘’":
        chars.add(ch)
    # All characters in strings.csv
    if os.path.exists(CSV_PATH):
        with open(CSV_PATH, "r", encoding="utf-8") as f:
            for row in csv.reader(f):
                for cell in row:
                    for ch in cell:
                        chars.add(ch)
    # GB2312 Level 1 Hanzi (0xB0A1 - 0xD7F9) for Chinese player names
    for hi in range(0xB0, 0xD8):
        for lo in range(0xA1, 0xFF):
            if hi == 0xD7 and lo > 0xF9:
                break
            try:
                ch = bytes([hi, lo]).decode("gb2312")
                chars.add(ch)
            except UnicodeDecodeError:
                pass
    return "".join(sorted(chars))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(DL_DIR, exist_ok=True)

    lilita_dst = os.path.join(OUT_DIR, "LilitaOne-Regular.ttf")
    download(LILITA_URL, lilita_dst)
    download(LILITA_OFL, os.path.join(OUT_DIR, "OFL-LilitaOne.txt"))

    noto_var = os.path.join(DL_DIR, "NotoSansSC-wght.ttf")
    download(NOTO_URL, noto_var)
    download(NOTO_OFL, os.path.join(OUT_DIR, "OFL-NotoSansSC.txt"))

    print("Instancing NotoSansSC at wght=900 (Black)...")
    font = TTFont(noto_var)
    instantiateVariableFont(font, {"wght": 900}, inplace=True)

    text = collect_chars()
    print(f"Subsetting NotoSansSC Black to {len(text)} characters...")
    opts = Options()
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    subsetter = Subsetter(options=opts)
    subsetter.populate(text=text)
    subsetter.subset(font)

    noto_out = os.path.join(OUT_DIR, "NotoSansSC-Black-Subset.ttf")
    font.save(noto_out)
    print(f"Saved {noto_out} ({os.path.getsize(noto_out) / 1024:.1f} KB)")
    print(f"Saved {lilita_dst} ({os.path.getsize(lilita_dst) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
