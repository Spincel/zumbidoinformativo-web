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
];

const CATEGORY_BY_SLUG = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c]));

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

    a:focus-visible, button:focus-visible, input:focus-visible {
      outline: 3px solid var(--amber);
      outline-offset: 2px;
    }

    .wrap {
      width: min(1180px, 100% - 2rem);
      margin-inline: auto;
    }

    /* Barra superior de edición */
    .edition-bar {
      background: var(--green-dark);
      color: #f4efe4;
      font-size: 0.8rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    }
    html[data-theme="dark"] .edition-bar {
      background: #0c120e;
      color: #dfd8ca;
      border-bottom-color: var(--border);
    }
    .edition-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      padding-block: 0.45rem;
    }
    .edition-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem 0.85rem;
    }
    .edition-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #f3c87a;
    }
    .edition-sep { opacity: 0.45; }
    .edition-actions {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }
    .edition-link {
      text-decoration: none;
      font-weight: 600;
      opacity: 0.9;
      padding: 0.2rem 0.45rem;
      border-radius: 6px;
    }
    .edition-link:hover { opacity: 1; background: rgba(255, 255, 255, 0.1); }

    .theme-toggle {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      background: rgba(255, 255, 255, 0.12);
      color: inherit;
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      padding: 0.28rem 0.7rem;
      font: inherit;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      min-block-size: 32px;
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
      gap: 0.35rem;
      list-style: none;
      margin: 0;
      padding: 0.5rem 0;
      min-width: max-content;
    }
    .nav-list a {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      min-block-size: 40px;
      padding: 0.35rem 0.9rem;
      border-radius: 999px;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.88rem;
      color: var(--ink);
      white-space: nowrap;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .nav-count {
      font-size: 0.74rem;
      font-weight: 700;
      padding: 0.08rem 0.42rem;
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

    /* Cinta de Última Hora */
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
    .ticker-items {
      display: flex;
      align-items: center;
      gap: 1.25rem;
      overflow-x: auto;
      scrollbar-width: none;
      min-width: 0;
    }
    .ticker-items::-webkit-scrollbar { display: none; }
    .ticker-link {
      font-size: 0.88rem;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      color: var(--ink);
    }
    .ticker-link:hover { color: var(--amber); text-decoration: underline; }

    /* Portada Hero sin recortes */
    .hero-showcase {
      margin-block: 1.15rem 1.5rem;
      display: grid;
      grid-template-columns: 1fr;
      gap: 1.15rem;
      align-items: stretch;
    }
    @media (min-width: 900px) {
      .hero-showcase {
        grid-template-columns: 1.38fr 1fr;
      }
    }
    .hero-artwork {
      margin: 0;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 0.5rem;
      box-shadow: var(--shadow-sm);
      display: flex;
      align-items: center;
    }
    .hero-artwork img {
      width: 100%;
      height: auto;
      aspect-ratio: 2000 / 1116;
      object-fit: contain;
      border-radius: calc(var(--radius) - 5px);
    }
    .hero-panel {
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
  ].join("");

  const updatedText = site.updatedAt ? formatShortDateEs(site.updatedAt) : "";

  const tickerPosts = posts.slice(0, 3);
  const tickerHtml = tickerPosts.length
    ? `
    <div class="wrap">
      <div class="ticker-bar" aria-label="Últimas publicaciones">
        <span class="ticker-label"><span class="ticker-dot" aria-hidden="true"></span>Última hora</span>
        <div class="ticker-items">
          ${tickerPosts
            .map(
              (p) =>
                `<a class="ticker-link" href="/nota/${escapeHtml(p.slug)}">${escapeHtml(p.title)}</a>`
            )
            .join("")}
        </div>
      </div>
    </div>`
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
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700;9..144,800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <script>
    (() => {
      try {
        const saved = localStorage.getItem('zi-theme');
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.dataset.theme = saved || (prefersDark ? 'dark' : 'light');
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
        <span class="edition-badge">Edición Digital</span>
        <span class="edition-sep" aria-hidden="true">·</span>
        <span>Nayarit y México</span>
        ${updatedText ? `<span class="edition-sep" aria-hidden="true">·</span><span>Actualizado: ${escapeHtml(updatedText)}</span>` : ""}
      </div>
      <div class="edition-actions">
        <a class="edition-link" href="/rss.xml">RSS</a>
        <button type="button" class="theme-toggle" id="theme-toggle" aria-pressed="false">
          <span id="theme-label">Modo oscuro</span>
        </button>
      </div>
    </div>
  </div>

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

  ${tickerHtml}

  <main class="wrap">
    ${contentHtml}
  </main>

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
            <li><a href="/rss.xml">Suscripción RSS</a></li>
            <li><a href="/sitemap.xml">Mapa del sitio</a></li>
          </ul>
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

function build() {
  const payload = JSON.parse(readFileSync(DATA_PATH, "utf-8"));
  const site = {
    name: payload.site?.name || "Zumbido Informativo",
    tagline: payload.site?.tagline || "Zumbando la Noticia en Nayarit y México",
    domain: (payload.site?.domain || "https://zumbidoinformativo.online").replace(/\/+$/, ""),
    facebookPageUrl: payload.site?.facebookPageUrl || "https://www.facebook.com/1511578112037084",
    updatedAt: payload.site?.updatedAt || "",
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
      <figure class="hero-artwork">
        <img src="/brand/portada.jpg" alt="${escapeHtml(site.name)} - ${escapeHtml(site.tagline)}" width="2000" height="1116" fetchpriority="high">
      </figure>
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
          <a class="edition-link" style="color:var(--muted);padding:0;" href="/rss.xml">Suscribirse por RSS</a>
        </div>
      </aside>
    </section>
  `;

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
    <div class="toolbar">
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

  let homeContent = `${heroSection}${toolbarHtml}`;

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
      extraScript: renderFilterScript(),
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

  // 4. RSS y Sitemap
  const rssItems = posts
    .slice(0, 20)
    .map(
      (p) => `
    <item>
      <title>${escapeXml(p.title)}</title>
      <link>${escapeXml(`${site.domain}/nota/${p.slug}`)}</link>
      <guid>${escapeXml(`${site.domain}/nota/${p.slug}`)}</guid>
      <pubDate>${new Date(p.publishedAt || Date.now()).toUTCString()}</pubDate>
      <description>${escapeXml(p.lead)}</description>
    </item>`
    )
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

  const urls = [
    `${site.domain}/`,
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

  console.log(`Built zumbidoinformativo-web: ${posts.length} post(s) -> ${DIST_DIR}`);
}

build();
