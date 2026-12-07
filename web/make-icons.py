#!/usr/bin/env python3
"""Generate the MYON PWA icons (home-screen, manifest, favicon) from one design.

Brand: sage green #527C6D, cream #FAF9F5, gold #B08B4F (see docs/index.html).
Run: python3 web/make-icons.py   (writes into web/icons/)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

GREEN = (82, 124, 109)
CREAM = (250, 249, 245)
GOLD = (176, 139, 79)
FONT = "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"
OUT = Path(__file__).resolve().parent / "icons"
OUT.mkdir(parents=True, exist_ok=True)


def draw_icon(size: int) -> Image.Image:
    # Draw large, then downsample for smooth edges.
    s = size * 4
    img = Image.new("RGB", (s, s), GREEN)
    d = ImageDraw.Draw(img)

    # Soft cream glow behind the letter (subtle, keeps the icon warm).
    d.ellipse(
        (int(s * 0.12), int(s * 0.12), int(s * 0.88), int(s * 0.88)),
        fill=(97, 137, 122),
    )

    # “M” wordmark.
    font = ImageFont.truetype(FONT, int(s * 0.60))
    box = d.textbbox((0, 0), "M", font=font)
    w, h = box[2] - box[0], box[3] - box[1]
    x = (s - w) / 2 - box[0]
    y = (s - h) / 2 - box[1] - int(s * 0.045)
    d.text((x, y), "M", font=font, fill=CREAM)

    # Gold dot — the daily “one tap” mark.
    r = int(s * 0.052)
    cx, cy = int(s * 0.5), int(s * 0.80)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=GOLD)

    return img.resize((size, size), Image.LANCZOS)


for name, px in [
    ("icon-1024.png", 1024),
    ("icon-512.png", 512),
    ("icon-192.png", 192),
    ("apple-touch-icon-180.png", 180),
    ("favicon-32.png", 32),
]:
    draw_icon(px).save(OUT / name, optimize=True)
    print("wrote", OUT / name)
