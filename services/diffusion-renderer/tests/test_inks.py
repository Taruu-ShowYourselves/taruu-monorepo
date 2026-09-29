"""The inks of a surface guide, without the model (docs/REAL_TIME_DIFFUSION_UI.md §13.10)."""

from __future__ import annotations

import numpy as np
import pytest
from PIL import Image

from diffusion_renderer.inks import Gain, Inks, gain_of, look_of, planes_of, settle

INKS = Inks(paper=(238, 232, 218), ink=(25, 24, 22), red=(224, 48, 30))
WHITE, MAGENTA, YELLOW, BLUE = (255, 255, 255), (255, 0, 255), (255, 255, 0), (0, 0, 255)


def guide() -> Image.Image:
    """A 16 x 8 sheet: a glyph box (G cleared), a red box (B cleared), a rule
    (R and G cleared), a knockout - a red fill with a paper hole - and bare paper."""
    sheet = Image.new("RGB", (16, 8), WHITE)
    sheet.paste(MAGENTA, (0, 0, 4, 4))
    sheet.paste(YELLOW, (4, 0, 8, 4))
    sheet.paste(BLUE, (0, 6, 16, 8))
    sheet.paste(YELLOW, (8, 0, 16, 4))
    sheet.paste(WHITE, (11, 1, 13, 3))
    return sheet


def test_a_guide_splits_into_its_three_layers_and_its_bare_paper():
    planes = planes_of(guide())
    assert planes.size == (16, 8)
    # The layout is the red channel as drawn: dark only under the rule.
    assert planes.layout.getpixel((0, 6)) == 0 and planes.layout.getpixel((0, 0)) == 255
    # The glyphs: the glyph box and the rule, not the red.
    assert planes.glyphs.getpixel((0, 0)) == 255 and planes.glyphs.getpixel((0, 6)) == 255
    assert planes.glyphs.getpixel((4, 0)) == 0
    # The red: the red box and the fill, not its hole.
    assert planes.red.getpixel((4, 0)) == 255 and planes.red.getpixel((8, 0)) == 255
    assert planes.red.getpixel((11, 1)) == 0 and planes.red.getpixel((0, 0)) == 0
    # Bare: where nothing lies, the hole included.
    assert planes.bare.getpixel((0, 5)) == 255 and planes.bare.getpixel((11, 1)) == 255
    for x, y in ((0, 0), (4, 0), (0, 6), (8, 0)):
        assert planes.bare.getpixel((x, y)) == 0


def test_an_anti_aliased_edge_is_partly_covered_and_partly_bare():
    sheet = Image.new("RGB", (2, 1), WHITE)
    sheet.putpixel((0, 0), (255, 128, 255))
    planes = planes_of(sheet)
    assert planes.glyphs.getpixel((0, 0)) == 127 and planes.bare.getpixel((0, 0)) == 128


def test_the_look_is_paper_with_the_glyph_ink_and_the_red_where_the_guide_lays_them():
    look = look_of(planes_of(guide()), INKS, (16, 8))
    assert look.getpixel((0, 0)) == INKS.ink
    assert look.getpixel((4, 0)) == INKS.red and look.getpixel((8, 0)) == INKS.red
    assert look.getpixel((0, 6)) == INKS.ink
    # A knockout leaves paper; so does the bare sheet.
    assert look.getpixel((11, 1)) == INKS.paper and look.getpixel((0, 5)) == INKS.paper
    # A glyph laid on the red (G and B cleared) prints in the glyph ink over it.
    sheet = guide()
    sheet.putpixel((9, 1), (255, 0, 0))
    over = look_of(planes_of(sheet), INKS, (16, 8))
    assert over.getpixel((9, 1)) == INKS.ink and over.getpixel((9, 2)) == INKS.red


def test_each_ink_takes_its_own_gain_by_latent_cell_graded_by_its_coverage():
    # Cells of 4 x 4: the glyph box, the red box, the knockout, bare paper.
    glyph, red = Gain(stroke=1.3, fill=1.1), Gain(stroke=1.3, fill=0.7)
    gain = gain_of(planes_of(guide()), glyph, red, (4, 2))
    assert gain.shape == (2, 4)
    # A full cell takes the fill gain.
    assert gain[0, 0] == pytest.approx(1.1) and gain[0, 1] == pytest.approx(0.7)
    # The knockout cell is red but for its hole's two pixels: that far from
    # the stroke gain to the fill gain; the paper weighs nothing.
    assert gain[0, 2] == pytest.approx(1.3 + (0.7 - 1.3) * (14 / 16), abs=1e-2)
    # The rule covers half of every cell in its row: halfway between the
    # glyph gains, however bare the rest of the cell.
    assert gain[1, 0] == pytest.approx(1.2, abs=1e-2) and gain[1, 3] == pytest.approx(1.2, abs=1e-2)
    # Bare cells take the glyph stroke gain; the look's difference there is nil.
    blank = gain_of(planes_of(Image.new("RGB", (8, 8), WHITE)), glyph, red, (2, 2))
    assert (blank == np.float32(1.3)).all()


def test_a_settle_brings_the_bare_pixels_to_the_paper_and_leaves_the_ink():
    planes = planes_of(guide())
    # The model painted a cooler, lighter paper and black ink.
    frame = Image.new("RGB", (16, 8), (250, 250, 250))
    frame.paste((10, 10, 10), (0, 0, 4, 4))
    settled = np.asarray(settle(frame, planes.bare, INKS.paper), np.int32)
    bare = np.asarray(planes.bare, np.int32) == 255
    assert np.abs(settled[bare] - np.asarray(INKS.paper)).max() <= 1
    assert (settled[0:4, 0:4] == 10).all()


def test_a_settle_keeps_the_papers_texture_and_a_full_bleed_frame_as_painted():
    planes = planes_of(guide())
    frame = Image.new("RGB", (16, 8), (200, 200, 200))
    frame.putpixel((0, 5), (180, 180, 180))
    settled = np.asarray(settle(frame, planes.bare, INKS.paper), np.int32)
    # Darker stays darker by the same gain: the grain survives the settle.
    assert (settled[5, 0] < settled[5, 1]).all()
    # Nothing bare: nothing to settle against.
    full = Image.new("RGB", (16, 8), YELLOW)
    assert settle(frame, planes_of(full).bare, INKS.paper) is frame


def test_a_settle_flattens_the_papers_shading_across_the_frame():
    # Bare everywhere, shaded left to right: both sides land on the paper.
    sheet = Image.new("RGB", (64, 16), WHITE)
    ramp = np.tile(np.linspace(200, 240, 64, dtype=np.float32), (16, 1))
    frame = Image.fromarray(np.stack([ramp] * 3, axis=-1).astype(np.uint8), mode="RGB")
    settled = np.asarray(settle(frame, planes_of(sheet).bare, INKS.paper), np.int32)
    assert np.abs(settled[:, :8] - np.asarray(INKS.paper)).max() <= 2
    assert np.abs(settled[:, -8:] - np.asarray(INKS.paper)).max() <= 2


def test_a_settle_weighs_an_edge_by_its_bareness():
    sheet = Image.new("RGB", (2, 1), WHITE)
    sheet.putpixel((0, 0), (255, 0, 255))
    frame = Image.new("RGB", (2, 1), (200, 200, 200))
    settled = settle(frame, planes_of(sheet).bare, (240, 240, 240))
    assert settled.getpixel((0, 0)) == (200, 200, 200) and settled.getpixel((1, 0)) == (
        240,
        240,
        240,
    )
