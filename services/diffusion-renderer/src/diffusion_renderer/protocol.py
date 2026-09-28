"""Wire format (spec §16): one binary WebSocket message per frame, both ways.

    [u32 big-endian header length][UTF-8 JSON header][image bytes]

Requests carry a PNG guide sketch, a JPEG page frame to restyle, or a
model-width JPEG page frame for a texture; responses a JPEG frame, or - for a
texture - the model's own RGB as a lossless PNG. Binary frames, not base64, so
a frame costs its bytes and nothing more.
"""

from __future__ import annotations

import json
import re
import struct
from dataclasses import dataclass, field

HEADER = struct.Struct(">I")
# A palette's spot inks: the site's meaningful colours, not a gradient.
MAX_SPOT_INKS = 8
# Boxes in one ink map (drum regions plus image regions); the DOM's marks
# (phase D) and its grounds (phase G) are lists of their own, of at most as many.
MAX_MAP_BOXES = 1024
# A ground box's index: 0 the root, up to 254 a ground, 255 no ground.
_GROUND_INDEX = 255
# A box coordinate's bound, either sign.
_BOX_BOUND = 2**15
_STYLE_ID_CHARS = 64
# A zero-DOM scene's identity (docs/ZERO_DOM.md §8): opaque, echoed, never read;
# room for a screen's kind, a vote id, a page and a content hash.
MAX_SCENE_CHARS = 256
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def _json_bytes(value: object) -> int:
    return len(json.dumps(value, separators=(",", ":")).encode())


def _longest_header() -> int:
    """The largest header the parser admits, as the client encodes it: every
    field at its bound, every list full of its longest item."""
    corner = [-_BOX_BOUND] * 4
    colour = "#ffffff"
    bare = {
        "type": "restyle",
        "revision": 2**53,
        "style": "x" * _STYLE_ID_CHARS,
        "phase": -1e9,
        "palette": {"paper": colour, "ink": colour, "spots": [colour] * MAX_SPOT_INKS},
        "inkMap": {
            "regions": [],
            "images": [],
            "marks": [],
            "marksClipped": False,
            "grounds": [],
            "origin": [2**31, 2**31],
        },
    }
    # Each item past the first in a list adds a comma.
    region = _json_bytes([MAX_SPOT_INKS, *corner]) + 1
    mark = _json_bytes([1, *corner]) + 1
    ground = _json_bytes([_GROUND_INDEX, *corner]) + 1
    return _json_bytes(bare) + MAX_MAP_BOXES * (region + mark + ground)


# Room for a restyle header at the parser's own limits (phase D's marks and
# phase G's grounds included).
MAX_HEADER_BYTES = _longest_header()

RGB = tuple[int, int, int]


class ProtocolError(ValueError):
    pass


@dataclass(frozen=True)
class RenderRequest:
    """A guide sketch to paint. The civic field sends the guide alone; a
    zero-DOM surface (docs/ZERO_DOM.md §8) names its surface `style`, and the
    `scene` the guide depicts and the `size` it was drawn at, both echoed."""

    revision: int
    control: float | None
    phase: float
    guide_png: bytes
    style: str | None = None
    scene: str | None = None
    size: tuple[int, int] | None = None
    # The frame's origin in its document, model px on the latent grid: the
    # starting noise is the document's field cropped there (noise.py), so
    # neighbouring frames of one material agree across their join.
    offset: tuple[int, int] = (0, 0)
    # A surface's inks - the client's design tokens: its paper, its ink, its
    # first spot the red drum (docs/REAL_TIME_DIFFUSION_UI.md §13.3). Without
    # one the surface row's own inks print.
    palette: Palette | None = None


@dataclass(frozen=True)
class Palette:
    """The inks a separated frame may print with - the site's design tokens."""

    paper: RGB
    ink: RGB
    spots: tuple[RGB, ...] = ()


Box = tuple[int, int, int, int]


@dataclass(frozen=True)
class InkMap:
    """What the page's DOM says about the frame, in frame pixels.

    `regions` are (drum, box) in paint order - drum 0 is black ink, drum i the
    palette's spot i-1 - so a later box (a dialog's panel) overrides an earlier
    one. `images` are boxes of photographic content, printed through the
    screen. `origin` is the frame's offset in the document, so the screen is
    anchored to the page and does not crawl as it scrolls. `marks` (phase D)
    are the DOM's own text lines and controls (1) and the opaque surfaces over
    them (0), in paint order: a blend prints them as the page, a separation
    keeps its screen off them. `marks_clipped` says the client had more marks
    than it could send (it sends the topmost): a separation then does not rely
    on them to protect text. `grounds`
    (phase G) are the boxes that paint under their content, (index, box) in
    paint order - 0 the root, 1-254 a ground, 255 none (a photograph): a
    blend reads each pixel as ink over its ground.
    """

    regions: tuple[tuple[int, Box], ...] = ()
    images: tuple[Box, ...] = ()
    origin: tuple[int, int] = (0, 0)
    marks: tuple[tuple[int, Box], ...] = ()
    marks_clipped: bool = False
    grounds: tuple[tuple[int, Box], ...] = ()


@dataclass(frozen=True)
class RestyleRequest:
    """Site Diffusion: a captured page frame and the style to show it in."""

    revision: int
    style: str
    phase: float
    frame_jpeg: bytes
    palette: Palette | None = field(default=None)
    ink_map: InkMap = field(default_factory=InkMap)


@dataclass(frozen=True)
class TextureRequest:
    """Local print (docs/SITE_DIFFUSION.md §3a, phase B): a model-width page frame;
    the answer is the model's RGB at its own size - for a blend, prepared as
    material (restyle.material, phase E) - which the client prints itself,
    measuring its grounds' tones on it (phase G)."""

    revision: int
    style: str
    phase: float
    contract: int
    frame_jpeg: bytes


def pack(header: dict[str, object], payload: bytes) -> bytes:
    encoded = json.dumps(header, separators=(",", ":")).encode()
    return HEADER.pack(len(encoded)) + encoded + payload


def unpack(message: bytes) -> tuple[dict[str, object], bytes]:
    if len(message) < HEADER.size:
        raise ProtocolError("message shorter than its header length")
    (length,) = HEADER.unpack_from(message)
    if length > MAX_HEADER_BYTES or HEADER.size + length > len(message):
        raise ProtocolError("header length out of range")
    try:
        header = json.loads(message[HEADER.size : HEADER.size + length])
    except json.JSONDecodeError as error:
        raise ProtocolError("header is not JSON") from error
    if not isinstance(header, dict):
        raise ProtocolError("header is not an object")
    return header, message[HEADER.size + length :]


def _revision(header: dict[str, object]) -> int:
    revision = header.get("revision")
    if not isinstance(revision, int) or revision < 0:
        raise ProtocolError("revision must be a non-negative integer")
    return revision


def _phase(header: dict[str, object]) -> float:
    phase = header.get("phase", 0.0)
    if not isinstance(phase, int | float) or phase != phase or abs(phase) > 1e9:
        raise ProtocolError("phase must be a finite number")
    return float(phase)


def parse_request(message: bytes) -> RenderRequest | RestyleRequest | TextureRequest:
    header, payload = unpack(message)
    if header.get("type") == "restyle":
        return _parse_restyle(header, payload)
    if header.get("type") == "texture":
        return _parse_texture(header, payload)
    if header.get("type") != "render":
        raise ProtocolError("unknown message type")
    revision = _revision(header)
    control = header.get("control")
    if control is not None and not (isinstance(control, int | float) and 0 <= control <= 2):
        raise ProtocolError("control must be a number in [0, 2]")
    phase = _phase(header)
    if not payload.startswith(b"\x89PNG"):
        raise ProtocolError("guide must be a PNG")
    return RenderRequest(
        revision=revision,
        control=float(control) if control is not None else None,
        phase=phase,
        guide_png=payload,
        style=_style(header) if header.get("style") is not None else None,
        scene=_scene(header),
        size=_size(header),
        offset=_offset(header),
        palette=_palette(header),
    )


def _offset(header: dict[str, object]) -> tuple[int, int]:
    raw = header.get("offset", [0, 0])
    if not isinstance(raw, list) or len(raw) != 2:
        raise ProtocolError("offset is [x, y]")
    x, y = (_int(value, 0, 2**31, "offset") for value in raw)
    if x % 8 or y % 8:
        raise ProtocolError("offset sits on the latent grid")
    return (x, y)


def _colour(value: object) -> RGB:
    if not isinstance(value, str) or not _HEX.match(value):
        raise ProtocolError("palette colours must be #rrggbb")
    return (int(value[1:3], 16), int(value[3:5], 16), int(value[5:7], 16))


def _palette(header: dict[str, object]) -> Palette | None:
    raw = header.get("palette")
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise ProtocolError("palette must be an object")
    spots = raw.get("spots", [])
    if not isinstance(spots, list) or len(spots) > MAX_SPOT_INKS:
        raise ProtocolError(f"palette spots must be a list of at most {MAX_SPOT_INKS}")
    return Palette(
        paper=_colour(raw.get("paper")),
        ink=_colour(raw.get("ink")),
        spots=tuple(_colour(spot) for spot in spots),
    )


def _int(value: object, low: int, high: int, what: str) -> int:
    if not isinstance(value, int) or isinstance(value, bool) or not low <= value <= high:
        raise ProtocolError(f"{what} must be an integer in [{low}, {high}]")
    return value


def _box(value: object) -> Box:
    if not isinstance(value, list) or len(value) != 4:
        raise ProtocolError("a box is [x, y, width, height]")
    x, y, width, height = (_int(v, -_BOX_BOUND, _BOX_BOUND, "box coordinate") for v in value)
    return (x, y, width, height)


def _indexed(raw: dict[str, object], key: str, what: str, high: int) -> tuple[tuple[int, Box], ...]:
    """A list of [value, x, y, width, height] boxes, value in [0, high]."""
    boxes = raw.get(key, [])
    if not isinstance(boxes, list) or len(boxes) > MAX_MAP_BOXES:
        raise ProtocolError(f"inkMap {key} must be a list of at most {MAX_MAP_BOXES}")
    parsed: list[tuple[int, Box]] = []
    for box in boxes:
        if not isinstance(box, list) or len(box) != 5:
            raise ProtocolError(f"a {what} is [value, x, y, width, height]")
        parsed.append((_int(box[0], 0, high, f"a {what}'s value"), _box(box[1:])))
    return tuple(parsed)


def _ink_map(header: dict[str, object], spots: int) -> InkMap:
    raw = header.get("inkMap")
    if raw is None:
        return InkMap()
    if not isinstance(raw, dict):
        raise ProtocolError("inkMap must be an object")
    regions, images = raw.get("regions", []), raw.get("images", [])
    if not isinstance(regions, list) or not isinstance(images, list):
        raise ProtocolError("inkMap regions and images must be lists")
    if len(regions) + len(images) > MAX_MAP_BOXES:
        raise ProtocolError(f"inkMap holds at most {MAX_MAP_BOXES} boxes")
    parsed: list[tuple[int, Box]] = []
    for region in regions:
        if not isinstance(region, list) or len(region) != 5:
            raise ProtocolError("a region is [drum, x, y, width, height]")
        parsed.append((_int(region[0], 0, spots, "drum"), _box(region[1:])))
    origin = raw.get("origin", [0, 0])
    if not isinstance(origin, list) or len(origin) != 2:
        raise ProtocolError("inkMap origin is [x, y]")
    clipped = raw.get("marksClipped", False)
    if not isinstance(clipped, bool):
        raise ProtocolError("inkMap marksClipped is a boolean")
    return InkMap(
        regions=tuple(parsed),
        images=tuple(_box(image) for image in images),
        origin=(_int(origin[0], 0, 2**31, "origin"), _int(origin[1], 0, 2**31, "origin")),
        marks=_indexed(raw, "marks", "mark", 1),
        marks_clipped=clipped,
        grounds=_indexed(raw, "grounds", "ground", _GROUND_INDEX),
    )


def _style(header: dict[str, object]) -> str:
    style = header.get("style")
    if not isinstance(style, str) or not style or len(style) > _STYLE_ID_CHARS:
        raise ProtocolError("style must be a style id")
    return style


def _scene(header: dict[str, object]) -> str | None:
    scene = header.get("scene")
    if scene is None:
        return None
    if not isinstance(scene, str) or not scene or len(scene) > MAX_SCENE_CHARS:
        raise ProtocolError(f"scene must be an identity of at most {MAX_SCENE_CHARS} characters")
    return scene


def _size(header: dict[str, object]) -> tuple[int, int] | None:
    """The guide's [width, height] as the client drew it; the service's own side
    limit is checked before the device (server.check_request)."""
    size = header.get("size")
    if size is None:
        return None
    if not isinstance(size, list) or len(size) != 2:
        raise ProtocolError("size is [width, height]")
    width, height = (_int(side, 1, _BOX_BOUND, "a size's side") for side in size)
    return (width, height)


def _jpeg(payload: bytes) -> bytes:
    if not payload.startswith(b"\xff\xd8"):
        raise ProtocolError("frame must be a JPEG")
    return payload


def _parse_texture(header: dict[str, object], payload: bytes) -> TextureRequest:
    contract = header.get("contract")
    if not isinstance(contract, int) or isinstance(contract, bool) or contract < 1:
        raise ProtocolError("a texture request names its print contract")
    return TextureRequest(
        revision=_revision(header),
        style=_style(header),
        phase=_phase(header),
        contract=contract,
        frame_jpeg=_jpeg(payload),
    )


def _parse_restyle(header: dict[str, object], payload: bytes) -> RestyleRequest:
    palette = _palette(header)
    return RestyleRequest(
        revision=_revision(header),
        style=_style(header),
        phase=_phase(header),
        frame_jpeg=_jpeg(payload),
        palette=palette,
        ink_map=_ink_map(header, len(palette.spots) if palette else 0),
    )
