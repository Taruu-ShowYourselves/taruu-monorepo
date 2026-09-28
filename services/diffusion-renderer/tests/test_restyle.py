import io

import numpy as np
import pytest
from PIL import Image

from diffusion_renderer.contract import (
    CONTRAST_PARTNERS,
    KEEP_STEPS,
    LINEAR,
    MARK_CONTRAST,
    PRINT_CONTRACT,
    ROOT_STEPS,
    cube_root,
    dom_marks,
    encode,
    inverse_root,
    keep_table,
    length,
    luma,
    marks,
    reach,
    recompose,
    tone_table,
    upscale_bilinear,
)
from diffusion_renderer.protocol import (
    MAX_HEADER_BYTES,
    MAX_MAP_BOXES,
    InkMap,
    Palette,
    ProtocolError,
    RestyleRequest,
    TextureRequest,
    pack,
    parse_request,
)
from diffusion_renderer.restyle import (
    SSIM_C2,
    agreement,
    blend,
    blend_planes,
    dominant_tone,
    halftone,
    material,
    paper_print,
    screen_tile,
    separate,
    to_sketch,
)
from diffusion_renderer.screen import screen_ranks
from diffusion_renderer.server import check_request
from diffusion_renderer.styles import BY_ID, DEFAULT_STYLE, STYLES, Style


def jpeg(width: int, height: int, colour=(200, 40, 40)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), colour).save(buffer, format="JPEG")
    return buffer.getvalue()


def test_style_table_is_well_formed():
    assert DEFAULT_STYLE in BY_ID
    assert len(BY_ID) == len(STYLES)
    for style in STYLES:
        assert 0 <= style.keep_luma <= 1
        assert 0 <= style.keep_chroma <= 1
        assert style.chroma_headroom >= 0
        assert 0 < style.control <= 2
        terms = {"contract": PRINT_CONTRACT, "textureWidth": 256}
        if style.separation:
            ranks = screen_ranks(style.halftone_cell).ravel().tolist()
            cell, keep = style.halftone_cell, style.keep_luma
            printed = {"kind": "separate", "cell": cell, "keepLuma": keep, "ranks": ranks}
        else:
            printed = {
                "kind": "blend",
                "keepLuma": style.keep_luma,
                "keepChroma": style.keep_chroma,
                "chromaHeadroom": style.chroma_headroom,
            }
        label = {"he": style.label_he, "en": style.label_en}
        row = {"id": style.id, "label": label, "print": {**printed, **terms}}
        assert style.public(256) == row


def test_press_keeps_more_of_the_page_than_clay():
    press, clay = BY_ID["press"], BY_ID["clay"]
    assert press.keep_luma > clay.keep_luma
    assert press.keep_chroma > clay.keep_chroma
    assert press.chroma_headroom < clay.chroma_headroom


def test_sketch_is_strokes_on_white_at_edges():
    page = Image.new("RGB", (32, 32), (255, 255, 255))
    page.paste((0, 0, 0), (8, 8, 24, 24))
    sketch = to_sketch(page).convert("L")
    assert sketch.getpixel((2, 2)) == 255
    assert min(sketch.getpixel((x, 16)) for x in (7, 8)) == 0
    assert sketch.getpixel((16, 16)) == 255


def blank_style(keep_luma: float, keep_chroma: float, headroom: float = 255.0) -> Style:
    return Style("t", "t", "t", "p", 1.0, keep_luma, keep_chroma, headroom)


def test_blend_extremes_return_either_image():
    generated = Image.new("RGB", (16, 16), (20, 200, 20))
    page = Image.new("RGB", (16, 16), (200, 20, 20))
    as_page = blend(generated, page, blank_style(1, 1)).getpixel((4, 4))
    as_generated = blend(generated, page, blank_style(0, 0)).getpixel((4, 4))
    assert all(abs(a - b) <= 3 for a, b in zip(as_page, (200, 20, 20), strict=True))
    assert all(abs(a - b) <= 3 for a, b in zip(as_generated, (20, 200, 20), strict=True))


def test_blend_never_floods_grey_paper_with_generated_colour():
    generated = Image.new("RGB", (16, 16), (255, 0, 200))
    paper = Image.new("RGB", (16, 16), (128, 128, 128))
    r, g, b = blend(generated, paper, blank_style(1, 0, headroom=0)).getpixel((4, 4))
    assert max(r, g, b) - min(r, g, b) <= 3


def test_blend_keeps_the_pages_own_colour_under_the_bound():
    generated = Image.new("RGB", (16, 16), (128, 128, 128))
    red = Image.new("RGB", (16, 16), (200, 20, 20))
    shown = blend(generated, red, blank_style(1, 1, headroom=0)).getpixel((4, 4))
    assert all(abs(a - b) <= 3 for a, b in zip(shown, (200, 20, 20), strict=True))


def test_parses_a_restyle_request():
    request = parse_request(pack({"type": "restyle", "revision": 4, "style": "clay"}, jpeg(8, 8)))
    assert isinstance(request, RestyleRequest)
    assert (request.revision, request.style, request.phase) == (4, "clay", 0.0)


@pytest.mark.parametrize(
    "header,payload",
    [
        ({"type": "restyle", "revision": 1, "style": ""}, jpeg(8, 8)),
        ({"type": "restyle", "revision": 1}, jpeg(8, 8)),
        ({"type": "restyle", "revision": 1, "style": "press"}, b"\x89PNG not a jpeg"),
    ],
)
def test_refuses_malformed_restyle_requests(header, payload):
    with pytest.raises(ProtocolError):
        parse_request(pack(header, payload))


def test_check_request_refuses_unknown_styles_and_oversized_frames():
    unknown = RestyleRequest(revision=1, style="nope", phase=0.0, frame_jpeg=jpeg(8, 8))
    with pytest.raises(ProtocolError):
        check_request(unknown, 64)
    huge = RestyleRequest(revision=1, style="press", phase=0.0, frame_jpeg=jpeg(128, 8))
    with pytest.raises(ProtocolError):
        check_request(huge, 64)
    check_request(RestyleRequest(1, "press", 0.0, jpeg(32, 16)), 64)


@pytest.mark.parametrize("colour", [(20, 200, 20), (20, 20, 200), (200, 20, 20), (128, 128, 128)])
def test_half_blend_of_opposite_hues_never_wraps(colour):
    """a/b are signed: mixing a negative hue with a positive one lands between them."""
    page = Image.new("RGB", (8, 8), colour)
    opposite = Image.new("RGB", (8, 8), tuple(255 - c for c in colour))
    r, g, b = blend(opposite, page, blank_style(0.5, 0.5)).getpixel((2, 2))
    assert max(r, g, b) - min(r, g, b) <= max(colour) - min(colour)


PAPER, INK, RED, GREEN = (247, 246, 242), (25, 24, 22), (224, 48, 30), (5, 150, 105)
PALETTE = Palette(paper=PAPER, ink=INK, spots=(RED, GREEN))
EVERYWHERE = (0, 0, 64, 64)


def near(a: tuple[int, ...], b: tuple[int, ...], tolerance: int = 12) -> bool:
    return all(abs(x - y) <= tolerance for x, y in zip(a, b, strict=True))


def page_of(colour: tuple[int, int, int], size: int = 64) -> Image.Image:
    return Image.new("RGB", (size, size), colour)


def ink_map(*regions: tuple[int, tuple[int, int, int, int]], images=()) -> InkMap:
    return InkMap(regions=tuple(regions), images=tuple(images))


def test_each_region_prints_on_the_drum_the_dom_names():
    for drum, colour in ((0, INK), (1, RED), (2, GREEN)):
        page = page_of(colour)
        printed = separate(page, page, PALETTE, ink_map((drum, EVERYWHERE))).getpixel((8, 8))
        assert near(printed, colour), (colour, printed)


def test_paper_prints_paper():
    page = page_of(PAPER)
    assert near(separate(page, page, PALETTE, ink_map()).getpixel((8, 8)), PAPER)


def test_the_model_never_chooses_a_drum():
    """A neon frame over a black-drum page prints black and paper only."""
    neon, page = page_of((255, 0, 200)), page_of((128, 128, 128))
    r, g, b = separate(neon, page, PALETTE, ink_map(), cell=4).getpixel((8, 8))
    assert max(r, g, b) - min(r, g, b) <= 12


def test_a_red_drum_keeps_an_antialiased_edge_red_and_continuous():
    edges = [
        tuple(round(p + (r - p) * t) for p, r in zip(PAPER, RED, strict=True)) for t in (0.3, 0.6)
    ]
    printed = [
        separate(page_of(edge), page_of(edge), PALETTE, ink_map((1, EVERYWHERE))).getpixel((8, 8))
        for edge in edges
    ]
    for r, g, b in printed:
        assert r > g and r > b
    assert printed[0][1] > printed[1][1]  # lighter edge, lighter print: no step


def test_dark_type_on_a_spot_region_prints_black():
    button = page_of(RED)
    button.paste(INK, (0, 0, 32, 64))  # black glyphs over half the button
    printed = separate(button, button, PALETTE, ink_map((1, EVERYWHERE)))
    assert near(printed.getpixel((8, 8)), INK)
    assert near(printed.getpixel((48, 8)), RED)


def test_spot_drums_carry_no_model_texture():
    """Paper inside a red text box stays paper, however dark the model paints it."""
    dark_model, paper_page = page_of((90, 90, 90)), page_of(PAPER)
    printed = separate(dark_model, paper_page, PALETTE, ink_map((1, EVERYWHERE)), cell=4)
    assert near(printed.getpixel((8, 8)), PAPER)
    black = separate(dark_model, paper_page, PALETTE, ink_map(), cell=4)
    assert any(near(p, INK, 20) for p in np.asarray(black).reshape(-1, 3).tolist())


def test_texture_keeps_clear_of_type():
    from diffusion_renderer.restyle import clear_of

    ink = np.zeros((48, 48), dtype=bool)
    ink[20, 20] = True
    clear = clear_of(ink, cell=6)
    assert not clear[20, 20] and not clear[13, 13]  # its block and the neighbours
    assert clear[0, 47] and clear[47, 0]  # far away
    assert clear_of(np.zeros((5, 7), dtype=bool), cell=6).all()


def test_later_regions_override_earlier_ones():
    page = page_of(RED)
    both = ink_map((1, EVERYWHERE), (0, (0, 0, 32, 64)))
    printed = separate(page, page, PALETTE, both)
    r, g, b = printed.getpixel((8, 8))
    assert max(r, g, b) - min(r, g, b) <= 12  # the later black region wins
    assert near(printed.getpixel((48, 8)), RED)


def test_photographs_are_screened_to_ink_or_paper():
    page = page_of((110, 110, 110))
    printed = separate(page, page, PALETTE, ink_map(images=[EVERYWHERE]), cell=4)
    pixels = [tuple(int(c) for c in p) for p in np.asarray(printed).reshape(-1, 3)]
    assert all(near(p, INK, 20) or near(p, PAPER, 20) for p in pixels)
    assert any(near(p, INK, 20) for p in pixels) and any(near(p, PAPER, 20) for p in pixels)


@pytest.mark.parametrize("tone", [0.0, 0.01, 0.2, 0.5, 0.8, 0.99, 1.0])
def test_halftone_tracks_the_tone_with_exact_endpoints(tone):
    screen = halftone(np.full((64, 64), tone, dtype=np.float32), cell=4)
    assert set(np.unique(screen)) <= {0.0, 1.0}
    assert abs(float(screen.mean()) - tone) <= 1 / screen_tile(4).size + 1e-6
    if tone in (0.0, 1.0):
        assert float(screen.mean()) == tone


def test_halftone_is_anchored_to_the_page():
    tone = np.full((32, 32), 0.4, dtype=np.float32)
    here = halftone(tone, cell=4, origin=(0, 0))
    scrolled = halftone(tone, cell=4, origin=(0, 3))
    assert np.array_equal(here[3:], scrolled[:-3])


def test_restyle_frames_may_be_display_sized_but_guides_may_not():
    from diffusion_renderer.server import model_sized

    display = RestyleRequest(1, "press", 0.0, jpeg(1600, 720))
    check_request(display, 768, 2048)
    with pytest.raises(ProtocolError):
        check_request(display, 768)
    small = model_sized(Image.new("RGB", (1600, 720)), 512, 768)
    assert small.size == (512, 230)


def test_riso_needs_a_palette():
    frame = RestyleRequest(1, "riso", 0.0, jpeg(32, 16))
    with pytest.raises(ProtocolError):
        check_request(frame, 64)
    check_request(RestyleRequest(1, "riso", 0.0, jpeg(32, 16), PALETTE), 64)


def restyle_header(**extra: object) -> dict[str, object]:
    return {
        "type": "restyle",
        "revision": 1,
        "style": "riso",
        "palette": {"paper": "#f7f6f2", "ink": "#191816", "spots": ["#e0301e"]},
        **extra,
    }


def test_parses_a_palette_and_an_ink_map():
    header = restyle_header(
        inkMap={"regions": [[1, 0, 0, 10, 10]], "images": [[2, 2, 4, 4]], "origin": [0, 480]}
    )
    request = parse_request(pack(header, jpeg(8, 8)))
    assert isinstance(request, RestyleRequest)
    assert request.palette == Palette((247, 246, 242), (25, 24, 22), ((224, 48, 30),))
    assert request.ink_map == InkMap(((1, (0, 0, 10, 10)),), ((2, 2, 4, 4),), (0, 480))


@pytest.mark.parametrize(
    "extra",
    [
        {"palette": {"paper": "red", "ink": "#191816"}},
        {"inkMap": {"regions": [[2, 0, 0, 1, 1]]}},  # only one spot: drum 2 does not exist
        {"inkMap": {"regions": [[0, 0, 0, 1]]}},
        {"inkMap": {"images": [[0, 0, 1, 1]] * 2000}},
        {"inkMap": {"origin": [-1, 0]}},
        {"inkMap": {"marks": [[2, 0, 0, 1, 1]]}},  # a mark is on (1) or an occluder (0)
        {"inkMap": {"marks": [[1, 0, 0, 1]]}},
        {"inkMap": {"marks": [[1, 0, 0, 1, 1]] * (MAX_MAP_BOXES + 1)}},
    ],
)
def test_refuses_bad_palettes_and_ink_maps(extra):
    with pytest.raises(ProtocolError):
        parse_request(pack(restyle_header(**extra), jpeg(8, 8)))


def test_knockout_moves_with_the_page():
    """Scrolling by any amount moves the knockout with the content, as the screen moves."""
    from diffusion_renderer.restyle import clear_of

    page = np.zeros((60, 60), dtype=bool)
    page[30, 30] = True
    whole = clear_of(page, cell=6, origin=(0, 0))
    for shift in (1, 5, 7):
        # The same page scrolled down by `shift`: the frame starts `shift` rows lower.
        frame = page[shift:, :]
        moved = clear_of(frame, cell=6, origin=(0, shift))
        assert (moved == whole[shift:, :]).all()


def texture_message(**overrides) -> bytes:
    header = {
        "type": "texture",
        "revision": 3,
        "style": "riso",
        "phase": 0.25,
        "contract": PRINT_CONTRACT,
    }
    header.update(overrides)
    return pack(header, jpeg(256, 144))


def test_texture_request_names_its_contract():
    request = parse_request(texture_message())
    assert isinstance(request, TextureRequest)
    assert (request.revision, request.style, request.contract) == (3, "riso", PRINT_CONTRACT)
    with pytest.raises(ProtocolError):
        parse_request(texture_message(contract=None))


def test_texture_is_served_for_every_style_under_the_current_contract_only():
    for style in STYLES:
        check_request(parse_request(texture_message(style=style.id)), max_side=768)
    older, newer = {"contract": PRINT_CONTRACT - 1}, {"contract": PRINT_CONTRACT + 1}
    for bad in ({"style": "nope"}, older, newer):
        with pytest.raises(ProtocolError):
            check_request(parse_request(texture_message(**bad)), max_side=768)
    # The texture frame is model-sized: a display-sized one is refused.
    header = {"type": "texture", "revision": 1, "style": "riso", "contract": PRINT_CONTRACT}
    big = pack(header, jpeg(1600, 900))
    with pytest.raises(ProtocolError):
        check_request(parse_request(big), max_side=768)


def test_bilinear_upscale_holds_edges_and_centres():
    source = Image.fromarray(np.array([[[0, 0, 0], [200, 100, 50]]], dtype=np.uint8), "RGB")
    wide = upscale_bilinear(source, (8, 3))
    assert wide.shape == (3, 8, 3) and wide.dtype == np.uint8
    # Edges are held, not faded to black: the first and last quarter copy the ends.
    assert (wide[:, 0] == 0).all() and (wide[:, -1] == (200, 100, 50)).all()
    # Monotone between the two centres, the same on every row.
    reds = wide[0, :, 0].astype(int)
    assert (np.diff(reds) >= 0).all() and (wide[0] == wide[2]).all()


def test_upscale_to_the_same_size_is_the_image():
    rng = np.random.default_rng(7)
    image = Image.fromarray(rng.integers(0, 256, (9, 13, 3), dtype=np.uint8), "RGB")
    assert (upscale_bilinear(image, (13, 9)) == np.asarray(image)).all()


def test_a_texture_answer_says_what_it_is():
    from diffusion_renderer.server import answer_of

    answer = answer_of(parse_request(texture_message()))
    assert answer["type"] == "frame" and answer["revision"] == 3
    assert answer["kind"] == "texture" and answer["contract"] == PRINT_CONTRACT
    restyle = pack({"type": "restyle", "revision": 4, "style": "press"}, jpeg(8, 8))
    assert "kind" not in answer_of(parse_request(restyle))


def test_a_texture_is_the_model_frame_at_the_texture_width_losslessly():
    from diffusion_renderer.pipeline import Frame
    from diffusion_renderer.server import config, render_sync

    class Painter:
        """Stands in for the model: paints the sketch it is given."""

        def render(self, guide, control, phase, prompt):
            return Frame(image=guide.convert("RGB"), latency_ms=1.0)

    wide = config.texture_width * 2
    message = pack(
        {"type": "texture", "revision": 1, "style": "riso", "phase": 0, "contract": PRINT_CONTRACT},
        jpeg(wide, wide * 9 // 16),
    )
    png, _, _ = render_sync(Painter(), parse_request(message))
    texture = Image.open(io.BytesIO(png))
    assert texture.format == "PNG" and texture.mode == "RGB"
    assert texture.width == config.texture_width
    assert texture.height == round(config.texture_width * 9 / 16)


# Phase C: the blend print (contract 3).


def test_encode_inverts_the_linear_table_byte_for_byte():
    assert (encode(LINEAR) == np.arange(256)).all()
    assert encode(np.float32([0.0, 1.0, -1.0, 2.0])).tolist() == [0, 255, 0, 255]


def test_contract_roots_take_the_derived_steps_and_stay_within_a_few_ulps():
    assert ROOT_STEPS == {2: 4, 3: 4}
    cubes = np.linspace((6 / 29) ** 3, 1.1, 20001, dtype=np.float32)
    truth = np.cbrt(cubes.astype(np.float64))
    assert np.max(np.abs(cube_root(cubes) - truth) / (truth * 2**-23)) < 4
    squares = np.geomspace(1e-6, 1e5, 20001, dtype=np.float32)
    truth = 1 / np.sqrt(squares.astype(np.float64))
    assert np.max(np.abs(inverse_root(squares, 2) - truth) / (truth * 2**-23)) < 4
    assert length(np.array([0, 1e-40, 16], dtype=np.float32)).tolist() == [0, 0, 4]


def test_contrast_partners_are_wcag_non_text_contrast():
    def ratio(dark: int, light: int) -> float:
        return (float(LINEAR[light]) + 0.05) / (float(LINEAR[dark]) + 0.05)

    for dark in (0, 25, 90, 128):
        partner = int(CONTRAST_PARTNERS[dark])
        assert ratio(dark, partner) >= MARK_CONTRAST > ratio(dark, partner - 1)
    assert CONTRAST_PARTNERS[200] == 256  # nothing is three times as bright


def glyph_page() -> np.ndarray:
    page = np.full((24, 64, 3), PAPER, dtype=np.uint8)
    page[4:20, 4:16] = INK  # a thick stroke: its interior is a mark too
    page[10, 22:38] = (150, 150, 150)  # a hairline under the mark contrast
    page[4:20, 28:34] = RED
    return page


def test_marks_cover_whole_glyphs_and_both_sides_of_edges():
    page = glyph_page()
    found = marks(page, PAPER)
    assert found[4:20, 4:16].all() and found[12, 3] and found[12, 16]
    assert found[4:20, 28:34].all()
    assert not found[1, 1] and not found[10, 25]
    # Without the paper, only the edges: a thick interior is not an edge.
    assert not marks(page, None)[12, 10]


def test_the_core_keeps_the_pages_ink_and_prints_its_paper_as_blank_paper_prints():
    page = Image.fromarray(glyph_page(), "RGB")
    model = Image.new("RGB", (16, 6), (90, 160, 60))
    planes = blend_planes(model, page, BY_ID["clay"], PAPER)
    # One model pixel is 4x4 frame px: half of it each side, then one whole one.
    assert reach((64, 24), (16, 6)) == (2, 2, 4, 4)
    frame = np.asarray(page)
    assert (planes.rgb[planes.core] == planes.kept[planes.core]).all()
    assert planes.core[4:20, 2:18].all() and not planes.core[12, 19]
    # Type at mark contrast keeps every byte; the paper around it is the paper's print.
    assert (planes.rgb[4:20, 4:16] == INK).all()
    printed = paper_print((90, 160, 60), PAPER, BY_ID["clay"])
    assert (planes.rgb[4:20, 2] == printed).all()
    # Red under 3:1 against the print deepens toward the ink's edge: still red,
    # and it reads against the print better than the page's red would.
    red = planes.rgb[12, 30].astype(int)
    assert (
        red[0] > 3 * red[1]
        and red[1] >= red[2]
        and luma(red[None, None])[0, 0] < luma(np.asarray([[RED]]))[0, 0]
    )
    # Beyond the core the page's share falls off with distance, then is gone.
    assert 1 > planes.weight[12, 19] > planes.weight[12, 21] > 0
    far = (planes.weight == 0) & ~planes.core
    assert far.any() and (planes.rgb[far] != frame[far]).any()
    # Blank paper prints the same inside the core, across the feather and beyond it.
    paper = (frame == PAPER).all(axis=-1)
    assert np.abs(planes.rgb[paper].astype(int) - printed).max() <= 1
    assert (planes.rgb[paper & far] == printed).all()


def test_without_a_paper_the_core_is_the_page_itself():
    page = Image.fromarray(glyph_page(), "RGB")
    model = Image.new("RGB", (16, 6), (90, 160, 60))
    planes = blend_planes(model, page, BY_ID["clay"], None)
    frame = np.asarray(page)
    assert (planes.kept == frame).all()
    assert (planes.rgb[planes.core] == frame[planes.core]).all()


def test_ink_keeps_its_bytes_where_it_reads_as_a_mark_against_both_papers():
    printed = (150, 160, 150)
    keep = keep_table(PAPER, (printed,))
    assert keep.shape == (256,) and keep.dtype == np.int32
    paper, print_luma = (int(luma(np.array([[c]], dtype=np.uint8))[0, 0]) for c in (PAPER, printed))
    assert keep[paper] == KEEP_STEPS
    # At mark contrast against both the page's paper and the paper's print: no move.
    edge = min(int(np.flatnonzero(g >= CONTRAST_PARTNERS)[-1]) for g in (paper, print_luma))
    assert (keep[: edge + 1] == 0).all()
    # Between that edge and the paper the share grows with luminance, never back.
    assert (np.diff(keep[edge : paper + 1]) >= 0).all()
    # Against the page's paper alone the edge is lighter: more type keeps its bytes.
    assert (keep_table(PAPER) <= keep).all() and (keep_table(PAPER) < keep).any()


def test_a_dark_paper_keeps_light_ink():
    keep = keep_table((20, 20, 24), ((40, 44, 40),))
    assert keep[255] == 0 and keep[21] > keep[200]


def test_the_papers_move_scales_toward_black_on_light_paper():
    paper, printed = (251, 251, 250), (144, 164, 131)
    table = tone_table(paper, printed)
    assert table.shape == (3, KEEP_STEPS + 1, 256) and table.dtype == np.uint8
    levels = np.arange(256, dtype=np.uint8)
    assert (table[:, 0] == levels).all()  # no share: the page's bytes
    whole = table[:, KEEP_STEPS].T
    assert whole[list(paper), [0, 1, 2]].tolist() == list(printed)
    assert (whole[0] == 0).all() and (whole[255] >= printed).all()  # white stays lighter
    assert (np.diff(whole.astype(int), axis=0) >= 0).all()  # order kept per channel
    # Every channel keeps its ratio to the paper: a saturated green darkens with it.
    green = whole[[0, 255, 0], [0, 1, 2]]
    assert luma(green[None, None])[0, 0] < luma(np.asarray([[printed]]))[0, 0]


def test_no_colour_the_page_shows_fades_into_the_print():
    """Over a grid of colours: whatever reads at 1.5:1 against the page's paper
    still reads at 1.2:1 against the print it is kept on."""
    paper, printed = PAPER, (144, 164, 131)
    grid = np.arange(0, 256, 5, dtype=np.uint8)
    rgb = np.stack(np.meshgrid(grid, grid, grid, indexing="ij"), -1).reshape(1, -1, 3)
    out = recompose(rgb, keep_table(paper, (printed,)), tone_table(paper, printed))

    def contrast(a: np.ndarray, b: tuple[int, int, int]) -> np.ndarray:
        light_a = LINEAR[luma(a)].astype(np.float64)
        light_b = float(LINEAR[luma(np.asarray([[b]]))[0, 0]])
        return (np.maximum(light_a, light_b) + 0.05) / (np.minimum(light_a, light_b) + 0.05)

    shown = contrast(rgb, paper) >= 1.5
    assert (contrast(out, printed)[shown] >= 1.2).all()


def test_ink_keeps_its_contrast_against_the_paper_it_lands_on():
    paper, printed = (251, 251, 250), (144, 164, 131)
    whole = tone_table(paper, printed)[:, KEEP_STEPS].T
    for byte in (40, 90, 150):
        before = LINEAR[byte] / LINEAR[paper[1]]
        after = LINEAR[whole[byte, 1]] / LINEAR[printed[1]]
        assert abs(float(after - before)) < 0.02


def test_a_dark_papers_move_scales_toward_white():
    whole = tone_table((20, 20, 24), (40, 44, 40))[:, KEEP_STEPS].T
    assert whole[20, 0] == 40 and (whole[255] == 255).all() and (whole[0] <= 40).all()
    assert (np.diff(whole.astype(int), axis=0) >= 0).all()


def test_the_blend_without_marks_is_the_style_reading_everywhere():
    page = Image.new("RGB", (16, 16), PAPER)
    model = Image.new("RGB", (4, 4), (90, 160, 60))
    planes = blend_planes(model, page, BY_ID["clay"], PAPER)
    assert not planes.core.any() and (planes.weight == 0).all()
    assert len({tuple(pixel) for pixel in planes.rgb.reshape(-1, 3)}) == 1


def test_parses_the_doms_marks_in_paint_order():
    marks = [[1, 0, 0, 10, 4], [0, 2, 0, 4, 4], [1, 3, 1, 1, 1]]
    request = parse_request(pack(restyle_header(inkMap={"marks": marks}), jpeg(8, 8)))
    assert isinstance(request, RestyleRequest)
    assert request.ink_map.marks == ((1, (0, 0, 10, 4)), (0, (2, 0, 4, 4)), (1, (3, 1, 1, 1)))
    # A header without them: none.
    assert parse_request(pack(restyle_header(), jpeg(8, 8))).ink_map.marks == ()


def test_the_header_limit_admits_every_list_full_of_its_longest_box():
    corner = [-(2**15)] * 4
    header = restyle_header(
        style="x" * 64,
        palette={"paper": "#ffffff", "ink": "#ffffff", "spots": ["#ffffff"] * 8},
        inkMap={
            "regions": [[8, *corner]] * MAX_MAP_BOXES,
            "marks": [[1, *corner]] * MAX_MAP_BOXES,
            "origin": [2**31, 2**31],
        },
    )
    unpack_ok = pack(header, jpeg(8, 8))
    length = int.from_bytes(unpack_ok[:4], "big")
    assert length <= MAX_HEADER_BYTES


def test_dom_marks_paint_in_order_an_occluder_clearing_what_it_covers():
    plane = dom_marks(
        (4, 8), [(1, (0, 0, 8, 4)), (0, (2, 0, 4, 4)), (1, (3, 1, 1, 1)), (1, (6, -2, 9, 3))]
    )
    assert plane[0, 0] and plane[3, 1] and not plane[0, 2] and not plane[3, 5]
    assert plane[1, 3] and plane[0, 7] and not plane[2, 3]


def test_the_doms_marks_keep_what_the_pixel_test_cannot_see():
    """Faint type and coloured text at the paper's luma: under 3:1, yet the page's -
    kept as the page is, so each moves with the paper only in proportion and
    stays on its own side of the paper it is printed on."""
    frame = np.full((24, 64, 3), PAPER, dtype=np.uint8)
    frame[8:12, 4:30] = (205, 204, 200)  # faint meta type
    frame[14:18, 34:60] = (250, 238, 170)  # a pale yellow word near the paper's luma
    page = Image.fromarray(frame, "RGB")
    model = Image.new("RGB", (16, 6), (90, 160, 60))
    assert not marks(frame, PAPER)[8:12, 4:30].any()
    bare = blend_planes(model, page, BY_ID["clay"], PAPER)
    marked = blend_planes(
        model, page, BY_ID["clay"], PAPER, ((1, (4, 8, 26, 4)), (1, (34, 14, 26, 4)))
    )
    assert not bare.core[10, 10] and marked.core[10, 10] and marked.core[16, 40]
    assert (marked.rgb[marked.core] == marked.kept[marked.core]).all()
    printed = paper_print((90, 160, 60), PAPER, BY_ID["clay"])
    faint = int(luma(marked.rgb[10:11, 10:11])[0, 0])
    ground = int(luma(printed[None, None].astype(np.uint8))[0, 0])
    assert faint < ground  # darker than the paper it is printed on, as on the page
    assert (marked.rgb[16, 40] != printed).any()  # the pale word is still a word
    # An empty list is the phase C blend.
    assert (blend_planes(model, page, BY_ID["clay"], PAPER, ()).rgb == bare.rgb).all()


# Phase E: material agrees with the page.


def flat(width: int, height: int, colour: tuple[int, int, int]) -> np.ndarray:
    return np.full((height, width, 3), colour, dtype=np.uint8)


def image(rgb: np.ndarray) -> Image.Image:
    return Image.fromarray(rgb, "RGB")


def test_the_dominant_tone_is_each_channels_lower_median():
    frame = flat(4, 2, PAPER)
    frame[0, :3] = INK  # three of eight pixels: the paper still dominates
    assert dominant_tone(frame).tolist() == list(PAPER)
    frame[1, :1] = INK  # four of eight: the lower median is the darker
    assert dominant_tone(frame).tolist() == list(INK)


def test_material_is_the_model_wherever_the_model_is_the_page():
    page = flat(24, 16, PAPER)
    page[6:10, 3:20] = INK
    assert (agreement(page, page) == 1).all()
    assert (np.asarray(material(image(page), image(page))) == page).all()


def test_strokes_the_model_invents_on_blank_paper_are_not_printed():
    """The model's paper survives; its lettering on it does not."""
    page = flat(32, 24, PAPER)
    model = flat(32, 24, (214, 222, 205))
    model[4:6, 3:28] = (40, 38, 36)  # an invented line of type
    model[10:12, 3:28] = (40, 38, 36)
    model[15:20, 8:14] = (120, 60, 50)  # an invented object
    out = np.asarray(material(image(model), image(page))).astype(int)
    assert np.abs(out - (214, 222, 205)).max() <= 1


def test_a_stroke_in_colour_alone_is_still_a_stroke():
    """Equal 601 luma, far apart in colour: agreement reads every channel."""
    grey, orange = (128, 128, 128), (255, 85, 17)
    assert luma(np.array([[grey, orange]], dtype=np.uint8)).tolist() == [[128, 128]]
    model = flat(24, 16, grey)
    model[6:10, 4:20] = orange
    out = np.asarray(material(image(model), image(flat(24, 16, PAPER)))).astype(int)
    assert np.abs(out - grey).max() <= 1


def test_a_contrary_structure_gets_no_weight():
    """Dark type on light paper against light type on dark paper: two contraries
    never multiply into agreement."""
    page = flat(24, 16, PAPER)
    page[6:10, 4:20] = INK
    model = flat(24, 16, (60, 60, 60))
    model[6:10, 4:20] = (230, 230, 230)
    assert (agreement(page, model)[6:10, 4:20] == 0).all()


def test_a_stroke_drawn_a_pixel_off_the_pages_is_a_second_stroke():
    """Structure is compared where it stands: a thin rule one pixel off would
    double the page's."""
    page = flat(24, 24, PAPER)
    page[12, 2:22] = INK
    model = flat(24, 24, PAPER)
    model[13, 2:22] = INK
    assert (agreement(page, model)[12:14, 6:18] == 0).all()


def test_where_the_model_disagrees_the_page_prints_in_the_models_tone():
    page = flat(24, 16, PAPER)
    page[6:10, 4:20] = INK
    model = flat(24, 16, (200, 190, 170))  # the model's paper, the page's type lost
    shift = np.array((200, 190, 170)) - PAPER
    expected = np.clip(page.astype(int) + shift, 0, 255)
    out = np.asarray(material(image(model), image(page))).astype(int)
    assert np.abs(out - expected).max() <= 1
    assert (out[0, 0] == (200, 190, 170)).all()


def test_a_lone_speck_survives_at_most_the_stabilisers_bound():
    """Structure below sqrt(C2) is no structure to SSIM: a one-pixel speck is
    held to about twice that at its worst, whatever its depth."""
    page = flat(24, 24, PAPER)
    worst = 0
    for depth in range(1, 243):
        model = page.astype(int)
        model[12, 12] -= depth
        out = np.asarray(material(image(model.astype(np.uint8)), image(page))).astype(int)
        worst = max(worst, int(np.abs(out - page).max()))
    assert worst <= 2 * np.sqrt(SSIM_C2)


def test_material_takes_the_models_snapped_size():
    """The model rounds its sides down to the latent's multiple of 8; the page
    it was given is read on that grid."""
    page = image(flat(256, 554, PAPER))
    model = image(flat(256, 552, (214, 222, 205)))
    assert material(model, page).size == (256, 552)


def snapping_painter():
    from diffusion_renderer.pipeline import Frame, snap

    class Painter:
        """Stands in for the model: paints the sketch it is given, at the
        latent's multiple of 8, over a paper of its own, and invents a rule."""

        def render(self, guide, control, phase, prompt):
            size = (snap(guide.width), snap(guide.height))
            painted = np.minimum(np.asarray(guide.convert("RGB").resize(size)), 214)
            painted[size[1] // 2 : size[1] // 2 + 3, 8:-8] = INK
            return Frame(image=image(painted.astype(np.uint8)), latency_ms=1.0)

    return Painter()


def test_a_blend_texture_is_the_models_material_and_a_separation_its_raw_frame():
    from diffusion_renderer.server import config, model_sized, render_sync

    page = image(flat(256, 554, PAPER))  # a phone's frame at the texture width
    page_bytes = io.BytesIO()
    page.save(page_bytes, format="JPEG", quality=95)
    painter = snapping_painter()
    served, fields = {}, {}
    for style in ("press", "riso"):
        header = {"type": "texture", "revision": 1, "style": style, "phase": 0}
        message = pack({**header, "contract": PRINT_CONTRACT}, page_bytes.getvalue())
        png, _, fields[style] = render_sync(painter, parse_request(message))
        served[style] = Image.open(io.BytesIO(png))
    decoded = Image.open(io.BytesIO(page_bytes.getvalue())).convert("RGB")
    model_input = model_sized(decoded, config.texture_width, config.max_side)
    raw = painter.render(to_sketch(model_input), 1.0, 0, "").image
    assert served["riso"].size == raw.size == (256, 552)
    assert (np.asarray(served["riso"]) == np.asarray(raw)).all()
    expected = np.asarray(material(raw, model_input))
    assert (np.asarray(served["press"]) == expected).all()
    assert (expected[276:279] != np.asarray(raw)[276:279]).any()  # the rule is gone
    assert fields["press"] == {"tone": dominant_tone(expected).tolist()}
    assert fields["riso"] == {}


def test_the_services_blend_lays_material_over_the_page():
    from diffusion_renderer.server import config, encode_jpeg, model_sized, render_sync

    frame = flat(320, 180, PAPER)
    frame[40:60, 30:290] = INK
    page_bytes = io.BytesIO()
    image(frame).save(page_bytes, format="JPEG", quality=95)
    painter = snapping_painter()
    message = pack({"type": "restyle", "revision": 2, "style": "clay"}, page_bytes.getvalue())
    served, _, _ = render_sync(painter, parse_request(message))
    page = Image.open(io.BytesIO(page_bytes.getvalue())).convert("RGB")
    model_input = model_sized(page, config.model_width, config.max_side)
    raw = painter.render(to_sketch(model_input), 1.0, 0, "").image
    expected = blend(material(raw, model_input), page, BY_ID["clay"], None, ())
    assert served == encode_jpeg(expected)
