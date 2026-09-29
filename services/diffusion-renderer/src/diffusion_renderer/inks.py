"""The inks of a surface guide (docs/REAL_TIME_DIFFUSION_UI.md §13.1, §13.3;
docs/ZERO_DOM.md §8).

A surface guide is one white sheet, three layers by channel. Multiplied onto
white, a mark clears only its own channels: a cleared red channel is the
layout the ControlNet follows, a cleared green channel the glyph ink, a
cleared blue channel the red drum. A pixel is bare where all three are full.

Pure PIL and numpy - what the model is handed (the look image its encoder
reads, the gain each latent cell takes) and what its frame is settled to
(the row's paper), without the model.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageChops, ImageOps

RGB = tuple[int, int, int]


@dataclass(frozen=True)
class Inks:
    """What a surface prints with: the paper, the glyph ink, the red drum."""

    paper: RGB
    ink: RGB
    red: RGB


@dataclass(frozen=True)
class Planes:
    """A guide's layers, each an `L` image the guide's size.

    `layout` is the red channel as drawn (black strokes on white, what the
    ControlNet reads); `glyphs`, `red` and `bare` are coverages, 255 where
    the glyph ink, the red drum and nothing at all lie.
    """

    layout: Image.Image
    glyphs: Image.Image
    red: Image.Image
    bare: Image.Image

    @property
    def size(self) -> tuple[int, int]:
        return self.layout.size


def planes_of(guide: Image.Image) -> Planes:
    """Split a guide into its layers. An anti-aliased edge is a partial
    coverage in its layer and a partial bareness, so a settle weighs it."""
    layout, green, blue = guide.convert("RGB").split()
    bare = ImageChops.multiply(ImageChops.multiply(layout, green), blue)
    return Planes(layout, ImageOps.invert(green), ImageOps.invert(blue), bare)


def look_of(planes: Planes, inks: Inks, size: tuple[int, int]) -> Image.Image:
    """One image the encoder reads: the paper, the red where the drum prints,
    the glyph ink where the glyphs lie - over the red where both lie, so a
    glyph laid on a red fill prints in the glyph ink (the ink paper's knockouts,
    §13.3; bench32). Its latent difference from the bare paper is what the
    model's denoised latent gains (docs/ZERO_DOM.md §2)."""
    look = Image.new("RGB", size, inks.paper)
    look.paste(inks.red, mask=planes.red.resize(size, Image.Resampling.BILINEAR))
    look.paste(inks.ink, mask=planes.glyphs.resize(size, Image.Resampling.BILINEAR))
    return look


@dataclass(frozen=True)
class Gain:
    """How strongly an ink enters the latent, by how much of a latent cell it
    covers: a stroke's cell holds a diluted difference and needs the boost, a
    fill's cell holds the whole difference and needs none (bench25: at one gain
    a red fill decodes far darker than a red stroke). Graded linearly between."""

    stroke: float
    fill: float

    def at(self, cover: np.ndarray) -> np.ndarray:
        return self.stroke + (self.fill - self.stroke) * cover


def gain_of(planes: Planes, glyph: Gain, red: Gain, cells: tuple[int, int]) -> np.ndarray:
    """How much of the look's latent difference each latent cell takes: the
    glyph gain under glyphs, the red gain under the drum, each graded by its
    coverage of the cell, their coverage-weighted mean where a cell holds both.
    One encoder pass carries both inks (§13.3). Cells under bare paper take
    the glyph stroke gain; the difference there is nil."""
    glyphs = np.asarray(planes.glyphs.resize(cells, Image.Resampling.BOX), np.float32) / 255
    reds = np.asarray(planes.red.resize(cells, Image.Resampling.BOX), np.float32) / 255
    cover = glyphs + reds
    weighted = glyphs * glyph.at(glyphs) + reds * red.at(reds)
    return np.where(
        cover > 0, weighted / np.maximum(cover, np.finfo(np.float32).tiny), glyph.stroke
    )


# The paper's tone is read over an eighth of the frame's shorter side: coarser
# than any grain the materials ask for (a halftone cell is 6 px, a latent cell
# 8), finer than the lighting a frame acquires edge to edge.
SETTLE_SPAN = 8


def _window_sum(plane: np.ndarray, radius: int) -> np.ndarray:
    """Each pixel's sum over the square window of `radius` around it, the
    window clipped at the edges: an integral image, four corners per pixel."""
    height, width = plane.shape
    integral = np.zeros((height + 1, width + 1), np.float64)
    integral[1:, 1:] = plane.cumsum(axis=0).cumsum(axis=1)
    rows = np.arange(height)
    cols = np.arange(width)
    top, bottom = np.clip(rows - radius, 0, height), np.clip(rows + radius + 1, 0, height)
    left, right = np.clip(cols - radius, 0, width), np.clip(cols + radius + 1, 0, width)
    summed = (
        integral[bottom[:, None], right[None, :]]
        - integral[top[:, None], right[None, :]]
        - integral[bottom[:, None], left[None, :]]
        + integral[top[:, None], left[None, :]]
    )
    return summed.astype(np.float32)


def _tone(pixels: np.ndarray, weight: np.ndarray, radius: int) -> np.ndarray | None:
    """A plane's painted tone as a field: its covered pixels' mean over the
    settle window at every pixel, the frame's own mean where none is in
    reach; None where the plane covers nothing."""
    mass = weight.sum()
    if mass == 0:
        return None
    overall = (pixels * weight[..., None]).sum(axis=(0, 1)) / mass
    density = _window_sum(weight, radius)
    tone = (
        np.stack([_window_sum(pixels[..., c] * weight, radius) for c in range(3)], axis=-1)
        / np.maximum(density, np.finfo(np.float32).tiny)[..., None]
    )
    return np.where(density[..., None] > 0, tone, overall)


def settle(frame: Image.Image, planes: Planes, inks: Inks) -> Image.Image:
    """The frame's bare paper, glyph ink and red each brought to its token.

    Two paintings of one paper disagree in tone by tens of grey levels, one
    painting shades across itself (the model's tone follows the frame's
    content, bench23, bench26), and a small mark's laid ink decodes short of
    its token however it is laid (bench34: a period, a pin head, a thin bar).
    Each plane's tone is read as a field - its covered pixels' mean over
    `SETTLE_SPAN` - and every pixel is shifted by the field's distance to the
    token, by the pixel's coverage, the planes partitioning the pixel as the
    look pastes them (a glyph over the red is the glyph's). A shift keeps the
    model's grain, flattens the shading, lands each ink's median on its token
    and brings frames to agree at a join to the texture (§13.1).
    """
    pixels = np.asarray(frame.convert("RGB"), np.float32)
    radius = max(1, min(frame.size) // SETTLE_SPAN)

    def cover(plane: Image.Image) -> np.ndarray:
        return np.asarray(plane.resize(frame.size, Image.Resampling.BILINEAR), np.float32) / 255

    glyphs = cover(planes.glyphs)
    laid = (
        (cover(planes.bare), inks.paper),
        (glyphs, inks.ink),
        (cover(planes.red) * (1.0 - glyphs), inks.red),
    )
    shift = np.zeros_like(pixels)
    for weight, token in laid:
        tone = _tone(pixels, weight, radius)
        if tone is not None:
            shift += (np.asarray(token, np.float32) - tone) * weight[..., None]
    return Image.fromarray(np.clip(np.rint(pixels + shift), 0, 255).astype(np.uint8), mode="RGB")
