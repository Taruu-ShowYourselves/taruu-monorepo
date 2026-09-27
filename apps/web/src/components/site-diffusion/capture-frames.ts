/**
 * The capture's frames as the local print consumes them: the newest one only,
 * each once. With `MediaStreamTrackProcessor` (Chrome) every captured frame
 * arrives as a `VideoFrame` with its own capture stamp; the print takes the
 * newest, and every frame it skips or has uploaded is closed. Without it, a
 * video element plays the track and a new frame is known by its presentation
 * count (`requestVideoFrameCallback`) - or, when that never fires for a
 * detached element, assumed each display frame.
 */

export interface CapturedFrame {
  readonly source: TexImageSource;
  readonly width: number;
  readonly height: number;
  /** The frame's capture stamp in ms, when the source gives one (clock unverified). */
  readonly stampMs: number | null;
  /** When the print received it (performance.now()). */
  readonly arrivedAt: number;
  /** Releases the frame once uploaded. */
  readonly done: () => void;
}

export interface FrameSource {
  /** The newest frame not yet taken, or null. */
  take(): CapturedFrame | null;
  close(): void;
}

interface TrackProcessorStatic {
  new (init: { track: MediaStreamTrack }): { readable: ReadableStream<VideoFrame> };
}

const trackProcessor = (): TrackProcessorStatic | null =>
  (globalThis as { MediaStreamTrackProcessor?: TrackProcessorStatic }).MediaStreamTrackProcessor ??
  null;

function processorSource(track: MediaStreamTrack, Processor: TrackProcessorStatic): FrameSource {
  const reader = new Processor({ track }).readable.getReader();
  let latest: { frame: VideoFrame; arrivedAt: number } | null = null;
  let closed = false;
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done || closed) {
          value?.close();
          return;
        }
        latest?.frame.close();
        latest = { frame: value, arrivedAt: performance.now() };
      }
    } catch {
      /* The track ended: the print stops with it. */
    }
  })();
  return {
    take() {
      if (!latest) return null;
      const { frame, arrivedAt } = latest;
      latest = null;
      return {
        source: frame,
        width: frame.displayWidth,
        height: frame.displayHeight,
        stampMs: frame.timestamp / 1000,
        arrivedAt,
        done: () => frame.close(),
      };
    },
    close() {
      closed = true;
      latest?.frame.close();
      latest = null;
      void reader.cancel().catch(() => undefined);
    },
  };
}

function videoSource(stream: MediaStream): FrameSource {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  void video.play().catch(() => undefined);
  let presented = 0;
  let taken = -1;
  let captureTime: number | null = null;
  let closed = false;
  const onFrame = (_: number, metadata: VideoFrameCallbackMetadata) => {
    presented = metadata.presentedFrames;
    captureTime = metadata.captureTime ?? null;
    if (!closed) video.requestVideoFrameCallback(onFrame);
  };
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(onFrame);
  return {
    take() {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) {
        return null;
      }
      // Frame callbacks are trusted once one has arrived; before that, every call is new.
      if (presented > 0 && presented === taken) return null;
      taken = presented;
      return {
        source: video,
        width: video.videoWidth,
        height: video.videoHeight,
        stampMs: captureTime,
        arrivedAt: performance.now(),
        done: () => undefined,
      };
    },
    close() {
      closed = true;
      video.srcObject = null;
    },
  };
}

export function frameSourceOf(stream: MediaStream): FrameSource | null {
  const [track] = stream.getVideoTracks();
  if (!track) return null;
  const Processor = trackProcessor();
  return Processor ? processorSource(track, Processor) : videoSource(stream);
}
