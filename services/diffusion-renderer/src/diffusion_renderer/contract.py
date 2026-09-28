"""The print contract (docs/SITE_DIFFUSION.md §3a): what a client that prints
locally must compute exactly as the service does.

Version 2 adds the model texture: the service returns the model's RGB at the
model's own size, and both implementations enlarge it to the frame with this
one resampling - bilinear on pixel centres, clamped at the edges, in float32,
rounded once to 8 bits (half to even) - before lightness is taken.

Version 3 adds the blend print (phase C): the styles that are not separated
print on the client too, as the page with the model's material laid over it
everywhere but the page's own marks. What a mark is, how far its protection
reaches, and how a colour becomes 8 bits again are defined here, in integers
and tables, so every implementation draws the same boundary. The DOM's own
marks (phase D) are boxes the client measures and sends; with none, the blend
is version 3's.

Version 4 (phase F) prints a blend's paper in the material's tone: where the
page keeps its own pixels - the core and the feather - each pixel is read as
ink over the palette's paper, and the paper under it is replaced by the
paper's print. How much of that replacement a pixel takes (`keep_table`) is an
integer, and what each share does to each channel byte is a table of bytes,
so the replacement is the same bytes on every implementation.

Version 5 (phase G) reads each pixel over its own ground: the DOM's painting
boxes as a plane (`ground_plane`), each ground's page and material tones
measured by lower median on the model's grid (`measure_tones`), and each
ground moved to its own print. The move is integer arithmetic on a
fixed-point grid of linear light (`LIN`, `move_map`, `EDGES`), so a GPU
computes the same bytes as numpy and JS; the texture answer carries no tone.

Version 6 (phase H) knocks a separation's screen out of type by whole dots:
the DOM's marks and the page's ink grown by a guard make the core, and every
dot of the screen (`screen.screen_dots`) that could print a pixel in it
(`screen.screen_reach`) is left out. The rule is ranks, lattice cells and
integers, so every implementation cuts the same dots.

Published with each locally printed style (`Style.public`), so an older client
never asks for a texture it would print differently.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
from PIL import Image

PRINT_CONTRACT = 6

# The least contrast a meaningful mark keeps against what is next to it: WCAG
# 2.x success criterion 1.4.11 (non-text contrast) - the floor below which a
# control's outline or an icon is not expected to be seen at all.
MARK_CONTRAST = 3.0
# WCAG's contrast ratio adds this to both relative luminances (flare).
_FLARE = 0.05


def _axis(source: int, target: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Per output pixel along one axis: the two source pixels and the weight of the second.

    The source position of output pixel p is (p + 1/2) · (source / target) - 1/2,
    in float32, clamped to the source - pixel centres aligned, edges held.
    """
    scale = np.float32(source / target)
    position = (np.arange(target, dtype=np.float32) + np.float32(0.5)) * scale - np.float32(0.5)
    position = np.clip(position, np.float32(0), np.float32(source - 1))
    first = np.floor(position).astype(np.int64)
    second = np.minimum(first + 1, source - 1)
    weight = position - first.astype(np.float32)
    return first, second, weight


def upscale_bilinear(image: Image.Image, size: tuple[int, int]) -> np.ndarray:
    """`image` at `size` (width, height), RGB bytes: the contract's resampling."""
    source = np.asarray(image.convert("RGB"), dtype=np.float32)
    height, width = source.shape[:2]
    x0, x1, fx = _axis(width, size[0])
    y0, y1, fy = _axis(height, size[1])
    fx = fx[None, :, None]
    fy = fy[:, None, None]
    one = np.float32(1)
    top = source[y0][:, x0] * (one - fx) + source[y0][:, x1] * fx
    bottom = source[y1][:, x0] * (one - fx) + source[y1][:, x1] * fx
    out = top * (one - fy) + bottom * fy
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def _decode(srgb: np.ndarray) -> np.ndarray:
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


# 8-bit sRGB -> linear light, once: every pixel is a table lookup. Computed in
# float64 and rounded once, so any implementation with a correct pow agrees
# with it entry for entry (the client's local print builds the same table).
LINEAR = _decode(np.arange(256, dtype=np.float64) / 255).astype(np.float32)

# Linear light -> 8-bit sRGB: byte b's upper edge is the linear value of
# sRGB (b + 1/2) / 255, computed in float64 and rounded once to float32. A
# value encodes to the number of edges strictly below it - a table and a
# count, never a pow, so every implementation lands on the same byte.
ENCODE_EDGES = _decode((np.arange(255, dtype=np.float64) + 0.5) / 255).astype(np.float32)


def encode(linear: np.ndarray) -> np.ndarray:
    """Linear light (float32, any shape) -> sRGB bytes, by `ENCODE_EDGES`."""
    return np.searchsorted(ENCODE_EDGES, linear, side="left").astype(np.uint8)


# Roots by +, - and x alone. A GPU's pow, sqrt and division are approximate
# and differ between devices (GLSL ES 3.00 §4.5.1 bounds their error, it does
# not fix their result); a sum or product of two float32 rounds the same way
# everywhere. So a root is a Newton iteration for x ** (-1/n), seeded from the
# float's bits and stepped in float32 in a fixed order - the same bits on every
# implementation.
_ONE_BITS = 127 << 23  # 1.0f: the exponent bias in place, an empty mantissa
# Reading a float's bits as its log2 is exact at powers of two and low by at
# most this in between: max over m in [0, 1) of log2(1 + m) - m.
_LOG_LINEAR_ERROR = math.log2(1 / math.log(2)) - (1 / math.log(2) - 1)


def _newton_steps(degree: int) -> int:
    """Steps from the bit seed's worst error to below float32's half ulp (float64)."""
    error = 2 ** ((1 + 1 / degree) * _LOG_LINEAR_ERROR) - 1
    steps = 0
    while abs(error) >= 2**-24:
        error = (1 + error) * (degree + 1 - (1 + error) ** degree) / degree - 1
        steps += 1
    return steps


ROOT_STEPS = {degree: _newton_steps(degree) for degree in (2, 3)}


def inverse_root(x: np.ndarray, degree: int) -> np.ndarray:
    """x ** (-1/degree) for positive normal float32 x, by the contract's steps.

    The seed is the float whose bits are ((degree + 1) * ONE) // degree - bits // degree
    (integers); each step is y * ((degree + 1 - x * y**degree) * (1/degree)),
    with y**degree as ((y * y) * y ...).
    """
    x = np.asarray(x, dtype=np.float32)
    bits = x.view(np.int32)
    seed = ((degree + 1) * _ONE_BITS) // degree - bits // degree
    y = seed.astype(np.int32).view(np.float32)
    grow, share = np.float32(degree + 1), np.float32(1 / degree)
    with np.errstate(over="ignore", invalid="ignore"):
        for _ in range(ROOT_STEPS[degree]):
            power = y
            for _ in range(degree - 1):
                power = power * y
            y = y * ((grow - x * power) * share)
    return y


def cube_root(x: np.ndarray) -> np.ndarray:
    """x ** (1/3) for positive normal float32 x: (x * y) * y, y = x ** (-1/3)."""
    x = np.asarray(x, dtype=np.float32)
    y = inverse_root(x, 3)
    return (x * y) * y


def length(square: np.ndarray) -> np.ndarray:
    """The square root of a sum of squares: square * square ** (-1/2); 0 below a normal float."""
    square = np.asarray(square, dtype=np.float32)
    normal = square >= np.finfo(np.float32).tiny
    safe = np.where(normal, square, np.float32(1))
    return np.where(normal, safe * inverse_root(safe, 2), np.float32(0))


def luma(rgb: np.ndarray) -> np.ndarray:
    """ITU-R 601 luma of 8-bit RGB, in integers exactly as Pillow's L conversion."""
    rgb = rgb.astype(np.int32)
    return (rgb[..., 0] * 19595 + rgb[..., 1] * 38470 + rgb[..., 2] * 7471 + 0x8000) >> 16


def _contrast_partners() -> np.ndarray:
    """For each luma, the least luma at least `MARK_CONTRAST` lighter (256: none).

    A luma is read as the grey it prints at (its `LINEAR` entry, the relative
    luminance of that grey); float64 on the float32 table, so every
    implementation builds the same 256 integers.
    """
    light = LINEAR.astype(np.float64) + _FLARE
    partners = np.full(256, 256, dtype=np.int32)
    for dark in range(256):
        lighter = np.flatnonzero(light[dark:] >= MARK_CONTRAST * light[dark])
        if lighter.size:
            partners[dark] = dark + int(lighter[0])
    return partners


# lo and hi (lo <= hi) contrast as a mark does exactly when hi >= PARTNERS[lo].
CONTRAST_PARTNERS = _contrast_partners()


def marks(rgb: np.ndarray, paper: tuple[int, int, int] | None) -> np.ndarray:
    """The page's own marks: pixels a reader is meant to see as drawn.

    A pixel is a mark when its 3x3 neighbourhood (edges held) spans a mark's
    contrast - both sides of every edge, whatever the colours - or when the
    pixel itself contrasts with the paper that way: the whole of a glyph, a
    rule or a filled control, however thick. Integers throughout.
    """
    values = luma(rgb)
    padded = np.pad(values, 1, mode="edge")
    height, width = values.shape
    windows = [padded[dy : dy + height, dx : dx + width] for dy in range(3) for dx in range(3)]
    low, high = np.minimum.reduce(windows), np.maximum.reduce(windows)
    found = high >= CONTRAST_PARTNERS[low]
    if paper is not None:
        ground = int(luma(np.asarray(paper, dtype=np.uint8)[None, None])[0, 0])
        dark, bright = np.minimum(values, ground), np.maximum(values, ground)
        found |= bright >= CONTRAST_PARTNERS[dark]
    return found


def dom_marks(
    shape: tuple[int, int], boxes: Sequence[tuple[int, tuple[int, int, int, int]]]
) -> np.ndarray:
    """The DOM's own marks (phase D) as pixels: its text lines and controls.

    `boxes` are (on, (x, y, width, height)) in paint order: a mark (1) sets its
    box, an occluder (0) - an opaque surface over the flow - clears it, so what
    a dialog or a sticky masthead covers is not marked and what it holds is
    marked again. Clipped to the frame; OR'd into `marks` by the blend.
    """
    height, width = shape
    plane = np.zeros(shape, dtype=bool)
    for on, (x, y, w, h) in boxes:
        rows = slice(max(0, y), max(0, min(height, y + h)))
        cols = slice(max(0, x), max(0, min(width, x + w)))
        plane[rows, cols] = bool(on)
    return plane


# A pixel's share of the paper's replacement is counted in 256ths - the grid
# of an 8-bit coverage - so a share is an integer every implementation holds.
KEEP_BITS = 8
KEEP_STEPS = 1 << KEEP_BITS


def _light_of(colour: Sequence[int]) -> float:
    """A colour's luma, read as the grey it prints at (float64 of the float32 table)."""
    return float(LINEAR[int(luma(np.asarray(colour, dtype=np.uint8)[None, None])[0, 0])])


# The luminance a mark contrasts with as well darker as lighter: (Y + F)^2 =
# (1 + F) F. Paper lighter than this is printed on in ink that absorbs (the
# page's type is darker); darker paper carries light type.
_EVEN_LIGHT = math.sqrt((1 + _FLARE) * _FLARE) - _FLARE


def _absorbs(page: float) -> bool:
    """Whether type on paper of this light absorbs it: the paper is the light end."""
    return page >= _EVEN_LIGHT


def _toward_black(paper: Sequence[int], printed: Sequence[int] | None) -> bool:
    """The end a paper's move scales from: black when its print is no lighter
    than the paper, white when it is - so the move never clips a channel of a
    grey of the paper's colour. Without a print, the paper's own side."""
    page = _light_of(paper)
    return _absorbs(page) if printed is None else _light_of(printed) <= page


def keep_table(paper: Sequence[int], printed: Sequence[int] | None = None) -> np.ndarray:
    """For each luma, the share of the paper's move (`move_map`) a pixel of it takes, in 256ths.

    A pixel is read as ink over the paper by contrast, as marks are: its luma
    as the grey it prints at. It keeps every byte where it reads as a mark
    (`MARK_CONTRAST`, WCAG's flare) against the page's paper and against the
    paper it is printed on (`printed`) - on the dark side the darker of those
    edges, on the light side the lighter - and takes the whole move at the
    paper. Between, the share that lands a grey of the paper's own colour on
    the straight line from the ink's edge (kept) to the paper's print: with
    the move a scaling toward black (`move_map`), Y(1 - s(1 - q/p)) = e +
    (Y - e)(q - e)/(p - e) gives s = t x p/Y, t the straight ramp from the
    edge to the paper, whatever the print q; toward white the same in 1 - Y,
    s = t x (1 - p)/(1 - Y). So such a grey moves toward the print in order
    and never crosses it; a colour off the paper's hue lands near that line.
    Float64 on the float32 table, rounded half up once.
    """
    page = _light_of(paper)
    grounds = [page] if printed is None else [page, _light_of(printed)]
    dark = min((ground + _FLARE) / MARK_CONTRAST - _FLARE for ground in grounds)
    light = max(MARK_CONTRAST * (ground + _FLARE) - _FLARE for ground in grounds)
    levels = LINEAR.astype(np.float64)
    with np.errstate(divide="ignore", invalid="ignore"):
        ramp = np.where(
            levels < page, (levels - dark) / (page - dark), (light - levels) / (light - page)
        )
        toward_black = _toward_black(paper, printed)
        scale = page / levels if toward_black else (1 - page) / (1 - levels)
        share = ramp * scale
    outside = (levels <= dark) | (levels >= light)
    share = np.where(outside, 0.0, np.where(levels == page, 1.0, share))
    return np.floor(np.minimum(share, 1) * KEEP_STEPS + 0.5).astype(np.int32)


# The move's fixed-point grid (phase G): linear light in 2^-GRID_BITS steps.
# A move is `(LIN * (KEEP_STEPS - s) + MAP * s + KEEP_STEPS / 2) >> KEEP_BITS`,
# at most 2^GRID_BITS * KEEP_STEPS + KEEP_STEPS / 2: the finest grid whose
# moves fit a signed 32-bit integer (GLSL ES 3.00 highp int), one bit spare.
GRID_BITS = 31 - 1 - KEEP_BITS
GRID_ONE = 1 << GRID_BITS


def _on_grid(values: np.ndarray) -> np.ndarray:
    """Values in [0, 1] on the grid: float64, rounded half up once."""
    return np.floor(np.asarray(values, dtype=np.float64) * GRID_ONE + 0.5).astype(np.int64)


# Each byte's linear light on the grid, and each byte's upper edge: a value
# encodes to the number of edges strictly below it, as `encode` does.
LIN = _on_grid(LINEAR)
EDGES = _on_grid(ENCODE_EDGES)
# Counting edges in buckets of 2^BUCKET_BITS grid steps: the largest power of
# two within the least gap between edges, so a bucket holds at most one edge.
BUCKET_BITS = int(np.floor(np.log2(np.diff(EDGES).min())))
# For each bucket, the edges below its first value; a value adds one when the
# next edge is below it too - the count `encode_grid` takes, in two lookups.
COARSE = np.searchsorted(
    EDGES, np.arange((GRID_ONE >> BUCKET_BITS) + 1, dtype=np.int64) << BUCKET_BITS, side="left"
).astype(np.int32)


def encode_grid(values: np.ndarray) -> np.ndarray:
    """Grid values (integers, 0 to `GRID_ONE`) -> sRGB bytes, by `EDGES`."""
    return np.searchsorted(EDGES, values, side="left").astype(np.uint8)


def move_map(paper: Sequence[int], printed: Sequence[int]) -> np.ndarray:
    """Per channel and byte, where the whole move takes it, on the grid: (3, 256) int64.

    The paper's replacement scales each channel of linear light toward one
    end, as white-point adaptation does (von Kries): toward black where the
    print is no lighter than the paper (`_toward_black`), c x print/paper -
    black stays, the paper lands on its print, every channel keeps its ratio
    to the paper; toward white the same in 1 - c, so white stays. A channel at
    the end it would be scaled from (paper 0 toward black, 1 toward white) is
    scaled from the other end instead. Clipped to [0, 1]; float64 on the
    float32 table in one fixed order of operations, then on the grid. A pixel
    at share s moves s/256 of the way (`moved`).
    """
    levels = LINEAR.astype(np.float64)[None, :]
    page = LINEAR[np.asarray(paper, dtype=np.uint8)].astype(np.float64)[:, None]
    toned = LINEAR[np.asarray(printed, dtype=np.uint8)].astype(np.float64)[:, None]
    scaled = page > 0 if _toward_black(paper, printed) else page == 1
    with np.errstate(divide="ignore", invalid="ignore"):
        mapped = np.where(
            scaled,
            levels * (toned / page),
            1 - (1 - levels) * ((1 - toned) / (1 - page)),
        )
    return _on_grid(np.clip(mapped, 0, 1))


def moved(rgb: np.ndarray, share: np.ndarray, maps: np.ndarray) -> np.ndarray:
    """Pixels moved by their shares (256ths) toward `move_map`'s values, encoded.

    Integers throughout: `(LIN[b] (256 - s) + MAP[b] s + 128) >> 8`, then the
    count of `EDGES` below. Share 0 is the page's bytes, 256 the map's."""
    rgb = np.asarray(rgb, dtype=np.int64)
    share = np.asarray(share, dtype=np.int64)[..., None]
    target = maps[np.arange(3), rgb]
    value = (LIN[rgb] * (KEEP_STEPS - share) + target * share + KEEP_STEPS // 2) >> KEEP_BITS
    return encode_grid(value)


def recompose(rgb: np.ndarray, keep: np.ndarray, maps: np.ndarray) -> np.ndarray:
    """The page with its paper replaced: each pixel by its share (`keep_table` of
    its luma), moved on the grid (`moved`). Share 0 is the page's bytes."""
    return moved(rgb, keep[luma(rgb)], maps)


# The ground plane (phase G): 0 the root - what no box covers - and each
# distinct ground of a frame by its index; 255 no ground (a photograph).
GROUND_ROOT = 0
GROUND_NONE = 255
MAX_GROUNDS = GROUND_NONE - 1


def ground_plane(
    shape: tuple[int, int], boxes: Sequence[tuple[int, tuple[int, int, int, int]]]
) -> np.ndarray:
    """The DOM's grounds as pixels: (index, (x, y, width, height)) in paint
    order, each box setting its index over what was painted before it,
    clipped to the frame. Everything else is the root."""
    height, width = shape
    plane = np.full(shape, GROUND_ROOT, dtype=np.uint8)
    for index, (x, y, w, h) in boxes:
        rows = slice(max(0, y), max(0, min(height, y + h)))
        cols = slice(max(0, x), max(0, min(width, x + w)))
        plane[rows, cols] = index
    return plane


def _covered(start: int, end: int, size: int, cells: int) -> tuple[int, int, int, int]:
    """Along one axis, the cells a span [start, end) of `size` px covers when
    `size` px are `cells` cells: (whole from, whole to, touched from, touched to),
    each range half-open, in integers."""
    start, end = max(0, start), min(size, end)
    if end <= start:
        return 0, 0, 0, 0
    return (
        -(-start * cells // size),
        end * cells // size,
        start * cells // size,
        -(-end * cells // size),
    )


def footprint_plane(
    frame: tuple[int, int],
    grid: tuple[int, int],
    boxes: Sequence[tuple[int, tuple[int, int, int, int]]],
) -> np.ndarray:
    """The DOM's grounds on a grid of the frame (width, height each): a grid
    pixel takes a ground only where the whole of the frame it covers is that
    ground, and is no ground (`GROUND_NONE`) where it covers more than one -
    so no resampling of the frame that stays within a pixel's footprint mixes
    a foreign ground into its tone. In paint order: a box sets the pixels it
    covers whole, and mixes the ones it touches that were another ground.
    Integers, conservative: a pixel once mixed is mixed until a box covers it."""
    (width, height), (cols, rows) = frame, grid
    plane = np.full((rows, cols), GROUND_ROOT, dtype=np.uint8)
    for index, (x, y, w, h) in boxes:
        x_whole, x_whole_to, x_from, x_to = _covered(x, x + w, width, cols)
        y_whole, y_whole_to, y_from, y_to = _covered(y, y + h, height, rows)
        touched = plane[y_from:y_to, x_from:x_to]
        touched[touched != index] = GROUND_NONE
        plane[y_whole:y_whole_to, x_whole:x_whole_to] = index
    return plane


def nearest_axis(source: int, target: int) -> np.ndarray:
    """Per target pixel along one axis, the source pixel whose span holds its
    centre: floor((2x + 1) source / (2 target)), in integers."""
    return (2 * np.arange(target, dtype=np.int64) + 1) * source // (2 * target)


def nearest(values: np.ndarray, size: tuple[int, int]) -> np.ndarray:
    """`values` (height, width, ...) read at `size` (width, height), nearest."""
    height, width = values.shape[:2]
    rows = nearest_axis(height, size[1])
    cols = nearest_axis(width, size[0])
    return values[rows[:, None], cols[None, :]]


def lower_median(counts: np.ndarray) -> np.ndarray:
    """Of histograms (..., 256), each one's lower median value; -1 when empty."""
    total = counts.sum(axis=-1)
    rank = (total - 1) // 2
    median = (np.cumsum(counts, axis=-1) <= rank[..., None]).sum(axis=-1)
    return np.where(total > 0, median, -1)


Tone = tuple[int, int, int]


def _tone(values: np.ndarray) -> Tone:
    return (int(values[0]), int(values[1]), int(values[2]))


def ground_tones(rgb: np.ndarray, plane: np.ndarray, excluded: np.ndarray) -> dict[int, Tone]:
    """Each ground's tone: the per-channel lower median of its pixels that are
    not `excluded` (edge marks), for every ground with any; none for pixels of
    no ground. Counted, not sorted: 8-bit channels."""
    counted = ~excluded & (plane != GROUND_NONE)
    index = plane[counted].astype(np.int64) * 256
    values = np.asarray(rgb)[counted].astype(np.int64)
    counts = np.stack(
        [
            np.bincount(index + values[:, c], minlength=256 * 256).reshape(256, 256)
            for c in range(3)
        ],
        axis=1,
    )
    medians = lower_median(counts)
    return {int(ground): _tone(medians[ground]) for ground in np.flatnonzero(medians[:, 0] >= 0)}


def whole_tone(rgb: np.ndarray) -> Tone:
    """A frame's dominant tone: each channel's lower median over every pixel."""
    flat = np.asarray(rgb).reshape(-1, 3).astype(np.int64)
    return _tone(lower_median(np.stack([np.bincount(c, minlength=256) for c in flat.T])))


@dataclass(frozen=True)
class MeasuredTones:
    """One texture's measurement (phase G): each ground's tone on the page as
    the model read it and on its material, and each frame's whole tone."""

    page: dict[int, Tone]
    material: dict[int, Tone]
    whole_page: Tone
    whole_material: Tone


def interior(plane: np.ndarray) -> np.ndarray:
    """Pixels whose 3x3 neighbourhood (edges held) is all their own ground: a
    grid pixel across a ground's boundary reads both grounds, and neither's tone."""
    height, width = plane.shape
    padded = np.pad(plane, 1, mode="edge")
    same = np.ones(plane.shape, dtype=bool)
    for dy in range(3):
        for dx in range(3):
            same &= padded[dy : dy + height, dx : dx + width] == plane
    return same


def measure_tones(page: np.ndarray, material: np.ndarray, plane: np.ndarray) -> MeasuredTones:
    """`page` and its grounds' `footprint_plane` on the model's grid, `material`
    at its own size: each ground's tone over its grid pixels that are neither
    edge marks (`marks` without a paper) nor beside another ground or a mixed
    pixel (`interior`: a filter reaching a pixel past its footprint), and over
    the material's pixels whose nearest grid pixel is one of those."""
    excluded = marks(page, None) | ~interior(plane)
    size = (material.shape[1], material.shape[0])
    return MeasuredTones(
        page=ground_tones(page, plane, excluded),
        material=ground_tones(material, nearest(plane, size), nearest(excluded, size)),
        whole_page=whole_tone(page),
        whole_material=whole_tone(material),
    )


def tones_of(measured: MeasuredTones, grounds: Sequence[int]) -> dict[int, tuple[Tone, Tone]]:
    """Each ground's (page, material) tones for a print. A ground the page was
    not measured on reads as the root, and a root not measured as the whole
    frames. A material not measured over a measured ground is phase E's
    fallback: the page's tone shifted by the whole frames' difference, clamped."""
    shift = np.subtract(measured.whole_material, measured.whole_page)

    def material_of(ground: int, page: Tone) -> Tone:
        known = measured.material.get(ground)
        return known if known is not None else _tone(np.clip(np.add(page, shift), 0, 255))

    root_page = measured.page.get(GROUND_ROOT, measured.whole_page)
    root = (root_page, material_of(GROUND_ROOT, root_page))
    out = {}
    for ground in grounds:
        page = measured.page.get(ground)
        out[ground] = root if page is None else (page, material_of(ground, page))
    return out


def reach(frame: tuple[int, int], model: tuple[int, int]) -> tuple[int, int, int, int]:
    """How far the page keeps its marks, and how far material fades in: (rx, ry, fx, fy) px.

    One model pixel covers `frame / model` frame px per axis. The enlarged
    model draws its version of an edge across that pixel, so the page keeps
    half of it on each side of a mark (the core, `r`); material then fades in
    across one whole model pixel (the feather, `f`). Float64, then ceil.
    """
    sx, sy = frame[0] / model[0], frame[1] / model[1]
    return math.ceil(sx / 2), math.ceil(sy / 2), math.ceil(sx), math.ceil(sy)


def _box_max(mask: np.ndarray, rx: int, ry: int) -> np.ndarray:
    """Any `mask` pixel within rx, ry (a rectangle; nothing outside the frame)."""
    height, width = mask.shape
    padded = np.pad(mask, ((ry, ry), (rx, rx)))
    rows = np.zeros((height + 2 * ry, width), dtype=bool)
    for dx in range(2 * rx + 1):
        rows |= padded[:, dx : dx + width]
    out = np.zeros((height, width), dtype=bool)
    for dy in range(2 * ry + 1):
        out |= rows[dy : dy + height]
    return out


def _box_count(mask: np.ndarray, fx: int, fy: int) -> np.ndarray:
    """How many `mask` pixels within fx, fy (integers; nothing outside the frame)."""
    height, width = mask.shape
    padded = np.pad(mask.astype(np.int32), ((fy, fy), (fx, fx)))
    rows = np.zeros((height + 2 * fy, width), dtype=np.int32)
    for dx in range(2 * fx + 1):
        rows += padded[:, dx : dx + width]
    out = np.zeros((height, width), dtype=np.int32)
    for dy in range(2 * fy + 1):
        out += rows[dy : dy + height]
    return out


def protection(
    found: np.ndarray, reaches: tuple[int, int, int, int]
) -> tuple[np.ndarray, np.ndarray]:
    """The core (bool: the page prints as it is) and the page's weight outside it.

    The core is every pixel within the core reach of a mark. Outside it the
    page's weight is the share of core pixels within the feather reach, as
    float32 of an integer count times the float32 reciprocal of the window.
    """
    rx, ry, fx, fy = reaches
    core = _box_max(found, rx, ry)
    count = _box_count(core, fx, fy)
    area = np.float32(1 / ((2 * fx + 1) * (2 * fy + 1)))
    weight = np.where(core, np.float32(1), count.astype(np.float32) * area)
    return core, weight.astype(np.float32)
