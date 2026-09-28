"""Golden fixtures for the client's local print (docs/SITE_DIFFUSION.md §3a).

`restyle.separate_planes` is the definition of the riso print. The web client
prints the same thing on the GPU; its CPU reference is checked against these
fixtures stage by stage - drum, photo, knockout and screen masks exactly, RGB
within one byte. Texture cases (print contract 2) also carry the model's own
frame at its size and the contract's enlargement of it (`generated`), checked
exactly. Blend cases (print contract 3, phase C) carry each blend style's
marks, core and page weight - checked exactly - and the print, RGB within one
byte; a phase D case adds the DOM's own marks, boxes in paint order, and a
phase E case prints material (`restyle.material`) made from a model that
invented type and an object on blank paper. Phase F (print contract 4): a
blend case with a paper carries the material's tone, the paper's print, each
luma's share and the page as kept - checked exactly - and the tone tables
carry sampled rows of `contract.tone_table` and a SHA-256 of the whole.
Lossless: every array is raw bytes, base64.

    uv run python scripts/export_print_goldens.py <out.json>
"""

from __future__ import annotations

import base64
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from diffusion_renderer.contract import (
    CONTRAST_PARTNERS,
    ENCODE_EDGES,
    KEEP_STEPS,
    ROOT_STEPS,
    cube_root,
    inverse_root,
    keep_table,
    tone_table,
    upscale_bilinear,
)
from diffusion_renderer.protocol import InkMap, Palette
from diffusion_renderer.restyle import (
    _LINEAR,
    _RGB_TO_XYZ,
    _TO_WHITE,
    _WHITE,
    _XYZ_TO_RGB,
    blend_planes,
    dominant_tone,
    lightness,
    material,
    paper_print,
    separate_planes,
)
from diffusion_renderer.screen import screen_ranks, screen_tile
from diffusion_renderer.styles import BY_ID

PAPER = (247, 246, 242)
DARK_PAPER = (20, 20, 24)
INK = (25, 24, 22)
RED = (224, 48, 30)
GREEN = (5, 150, 105)
HEBREW_FONTS = ("/System/Library/Fonts/ArialHB.ttc", "/System/Library/Fonts/SFHebrew.ttf")


def b64(array: np.ndarray) -> str:
    return base64.b64encode(np.ascontiguousarray(array).tobytes()).decode()


def font(size: int) -> ImageFont.ImageFont:
    for path in HEBREW_FONTS:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def page(width: int, height: int) -> Image.Image:
    """Paper, antialiased Hebrew, a red button with dark type, a green bar, a photo."""
    image = Image.new("RGB", (width, height), PAPER)
    draw = ImageDraw.Draw(image)
    draw.text((1, 0), "רעננה", fill=INK, font=font(max(8, height // 3)))
    draw.rectangle((width // 2, height // 3, width - 3, height // 3 + 8), fill=RED)
    draw.text((width // 2 + 1, height // 3), "בעד", fill=INK, font=font(8))
    draw.rectangle((2, height - 7, width // 2, height - 4), fill=GREEN)
    draw.rectangle((width // 2 + 3, height // 3 + 5, width // 2 + 5, height // 3 + 7), fill=INK)
    photo = np.linspace(0, 255, 10 * 8, dtype=np.float32).reshape(8, 10)
    plate = np.stack([photo, photo[::-1], photo.T[:8, :8].repeat(2, axis=1)[:, :10]], axis=-1)
    image.paste(Image.fromarray(plate.astype(np.uint8), "RGB"), (width - 12, height - 10))
    return image


def sparse() -> Image.Image:
    """Mostly paper: the knockout's clear area and its block edges."""
    image = Image.new("RGB", (71, 53), PAPER)
    draw = ImageDraw.Draw(image)
    draw.text((30, 2), "שלום", fill=INK, font=font(11))
    draw.point([(5, 40), (6, 40), (64, 50)], fill=INK)
    draw.rectangle((40, 20, 51, 25), fill=RED)
    return image


def quiet() -> Image.Image:
    """What the pixel test cannot see: faint meta type, a disabled control, a
    pale coloured word at nearly the paper's luma - and a panel over the flow,
    with its own title, covering part of the meta line."""
    image = Image.new("RGB", (64, 41), PAPER)
    draw = ImageDraw.Draw(image)
    draw.text((2, 1), "לפני יומיים", fill=(206, 205, 201), font=font(9))
    draw.rectangle((2, 14, 30, 24), outline=(222, 221, 217), fill=(240, 239, 235))
    draw.text((6, 15), "שלח", fill=(196, 195, 191), font=font(8))
    draw.text((34, 15), "בעד", fill=(250, 238, 170), font=font(9))
    draw.rectangle((40, 0, 63, 12), fill=(236, 235, 231))
    draw.text((44, 2), "כותרת", fill=(214, 213, 209), font=font(8))
    return image


# The quiet page's DOM, in paint order: the flow's marks, then the panel over it.
QUIET_MARKS = (
    (1, (1, 1, 50, 11)),  # the meta line runs under the panel
    (1, (2, 14, 29, 11)),  # the disabled control's box
    (1, (33, 15, 20, 10)),  # the pale word's line box
    (0, (40, 0, 24, 13)),  # the panel: an occluder
    (1, (43, 2, 20, 9)),  # its title
)


def thresholds() -> Image.Image:
    """Colours at the edges of phase F's shares: greys either side of where ink
    stops keeping its bytes against the print, a saturated red and a pale
    yellow near the paper's luma, white above the paper - each a line of type
    and a bar, with an antialiased word between."""
    image = Image.new("RGB", (64, 41), PAPER)
    draw = ImageDraw.Draw(image)
    greys = (70, 96, 104, 150, 205, 238)
    for index, grey in enumerate(greys):
        draw.rectangle((2 + 10 * index, 2, 9 + 10 * index, 9), fill=(grey, grey, grey - 2))
    draw.text((2, 12), "אדום", fill=RED, font=font(9))
    draw.text((30, 12), "בעד", fill=(250, 238, 170), font=font(9))
    draw.rectangle((2, 26, 20, 30), fill=(255, 255, 255))
    draw.text((24, 26), "קו", fill=INK, font=font(10))
    return image


def dark() -> Image.Image:
    """A dark page: light type and a pale bar on near-black paper."""
    image = Image.new("RGB", (48, 33), DARK_PAPER)
    draw = ImageDraw.Draw(image)
    draw.text((3, 2), "ערב", fill=(236, 236, 232), font=font(11))
    draw.text((3, 18), "שקט", fill=(120, 122, 128), font=font(9))
    draw.rectangle((30, 20, 44, 26), fill=(52, 54, 60))
    return image


def model(width: int, height: int, seed: int) -> Image.Image:
    """A small stand-in for the model's frame: noise over a diagonal ramp."""
    rng = np.random.default_rng(seed)
    ramp = np.add.outer(np.arange(height), np.arange(width)) * (255 / (width + height))
    noise = rng.integers(-60, 60, (height, width, 3))
    pixels = np.clip(ramp[..., None] + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(pixels, "RGB")


def invented(width: int, height: int, seed: int) -> Image.Image:
    """The model's frame as it goes wrong (phase E): its own paper, two lines of
    type and an object the page does not have, over noise."""
    rng = np.random.default_rng(seed)
    pixels = np.clip(np.array((214, 222, 205)) + rng.integers(-3, 4, (height, width, 3)), 0, 255)
    pixels[1, 1:-2] = pixels[3, 2:-1] = INK
    pixels[height - 4 : height - 1, width // 2 : width // 2 + 4] = (150, 70, 60)
    return Image.fromarray(pixels.astype(np.uint8), "RGB")


def case(name, image, palette, regions, images, origin, cell, keep_luma=1.0, texture=None):
    ink_map = InkMap(regions=tuple(regions), images=tuple(images), origin=origin)
    generated = Image.fromarray(upscale_bilinear(texture, image.size), "RGB") if texture else image
    planes = separate_planes(generated, image, palette, ink_map, cell, keep_luma)
    textured = (
        {
            "model": b64(np.asarray(texture, dtype=np.uint8)),
            "modelWidth": texture.width,
            "modelHeight": texture.height,
            "generated": b64(np.asarray(generated, dtype=np.uint8)),
        }
        if texture
        else {}
    )
    return {
        "name": name,
        "width": image.width,
        "height": image.height,
        "cell": cell,
        "keepLuma": keep_luma,
        "origin": list(origin),
        "palette": {"paper": palette.paper, "ink": palette.ink, "spots": list(palette.spots)},
        "regions": [[drum, *box] for drum, box in regions],
        "images": [list(box) for box in images],
        "page": b64(np.asarray(image, dtype=np.uint8)),
        "drum": b64(planes.drum.astype(np.uint8)),
        "photo": b64(planes.photo.astype(np.uint8)),
        "clear": b64(planes.clear.astype(np.uint8)),
        "screened": b64(planes.screened.astype(np.float32)),
        "amount": b64(planes.amount.astype(np.float32)),
        "rgb": b64(planes.rgb),
        **textured,
    }


def blend_case(name, image, style_id, texture, paper=PAPER, dom=()):
    style = BY_ID[style_id]
    planes = blend_planes(texture, image, style, paper, dom)
    marked = {"domMarks": [[on, *box] for on, box in dom]} if dom else {}
    tone = dominant_tone(np.asarray(texture.convert("RGB")))
    toned = {}
    if paper is not None:
        printed = paper_print(tone, paper, style)
        toned = {
            "tone": tone.tolist(),
            "paperPrint": printed.tolist(),
            "keep": keep_table(paper, (printed,)).tolist(),
        }
    return {
        "name": name,
        "style": style_id,
        "width": image.width,
        "height": image.height,
        "keepLuma": style.keep_luma,
        "keepChroma": style.keep_chroma,
        "chromaHeadroom": style.chroma_headroom,
        "paper": list(paper) if paper else None,
        "page": b64(np.asarray(image, dtype=np.uint8)),
        "model": b64(np.asarray(texture, dtype=np.uint8)),
        "modelWidth": texture.width,
        "modelHeight": texture.height,
        "generated": b64(planes.generated),
        "marks": b64(planes.marks.astype(np.uint8)),
        "core": b64(planes.core.astype(np.uint8)),
        "weight": b64(planes.weight.astype(np.float32)),
        "kept": b64(planes.kept),
        "rgb": b64(planes.rgb),
        **marked,
        **toned,
    }


# Shares whose rows the tone goldens carry whole: the ends, one step, and between.
TONE_ROWS_SAMPLED = (0, 1, KEEP_STEPS // 4, KEEP_STEPS // 2, KEEP_STEPS - 1, KEEP_STEPS)


def tone_golden(paper, printed) -> dict:
    """`contract.tone_table` for one paper and print: sampled rows, and a digest of all."""
    table = tone_table(paper, printed)
    return {
        "paper": list(paper),
        "printed": list(printed),
        "keep": keep_table(paper, (printed,)).tolist(),
        "rows": {str(share): b64(table[:, share]) for share in TONE_ROWS_SAMPLED},
        "sha256": hashlib.sha256(table.tobytes()).hexdigest(),
    }


def roots() -> dict:
    """The contract's roots over the ranges the print takes them on: every
    f(t) of Lab (t past (6/29)^3 to past white) and chroma squares."""
    cube_in = np.linspace((6 / 29) ** 3, 1.1, 4099, dtype=np.float32)
    square_in = np.geomspace(1e-6, 1e5, 4099, dtype=np.float32)
    return {
        "steps": {str(degree): steps for degree, steps in ROOT_STEPS.items()},
        "cubeIn": b64(cube_in),
        "cube": b64(cube_root(cube_in)),
        "squareIn": b64(square_in),
        "inverseSquare": b64(inverse_root(square_in, 2)),
    }


def main(out: str) -> None:
    riso = Palette(paper=PAPER, ink=INK, spots=(RED, GREEN))
    small = page(37, 29)
    w, h = small.size
    button = (1, (w // 2, h // 3, w - 3 - w // 2 + 1, 9))
    bar = (2, (2, h - 7, w // 2 - 1, 4))
    reset = (0, (w // 2 + 2, h // 3 + 2, 3, 3))  # paper inside the spot: overrides it
    plate = (w - 12, h - 10, 10, 8)
    regions = [button, bar, reset]
    cases = [
        case("lines-cell6", small, riso, regions, [plate], (5, 11), 6),
        case("origin-0", small, riso, regions, [plate], (0, 0), 6),
        case("origin-odd", small, riso, regions, [plate], (7, 13), 6),
        case("cell3", small, riso, regions, [plate], (2, 1), 3),
        case("cell1", small, riso, regions, [plate], (0, 0), 1),
        case("cell0", small, riso, regions, [plate], (3, 3), 0),
        case("sparse", sparse(), riso, [(1, (40, 20, 12, 6))], [], (9, 4), 6),
        case("dpr2", page(64, 41), riso, [(1, (30, 12, 30, 12))], [(50, 30, 12, 9)], (0, 274), 6),
        # Spot drum the colour of black ink: page ink on it sits exactly at the midpoint.
        case(
            "midpoint-tie",
            small,
            Palette(paper=PAPER, ink=INK, spots=(INK,)),
            [(1, (0, 0, w, h))],
            [],
            (0, 0),
            6,
        ),
    ]
    big = page(64, 41)
    cases += [
        case("texture-keep09", small, riso, regions, [plate], (5, 11), 6, 0.9, model(13, 10, 1)),
        case("texture-keep0", small, riso, regions, [plate], (0, 0), 6, 0.0, model(9, 7, 2)),
        # A fine screen at an even share: most pixels print differently with the model.
        case("texture-keep05", small, riso, regions, [plate], (2, 1), 3, 0.5, model(11, 8, 4)),
        case(
            "texture-dpr2",
            big,
            riso,
            [(1, (30, 12, 30, 12))],
            [(50, 30, 12, 9)],
            (0, 274),
            6,
            0.9,
            model(23, 15, 3),
        ),
    ]
    blends = [
        blend_case("blend-press", big, "press", model(16, 10, 5)),
        blend_case("blend-clay", big, "clay", model(11, 7, 6)),
        blend_case("blend-woodcut", sparse(), "woodcut", model(9, 7, 7)),
        # No palette sent: edges alone mark the page.
        blend_case("blend-no-paper", small, "clay", model(8, 6, 8), paper=None),
        # A model as wide as the frame: the core and the feather are one pixel.
        blend_case("blend-same-size", small, "press", model(37, 29, 9)),
        # Phase D: the DOM names what the pixel test cannot see.
        blend_case("blend-dom-marks", quiet(), "clay", model(16, 10, 10), dom=QUIET_MARKS),
        # Phase E: what the model invented on blank paper is not in its material.
        blend_case("blend-material", big, "press", material(invented(16, 10, 11), big)),
        # Phase F: colours at the edges of the paper's shares, and a dark page.
        blend_case("blend-thresholds", thresholds(), "clay", model(16, 10, 12)),
        blend_case("blend-dark-paper", dark(), "woodcut", model(12, 8, 13), paper=DARK_PAPER),
    ]
    tones = [
        tone_golden(PAPER, (144, 164, 131)),  # a clay print: darker, greener
        tone_golden((251, 251, 250), (255, 253, 240)),  # a print lighter than the paper
        tone_golden(DARK_PAPER, (40, 44, 40)),  # a dark paper
        tone_golden((255, 128, 0), (0, 200, 255)),  # channels at black and white
    ]
    tiles = {
        str(cell): {"ranks": screen_ranks(cell).ravel().tolist(), "tile": b64(screen_tile(cell))}
        for cell in range(1, 9)
    }
    grey = np.arange(256, dtype=np.uint8)
    greys = Image.fromarray(np.stack([grey, grey, grey], axis=-1)[None, :, :], "RGB")
    body = {
        "generator": "services/diffusion-renderer/scripts/export_print_goldens.py",
        "linear": b64(_LINEAR.astype(np.float32)),
        "greyLightness": b64(lightness(greys)[0].astype(np.float32)),
        "tiles": tiles,
        "cases": cases,
        "encodeEdges": b64(ENCODE_EDGES.astype(np.float32)),
        "lab": {
            "rgbToXyz": b64(_RGB_TO_XYZ.astype(np.float32)),
            "xyzToRgb": b64(_XYZ_TO_RGB.astype(np.float32)),
            "white": b64(_WHITE.astype(np.float32)),
            "toWhite": b64(_TO_WHITE.astype(np.float32)),
        },
        "contrastPartners": CONTRAST_PARTNERS.astype(np.int32).tolist(),
        "roots": roots(),
        "blends": blends,
        "tones": tones,
    }
    Path(out).write_text(json.dumps(body, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main(sys.argv[1])
