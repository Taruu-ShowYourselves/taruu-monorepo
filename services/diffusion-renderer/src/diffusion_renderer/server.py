"""WebSocket frame server (spec §16).

One model, loaded once, shared by every connection; one render at a time on
the device. Each connection is latest-wins: while the device is busy, newer
requests replace the waiting one, so a stream never falls behind its guide -
a slow device drops frames, it does not queue them.

Three request kinds share the contract: a guide sketch - the civic field's, or
a zero-DOM surface drawn in a surface style (docs/ZERO_DOM.md §8) - a captured
page frame to restyle for Site Diffusion (docs/SITE_DIFFUSION.md), and a
model-width page frame whose model texture a client prints itself (§3a, phases
B and C - any style).
Sessions are anonymous; nothing but an image, a style id, a revision number and
a scene's opaque identity and size ever arrives, and nothing is stored.
"""

from __future__ import annotations

import asyncio
import io
import logging
import os
from collections.abc import Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError

from .config import RendererConfig
from .contract import PRINT_CONTRACT, upscale_bilinear
from .inks import Inks, planes_of, settle
from .pipeline import SNAP_GRID, SNAP_MIN, GuideRenderer
from .protocol import (
    MAX_HEADER_BYTES,
    MAX_MAP_BOXES,
    ProtocolError,
    RenderRequest,
    RestyleRequest,
    TextureRequest,
    pack,
    parse_request,
)
from .restyle import blend, material, separate, to_sketch
from .styles import BY_ID, STYLES
from .surfaces import SURFACE_BY_ID, SurfaceStyle

Request = RenderRequest | RestyleRequest | TextureRequest

log = logging.getLogger("diffusion_renderer")
config = RendererConfig.from_env()
ALLOWED_ORIGINS = {
    origin.strip()
    for origin in os.environ.get(
        "DIFFUSION_ALLOWED_ORIGINS",
        "http://localhost:3200,http://localhost:3100,http://localhost:8788",
    ).split(",")
    if origin.strip()
}
MAX_MESSAGE_BYTES = 2_000_000
# Everything PIL raises for bytes that are not a decodable image.
DECODE_ERRORS = (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError)

state: dict[str, object] = {}


class Device:
    """The one render slot. Ownership lasts as long as the work on the device.

    A cancelled caller (a closed socket) stops waiting, but the inference
    thread cannot be stopped - so the slot is released when the thread
    finishes, not when its caller gives up; otherwise the next connection
    would render concurrently with an orphaned one.
    """

    def __init__(self) -> None:
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        await self._lock.acquire()

    def release(self) -> None:
        self._lock.release()

    async def run[T](self, work: Callable[[], T]) -> T:
        """Runs `work` on a thread; the caller must hold the slot, which this hands off."""
        future = asyncio.ensure_future(asyncio.to_thread(work))
        future.add_done_callback(lambda _: self._lock.release())
        return await asyncio.shield(future)


class LatestSlot:
    """A connection's one waiting request: a newer one replaces it, never queues behind."""

    def __init__(self) -> None:
        self._request: Request | None = None
        self._ready = asyncio.Event()

    def offer(self, request: Request) -> Request | None:
        """Holds `request`; returns the one it superseded, which will never render."""
        superseded, self._request = self._request, request
        self._ready.set()
        return superseded

    async def wait(self) -> None:
        await self._ready.wait()

    def take(self) -> Request | None:
        request, self._request = self._request, None
        self._ready.clear()
        return request


def check_image(data: bytes, max_side: int, fmt: str = "PNG") -> tuple[int, int]:
    """Refuses an image that is not `fmt` within bounds - from its header alone,
    before a single pixel is decoded and before the device is asked for - and
    answers its size."""
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format != fmt:
                raise ProtocolError(f"image must be a {fmt}")
            if max(image.size) > max_side:
                raise ProtocolError("image larger than the service accepts")
            return image.size
    except DECODE_ERRORS as error:
        raise ProtocolError(f"image is not a decodable {fmt}") from error


def decode_image(data: bytes, max_side: int, fmt: str = "PNG") -> Image.Image:
    check_image(data, max_side, fmt)
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
    except DECODE_ERRORS as error:
        raise ProtocolError(f"image is not a decodable {fmt}") from error
    return image


def model_sized(page: Image.Image, width: int, max_side: int) -> Image.Image:
    """The page at the model's width, its aspect kept, no side past `max_side`."""
    scale = min(width / page.width, max_side / max(page.width, page.height), 1.0)
    return page.resize(
        (max(1, round(page.width * scale)), max(1, round(page.height * scale))),
        Image.Resampling.LANCZOS,
    )


def check_request(request: Request, max_side: int, max_frame_side: int | None = None) -> None:
    """Everything that can be refused before the device: format, size, style.

    A guide is model-sized (`max_side`); a restyle frame is the page at display
    size (`max_frame_side`, `max_side` when not given).
    """
    if isinstance(request, RestyleRequest):
        if request.style not in BY_ID:
            raise ProtocolError("unknown style")
        if BY_ID[request.style].separation and request.palette is None:
            raise ProtocolError("this style prints through a palette; none was sent")
        check_image(request.frame_jpeg, max_frame_side or max_side, "JPEG")
    elif isinstance(request, TextureRequest):
        # Every style prints on a capable client (§3a): a texture serves any of them.
        if request.style not in BY_ID:
            raise ProtocolError("unknown style")
        if request.contract != PRINT_CONTRACT:
            raise ProtocolError(f"print contract {PRINT_CONTRACT} is served; update the client")
        # The texture frame is model-sized: nothing larger ever needs the model.
        check_image(request.frame_jpeg, max_side, "JPEG")
    else:
        # A guide names a surface style, never a Site Diffusion one (docs/ZERO_DOM.md §8).
        if request.style is not None and request.style not in SURFACE_BY_ID:
            raise ProtocolError("unknown style")
        if request.size is not None and max(request.size) > max_side:
            raise ProtocolError("size larger than the service accepts")
        size = check_image(request.guide_png, max_side)
        if request.size is not None and tuple(request.size) != size:
            raise ProtocolError("size does not match the guide")
        # A surface is painted at the size it was drawn: on the latent grid,
        # never below the model's smallest side (pipeline.snap).
        if request.style is not None and (
            size[0] % SNAP_GRID or size[1] % SNAP_GRID or min(size) < SNAP_MIN
        ):
            raise ProtocolError(
                f"a surface guide is on the {SNAP_GRID}-px grid, at least {SNAP_MIN} px a side"
            )


def encode_png(image: Image.Image) -> bytes:
    """Lossless: the client prints these exact bytes (the print contract)."""
    buffer = io.BytesIO()
    image.save(buffer, format="PNG", compress_level=1)
    return buffer.getvalue()


def encode_jpeg(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=config.jpeg_quality)
    return buffer.getvalue()


# A rendered request: its payload, the model's latency, and what its answer
# header adds.
Rendered = tuple[bytes, float, dict[str, object]]


def guide_terms(request: RenderRequest) -> tuple[float, str | None]:
    """How a guide is painted: control is the request's, else its surface
    style's, else the service default; the prompt is the surface style's, else
    the configured one (None). A surface never passes through Site Diffusion's
    blend or separation."""
    surface = SURFACE_BY_ID[request.style] if request.style is not None else None
    fallback = surface.control if surface is not None else config.default_control
    control = request.control if request.control is not None else fallback
    return control, surface.prompt if surface is not None else None


def render_sync(renderer: GuideRenderer, request: Request) -> Rendered:
    if isinstance(request, TextureRequest):
        style = BY_ID[request.style]
        page = decode_image(request.frame_jpeg, config.max_side, "JPEG").convert("RGB")
        # The texture width the catalogue publishes caps the model's size.
        model_input = model_sized(page, config.texture_width, config.max_side)
        frame = renderer.render(to_sketch(model_input), style.control, request.phase, style.prompt)
        texture = frame.image.convert("RGB")
        # A blend lays the model's material over the page (phase E); a
        # separation reads the model's lightness through its own screen.
        if not style.separation:
            # The client measures each ground's tone on it (phase G).
            texture = material(texture, model_input)
        return encode_png(texture), frame.latency_ms, {}
    if isinstance(request, RestyleRequest):
        style = BY_ID[request.style]
        page = decode_image(request.frame_jpeg, config.max_frame_side, "JPEG").convert("RGB")
        model_input = model_sized(page, config.model_width, config.max_side)
        frame = renderer.render(to_sketch(model_input), style.control, request.phase, style.prompt)
        if style.separation and request.palette is not None:
            # The model paints at its own size; a print enlarges it by the print
            # contract's own resampling, so a client printing locally agrees.
            generated = Image.fromarray(upscale_bilinear(frame.image, page.size), "RGB")
            # Separation reads lightness alone: the blend's colour would be discarded.
            shown = separate(
                generated,
                page,
                request.palette,
                request.ink_map,
                style.halftone_cell,
                style.keep_luma,
            )
        else:
            # The blend enlarges the model's frame by the print contract itself.
            paper = request.palette.paper if request.palette is not None else None
            texture = material(frame.image.convert("RGB"), model_input)
            ink_map = request.ink_map
            shown = blend(texture, page, style, paper, ink_map.marks, ink_map.grounds)
        return encode_jpeg(shown), frame.latency_ms, {}
    guide = decode_image(request.guide_png, config.max_side)
    control, prompt = guide_terms(request)
    surface = SURFACE_BY_ID[request.style] if request.style is not None else None
    if surface is not None and surface.glyph_gain.stroke > 0:
        planes = planes_of(guide)
        inks = surface_inks(surface, request)
        frame = renderer.render_glyphs(
            planes,
            control,
            request.phase,
            surface.prompt,
            surface.glyph_gain,
            surface.red_gain,
            laid_inks(surface, inks),
            request.offset,
        )
        # Every surface frame's paper and inks settle onto the tokens it prints
        # with, so frames agree at a join (docs/REAL_TIME_DIFFUSION_UI.md §13.1).
        return encode_jpeg(settle(frame.image, planes, inks)), frame.latency_ms, {}
    frame = renderer.render(guide, control, request.phase, prompt, request.offset)
    return encode_jpeg(frame.image), frame.latency_ms, {}


def surface_inks(surface: SurfaceStyle, request: RenderRequest) -> Inks:
    """What a surface prints: the request's palette - the client's design
    tokens, its paper, its ink, its first spot the red - else the row's own.
    Every plane settles onto these (docs/REAL_TIME_DIFFUSION_UI.md §13.1)."""
    palette = request.palette
    if palette is None:
        return surface.inks
    red = palette.spots[0] if palette.spots else surface.inks.red
    return Inks(paper=palette.paper, ink=palette.ink, red=red)


def laid_inks(surface: SurfaceStyle, inks: Inks) -> Inks:
    """What the model is handed for the inks it prints: the same, but the red
    the row's own drum where it lays one (bench32) - a latent hint the
    settle then brings to the printed red."""
    return inks if surface.drum is None else Inks(paper=inks.paper, ink=inks.ink, red=surface.drum)


def echoes_of(request: RenderRequest) -> dict[str, object]:
    """What a guide's answer hands back as it was sent: the scene and its size."""
    echoes = {
        "scene": request.scene,
        "size": list(request.size) if request.size else None,
        "offset": list(request.offset) if request.offset != (0, 0) else None,
    }
    return {key: value for key, value in echoes.items() if value is not None}


def answer_of(request: Request) -> dict[str, object]:
    """A rendered request's answer header. A texture names what it is and the
    contract it is printed under; its payload is a PNG, every other a JPEG. A
    surface names its style, the prompt version that drew it and its format
    (docs/ZERO_DOM.md §8); a guide echoes the scene and size it was sent with."""
    header: dict[str, object] = {
        "type": "frame",
        "revision": request.revision,
        "promptVersion": config.prompt_version,
    }
    if isinstance(request, TextureRequest):
        header.update(kind="texture", contract=PRINT_CONTRACT)
    elif isinstance(request, RenderRequest):
        if request.style is not None:
            surface = SURFACE_BY_ID[request.style]
            header.update(style=surface.id, promptVersion=surface.prompt_version, format="jpeg")
        header.update(echoes_of(request))
    return header


def notice(kind: str, **fields: object) -> bytes:
    return pack({"type": kind, **fields}, b"")


async def run_session(
    incoming: Callable[[], Awaitable[bytes]],
    send: Callable[[bytes], Awaitable[None]],
    device: Device,
    render: Callable[[Request], Rendered],
    max_side: int,
    max_frame_side: int | None = None,
) -> None:
    """One connection: requests in, frames out, until either side ends.

    Every accepted request is answered exactly once - a frame (or an error)
    when it renders, a `dropped` notice when a newer one replaces it - so a
    sender never waits on a frame that will not come.
    """
    slot = LatestSlot()

    async def receive() -> None:
        while True:
            message = await incoming()
            try:
                request = parse_request(message)
                check_request(request, max_side, max_frame_side)
            except ProtocolError as error:
                await send(notice("error", reason=str(error)))
                continue
            superseded = slot.offer(request)
            if superseded is not None:
                await send(notice("dropped", revision=superseded.revision))

    async def work() -> None:
        while True:
            # Wait for a request, then for the device, and only then choose:
            # whatever arrived while another connection held the device
            # replaces what was waiting, so the frame rendered is the newest.
            # Holding the device only once there is work keeps an idle
            # connection from starving the others.
            await slot.wait()
            await device.acquire()
            request = slot.take()
            if request is None:
                device.release()
                continue
            try:
                image, latency, fields = await device.run(lambda request=request: render(request))
            except ProtocolError as error:
                await send(notice("error", reason=str(error), revision=request.revision))
                continue
            header = {**answer_of(request), **fields, "latencyMs": round(latency, 1)}
            await send(pack(header, image))

    tasks = [asyncio.create_task(receive()), asyncio.create_task(work())]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_EXCEPTION)
        for task in done:
            error = task.exception()
            if error and not isinstance(error, WebSocketDisconnect):
                log.warning("session ended: %s", error)
    finally:
        for task in tasks:
            task.cancel()


@asynccontextmanager
async def lifespan(_: FastAPI):
    renderer = await asyncio.to_thread(GuideRenderer, config)
    state["renderer"] = renderer
    state["device"] = Device()
    log.info("renderer ready on %s", renderer.device)
    yield
    state.clear()


app = FastAPI(lifespan=lifespan)
# The style catalogue is read by the page itself; the socket checks its own origin.
app.add_middleware(CORSMiddleware, allow_origins=sorted(ALLOWED_ORIGINS), allow_methods=["GET"])


@app.get("/health")
async def health() -> dict[str, object]:
    renderer = state.get("renderer")
    return {
        "ready": renderer is not None,
        "device": str(renderer.device) if isinstance(renderer, GuideRenderer) else None,
        "promptVersion": config.prompt_version,
    }


@app.get("/styles")
async def styles() -> dict[str, object]:
    # What a restyle request may carry: a client sends the DOM's marks (phase D)
    # and grounds (phase G) only to a service that names them, within its
    # header limit.
    requests = {
        "maxHeaderBytes": MAX_HEADER_BYTES,
        "maxMapBoxes": MAX_MAP_BOXES,
        "marks": True,
        "grounds": True,
    }
    return {
        "styles": [style.public(config.texture_width) for style in STYLES],
        "requests": requests,
    }


@app.websocket("/ws")
async def frames(socket: WebSocket) -> None:
    if socket.headers.get("origin") not in ALLOWED_ORIGINS:
        await socket.close(code=1008)
        return
    await socket.accept()
    renderer = state["renderer"]
    device = state["device"]
    assert isinstance(renderer, GuideRenderer) and isinstance(device, Device)

    async def incoming() -> bytes:
        message = await socket.receive_bytes()
        if len(message) > MAX_MESSAGE_BYTES:
            await socket.close(code=1009)
            raise WebSocketDisconnect(code=1009)
        return message

    await run_session(
        incoming,
        socket.send_bytes,
        device,
        lambda request: render_sync(renderer, request),
        config.max_side,
        config.max_frame_side,
    )


def main() -> None:
    import uvicorn

    logging.basicConfig(level=logging.INFO)
    uvicorn.run(app, host=config.host, port=config.port, ws_max_size=MAX_MESSAGE_BYTES)


if __name__ == "__main__":
    main()
