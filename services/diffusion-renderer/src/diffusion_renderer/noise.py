"""The starting noise as a field over the document (docs/REAL_TIME_DIFFUSION_UI.md §3).

A page taller than a frame is painted as a column of frames. Painted from
noise of their own, two frames of one material meet as two textures; painted
from crops of one field, the texture agrees across the join. The field is
unbounded: each latent block of ``BLOCK`` x ``BLOCK`` is drawn from its own
seeded generator, so any crop is assembled from the blocks under it and the
same position always yields the same noise. Two fields make the loop the
phase turns around (pipeline.py).
"""

from __future__ import annotations

import math

import torch

# Latent px per block: 512 model px, the model's native side.
BLOCK = 64
# The latent grid's factor: model px per latent px.
GRID = 8
# A block's column-count stride in the seed, past any page width.
_STRIDE = 1 << 20


def block(seed: int, field: int, channels: int, bx: int, by: int) -> torch.Tensor:
    """The noise of one block of one field, on the CPU, deterministic."""
    generator = torch.Generator("cpu").manual_seed(seed + field + 2 * (1 + bx + by * _STRIDE))
    return torch.randn((1, channels, BLOCK, BLOCK), generator=generator)


def crop(
    seed: int, field: int, channels: int, width: int, height: int, origin: tuple[int, int]
) -> torch.Tensor:
    """The field's noise under a frame of `width` x `height` at `origin`, model px on the grid."""
    if origin[0] % GRID or origin[1] % GRID:
        raise ValueError("a frame's origin sits on the latent grid")
    x0, y0 = origin[0] // GRID, origin[1] // GRID
    w, h = width // GRID, height // GRID
    bx0, by0 = x0 // BLOCK, y0 // BLOCK
    bx1, by1 = (x0 + w - 1) // BLOCK, (y0 + h - 1) // BLOCK
    rows = [
        torch.cat([block(seed, field, channels, bx, by) for bx in range(bx0, bx1 + 1)], dim=3)
        for by in range(by0, by1 + 1)
    ]
    field_crop = torch.cat(rows, dim=2)
    left, top = x0 - bx0 * BLOCK, y0 - by0 * BLOCK
    return field_crop[:, :, top : top + h, left : left + w]


def at_phase(first: torch.Tensor, second: torch.Tensor, phase: float) -> torch.Tensor:
    """A point on the loop between two fields: cos·n₀ + sin·n₁ stays a unit Gaussian."""
    angle = 2 * math.pi * phase
    return math.cos(angle) * first + math.sin(angle) * second
