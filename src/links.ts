// Recognises pasted links and works out how to show them inside the map:
// video and music services get an in-app player, documents get a preview,
// and any other website becomes a card that opens in a new tab.

export type LinkKind =
  "video" | "vertical" | "post" | "audio" | "doc" | "image" | "web";

export type LinkInfo = {
  url: string;
  host: string;
  provider: string;
  /** Short key used for the brand badge colour. */
  brand: string;
  kind: LinkKind;
  /** Player address, loaded only when the person presses play or opens it. */
  embed?: string;
  /** Plain media files are played with the browser's own player. */
  direct?: "video" | "audio" | "image";
  thumb?: string;
  /** TikTok share links (vm.tiktok.com/…) must be looked up before they can play. */
  pending?: boolean;
  /** Natural player height for music embeds. */
  height?: number;
};

const KNOWN_SITES =
  /(^|\.)(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|vimeo\.com|x\.com|twitter\.com|facebook\.com|fb\.watch|twitch\.tv|spotify\.com|soundcloud\.com|apple\.com|loom\.com|dailymotion\.com|dai\.ly|streamable\.com|figma\.com|google\.com|codepen\.io)$/;

/**
 * Returns a safe http(s) URL, or null. Without `loose`, addresses without a scheme
 * are only accepted for well-known sites, so pasting ordinary text never creates a link.
 */
export function normalizeUrl(input: string, loose = false): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text) || text.length > 4096) return null;
  const hasScheme = /^https?:\/\//i.test(text);
  if (!hasScheme) {
    const host = text.split(/[/?#]/)[0].toLowerCase();
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?$/.test(host)) return null;
    if (
      !loose &&
      !host.startsWith("www.") &&
      !KNOWN_SITES.test(host.replace(/:\d+$/, ""))
    )
      return null;
  }
  try {
    const url = new URL(hasScheme ? text : `https://${text}`);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      !url.hostname.includes(".")
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

function seconds(value: string | null): number {
  if (!value) return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return m
    ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)
    : 0;
}

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

export function parseLink(href: string, resolvedId?: string): LinkInfo {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return {
      url: href,
      host: href,
      provider: "Link",
      brand: "web",
      kind: "web",
    };
  }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.)/, "");
  const parts = u.pathname.split("/").filter(Boolean);
  const q = (key: string) => u.searchParams.get(key);
  const site = (
    provider: string,
    brand: string,
    kind: LinkKind,
    extra: Partial<LinkInfo> = {},
  ): LinkInfo => ({
    url: u.href,
    host,
    provider,
    brand,
    kind,
    ...extra,
  });

  // YouTube: watch pages, youtu.be, Shorts, live, embeds and playlists.
  if (/(^|\.)youtube(-nocookie)?\.com$/.test(host) || host === "youtu.be") {
    const first = parts[0] ?? "";
    const id =
      host === "youtu.be"
        ? first
        : first === "watch"
          ? q("v")
          : ["embed", "shorts", "live", "v", "e"].includes(first)
            ? (parts[1] ?? null)
            : null;
    const list = q("list");
    const start = seconds(q("t") ?? q("start"));
    const params = `autoplay=1&rel=0&playsinline=1${start ? `&start=${start}` : ""}${list ? `&list=${encodeURIComponent(list)}` : ""}`;
    if (id && /^[\w-]{11}$/.test(id))
      return site(
        "YouTube",
        "youtube",
        first === "shorts" ? "vertical" : "video",
        {
          embed: `https://www.youtube-nocookie.com/embed/${id}?${params}`,
          thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        },
      );
    if (list)
      return site("YouTube", "youtube", "video", {
        embed: `https://www.youtube-nocookie.com/embed/videoseries?${params}`,
      });
    return site("YouTube", "youtube", "web");
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const index = parts.findIndex((p) => /^\d{5,}$/.test(p));
    if (index >= 0) {
      const next = parts[index + 1];
      const hash =
        q("h") ?? (next && /^[\da-f]{6,}$/i.test(next) ? next : null);
      return site("Vimeo", "vimeo", "video", {
        embed: `https://player.vimeo.com/video/${parts[index]}?autoplay=1&dnt=1${hash ? `&h=${hash}` : ""}`,
      });
    }
    return site("Vimeo", "vimeo", "web");
  }

  if (/(^|\.)tiktok\.com$/.test(host)) {
    const id =
      /\/(?:video|photo|v|embed(?:\/v2)?|player\/v1)\/(\d{6,})/.exec(
        u.pathname,
      )?.[1] ?? resolvedId;
    if (id)
      return site("TikTok", "tiktok", "vertical", {
        embed: `https://www.tiktok.com/player/v1/${id}?autoplay=1&music_info=1&description=1&rel=0`,
      });
    const share = /^(vm|vt)\./.test(host) || parts[0] === "t";
    return site("TikTok", "tiktok", share ? "vertical" : "web", {
      pending: share,
    });
  }

  if (host === "instagram.com" || host === "instagr.am") {
    const index = parts.findIndex((p) =>
      ["p", "reel", "reels", "tv"].includes(p),
    );
    const code = index >= 0 ? parts[index + 1] : undefined;
    if (code && /^[\w-]+$/.test(code)) {
      const type =
        parts[index] === "p" ? "p" : parts[index] === "tv" ? "tv" : "reel";
      return site(
        "Instagram",
        "instagram",
        type === "p" ? "post" : "vertical",
        {
          embed: `https://www.instagram.com/${type}/${code}/embed/`,
        },
      );
    }
    return site("Instagram", "instagram", "web");
  }

  if (host === "x.com" || host === "twitter.com") {
    const id = /\/status(?:es)?\/(\d+)/.exec(u.pathname)?.[1];
    return id
      ? site("X", "x", "post", {
          embed: `https://platform.twitter.com/embed/Tweet.html?id=${id}&dnt=true`,
        })
      : site("X", "x", "web");
  }

  if (
    host === "facebook.com" ||
    host === "fb.watch" ||
    host === "web.facebook.com"
  ) {
    const target = encodeURIComponent(u.href);
    if (
      host === "fb.watch" ||
      /\/(videos|watch|reel|share\/v|share\/r)(\/|$)/.test(u.pathname)
    )
      return site(
        "Facebook",
        "facebook",
        /\/(reel|share\/r)\//.test(u.pathname) ? "vertical" : "video",
        {
          embed: `https://www.facebook.com/plugins/video.php?href=${target}&show_text=false&autoplay=true`,
        },
      );
    if (/\/(posts|permalink|photos|story\.php|share\/p)/.test(u.pathname))
      return site("Facebook", "facebook", "post", {
        embed: `https://www.facebook.com/plugins/post.php?href=${target}&show_text=true`,
      });
    return site("Facebook", "facebook", "web");
  }

  if (host === "twitch.tv" || host === "clips.twitch.tv") {
    const parent = `parent=${encodeURIComponent(location.hostname || "localhost")}`;
    const clip =
      host === "clips.twitch.tv"
        ? parts[0]
        : parts[1] === "clip"
          ? parts[2]
          : undefined;
    if (clip)
      return site("Twitch", "twitch", "video", {
        embed: `https://clips.twitch.tv/embed?clip=${encodeURIComponent(clip)}&${parent}&autoplay=true`,
      });
    if (parts[0] === "videos" && parts[1])
      return site("Twitch", "twitch", "video", {
        embed: `https://player.twitch.tv/?video=${encodeURIComponent(parts[1])}&${parent}&autoplay=true`,
      });
    if (
      parts.length === 1 &&
      !["directory", "search", "settings", "downloads", "p"].includes(parts[0])
    )
      return site("Twitch", "twitch", "video", {
        embed: `https://player.twitch.tv/?channel=${encodeURIComponent(parts[0])}&${parent}&autoplay=true`,
      });
    return site("Twitch", "twitch", "web");
  }

  if (host === "dailymotion.com" || host === "dai.ly") {
    const id =
      host === "dai.ly"
        ? parts[0]
        : parts[0] === "video"
          ? parts[1]?.split("_")[0]
          : undefined;
    return id
      ? site("Dailymotion", "dailymotion", "video", {
          embed: `https://www.dailymotion.com/embed/video/${id}?autoplay=1`,
          thumb: `https://www.dailymotion.com/thumbnail/video/${id}`,
        })
      : site("Dailymotion", "dailymotion", "web");
  }

  if (host === "streamable.com" && parts.length) {
    const code = parts[0] === "e" ? parts[1] : parts[0];
    if (code)
      return site("Streamable", "streamable", "video", {
        embed: `https://streamable.com/e/${code}?autoplay=1`,
      });
  }

  if (
    host === "loom.com" &&
    ["share", "embed"].includes(parts[0] ?? "") &&
    parts[1]
  )
    return site("Loom", "loom", "video", {
      embed: `https://www.loom.com/embed/${parts[1]}?autoplay=1`,
    });

  if (host === "open.spotify.com") {
    const index = parts.findIndex((p) =>
      ["track", "album", "playlist", "episode", "show", "artist"].includes(p),
    );
    if (index >= 0 && parts[index + 1])
      return site("Spotify", "spotify", "audio", {
        embed: `https://open.spotify.com/embed/${parts[index]}/${parts[index + 1]}`,
        height: 152,
      });
    return site("Spotify", "spotify", "web");
  }

  if (host === "soundcloud.com" && parts.length >= 2)
    return site("SoundCloud", "soundcloud", "audio", {
      embed: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.href)}&auto_play=true&visual=false&color=%23ff5500`,
      height: 166,
    });

  if (
    (host === "music.apple.com" || host === "podcasts.apple.com") &&
    parts.length >= 2
  )
    return site(
      host.startsWith("music") ? "Apple Music" : "Apple Podcasts",
      "apple",
      "audio",
      {
        embed: `https://embed.${host}${u.pathname}${u.search}`,
        height: 175,
      },
    );

  if (host === "docs.google.com") {
    const m =
      /^\/(document|spreadsheets|presentation|forms|drawings)\/d\/(e\/)?([\w-]+)/.exec(
        u.pathname,
      );
    if (m) {
      const names: Record<string, string> = {
        document: "Google Docs",
        spreadsheets: "Google Sheets",
        presentation: "Google Slides",
        forms: "Google Forms",
        drawings: "Google Drawings",
      };
      const embed = m[2]
        ? u.href
        : m[1] === "forms"
          ? `https://docs.google.com/forms/d/${m[3]}/viewform?embedded=true`
          : `https://docs.google.com/${m[1]}/d/${m[3]}/preview`;
      return site(names[m[1]], "google", "doc", { embed });
    }
  }

  if (host === "drive.google.com") {
    const id = /\/file\/d\/([\w-]+)/.exec(u.pathname)?.[1] ?? q("id");
    if (id)
      return site("Google Drive", "google", "doc", {
        embed: `https://drive.google.com/file/d/${id}/preview`,
      });
  }

  if (
    host === "figma.com" &&
    /^(file|design|proto|board|slides|deck)$/.test(parts[0] ?? "")
  )
    return site("Figma", "figma", "doc", {
      embed: `https://www.figma.com/embed?embed_host=ideamap&url=${encodeURIComponent(u.href)}`,
    });

  if (host === "codepen.io" && parts[1] === "pen" && parts[2])
    return site("CodePen", "codepen", "doc", {
      embed: `https://codepen.io/${parts[0]}/embed/${parts[2]}?default-tab=result`,
    });

  // Links straight to a media file or PDF.
  const ext = /\.([a-z0-9]{2,5})$/i.exec(u.pathname)?.[1]?.toLowerCase() ?? "";
  if (/^(mp4|webm|mov|m4v|ogv)$/.test(ext))
    return site("Video file", "file", "video", { direct: "video" });
  if (/^(mp3|wav|ogg|oga|m4a|aac|flac|opus)$/.test(ext))
    return site("Audio file", "file", "audio", { direct: "audio", height: 64 });
  if (/^(png|jpe?g|gif|webp|avif|svg|bmp)$/.test(ext))
    return site("Image", "file", "image", { direct: "image", thumb: u.href });
  if (ext === "pdf") return site("PDF", "pdf", "doc", { embed: u.href });
  if (
    /^(txt|md|markdown|json|csv|tsv|rs|py|js|ts|tsx|jsx|html|xml|css|scss|yaml|yml|toml|sql|sh|c|cpp|h|java|kt|go)$/.test(
      ext,
    )
  )
    return site("Document", "file", "doc", { embed: u.href });

  return site(host, "web", "web");
}

/** Plays or shows directly on the canvas card. */
export const playsInline = (info: LinkInfo) =>
  info.kind !== "web" &&
  info.kind !== "doc" &&
  info.kind !== "image" &&
  (!!info.embed || !!info.direct);

/** Can be opened inside the app (large player or preview) instead of a new tab. */
export const opensInApp = (info: LinkInfo) => !!info.embed || !!info.direct;

export function linkTitle(info: LinkInfo): string {
  const u = new URL(info.url);
  if (info.direct || info.brand === "pdf") {
    const file = decode(u.pathname.split("/").pop() || "");
    if (file) return file;
  }
  if (info.kind === "web")
    return (info.host + decode(u.pathname).replace(/\/$/, "")).slice(0, 80);
  const noun =
    info.kind === "audio"
      ? "audio"
      : info.kind === "doc"
        ? "document"
        : info.kind === "post"
          ? "post"
          : "video";
  return `${info.provider} ${noun}`;
}

/** Size of the player area on the canvas card (the title bar sits below it). */
export function linkSize(info: LinkInfo): { w: number; h: number } {
  switch (info.kind) {
    case "video":
      return { w: 320, h: 180 };
    case "vertical":
      return { w: 216, h: 384 };
    case "post":
      return { w: 280, h: 360 };
    case "audio":
      return { w: 300, h: info.height ?? 152 };
    case "image":
      return { w: 260, h: 190 };
    case "doc":
      return { w: 260, h: 140 };
    default:
      return { w: 280, h: 0 };
  }
}

export type LinkMeta = {
  title?: string;
  thumb?: string;
  author?: string;
  embedId?: string;
};
const NOEMBED = new Set([
  "x",
  "soundcloud",
  "spotify",
  "dailymotion",
  "facebook",
  "twitch",
  "streamable",
  "loom",
  "apple",
]);

/** Best-effort title and thumbnail lookup through the services' public oEmbed endpoints. */
export async function fetchLinkMeta(info: LinkInfo): Promise<LinkMeta> {
  const target = encodeURIComponent(info.url);
  const endpoint =
    info.brand === "youtube"
      ? `https://www.youtube.com/oembed?format=json&url=${target}`
      : info.brand === "vimeo"
        ? `https://vimeo.com/api/oembed.json?url=${target}`
        : info.brand === "tiktok"
          ? `https://www.tiktok.com/oembed?url=${target}`
          : NOEMBED.has(info.brand)
            ? `https://noembed.com/embed?url=${target}`
            : null;
  if (!endpoint) return {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(endpoint, { signal: controller.signal });
    if (!response.ok) return {};
    const json = (await response.json()) as Record<string, unknown>;
    if (json.error) return {};
    const text = (v: unknown) =>
      typeof v === "string" && v.trim() ? v.trim() : undefined;
    const html = text(json.html) ?? "";
    const thumb = text(json.thumbnail_url);
    return {
      title: text(json.title)?.slice(0, 200),
      author: text(json.author_name),
      thumb: thumb && /^https:\/\//.test(thumb) ? thumb : undefined,
      embedId:
        text(json.embed_product_id) ??
        /player\/v1\/(\d+)/.exec(html)?.[1] ??
        /data-video-id="(\d+)"/.exec(html)?.[1],
    };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}
