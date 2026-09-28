"""Model time by frame size for the zero-DOM surface (docs/ZERO_DOM.md §2, §10).

Asks a running service, over its WebSocket, for surface frames in one surface
style, of guides this script draws itself - a white frame with a few filled
black shapes, enough for timing - at each size of the §2 table. One warm-up,
then the median of three: the model's own time (the answer's `latencyMs`) and
the round trip. Prints the table as JSON.

    uv run python scripts/zero_dom_bench.py [--url ws://...] [--origin http://...]
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import statistics
import time

from PIL import Image, ImageDraw
from websockets.asyncio.client import ClientConnection, connect

from diffusion_renderer.protocol import pack, unpack

URL = "ws://127.0.0.1:8790/ws"
# An origin the service allows (DIFFUSION_ALLOWED_ORIGINS): the local site.
ORIGIN = "http://localhost:3100"
STYLE = "letterpress"
# The frames §2 measures, (width, height): landscape and portrait at each pixel budget.
SIZES: tuple[tuple[int, int], ...] = (
    (256, 144),
    (384, 216),
    (448, 256),
    (512, 288),
    (224, 480),
    (264, 568),
    (304, 656),
    (640, 400),
    (360, 768),
    (768, 480),
)
WARM_UP = 1
SAMPLES = 3
# Filled shapes in unit coordinates (x0, y0, x1, y1): a headline bar, its line,
# two answer panels, and a disc in each panel.
BARS = ((0.1, 0.08, 0.9, 0.2), (0.1, 0.26, 0.9, 0.28), (0.1, 0.4, 0.45, 0.8), (0.55, 0.4, 0.9, 0.8))
DISCS = ((0.2, 0.5, 0.35, 0.6), (0.65, 0.5, 0.8, 0.6))


def guide(width: int, height: int) -> bytes:
    """A white frame with the shapes drawn at its size, as a PNG."""
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)

    def at(box: tuple[float, float, float, float]) -> tuple[int, int, int, int]:
        x0, y0, x1, y1 = box
        return (round(x0 * width), round(y0 * height), round(x1 * width), round(y1 * height))

    for bar in BARS:
        draw.rectangle(at(bar), fill="black")
    for disc in DISCS:
        draw.ellipse(at(disc), fill="white")
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


async def frame(
    socket: ClientConnection, revision: int, size: tuple[int, int], sketch: bytes
) -> tuple[float, float, object]:
    """One surface frame: the model's time and the round trip, ms, and the prompt
    version that drew it. One request in flight at a time, so the service's
    latest-wins slot never drops one."""
    width, height = size
    header = {
        "type": "render",
        "revision": revision,
        "style": STYLE,
        "scene": f"bench:{width}x{height}",
        "size": [width, height],
        "phase": revision / 8,
    }
    started = time.perf_counter()
    await socket.send(pack(header, sketch))
    reply = await socket.recv()
    elapsed = (time.perf_counter() - started) * 1000
    if not isinstance(reply, bytes):
        raise SystemExit("the service answered with text, not a frame")
    answer, _ = unpack(reply)
    if answer.get("type") != "frame" or answer.get("revision") != revision:
        raise SystemExit(f"no frame for revision {revision}: {answer}")
    if answer.get("style") != STYLE:
        raise SystemExit("the service does not draw surface styles (docs/ZERO_DOM.md §8)")
    latency = answer.get("latencyMs")
    if not isinstance(latency, int | float):
        raise SystemExit(f"frame {revision} carries no model time: {answer}")
    return float(latency), elapsed, answer.get("promptVersion")


async def bench(url: str, origin: str) -> dict[str, object]:
    rows: list[dict[str, object]] = []
    prompt_version: object = None
    revision = 0
    async with connect(url, origin=origin) as socket:
        for size in SIZES:
            sketch = guide(*size)
            model, trip = [], []
            for index in range(WARM_UP + SAMPLES):
                revision += 1
                model_ms, trip_ms, prompt_version = await frame(socket, revision, size, sketch)
                if index >= WARM_UP:
                    model.append(model_ms)
                    trip.append(trip_ms)
            width, height = size
            rows.append(
                {
                    "width": width,
                    "height": height,
                    "pixels": width * height,
                    "modelMs": round(statistics.median(model), 1),
                    "roundTripMs": round(statistics.median(trip), 1),
                }
            )
    return {
        "url": url,
        "style": STYLE,
        "promptVersion": prompt_version,
        "samples": SAMPLES,
        "rows": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default=URL, help=f"the service's WebSocket (default {URL})")
    parser.add_argument("--origin", default=ORIGIN, help=f"the Origin sent (default {ORIGIN})")
    arguments = parser.parse_args()
    print(json.dumps(asyncio.run(bench(arguments.url, arguments.origin)), indent=2))


if __name__ == "__main__":
    main()
