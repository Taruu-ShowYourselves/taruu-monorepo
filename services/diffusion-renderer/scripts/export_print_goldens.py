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
invented type and an object on blank paper. Phases F and G (print contract
5): a blend case with a paper carries its ground plane (the DOM's grounds,
boxes in paint order; one root without them), each ground's page and
material tones, its print and every luma's share, and the page as kept -
checked exactly; the move's grid carries its tables, and each move sampled
rows and a SHA-256 of every share's bytes; a measurement case carries a
frame, its plane and a material of another size with the tones measured on
them. Phase H (print contract 6): separation cases carry the DOM's marks
(boxes in paint order, and whether the client clipped them) and the
knockout's core, checked exactly - two lines of type 6 px apart under their
line boxes and a panel over one, whole and clipped. Lossless: every array is
raw bytes, base64.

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
    BUCKET_BITS,
    COARSE,
    CONTRAST_PARTNERS,
    EDGES,
    ENCODE_EDGES,
    GRID_BITS,
    GROUND_NONE,
    KEEP_STEPS,
    LIN,
    ROOT_STEPS,
    cube_root,
    footprint_plane,
    inverse_root,
    keep_table,
    measure_tones,
    move_map,
    moved,
    tones_of,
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


def lines() -> Image.Image:
    """Two lines of type 6 px apart, as a paragraph sets them, and a panel over
    the first line's end with a word of its own."""
    image = Image.new("RGB", (64, 41), PAPER)
    draw = ImageDraw.Draw(image)
    draw.text((3, 3), "שורה, אחת", fill=INK, font=font(10))
    draw.text((3, 22), "ושורה שנייה", fill=INK, font=font(10))
    draw.rectangle((44, 0, 63, 16), fill=(236, 235, 231))
    draw.text((47, 4), "לוח", fill=INK, font=font(8))
    return image


# The two lines' boxes (13 px, 6 apart), the panel over the first and its word.
LINE_MARKS = (
    (1, (2, 2, 58, 13)),
    (1, (2, 21, 58, 13)),
    (0, (44, 0, 20, 17)),
    (1, (46, 3, 16, 10)),
)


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


def case(
    name,
    image,
    palette,
    regions,
    images,
    origin,
    cell,
    keep_luma=1.0,
    texture=None,
    marks=(),
    clipped=False,
):
    ink_map = InkMap(
        regions=tuple(regions),
        images=tuple(images),
        origin=origin,
        marks=tuple(marks),
        marks_clipped=clipped,
    )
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
        "domMarks": [[on, *box] for on, box in marks],
        "marksClipped": clipped,
        "page": b64(np.asarray(image, dtype=np.uint8)),
        "drum": b64(planes.drum.astype(np.uint8)),
        "photo": b64(planes.photo.astype(np.uint8)),
        "core": b64(planes.core.astype(np.uint8)),
        "clear": b64(planes.clear.astype(np.uint8)),
        "screened": b64(planes.screened.astype(np.float32)),
        "amount": b64(planes.amount.astype(np.float32)),
        "rgb": b64(planes.rgb),
        **textured,
    }


def blend_case(name, image, style_id, texture, paper=PAPER, dom=(), grounds=()):
    style = BY_ID[style_id]
    planes = blend_planes(texture, image, style, paper, dom, grounds)
    marked = {"domMarks": [[on, *box] for on, box in dom]} if dom else {}
    toned = {}
    if paper is not None:
        moves = {}
        for ground, (tone, material_tone) in planes.tones.items():
            printed = [int(c) for c in paper_print(material_tone, tone, style)]
            moves[str(ground)] = {
                "page": list(tone),
                "material": list(material_tone),
                "printed": list(printed),
                "keep": keep_table(tone, printed).tolist(),
            }
        toned = {
            "grounds": [[index, *box] for index, box in grounds],
            "ground": b64(planes.ground),
            "moves": moves,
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


# Shares whose rows the move goldens carry whole: the ends, one step, and between.
MOVE_ROWS_SAMPLED = (0, 1, KEEP_STEPS // 4, KEEP_STEPS // 2, KEEP_STEPS - 1, KEEP_STEPS)


def move_golden(paper, printed) -> dict:
    """One ground's move (`contract.move_map`, `contract.moved`): its map on the
    grid, the bytes of sampled shares, and a digest of every share's bytes -
    channel-major, (3, 257, 256)."""
    maps = move_map(paper, printed)
    levels = np.repeat(np.arange(256, dtype=np.uint8)[:, None], 3, axis=1)
    table = np.stack(
        [moved(levels, np.full(256, share), maps).T for share in range(KEEP_STEPS + 1)], axis=1
    )
    return {
        "paper": list(paper),
        "printed": list(printed),
        "keep": keep_table(paper, printed).tolist(),
        "map": b64(maps.astype(np.int32)),
        "rows": {str(share): b64(table[:, share]) for share in MOVE_ROWS_SAMPLED},
        "sha256": hashlib.sha256(np.ascontiguousarray(table).tobytes()).hexdigest(),
    }


WHITE_BODY = (251, 251, 250)
CARD = (238, 236, 228)
BAND = (30, 34, 44)
LIGHT_TYPE = (236, 236, 232)
CARD_BOX, BAND_BOX, CONTROL_BOX, PHOTO_BOX = (
    (8, 8, 80, 48),
    (96, 8, 88, 48),
    (8, 64, 52, 24),
    (120, 64, 60, 28),
)
# Phase G's grounds, in paint order: a card, a dark band, a control, a photograph.
GROUNDS = ((1, CARD_BOX), (2, BAND_BOX), (3, CONTROL_BOX), (GROUND_NONE, PHOTO_BOX))


def grounded() -> Image.Image:
    """A white body under grain, a tinted card with dark type, a dark band with
    light type, a red control with white type, and a photograph."""
    rng = np.random.default_rng(3)
    grain = rng.integers(-2, 3, (96, 192, 1))
    frame = np.clip(np.array(WHITE_BODY) + grain, 0, 255).astype(np.uint8)
    for (x, y, w, h), colour in ((CARD_BOX, CARD), (BAND_BOX, BAND), (CONTROL_BOX, RED)):
        frame[y : y + h, x : x + w] = colour
    frame[20:26, 20:60] = INK
    frame[20:26, 112:168] = LIGHT_TYPE
    frame[72:78, 16:48] = (255, 255, 255)
    x, y, w, h = PHOTO_BOX
    frame[y : y + h, x : x + w] = rng.integers(0, 256, (h, w, 3))
    frame[44:50, 12:84] = INK
    frame[60:62, 70:110] = INK
    return Image.fromarray(frame, "RGB")


def footprint_golden(frame, grid, grounds) -> dict:
    """Phase G's grounds on a grid (`contract.footprint_plane`)."""
    return {
        "frameWidth": frame[0],
        "frameHeight": frame[1],
        "width": grid[0],
        "height": grid[1],
        "grounds": [[index, *box] for index, box in grounds],
        "plane": b64(footprint_plane(frame, grid, grounds)),
    }


def measure_golden(page: Image.Image, grounds, grid, texture: Image.Image) -> dict:
    """Phase G's measurement: a frame on the model's grid, its grounds'
    footprints there, a material of its own size, and the tones measured on them."""
    small = np.asarray(page.resize(grid, Image.Resampling.BOX))
    plane = footprint_plane(page.size, grid, grounds)
    material = np.asarray(texture.convert("RGB"))
    measured = measure_tones(small, material, plane)
    present = sorted({int(g) for g in np.unique(plane)} - {GROUND_NONE} | {5})
    return {
        "frameWidth": page.width,
        "frameHeight": page.height,
        "grounds": [[index, *box] for index, box in grounds],
        "page": b64(small),
        "width": grid[0],
        "height": grid[1],
        "plane": b64(plane),
        "material": b64(material),
        "materialWidth": texture.width,
        "materialHeight": texture.height,
        "pageTones": {str(g): list(t) for g, t in measured.page.items()},
        "materialTones": {str(g): list(t) for g, t in measured.material.items()},
        "wholePage": list(measured.whole_page),
        "wholeMaterial": list(measured.whole_material),
        # A ground the plane does not hold (5) reads as the root.
        "resolved": {
            str(g): [list(p), list(m)] for g, (p, m) in tones_of(measured, present).items()
        },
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
    # Phase H: the screen runs up to the line boxes and between the lines.
    cases += [
        case(
            "lines-marks",
            lines(),
            riso,
            [],
            [],
            (7, 13),
            6,
            0.9,
            model(16, 10, 17),
            marks=LINE_MARKS,
        ),
        case(
            "lines-marks-cell3",
            lines(),
            riso,
            [],
            [],
            (2, 1),
            3,
            0.9,
            model(16, 10, 18),
            marks=LINE_MARKS,
        ),
        case(
            "lines-marks-clipped",
            lines(),
            riso,
            [],
            [],
            (7, 13),
            6,
            0.9,
            model(16, 10, 17),
            marks=LINE_MARKS,
            clipped=True,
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
        # Phase G: each mark on its own ground - a body under grain, a card, a
        # dark band, a red control and a photograph.
        blend_case("blend-grounds", grounded(), "clay", model(48, 24, 14), grounds=GROUNDS),
        blend_case(
            "blend-grounds-woodcut", grounded(), "woodcut", model(40, 20, 15), grounds=GROUNDS
        ),
    ]
    moves = [
        move_golden(PAPER, (144, 164, 131)),  # a clay print: darker, greener
        move_golden((251, 251, 250), (255, 253, 240)),  # a print lighter than the paper
        move_golden(DARK_PAPER, (40, 44, 40)),  # a dark paper
        move_golden((255, 128, 0), (0, 200, 255)),  # channels at black and white
    ]
    # A material a pixel narrower and taller than the grid: the nearest rule both ways.
    measures = [measure_golden(grounded(), GROUNDS, (48, 24), model(47, 25, 16))]
    # Box edges off the grid's lines at an uneven scale, out of the frame, and a
    # ground mixed then covered whole again.
    footprints = [
        footprint_golden((192, 96), (50, 23), GROUNDS),
        footprint_golden(
            (37, 29),
            (11, 9),
            [
                (1, (-3, 2, 20, 40)),
                (2, (5, 5, 3, 3)),
                (1, (3, 3, 9, 9)),
                (GROUND_NONE, (30, 0, 9, 9)),
            ],
        ),
    ]
    grid = {
        "bits": GRID_BITS,
        "bucketBits": BUCKET_BITS,
        "lin": b64(LIN.astype(np.int32)),
        "edges": b64(EDGES.astype(np.int32)),
        "coarse": b64(COARSE.astype(np.int32)),
    }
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
        "grid": grid,
        "moves": moves,
        "measures": measures,
        "footprints": footprints,
    }
    Path(out).write_text(json.dumps(body, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main(sys.argv[1])
