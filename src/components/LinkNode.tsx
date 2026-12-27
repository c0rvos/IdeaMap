import {
  createContext,
  useContext,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  AtSign,
  AudioLines,
  Camera,
  Cloud,
  Code2,
  ExternalLink,
  Eye,
  FileText,
  Gamepad2,
  Globe,
  HardDrive,
  Loader2,
  Maximize2,
  Music,
  Music2,
  PenTool,
  Play,
  Presentation,
  Sheet,
  ThumbsUp,
  Video,
  X,
} from "lucide-react";
import {
  linkSize,
  linkTitle,
  normalizeUrl,
  opensInApp,
  parseLink,
  playsInline,
  type LinkInfo,
} from "../links";
import type { Idea, LinkData } from "../model";
import { Modal } from "./ui";
import { AudioPlayer } from "./AudioPlayer";

/** Lets canvas cards open the large in-app player owned by the app. */
export const LinkActionsContext = createContext<{
  open: (link: LinkData) => void;
}>({
  open: () => undefined,
});

export function openExternal(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

const ICONS: Record<string, typeof Play> = {
  youtube: Play,
  tiktok: Music2,
  instagram: Camera,
  vimeo: Video,
  x: AtSign,
  facebook: ThumbsUp,
  twitch: Gamepad2,
  dailymotion: Video,
  streamable: Video,
  loom: Video,
  spotify: AudioLines,
  soundcloud: Cloud,
  apple: Music,
  google: FileText,
  figma: PenTool,
  codepen: Code2,
  pdf: FileText,
  file: FileText,
};

function brandIcon(info: LinkInfo) {
  if (info.provider === "Google Sheets") return Sheet;
  if (info.provider === "Google Slides") return Presentation;
  if (info.provider === "Google Drive") return HardDrive;
  if (info.brand === "file")
    return info.direct === "audio"
      ? Music
      : info.direct === "video"
        ? Video
        : FileText;
  return ICONS[info.brand] ?? Globe;
}

export function BrandBadge({
  info,
  size = 24,
}: {
  info: LinkInfo;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  if (info.brand === "web" && !failed)
    return (
      <img
        className="link-favicon"
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(info.host)}&sz=64`}
        width={size}
        height={size}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
      />
    );
  const Icon = brandIcon(info);
  return (
    <span
      className={`brand-badge brand-${info.brand}`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.52)} />
    </span>
  );
}

/** The real player: an iframe for streaming services, native elements for plain files. */
function Player({ info, title }: { info: LinkInfo; title: string }) {
  if (info.direct === "video")
    return <video src={info.url} controls autoPlay playsInline />;
  if (info.direct === "audio")
    return (
      <AudioPlayer src={info.url} seed={info.url} variant="large" autoPlay />
    );
  if (info.direct === "image") return <img src={info.url} alt={title} />;
  if (!info.embed) return null;
  return (
    <iframe
      src={info.embed}
      title={title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write; web-share"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}

/** A link on the canvas. Press play to watch it right here; drag it by its title bar. */
export function LinkNode({ data, selected }: NodeProps<Idea>) {
  const { open } = useContext(LinkActionsContext);
  const [playing, setPlaying] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const link = data.link;
  const info = useMemo(
    () => (link ? parseLink(link.url, link.embedId) : null),
    [link],
  );
  if (!link || !info) return null;
  const title = link.title || data.label || linkTitle(info);
  const size = linkSize(info);
  const thumb = thumbFailed ? undefined : (info.thumb ?? link.thumb);
  const inline = playsInline(info);
  const openLarge = () => {
    setPlaying(false);
    open({ ...link, title });
  };

  let body: React.ReactNode = null;
  if (info.kind !== "web") {
    if (playing) {
      body = (
        <div className="link-frame nodrag nopan nowheel">
          <Player info={info} title={title} />
        </div>
      );
    } else if (info.direct === "audio") {
      body = <AudioPlayer src={info.url} seed={info.url} variant="compact" />;
    } else {
      body = (
        <>
          {thumb ? (
            <img
              className="link-thumb"
              src={thumb}
              alt=""
              draggable={false}
              referrerPolicy="no-referrer"
              onError={() => setThumbFailed(true)}
            />
          ) : (
            <div className="link-placeholder">
              <BrandBadge info={info} size={42} />
              <span>{info.pending ? "Finding the video…" : info.provider}</span>
            </div>
          )}
          {inline ? (
            <button
              className="link-play nodrag"
              aria-label={`Play ${title}`}
              onClick={(e) => {
                e.stopPropagation();
                setPlaying(true);
              }}
            >
              <Play size={22} fill="currentColor" />
            </button>
          ) : info.pending ? (
            <span className="link-pending">
              <Loader2 size={16} className="spin" />
            </span>
          ) : opensInApp(info) && info.kind !== "image" ? (
            <button
              className="link-preview nodrag"
              onClick={(e) => {
                e.stopPropagation();
                openLarge();
              }}
            >
              <Eye size={14} />
              Preview
            </button>
          ) : null}
        </>
      );
    }
  }

  return (
    <div
      className={`link-node link-${info.kind} brand-${info.brand}${selected ? " is-selected" : ""}${
        data.dimmed ? " is-dimmed" : ""
      }${playing ? " is-playing" : ""}`}
      style={{ width: size.w }}
      data-provider={info.provider}
    >
      <Handle
        type="source"
        position={Position.Left}
        id="left"
        aria-label="Connect to this link"
      />
      {body && (
        <div className="link-body" style={{ height: size.h }}>
          {body}
        </div>
      )}
      <div className="link-bar">
        <BrandBadge info={info} />
        <div className="link-text">
          <strong title={title}>{title}</strong>
          <small>
            {info.kind === "web" ? info.host : info.provider}
            {link.author ? ` · ${link.author}` : ""}
          </small>
        </div>
        <div className="link-actions nodrag">
          {playing && (
            <button
              aria-label="Stop playing"
              title="Stop"
              onClick={(e) => {
                e.stopPropagation();
                setPlaying(false);
              }}
            >
              <X size={14} />
            </button>
          )}
          {opensInApp(info) && (
            <button
              aria-label="Open large player"
              title="Open large"
              onClick={(e) => {
                e.stopPropagation();
                openLarge();
              }}
            >
              <Maximize2 size={13} />
            </button>
          )}
          <button
            aria-label="Open in a new tab"
            title="Open in a new tab"
            onClick={(e) => {
              e.stopPropagation();
              openExternal(info.url);
            }}
          >
            <ExternalLink size={13} />
          </button>
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        aria-label="Connect from this link"
      />
    </div>
  );
}

/** Large in-app player or preview, so videos never need another window. */
export function LinkPlayer({
  link,
  onClose,
}: {
  link: LinkData;
  onClose: () => void;
}) {
  const info = parseLink(link.url, link.embedId);
  const title = link.title || linkTitle(info);
  const [copied, setCopied] = useState(false);
  return (
    <Modal
      title={title}
      subtitle={`${info.kind === "web" ? info.host : info.provider}${link.author ? ` · ${link.author}` : ""}`}
      onClose={onClose}
      className={`link-player-modal player-${info.kind}`}
    >
      <div
        className="link-stage"
        style={
          info.kind === "audio"
            ? info.direct
              ? { height: "auto", background: "var(--sidebar)" }
              : { height: info.height === 166 ? 300 : 352 }
            : undefined
        }
      >
        <Player info={info} title={title} />
      </div>
      <div className="link-player-actions">
        <button
          className="button secondary small"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(info.url)
              .then(() => setCopied(true))
              .catch(() => undefined);
          }}
        >
          {copied ? "Link copied" : "Copy link"}
        </button>
        <a
          className="button secondary small"
          href={info.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={14} />
          Open on {info.kind === "web" ? info.host : info.provider}
        </a>
      </div>
    </Modal>
  );
}

/** Paste any link; videos and music are recognised and will play inside the map. */
export function AddLinkDialog({
  near,
  onAdd,
  onClose,
}: {
  near?: string;
  onAdd: (url: string, title: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const [title, setTitle] = useState("");
  const url = normalizeUrl(value, true);
  const info = url ? parseLink(url) : null;
  const hint = !info
    ? ""
    : playsInline(info) || info.pending
      ? "Plays right here in your map, no new window"
      : opensInApp(info)
        ? "Opens in a preview right here"
        : "Opens in a new tab";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (url) onAdd(url, title);
  };
  return (
    <Modal
      title="Add a link"
      subtitle="Videos and music play right inside your map."
      onClose={onClose}
      className="link-dialog"
    >
      <form onSubmit={submit}>
        <div className="link-form">
          <div className="field-group">
            <label htmlFor="link-url">Link</label>
            <input
              id="link-url"
              className="field"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Paste a YouTube, TikTok, Instagram or any web link"
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
            />
          </div>
          <div
            className={`link-detect${info ? " is-valid" : ""}`}
            aria-live="polite"
          >
            {info ? (
              <>
                <BrandBadge info={info} size={28} />
                <span>
                  <strong>
                    {info.kind === "web" ? info.host : info.provider}
                  </strong>
                  <small>{hint}</small>
                </span>
              </>
            ) : (
              <small>
                {value.trim()
                  ? "That doesn't look like a link yet."
                  : "Works with YouTube, TikTok, Instagram, Vimeo, X, Facebook, Twitch, Spotify, SoundCloud, Google Docs, Figma, PDFs and any website."}
              </small>
            )}
          </div>
          <div className="field-group">
            <label htmlFor="link-title">
              Title <small>optional</small>
            </label>
            <input
              id="link-title"
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="We'll find the title for you when we can"
              maxLength={160}
            />
          </div>
          {near && (
            <p className="link-near">
              It will sit next to “{near}” and connect to it.
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={!url}>
            Add to map
          </button>
        </div>
      </form>
    </Modal>
  );
}
