"""A photographic plate through the press (docs/REAL_TIME_DIFFUSION_UI.md §12, bench30).

The site's join section prints three photographs. The model's glyph ink is
binary (bench29), so a plate cannot go in as continuous lightness. A
newspaper's answer is the halftone: dots of one ink whose area carries the
tone. One sheet, one pass: the same photograph as continuous lightness in the
glyph channel, then as halftones at three dot pitches; prints, per arm, the
correlation between the source's tone and the settled print's tone read over
a coarse grid, and the print's tone range.

    uv run python scripts/plate_bench.py --photo <route.webp> --out /tmp/bench30
"""

from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
from PIL import Image, ImageDraw

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.inks import Inks, planes_of, settle
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.surfaces import SURFACE_BY_ID

FRAME = (1024, 512)
INKS = Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=(224, 48, 30))
ARMS: tuple[tuple[str, int | None], ...] = (
    ("continuous", None),
    ("dots8", 8),
    ("dots12", 12),
    ("dots16", 16),
)
MARGIN = 16
READ_CELL = 24


def cover(photo: Image.Image, size: tuple[int, int]) -> Image.Image:
    """The photo scaled to cover `size`, centre-cropped (object-fit: cover)."""
    scale = max(size[0] / photo.width, size[1] / photo.height)
    scaled = photo.resize(
        (round(photo.width * scale), round(photo.height * scale)), Image.Resampling.LANCZOS
    )
    left = (scaled.width - size[0]) // 2
    top = (scaled.height - size[1]) // 2
    return scaled.crop((left, top, left + size[0], top + size[1]))


def halftone(
    draw: ImageDraw.ImageDraw, tone: np.ndarray, origin: tuple[int, int], pitch: int
) -> None:
    """Dots in the glyph ink (G cleared), one per cell, area by the cell's darkness."""
    rows, cols = tone.shape[0] // pitch, tone.shape[1] // pitch
    for row in range(rows):
        for col in range(cols):
            cell = tone[row * pitch : (row + 1) * pitch, col * pitch : (col + 1) * pitch]
            darkness = 1.0 - float(cell.mean()) / 255.0
            radius = (pitch / 2) * np.sqrt(darkness)
            if radius < 1.0:
                continue
            cx = origin[0] + col * pitch + pitch / 2
            cy = origin[1] + row * pitch + pitch / 2
            draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(255, 0, 255))


def guide(photo: Image.Image) -> tuple[Image.Image, list[dict]]:
    sheet = Image.new("RGB", FRAME, (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    column = FRAME[0] // len(ARMS)
    width, height = column - 2 * MARGIN, FRAME[1] - 2 * MARGIN
    plate = np.asarray(cover(photo, (width, height)).convert("L"), np.float32)
    boxes = []
    for index, (name, pitch) in enumerate(ARMS):
        x0, y0 = index * column + MARGIN, MARGIN
        if pitch is None:
            # Lightness straight into the glyph channel: G = tone, R and B full.
            tone = Image.fromarray(plate.astype(np.uint8), mode="L")
            layer = Image.merge(
                "RGB", (Image.new("L", tone.size, 255), tone, Image.new("L", tone.size, 255))
            )
            sheet.paste(layer, (x0, y0))
        else:
            halftone(draw, plate, (x0, y0), pitch)
        boxes.append({"arm": name, "pitch": pitch, "box": (x0, y0, x0 + width, y0 + height)})
    return sheet, boxes, plate


def coarse(image: np.ndarray, cell: int) -> np.ndarray:
    rows, cols = image.shape[0] // cell, image.shape[1] // cell
    return image[: rows * cell, : cols * cell].reshape(rows, cell, cols, cell).mean(axis=(1, 3))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--photo", required=True)
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    surface = SURFACE_BY_ID[args.style]
    renderer = GuideRenderer(RendererConfig.from_env())
    photo = Image.open(args.photo).convert("RGB")
    sheet, boxes, plate = guide(photo)
    sheet.save(out / "guide.png")
    planes = planes_of(sheet)
    frame = renderer.render_glyphs(
        planes, surface.control, 0.0, surface.prompt, surface.glyph_gain, surface.red_gain, INKS
    )
    shown = settle(frame.image, planes.bare, INKS.paper)
    shown.save(out / f"{args.style}.png")
    source = coarse(plate, READ_CELL)
    rows = []
    for box in boxes:
        printed = np.asarray(shown.crop(box["box"]).convert("L"), np.float32)
        read = coarse(printed, READ_CELL)
        corr = float(np.corrcoef(source.ravel(), read.ravel())[0, 1])
        rows.append(
            {
                "arm": box["arm"],
                "pitch": box["pitch"],
                "tone_corr": round(corr, 3),
                "print_p5": round(float(np.percentile(printed, 5)), 1),
                "print_p95": round(float(np.percentile(printed, 95)), 1),
            }
        )
    print(
        json.dumps(
            {
                "style": args.style,
                "source_p5_p95": [
                    round(float(np.percentile(plate, 5)), 1),
                    round(float(np.percentile(plate, 95)), 1),
                ],
                "rows": rows,
            },
            indent=1,
        )
    )


if __name__ == "__main__":
    main()
