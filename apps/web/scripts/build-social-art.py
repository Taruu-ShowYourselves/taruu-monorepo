#!/usr/bin/env python3
"""Compose the social share images from the brand plates in assets/brand-plates.

Two outputs:

  public/og-image.png            1200x630  Open Graph / Twitter card
  public/brand/cover-facebook.png 1640x624 Facebook page cover (2x of 820x312)

The og card keeps its existing typography: only the framed illustration plate is
re-seated, so the Hebrew masthead and headline stay pixel-identical to what
ships today.

    python3 scripts/build-social-art.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

WEB = Path(__file__).resolve().parent.parent
PLATES = WEB / "assets" / "brand-plates"
FONTS = WEB / "assets" / "fonts"
PUBLIC = WEB / "public"

INK = (26, 34, 38)          # --np-ink
RED = (224, 48, 30)         # --np-red
PAPER = (246, 245, 241)     # --np-paper

# The og card's illustration well, measured off the shipped artwork: the plate
# border sits at x 79..545 / y 109..112, and the art bleeds off the bottom edge.
OG_WELL = (84, 113, 540, 612)
PLATE_INSET = 45            # trim the plate's own drawn border before re-framing

COVER = (1640, 624)
COVER_CROP_TOP = 520        # chosen so the noticeboard clears the masthead and feet stay in
MASTHEAD_H = 104
SCRIM_H = 168

TAGLINE = "המנדט הציבורי. עכשיו נמדד."
KICKER = "THE PUBLIC LEDGER"


def heebo(size: int, weight: int = 400) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(str(FONTS / "Heebo[wght].ttf"), size)
    f.set_variation_by_axes([weight])
    return f


def assistant(size: int, weight: int = 400) -> ImageFont.FreeTypeFont:
    f = ImageFont.truetype(str(FONTS / "Assistant[wght].ttf"), size)
    f.set_variation_by_axes([weight])
    return f


def cover_fill(im: Image.Image, box: tuple[int, int]) -> Image.Image:
    """Center-crop to `box`'s aspect, then resize to `box`."""
    w, h = box
    src_w, src_h = im.size
    if src_w / src_h > w / h:
        crop_w = round(src_h * w / h)
        im = im.crop(((src_w - crop_w) // 2, 0, (src_w - crop_w) // 2 + crop_w, src_h))
    else:
        crop_h = round(src_w * h / w)
        im = im.crop((0, (src_h - crop_h) // 2, src_w, (src_h - crop_h) // 2 + crop_h))
    return im.resize((w, h), Image.LANCZOS)


def wordmark(height: int, colour: tuple[int, int, int]) -> Image.Image:
    """The תַּרְאוּ wordmark, lifted as a mask out of the shipped logo badge."""
    badge = Image.open(PUBLIC / "logo600.png").convert("RGBA")
    r, _, _, a = badge.split()
    # Flat fill is #E0301E, ink is white; the red channel spans 224 -> 255.
    lut = [0 if (v - RED[0]) < 3 else round(min((v - RED[0]) / (255 - RED[0]), 1.0) * 255)
           for v in range(256)]
    mask = Image.composite(r.point(lut), Image.new("L", badge.size, 0),
                           a.point(lambda v: 255 if v > 127 else 0))
    mask = mask.crop(mask.getbbox())
    scale = height / mask.height
    mask = mask.resize((round(mask.width * scale), height), Image.LANCZOS)
    tile = Image.new("RGBA", mask.size, (*colour, 0))
    tile.putalpha(mask)
    return tile


def build_og() -> Path:
    card = Image.open(PUBLIC / "og-image.png").convert("RGB")
    plate = Image.open(PLATES / "public-ledger-square.jpg").convert("RGB")
    plate = plate.crop((PLATE_INSET, PLATE_INSET,
                        plate.width - PLATE_INSET, plate.height - PLATE_INSET))

    x0, y0, x1, y1 = OG_WELL
    card.paste(cover_fill(plate, (x1 - x0, y1 - y0)), (x0, y0))

    out = PUBLIC / "og-image.png"
    card.save(out)
    print(f"{out.relative_to(WEB)}  {card.width}x{card.height}  plate re-seated in {OG_WELL}")
    return out


def build_cover() -> Path:
    art = Image.open(PLATES / "town-square-noticeboard-wide.jpg").convert("RGB")
    band = round(art.width * COVER[1] / COVER[0])
    art = art.crop((0, COVER_CROP_TOP, art.width, COVER_CROP_TOP + band))
    canvas = art.resize(COVER, Image.LANCZOS)
    w, h = COVER

    # Bottom scrim so the tagline stays legible over the engraving.
    scrim = Image.new("RGBA", (w, SCRIM_H))
    sd = ImageDraw.Draw(scrim)
    for i in range(SCRIM_H):
        sd.line spacer = None  # placeholder
    return canvas


if __name__ == "__main__":
    build_og()
