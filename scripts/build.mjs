import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DATA_PATH = join(ROOT, "data", "posts.json");
const PUBLIC_DIR = join(ROOT, "public");
const DIST_DIR = join(ROOT, "dist");

const CATEGORIES = [
  {
    slug: "noticia",
    label: "Noticias",
    description: "Información oportuna, cobertura estatal y aconteceres de Nayarit y México.",
    accent: "#1f5a38",
    accentDark: "#53b87a",
  },
  {
    slug: "suceso",
    label: "Sucesos",
    description: "Reportes de última hora, seguridad pública y hechos relevantes en la región.",
    accent: "#9e2a2b",
    accentDark: "#e06c6d",
  },
  {
    slug: "leyenda",
    label: "Leyendas e Historias",
    description: "Crónicas populares, relatos tradicionales y memoria oral de nuestra tierra.",
    accent: "#855a1c",
    accentDark: "#dfa84d",
  },
  {
    slug: "deportes",
    label: "Deportes",
    description: "Resultados, talentos locales y cobertura deportiva estatal y nacional.",
    accent: "#166549",
    accentDark: "#49c095",
  },
  {
    slug: "nacional",
    label: "Nacional",
    description: "Los temas que marcan la agenda pública en todo el país.",
    accent: "#234866",
    accentDark: "#6ca6d9",
  },
  {
    slug: "cultura",
    label: "Cultura",
    description: "Arte, tradiciones, gastronomía y expresiones culturales de nuestra gente.",
    accent: "#6c3159",
    accentDark: "#cf7fb5",
  },
  {
    slug: "comunidad",
    label: "La Audiencia Zumba",
    description: "Notas, fotos y reportes ciudadanos enviados directamente por nuestra audiencia.",
    accent: "#9a5b13",
    accentDark: "#e6a84c",
  },
  {
    slug: "consejo",
    label: "Consejos Virales",
    description: "Recomendaciones prácticas, datos útiles, bienestar y consejos virales para tu día a día.",
    accent: "#b45309",
    accentDark: "#f59e0b",
  },
];

const CATEGORY_BY_SLUG = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));

/**
 * Configuración de Google AdSense para los carriles laterales (160x600 / 120x600).
 * También puede sobreescribirse en `data/posts.json` bajo `site.adsense` o con variables de entorno.
 */
const ADSENSE_DEFAULTS = {
  enabled: Boolean(process.env.ADSENSE_CLIENT_ID),
  clientId: process.env.ADSENSE_CLIENT_ID || "",
  leftSlotId: process.env.ADSENSE_LEFT_SLOT || "",
  rightSlotId: process.env.ADSENSE_RIGHT_SLOT || "",
};

/**
 * Configuración del canal de YouTube / transmisiones EN VIVO ("Zumbido TV").
 * Puede configurarse con variables de entorno o en `data/posts.json` bajo `site.youtube`.
 */
const YOUTUBE_DEFAULTS = {
  channelId: process.env.YOUTUBE_CHANNEL_ID || "UCbnkjMskm7vJehh8aClHrnQ",
  channelUrl: process.env.YOUTUBE_CHANNEL_URL || "https://www.youtube.com/channel/UCbnkjMskm7vJehh8aClHrnQ",
  apiKey: process.env.YOUTUBE_API_KEY || "",
  liveVideoId: process.env.YOUTUBE_LIVE_VIDEO_ID || "",
  isLive: process.env.YOUTUBE_IS_LIVE === "true",
  title: process.env.YOUTUBE_LIVE_TITLE || "Zumbido TV · Canal de YouTube y Transmisión en Vivo",
  description:
    process.env.YOUTUBE_LIVE_DESC ||
    "Noticieros, cápsulas informativas, entrevistas y cobertura en directo desde Nayarit y México.",
};

function decodeXmlEntities(value) {
  return String(value ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseYouTubeAtomFeed(xml) {
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xml)) !== null) {
    const block = match[1];
    const idMatch = block.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const pubMatch = block.match(/<published>([^<]+)<\/published>/);
    const descMatch = block.match(/<media:description>([\s\S]*?)<\/media:description>/);
    const thumbMatch = block.match(/<media:thumbnail[^>]+url="([^"]+)"/);
    if (!idMatch) continue;
    const id = idMatch[1].trim();
    entries.push({
      id,
      title: decodeXmlEntities(titleMatch ? titleMatch[1].trim() : "Video de Zumbido Informativo"),
      publishedAt: pubMatch ? pubMatch[1].trim() : "",
      description: decodeXmlEntities(descMatch ? descMatch[1].trim() : ""),
      thumbnail: thumbMatch ? decodeXmlEntities(thumbMatch[1].trim()) : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
    });
  }
  return entries;
}

async function fetchYouTubeVideos(youtube) {
  const channelId = String(youtube.channelId || "").trim();
  if (!channelId) return [];

  if (youtube.apiKey && /^UC/.test(channelId)) {
    const uploadsPlaylistId = "UU" + channelId.slice(2);
    const videos = [];
    let pageToken = "";
    try {
      for (let page = 0; page < 10; page += 1) {
        const apiUrl =
          `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(uploadsPlaylistId)}&key=${encodeURIComponent(youtube.apiKey)}` +
          (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
        const res = await fetch(apiUrl, { signal: AbortSignal.timeout(6000) });
        if (!res.ok) break;
        const json = await res.json();
        for (const item of json.items || []) {
          const sn = item.snippet || {};
          const vid = sn.resourceId?.videoId;
          if (!vid) continue;
          const thumb =
            sn.thumbnails?.high?.url ||
            sn.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          videos.push({
            id: vid,
            title: sn.title || "Video de Zumbido Informativo",
            publishedAt: sn.publishedAt || "",
            description: sn.description || "",
            thumbnail: thumb,
            url: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`,
          });
        }
        if (!json.nextPageToken) break;
        pageToken = json.nextPageToken;
      }
      if (videos.length) return videos;
    } catch {}
  }

  try {
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
    const res = await fetch(feedUrl, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseYouTubeAtomFeed(xml);
  } catch {
    return [];
  }
}

function extractYouTubeId(raw) {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (/^[A-Za-z0-9_-]{11}$/.test(val)) return val;
  const match = val.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  return match ? match[1] : "";
}

function buildFacebookPostUrl(fbPostId, fallbackPageUrl) {
  const raw = String(fbPostId || "").trim();
  if (!raw) return fallbackPageUrl;
  const parts = raw.split("_");
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `https://www.facebook.com/${encodeURIComponent(parts[0])}/posts/${encodeURIComponent(parts[1])}`;
  }
  return `https://www.facebook.com/${encodeURIComponent(raw)}`;
}

const WEATHER_CITIES = [
  { id: "tepic", name: "Tepic, Nay.", lat: 21.5085, lon: -104.8957 },
  { id: "santiago", name: "Santiago Ixcuintla", lat: 21.8142, lon: -105.2089 },
  { id: "bahia", name: "Bahía de Banderas", lat: 20.7936, lon: -105.2528 },
  { id: "compostela", name: "Compostela", lat: 21.2367, lon: -104.9006 },
  { id: "tuxpan", name: "Tuxpan", lat: 21.9464, lon: -105.3006 },
  { id: "acaponeta", name: "Acaponeta", lat: 22.4964, lon: -105.3606 },
  { id: "ixtlan", name: "Ixtlán del Río", lat: 21.0369, lon: -104.3711 },
];

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatDateEs(isoString) {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Mazatlan",
  }).format(dt);
}

function formatShortDateEs(isoString) {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "America/Mazatlan",
  }).format(dt);
}

function formatCardDateEs(isoString) {
  if (!isoString) return "";
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Mazatlan",
  }).format(dt);
}

function formatFullDayEs(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dt.getTime())) return "";
  const formatted = new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Mazatlan",
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatClockEs(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/Mazatlan",
  }).format(dt);
}

function estimateReadingMinutes(post) {
  const words = [post.title, ...(post.paragraphs || [post.lead || ""])]
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

function renderStyles() {
  return `
    :root {
      color-scheme: light dark;
      --paper: #f5efe2;
      --paper-pattern: radial-gradient(circle at 18% 12%, rgba(184, 93, 34, 0.06), transparent 45%),
                       radial-gradient(circle at 82% 8%, rgba(28, 63, 40, 0.06), transparent 42%);
      --surface: #fffdf8;
      --surface-soft: #ece3d0;
      --surface-hover: #f9f4e8;
      --ink: #191e1a;
      --ink-strong: #101511;
      --muted: #555e55;
      --border: #d8ccb6;
      --border-strong: #bfb095;
      --green: #1d4a2f;
      --green-dark: #133320;
      --green-soft: rgba(29, 74, 47, 0.1);
      --gold: #855a1c;
      --gold-soft: rgba(133, 90, 28, 0.12);
      --amber: #b85d22;
      --shadow-sm: 0 2px 8px rgba(25, 30, 26, 0.05);
      --shadow-md: 0 12px 28px rgba(25, 30, 26, 0.09);
      --radius: 16px;
      --radius-sm: 10px;
      --font-serif: "Fraunces", Georgia, "Times New Roman", serif;
      --font-sans: "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    }

    html[data-theme="dark"] {
      --paper: #101612;
      --paper-pattern: radial-gradient(circle at 18% 12%, rgba(217, 164, 78, 0.07), transparent 45%),
                       radial-gradient(circle at 82% 8%, rgba(76, 150, 98, 0.08), transparent 42%);
      --surface: #17201a;
      --surface-soft: #202c24;
      --surface-hover: #1d2820;
      --ink: #ebe5d8;
      --ink-strong: #f8f4eb;
      --muted: #aab5ac;
      --border: #2c3a30;
      --border-strong: #3d4f42;
      --green: #3c8759;
      --green-dark: #54a873;
      --green-soft: rgba(84, 168, 115, 0.16);
      --gold: #dca44e;
      --gold-soft: rgba(220, 164, 78, 0.16);
      --amber: #e28448;
      --shadow-sm: 0 2px 10px rgba(0, 0, 0, 0.25);
      --shadow-md: 0 14px 32px rgba(0, 0, 0, 0.4);
    }

    *, *::before, *::after { box-sizing: border-box; }
    html {
      font-size: 100%;
      scroll-behavior: smooth;
    }
    @media (prefers-reduced-motion: reduce) {
      html { scroll-behavior: auto; }
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }

    body {
      margin: 0;
      background-color: var(--paper);
      background-image: var(--paper-pattern);
      color: var(--ink);
      font-family: var(--font-sans);
      line-height: 1.6;
      text-align: start;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
    }

    main { flex: 1; }
    img, video { max-width: 100%; display: block; }
    a { color: inherit; }

    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible {
      outline: 3px solid var(--amber);
      outline-offset: 2px;
    }

    .wrap {
      width: min(1180px, 100% - 2rem);
      margin-inline: auto;
    }

    /* Barra superior de edición + clima dinámico */
    .edition-bar {
      background: linear-gradient(90deg, #0f2c1b 0%, #173f27 50%, #0f2c1b 100%);
      color: #f4efe4;
      font-size: 0.74rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.14);
    }
    html[data-theme="dark"] .edition-bar {
      background: linear-gradient(90deg, #090f0b 0%, #111b15 50%, #090f0b 100%);
      color: #dfd8ca;
      border-bottom-color: var(--border);
    }
    .edition-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.4rem 0.6rem;
      padding-block: 0.4rem;
    }
    .edition-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem 0.5rem;
    }
    .edition-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-weight: 800;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #f3c87a;
    }
    .edition-live-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #6ee7a0;
      box-shadow: 0 0 0 0 rgba(110, 231, 160, 0.6);
      animation: pulse-live 2.2s infinite;
    }
    @keyframes pulse-live {
      0% { box-shadow: 0 0 0 0 rgba(110, 231, 160, 0.6); }
      70% { box-shadow: 0 0 0 6px rgba(110, 231, 160, 0); }
      100% { box-shadow: 0 0 0 0 rgba(110, 231, 160, 0); }
    }
    .edition-sep { opacity: 0.45; }
    .edition-weather {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem 0.45rem;
      padding: 0.16rem 0.5rem;
      border-radius: 16px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
    }
    .edition-city-select {
      font: inherit;
      font-size: 0.73rem;
      font-weight: 700;
      color: #f8f4eb;
      background: rgba(0, 0, 0, 0.24);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      padding: 0.1rem 0.45rem;
      min-block-size: 26px;
      cursor: pointer;
    }
    .edition-city-select option {
      color: #191e1a;
      background: #fffdf8;
    }
    .weather-current {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
    }
    .weather-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #f3c87a;
      flex-shrink: 0;
      animation: weather-float 3.6s ease-in-out infinite;
    }
    @keyframes weather-float {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-2px); }
    }
    .weather-temp {
      font-family: var(--font-serif);
      font-weight: 800;
      font-size: 0.88rem;
      color: #f3c87a;
    }
    .weather-cond {
      font-weight: 600;
      color: #f4efe4;
    }
    .weather-cycle {
      display: inline-flex;
      align-items: center;
      font-size: 0.72rem;
      color: rgba(244, 239, 228, 0.9);
      padding: 0.08rem 0.42rem;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      transition: opacity 0.35s ease, transform 0.35s ease;
    }
    .weather-cycle.is-updating {
      opacity: 0;
      transform: translateY(-3px);
    }
    .weather-forecast-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.2rem;
      min-block-size: 24px;
      padding: 0.1rem 0.48rem;
      border-radius: 999px;
      border: 1px solid rgba(243, 200, 122, 0.45);
      background: rgba(243, 200, 122, 0.14);
      color: #f8e3b8;
      font: inherit;
      font-size: 0.71rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .weather-forecast-btn:hover {
      background: rgba(243, 200, 122, 0.26);
      border-color: #f3c87a;
    }
    .edition-actions {
      display: flex;
      align-items: center;
      gap: 0.45rem;
    }
    .edition-link {
      text-decoration: none;
      font-weight: 600;
      opacity: 0.9;
      padding: 0.18rem 0.4rem;
      border-radius: 6px;
    }
    .edition-link:hover { opacity: 1; background: rgba(255, 255, 255, 0.1); }

    .theme-toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      background: rgba(255, 255, 255, 0.12);
      color: inherit;
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      padding: 0.2rem 0.6rem;
      font: inherit;
      font-size: 0.73rem;
      font-weight: 600;
      cursor: pointer;
      min-block-size: 28px;
      transition: background 0.15s ease;
    }
    .theme-toggle:hover { background: rgba(255, 255, 255, 0.22); }

    /* Cabecera principal */
    .masthead {
      background: var(--surface);
      border-bottom: 3px solid var(--green);
      box-shadow: var(--shadow-sm);
    }
    .masthead-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding-block: 1rem 1.05rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.95rem;
      text-decoration: none;
    }
    .brand-logo-wrap {
      width: 68px;
      height: 68px;
      border-radius: 50%;
      padding: 2px;
      background: linear-gradient(135deg, var(--gold), var(--green));
      box-shadow: 0 4px 12px rgba(25, 30, 26, 0.14);
      flex-shrink: 0;
    }
    .brand-logo-wrap img {
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      background: #f5efe2;
    }
    .brand-title {
      font-family: var(--font-serif);
      font-size: clamp(1.4rem, 1.15rem + 1.3vw, 2.15rem);
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.015em;
      color: var(--ink-strong);
    }
    .brand-sub {
      color: var(--muted);
      font-size: 0.9rem;
      font-weight: 500;
      margin-top: 0.2rem;
    }
    .masthead-cta {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
    }
    .btn-primary {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      min-block-size: 44px;
      padding: 0.55rem 1.1rem;
      border-radius: 999px;
      background: var(--green);
      color: #fff;
      font-weight: 700;
      font-size: 0.88rem;
      text-decoration: none;
      border: 1px solid transparent;
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .btn-primary:hover {
      background: var(--green-dark);
      transform: translateY(-1px);
    }
    html[data-theme="dark"] .btn-primary { color: #0c140e; }
    .btn-live {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-block-size: 44px;
      padding: 0.55rem 1.05rem;
      border-radius: 999px;
      background: #8f1d1d;
      color: #fff;
      font-weight: 700;
      font-size: 0.86rem;
      text-decoration: none;
      border: 1px solid rgba(255, 255, 255, 0.16);
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .btn-live:hover {
      background: #b12424;
      transform: translateY(-1px);
    }
    .live-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #ff5c5c;
      box-shadow: 0 0 0 0 rgba(255, 92, 92, 0.75);
      animation: pulse-live-red 1.8s infinite;
      flex-shrink: 0;
    }
    @keyframes pulse-live-red {
      0% { box-shadow: 0 0 0 0 rgba(255, 92, 92, 0.75); }
      70% { box-shadow: 0 0 0 7px rgba(255, 92, 92, 0); }
      100% { box-shadow: 0 0 0 0 rgba(255, 92, 92, 0); }
    }

    /* Barra de navegación por secciones */
    .nav-bar {
      border-top: 1px solid var(--border);
      background: var(--surface-soft);
    }
    .nav-scroll {
      overflow-x: auto;
      scrollbar-width: none;
      -webkit-overflow-scrolling: touch;
    }
    .nav-scroll::-webkit-scrollbar { display: none; }
    .nav-list {
      display: flex;
      align-items: center;
      gap: 0.22rem;
      list-style: none;
      margin: 0;
      padding: 0.48rem 0;
      min-width: max-content;
    }
    .nav-list a {
      display: inline-flex;
      align-items: center;
      gap: 0.34rem;
      min-block-size: 38px;
      padding: 0.3rem 0.68rem;
      border-radius: 999px;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.83rem;
      color: var(--ink);
      white-space: nowrap;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .nav-count {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 0.06rem 0.38rem;
      border-radius: 999px;
      background: rgba(25, 30, 26, 0.08);
      color: var(--muted);
    }
    html[data-theme="dark"] .nav-count {
      background: rgba(255, 255, 255, 0.1);
    }
    .nav-list a:hover {
      background: var(--surface);
      color: var(--green);
    }
    .nav-list a[aria-current="page"] {
      background: var(--green);
      color: #fff;
    }
    html[data-theme="dark"] .nav-list a[aria-current="page"] {
      color: #0c140e;
    }
    .nav-list a[aria-current="page"] .nav-count {
      background: rgba(255, 255, 255, 0.22);
      color: inherit;
    }

    /* Cinta de Última Hora animada (marquee continuo con pausa al pasar o enfocar) */
    .ticker-bar {
      margin-block-start: 1rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-left: 4px solid var(--amber);
      border-radius: var(--radius-sm);
      padding: 0.55rem 0.85rem;
      display: flex;
      align-items: center;
      gap: 0.85rem;
      box-shadow: var(--shadow-sm);
      overflow: hidden;
    }
    .ticker-label {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.74rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--amber);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .ticker-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--amber);
      box-shadow: 0 0 0 0 rgba(184, 93, 34, 0.55);
      animation: pulse-dot 2.2s infinite;
    }
    @keyframes pulse-dot {
      0% { box-shadow: 0 0 0 0 rgba(184, 93, 34, 0.55); }
      70% { box-shadow: 0 0 0 7px rgba(184, 93, 34, 0); }
      100% { box-shadow: 0 0 0 0 rgba(184, 93, 34, 0); }
    }
    .ticker-viewport {
      flex: 1;
      min-inline-size: 0;
      overflow: hidden;
      mask-image: linear-gradient(90deg, transparent, #000 20px, #000 calc(100% - 20px), transparent);
      -webkit-mask-image: linear-gradient(90deg, transparent, #000 20px, #000 calc(100% - 20px), transparent);
    }
    .ticker-track {
      display: flex;
      align-items: center;
      width: max-content;
      animation: ticker-marquee var(--ticker-duration, 32s) linear infinite;
      will-change: transform;
    }
    .ticker-bar:hover .ticker-track,
    .ticker-bar:focus-within .ticker-track {
      animation-play-state: paused;
    }
    @keyframes ticker-marquee {
      0% { transform: translateX(0); }
      100% { transform: translateX(-50%); }
    }
    .ticker-group {
      display: flex;
      align-items: center;
      gap: 1.15rem;
      padding-inline-end: 1.15rem;
    }
    .ticker-link {
      display: inline-flex;
      align-items: center;
      gap: 0.55rem;
      font-size: 0.88rem;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      color: var(--ink);
    }
    .ticker-link::after {
      content: "◆";
      font-size: 0.6rem;
      color: var(--amber);
      opacity: 0.65;
    }
    .ticker-link:hover { color: var(--amber); text-decoration: underline; }
    @media (prefers-reduced-motion: reduce) {
      .ticker-viewport {
        overflow-x: auto;
        mask-image: none;
        -webkit-mask-image: none;
      }
      .ticker-track { animation: none; }
      .ticker-group[aria-hidden="true"] { display: none; }
    }

    /* Escenario principal con carriles laterales de Google AdSense (sin mover la columna central de 1180px) */
    .portal-stage {
      flex: 1;
      width: 100%;
    }
    .portal-center {
      min-inline-size: 0;
      width: 100%;
    }
    .side-rail {
      display: none;
    }
    .side-slot {
      inline-size: 160px;
      min-block-size: 600px;
      flex-direction: column;
      align-items: center;
      gap: 0.35rem;
    }
    .side-slot[data-slot-ready="true"] {
      display: flex;
    }
    .side-slot[data-slot-ready="false"] {
      display: none;
    }
    .side-slot-label {
      font-size: 0.68rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .side-preview-note {
      display: none;
    }
    html[data-ad-preview="true"] .side-slot[data-slot-ready="false"] {
      display: flex;
      justify-content: center;
      padding: 0.9rem 0.65rem;
      border: 1.5px dashed var(--border-strong);
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--muted);
      text-align: center;
    }
    html[data-ad-preview="true"] .side-slot[data-slot-ready="false"] .side-preview-note {
      display: block;
      font-size: 0.76rem;
      line-height: 1.45;
    }
    @media (min-width: 1480px) {
      .portal-stage {
        display: grid;
        grid-template-columns: minmax(120px, 1fr) minmax(0, 1180px) minmax(120px, 1fr);
        grid-template-areas: "left-rail center right-rail";
        column-gap: 12px;
        align-items: start;
        padding-inline: 12px;
      }
      .portal-center {
        grid-area: center;
      }
      .portal-center > .wrap,
      .portal-center > main.wrap {
        width: 100%;
      }
      .side-rail {
        display: flex;
        position: sticky;
        inset-block-start: 1rem;
        padding-block: 1rem;
      }
      .side-rail--left { grid-area: left-rail; justify-content: flex-end; }
      .side-rail--right { grid-area: right-rail; justify-content: flex-start; }
      .side-slot { inline-size: 120px; }
    }
    @media (min-width: 1580px) {
      .portal-stage {
        grid-template-columns: minmax(160px, 1fr) minmax(0, 1180px) minmax(160px, 1fr);
        grid-template-areas: "left-rail center right-rail";
        column-gap: 16px;
        padding-inline: 16px;
      }
      .side-slot { inline-size: 160px; }
    }

    /* Popover nativo de pronóstico de 3 días */
    .weather-popover {
      border: 1px solid var(--border-strong);
      border-radius: var(--radius);
      background: var(--surface);
      color: var(--ink);
      padding: 1rem 1.15rem;
      width: min(92vw, 440px);
      max-height: 85dvh;
      overflow-y: auto;
      box-shadow: var(--shadow-md);
      margin: auto;
    }
    @supports not selector(:popover-open) {
      [popover]:not(.\:popover-open) {
        display: none;
      }
    }
    .weather-popover:is(:popover-open, .\:popover-open) {
      display: block;
    }
    .weather-popover::backdrop {
      background: rgba(16, 22, 18, 0.55);
      backdrop-filter: blur(3px);
    }
    .weather-popover-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding-bottom: 0.65rem;
      border-bottom: 1px solid var(--border);
      margin-bottom: 0.85rem;
    }
    .weather-popover-head h2 {
      margin: 0;
      font-family: var(--font-serif);
      font-size: 1.08rem;
      color: var(--ink-strong);
    }
    .weather-popover-close {
      min-block-size: 36px;
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      border: 1px solid var(--border-strong);
      background: var(--surface-soft);
      color: var(--ink-strong);
      font: inherit;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
    }
    .forecast-grid {
      display: grid;
      gap: 0.55rem;
    }
    .forecast-day {
      display: grid;
      grid-template-columns: 1fr auto auto;
      align-items: center;
      gap: 0.65rem;
      padding: 0.55rem 0.7rem;
      border-radius: var(--radius-sm);
      background: var(--paper);
      border: 1px solid var(--border);
      font-size: 0.85rem;
    }
    .forecast-day-name {
      font-weight: 700;
      color: var(--ink-strong);
      display: block;
    }
    .forecast-day-cond {
      font-size: 0.76rem;
      color: var(--muted);
    }
    .forecast-temps {
      font-weight: 700;
      white-space: nowrap;
      color: var(--ink-strong);
    }
    .forecast-rain {
      font-size: 0.76rem;
      color: var(--muted);
      white-space: nowrap;
    }
    .weather-astro {
      margin-top: 0.85rem;
      padding-top: 0.65rem;
      border-top: 1px dashed var(--border);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.45rem;
      font-size: 0.76rem;
      color: var(--muted);
    }

    /* Barra condicional de La Audiencia Zumba (solo visible cuando hay notas de comunidad) */
    .audiencia-bar {
      --audiencia-accent: #9a5b13;
      margin-block-start: 0.75rem;
      background: linear-gradient(90deg, rgba(154, 91, 19, 0.09), var(--surface) 45%);
      border: 1px solid var(--border);
      border-left: 4px solid var(--audiencia-accent);
      border-radius: var(--radius-sm);
      padding: 0.6rem 0.9rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem 0.95rem;
      box-shadow: var(--shadow-sm);
    }
    html[data-theme="dark"] .audiencia-bar {
      --audiencia-accent: #e6a84c;
      background: linear-gradient(90deg, rgba(230, 168, 76, 0.12), var(--surface) 45%);
    }
    .audiencia-head {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      flex-shrink: 0;
    }
    .audiencia-label {
      font-size: 0.74rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--audiencia-accent);
      white-space: nowrap;
    }
    .audiencia-count {
      font-size: 0.72rem;
      font-weight: 800;
      padding: 0.08rem 0.45rem;
      border-radius: 999px;
      background: var(--gold-soft);
      color: var(--audiencia-accent);
    }
    .audiencia-items {
      flex: 1 1 260px;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      overflow-x: auto;
      scrollbar-width: none;
      min-inline-size: 0;
    }
    .audiencia-items::-webkit-scrollbar { display: none; }
    .audiencia-item {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.25rem 0.6rem 0.25rem 0.3rem;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border);
      text-decoration: none;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--ink-strong);
      white-space: nowrap;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .audiencia-item:hover {
      border-color: var(--audiencia-accent);
      background: var(--surface-hover);
    }
    .audiencia-thumb {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      object-fit: cover;
      flex-shrink: 0;
    }
    .audiencia-more {
      margin-inline-start: auto;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--audiencia-accent);
      text-decoration: none;
      white-space: nowrap;
    }
    .audiencia-more:hover { text-decoration: underline; }

    /* Portada Hero dinámica (carrusel de portada, video y últimas notas) */
    .hero-showcase {
      margin-block: 1.15rem 1.25rem;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 1.15rem;
      align-items: stretch;
    }
    @media (min-width: 900px) {
      .hero-showcase {
        grid-template-columns: minmax(0, 1.38fr) minmax(0, 1fr);
      }
    }
    .hero-stage {
      position: relative;
      inline-size: 100%;
      min-inline-size: 0;
      background: #101612;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      box-shadow: var(--shadow-sm);
      aspect-ratio: 2000 / 1116;
      min-block-size: 240px;
    }
    .hero-slides {
      position: relative;
      width: 100%;
      height: 100%;
    }
    .hero-slide {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
      z-index: 0;
      transition: opacity 0.35s ease, visibility 0.35s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #101612;
    }
    .hero-slide.is-active {
      opacity: 1;
      visibility: visible;
      pointer-events: auto;
      z-index: 2;
    }
    .hero-slide:not(.is-active) .hero-slide-overlay {
      opacity: 0;
    }
    .hero-slide-bg {
      position: absolute;
      inset: -12px;
      width: calc(100% + 24px);
      height: calc(100% + 24px);
      object-fit: cover;
      filter: blur(18px) brightness(0.45);
      transform: scale(1.06);
      pointer-events: none;
    }
    .hero-slide-media {
      position: relative;
      z-index: 1;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .hero-slide[data-slide-type="brand"] .hero-slide-media {
      background: #f5efe2;
    }
    .hero-slide-overlay {
      position: absolute;
      inset-inline: 0;
      inset-block-end: 0;
      z-index: 2;
      padding: 2.2rem 1rem 2.25rem;
      background: linear-gradient(to top, rgba(10, 15, 11, 0.94) 0%, rgba(10, 15, 11, 0.72) 62%, transparent 100%);
      color: #f8f4eb;
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      transition: opacity 0.2s ease;
    }
    .hero-slide-overlay--minimal {
      inset-block-start: 0.65rem;
      inset-block-end: auto;
      inset-inline-start: 0.65rem;
      inset-inline-end: auto;
      padding: 0;
      background: none;
      flex-direction: row;
      align-items: center;
      gap: 0.45rem;
    }
    .hero-slide-overlay--minimal .hero-slide-tag {
      background: rgba(12, 18, 14, 0.72);
      border-color: rgba(243, 200, 122, 0.45);
      backdrop-filter: blur(6px);
    }
    .hero-slide-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
      font-size: 0.72rem;
      color: #e0d7c3;
    }
    .hero-slide-tag {
      padding: 0.14rem 0.5rem;
      border-radius: 999px;
      background: rgba(243, 200, 122, 0.2);
      border: 1px solid rgba(243, 200, 122, 0.45);
      color: #f6d591;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .hero-slide-title {
      margin: 0;
      font-family: var(--font-serif);
      font-size: clamp(0.98rem, 0.85rem + 0.55vw, 1.28rem);
      line-height: 1.22;
      color: #fff;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .hero-slide-lead {
      margin: 0;
      font-size: 0.82rem;
      line-height: 1.4;
      color: rgba(248, 244, 235, 0.86);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    @media (max-width: 560px) {
      .hero-slide-lead { display: none; }
      .hero-slide-overlay { padding: 1.5rem 0.75rem 2rem; }
    }
    .hero-slide-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
      margin-top: 0.2rem;
    }
    .hero-slide-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      min-block-size: 32px;
      padding: 0.22rem 0.72rem;
      border-radius: 999px;
      font-size: 0.76rem;
      font-weight: 700;
      text-decoration: none;
      background: #2f7a4e;
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.16);
      transition: background 0.15s ease;
    }
    .hero-slide-btn:hover { background: #1f5a38; }
    .hero-slide-btn--fb {
      background: rgba(255, 255, 255, 0.14);
      color: #f8f4eb;
    }
    .hero-slide-btn--fb:hover { background: rgba(255, 255, 255, 0.24); }

    .hero-controls {
      position: absolute;
      inset-block-start: 0.65rem;
      inset-inline-end: 0.65rem;
      z-index: 4;
      display: flex;
      align-items: center;
      gap: 0.32rem;
    }
    .hero-ctrl-btn {
      min-inline-size: 32px;
      min-block-size: 32px;
      padding: 0.2rem 0.52rem;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(12, 18, 14, 0.72);
      color: #fff;
      font: inherit;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      backdrop-filter: blur(6px);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .hero-ctrl-btn:hover { background: rgba(12, 18, 14, 0.92); }
    .hero-ctrl-btn[hidden] { display: none; }
    .hero-dots {
      position: absolute;
      inset-inline: 0;
      inset-block-end: 0.55rem;
      z-index: 4;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 0.38rem;
      pointer-events: auto;
    }
    .hero-dot {
      width: 20px;
      height: 5px;
      border-radius: 999px;
      border: none;
      padding: 0;
      background: rgba(255, 255, 255, 0.38);
      cursor: pointer;
      transition: width 0.2s ease, background 0.2s ease;
    }
    .hero-dot[aria-selected="true"] {
      width: 34px;
      background: #f3c87a;
    }

    /* Sección Zumbido TV · Canal de YouTube En Vivo */
    .live-tv-section {
      margin-block: 0 1.35rem;
      background: linear-gradient(135deg, #101813 0%, #19281f 60%, #141c17 100%);
      color: #f4efe4;
      border: 1px solid #2d3f33;
      border-left: 4px solid #d93829;
      border-radius: var(--radius);
      padding: clamp(0.9rem, 0.8rem + 0.6vw, 1.3rem);
      box-shadow: var(--shadow-sm);
      display: grid;
      grid-template-columns: 1fr;
      gap: 1rem 1.35rem;
      align-items: center;
    }
    @media (min-width: 820px) {
      .live-tv-section {
        grid-template-columns: minmax(260px, 380px) 1fr;
      }
    }
    .live-tv-frame {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: radial-gradient(circle at 30% 25%, rgba(217, 56, 41, 0.22), transparent 55%),
                  radial-gradient(circle at 80% 75%, rgba(84, 168, 115, 0.18), transparent 55%),
                  #0b100d;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.55rem;
      padding: 1rem;
      text-align: center;
    }
    .live-tv-frame iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .live-studio-logo {
      width: 56px;
      height: 56px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid #f3c87a;
      box-shadow: 0 0 0 6px rgba(217, 56, 41, 0.16);
    }
    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      background: rgba(217, 56, 41, 0.22);
      border: 1px solid rgba(255, 92, 92, 0.5);
      color: #ffb4ad;
      font-size: 0.72rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .live-tv-info h2 {
      margin: 0.45rem 0 0.4rem;
      font-family: var(--font-serif);
      font-size: clamp(1.18rem, 1.05rem + 0.55vw, 1.55rem);
      line-height: 1.2;
      color: #fff;
    }
    .live-tv-info p {
      margin: 0 0 0.85rem;
      color: #cfd8d1;
      font-size: 0.9rem;
      max-width: 60ch;
    }
    .live-tv-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem;
    }
    .live-tv-secondary {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      min-block-size: 40px;
      padding: 0.4rem 0.95rem;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      background: rgba(255, 255, 255, 0.08);
      color: #f4efe4;
      font-size: 0.84rem;
      font-weight: 600;
      text-decoration: none;
    }
    .live-tv-secondary:hover { background: rgba(255, 255, 255, 0.16); }
    .live-play-facade {
      position: relative;
      display: block;
      width: 100%;
      height: 100%;
      border: 0;
      padding: 0;
      background: #0b100d;
      cursor: pointer;
    }
    .live-play-facade img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: transform 0.25s ease, filter 0.25s ease;
    }
    .live-play-facade:hover img {
      transform: scale(1.03);
      filter: brightness(0.85);
    }
    .live-play-badge {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 0.4rem;
      background: radial-gradient(circle, rgba(12, 18, 14, 0.35), rgba(12, 18, 14, 0.7));
      color: #fff;
    }
    .live-play-circle {
      width: 58px;
      height: 58px;
      border-radius: 50%;
      background: #d93829;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      transition: transform 0.18s ease, background 0.18s ease;
    }
    .live-play-facade:hover .live-play-circle {
      transform: scale(1.08);
      background: #ef4434;
    }
    .live-play-label {
      font-size: 0.76rem;
      font-weight: 700;
      padding: 0.18rem 0.6rem;
      border-radius: 999px;
      background: rgba(12, 18, 14, 0.78);
      border: 1px solid rgba(255, 255, 255, 0.2);
    }

    /* Página y tarjetas de Videos de YouTube */
    .videos-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(315px, 100%), 1fr));
      gap: 1.25rem;
      margin-block-end: 2rem;
    }
    .video-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: var(--shadow-sm);
      transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
    }
    .video-card[hidden] { display: none; }
    .video-card:hover {
      transform: translateY(-3px);
      box-shadow: var(--shadow-md);
      border-color: var(--border-strong);
    }
    .video-thumb-btn {
      position: relative;
      display: block;
      width: 100%;
      aspect-ratio: 16 / 9;
      padding: 0;
      border: 0;
      background: #0b100d;
      cursor: pointer;
      overflow: hidden;
    }
    .video-thumb-btn img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .video-thumb-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(to top, rgba(10, 15, 11, 0.65), transparent 55%);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .video-card-body {
      padding: 0.95rem 1.1rem 1.05rem;
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      flex: 1;
    }
    .video-card-title {
      margin: 0;
      font-family: var(--font-serif);
      font-size: 1.08rem;
      line-height: 1.28;
      color: var(--ink-strong);
    }
    .video-card-desc {
      margin: 0;
      font-size: 0.88rem;
      color: var(--muted);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .video-card-foot {
      margin-top: auto;
      padding-top: 0.65rem;
      border-top: 1px dashed var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.78rem;
      color: var(--muted);
    }
    .video-play-link {
      font: inherit;
      font-weight: 700;
      color: #b12424;
      background: none;
      border: 0;
      padding: 0;
      cursor: pointer;
    }
    html[data-theme="dark"] .video-play-link { color: #ff7a70; }
    .video-play-link:hover { text-decoration: underline; }
    .video-playlist-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 1rem 1.2rem;
      margin-block-end: 2.25rem;
      box-shadow: var(--shadow-sm);
    }
    .video-playlist-box summary {
      cursor: pointer;
      font-weight: 700;
      color: var(--ink-strong);
      list-style-position: inside;
    }
    .video-playlist-frame {
      margin-top: 0.9rem;
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      border-radius: 12px;
      overflow: hidden;
      background: #0b100d;
      border: 1px solid var(--border);
    }
    .video-playlist-frame iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    dialog.video-dialog {
      border: 1px solid var(--border-strong);
      border-radius: var(--radius);
      padding: 0.85rem;
      background: #101612;
      color: #f5efe2;
      width: min(94vw, 960px);
      max-height: 92dvh;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    }
    dialog.video-dialog[open] {
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
    }
    dialog.video-dialog::backdrop {
      background: rgba(10, 14, 11, 0.86);
      backdrop-filter: blur(5px);
    }
    .video-dialog-stage {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #000;
      border-radius: 10px;
      overflow: hidden;
    }
    .video-dialog-stage iframe {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    .hero-panel {
      min-inline-size: 0;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: clamp(1.15rem, 1rem + 1vw, 1.75rem);
      box-shadow: var(--shadow-sm);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 1rem;
      position: relative;
      overflow: hidden;
    }
    .hero-panel::before {
      content: "";
      position: absolute;
      inset-block-start: 0;
      inset-inline: 0;
      height: 4px;
      background: linear-gradient(90deg, var(--green), var(--gold), var(--amber));
    }
    .hero-kicker {
      font-size: 0.76rem;
      font-weight: 800;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--gold);
    }
    .hero-panel h1 {
      font-family: var(--font-serif);
      font-size: clamp(1.45rem, 1.2rem + 1vw, 2rem);
      line-height: 1.16;
      margin: 0.35rem 0 0.65rem;
      color: var(--ink-strong);
      text-wrap: balance;
    }
    .hero-desc {
      margin: 0;
      color: var(--muted);
      font-size: 0.95rem;
      text-wrap: pretty;
    }
    .hero-stats {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }
    .hero-stat-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.3rem 0.65rem;
      border-radius: 999px;
      background: var(--surface-soft);
      border: 1px solid var(--border);
      font-size: 0.8rem;
      font-weight: 600;
      text-decoration: none;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .hero-stat-chip:hover {
      border-color: var(--green);
      background: var(--green-soft);
    }
    .hero-panel-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem;
      padding-top: 0.85rem;
      border-top: 1px solid var(--border);
    }
    .hero-latest-link {
      font-weight: 700;
      font-size: 0.88rem;
      color: var(--green);
      text-decoration: none;
    }
    .hero-latest-link:hover { text-decoration: underline; }

    /* Barra de herramientas: buscador + filtros */
    .toolbar {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 0.9rem 1.05rem;
      margin-block: 0 1.35rem;
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
      box-shadow: var(--shadow-sm);
    }
    .toolbar-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.85rem;
    }
    .section-heading {
      margin: 0;
      font-family: var(--font-serif);
      font-size: clamp(1.15rem, 1.05rem + 0.45vw, 1.45rem);
      color: var(--ink-strong);
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
    }
    .section-heading span {
      font-family: var(--font-sans);
      font-size: 0.85rem;
      font-weight: 600;
      color: var(--muted);
    }
    search form {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
      align-items: center;
    }
    .search-box {
      position: relative;
      display: flex;
      align-items: center;
    }
    input[type="search"] {
      font: inherit;
      font-size: max(0.95rem, 1em);
      min-block-size: 44px;
      padding: 0.45rem 2.3rem 0.45rem 1rem;
      border: 1px solid var(--border-strong);
      border-radius: 999px;
      background: var(--paper);
      color: var(--ink);
      min-width: min(345px, 82vw);
    }
    input[type="search"]::placeholder { color: var(--muted); }
    .search-clear {
      position: absolute;
      inset-inline-end: 0.45rem;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: none;
      background: var(--surface-soft);
      color: var(--ink);
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .search-clear[hidden] { display: none; }
    .filter-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      padding-top: 0.25rem;
      border-top: 1px dashed var(--border);
    }
    .filter-chip {
      min-block-size: 36px;
      padding: 0.3rem 0.8rem;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--paper);
      color: var(--ink);
      font: inherit;
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }
    .filter-chip:hover { border-color: var(--green); }
    .filter-chip[aria-pressed="true"] {
      background: var(--green);
      color: #fff;
      border-color: var(--green);
    }
    html[data-theme="dark"] .filter-chip[aria-pressed="true"] { color: #0c140e; }

    /* Tarjetas de noticias (siguiendo arquitectura de regiones directas) */
    .featured-slot {
      margin-block-end: 1.5rem;
    }
    .news-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(315px, 100%), 1fr));
      gap: 1.25rem;
      margin-block-end: 2.25rem;
    }
    .card {
      container-type: inline-size;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      display: grid;
      grid-template-rows: auto auto 1fr auto;
      gap: 0.65rem;
      padding-block-end: 1.05rem;
      box-shadow: var(--shadow-sm);
      transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
    }
    .card[hidden] { display: none; }
    .card:has(a.card-link) { position: relative; }
    .card a.card-link {
      text-decoration: none;
      color: inherit;
    }
    .card a.card-link::after {
      content: "";
      position: absolute;
      inset: 0;
    }
    .card:has(a.card-link) :is(a:not(.card-link), button, video[controls]) {
      position: relative;
      z-index: 1;
    }
    .card:has(a.card-link:hover) {
      transform: translateY(-3px);
      box-shadow: var(--shadow-md);
      border-color: var(--border-strong);
    }
    .card a.card-link:focus-visible { outline: none; }
    .card:has(a.card-link:focus-visible) {
      outline: 3px solid var(--amber);
      outline-offset: 2px;
    }
    .card > img, .card > video {
      width: 100%;
      aspect-ratio: 16 / 10;
      object-fit: cover;
      object-position: center 25%;
      background: #141814;
    }
    .card > header, .card > p, .card > footer {
      padding-inline: 1.1rem;
    }
    .card > header { padding-block-start: 0.9rem; }
    .card > img + header, .card > video + header { padding-block-start: 0.25rem; }
    .card-meta-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.45rem;
      margin-bottom: 0.35rem;
    }
    .media-badge {
      font-size: 0.74rem;
      font-weight: 700;
      color: var(--muted);
      background: var(--surface-soft);
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
    }
    .card h2, .card h3 {
      margin: 0;
      font-family: var(--font-serif);
      font-size: clamp(1.12rem, 1rem + 0.4vw, 1.38rem);
      font-weight: 700;
      line-height: 1.24;
      color: var(--ink-strong);
      text-wrap: balance;
    }
    .card p {
      margin: 0;
      color: var(--muted);
      font-size: 0.93rem;
      line-height: 1.55;
      text-wrap: pretty;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .card > footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      font-size: 0.8rem;
      color: var(--muted);
      padding-top: 0.65rem;
      border-top: 1px dashed var(--border);
      margin-inline: 1.1rem;
      padding-inline: 0;
    }
    .card-read-cta {
      font-weight: 700;
      color: var(--green);
      white-space: nowrap;
    }

    @container (min-width: 640px) {
      .card.featured:has(> img, > video) {
        grid-template-columns: 1.2fr 1fr;
        grid-template-rows: auto 1fr auto;
        padding-block-end: 0;
      }
      .card.featured:has(> img, > video) > img,
      .card.featured:has(> img, > video) > video {
        grid-column: 1;
        grid-row: 1 / -1;
        height: 100%;
        min-height: 300px;
        aspect-ratio: auto;
      }
      .card.featured:has(> img, > video) > header,
      .card.featured:has(> img, > video) > p,
      .card.featured:has(> img, > video) > footer {
        grid-column: 2;
        padding-inline: 1.45rem;
      }
      .card.featured:has(> img, > video) > footer {
        margin-inline: 1.45rem;
        padding-inline: 0;
        padding-block-end: 1.25rem;
      }
      .card.featured:has(> img, > video) > header { padding-block-start: 1.35rem; }
      .card.featured h2 { font-size: clamp(1.35rem, 1.15rem + 0.7vw, 1.8rem); }
      .card.featured p { -webkit-line-clamp: 4; font-size: 0.98rem; }
    }

    .cat-pill {
      --cat-accent: var(--green);
      display: inline-flex;
      align-items: center;
      gap: 0.38rem;
      padding: 0.22rem 0.65rem;
      border-radius: 999px;
      background: var(--surface-soft);
      color: var(--ink-strong);
      border: 1px solid var(--border);
      font-size: 0.74rem;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      text-decoration: none;
    }
    .cat-pill::before {
      content: "";
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--cat-accent);
      flex-shrink: 0;
    }
    html[data-theme="dark"] .cat-pill {
      --cat-accent: var(--cat-accent-dark, var(--green));
    }

    /* Encabezado de página de categoría */
    .category-banner {
      margin-block: 1.35rem 1.25rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-top: 4px solid var(--cat-accent, var(--green));
      border-radius: var(--radius);
      padding: clamp(1.1rem, 1rem + 0.8vw, 1.6rem);
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      box-shadow: var(--shadow-sm);
    }
    .category-banner h1 {
      margin: 0.35rem 0 0.25rem;
      font-family: var(--font-serif);
      font-size: clamp(1.65rem, 1.35rem + 1vw, 2.25rem);
      color: var(--ink-strong);
    }
    .category-banner p {
      margin: 0;
      color: var(--muted);
      max-width: 60ch;
    }
    .category-banner-aside {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 0.45rem;
    }
    @media (min-width: 720px) {
      .category-banner-aside {
        align-items: flex-end;
      }
    }
    .category-count {
      font-size: 0.88rem;
      font-weight: 700;
      color: var(--muted);
    }

    /* Breadcrumb */
    .breadcrumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.83rem;
      color: var(--muted);
      margin-block: 1.15rem 0.75rem;
    }
    .breadcrumb a {
      text-decoration: none;
      font-weight: 600;
    }
    .breadcrumb a:hover { color: var(--green); text-decoration: underline; }

    /* Barra de progreso de lectura */
    .read-progress {
      position: fixed;
      inset-block-start: 0;
      inset-inline-start: 0;
      width: 100%;
      height: 3px;
      background: transparent;
      z-index: 50;
      pointer-events: none;
    }
    .read-progress-bar {
      height: 100%;
      width: 100%;
      background: linear-gradient(90deg, var(--green), var(--gold), var(--amber));
      transform-origin: left center;
      transform: scaleX(0);
    }
    @supports (animation-timeline: scroll()) {
      .read-progress-bar {
        animation: grow-progress linear both;
        animation-timeline: scroll(root);
      }
      @keyframes grow-progress {
        from { transform: scaleX(0); }
        to { transform: scaleX(1); }
      }
    }

    /* Página individual de artículo */
    .article-shell {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: clamp(1.2rem, 1rem + 1.8vw, 2.6rem);
      margin-block: 0.5rem 2.25rem;
      box-shadow: var(--shadow-sm);
    }
    .article-header {
      max-width: 70ch;
      margin-inline: auto;
      margin-block-end: 1.5rem;
    }
    .article-header h1 {
      font-family: var(--font-serif);
      font-size: clamp(1.65rem, 1.3rem + 1.6vw, 2.55rem);
      font-weight: 800;
      line-height: 1.16;
      margin: 0.75rem 0;
      color: var(--ink-strong);
      text-wrap: balance;
    }
    .article-lead {
      font-size: 1.12rem;
      line-height: 1.55;
      color: var(--muted);
      margin: 0.65rem 0 0;
      padding-inline-start: 0.95rem;
      border-inline-start: 3px solid var(--gold);
      text-wrap: pretty;
    }
    .article-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.55rem 1.1rem;
      color: var(--muted);
      font-size: 0.86rem;
      margin-top: 1rem;
      padding-top: 0.85rem;
      border-top: 1px solid var(--border);
    }

    .article-gallery {
      max-width: 820px;
      margin-inline: auto;
      margin-block: 1.5rem 1.75rem;
      display: grid;
      grid-template-columns: 1fr;
      gap: 0.85rem;
    }
    .article-gallery.multi {
      grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
    }
    .article-media {
      position: relative;
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid var(--border);
      background: #111512;
      margin: 0;
    }
    .article-media img, .article-media video {
      width: 100%;
      max-height: 540px;
      object-fit: contain;
      background: #111512;
    }
    .article-gallery.multi .article-media {
      background: var(--surface-soft);
    }
    .article-gallery.multi .article-media img {
      aspect-ratio: 4 / 3;
      object-fit: contain;
      padding: 0.35rem;
      background: transparent;
    }
    .zoom-trigger {
      position: absolute;
      inset-block-end: 0.65rem;
      inset-inline-end: 0.65rem;
      min-block-size: 36px;
      padding: 0.3rem 0.75rem;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(16, 22, 18, 0.78);
      color: #fff;
      font: inherit;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      backdrop-filter: blur(6px);
    }
    .zoom-trigger:hover { background: rgba(16, 22, 18, 0.94); }

    .article-body {
      max-width: 65ch;
      margin-inline: auto;
      font-size: 1.07rem;
      line-height: 1.75;
      text-wrap: pretty;
    }
    .article-body p { margin-block: 0 1.2rem; }
    .article-body p:first-child::first-letter {
      font-family: var(--font-serif);
      font-size: 2.8rem;
      font-weight: 800;
      line-height: 0.88;
      float: left;
      padding-inline-end: 0.55rem;
      padding-block-start: 0.15rem;
      color: var(--green);
    }

    .article-seal {
      max-width: 65ch;
      margin-inline: auto;
      margin-top: 1.6rem;
      padding: 0.95rem 1.15rem;
      border-left: 4px solid var(--gold);
      border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
      background: var(--surface-soft);
      font-weight: 700;
      color: var(--ink-strong);
    }
    .share-bar {
      max-width: 65ch;
      margin-inline: auto;
      margin-top: 1.5rem;
      padding-top: 1.2rem;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
    }
    .share-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      min-block-size: 44px;
      padding: 0.5rem 1rem;
      border-radius: 999px;
      border: 1px solid var(--border-strong);
      background: var(--paper);
      color: var(--ink-strong);
      text-decoration: none;
      font: inherit;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .share-btn:hover {
      background: var(--surface-soft);
      border-color: var(--green);
    }

    .related-section {
      margin-block: 0 2.5rem;
    }
    .related-section h2 {
      font-family: var(--font-serif);
      font-size: 1.4rem;
      margin-bottom: 1rem;
      color: var(--ink-strong);
    }

    /* Native Lightbox Dialog */
    dialog.lightbox-dialog {
      border: 1px solid var(--border-strong);
      border-radius: var(--radius);
      padding: 0.75rem;
      background: #121714;
      color: #f5efe2;
      max-width: min(94vw, 1020px);
      max-height: 92dvh;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    }
    dialog.lightbox-dialog[open] {
      display: flex;
      flex-direction: column;
    }
    dialog.lightbox-dialog:modal {
      overscroll-behavior: contain;
    }
    dialog.lightbox-dialog::backdrop {
      background: rgba(10, 14, 11, 0.86);
      backdrop-filter: blur(5px);
      overflow: hidden;
      overscroll-behavior: contain;
    }
    .lightbox-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.6rem;
    }
    .lightbox-top h2 {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      color: #e4decb;
    }
    .lightbox-close {
      min-block-size: 38px;
      padding: 0.3rem 0.85rem;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .lightbox-img {
      max-width: 100%;
      max-height: calc(92dvh - 5rem);
      margin-inline: auto;
      border-radius: 8px;
      object-fit: contain;
    }

    .empty-box {
      background: var(--surface);
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius);
      padding: 2.25rem 1.5rem;
      text-align: center;
      color: var(--muted);
      margin-block: 1.5rem 2.25rem;
    }
    .empty-box[hidden] { display: none; }
    .empty-box h2, .empty-box h3 {
      margin-top: 0;
      font-family: var(--font-serif);
      color: var(--ink-strong);
    }

    /* Footer editorial */
    footer.site-footer {
      border-top: 3px solid var(--green);
      background: var(--surface);
      padding-block: 2rem;
      margin-top: auto;
      color: var(--muted);
      font-size: 0.9rem;
    }
    .footer-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
      gap: 1.5rem 2rem;
      align-items: start;
    }
    .footer-brand {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      margin-bottom: 0.65rem;
    }
    .footer-brand img {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid var(--gold);
    }
    .footer-brand strong {
      font-family: var(--font-serif);
      font-size: 1.15rem;
      color: var(--ink-strong);
      display: block;
    }
    .footer-heading {
      font-size: 0.78rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--gold);
      margin: 0 0 0.65rem;
    }
    .footer-links {
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 0.35rem;
    }
    .footer-links a {
      text-decoration: none;
      font-weight: 500;
    }
    .footer-links a:hover { color: var(--green); text-decoration: underline; }
    .footer-emergency {
      margin-top: 1.5rem;
      padding: 0.85rem 1rem;
      border-radius: var(--radius-sm);
      background: var(--paper);
      border: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.65rem 1rem;
    }
    .footer-emergency-title {
      font-size: 0.76rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--green);
    }
    .footer-emergency-list {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .emergency-chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-block-size: 36px;
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border-strong);
      text-decoration: none;
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--ink-strong);
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .emergency-chip strong {
      color: var(--green);
      font-weight: 800;
    }
    .emergency-chip:hover {
      border-color: var(--green);
      background: var(--green-soft);
    }
    .footer-bottom {
      margin-top: 1.5rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.65rem;
      font-size: 0.82rem;
    }
  `;
}

function renderHeroCarousel(site, posts) {
  const slides = [
    {
      type: "brand",
      mediaUrl: "/brand/portada.jpg",
      categoryLabel: "Edición Oficial",
      dateText: site.updatedAt ? formatShortDateEs(site.updatedAt) : "Nayarit y México",
      title: site.name,
      lead: site.tagline,
      siteUrl: "#ultimas-publicaciones",
      siteCta: "Ver noticias ↓",
      fbUrl: site.facebookPageUrl,
    },
  ];

  const videoPost = posts.find((p) => (p.media || []).some((m) => m.type === "video"));
  if (videoPost) {
    const vid = (videoPost.media || []).find((m) => m.type === "video");
    const cat = CATEGORY_BY_SLUG[videoPost.category] || CATEGORIES[0];
    slides.push({
      type: "video",
      mediaUrl: vid.url,
      categoryLabel: `Video · ${cat.label}`,
      dateText: formatShortDateEs(videoPost.publishedAt),
      title: videoPost.title,
      lead: videoPost.lead,
      siteUrl: `/nota/${videoPost.slug}`,
      siteCta: "Leer nota →",
      fbUrl: buildFacebookPostUrl(videoPost.fbPostId, site.facebookPageUrl),
    });
  }

  const imagePosts = posts
    .filter((p) => (!videoPost || p.slug !== videoPost.slug) && (p.media || []).some((m) => m.type === "image"))
    .slice(0, 5);
  for (const p of imagePosts) {
    const img = (p.media || []).find((m) => m.type === "image");
    const cat = CATEGORY_BY_SLUG[p.category] || CATEGORIES[0];
    slides.push({
      type: "post",
      mediaUrl: img.url,
      categoryLabel: cat.label,
      dateText: formatShortDateEs(p.publishedAt),
      title: p.title,
      lead: p.lead,
      siteUrl: `/nota/${p.slug}`,
      siteCta: "Leer nota →",
      fbUrl: buildFacebookPostUrl(p.fbPostId, site.facebookPageUrl),
    });
  }

  const slidesHtml = slides
    .map((s, idx) => {
      const activeClass = idx === 0 ? " is-active" : "";
      const mediaMarkup =
        s.type === "video"
          ? `<video class="hero-slide-media" poster="/brand/portada.jpg" muted playsinline preload="metadata"><source src="${escapeHtml(s.mediaUrl)}" type="video/mp4"></video>`
          : `${s.type === "post" ? `<img class="hero-slide-bg" src="${escapeHtml(s.mediaUrl)}" alt="" aria-hidden="true"${idx > 0 ? ' loading="lazy"' : ""}>` : ""}<img class="hero-slide-media" src="${escapeHtml(s.mediaUrl)}" alt="${escapeHtml(s.title)}"${idx === 0 ? ' fetchpriority="high"' : ' loading="lazy"'}>`;

      const captionMarkup =
        s.type === "brand"
          ? `<figcaption class="hero-slide-overlay hero-slide-overlay--minimal">
              <span class="hero-slide-tag">${escapeHtml(s.categoryLabel)}</span>
            </figcaption>`
          : `<figcaption class="hero-slide-overlay">
              <div class="hero-slide-meta">
                <span class="hero-slide-tag">${escapeHtml(s.categoryLabel)}</span>
                ${s.dateText ? `<span>${escapeHtml(s.dateText)}</span>` : ""}
              </div>
              <h2 class="hero-slide-title">${escapeHtml(s.title)}</h2>
              ${s.lead ? `<p class="hero-slide-lead">${escapeHtml(s.lead)}</p>` : ""}
              <div class="hero-slide-actions">
                <a class="hero-slide-btn" href="${escapeHtml(s.siteUrl)}">${escapeHtml(s.siteCta)}</a>
                <a class="hero-slide-btn hero-slide-btn--fb" href="${escapeHtml(s.fbUrl)}" target="_blank" rel="noopener noreferrer">Ver en Facebook ↗</a>
              </div>
            </figcaption>`;

      return `
      <figure class="hero-slide${activeClass}" data-slide-index="${idx}" data-slide-type="${s.type}" aria-hidden="${idx === 0 ? "false" : "true"}">
        ${mediaMarkup}
        ${captionMarkup}
      </figure>`;
    })
    .join("");

  const dotsHtml =
    slides.length > 1
      ? `<div class="hero-dots" role="tablist" aria-label="Diapositivas de portada">
          ${slides
            .map(
              (s, idx) =>
                `<button type="button" class="hero-dot" role="tab" data-go-slide="${idx}" aria-selected="${idx === 0 ? "true" : "false"}" aria-label="Mostrar ${escapeHtml(s.title)}"></button>`
            )
            .join("")}
        </div>`
      : "";

  const controlsHtml =
    slides.length > 1
      ? `<div class="hero-controls">
          <button type="button" class="hero-ctrl-btn" id="hero-mute-btn" hidden aria-label="Activar sonido del video" title="Sonido">🔇</button>
          <button type="button" class="hero-ctrl-btn" id="hero-prev-btn" aria-label="Diapositiva anterior">‹</button>
          <button type="button" class="hero-ctrl-btn" id="hero-pause-btn" aria-pressed="false" aria-label="Pausar carrusel">⏸</button>
          <button type="button" class="hero-ctrl-btn" id="hero-next-btn" aria-label="Siguiente diapositiva">›</button>
        </div>`
      : "";

  return `
  <div class="hero-stage" id="hero-carousel" aria-roledescription="carrusel" aria-label="Escaparate informativo">
    <div class="hero-slides">
      ${slidesHtml}
    </div>
    ${controlsHtml}
    ${dotsHtml}
  </div>`;
}

function renderHeroCarouselScript() {
  return `
  <script>
    (() => {
      const root = document.getElementById('hero-carousel');
      if (!root) return;
      const slides = [...root.querySelectorAll('.hero-slide')];
      const dots = [...root.querySelectorAll('.hero-dot')];
      const prevBtn = document.getElementById('hero-prev-btn');
      const nextBtn = document.getElementById('hero-next-btn');
      const pauseBtn = document.getElementById('hero-pause-btn');
      const muteBtn = document.getElementById('hero-mute-btn');
      if (slides.length <= 1) return;

      const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let current = 0;
      let timerId = null;
      let userPaused = reducedMotion;
      let hoverPaused = false;
      let isMuted = true;

      const clearTimer = () => {
        if (timerId) {
          clearTimeout(timerId);
          timerId = null;
        }
      };

      const pauseAllVideos = (exceptVideo) => {
        for (const s of slides) {
          const v = s.querySelector('video');
          if (v && v !== exceptVideo) {
            v.pause();
            v.currentTime = 0;
          }
        }
      };

      const scheduleNext = () => {
        clearTimer();
        if (userPaused || hoverPaused) return;
        const activeSlide = slides[current];
        if (!activeSlide) return;
        if (activeSlide.dataset.slideType === 'video') {
          const vid = activeSlide.querySelector('video');
          if (vid && !vid.error) return;
        }
        timerId = setTimeout(() => goTo(current + 1), 5500);
      };

      const syncMuteUi = (vid) => {
        if (!muteBtn) return;
        if (!vid) {
          muteBtn.hidden = true;
          return;
        }
        muteBtn.hidden = false;
        vid.muted = isMuted;
        muteBtn.textContent = isMuted ? '🔇' : '🔊';
        muteBtn.setAttribute('aria-label', isMuted ? 'Activar sonido del video' : 'Silenciar video');
      };

      const goTo = (nextIdx) => {
        clearTimer();
        const target = (nextIdx + slides.length) % slides.length;
        slides.forEach((s, idx) => {
          const active = idx === target;
          s.classList.toggle('is-active', active);
          s.setAttribute('aria-hidden', active ? 'false' : 'true');
        });
        dots.forEach((d, idx) => {
          d.setAttribute('aria-selected', idx === target ? 'true' : 'false');
        });
        current = target;

        const activeSlide = slides[current];
        const activeVideo = activeSlide ? activeSlide.querySelector('video') : null;
        pauseAllVideos(activeVideo);
        syncMuteUi(activeVideo);

        if (activeVideo) {
          activeVideo.currentTime = 0;
          if (!userPaused) {
            const playPromise = activeVideo.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(() => {
                timerId = setTimeout(() => goTo(current + 1), 6500);
              });
            }
          }
        } else {
          scheduleNext();
        }
      };

      slides.forEach((s, idx) => {
        const vid = s.querySelector('video');
        if (!vid) return;
        vid.addEventListener('ended', () => {
          if (current === idx && !userPaused) {
            goTo(current + 1);
          }
        });
        vid.addEventListener('error', () => {
          if (current === idx) {
            timerId = setTimeout(() => goTo(current + 1), 4500);
          }
        });
      });

      if (prevBtn) prevBtn.addEventListener('click', () => goTo(current - 1));
      if (nextBtn) nextBtn.addEventListener('click', () => goTo(current + 1));
      dots.forEach((d) => {
        d.addEventListener('click', () => {
          const idx = Number(d.dataset.goSlide || 0);
          goTo(idx);
        });
      });

      if (pauseBtn) {
        const syncPauseBtn = () => {
          pauseBtn.setAttribute('aria-pressed', String(userPaused));
          pauseBtn.textContent = userPaused ? '▶' : '⏸';
          pauseBtn.setAttribute('aria-label', userPaused ? 'Reanudar carrusel' : 'Pausar carrusel');
        };
        syncPauseBtn();
        pauseBtn.addEventListener('click', () => {
          userPaused = !userPaused;
          syncPauseBtn();
          const vid = slides[current]?.querySelector('video');
          if (vid) {
            if (userPaused) vid.pause();
            else vid.play().catch(() => {});
          } else {
            scheduleNext();
          }
        });
      }

      if (muteBtn) {
        muteBtn.addEventListener('click', () => {
          isMuted = !isMuted;
          const vid = slides[current]?.querySelector('video');
          syncMuteUi(vid);
        });
      }

      root.addEventListener('mouseenter', () => {
        hoverPaused = true;
        clearTimer();
      });
      root.addEventListener('mouseleave', () => {
        hoverPaused = false;
        scheduleNext();
      });
      root.addEventListener('focusin', () => {
        hoverPaused = true;
        clearTimer();
      });
      root.addEventListener('focusout', () => {
        hoverPaused = false;
        scheduleNext();
      });

      let touchStartX = 0;
      root.addEventListener('touchstart', (e) => {
        touchStartX = e.changedTouches[0]?.clientX || 0;
      }, { passive: true });
      root.addEventListener('touchend', (e) => {
        const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
        if (Math.abs(dx) > 45) {
          goTo(dx < 0 ? current + 1 : current - 1);
        }
      }, { passive: true });

      scheduleNext();
    })();
  </script>`;
}

function renderYouTubeLiveSection(site, youtubeVideos = []) {
  const yt = site.youtube;
  const videoId = extractYouTubeId(yt.liveVideoId);
  const latestVideo = youtubeVideos[0] || null;
  const hasChannel = Boolean(yt.channelUrl);
  const badgeText = yt.isLive || videoId ? "EN VIVO · ZUMBIDO TV" : latestVideo ? "ZUMBIDO TV · YOUTUBE" : "EN VIVO · PRÓXIMAMENTE";

  let mediaFrameHtml = "";
  if (videoId) {
    mediaFrameHtml = `
      <div class="live-tv-frame">
        <iframe
          src="https://www.youtube-nocookie.com/embed/${escapeHtml(videoId)}?rel=0"
          title="${escapeHtml(yt.title)}"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen></iframe>
      </div>`;
  } else if (latestVideo) {
    mediaFrameHtml = `
      <div class="live-tv-frame" id="live-tv-player-frame" style="padding:0;">
        <button type="button" class="live-play-facade" id="live-play-facade" data-yt-id="${escapeHtml(latestVideo.id)}" data-yt-title="${escapeHtml(latestVideo.title)}" aria-label="Reproducir video: ${escapeHtml(latestVideo.title)}">
          <img src="${escapeHtml(latestVideo.thumbnail)}" alt="${escapeHtml(latestVideo.title)}" loading="lazy">
          <span class="live-play-badge">
            <span class="live-play-circle" aria-hidden="true">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
            </span>
            <span class="live-play-label">Reproducir último video</span>
          </span>
        </button>
      </div>`;
  } else {
    mediaFrameHtml = `
      <div class="live-tv-frame">
        <img class="live-studio-logo" src="/brand/logo.jpg" alt="Logo ${escapeHtml(site.name)}" width="56" height="56" loading="lazy">
        <span class="live-pill"><span class="live-dot" aria-hidden="true"></span>${escapeHtml(badgeText)}</span>
        <span style="font-size:0.84rem;font-weight:700;color:#f8f4eb;">Canal de YouTube listo para transmitir</span>
      </div>`;
  }

  const primaryCta = `<a class="btn-live" href="/videos"><span class="live-dot" aria-hidden="true"></span>Ver todos los videos (${youtubeVideos.length}) →</a>`;
  const channelCta = hasChannel
    ? `<a class="live-tv-secondary" href="${escapeHtml(yt.channelUrl)}" target="_blank" rel="noopener noreferrer">Suscribirse en YouTube ↗</a>`
    : "";

  const headingText = !videoId && latestVideo ? latestVideo.title : yt.title;
  const descText = !videoId && latestVideo && latestVideo.description ? latestVideo.description : yt.description;

  return `
  <section id="zumbido-live" class="live-tv-section" aria-label="Canal de YouTube y transmisiones en vivo">
    ${mediaFrameHtml}
    <div class="live-tv-info">
      <span class="live-pill"><span class="live-dot" aria-hidden="true"></span>${escapeHtml(badgeText)}</span>
      <h2>${escapeHtml(headingText)}</h2>
      <p>${escapeHtml(descText)}</p>
      <div class="live-tv-actions">
        ${primaryCta}
        ${channelCta}
        <a class="live-tv-secondary" href="https://t.me/autofpost_bot?start=reporte" target="_blank" rel="noopener noreferrer">Enviar tema ciudadano</a>
      </div>
    </div>
  </section>`;
}

function renderYouTubeLiveScript() {
  return `
  <script>
    (() => {
      const btn = document.getElementById('live-play-facade');
      const frame = document.getElementById('live-tv-player-frame');
      if (!btn || !frame) return;
      btn.addEventListener('click', () => {
        const id = btn.dataset.ytId || '';
        const title = btn.dataset.ytTitle || 'Video de Zumbido Informativo';
        if (!id) return;
        const iframe = document.createElement('iframe');
        iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
        iframe.title = title;
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        iframe.allowFullscreen = true;
        frame.replaceChildren(iframe);
      });
    })();
  </script>`;
}

function renderAdRail(position, adsense) {
  const isLeft = position === "left";
  const slotId = isLeft ? adsense.leftSlotId : adsense.rightSlotId;
  const ready = adsense.ready && Boolean(slotId);
  const labelText = isLeft ? "Espacio lateral izquierdo" : "Espacio lateral derecho";
  const slotMarkup = ready
    ? `
      <span class="side-slot-label">Publicidad</span>
      <ins class="adsbygoogle"
           style="display:block;width:100%;height:600px"
           data-ad-client="${escapeHtml(adsense.clientId)}"
           data-ad-slot="${escapeHtml(slotId)}"
           data-ad-format="vertical"
           data-full-width-responsive="false"></ins>
      <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>`
    : `
      <span class="side-slot-label">Publicidad</span>
      <div class="side-preview-note">
        <strong>Google AdSense</strong><br>
        Carril lateral ${isLeft ? "izquierdo" : "derecho"}<br>
        (160×600 / 120×600)
      </div>`;

  return `
  <aside class="side-rail side-rail--${isLeft ? "left" : "right"}" aria-label="${labelText}">
    <!-- Estructura lista para Google AdSense lateral (${isLeft ? "izquierdo" : "derecho"}) -->
    <div class="side-slot" data-slot-position="${isLeft ? "left" : "right"}" data-slot-ready="${ready ? "true" : "false"}">
      ${slotMarkup}
    </div>
  </aside>`;
}

function renderTopWeatherWidget() {
  const cityOptions = WEATHER_CITIES.map(
    (c, idx) => `<option value="${escapeHtml(c.id)}"${idx === 0 ? " selected" : ""}>${escapeHtml(c.name)}</option>`
  ).join("");

  return `
      <div class="edition-weather" aria-label="Clima y pronóstico en Nayarit">
        <label for="weather-city" class="sr-only">Seleccionar municipio de Nayarit</label>
        <select id="weather-city" class="edition-city-select">
          ${cityOptions}
        </select>
        <div class="weather-current" id="weather-current" aria-live="polite">
          <span class="weather-icon" id="weather-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
          </span>
          <span class="weather-temp" id="weather-temp">--°C</span>
          <span class="weather-cond" id="weather-cond">Clima…</span>
        </div>
        <span class="weather-cycle" id="weather-cycle">Máx / Mín: --</span>
        <button type="button" class="weather-forecast-btn" id="weather-forecast-btn" popovertarget="weather-forecast-popover">
          Pronóstico 3 días ▾
        </button>
      </div>`;
}

function renderWeatherPopover() {
  return `
  <div id="weather-forecast-popover" class="weather-popover" popover>
    <div class="weather-popover-head">
      <h2 id="weather-popover-title">Pronóstico · Tepic, Nay.</h2>
      <button type="button" class="weather-popover-close" popovertarget="weather-forecast-popover" popovertargetaction="hide">Cerrar</button>
    </div>
    <div class="forecast-grid" id="weather-forecast-body">
      <p style="margin:0;color:var(--muted);font-size:0.88rem;">Cargando pronóstico extendido…</p>
    </div>
    <div class="weather-astro" id="weather-astro">
      <span>Fuente: Open-Meteo (SMN / NOAA)</span>
      <span id="weather-sun-times"></span>
    </div>
  </div>`;
}

function renderAudienciaBar(posts) {
  const audienciaPosts = posts.filter((p) => p.category === "comunidad");
  if (!audienciaPosts.length) return "";

  const previewPosts = audienciaPosts.slice(0, 5);
  const itemsHtml = previewPosts
    .map((p) => {
      const thumb = (p.media || []).find((m) => m.type === "image");
      const thumbHtml = thumb
        ? `<img class="audiencia-thumb" src="${escapeHtml(thumb.url)}" alt="" width="24" height="24" loading="lazy">`
        : "";
      return `<a class="audiencia-item" href="/nota/${escapeHtml(p.slug)}">${thumbHtml}<span>${escapeHtml(p.title)}</span></a>`;
    })
    .join("");

  return `
  <div class="wrap">
    <section class="audiencia-bar" aria-label="La Audiencia Zumba: notas enviadas por la comunidad">
      <div class="audiencia-head">
        <span class="audiencia-label">La Audiencia Zumba</span>
        <span class="audiencia-count">${audienciaPosts.length}</span>
      </div>
      <div class="audiencia-items">
        ${itemsHtml}
      </div>
      <a class="audiencia-more" href="/categoria/comunidad">Ver sección →</a>
    </section>
  </div>`;
}

function renderUtilityScript() {
  const citiesJson = JSON.stringify(WEATHER_CITIES);
  return `
  <script>
    (() => {
      if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
        import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
      }

      const dateEl = document.getElementById('live-full-date');
      const clockEl = document.getElementById('live-clock');
      const syncDateTime = () => {
        const now = new Date();
        if (dateEl) {
          const full = new Intl.DateTimeFormat('es-MX', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'America/Mazatlan',
          }).format(now);
          dateEl.textContent = full.charAt(0).toUpperCase() + full.slice(1);
          dateEl.setAttribute('datetime', now.toISOString().slice(0, 10));
        }
        if (clockEl) {
          clockEl.textContent = new Intl.DateTimeFormat('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: true,
            timeZone: 'America/Mazatlan',
          }).format(now);
        }
      };
      syncDateTime();
      setInterval(syncDateTime, 1000);

      const CITIES = ${citiesJson};
      const selectEl = document.getElementById('weather-city');
      const tempEl = document.getElementById('weather-temp');
      const condEl = document.getElementById('weather-cond');
      const iconEl = document.getElementById('weather-icon');
      const cycleEl = document.getElementById('weather-cycle');
      const popTitleEl = document.getElementById('weather-popover-title');
      const popBodyEl = document.getElementById('weather-forecast-body');
      const sunEl = document.getElementById('weather-sun-times');
      if (!selectEl || !tempEl || !condEl) return;

      let weatherNotes = [];
      let cycleIdx = 0;
      const updateCycleText = () => {
        if (!cycleEl || !weatherNotes.length) return;
        cycleEl.classList.add('is-updating');
        setTimeout(() => {
          cycleIdx = (cycleIdx + 1) % weatherNotes.length;
          cycleEl.textContent = weatherNotes[cycleIdx];
          cycleEl.classList.remove('is-updating');
        }, 240);
      };
      setInterval(updateCycleText, 3800);

      const WMO = {
        0: ['Despejado', 'sun'],
        1: ['Mayormente despejado', 'sun'],
        2: ['Parcialmente nublado', 'partly'],
        3: ['Nublado', 'cloud'],
        45: ['Neblina', 'cloud'],
        48: ['Niebla densa', 'cloud'],
        51: ['Llovizna ligera', 'rain'],
        53: ['Llovizna moderada', 'rain'],
        55: ['Llovizna intensa', 'rain'],
        61: ['Lluvia ligera', 'rain'],
        63: ['Lluvia moderada', 'rain'],
        65: ['Lluvia fuerte', 'rain'],
        80: ['Chubascos ligeros', 'rain'],
        81: ['Chubascos moderados', 'rain'],
        82: ['Chubascos fuertes', 'rain'],
        95: ['Tormenta eléctrica', 'storm'],
        96: ['Tormenta con granizo', 'storm'],
        99: ['Tormenta severa', 'storm'],
      };

      const ICONS = {
        sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
        partly: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2m-7.07.93 1.41 1.41M20 12h2M6.34 17.66l-1.41 1.41M17.5 19H9a5 5 0 0 1-.5-9.97A4.5 4.5 0 0 1 17 11a3.5 3.5 0 0 1 .5 6.96"/><path d="M16 7a4 4 0 0 0-7.45-1.2"/></svg>',
        cloud: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
        rain: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="m16 14-2 6m-6-6-2 6m6-4-2 6"/></svg>',
        storm: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/></svg>',
      };

      const describeCode = (code) => WMO[code] || ['Condición variable', 'partly'];

      const formatDayLabel = (isoDate, idx) => {
        if (idx === 0) return 'Hoy';
        if (idx === 1) return 'Mañana';
        const d = new Date(isoDate + 'T12:00:00');
        const label = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'short' }).format(d);
        return label.charAt(0).toUpperCase() + label.slice(1);
      };

      const renderWeather = (city, data) => {
        const cur = data.current || {};
        const daily = data.daily || {};
        const [condText, iconKey] = describeCode(cur.weather_code);
        tempEl.textContent = Math.round(cur.temperature_2m ?? 0) + '°C';
        condEl.textContent = condText;
        if (iconEl) iconEl.innerHTML = ICONS[iconKey] || ICONS.sun;

        const maxToday = daily.temperature_2m_max?.[0];
        const minToday = daily.temperature_2m_min?.[0];
        const rainToday = daily.precipitation_probability_max?.[0];
        const nextNotes = [];
        if (maxToday != null && minToday != null) {
          nextNotes.push('Máx ' + Math.round(maxToday) + '° / Mín ' + Math.round(minToday) + '°');
        }
        if (rainToday != null) {
          nextNotes.push('Lluvia: ' + rainToday + '%');
        }
        nextNotes.push('Viento: ' + Math.round(cur.wind_speed_10m ?? 0) + ' km/h');
        weatherNotes = nextNotes;
        cycleIdx = 0;
        if (cycleEl && weatherNotes.length) {
          cycleEl.textContent = weatherNotes[0];
        }
        if (popTitleEl) popTitleEl.textContent = 'Pronóstico 3 días · ' + city.name;
        if (popBodyEl && Array.isArray(daily.time)) {
          popBodyEl.replaceChildren();
          daily.time.slice(0, 3).forEach((isoDate, idx) => {
            const [dText] = describeCode(daily.weather_code?.[idx]);
            const row = document.createElement('div');
            row.className = 'forecast-day';

            const left = document.createElement('div');
            const nameEl = document.createElement('span');
            nameEl.className = 'forecast-day-name';
            nameEl.textContent = formatDayLabel(isoDate, idx);
            const descEl = document.createElement('span');
            descEl.className = 'forecast-day-cond';
            descEl.textContent = dText;
            left.append(nameEl, descEl);

            const rainBox = document.createElement('span');
            rainBox.className = 'forecast-rain';
            const prob = daily.precipitation_probability_max?.[idx];
            rainBox.textContent = 'Lluvia ' + (prob != null ? prob + '%' : '--');

            const temps = document.createElement('span');
            temps.className = 'forecast-temps';
            temps.textContent = Math.round(daily.temperature_2m_max?.[idx] ?? 0) + '° / ' + Math.round(daily.temperature_2m_min?.[idx] ?? 0) + '°';

            row.append(left, rainBox, temps);
            popBodyEl.appendChild(row);
          });
        }
        if (sunEl && daily.sunrise?.[0] && daily.sunset?.[0]) {
          const rise = daily.sunrise[0].slice(11, 16);
          const set = daily.sunset[0].slice(11, 16);
          sunEl.textContent = 'Sol: ' + rise + ' – ' + set;
        }
      };

      const loadWeather = async (cityId) => {
        const city = CITIES.find((c) => c.id === cityId) || CITIES[0];
        const cacheKey = 'zi-weather-v1-' + city.id;
        try {
          const cachedRaw = localStorage.getItem(cacheKey);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw);
            if (cached && Date.now() - cached.ts < 20 * 60 * 1000 && cached.data) {
              renderWeather(city, cached.data);
              return;
            }
          }
        } catch {}

        condEl.textContent = 'Actualizando…';
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6000);
        try {
          const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + city.lat +
            '&longitude=' + city.lon +
            '&current=temperature_2m,weather_code,wind_speed_10m' +
            '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset' +
            '&timezone=auto&forecast_days=3';
          const res = await fetch(url, { signal: ctrl.signal });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const data = await res.json();
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data }));
          } catch {}
          renderWeather(city, data);
        } catch {
          tempEl.textContent = '--°C';
          condEl.textContent = 'Sin conexión al pronóstico';
        } finally {
          clearTimeout(timer);
        }
      };

      try {
        const savedCity = localStorage.getItem('zi-weather-city');
        if (savedCity && CITIES.some((c) => c.id === savedCity)) {
          selectEl.value = savedCity;
        }
      } catch {}

      selectEl.addEventListener('change', () => {
        try { localStorage.setItem('zi-weather-city', selectEl.value); } catch {}
        loadWeather(selectEl.value);
      });

      loadWeather(selectEl.value);
    })();
  </script>`;
}

function renderLayout({
  title,
  description,
  canonicalUrl,
  ogImage,
  ogType = "website",
  currentCategory = null,
  site,
  posts,
  contentHtml,
  extraScript = "",
  showProgress = false,
}) {
  const countsByCategory = {};
  for (const c of CATEGORIES) countsByCategory[c.slug] = 0;
  for (const p of posts) {
    if (countsByCategory[p.category] !== undefined) {
      countsByCategory[p.category] += 1;
    }
  }

  const navItems = [
    `<li><a href="/"${currentCategory === null ? ' aria-current="page"' : ""}>Portada <span class="nav-count">${posts.length}</span></a></li>`,
    ...CATEGORIES.map((c) => {
      const count = countsByCategory[c.slug] || 0;
      return `<li><a href="/categoria/${c.slug}"${currentCategory === c.slug ? ' aria-current="page"' : ""}>${escapeHtml(c.label)} <span class="nav-count">${count}</span></a></li>`;
    }),
    `<li><a href="/videos"${currentCategory === "__videos__" ? ' aria-current="page"' : ""}>Videos <span class="nav-count">${site.youtubeVideosCount ?? 0}</span></a></li>`,
  ].join("");

  const updatedText = site.updatedAt ? formatShortDateEs(site.updatedAt) : "";
  const fullDayText = formatFullDayEs(site.updatedAt || new Date().toISOString());
  const clockText = formatClockEs(site.updatedAt || new Date().toISOString());

  const tickerPosts = posts.slice(0, 5);
  const tickerDuration = Math.max(24, tickerPosts.length * 8);
  const tickerLinksPrimary = tickerPosts
    .map((p) => `<a class="ticker-link" href="/nota/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a>`)
    .join("");
  const tickerLinksClone = tickerPosts
    .map((p) => `<a class="ticker-link" href="/nota/${escapeHtml(p.slug)}" tabindex="-1">${escapeHtml(p.title)}</a>`)
    .join("");
  const tickerHtml = tickerPosts.length
    ? `
    <div class="wrap">
      <div class="ticker-bar" aria-label="Últimas publicaciones">
        <span class="ticker-label"><span class="ticker-dot" aria-hidden="true"></span>Última hora</span>
        <div class="ticker-viewport">
          <div class="ticker-track" style="--ticker-duration:${tickerDuration}s;">
            <div class="ticker-group">${tickerLinksPrimary}</div>
            <div class="ticker-group" aria-hidden="true">${tickerLinksClone}</div>
          </div>
        </div>
      </div>
    </div>`
    : "";

  const topWeatherHtml = renderTopWeatherWidget();
  const weatherPopoverHtml = renderWeatherPopover();
  const audienciaHtml = renderAudienciaBar(posts);

  const adsenseHeadHtml = site.adsense.ready
    ? `
  <meta name="google-adsense-account" content="${escapeHtml(site.adsense.clientId)}">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(site.adsense.clientId)}" crossorigin="anonymous"></script>`
    : "";

  const footerCategoryLinks = CATEGORIES.map(
    (c) => `<li><a href="/categoria/${c.slug}">${escapeHtml(c.label)}</a></li>`
  ).join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:type" content="${escapeHtml(ogType)}">
  <meta property="og:site_name" content="${escapeHtml(site.name)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.name)}" href="/rss.xml">
  <link rel="icon" href="/brand/logo.jpg" type="image/jpeg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">${adsenseHeadHtml}
  <script>
    (() => {
      try {
        const saved = localStorage.getItem('zi-theme');
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.dataset.theme = saved || (prefersDark ? 'dark' : 'light');
        if (new URLSearchParams(window.location.search).get('preview-ads') === '1') {
          document.documentElement.dataset.adPreview = 'true';
        }
      } catch {}
    })();
  </script>
  <style>${renderStyles()}</style>
</head>
<body>
  ${showProgress ? '<div class="read-progress" aria-hidden="true"><div class="read-progress-bar" id="read-progress-bar"></div></div>' : ""}

  <div class="edition-bar">
    <div class="wrap edition-inner">
      <div class="edition-meta">
        <span class="edition-badge"><span class="edition-live-dot" aria-hidden="true"></span>Edición Digital</span>
        <span class="edition-sep" aria-hidden="true">·</span>
        <time id="live-full-date" datetime="${escapeHtml((site.updatedAt || new Date().toISOString()).slice(0, 10))}">${escapeHtml(fullDayText)}</time>
        <span class="edition-sep" aria-hidden="true">·</span>
        <span id="live-clock">${escapeHtml(clockText)}</span>
      </div>
      ${topWeatherHtml}
      <div class="edition-actions">
        <a class="edition-link" href="/rss">RSS</a>
        <button type="button" class="theme-toggle" id="theme-toggle" aria-pressed="false">
          <span id="theme-label">Modo oscuro</span>
        </button>
      </div>
    </div>
  </div>
  ${weatherPopoverHtml}

  <header class="masthead">
    <div class="wrap masthead-top">
      <a class="brand" href="/">
        <div class="brand-logo-wrap">
          <img src="/brand/logo.jpg" alt="Logo ${escapeHtml(site.name)}" width="68" height="68">
        </div>
        <div>
          <div class="brand-title">${escapeHtml(site.name)}</div>
          <div class="brand-sub">${escapeHtml(site.tagline)}</div>
        </div>
      </a>
      <div class="masthead-cta" style="display:flex;flex-wrap:wrap;gap:0.5rem;">
        <a class="btn-live" href="${currentCategory === null ? "#zumbido-live" : "/#zumbido-live"}">
          <span class="live-dot" aria-hidden="true"></span>
          En vivo · YouTube
        </a>
        <a class="btn-primary" style="background:var(--gold,#8c621d);" href="https://t.me/autofpost_bot?start=reporte" target="_blank" rel="noopener noreferrer">
          Enviar nota / reporte
        </a>
        <a class="btn-primary" href="${escapeHtml(site.facebookPageUrl)}" target="_blank" rel="noopener noreferrer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 9H16l.5-3h-3V4.5c0-.9.3-1.5 1.6-1.5H16.5V.2C16.2.1 15.1 0 13.8 0 11.1 0 9.3 1.6 9.3 4.6V6H6.5v3h2.8v9h4.2V9z"/></svg>
          Seguir en Facebook
        </a>
      </div>
    </div>
    <nav class="nav-bar" aria-label="Secciones">
      <div class="wrap nav-scroll">
        <ul class="nav-list">
          ${navItems}
        </ul>
      </div>
    </nav>
  </header>

  <div class="portal-stage">
    ${renderAdRail("left", site.adsense)}
    <div class="portal-center">
      ${tickerHtml}
      ${audienciaHtml}
      <main class="wrap">
        ${contentHtml}
      </main>
    </div>
    ${renderAdRail("right", site.adsense)}
  </div>

  <footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div>
          <div class="footer-brand">
            <img src="/brand/logo.jpg" alt="" width="48" height="48" loading="lazy">
            <div>
              <strong>${escapeHtml(site.name)}</strong>
              <span>${escapeHtml(site.tagline)}</span>
            </div>
          </div>
          <p style="margin:0;">Portal informativo dedicado a la noticia oportuna, crónicas locales, leyendas y acontecimientos de Nayarit y México.</p>
        </div>
        <div>
          <h2 class="footer-heading">Secciones</h2>
          <ul class="footer-links">
            <li><a href="/">Portada</a></li>
            ${footerCategoryLinks}
          </ul>
        </div>
        <div>
          <h2 class="footer-heading">Canales</h2>
          <ul class="footer-links">
            <li><a href="${escapeHtml(site.facebookPageUrl)}" target="_blank" rel="noopener noreferrer">Página oficial en Facebook</a></li>
            <li><a href="/videos">Videos de YouTube</a></li>
            <li><a href="${escapeHtml(site.youtube.channelUrl || "/#zumbido-live")}"${site.youtube.channelUrl ? ' target="_blank" rel="noopener noreferrer"' : ""}>Zumbido TV · YouTube En Vivo</a></li>
            <li><a href="/rss">Suscripción RSS</a></li>
            <li><a href="/sitemap.xml">Mapa del sitio</a></li>
          </ul>
        </div>
        <div>
          <h2 class="footer-heading">Legal y Privacidad</h2>
          <ul class="footer-links">
            <li><a href="/privacidad">Política de Privacidad</a></li>
            <li><a href="/condiciones">Condiciones del Servicio</a></li>
            <li><a href="/eliminacion-datos">Eliminación de Datos</a></li>
            <li><a href="mailto:zancudocomunicador@gmail.com">Contacto editorial</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-emergency" aria-label="Números de emergencia y atención ciudadana">
        <span class="footer-emergency-title">Líneas de emergencia y atención ciudadana</span>
        <div class="footer-emergency-list">
          <a class="emergency-chip" href="tel:911">Emergencias <strong>911</strong></a>
          <a class="emergency-chip" href="tel:089">Denuncia Anónima <strong>089</strong></a>
          <a class="emergency-chip" href="tel:065">Cruz Roja <strong>065</strong></a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>${escapeHtml(site.name)} · Historias, Leyendas, Sucesos</span>
        <span>${updatedText ? `Última edición: ${escapeHtml(updatedText)}` : "Edición continua"}</span>
      </div>
    </div>
  </footer>

  <script>
    (() => {
      const btn = document.getElementById('theme-toggle');
      const label = document.getElementById('theme-label');
      if (!btn || !label) return;
      const sync = () => {
        const dark = document.documentElement.dataset.theme === 'dark';
        btn.setAttribute('aria-pressed', String(dark));
        label.textContent = dark ? 'Modo pergamino' : 'Modo oscuro';
      };
      sync();
      btn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem('zi-theme', next); } catch {}
        sync();
      });
    })();
  </script>
  ${renderUtilityScript()}
  ${extraScript}
</body>
</html>
`;
}

function renderCatPill(categorySlug, asLink = false) {
  const cat = CATEGORY_BY_SLUG[categorySlug] || CATEGORIES[0];
  const style = `--cat-accent:${cat.accent};--cat-accent-dark:${cat.accentDark};`;
  if (asLink) {
    return `<a class="cat-pill" style="${style}" href="/categoria/${escapeHtml(cat.slug)}">${escapeHtml(cat.label)}</a>`;
  }
  return `<span class="cat-pill" style="${style}">${escapeHtml(cat.label)}</span>`;
}

function renderMediaElement(post, lazy = true) {
  const media = (post.media && post.media[0]) || null;
  if (!media) return "";
  if (media.type === "video") {
    return `<video controls preload="metadata" playsinline><source src="${escapeHtml(media.url)}" type="video/mp4"></video>`;
  }
  const loadingAttr = lazy ? ' loading="lazy"' : "";
  return `<img src="${escapeHtml(media.url)}" alt="${escapeHtml(post.title)}"${loadingAttr}>`;
}

function renderCard(post, featured = false, lazyMedia = true) {
  const cat = CATEGORY_BY_SLUG[post.category] || CATEGORIES[0];
  const mediaHtml = renderMediaElement(post, lazyMedia);
  const dateText = formatCardDateEs(post.publishedAt);
  const mins = estimateReadingMinutes(post);
  const mediaCount = (post.media || []).length;
  const hasVideo = (post.media || []).some((m) => m.type === "video");
  const mediaBadge = hasVideo
    ? '<span class="media-badge">Video</span>'
    : mediaCount > 1
      ? `<span class="media-badge">${mediaCount} fotos</span>`
      : "";
  const searchData = escapeHtml(`${post.title} ${post.lead} ${cat.label}`.toLowerCase());

  return `
  <article class="card${featured ? " featured" : ""}" data-search="${searchData}" data-category="${escapeHtml(post.category)}">
    ${mediaHtml}
    <header>
      <div class="card-meta-row">
        ${renderCatPill(post.category, false)}
        ${mediaBadge}
      </div>
      <h2><a class="card-link" href="/nota/${escapeHtml(post.slug)}">${escapeHtml(post.title)}</a></h2>
    </header>
    <p>${escapeHtml(post.lead)}</p>
    <footer>
      <time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(dateText)}</time>
      <span class="card-read-cta">${mins} min · Leer nota →</span>
    </footer>
  </article>
  `;
}

function renderFilterScript() {
  return `
  <script>
    (() => {
      const input = document.getElementById('search-input');
      const clearBtn = document.getElementById('search-clear');
      const resetBtn = document.getElementById('reset-filters');
      const cards = [...document.querySelectorAll('[data-search]')];
      const chips = [...document.querySelectorAll('.filter-chip')];
      const countEl = document.getElementById('search-count');
      const emptyEl = document.getElementById('search-empty');
      if (!cards.length) return;

      let activeCategory = 'all';

      const applyFilters = () => {
        const q = (input ? input.value : '').trim().toLowerCase();
        if (clearBtn) clearBtn.hidden = !q;

        let visible = 0;
        for (const card of cards) {
          const matchText = !q || card.dataset.search.includes(q);
          const matchCat = activeCategory === 'all' || card.dataset.category === activeCategory;
          const show = matchText && matchCat;
          card.hidden = !show;
          if (show) visible += 1;
        }

        if (countEl) {
          countEl.textContent = q || activeCategory !== 'all'
            ? visible + ' publicación(es) coinciden'
            : '';
        }
        if (emptyEl) emptyEl.hidden = visible > 0;
      };

      if (input) input.addEventListener('input', applyFilters);
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          input.value = '';
          applyFilters();
          input.focus();
        });
      }
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          if (input) input.value = '';
          activeCategory = 'all';
          for (const chip of chips) {
            chip.setAttribute('aria-pressed', chip.dataset.filter === 'all' ? 'true' : 'false');
          }
          applyFilters();
        });
      }
      for (const chip of chips) {
        chip.addEventListener('click', () => {
          activeCategory = chip.dataset.filter || 'all';
          for (const c of chips) {
            c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
          }
          applyFilters();
        });
      }
    })();
  </script>
  `;
}

function renderArticleScript() {
  return `
  <script>
    (() => {
      // Fallback para barra de progreso en navegadores sin animation-timeline: scroll()
      const bar = document.getElementById('read-progress-bar');
      if (bar && !CSS.supports('animation-timeline', 'scroll()')) {
        const updateBar = () => {
          const max = document.documentElement.scrollHeight - window.innerHeight;
          const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
          bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
        };
        window.addEventListener('scroll', updateBar, { passive: true });
        updateBar();
      }

      // Copiar enlace
      const copyBtn = document.getElementById('copy-link-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          const url = copyBtn.dataset.copyUrl || window.location.href;
          try {
            await navigator.clipboard.writeText(url);
            const prev = copyBtn.textContent;
            copyBtn.textContent = '¡Enlace copiado!';
            setTimeout(() => { copyBtn.textContent = prev; }, 2200);
          } catch {}
        });
      }

      // Lightbox nativo con <dialog>
      const dialog = document.getElementById('media-lightbox');
      const dialogImg = document.getElementById('lightbox-img');
      const dialogTitle = document.getElementById('lightbox-title');
      if (!dialog || !dialogImg) return;

      for (const trigger of document.querySelectorAll('.zoom-trigger')) {
        trigger.addEventListener('click', () => {
          dialogImg.src = trigger.dataset.lightboxSrc || '';
          dialogImg.alt = trigger.dataset.lightboxAlt || '';
          if (dialogTitle) dialogTitle.textContent = trigger.dataset.lightboxAlt || 'Imagen de la nota';
          dialog.showModal();
        });
      }

      if (!('closedBy' in HTMLDialogElement.prototype)) {
        const outside = (e) => {
          const r = dialog.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e)) dialog.close();
        });
      }
    })();
  </script>
  `;
}

function writePage(relPath, html) {
  const fullPath = join(DIST_DIR, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, html, "utf-8");
}

async function build() {
  const payload = JSON.parse(readFileSync(DATA_PATH, "utf-8"));
  const adsenseClientId = String(payload.site?.adsense?.clientId || ADSENSE_DEFAULTS.clientId || "").trim();
  const adsenseEnabled = Boolean(payload.site?.adsense?.enabled ?? ADSENSE_DEFAULTS.enabled);
  const adsense = {
    enabled: adsenseEnabled,
    clientId: adsenseClientId,
    leftSlotId: String(payload.site?.adsense?.leftSlotId || ADSENSE_DEFAULTS.leftSlotId || "").trim(),
    rightSlotId: String(payload.site?.adsense?.rightSlotId || ADSENSE_DEFAULTS.rightSlotId || "").trim(),
    ready: adsenseEnabled && /^ca-pub-\d+$/.test(adsenseClientId),
  };

  const youtube = {
    channelId: String(payload.site?.youtube?.channelId || YOUTUBE_DEFAULTS.channelId || "").trim(),
    channelUrl: String(payload.site?.youtube?.channelUrl || YOUTUBE_DEFAULTS.channelUrl || "").trim(),
    apiKey: String(payload.site?.youtube?.apiKey || YOUTUBE_DEFAULTS.apiKey || "").trim(),
    liveVideoId: String(payload.site?.youtube?.liveVideoId || YOUTUBE_DEFAULTS.liveVideoId || "").trim(),
    isLive: Boolean(payload.site?.youtube?.isLive ?? YOUTUBE_DEFAULTS.isLive),
    title: String(payload.site?.youtube?.title || YOUTUBE_DEFAULTS.title).trim(),
    description: String(payload.site?.youtube?.description || YOUTUBE_DEFAULTS.description).trim(),
  };

  const youtubeVideos = await fetchYouTubeVideos(youtube);

  const site = {
    name: payload.site?.name || "Zumbido Informativo",
    tagline: payload.site?.tagline || "Zumbando la Noticia en Nayarit y México",
    domain: (payload.site?.domain || "https://zumbidoinformativo.online").replace(/\/+$/, ""),
    facebookPageUrl: payload.site?.facebookPageUrl || "https://www.facebook.com/1511578112037084",
    updatedAt: payload.site?.updatedAt || "",
    adsense,
    youtube,
    youtubeVideosCount: youtubeVideos.length,
  };
  const posts = [...(payload.posts || [])].sort(
    (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
  );

  rmSync(DIST_DIR, { recursive: true, force: true });
  mkdirSync(DIST_DIR, { recursive: true });
  if (existsSync(PUBLIC_DIR)) {
    cpSync(PUBLIC_DIR, DIST_DIR, { recursive: true });
  }

  // 1. Portada principal
  const activeCategories = CATEGORIES.filter((c) => posts.some((p) => p.category === c.slug));
  const latestPost = posts[0] || null;

  const heroSection = `
    <section class="hero-showcase" aria-label="Presentación del portal">
      ${renderHeroCarousel(site, posts)}
      <aside class="hero-panel">
        <div>
          <div class="hero-kicker">Crónica · Noticia · Memoria</div>
          <h1>El pulso informativo de Nayarit y México</h1>
          <p class="hero-desc">Cobertura directa de acontecimientos locales, sucesos de última hora, cultura, deporte y las leyendas que forman nuestra identidad.</p>
        </div>
        <div class="hero-stats" aria-label="Resumen por sección">
          ${activeCategories
            .map((c) => {
              const count = posts.filter((p) => p.category === c.slug).length;
              return `<a class="hero-stat-chip" href="/categoria/${c.slug}">${escapeHtml(c.label)} (${count})</a>`;
            })
            .join("")}
        </div>
        <div class="hero-panel-footer">
          ${
            latestPost
              ? `<a class="hero-latest-link" href="/nota/${escapeHtml(latestPost.slug)}">Leer nota más reciente →</a>`
              : `<span>Próximamente primeras publicaciones</span>`
          }
          <a class="edition-link" style="color:var(--muted);padding:0;" href="/rss">Suscribirse por RSS</a>
        </div>
      </aside>
    </section>
  `;

  const liveTvSection = renderYouTubeLiveSection(site, youtubeVideos);

  const filterChipsHtml = activeCategories.length
    ? `
      <div class="filter-chips" role="group" aria-label="Filtrar publicaciones por sección">
        <button type="button" class="filter-chip" data-filter="all" aria-pressed="true">Todas (${posts.length})</button>
        ${activeCategories
          .map((c) => {
            const count = posts.filter((p) => p.category === c.slug).length;
            return `<button type="button" class="filter-chip" data-filter="${escapeHtml(c.slug)}" aria-pressed="false">${escapeHtml(c.label)} (${count})</button>`;
          })
          .join("")}
      </div>`
    : "";

  const toolbarHtml = `
    <div class="toolbar" id="ultimas-publicaciones">
      <div class="toolbar-top">
        <h2 class="section-heading">Últimas publicaciones <span>(${posts.length})</span></h2>
        <search>
          <form onsubmit="return false;">
            <label for="search-input" class="sr-only">Buscar notas</label>
            <div class="search-box">
              <input type="search" id="search-input" name="q" placeholder="Buscar noticia, leyenda o suceso..." autocorrect="off">
              <button type="button" class="search-clear" id="search-clear" hidden aria-label="Limpiar búsqueda">×</button>
            </div>
            <span id="search-count" aria-live="polite" style="color:var(--muted);font-size:0.85rem;"></span>
          </form>
        </search>
      </div>
      ${filterChipsHtml}
    </div>
  `;

  let homeContent = `${heroSection}${liveTvSection}${toolbarHtml}`;

  if (posts.length === 0) {
    homeContent += `
      <div class="empty-box">
        <h2>Próximamente las primeras noticias de Nayarit y México</h2>
        <p>Las publicaciones aprobadas aparecerán aquí automáticamente.</p>
      </div>
    `;
  } else {
    const [leadPost, ...restPosts] = posts;
    homeContent += `<section class="featured-slot" aria-label="Nota destacada">${renderCard(leadPost, true, false)}</section>`;
    if (restPosts.length) {
      homeContent += `<section class="news-grid" aria-label="Más publicaciones">${restPosts.map((p) => renderCard(p, false, true)).join("")}</section>`;
    }
    homeContent += `
      <div class="empty-box" id="search-empty" hidden>
        <h3>Sin coincidencias para tu búsqueda</h3>
        <p>Prueba con otra palabra clave o vuelve a mostrar todas las secciones.</p>
        <button type="button" class="share-btn" id="reset-filters">Mostrar todas las notas</button>
      </div>
    `;
  }

  writePage(
    "index.html",
    renderLayout({
      title: `${site.name} · ${site.tagline}`,
      description: site.tagline,
      canonicalUrl: `${site.domain}/`,
      ogImage: `${site.domain}/brand/portada.jpg`,
      ogType: "website",
      currentCategory: null,
      site,
      posts,
      contentHtml: homeContent,
      extraScript: `${renderHeroCarouselScript()}${renderYouTubeLiveScript()}${renderFilterScript()}`,
    })
  );

  // 2. Páginas por categoría
  for (const cat of CATEGORIES) {
    const catPosts = posts.filter((p) => p.category === cat.slug);
    const catSearch =
      catPosts.length > 1
        ? `
        <search>
          <form onsubmit="return false;">
            <label for="search-input" class="sr-only">Buscar en ${escapeHtml(cat.label)}</label>
            <div class="search-box">
              <input type="search" id="search-input" name="q" placeholder="Filtrar en ${escapeHtml(cat.label)}..." autocorrect="off">
              <button type="button" class="search-clear" id="search-clear" hidden aria-label="Limpiar búsqueda">×</button>
            </div>
            <span id="search-count" aria-live="polite" style="color:var(--muted);font-size:0.85rem;"></span>
          </form>
        </search>`
        : "";

    let catGridHtml = "";
    if (catPosts.length === 0) {
      catGridHtml = `
        <div class="empty-box">
          <h2>Todavía no hay publicaciones en ${escapeHtml(cat.label)}</h2>
          <p>En cuanto se aprueben nuevas notas en esta sección aparecerán automáticamente aquí.</p>
          <a class="share-btn" href="/">← Volver a la portada</a>
        </div>`;
    } else if (catPosts.length >= 3) {
      const [catLead, ...catRest] = catPosts;
      catGridHtml = `
        <section class="featured-slot" aria-label="Nota destacada en ${escapeHtml(cat.label)}">${renderCard(catLead, true, false)}</section>
        <section class="news-grid" aria-label="Publicaciones en ${escapeHtml(cat.label)}">${catRest.map((p) => renderCard(p, false, true)).join("")}</section>
      `;
    } else {
      catGridHtml = `<section class="news-grid" aria-label="Publicaciones en ${escapeHtml(cat.label)}">${catPosts.map((p, idx) => renderCard(p, false, idx > 0)).join("")}</section>`;
    }

    const catBody = `
      <nav class="breadcrumb" aria-label="Ruta de navegación">
        <a href="/">Portada</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">${escapeHtml(cat.label)}</span>
      </nav>
      <section class="category-banner" style="--cat-accent:${cat.accent};--cat-accent-dark:${cat.accentDark};">
        <div>
          ${renderCatPill(cat.slug, false)}
          <h1>${escapeHtml(cat.label)}</h1>
          <p>${escapeHtml(cat.description)}</p>
        </div>
        <div class="category-banner-aside">
          <div class="category-count">
            ${catPosts.length} publicación(es)
          </div>
          ${catSearch}
        </div>
      </section>
      ${catGridHtml}
      ${
        catPosts.length > 1
          ? `<div class="empty-box" id="search-empty" hidden>
              <h3>No hay notas que coincidan en ${escapeHtml(cat.label)}</h3>
              <button type="button" class="share-btn" id="reset-filters">Limpiar filtro</button>
            </div>`
          : ""
      }
    `;

    writePage(
      join("categoria", cat.slug, "index.html"),
      renderLayout({
        title: `${cat.label} · ${site.name}`,
        description: `${cat.description} — ${site.name}`,
        canonicalUrl: `${site.domain}/categoria/${cat.slug}`,
        ogImage: `${site.domain}/brand/portada.jpg`,
        ogType: "website",
        currentCategory: cat.slug,
        site,
        posts,
        contentHtml: catBody,
        extraScript: catPosts.length > 1 ? renderFilterScript() : "",
      })
    );
  }

  // 3. Páginas individuales de artículo
  for (const post of posts) {
    const cat = CATEGORY_BY_SLUG[post.category] || CATEGORIES[0];
    const postUrl = `${site.domain}/nota/${post.slug}`;
    const firstImg = (post.media || []).find((m) => m.type === "image");
    const ogImg = firstImg ? `${site.domain}${firstImg.url}` : `${site.domain}/brand/portada.jpg`;
    const mins = estimateReadingMinutes(post);

    const mediaList = post.media || [];
    const imageCount = mediaList.filter((m) => m.type === "image").length;
    const isMultiGallery = imageCount > 1;

    let assignedHighPriority = false;
    const mediaItemsHtml = mediaList.length
      ? `<div class="article-gallery${isMultiGallery ? " multi" : ""}">
          ${mediaList
            .map((m, idx) => {
              if (m.type === "video") {
                return `<figure class="article-media"><video controls preload="metadata" playsinline><source src="${escapeHtml(m.url)}" type="video/mp4"></video></figure>`;
              }
              const priorityAttr = !assignedHighPriority ? ' fetchpriority="high"' : "";
              assignedHighPriority = true;
              const altText = isMultiGallery ? `${post.title} (${idx + 1})` : post.title;
              return `
                <figure class="article-media">
                  <img src="${escapeHtml(m.url)}" alt="${escapeHtml(altText)}"${priorityAttr}>
                  <button type="button" class="zoom-trigger" data-lightbox-src="${escapeHtml(m.url)}" data-lightbox-alt="${escapeHtml(altText)}">Ampliar</button>
                </figure>`;
            })
            .join("")}
        </div>`
      : "";

    const cleanParagraphs = (post.paragraphs || []).filter((p) => {
      const trimmed = String(p || "").trim();
      if (!trimmed) return false;
      if (post.slogan && /^(?:🐝|🦟)?\s*Zumbido Informativo\s*[—-]/i.test(trimmed)) {
        return false;
      }
      return true;
    });
    const paragraphsHtml = cleanParagraphs
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");

    const sameCategory = posts.filter(
      (other) => other.slug !== post.slug && other.category === post.category
    );
    const otherCategory = posts.filter(
      (other) => other.slug !== post.slug && other.category !== post.category
    );
    const related = [...sameCategory, ...otherCategory].slice(0, 3);

    const relatedHtml = related.length
      ? `<section class="related-section" aria-label="Más noticias"><h2>Sigue leyendo</h2><div class="news-grid">${related.map((r) => renderCard(r, false, true)).join("")}</div></section>`
      : "";

    const fbShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
    const waShare = `https://wa.me/?text=${encodeURIComponent(`${post.title} ${postUrl}`)}`;

    const articleContent = `
      <nav class="breadcrumb" aria-label="Ruta de navegación">
        <a href="/">Portada</a>
        <span aria-hidden="true">›</span>
        <a href="/categoria/${escapeHtml(cat.slug)}">${escapeHtml(cat.label)}</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">${escapeHtml(post.title)}</span>
      </nav>

      <article class="article-shell">
        <header class="article-header">
          ${renderCatPill(post.category, true)}
          <h1>${escapeHtml(post.title)}</h1>
          ${post.lead ? `<p class="article-lead">${escapeHtml(post.lead)}</p>` : ""}
          <div class="article-meta">
            <span>Redacción: <strong>${escapeHtml(site.name)}</strong></span>
            <span>·</span>
            <time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(formatDateEs(post.publishedAt))}</time>
            <span>·</span>
            <span>Lectura estimada: ${mins} min</span>
          </div>
        </header>

        ${mediaItemsHtml}

        <div class="article-body">
          ${paragraphsHtml}
        </div>

        ${post.slogan ? `<div class="article-seal">${escapeHtml(post.slogan)}</div>` : ""}

        <div class="share-bar">
          <a class="share-btn" href="${fbShare}" target="_blank" rel="noopener noreferrer">Compartir en Facebook</a>
          <a class="share-btn" href="${waShare}" target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
          <button type="button" class="share-btn" id="copy-link-btn" data-copy-url="${escapeHtml(postUrl)}">Copiar enlace</button>
          <a class="share-btn" href="/">← Volver a la portada</a>
        </div>
      </article>

      <dialog id="media-lightbox" class="lightbox-dialog" closedby="any" aria-labelledby="lightbox-title">
        <div class="lightbox-top">
          <h2 id="lightbox-title">Vista ampliada</h2>
          <form method="dialog">
            <button type="submit" class="lightbox-close" autofocus>Cerrar</button>
          </form>
        </div>
        <img id="lightbox-img" class="lightbox-img" src="" alt="">
      </dialog>

      ${relatedHtml}
    `;

    writePage(
      join("nota", post.slug, "index.html"),
      renderLayout({
        title: `${post.title} · ${site.name}`,
        description: post.lead || post.title,
        canonicalUrl: postUrl,
        ogImage: ogImg,
        ogType: "article",
        currentCategory: post.category,
        site,
        posts,
        contentHtml: articleContent,
        extraScript: renderArticleScript(),
        showProgress: true,
      })
    );
  }

  // 4. RSS (XML puro para lectores + página amigable /rss para navegadores) y Sitemap
  const rssPosts = posts.slice(0, 20);
  const rssItems = rssPosts
    .map((p) => {
      const cat = CATEGORY_BY_SLUG[p.category] || CATEGORIES[0];
      return `
    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(`${site.domain}/nota/${p.slug}`)}</link>
      <guid>${escapeXml(`${site.domain}/nota/${p.slug}`)}</guid>
      <category>${escapeXml(cat.label)}</category>
      <pubDate>${new Date(p.publishedAt || Date.now()).toUTCString()}</pubDate>
      <description>${escapeXml(p.lead)}</description>
    </item>`;
    })
    .join("");

  writePage(
    "rss.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(site.name)}</title>
    <link>${escapeXml(site.domain)}</link>
    <description>${escapeXml(site.tagline)}</description>
    <language>es-MX</language>
    ${rssItems}
  </channel>
</rss>
`
  );

  const rssUrl = `${site.domain}/rss.xml`;
  const rssPageBody = `
    <nav class="breadcrumb" aria-label="Ruta de navegación">
      <a href="/">Portada</a>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Suscripción RSS</span>
    </nav>
    <section class="category-banner">
      <div>
        <span class="cat-pill" style="--cat-accent:var(--green);--cat-accent-dark:var(--green);">RSS 2.0</span>
        <h1>Canal RSS de ${escapeHtml(site.name)}</h1>
        <p>Copia la dirección oficial del canal en tu lector RSS favorito (Feedly, Inoreader, Apple News u otro) para recibir automáticamente cada nueva nota.</p>
      </div>
      <div class="category-banner-aside">
        <div class="category-count">${rssPosts.length} publicación(es) en el feed</div>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
          <button type="button" class="btn-primary" id="copy-rss-feed-btn" data-rss-url="${escapeHtml(rssUrl)}">Copiar enlace RSS</button>
          <a class="share-btn" href="/rss.xml">Ver XML directo</a>
        </div>
      </div>
    </section>
    ${
      rssPosts.length
        ? `<section class="news-grid" aria-label="Últimas notas en el canal RSS">${rssPosts.map((p, idx) => renderCard(p, false, idx > 2)).join("")}</section>`
        : `<div class="empty-box"><h2>El canal RSS aún no tiene notas</h2><p>En cuanto se publiquen noticias aparecerán aquí y en el feed XML.</p></div>`
    }
  `;
  const rssPageScript = `
  <script>
    (() => {
      const btn = document.getElementById('copy-rss-feed-btn');
      if (!btn) return;
      btn.addEventListener('click', async () => {
        const url = btn.dataset.rssUrl || (window.location.origin + '/rss.xml');
        try {
          await navigator.clipboard.writeText(url);
          const prev = btn.textContent;
          btn.textContent = '¡Enlace RSS copiado!';
          setTimeout(() => { btn.textContent = prev; }, 2200);
        } catch {}
      });
    })();
  </script>`;

  writePage(
    join("rss", "index.html"),
    renderLayout({
      title: `Canal RSS · ${site.name}`,
      description: `Suscripción RSS 2.0 oficial de ${site.name} — ${site.tagline}`,
      canonicalUrl: `${site.domain}/rss`,
      ogImage: `${site.domain}/brand/portada.jpg`,
      ogType: "website",
      currentCategory: "__rss__",
      site,
      posts,
      contentHtml: rssPageBody,
      extraScript: rssPageScript,
    })
  );

  // 5. Páginas legales y cumplimiento Meta / Facebook Developers
  const contactEmail = "zancudocomunicador@gmail.com";
  const legalPages = [
    {
      slug: "privacidad",
      title: "Política de Privacidad",
      description: `Aviso y política de privacidad de ${site.name} (${site.domain}).`,
      kicker: "Aviso de Privacidad",
      lead: `En ${site.name} respetamos la privacidad de nuestros lectores, colaboradores y audiencia en Nayarit y México.`,
      paragraphs: [
        `${site.name} (${site.domain}) es un portal informativo digital de acceso libre. No solicitamos registro ni recopilamos datos personales sensibles para navegar o leer las publicaciones del sitio.`,
        `Cuando una persona decide enviarnos de forma voluntaria reportes ciudadanos, fotografías, videos o mensajes a través de nuestros canales oficiales (Facebook, Telegram o correo electrónico), dicha información se utiliza únicamente para verificar, redactar o dar seguimiento a las notas informativas dentro del proyecto editorial.`,
        `El sitio emplea almacenamiento local del navegador (localStorage) estrictamente para recordar preferencias de interfaz (tema claro u oscuro, municipio seleccionado para el pronóstico del clima y caché temporal de Open-Meteo). Asimismo, puede mostrar enlaces o reproductores embebidos de plataformas de terceros como Facebook, YouTube o servicios de publicidad autorizados.`,
        `No vendemos ni cedemos bases de datos personales a terceros. Para ejercer derechos de acceso, rectificación o eliminación de cualquier dato enviado a nuestros canales, puedes escribir en cualquier momento a ${contactEmail}.`,
      ],
    },
    {
      slug: "condiciones",
      title: "Condiciones del Servicio",
      description: `Términos y condiciones de uso de ${site.name} (${site.domain}).`,
      kicker: "Términos de Uso",
      lead: `Condiciones generales que rigen el acceso y uso del portal informativo ${site.name} y sus canales digitales asociados.`,
      paragraphs: [
        `El acceso y navegación en ${site.domain} es gratuito y tiene fines estrictamente informativos, periodísticos y de difusión cultural y comunitaria en Nayarit y México.`,
        `Los textos, logotipos, gráficos y material audiovisual propios de ${site.name} están protegidos por la normativa aplicable. Se permite compartir los enlaces directos de nuestras notas y citar fragmentos breves otorgando el crédito correspondiente.`,
        `Los reportes enviados por la comunidad para la sección "La Audiencia Zumba" o por nuestros bots y redes sociales son evaluados por el equipo editorial antes de su publicación. Quien envía material declara contar con autorización para difundirlo y se abstiene de remitir contenido ilícito o difamatorio.`,
        `${site.name} se reserva el derecho de actualizar contenidos, secciones y presentes condiciones sin previo aviso. Para dudas o aclaraciones, escríbenos a ${contactEmail}.`,
      ],
    },
    {
      slug: "eliminacion-datos",
      title: "Eliminación de Datos de Usuario",
      description: `Instrucciones para solicitar la eliminación de datos de usuario en ${site.name} y sus aplicaciones conectadas.`,
      kicker: "Instrucciones Meta / Facebook",
      lead: `Si interactuaste con ${site.name}, nuestra página de Facebook o nuestras integraciones automatizadas y deseas eliminar tus datos, sigue estas instrucciones.`,
      paragraphs: [
        `Para solicitar la eliminación definitiva de cualquier información, mensaje, reporte ciudadano o registro asociado a tu cuenta de Facebook, Telegram u otro canal conectado con ${site.name}, envía un correo electrónico a ${contactEmail}.`,
        `Incluye en el asunto "Eliminación de datos de usuario" e indica en el cuerpo del mensaje tu nombre o identificador de usuario con el que interactuaste (y, si aplica, la fecha aproximada o enlace del reporte) para localizar y borrar tus registros.`,
        `Una vez recibida tu solicitud, el equipo de ${site.name} confirmará la recepción y procederá a eliminar de forma permanente los datos almacenados en nuestros sistemas en un plazo máximo de 72 horas hábiles.`,
      ],
    },
  ];

  for (const page of legalPages) {
    const pageUrl = `${site.domain}/${page.slug}`;
    const legalBody = `
      <nav class="breadcrumb" aria-label="Ruta de navegación">
        <a href="/">Portada</a>
        <span aria-hidden="true">›</span>
        <span aria-current="page">${escapeHtml(page.title)}</span>
      </nav>
      <article class="article-shell">
        <header class="article-header">
          <span class="cat-pill" style="--cat-accent:var(--green);--cat-accent-dark:var(--green);">${escapeHtml(page.kicker)}</span>
          <h1>${escapeHtml(page.title)}</h1>
          <p class="article-lead">${escapeHtml(page.lead)}</p>
          <div class="article-meta">
            <span>Responsable: <strong>${escapeHtml(site.name)}</strong></span>
            <span>·</span>
            <span>Dominio: <strong>zumbidoinformativo.online</strong></span>
            <span>·</span>
            <span>Contacto: <a href="mailto:${escapeHtml(contactEmail)}"><strong>${escapeHtml(contactEmail)}</strong></a></span>
          </div>
        </header>
        <div class="article-body">
          ${page.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        </div>
        <div class="article-seal">Contacto directo para privacidad y eliminación de datos: ${escapeHtml(contactEmail)}</div>
        <div class="share-bar">
          <a class="share-btn" href="mailto:${escapeHtml(contactEmail)}?subject=${encodeURIComponent(page.title + " - " + site.name)}">Escribir a ${escapeHtml(contactEmail)}</a>
          <a class="share-btn" href="/privacidad">Política de Privacidad</a>
          <a class="share-btn" href="/condiciones">Condiciones del Servicio</a>
          <a class="share-btn" href="/eliminacion-datos">Eliminación de Datos</a>
          <a class="share-btn" href="/">← Volver a la portada</a>
        </div>
      </article>
    `;

    writePage(
      join(page.slug, "index.html"),
      renderLayout({
        title: `${page.title} · ${site.name}`,
        description: page.description,
        canonicalUrl: pageUrl,
        ogImage: `${site.domain}/brand/portada.jpg`,
        ogType: "website",
        currentCategory: `__${page.slug}__`,
        site,
        posts,
        contentHtml: legalBody,
      })
    );
  }

  // 6. Página de Videos de YouTube (/videos)
  const uploadsPlaylistId = /^UC/.test(youtube.channelId) ? "UU" + youtube.channelId.slice(2) : "";
  const videosCardsHtml = youtubeVideos.length
    ? `<section class="videos-grid" id="videos-grid" aria-label="Videos publicados en YouTube">
        ${youtubeVideos
          .map((v, idx) => {
            const searchTxt = escapeHtml(`${v.title} ${v.description}`.toLowerCase());
            const dateLabel = v.publishedAt ? formatCardDateEs(v.publishedAt) : "";
            return `
            <article class="video-card" data-video-search="${searchTxt}">
              <button type="button" class="video-thumb-btn" data-yt-open="${escapeHtml(v.id)}" data-yt-title="${escapeHtml(v.title)}" data-yt-url="${escapeHtml(v.url)}" aria-label="Reproducir ${escapeHtml(v.title)}">
                <img src="${escapeHtml(v.thumbnail)}" alt="${escapeHtml(v.title)}"${idx > 2 ? ' loading="lazy"' : ""}>
                <span class="video-thumb-overlay">
                  <span class="live-play-circle" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
                  </span>
                </span>
              </button>
              <div class="video-card-body">
                <span class="cat-pill" style="--cat-accent:#b12424;--cat-accent-dark:#ff6b6b;">YouTube</span>
                <h2 class="video-card-title">${escapeHtml(v.title)}</h2>
                ${v.description ? `<p class="video-card-desc">${escapeHtml(v.description)}</p>` : ""}
                <div class="video-card-foot">
                  <span>${escapeHtml(dateLabel || "Canal oficial")}</span>
                  <button type="button" class="video-play-link" data-yt-open="${escapeHtml(v.id)}" data-yt-title="${escapeHtml(v.title)}" data-yt-url="${escapeHtml(v.url)}">Ver video ▶</button>
                </div>
              </div>
            </article>`;
          })
          .join("")}
      </section>`
    : `<div class="empty-box">
        <h2>Próximamente nuevos videos en Zumbido TV</h2>
        <p>En cuanto subas videos al canal oficial de YouTube aparecerán aquí automáticamente.</p>
        <a class="btn-live" href="${escapeHtml(youtube.channelUrl)}" target="_blank" rel="noopener noreferrer">Visitar canal de YouTube ↗</a>
      </div>`;

  const playlistSectionHtml = uploadsPlaylistId
    ? `<details class="video-playlist-box" id="youtube-full-playlist">
        <summary>Abrir lista de reproducción completa del canal (todos los videos subidos)</summary>
        <div class="video-playlist-frame" id="youtube-playlist-frame" data-playlist-id="${escapeHtml(uploadsPlaylistId)}"></div>
      </details>`
    : "";

  const videosPageBody = `
    <nav class="breadcrumb" aria-label="Ruta de navegación">
      <a href="/">Portada</a>
      <span aria-hidden="true">›</span>
      <span aria-current="page">Videos de YouTube</span>
    </nav>
    <section class="category-banner" style="--cat-accent:#b12424;--cat-accent-dark:#ff6b6b;">
      <div>
        <span class="cat-pill" style="--cat-accent:#b12424;--cat-accent-dark:#ff6b6b;">Zumbido TV · YouTube</span>
        <h1>Videos y Transmisiones</h1>
        <p>Todos los videos publicados en el canal oficial de ${escapeHtml(site.name)} en YouTube, listos para reproducirse sin salir del portal.</p>
      </div>
      <div class="category-banner-aside">
        <div class="category-count">${youtubeVideos.length} video(s) recientes sincronizados</div>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
          <a class="btn-live" href="${escapeHtml(youtube.channelUrl)}" target="_blank" rel="noopener noreferrer"><span class="live-dot" aria-hidden="true"></span>Suscribirse en YouTube ↗</a>
        </div>
        ${
          youtubeVideos.length > 1
            ? `<search>
                <form onsubmit="return false;">
                  <label for="video-search-input" class="sr-only">Buscar videos</label>
                  <div class="search-box">
                    <input type="search" id="video-search-input" placeholder="Buscar video..." autocorrect="off">
                  </div>
                </form>
              </search>`
            : ""
        }
      </div>
    </section>
    ${videosCardsHtml}
    ${playlistSectionHtml}
    <dialog id="youtube-player-dialog" class="video-dialog" closedby="any" aria-labelledby="yt-dialog-title">
      <div class="lightbox-top">
        <h2 id="yt-dialog-title">Reproductor de video</h2>
        <div style="display:flex;gap:0.45rem;align-items:center;">
          <a id="yt-dialog-ext" class="lightbox-close" style="text-decoration:none;" href="${escapeHtml(youtube.channelUrl)}" target="_blank" rel="noopener noreferrer">Abrir en YouTube ↗</a>
          <form method="dialog">
            <button type="submit" class="lightbox-close" autofocus>Cerrar</button>
          </form>
        </div>
      </div>
      <div class="video-dialog-stage">
        <iframe id="yt-dialog-iframe" src="" title="Reproductor de YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
      </div>
    </dialog>
  `;

  const videosPageScript = `
  <script>
    (() => {
      const dialog = document.getElementById('youtube-player-dialog');
      const iframe = document.getElementById('yt-dialog-iframe');
      const titleEl = document.getElementById('yt-dialog-title');
      const extLink = document.getElementById('yt-dialog-ext');

      if (dialog && iframe) {
        for (const btn of document.querySelectorAll('[data-yt-open]')) {
          btn.addEventListener('click', () => {
            const id = btn.dataset.ytOpen || '';
            const title = btn.dataset.ytTitle || 'Video de Zumbido Informativo';
            const url = btn.dataset.ytUrl || ('https://www.youtube.com/watch?v=' + encodeURIComponent(id));
            if (!id) return;
            iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
            if (titleEl) titleEl.textContent = title;
            if (extLink) extLink.href = url;
            dialog.showModal();
          });
        }
        dialog.addEventListener('close', () => {
          iframe.src = '';
        });
      }

      const playlistBox = document.getElementById('youtube-full-playlist');
      const playlistFrame = document.getElementById('youtube-playlist-frame');
      if (playlistBox && playlistFrame) {
        playlistBox.addEventListener('toggle', () => {
          if (playlistBox.open && !playlistFrame.querySelector('iframe')) {
            const listId = playlistFrame.dataset.playlistId || '';
            if (!listId) return;
            const plIframe = document.createElement('iframe');
            plIframe.src = 'https://www.youtube-nocookie.com/embed/videoseries?list=' + encodeURIComponent(listId);
            plIframe.title = 'Lista completa de videos del canal';
            plIframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            plIframe.allowFullscreen = true;
            playlistFrame.appendChild(plIframe);
          }
        });
      }

      const vInput = document.getElementById('video-search-input');
      const vCards = [...document.querySelectorAll('[data-video-search]')];
      if (vInput && vCards.length) {
        vInput.addEventListener('input', () => {
          const q = vInput.value.trim().toLowerCase();
          for (const c of vCards) {
            c.hidden = Boolean(q && !c.dataset.videoSearch.includes(q));
          }
        });
      }
    })();
  </script>`;

  writePage(
    join("videos", "index.html"),
    renderLayout({
      title: `Videos de YouTube · ${site.name}`,
      description: `Todos los videos y transmisiones de ${site.name} en YouTube.`,
      canonicalUrl: `${site.domain}/videos`,
      ogImage: youtubeVideos[0]?.thumbnail || `${site.domain}/brand/portada.jpg`,
      ogType: "website",
      currentCategory: "__videos__",
      site,
      posts,
      contentHtml: videosPageBody,
      extraScript: videosPageScript,
    })
  );

  const urls = [
    `${site.domain}/`,
    `${site.domain}/videos`,
    `${site.domain}/rss`,
    ...legalPages.map((p) => `${site.domain}/${p.slug}`),
    ...CATEGORIES.map((c) => `${site.domain}/categoria/${c.slug}`),
    ...posts.map((p) => `${site.domain}/nota/${p.slug}`),
  ];
  writePage(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`).join("\n")}
</urlset>
`
  );
  writePage("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${site.domain}/sitemap.xml\n`);

  const pubMatch = site.adsense.clientId.match(/^ca-(pub-\d+)$/);
  if (pubMatch) {
    writePage("ads.txt", `google.com, ${pubMatch[1]}, DIRECT, f08c47fec0942fa0\n`);
  }

  console.log(`Built zumbidoinformativo-web: ${posts.length} post(s), ${youtubeVideos.length} youtube video(s) -> ${DIST_DIR}`);
}

await build();
