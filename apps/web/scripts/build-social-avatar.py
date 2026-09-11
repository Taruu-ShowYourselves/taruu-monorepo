#!/usr/bin/env python3
"""Build the square social avatar (Facebook / X / LinkedIn profile picture).

Social platforms crop the avatar to a circle, so the mark is rendered full-bleed
on the brand red -- rounded corners would only be thrown away by the crop, and
they shrink the usable area.

The wordmark is lifted out of `public/logo600.png` as a coverage mask, so this
stays in sync with the shipped logo instead of re-rendering type.

Centering: Hebrew nikud hang well below the letterform block, which drags the
raw bounding box down. Horizontally the mark is bbox-centered; vertically it is
centered on a blend of the letter body and the full bbox (NIKUD_WEIGHT), the
same way type is centered on its x-height rather than its descenders.

    python3 scripts/build-social-avatar.py [--size 1024] [--dy 0]
"""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parent.parent / "public"
SOURCE = PUBLIC / "logo600.png"
OUTPUT = PUBLIC / "brand" / "avatar-social.png"

BRAND_RED = (224, 48, 30)          # --np-red
INK = (255, 255, 255)
MARK_WIDTH_RATIO = 0.58            # wordmark width as a share of the canvas
NIKUD_WEIGHT = 0.35                # 0 = centre the letter body, 1 = centre the full bbox
BODY_GAP = 4                       # px of blank rows that separate body from nikud
NOISE_FLOOR = 8                    # coverage below this is speckle in the flat fill


def coverage_mask(im: Image.Image) -> Image.Image:
    """White-ink coverage of the source badge, 0 = red fill, 255 = ink."""
    im = im.convert("RGBA")
    r, g, b, a = im.split()
    # The art is a pure blend between the red fill and white, so any single
    # channel recovers coverage; green has the widest span (48 -> 255).
    # Values under NOISE_FLOOR are JPEG-ish speckle in the flat fill, not ink.
    lut = [0 if (c := round(min(max((v - BRAND_RED[1]) / (255 - BRAND_RED[1]), 0.0), 1.0) * 255))
           < NOISE_FLOOR else c for v in range(256)]
    mask = g.point(lut)
    # Outside the badge's rounded corners there is no ink, only transparency.
    return Image.composite(mask, Image.new("L", im.size, 0), a.point(lambda v: 255 if v > 127 else 0))


def row_runs(mask: Image.Image, threshold: int = 8) -> list[tuple[int, int]]:
    """Contiguous bands of rows that contain ink."""
    w, h = mask.size
    px = mask.load()
    inked = [any(px[x, y] > threshold for x in range(w)) for y in range(h)]
    runs, start = [], None
    for y, has in enumerate(inked):
        if has and start is None:
            start = y
        elif not has and start is not None:
            runs.append((start, y - 1))
            start = None
    if start is not None:
        runs.append((start, h - 1))
    return [run for run in runs if run[1] - run[0] >= BODY_GAP]


def build(size: int, dy: int) -> Path:
    mask = coverage_mask(Image.open(SOURCE))
    bbox = mask.getbbox()
    if bbox is None:
        raise SystemExit(f"no ink found in {SOURCE}")
    left, top, right, bottom = bbox

    runs = row_runs(mask)
    body_top, body_bottom = runs[0]                       # letterforms; later runs are nikud
    body_centre = (body_top + body_bottom) / 2
    bbox_centre = (top + bottom - 1) / 2
    optical_centre = body_centre + NIKUD_WEIGHT * (bbox_centre - body_centre)

    mark = mask.crop(bbox)
    scale = (size * MARK_WIDTH_RATIO) / mark.width
    mark = mark.resize((round(mark.width * scale), round(mark.height * scale)), Image.LANCZOS)
    # Lanczos on an upscale softens the edge; pull the midtones back to a crisp ramp.
    mark = mark.point(lambda v: 0 if v < 24 else 255 if v > 231 else round((v - 24) * 255 / 207))

    x = round(size / 2 - mark.width / 2)
    y = round(size / 2 - (optical_centre - top) * scale) + dy

    canvas = Image.new("RGB", (size, size), BRAND_RED)
    canvas.paste(Image.new("RGB", mark.size, INK), (x, y), mark)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(OUTPUT)
    print(f"{OUTPUT.relative_to(PUBLIC.parent)}  {size}x{size}  "
          f"mark {mark.width}x{mark.height} at ({x},{y})  optical centre y={optical_centre:.1f}")
    return OUTPUT


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--size", type=int, default=1024)
    ap.add_argument("--dy", type=int, default=0, help="manual vertical nudge in px")
    args = ap.parse_args()
    build(args.size, args.dy)
