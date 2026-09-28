import pytest

from diffusion_renderer.protocol import (
    MAX_SCENE_CHARS,
    ProtocolError,
    RenderRequest,
    pack,
    parse_request,
    unpack,
)

PNG = b"\x89PNG\r\n\x1a\n" + b"x" * 16
SURFACE = {"type": "render", "revision": 5, "style": "letterpress"}


def test_round_trips_header_and_payload():
    header, payload = unpack(pack({"type": "frame", "revision": 3}, b"jpeg"))
    assert header == {"type": "frame", "revision": 3}
    assert payload == b"jpeg"


def test_parses_a_render_request():
    header = {"type": "render", "revision": 7, "control": 0.8, "phase": 0.25}
    request = parse_request(pack(header, PNG))
    assert (request.revision, request.control, request.phase) == (7, 0.8, 0.25)
    assert request.guide_png == PNG


def test_a_render_request_without_a_surface_is_the_civic_fields():
    request = parse_request(pack({"type": "render", "revision": 7, "phase": 0.25}, PNG))
    assert request == RenderRequest(revision=7, control=None, phase=0.25, guide_png=PNG)
    assert (request.style, request.scene, request.size) == (None, None, None)


def test_parses_a_surface_render_request():
    scene = "question:42:he:0"
    request = parse_request(pack({**SURFACE, "scene": scene, "size": [264, 568]}, PNG))
    assert isinstance(request, RenderRequest)
    assert (request.style, request.scene, request.size) == ("letterpress", scene, (264, 568))
    assert request.control is None


@pytest.mark.parametrize(
    "fields",
    [
        {"style": ""},
        {"style": 5},
        {"scene": ""},
        {"scene": 7},
        {"scene": "x" * (MAX_SCENE_CHARS + 1)},
        {"size": [0, 144]},
        {"size": [-256, 144]},
        {"size": [256]},
        {"size": [256, 144, 1]},
        {"size": "256x144"},
        {"size": [256.5, 144]},
        {"size": [True, 144]},
    ],
)
def test_refuses_malformed_surface_fields(fields):
    with pytest.raises(ProtocolError):
        parse_request(pack({**SURFACE, **fields}, PNG))


@pytest.mark.parametrize(
    ("header", "payload"),
    [
        ({"type": "other", "revision": 1}, PNG),
        ({"type": "render", "revision": -1}, PNG),
        ({"type": "render", "revision": 1, "control": 9}, PNG),
        ({"type": "render", "revision": 1}, b"GIF89a"),
        ({"type": "render", "revision": 1, "phase": "soon"}, PNG),
    ],
)
def test_refuses_malformed_requests(header, payload):
    with pytest.raises(ProtocolError):
        parse_request(pack(header, payload))


def test_refuses_a_lying_header_length():
    with pytest.raises(ProtocolError):
        unpack(b"\x00\x00\xff\xff{}")


def test_parses_a_frame_offset_on_the_latent_grid():
    request = parse_request(pack({**SURFACE, "phase": 0.1, "offset": [0, 1920]}, PNG))
    assert request.offset == (0, 1920)
    assert parse_request(pack({**SURFACE, "phase": 0.1}, PNG)).offset == (0, 0)


@pytest.mark.parametrize("offset", [[4, 0], [0, -8], [8], "8,8", [1e12, 0]])
def test_refuses_an_offset_off_the_grid(offset):
    with pytest.raises(ProtocolError):
        parse_request(pack({**SURFACE, "phase": 0.1, "offset": offset}, PNG))
