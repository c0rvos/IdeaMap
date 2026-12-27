import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type SyntheticEvent,
} from "react";
import { Music, Pause, Play, RotateCcw, RotateCw } from "lucide-react";

/** Only one audio plays at a time: starting one pauses the others. */
const CHANNEL = "ideamap:audio-play";
const peaksCache = new Map<string, number[]>();
const COVERS: [string, string][] = [
  ["#ebe3f7", "#b49ddb"],
  ["#fde6d6", "#eda47c"],
  ["#e0eed9", "#8fb87e"],
  ["#dde8f7", "#8daddb"],
  ["#f8dde8", "#dc8fad"],
  ["#f4eed6", "#cfb35e"],
];

function hash(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++)
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A stable decorative waveform for files we cannot (or should not) decode. */
function seededBars(seed: string, count: number): number[] {
  let h = hash(seed) || 1;
  return Array.from({ length: count }, (_, i) => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const r = ((h >>> 0) % 1000) / 1000;
    const envelope =
      0.6 + 0.4 * Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    return Math.max(0.18, Math.min(1, (0.3 + r * 0.7) * envelope));
  });
}

/** The real loudness shape of a local file, decoded at a low sample rate to stay light. */
async function decodePeaks(
  src: string,
  count: number,
): Promise<number[] | null> {
  try {
    const data = await (await fetch(src)).arrayBuffer();
    const audio = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(
      data,
    );
    const channel = audio.getChannelData(0);
    const size = Math.max(1, Math.floor(channel.length / count));
    const peaks: number[] = [];
    for (let i = 0; i < count; i++) {
      let sum = 0;
      let n = 0;
      for (
        let j = i * size;
        j < Math.min(channel.length, (i + 1) * size);
        j += 4
      ) {
        sum += channel[j] * channel[j];
        n++;
      }
      peaks.push(Math.sqrt(sum / Math.max(1, n)));
    }
    const top = Math.max(...peaks);
    return top
      ? peaks.map((p) => Math.max(0.12, Math.pow(p / top, 0.75)))
      : null;
  } catch {
    return null;
  }
}

export function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds % 60);
  const m = Math.floor(seconds / 60) % 60;
  const h = Math.floor(seconds / 3600);
  const pad = (v: number) => String(v).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const stop = (e: SyntheticEvent) => e.stopPropagation();

type Props = {
  src?: string;
  name?: string;
  meta?: string;
  /** Stable id (file key or URL) used for the cover colour and waveform cache. */
  seed: string;
  /** card: canvas item · compact: inside a link card · large: full viewer */
  variant?: "card" | "compact" | "large";
  autoPlay?: boolean;
  /** Decode the real waveform (local files only). */
  decode?: boolean;
};

export function AudioPlayer({
  src,
  name,
  meta,
  seed,
  variant = "card",
  autoPlay = false,
  decode = true,
}: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [failed, setFailed] = useState(false);
  const count = variant === "large" ? 64 : variant === "compact" ? 34 : 30;
  const cacheKey = `${seed}:${count}`;
  const fallback = useMemo(() => seededBars(seed, count), [seed, count]);
  const [peaks, setPeaks] = useState<number[] | null>(
    () => peaksCache.get(cacheKey) ?? null,
  );
  const [c1, c2] = COVERS[hash(seed) % COVERS.length];

  useEffect(() => {
    if (!src || !decode || !src.startsWith("blob:") || peaksCache.has(cacheKey))
      return;
    let alive = true;
    void decodePeaks(src, count).then((result) => {
      if (!result) return;
      peaksCache.set(cacheKey, result);
      if (alive) setPeaks(result);
    });
    return () => {
      alive = false;
    };
  }, [src, decode, count, cacheKey]);

  useEffect(() => {
    setFailed(false);
    setCurrent(0);
  }, [src]);

  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    let frame = 0;
    const tick = () => {
      setCurrent(el.currentTime);
      frame = requestAnimationFrame(tick);
    };
    const onPlay = () => {
      setPlaying(true);
      window.dispatchEvent(new CustomEvent(CHANNEL, { detail: el }));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    };
    const onPause = () => {
      setPlaying(false);
      cancelAnimationFrame(frame);
      setCurrent(el.currentTime);
    };
    const onEnded = () => {
      onPause();
      el.currentTime = 0;
      setCurrent(0);
    };
    const onMeta = () =>
      setDuration(Number.isFinite(el.duration) ? el.duration : 0);
    const onError = () => {
      if (!el.getAttribute("src")) return;
      setFailed(true);
      onPause();
    };
    const onOther = (e: Event) => {
      if ((e as CustomEvent).detail !== el && !el.paused) el.pause();
    };
    const events: [string, () => void][] = [
      ["play", onPlay],
      ["pause", onPause],
      ["ended", onEnded],
      ["loadedmetadata", onMeta],
      ["durationchange", onMeta],
      ["error", onError],
    ];
    events.forEach(([name, fn]) => el.addEventListener(name, fn));
    window.addEventListener(CHANNEL, onOther);
    return () => {
      cancelAnimationFrame(frame);
      events.forEach(([name, fn]) => el.removeEventListener(name, fn));
      window.removeEventListener(CHANNEL, onOther);
    };
  }, []);

  const ready = !!src && !failed;
  const progress = duration ? Math.min(1, current / duration) : 0;
  const toggle = () => {
    const el = audio.current;
    if (!el || !ready) return;
    if (el.paused) void el.play().catch(() => undefined);
    else el.pause();
  };
  const seekRatio = (ratio: number) => {
    const el = audio.current;
    if (!el || !duration) return;
    el.currentTime = Math.max(0, Math.min(1, ratio)) * duration;
    setCurrent(el.currentTime);
  };
  const seekPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    seekRatio((e.clientX - r.left) / r.width);
  };
  const skip = (delta: number) => {
    const el = audio.current;
    if (el && duration) seekRatio((el.currentTime + delta) / duration);
  };
  const cycleRate = () => {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : rate === 2 ? 0.75 : 1;
    setRate(next);
    if (audio.current) {
      audio.current.defaultPlaybackRate = next;
      audio.current.playbackRate = next;
    }
  };

  const bars = peaks ?? fallback;
  const time = formatTime(playing || current > 0 ? current : duration);
  const iconSize = variant === "large" ? 24 : 15;

  const toggleButton = (
    <button
      type="button"
      className="audio-toggle nodrag"
      disabled={!ready}
      aria-label={`${playing ? "Pause" : "Play"}${name ? ` ${name}` : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
      onDoubleClick={stop}
    >
      {playing ? (
        <Pause size={iconSize} fill="currentColor" />
      ) : (
        <Play size={iconSize} fill="currentColor" />
      )}
    </button>
  );
  const wave = (
    <div
      className="audio-wave nodrag nopan"
      role="slider"
      tabIndex={ready ? 0 : -1}
      aria-label={name ? `Seek in ${name}` : "Seek"}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(current)}
      aria-valuetext={`${formatTime(current)} of ${formatTime(duration)}`}
      onDoubleClick={stop}
      onPointerDown={(e) => {
        if (!duration) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        seekPointer(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) seekPointer(e);
      }}
      onKeyDown={(e) => {
        const actions: Record<string, () => void> = {
          ArrowRight: () => skip(5),
          ArrowLeft: () => skip(-5),
          Home: () => seekRatio(0),
          End: () => seekRatio(1),
        };
        if (!actions[e.key]) return;
        e.preventDefault();
        e.stopPropagation();
        actions[e.key]();
      }}
    >
      {bars.map((v, i) => (
        <span
          key={i}
          className={(i + 0.5) / bars.length <= progress ? "on" : undefined}
          style={{ height: `${Math.round(v * 100)}%` }}
        />
      ))}
    </div>
  );
  const speed = (
    <button
      type="button"
      className="audio-speed nodrag"
      disabled={!ready}
      aria-label={`Playback speed ${rate}×`}
      onClick={(e) => {
        e.stopPropagation();
        cycleRate();
      }}
      onDoubleClick={stop}
    >
      {rate}×
    </button>
  );
  const cover = (
    <div
      className="audio-cover"
      style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
      aria-hidden="true"
    >
      {playing ? (
        <span className="audio-eq">
          <i />
          <i />
          <i />
          <i />
        </span>
      ) : (
        <Music size={variant === "large" ? 46 : 19} />
      )}
    </div>
  );
  const element = (
    <audio ref={audio} src={src} preload="metadata" autoPlay={autoPlay} />
  );
  const className = `audio-player audio-${variant}${playing ? " is-playing" : ""}${failed ? " is-failed" : ""}`;

  if (variant === "large")
    return (
      <div className={className}>
        {cover}
        {failed && (
          <p className="audio-error">
            Your browser can't play this file. You can still download it.
          </p>
        )}
        {wave}
        <div className="audio-times">
          <span>{formatTime(current)}</span>
          <span>{formatTime(duration)}</span>
        </div>
        <div className="audio-controls">
          <span />
          <button
            type="button"
            className="audio-skip"
            disabled={!ready}
            aria-label="Back 10 seconds"
            onClick={() => skip(-10)}
          >
            <RotateCcw size={19} />
          </button>
          {toggleButton}
          <button
            type="button"
            className="audio-skip"
            disabled={!ready}
            aria-label="Forward 10 seconds"
            onClick={() => skip(10)}
          >
            <RotateCw size={19} />
          </button>
          {speed}
        </div>
        {element}
      </div>
    );

  if (variant === "compact")
    return (
      <div className={className}>
        <div className="audio-row">
          {toggleButton}
          {wave}
          <span className="audio-time">{time}</span>
          {speed}
        </div>
        {element}
      </div>
    );

  return (
    <div className={className}>
      <div className="audio-head">
        {cover}
        <div className="audio-title">
          <strong title={name}>{name}</strong>
          <small>{failed ? "Can't play this file" : meta}</small>
        </div>
        {speed}
      </div>
      <div className="audio-row">
        {toggleButton}
        {wave}
        <span className="audio-time">{time}</span>
      </div>
      {element}
    </div>
  );
}
