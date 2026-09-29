"""The ink paper (docs/REAL_TIME_DIFFUSION_UI.md §13.3, §13.7; bench32).

The colophon prints paper-coloured glyphs and the same red on the ink paper.
Does the one-step model hold light glyphs at the floor on a dark latent? One
sheet - lines of Hebrew at the floor and the steps above it, a red kicker, a
knockout punched to paper and one with its glyphs printed in the glyph ink
over the red, a rule, bare paper - printed with the ink palette (the ink as
the paper, the paper as the glyph ink) on the paper row, on its dark twin and
on the look rows, the paper row with the paper palette beside them as the
reference. Prints per row the glyph contrast at each ink height (the line's
lightest tenth over the paper around it), the halo the light glyphs cast on
the paper around them, the paper the bare frame settled to against the
token, the paper's grain, the red the drum decoded to, and each knockout's
fill and glyph tone.

With `--drum-ladder`, prints the dark twin at each drum colour and red gain of
a ladder instead: the colour the look lays for the drum against the red it
decodes to.

    uv run python scripts/dark_bench.py --out /tmp/bench32 [--drum-ladder]
"""

from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.inks import RGB, Gain, Inks, Planes, planes_of, settle
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.surfaces import SURFACE_BY_ID, SurfaceStyle

FONT = pathlib.Path(__file__).resolve().parents[3] / "packages/design-tokens/fonts/Heebo[wght].ttf"
WEIGHT = 800
INK_HEIGHTS = (32, 40, 56)
SAMPLE = "אנחנו כאן כדי להזכיר לרשויות"
KICKER = "הירשמו"
FRAME = (1024, 512)
# The site's press palette (packages/design-tokens/src/press.ts): paper, ink, red.
PAPER: RGB = (253, 253, 252)
INK: RGB = (25, 24, 22)
RED: RGB = (224, 48, 30)
LIGHT = Inks(paper=PAPER, ink=INK, red=RED)
# The ink paper: the ink as the paper, the paper as the glyph ink, the same red.
DARK = Inks(paper=INK, ink=PAPER, red=RED)
# The wire values (apps/real-time-diffusion-ui-poc/src/paint/contract.ts): a
# glyph clears G, the red clears B, a mark clears R and G; a glyph on the red
# clears G and B.
GLYPH_INK, RED_INK, MARK_INK, WHITE = (255, 0, 255), (255, 255, 0), (0, 0, 255), (255, 255, 255)
GLYPH_ON_RED = (255, 0, 0)
CELL = 8
# The ring around a line the halo is read over, px in and out from its box.
HALO = (3, 9)
# The drum ladder: what the look lays for the red, and the drum's gains.
DRUMS: tuple[RGB, ...] = ((224, 48, 30), (120, 0, 0), (90, 0, 0), (60, 0, 0))
DRUM_GAINS = ((1.0, 0.7), (1.6, 1.3), (2.0, 1.6), (2.4, 2.0))

Box = tuple[int, int, int, int]


def face(size_px: int) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(str(FONT), size_px)
    font.set_variation_by_axes([WEIGHT])
    return font


def ink_ratio() -> float:
    probe = 200
    box = face(probe).getbbox("אבגדהוזחטיכלמנסעפצקרשת")
    return (box[3] - box[1]) / probe


def guide() -> tuple[Image.Image, dict[str, Box]]:
    image = Image.new("RGB", FRAME, WHITE)
    draw = ImageDraw.Draw(image)
    ratio = ink_ratio()
    boxes: dict[str, Box] = {}
    y = 24
    for ink in INK_HEIGHTS:
        font = face(round(ink / ratio))
        box = draw.textbbox((0, 0), SAMPLE, font=font)
        x = FRAME[0] - 40 - (box[2] - box[0])
        draw.text((x - box[0], y - box[1]), SAMPLE, font=font, fill=GLYPH_INK)
        boxes[f"line{ink}"] = (x, y, x + (box[2] - box[0]), y + (box[3] - box[1]))
        y += (box[3] - box[1]) + 28
    font = face(round(INK_HEIGHTS[0] / ratio))
    box = draw.textbbox((0, 0), KICKER, font=font)
    width, height = box[2] - box[0], box[3] - box[1]
    kicker = (40, 24, 40 + width, 24 + height)
    draw.text((40 - box[0], 24 - box[1]), KICKER, font=font, fill=RED_INK)
    boxes["kicker"] = kicker
    pad = 16
    top = kicker[3] + 24
    for name, glyph in (("punched", WHITE), ("printed", GLYPH_ON_RED)):
        knockout = (40, top, 40 + width + 2 * pad, top + height + 2 * pad)
        draw.rectangle(knockout, fill=RED_INK)
        at = (knockout[0] + pad - box[0], knockout[1] + pad - box[1])
        draw.text(at, KICKER, font=font, fill=glyph)
        boxes[name] = knockout
        top = knockout[3] + 24
    boxes["bare"] = (40, top, 40 + width + 2 * pad, FRAME[1] - 48)
    draw.rectangle((40, FRAME[1] - 20, FRAME[0] - 40, FRAME[1] - 16), fill=MARK_INK)
    return image, boxes


def luminance(frame: Image.Image) -> np.ndarray:
    return np.asarray(frame.convert("L"), np.float32)


def within(field: np.ndarray, box: Box) -> np.ndarray:
    return field[box[1] : box[3], box[0] : box[2]]


def tenth(values: np.ndarray, lightest: bool) -> float:
    flat = np.sort(values.ravel())
    keep = max(1, flat.size // 10)
    return float((flat[-keep:] if lightest else flat[:keep]).mean())


def contrast(lum: np.ndarray, box: Box, light_on_dark: bool) -> float:
    """The line's extreme tenth against the paper just above it."""
    x0, y0, x1, _ = box
    around = float(lum[max(0, y0 - 12) : y0, x0:x1].mean())
    line = within(lum, box)
    return tenth(line, True) - around if light_on_dark else around - tenth(line, False)


def halo(lum: np.ndarray, box: Box, bare: float) -> float:
    """The paper in a ring around the line against the bare paper."""
    x0, y0, x1, y1 = box
    inner, outer = HALO
    ring = np.zeros(lum.shape, bool)
    ring[max(0, y0 - outer) : y1 + outer, max(0, x0 - outer) : x1 + outer] = True
    ring[max(0, y0 - inner) : y1 + inner, max(0, x0 - inner) : x1 + inner] = False
    return float(lum[ring].mean() - bare)


def rgb_of(pixels: np.ndarray) -> RGB:
    mean = pixels.mean(axis=0)
    return (round(mean[0]), round(mean[1]), round(mean[2]))


def pixels_in(frame: Image.Image, box: Box) -> np.ndarray:
    return within(np.asarray(frame.convert("RGB"), np.float32), box).reshape(-1, 3)


def mean_rgb(frame: Image.Image, box: Box) -> RGB:
    return rgb_of(pixels_in(frame, box))


def drum_rgb(frame: Image.Image, box: Box) -> RGB:
    """The reddest tenth of a box: the drum's own colour."""
    pixels = pixels_in(frame, box)
    order = np.argsort(pixels[:, 0] - (pixels[:, 1] + pixels[:, 2]) / 2)[::-1]
    return rgb_of(pixels[order[: max(1, len(order) // 10)]])


def glyph_rgb(frame: Image.Image, box: Box, lightest: bool) -> RGB:
    """A knockout's glyph tone: its lightest tenth (paper or the paper ink) or its darkest."""
    pixels = pixels_in(frame, box)
    order = np.argsort(pixels.sum(axis=1))
    order = order[::-1] if lightest else order
    return rgb_of(pixels[order[: max(1, len(order) // 10)]])


def grain(frame: Image.Image, box: Box) -> float:
    sharp = luminance(frame)
    soft = luminance(frame.filter(ImageFilter.BoxBlur(CELL / 2)))
    return float(np.abs(within(sharp, box) - within(soft, box)).mean())


def print_row(
    renderer: GuideRenderer, planes: Planes, surface: SurfaceStyle, inks: Inks, red_gain: Gain
) -> tuple[Image.Image, float]:
    frame = renderer.render_glyphs(
        planes, surface.control, 0.0, surface.prompt, surface.glyph_gain, red_gain, inks
    )
    return settle(frame.image, planes.bare, inks.paper), frame.latency_ms


def measure(printed: Image.Image, boxes: dict[str, Box], dark: bool) -> dict[str, object]:
    lum = luminance(printed)
    bare = float(within(lum, boxes["bare"]).mean())
    return {
        "paper": mean_rgb(printed, boxes["bare"]),
        "grain": round(grain(printed, boxes["bare"]), 2),
        "contrast": {
            str(ink): round(contrast(lum, boxes[f"line{ink}"], dark), 1) for ink in INK_HEIGHTS
        },
        "halo": {str(ink): round(halo(lum, boxes[f"line{ink}"], bare), 1) for ink in INK_HEIGHTS},
        "kickerRed": drum_rgb(printed, boxes["kicker"]),
        "punched": {
            "fill": drum_rgb(printed, boxes["punched"]),
            "glyphs": glyph_rgb(printed, boxes["punched"], not dark),
        },
        "printed": {
            "fill": drum_rgb(printed, boxes["printed"]),
            "glyphs": glyph_rgb(printed, boxes["printed"], dark),
        },
    }


def drum_ladder(
    renderer: GuideRenderer, planes: Planes, boxes: dict[str, Box], out: pathlib.Path
) -> list[dict[str, object]]:
    twin = SURFACE_BY_ID["letterpress-dark"]
    rows = []
    for drum in DRUMS:
        for stroke, fill in DRUM_GAINS:
            inks = Inks(paper=DARK.paper, ink=DARK.ink, red=drum)
            printed, _ = print_row(renderer, planes, twin, inks, Gain(stroke, fill))
            printed.save(out / f"drum{drum[0]}-{drum[1]}-{drum[2]}-s{stroke}-f{fill}.png")
            rows.append(
                {
                    "drum": drum,
                    "stroke": stroke,
                    "fill": fill,
                    "kickerRed": drum_rgb(printed, boxes["kicker"]),
                    "punchedFill": drum_rgb(printed, boxes["punched"]),
                    "printedFill": drum_rgb(printed, boxes["printed"]),
                    "printedGlyphs": glyph_rgb(printed, boxes["printed"], True),
                }
            )
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", required=True)
    parser.add_argument("--looks", nargs="*", default=["riso-look", "press-look"])
    parser.add_argument("--drum-ladder", action="store_true")
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    renderer = GuideRenderer(RendererConfig.from_env())
    sheet, boxes = guide()
    sheet.save(out / "guide.png")
    planes = planes_of(sheet)
    if args.drum_ladder:
        print(json.dumps({"red": RED, "rows": drum_ladder(renderer, planes, boxes, out)}, indent=1))
        return
    paper, twin = SURFACE_BY_ID["letterpress"], SURFACE_BY_ID["letterpress-dark"]
    rows = [(paper, LIGHT), (paper, DARK), (twin, DARK)]
    rows += [(SURFACE_BY_ID[look], DARK) for look in args.looks]
    results = []
    for surface, inks in rows:
        dark = inks is DARK
        # The twin lays its own drum for the red, as the server does.
        laid = inks if surface.drum is None else Inks(inks.paper, inks.ink, surface.drum)
        printed, ms = print_row(renderer, planes, surface, laid, surface.red_gain)
        tag = f"{surface.id}-{'ink' if dark else 'paper'}"
        printed.save(out / f"{tag}.png")
        results.append(
            {
                "row": surface.id,
                "palette": "ink" if dark else "paper",
                "paperToken": inks.paper,
                "ms": round(ms),
                **measure(printed, boxes, dark),
            }
        )
    print(json.dumps({"frame": FRAME, "red": RED, "rows": results}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
