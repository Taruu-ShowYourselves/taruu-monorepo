import pytest

from diffusion_renderer.protocol import ProtocolError, pack, parse_request, unpack

PNG = b"\x89PNG\r\n\x1a\n" + b"x" * 16


def test_round_trips_header_and_payload():
    header, payload = unpack(pack({"type": "frame", "revision": 3}, b"jpeg"))
    assert header == {"type": "frame", "revision": 3}
    assert payload == b"jpeg"


def test_parses_a_render_request():
    header = {"type": "render", "revision": 7, "control": 0.8, "phase": 0.25}
    request = parse_request(pack(header, PNG))
    assert (request.revision, request.control, request.phase) == (7, 0.8, 0.25)
    assert request.guide_png == PNG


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
