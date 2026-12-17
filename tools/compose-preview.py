#!/usr/bin/env python3
"""Compose the four-language preview image for the MYON web build.

Takes the 390x844 screenshots produced by `tools/run-e2e.sh` and lays them out as
a single PNG: English / Korean / Japanese / Chinese home screens on the first row,
the Japanese and Chinese symptom screens on the second.

Usage: python3 tools/compose-preview.py <screenshot-dir> <out.png>
"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "browser/myon-multilang")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "../downloads/myon-multilang-preview.png")

FONT_PATH = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
FONT_BOLD = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Bold.ttf"
BG = (250, 249, 245)
INK = (41, 60, 53)
MUTED = (113, 128, 120)
GREEN = (82, 124, 109)

THUMB_W, THUMB_H = 390, 844
GAP = 28
PAD = 44
LABEL_H = 52
TITLE_H = 96

ROWS = [
    [
        ("myon-en-home-390x844.png", "EN · English"),
        ("myon-ko-home-390x844.png", "KO · 한국어"),
        ("myon-ja-home-390x844.png", "JA · 日本語"),
        ("myon-zh-home-390x844.png", "ZH · 中文"),
    ],
    [
        ("myon-ja-symptom-saved-390x844.png", "JA · 症状（記録を保存した状態）"),
        ("myon-zh-symptom-saved-390x844.png", "ZH · 症状（同一条记录，中文界面）"),
    ],
]


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.truetype(FONT_PATH, size)


def main() -> int:
    cols = max(len(r) for r in ROWS)
    width = PAD * 2 + cols * THUMB_W + (cols - 1) * GAP
    height = TITLE_H + PAD + len(ROWS) * (LABEL_H + THUMB_H) + (len(ROWS) - 1) * GAP + PAD
    canvas = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(canvas)

    title = font(FONT_BOLD, 34)
    sub = font(FONT_PATH, 20)
    label = font(FONT_BOLD, 21)

    draw.text((PAD, 28), "MYON 마이온 — 4개 언어 지원 (EN · KO · JA · ZH)", font=title, fill=INK)
    draw.text(
        (PAD, 70),
        "GitHub Pages 웹앱 · iPhone 뷰포트 390×844 · 언어 선택은 설정 > 언어에서 바꾸고, 다시 열어도 유지됩니다",
        font=sub,
        fill=MUTED,
    )

    y = TITLE_H + PAD
    for row in ROWS:
        row_w = len(row) * THUMB_W + (len(row) - 1) * GAP
        x = (width - row_w) // 2
        for name, caption in row:
            path = SRC / name
            if not path.exists():
                print(f"missing screenshot: {path}", file=sys.stderr)
                return 1
            img = Image.open(path).convert("RGB").resize((THUMB_W, THUMB_H), Image.LANCZOS)
            draw.text((x, y), caption, font=label, fill=GREEN)
            top = y + LABEL_H
            canvas.paste(img, (x, top))
            draw.rectangle([x, top, x + THUMB_W - 1, top + THUMB_H - 1], outline=(224, 231, 223))
            x += THUMB_W + GAP
        y += LABEL_H + THUMB_H + GAP

    OUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(OUT, optimize=True)
    print(f"wrote {OUT} ({width}x{height}, {OUT.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
