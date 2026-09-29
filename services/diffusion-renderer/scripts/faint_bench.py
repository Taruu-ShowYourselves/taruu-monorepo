"""A faint glyph-ink mark (docs/REAL_TIME_DIFFUSION_UI.md §12, bench29).

A veil draws a stroke or a figure in the glyph ink at a partial coverage. Does
the print come out lighter by that coverage, or does the model snap a faint
mark to full ink? One sheet, one pass: a zigzag stroke and a figure at each
coverage, side by side; prints the darkest luminance in each mark's box
against the settled paper.

    uv run python scripts/faint_bench.py --out /tmp/bench29
"""

from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.inks import Inks, planes_of, settle
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.surfaces import SURFACE_BY_ID

FRAME = (1024, 512)
INKS = Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=(224, 48, 30))
COVERAGES = (1.0, 0.5, 0.25, 0.12, 0.07)
FONT_CANDIDATES = (
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
)
STROKE_PX = 9
FIGURE_PX = 72
COLUMN = FRAME[0] // len(COVERAGES)


def glyph_ink(coverage: float) -> tuple[int, int, int]:
    """Magenta at a coverage, as multiply onto white leaves it: G let down by the coverage."""
    return (255, round(255 * (1 - coverage)), 255)


def font() -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in FONT_CANDIDATES:
        try:
            return ImageFont.truetype(path, FIGURE_PX)
        except OSError:
            continue
    return ImageFont.load_default()


def guide() -> tuple[Image.Image, list[dict]]:
    sheet = Image.new("RGB", FRAME, (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    face = font()
    boxes = []
    for index, coverage in enumerate(COVERAGES):
        x0 = index * COLUMN + 20
        x1 = (index + 1) * COLUMN - 20
        ink = glyph_ink(coverage)
        # A zigzag across the column's upper half.
        points = [(x0 + k * (x1 - x0) / 6, 80 if k % 2 else 160) for k in range(7)]
        draw.line(points, fill=ink, width=STROKE_PX, joint="curve")
        # A figure in the lower half.
        draw.text((x0, 300), "7,013", font=face, fill=ink)
        boxes.append(
            {
                "coverage": coverage,
                "stroke": (x0, 70, x1, 170),
                "figure": (x0, 300, x1, 300 + FIGURE_PX + 20),
            }
        )
    return sheet, boxes


def darkest(image: Image.Image, box: tuple[int, int, int, int]) -> float:
    lum = np.asarray(image.crop(box).convert("L"), np.float32)
    return float(np.percentile(lum, 1))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    surface = SURFACE_BY_ID[args.style]
    renderer = GuideRenderer(RendererConfig.from_env())
    sheet, boxes = guide()
    sheet.save(out / "guide.png")
    planes = planes_of(sheet)
    frame = renderer.render_glyphs(
        planes, surface.control, 0.0, surface.prompt, surface.glyph_gain, surface.red_gain, INKS
    )
    shown = settle(frame.image, planes.bare, INKS.paper)
    shown.save(out / f"{args.style}.png")
    paper = float(np.median(np.asarray(shown.crop((0, 200, FRAME[0], 280)).convert("L"))))
    rows = [
        {
            "coverage": box["coverage"],
            "stroke": round(darkest(shown, box["stroke"]), 1),
            "figure": round(darkest(shown, box["figure"]), 1),
        }
        for box in boxes
    ]
    print(json.dumps({"style": args.style, "paper": round(paper, 1), "rows": rows}, indent=1))


if __name__ == "__main__":
    main()
