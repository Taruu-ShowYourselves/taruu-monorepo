"""The overlap band at a frame join (docs/REAL_TIME_DIFFUSION_UI.md §3, bench23's third arm).

Two frames of one row painted from the document's one noise field (`offset`)
overlap by a band on the latent grid; the band holds the same guide in both.
Asks a running service for both, measures how far the two paintings of the
band disagree (mean |delta|) against the material's own local texture, and
against two paintings from different noise (no offset) - the ghosting §3
measured. Writes the band's two paintings and their blend for the eye.

    uv run python scripts/join_band_bench.py --out /tmp/bench23c [--band 64]
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import pathlib

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps
from websockets.asyncio.client import connect

from diffusion_renderer.protocol import pack, unpack

URL = "ws://127.0.0.1:8790/ws"
ORIGIN = "http://localhost:3100"
FONT = pathlib.Path(__file__).resolve().parents[3] / "packages/design-tokens/fonts/Heebo[wght].ttf"
FRAME = (1024, 512)
LINES = (
    "אנחנו כאן כדי להזכיר לרשויות שהן בשירות הציבור, ותושבים מצביעים",
    "צמחים רעילים שתולים על מדרכות ציבוריות בעיר רעננה ובחולון",
)


def document(width: int, height: int) -> Image.Image:
    """One wide sheet: two lines of Hebrew across it and a rule, in the two inks."""
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.truetype(str(FONT), 64)
    font.set_variation_by_axes([800])
    y = 60
    for line in LINES:
        box = draw.textbbox((0, 0), line, font=font)
        draw.text(
            (width - 40 - (box[2] - box[0]) - box[0], y - box[1]),
            line,
            font=font,
            fill=(255, 0, 255),
        )
        y += (box[3] - box[1]) + 60
    draw.rectangle((40, height - 60, width - 40, height - 56), fill=(255, 0, 255))
    draw.rectangle((width // 2 - 100, 300, width // 2 + 100, 420), fill=(0, 0, 255))
    return image


def png_of(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def texture(frame: Image.Image) -> float:
    """Mean local |delta| of the paper: how much the material varies on its own."""
    grey = ImageOps.grayscale(frame)
    shifted = grey.transform(grey.size, Image.Transform.AFFINE, (1, 0, 1, 0, 1, 0))
    diff = ImageChops.difference(grey, shifted)
    return sum(diff.getdata()) / (grey.width * grey.height)


def mean_abs(a: Image.Image, b: Image.Image) -> float:
    diff = ImageChops.difference(ImageOps.grayscale(a), ImageOps.grayscale(b))
    return sum(diff.getdata()) / (a.width * a.height)


async def render(
    socket, revision: int, guide: Image.Image, offset: tuple[int, int], style: str
) -> Image.Image:
    header = {
        "type": "render",
        "revision": revision,
        "style": style,
        "scene": f"bench23c:{revision}",
        "size": list(guide.size),
        "phase": 0.0,
        "offset": list(offset),
    }
    await socket.send(pack(header, png_of(guide)))
    answer, payload = unpack(await socket.recv())
    if answer.get("type") != "frame":
        raise SystemExit(f"no frame: {answer}")
    return Image.open(io.BytesIO(payload)).convert("RGB")


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default=URL)
    parser.add_argument("--origin", default=ORIGIN)
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--band", type=int, default=64)
    # A bleed: each frame painted past its edge by this much and cropped, so the
    # model's edge tone lands off the frame. The join is then a hard edge.
    parser.add_argument("--bleed", type=int, default=64)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    band = args.band
    width, height = FRAME
    second_x = width - band
    sheet = document(width + second_x, height)
    left = sheet.crop((0, 0, width, height))
    right = sheet.crop((second_x, 0, second_x + width, height))
    async with connect(args.url, origin=args.origin, max_size=None) as socket:
        a = await render(socket, 1, left, (0, 0), args.style)
        b = await render(socket, 2, right, (second_x, 0), args.style)
        b_own_noise = await render(socket, 3, right, (0, 0), args.style)
        # Hard join at x = width with bleed: A painted to width + bleed, B from width - bleed.
        bleed = args.bleed
        a_bled = (
            await render(socket, 4, sheet.crop((0, 0, width + bleed, height)), (0, 0), args.style)
        ).crop((0, 0, width, height))
        b_bled = (
            await render(
                socket,
                5,
                sheet.crop((width - bleed, 0, width - bleed + width, height)),
                (width - bleed, 0),
                args.style,
            )
        ).crop((bleed, 0, width, height))
        a_hard = a
        b_hard = await render(
            socket, 6, sheet.crop((width, 0, width + width - band, height)), (width, 0), args.style
        )
    band_a = a.crop((second_x, 0, width, height))
    band_b = b.crop((0, 0, band, height))
    band_c = b_own_noise.crop((0, 0, band, height))
    blend = Image.blend(band_a, band_b, 0.5)
    strip = Image.new("RGB", (band * 4 + 30, height), "white")
    for index, piece in enumerate((band_a, band_b, blend, band_c)):
        strip.paste(piece, (index * (band + 10), 0))
    strip.save(out / f"{args.style}-band.png")
    joined = Image.new("RGB", (width + second_x, height))
    joined.paste(a, (0, 0))
    joined.paste(b.crop((band, 0, width, height)), (width, 0))
    joined.paste(blend, (second_x, 0))
    joined.save(out / f"{args.style}-joined.png")

    def seam(left_frame: Image.Image, right_frame: Image.Image, columns: int = 8) -> float:
        """Tone step across a hard join: the mean of the columns each side, on grey."""
        lg = ImageOps.grayscale(
            left_frame.crop((left_frame.width - columns, 0, left_frame.width, height))
        )
        rg = ImageOps.grayscale(right_frame.crop((0, 0, columns, height)))
        return abs(sum(lg.getdata()) / (columns * height) - sum(rg.getdata()) / (columns * height))

    hard = Image.new("RGB", (width * 2 - band, height))
    hard.paste(a_hard, (0, 0))
    hard.paste(b_hard, (width, 0))
    hard.save(out / f"{args.style}-hard.png")
    bled = Image.new("RGB", (width * 2 - band, height))
    bled.paste(a_bled, (0, 0))
    bled.paste(b_bled, (width, 0))
    bled.save(out / f"{args.style}-bled.png")
    print(
        json.dumps(
            {
                "seamHard": round(seam(a_hard, b_hard), 1),
                "seamBled": round(seam(a_bled, b_bled), 1),
                "interiorStep": round(
                    seam(
                        a.crop((0, 0, width // 2, height)), a.crop((width // 2, 0, width, height))
                    ),
                    1,
                ),
                "style": args.style,
                "band": band,
                "sharedField": round(mean_abs(band_a, band_b), 1),
                "ownNoise": round(mean_abs(band_a, band_c), 1),
                "texture": round(texture(a), 1),
            },
            indent=1,
        )
    )


if __name__ == "__main__":
    asyncio.run(main())
