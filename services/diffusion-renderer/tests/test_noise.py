import pytest
import torch

from diffusion_renderer.noise import BLOCK, GRID, at_phase, block, crop


def test_a_block_is_the_same_every_time():
    assert torch.equal(block(7, 0, 4, 3, 5), block(7, 0, 4, 3, 5))
    assert not torch.equal(block(7, 0, 4, 3, 5), block(7, 1, 4, 3, 5))
    assert not torch.equal(block(7, 0, 4, 3, 5), block(7, 0, 4, 4, 5))


def test_two_frames_share_the_field_where_they_overlap():
    a = crop(7, 0, 4, 1536, 960, (0, 0))
    b = crop(7, 0, 4, 1536, 960, (0, 512))
    assert a.shape == (1, 4, 120, 192)
    overlap = 512 // GRID
    assert torch.equal(a[:, :, overlap:, :], b[:, :, : 120 - overlap, :])


def test_a_crop_across_blocks_reads_each_block_in_place():
    x0 = BLOCK * GRID - 64
    a = crop(7, 0, 4, 256, 128, (x0, 0))
    left = block(7, 0, 4, 0, 0)[:, :, :16, BLOCK - 8 :]
    right = block(7, 0, 4, 1, 0)[:, :, :16, :24]
    assert torch.equal(a[:, :, :, :8], left)
    assert torch.equal(a[:, :, :, 8:], right)


def test_an_origin_off_the_grid_is_refused():
    with pytest.raises(ValueError):
        crop(7, 0, 4, 256, 128, (4, 0))


def test_the_loop_keeps_unit_variance():
    first, second = block(7, 0, 4, 0, 0), block(7, 1, 4, 0, 0)
    mixed = at_phase(first, second, 0.37)
    assert abs(float(mixed.std()) - 1.0) < 0.05
