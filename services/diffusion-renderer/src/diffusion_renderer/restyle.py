"""Page frame → sketch, and generated frame + page → shown frame (pure).

The sketch ControlNet generates from noise at the model's one step, so it
keeps structure without img2img smear - but it keeps edges only. The page's
own lightness and colour come back afterwards, per style, in CIE Lab: a
generated texture over the page's reading, never a new reading.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageFilter, ImageOps

from .protocol import InkMap, Palette
from .screen import screen_tile
from .styles import Style

# Edge strength (0-255 after FIND_EDGES) at which a pixel becomes a stroke.
EDGE_THRESHOLD = 28


def to_sketch(frame: Image.Image) -> Image.Image:
    """Black strokes on white, from the page's luminance edges."""
    gray = ImageOps.grayscale(frame)
    edges = gray.filter(ImageFilter.FIND_EDGES)
    strokes = edges.point(lambda v: 0 if v >= EDGE_THRESHOLD else 255)
    return Image.merge("RGB", (strokes, strokes, strokes))


# sRGB (D65) <-> CIELAB, vectorised. L is scaled to 0-255 and a/b are signed
# around 0 (grey) - the scale the blend and separation work in.
_RGB_TO_XYZ = np.array(
    [
        [0.4124564, 0.3575761, 0.1804375],
        [0.2126729, 0.7151522, 0.0721750],
        [0.0193339, 0.1191920, 0.9503041],
    ],
    dtype=np.float32,
)
_XYZ_TO_RGB = np.linalg.inv(_RGB_TO_XYZ).astype(np.float32)
_WHITE = _RGB_TO_XYZ.sum(axis=1)
_EPSILON = (6 / 29) ** 3
_L_SCALE = 255 / 100


def _linear_of(srgb: np.ndarray) -> np.ndarray:
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


# 8-bit sRGB -> linear light, once: every pixel is a table lookup. Computed in
# float64 and rounded once, so any implementation with a correct pow agrees
# with it entry for entry (the client's local print builds the same table).
_LINEAR = _linear_of(np.arange(256, dtype=np.float64) / 255).astype(np.float32)


def _f(t: np.ndarray) -> np.ndarray:
    return np.where(t > _EPSILON, np.cbrt(t), t / (3 * (6 / 29) ** 2) + 4 / 29)


def _gamma(linear: np.ndarray) -> np.ndarray:
    linear = np.clip(linear, 0.0, 1.0)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def lightness(image: Image.Image) -> np.ndarray:
    """CIELAB L alone, 0..255 - all separation needs, at a fraction of the cost."""
    linear = _LINEAR[np.asarray(image.convert("RGB"))]
    luminance = linear @ _RGB_TO_XYZ[1]
    return (116 * _f(luminance) - 16) * _L_SCALE


def _to_lab(image: Image.Image) -> np.ndarray:
    """L in 0..255, a/b signed around 0 (grey)."""
    linear = _LINEAR[np.asarray(image.convert("RGB"))]
    shape = linear.shape
    xyz = (linear.reshape(-1, 3) @ _RGB_TO_XYZ.T).reshape(shape) / _WHITE
    f = _f(xyz)
    lab = np.empty_like(xyz)
    lab[..., 0] = (116 * f[..., 1] - 16) * _L_SCALE
    lab[..., 1] = 500 * (f[..., 0] - f[..., 1])
    lab[..., 2] = 200 * (f[..., 1] - f[..., 2])
    return lab


def _from_lab(lab: np.ndarray) -> Image.Image:
    fy = (lab[..., 0] / _L_SCALE + 16) / 116
    f = np.stack([fy + lab[..., 1] / 500, fy, fy - lab[..., 2] / 200], axis=-1)
    xyz = np.where(f > 6 / 29, f**3, 3 * (6 / 29) ** 2 * (f - 4 / 29)) * _WHITE
    shape = xyz.shape
    rgb = _gamma((xyz.reshape(-1, 3) @ _XYZ_TO_RGB.T).reshape(shape))
    return Image.fromarray(np.rint(rgb * 255).astype(np.uint8), mode="RGB")


def blend(generated: Image.Image, page: Image.Image, style: Style) -> Image.Image:
    """Mix the page's lightness and colour back into the generated frame."""
    page = page.convert("RGB").resize(generated.size, Image.Resampling.BILINEAR)
    g, p = _to_lab(generated), _to_lab(page)
    out = g.copy()
    out[..., 0] = (1 - style.keep_luma) * g[..., 0] + style.keep_luma * p[..., 0]
    out[..., 1:] = (1 - style.keep_chroma) * g[..., 1:] + style.keep_chroma * p[..., 1:]
    out[..., 1:] = _bound_chroma(out[..., 1:], p[..., 1:], style.chroma_headroom)
    return _from_lab(out)


def _bound_chroma(mixed: np.ndarray, page: np.ndarray, headroom: float) -> np.ndarray:
    """Cap each pixel's colourfulness at the page's own plus `headroom` (Lab units).

    The generated frame may tint the page but never flood it: grey newsprint
    stays near grey, the site's red stays red.
    """
    chroma = np.hypot(mixed[..., 0], mixed[..., 1])
    limit = np.hypot(page[..., 0], page[..., 1]) + headroom
    scale = np.where(chroma > limit, limit / np.maximum(chroma, 1e-6), 1.0)
    return mixed * scale[..., None]


def _light_of(colour: tuple[int, int, int]) -> float:
    return float(lightness(Image.new("RGB", (1, 1), colour))[0, 0])


def _rgb(colour: tuple[int, int, int]) -> np.ndarray:
    return np.asarray(colour, dtype=np.float32)


def halftone(amount: np.ndarray, cell: int, origin: tuple[int, int] = (0, 0)) -> np.ndarray:
    """Screen a coverage map (0-1) into ink dots, anchored at `origin` of the page."""
    if cell < 1:
        return amount
    tile = screen_tile(cell)
    period = tile.shape[0]
    height, width = amount.shape
    rows = (np.arange(height) + origin[1]) % period
    cols = (np.arange(width) + origin[0]) % period
    return (amount > tile[rows[:, None], cols[None, :]]).astype(np.float32)


def clear_of(ink: np.ndarray, cell: int, origin: tuple[int, int] = (0, 0)) -> np.ndarray:
    """Where texture may print: not within one screen cell of the page's own ink.

    Works on the cell grid - a block is inked if any pixel in it is, and the
    knockout is that block and its neighbours - so the texture stops on whole
    dots, never cuts one in half against a glyph. The grid is anchored at
    `origin` of the page, as the screen is, so scrolling moves it with the page.
    """
    if cell < 1:
        return np.ones(ink.shape, dtype=bool)
    height, width = ink.shape
    oy, ox = origin[1] % cell, origin[0] % cell
    rows, cols = -(-(height + oy) // cell), -(-(width + ox) // cell)
    padded = np.zeros((rows * cell, cols * cell), dtype=bool)
    padded[oy : oy + height, ox : ox + width] = ink
    blocks = padded.reshape(rows, cell, cols, cell).any(axis=(1, 3))
    grown = np.pad(blocks, 1)
    near = np.zeros_like(blocks)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2):
            near |= grown[dy : dy + rows, dx : dx + cols]
    full = np.repeat(np.repeat(near, cell, axis=0), cell, axis=1)
    return ~full[oy : oy + height, ox : ox + width]


def _rasterise(shape: tuple[int, int], ink_map: InkMap) -> tuple[np.ndarray, np.ndarray]:
    """The drum index of every pixel (0 = black), and the photographic mask."""
    height, width = shape
    drum = np.zeros(shape, dtype=np.int16)
    photo = np.zeros(shape, dtype=bool)

    def clip(box: tuple[int, int, int, int]) -> tuple[slice, slice]:
        x, y, w, h = box
        return (
            slice(max(0, y), max(0, min(height, y + h))),
            slice(max(0, x), max(0, min(width, x + w))),
        )

    for index, box in ink_map.regions:
        drum[clip(box)] = index
    for box in ink_map.images:
        photo[clip(box)] = True
    return drum, photo


@dataclass(frozen=True)
class Planes:
    """Every stage of one separation, frame-sized - what a second implementation
    (the client's local print, docs/SITE_DIFFUSION.md §3a) is checked against."""

    drum: np.ndarray  # int16: the drum each pixel prints on, after the midpoint rule
    photo: np.ndarray  # bool: inside a photograph's box
    line: np.ndarray  # float32 0-1: the page's own coverage toward the drum
    tone: np.ndarray  # float32 0-1: the shown frame's coverage toward the drum
    clear: np.ndarray  # bool: texture may print here (not near the page's ink)
    screened: np.ndarray  # float32: the screen's output after knockout
    amount: np.ndarray  # float32 0-1: final coverage
    rgb: np.ndarray  # uint8 (h, w, 3): paper + amount of the drum


def separate_planes(
    generated: Image.Image,
    page: Image.Image,
    palette: Palette,
    ink_map: InkMap,
    cell: int = 0,
    keep_luma: float = 0.0,
) -> Planes:
    """`separate`, stage by stage. See `separate` for what each stage means."""
    page = page.convert("RGB").resize(generated.size, Image.Resampling.BILINEAR)
    page_light = lightness(page)
    # The shown frame's lightness: the page's share kept, the model's the rest.
    shown_light = keep_luma * page_light + (1 - keep_luma) * lightness(generated)
    drum, photo = _rasterise(page_light.shape, ink_map)

    inks = [palette.ink, *palette.spots]
    paper_light = _light_of(palette.paper)
    ink_light = np.asarray([_light_of(ink) for ink in inks], dtype=np.float32)
    # Inside a spot region, what is closer in lightness to black ink than to
    # the spot is black line work on it - dark type on a red button stays type.
    on_spot = drum > 0
    darker = page_light < (ink_light[drum] + ink_light[0]) / 2
    drum = np.where(on_spot & darker, 0, drum)
    drum_light = ink_light[drum]
    drum_rgb = np.stack([_rgb(ink) for ink in inks])[drum]
    span = np.maximum(paper_light - drum_light, 1.0)

    tone = np.clip((paper_light - shown_light) / span, 0.0, 1.0)
    line = np.clip((paper_light - page_light) / span, 0.0, 1.0)
    screened = halftone(np.where(photo, np.maximum(tone, line), tone), cell, ink_map.origin)
    # Type stays clean: texture is knocked out around the page's own ink - any
    # coverage the screen's first level would print.
    first_level = 0.5 / (2 * cell) ** 2 if cell >= 1 else 0.0
    clear = clear_of(line > first_level, cell, ink_map.origin)
    screened = np.where(photo | clear, screened, 0.0)
    # Spot ink goes only where the design put it: a spot drum prints the page's
    # own line work, never the model's texture - that is black ink's.
    amount = np.where(photo, screened, np.where(drum > 0, line, np.maximum(line, screened)))

    paper = _rgb(palette.paper)
    out = paper + amount[..., None] * (drum_rgb - paper)
    rgb = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    return Planes(drum, photo, line, tone, clear, screened, amount, rgb)


def separate(
    generated: Image.Image,
    page: Image.Image,
    palette: Palette,
    ink_map: InkMap,
    cell: int = 0,
    keep_luma: float = 0.0,
) -> Image.Image:
    """Print `shown` through the palette: paper plus coverage of one drum.

    Which drum a pixel prints on comes from the page's DOM (the ink map), never
    from the model and never from guessing at colours - so a red button prints
    red, a green bar green, and nothing else gains a colour. Coverage is the
    darkness toward that drum. Line work keeps the page's own continuous
    coverage (type and rules stay type and rules, anti-aliasing included); the
    model's texture is screened over it in black ink only; photographs are
    screened whole.
    """
    planes = separate_planes(generated, page, palette, ink_map, cell, keep_luma)
    return Image.fromarray(planes.rgb, mode="RGB")
