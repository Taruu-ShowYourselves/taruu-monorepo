"""Texture rate by model width (docs/SITE_DIFFUSION.md §3a, phase B).

The texture request's whole service cost: sketch, one model step, PNG encode,
for a 16:9 page frame at each candidate width. Medians after warm-up.

    uv run python scripts/bench_texture.py [widths...]
"""

from __future__ import annotations

import statistics
import sys
import time

from PIL import Image, ImageDraw

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.restyle import to_sketch
from diffusion_renderer.server import encode_png, model_sized
from diffusion_renderer.styles import BY_ID

WARM_UP = 3
SAMPLES = 12


def page() -> Image.Image:
    """A display-sized page: columns of type, rules and a spot button."""
    image = Image.new("RGB", (1600, 900), (247, 246, 242))
    draw = ImageDraw.Draw(image)
    for row in range(24):
        for column in range(4):
            x, y = 60 + column * 380, 40 + row * 34
            draw.rectangle((x, y, x + 300 - (row * 7) % 90, y + 12), fill=(25, 24, 22))
    draw.rectangle((1200, 700, 1500, 780), fill=(224, 48, 30))
    return image


def main(widths: list[int]) -> None:
    config = RendererConfig.from_env()
    renderer = GuideRenderer(config)
    style = BY_ID["riso"]
    frame = page()
    for width in widths:
        sized = model_sized(frame, width, config.max_side)
        model, total = [], []
        for index in range(WARM_UP + SAMPLES):
            started = time.perf_counter()
            rendered = renderer.render(to_sketch(sized), style.control, index / 8, style.prompt)
            encode_png(rendered.image.convert("RGB"))
            if index >= WARM_UP:
                model.append(rendered.latency_ms)
                total.append((time.perf_counter() - started) * 1000)
        ms, model_ms = statistics.median(total), statistics.median(model)
        size = f"{sized.size[0]}x{sized.size[1]}"
        print(
            f"{width:>4} px {size}: model {model_ms:.0f} ms,"
            f" with sketch + PNG {ms:.0f} ms -> {1000 / ms:.1f} textures/s"
        )


if __name__ == "__main__":
    main([int(value) for value in sys.argv[1:]] or [256, 384, 512])
