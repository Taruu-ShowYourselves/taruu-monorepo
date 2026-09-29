"""Session semantics without a model: a fake render stands in for the device."""

from __future__ import annotations

import asyncio
import io
import threading
from collections.abc import Callable

import pytest
from PIL import Image

from diffusion_renderer.config import PROMPTS as FIELD_PROMPTS
from diffusion_renderer.inks import Gain, Inks, Planes, look_of
from diffusion_renderer.pipeline import Frame
from diffusion_renderer.protocol import (
    MAX_HEADER_BYTES,
    MAX_MAP_BOXES,
    ProtocolError,
    RenderRequest,
    pack,
    parse_request,
    unpack,
)
from diffusion_renderer.server import (
    Device,
    answer_of,
    check_image,
    check_request,
    config,
    decode_image,
    laid_inks,
    render_sync,
    run_session,
    styles,
)
from diffusion_renderer.styles import BY_ID, STYLES
from diffusion_renderer.surfaces import PROMPTS, SURFACE_BY_ID, SURFACE_STYLES

MAX_SIDE = 64


def png(width: int, height: int) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buffer, format="PNG")
    return buffer.getvalue()


def request(revision: int, guide: bytes | None = None) -> bytes:
    return pack({"type": "render", "revision": revision}, guide or png(8, 8))


def surface_request(revision: int, drawn: tuple[int, int] = (64, 64), **fields: object) -> bytes:
    """A surface guide drawn at `drawn`; `size` is what the header claims."""
    header = {"type": "render", "revision": revision, "style": "letterpress", **fields}
    return pack(header, png(*drawn))


class Client:
    """One fake connection: feeds messages in, records what comes back."""

    def __init__(self) -> None:
        self.inbox: asyncio.Queue[bytes] = asyncio.Queue()
        self.received: list[dict[str, object]] = []
        self.changed = asyncio.Event()

    async def incoming(self) -> bytes:
        return await self.inbox.get()

    async def send(self, message: bytes) -> None:
        header, _ = unpack(message)
        self.received.append(header)
        self.changed.set()

    async def until(self, count: int) -> None:
        async with asyncio.timeout(5):
            while len(self.received) < count:
                self.changed.clear()
                await self.changed.wait()

    def replies(self) -> list[tuple[object, object]]:
        return [(reply["type"], reply.get("revision")) for reply in self.received]


class GatedRender:
    """A render that holds the device until the test opens its gate."""

    def __init__(self) -> None:
        self.gate = threading.Event()
        self.started = threading.Event()
        self.active = 0
        self.overlap = 0
        self.rendered: list[int] = []
        self._count = threading.Lock()

    def __call__(self, render_request: RenderRequest) -> tuple[bytes, float, dict[str, object]]:
        with self._count:
            self.active += 1
            self.overlap = max(self.overlap, self.active)
        self.started.set()
        self.gate.wait(timeout=5)
        with self._count:
            self.active -= 1
            self.rendered.append(render_request.revision)
        return b"jpeg", 1.0, {}


class Recorder:
    """Stands in for the model: records how it is asked to paint, paints the guide."""

    def __init__(self) -> None:
        self.calls: list[tuple[float, float, str | None]] = []
        self.layers: list[tuple[Planes, Gain, Gain, Inks]] = []
        self.origins: list[tuple[int, int]] = []

    def render(
        self,
        guide: Image.Image,
        control: float,
        phase: float = 0.0,
        prompt: str | None = None,
        origin: tuple[int, int] = (0, 0),
    ) -> Frame:
        self.calls.append((control, phase, prompt))
        self.origins.append(origin)
        return Frame(image=guide.convert("RGB"), latency_ms=1.0)

    def render_glyphs(
        self,
        planes: Planes,
        control: float,
        phase: float,
        prompt: str,
        glyph_gain: Gain,
        red_gain: Gain,
        inks: Inks,
        origin: tuple[int, int] = (0, 0),
    ) -> Frame:
        self.calls.append((control, phase, prompt))
        self.layers.append((planes, glyph_gain, red_gain, inks))
        self.origins.append(origin)
        # Paints the look itself: the paper, the inks where the guide lays them.
        return Frame(image=look_of(planes, inks, planes.size), latency_ms=1.0)


def session(
    client: Client,
    device: Device,
    render: Callable[[RenderRequest], tuple[bytes, float, dict[str, object]]],
) -> asyncio.Task[None]:
    return asyncio.create_task(run_session(client.incoming, client.send, device, render, MAX_SIDE))


async def wait_thread(event: threading.Event) -> None:
    assert await asyncio.to_thread(event.wait, 5)


def test_check_image_accepts_a_small_png():
    check_image(png(MAX_SIDE, 8), MAX_SIDE)
    assert decode_image(png(8, 8), MAX_SIDE).size == (8, 8)


@pytest.mark.parametrize(
    "guide",
    [
        png(MAX_SIDE + 1, 8),
        b"\x89PNG\r\n\x1a\n" + b"x" * 64,
        png(8, 8)[:40],
    ],
)
def test_refuses_oversized_or_undecodable_guides(guide):
    with pytest.raises(ProtocolError):
        decode_image(guide, MAX_SIDE)


def test_oversized_guide_is_refused_without_the_device():
    async def scenario() -> None:
        render = GatedRender()
        render.gate.set()
        client = Client()
        task = session(client, Device(), render)
        await client.inbox.put(request(1, png(MAX_SIDE * 4, 8)))
        await client.until(1)
        task.cancel()
        assert client.replies() == [("error", None)]
        assert render.rendered == []

    asyncio.run(scenario())


def test_latest_request_wins_while_another_connection_holds_the_device():
    async def scenario() -> None:
        device = Device()
        render = GatedRender()
        holder, waiter = Client(), Client()
        tasks = [session(holder, device, render), session(waiter, device, render)]
        await holder.inbox.put(request(100))
        await wait_thread(render.started)
        for revision in (1, 2, 3):
            await waiter.inbox.put(request(revision))
        await waiter.until(2)
        render.gate.set()
        await waiter.until(3)
        for task in tasks:
            task.cancel()
        # Each request answered exactly once, and the newest one rendered.
        assert waiter.replies() == [("dropped", 1), ("dropped", 2), ("frame", 3)]
        assert render.rendered == [100, 3]

    asyncio.run(scenario())


def test_a_cancelled_session_keeps_the_device_until_its_render_finishes():
    async def scenario() -> None:
        device = Device()
        render = GatedRender()
        gone, next_client = Client(), Client()
        gone_task = session(gone, device, render)
        await gone.inbox.put(request(1))
        await wait_thread(render.started)
        gone_task.cancel()
        await asyncio.sleep(0)
        next_task = session(next_client, device, render)
        await next_client.inbox.put(request(2))
        await asyncio.sleep(0.05)
        assert render.rendered == [] and next_client.received == []
        render.gate.set()
        await next_client.until(1)
        next_task.cancel()
        assert render.overlap == 1
        assert next_client.replies() == [("frame", 2)]

    asyncio.run(scenario())


def test_the_catalogue_says_what_a_restyle_request_may_carry():
    body = asyncio.run(styles())
    assert body["requests"] == {
        "maxHeaderBytes": MAX_HEADER_BYTES,
        "maxMapBoxes": MAX_MAP_BOXES,
        "marks": True,
        "grounds": True,
    }


# Zero-DOM surfaces (docs/ZERO_DOM.md §8): a guide drawn in a surface style.


def test_the_surface_table_is_well_formed_and_its_own():
    assert len(SURFACE_BY_ID) == len(SURFACE_STYLES)
    for surface in SURFACE_STYLES:
        assert surface.prompt == PROMPTS[surface.prompt_version]
        assert 0 < surface.control <= 2
    # A style id and a prompt version each mean one thing on the wire.
    assert SURFACE_BY_ID.keys().isdisjoint(BY_ID)
    assert PROMPTS.keys().isdisjoint(FIELD_PROMPTS)


def test_a_dark_twin_lays_its_own_drum_for_the_palettes_red():
    from diffusion_renderer.server import surface_inks
    from diffusion_renderer.surfaces import DARK_DRUM, DARK_INKS

    palette = {"paper": "#191816", "ink": "#fdfdfc", "spots": ["#e0301e"]}
    twin = SURFACE_BY_ID["letterpress-dark"]
    paper = SURFACE_BY_ID["letterpress"]
    with_palette = parse_request(surface_request(1, palette=palette))
    bare = parse_request(surface_request(1))
    # Every row prints the palette's red; the twin hands the model its deep drum for it.
    assert surface_inks(paper, with_palette).red == (224, 48, 30)
    assert surface_inks(twin, with_palette).red == (224, 48, 30)
    assert laid_inks(paper, surface_inks(paper, with_palette)).red == (224, 48, 30)
    assert laid_inks(twin, surface_inks(twin, with_palette)) == Inks(
        paper=(25, 24, 22), ink=(253, 253, 252), red=DARK_DRUM
    )
    assert surface_inks(twin, bare) == DARK_INKS
    assert laid_inks(twin, DARK_INKS).red == DARK_DRUM
    assert twin.red_gain != paper.red_gain and twin.prompt != paper.prompt


def test_the_catalogue_lists_site_diffusion_styles_only():
    listed = [row["id"] for row in asyncio.run(styles())["styles"]]
    assert listed == [style.id for style in STYLES]
    assert SURFACE_BY_ID.keys().isdisjoint(listed)


def test_check_request_admits_surface_styles_within_the_side_limit_only():
    check_request(parse_request(surface_request(1, size=[MAX_SIDE, MAX_SIDE])), MAX_SIDE)
    for fields in ({"style": "nope"}, {"style": "riso"}, {"size": [MAX_SIDE + 1, MAX_SIDE]}):
        with pytest.raises(ProtocolError):
            check_request(parse_request(surface_request(1, **fields)), MAX_SIDE)


def test_a_surface_guide_is_the_size_it_claims_on_the_models_grid():
    with pytest.raises(ProtocolError, match="does not match"):
        check_request(parse_request(surface_request(1, size=[56, 64])), MAX_SIDE)
    for drawn in ((60, 64), (56, 64)):
        with pytest.raises(ProtocolError, match="grid"):
            check_request(parse_request(surface_request(1, drawn)), MAX_SIDE)


def test_an_unknown_surface_style_is_refused_before_the_device():
    async def scenario() -> None:
        device = Device()
        render = GatedRender()
        holder, client = Client(), Client()
        tasks = [session(holder, device, render), session(client, device, render)]
        await holder.inbox.put(request(100))
        await wait_thread(render.started)
        # The device is busy: only a refusal made before it can answer.
        await client.inbox.put(surface_request(1, style="nope"))
        await client.inbox.put(surface_request(2, style="riso"))
        await client.until(2)
        render.gate.set()
        await holder.until(1)
        for task in tasks:
            task.cancel()
        assert client.replies() == [("error", None), ("error", None)]
        assert [reply["reason"] for reply in client.received] == ["unknown style"] * 2
        assert render.rendered == [100]

    asyncio.run(scenario())


EVERY_SURFACE = pytest.mark.parametrize("surface", SURFACE_STYLES, ids=lambda row: row.id)


@EVERY_SURFACE
def test_a_surface_is_painted_with_its_styles_prompt_and_control(surface):
    recorder = Recorder()
    for fields in ({}, {"control": 0}):
        sent = parse_request(surface_request(1, phase=0.25, style=surface.id, **fields))
        payload, _, added = render_sync(recorder, sent)
        assert Image.open(io.BytesIO(payload)).format == "JPEG" and added == {}
    # The request's control, even zero, else the style's.
    assert recorder.calls == [
        (surface.control, 0.25, surface.prompt),
        (0.0, 0.25, surface.prompt),
    ]


def sheet(pixels: dict[tuple[int, int], tuple[int, int, int]], size=(16, 8)) -> bytes:
    """A white guide with the given pixels set."""
    guide = Image.new("RGB", size, (255, 255, 255))
    for at, colour in pixels.items():
        guide.putpixel(at, colour)
    buffer = io.BytesIO()
    guide.save(buffer, format="PNG")
    return buffer.getvalue()


def surface_frame(recorder: Recorder, header: dict[str, object], guide: bytes) -> Image.Image:
    payload, _, _ = render_sync(recorder, parse_request(pack(header, guide)))
    return Image.open(io.BytesIO(payload)).convert("RGB")


@EVERY_SURFACE
def test_a_glyph_surface_reads_its_layers_from_three_channels_at_the_rows_gains(surface):
    assert surface.glyph_gain.stroke > 0 and surface.red_gain.stroke > 0
    header = {"type": "render", "revision": 1, "phase": 0.0, "style": surface.id}
    recorder = Recorder()
    # A glyph (G cleared), a red mark (B cleared), a layout mark (R cleared).
    guide = sheet({(0, 0): (255, 0, 255), (1, 0): (255, 255, 0), (2, 0): (0, 255, 255)})
    render_sync(recorder, parse_request(pack(header, guide)))
    [(planes, glyph_gain, red_gain, inks)] = recorder.layers
    assert planes.glyphs.getpixel((0, 0)) == 255 and planes.red.getpixel((0, 0)) == 0
    assert planes.red.getpixel((1, 0)) == 255 and planes.glyphs.getpixel((1, 0)) == 0
    assert planes.layout.getpixel((2, 0)) == 0 and planes.bare.getpixel((3, 0)) == 255
    # The row's inks, its drum laid for the red where it lays one (bench32).
    laid = (
        surface.inks
        if surface.drum is None
        else Inks(surface.inks.paper, surface.inks.ink, surface.drum)
    )
    assert (glyph_gain, red_gain, inks) == (surface.glyph_gain, surface.red_gain, laid)


def test_a_surface_prints_with_the_requests_palette_else_the_rows_inks():
    surface = SURFACE_BY_ID["letterpress"]
    header: dict[str, object] = {"type": "render", "revision": 1, "style": surface.id}
    palette = {"paper": "#fdfdfc", "ink": "#191816", "spots": ["#e0301e"]}
    recorder = Recorder()
    render_sync(recorder, parse_request(pack({**header, "palette": palette}, sheet({}))))
    render_sync(
        recorder, parse_request(pack({**header, "palette": {**palette, "spots": []}}, sheet({})))
    )
    render_sync(recorder, parse_request(pack(header, sheet({}))))
    assert [layer[3] for layer in recorder.layers] == [
        Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=(224, 48, 30)),
        Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=surface.inks.red),
        surface.inks,
    ]


def test_a_surface_frames_bare_paper_settles_to_the_paper_it_prints_on():
    # The double paints the look on the row's paper; the request asks for the
    # site's. The bare pixels land on the site's paper, the inks stay. Each
    # ink fills a JPEG block, so the codec does not smear it into the paper.
    surface = SURFACE_BY_ID["letterpress"]
    palette = {"paper": "#fdfdfc", "ink": "#191816", "spots": ["#e0301e"]}
    header = {"type": "render", "revision": 1, "style": surface.id, "palette": palette}
    guide = Image.new("RGB", (32, 8), (255, 255, 255))
    guide.paste((255, 0, 255), (0, 0, 8, 8))
    guide.paste((255, 255, 0), (8, 0, 16, 8))
    buffer = io.BytesIO()
    guide.save(buffer, format="PNG")
    frame = surface_frame(Recorder(), header, buffer.getvalue())

    def near(at: tuple[int, int], colour: tuple[int, int, int], within: int) -> bool:
        return max(abs(a - b) for a, b in zip(frame.getpixel(at), colour, strict=True)) <= within

    assert near((24, 4), (253, 253, 252), 3)
    assert near((4, 4), (25, 24, 22), 6)
    assert near((12, 4), (224, 48, 30), 8)


def test_the_look_rows_print_the_sites_styles_as_blank_materials():
    looks = {row.id: row.prompt_version for row in SURFACE_STYLES if row.id.endswith("-look")}
    assert looks == {
        "riso-look": "riso-v1",
        "press-look": "press-v1",
        "clay-look": "clay-v1",
        "woodcut-look": "woodcut-v1",
    }
    for row in SURFACE_STYLES:
        assert "blank" in row.prompt and "letters" not in row.prompt


def test_a_civic_field_guide_renders_as_before():
    recorder = Recorder()
    render_sync(recorder, parse_request(request(1)))
    controlled = pack({"type": "render", "revision": 2, "control": 0.5}, png(8, 8))
    render_sync(recorder, parse_request(controlled))
    # The service default, else the request's; the configured prompt (None).
    assert recorder.calls == [(config.default_control, 0.0, None), (0.5, 0.0, None)]


@EVERY_SURFACE
def test_a_surface_answer_names_its_style_and_echoes_its_scene(surface):
    sent = parse_request(
        surface_request(4, style=surface.id, scene="question:42:he:0", size=[264, 568])
    )
    assert answer_of(sent) == {
        "type": "frame",
        "revision": 4,
        "style": surface.id,
        "promptVersion": surface.prompt_version,
        "format": "jpeg",
        "scene": "question:42:he:0",
        "size": [264, 568],
    }
    bare = answer_of(parse_request(surface_request(5)))
    assert "scene" not in bare and "size" not in bare
    legacy = {"type": "frame", "revision": 6, "promptVersion": config.prompt_version}
    assert answer_of(parse_request(request(6))) == legacy


def test_a_surface_frame_answers_over_the_session():
    async def scenario() -> None:
        client = Client()
        recorder = Recorder()
        task = session(client, Device(), lambda sent: render_sync(recorder, sent))
        await client.inbox.put(surface_request(3, scene="queue:he", size=[64, 64]))
        await client.until(1)
        task.cancel()
        [answer] = client.received
        assert (answer["type"], answer["revision"], answer["style"]) == ("frame", 3, "letterpress")
        assert (answer["scene"], answer["size"], answer["latencyMs"]) == ("queue:he", [64, 64], 1.0)

    asyncio.run(scenario())


def test_a_frame_offset_reaches_the_model_and_is_echoed():
    async def scenario() -> None:
        client = Client()
        recorder = Recorder()
        task = session(client, Device(), lambda sent: render_sync(recorder, sent))
        await client.inbox.put(surface_request(4, scene="home:opening#1", offset=[0, 960]))
        await client.until(1)
        task.cancel()
        [answer] = client.received
        assert recorder.origins == [(0, 960)]
        assert answer["offset"] == [0, 960]

    asyncio.run(scenario())
