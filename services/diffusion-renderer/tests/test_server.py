"""Session semantics without a model: a fake render stands in for the device."""

from __future__ import annotations

import asyncio
import io
import threading
from collections.abc import Callable

import pytest
from PIL import Image

from diffusion_renderer.protocol import (
    MAX_HEADER_BYTES,
    MAX_MAP_BOXES,
    ProtocolError,
    RenderRequest,
    pack,
    unpack,
)
from diffusion_renderer.server import Device, check_image, decode_image, run_session, styles

MAX_SIDE = 64


def png(width: int, height: int) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (width, height), "white").save(buffer, format="PNG")
    return buffer.getvalue()


def request(revision: int, guide: bytes | None = None) -> bytes:
    return pack({"type": "render", "revision": revision}, guide or png(8, 8))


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
