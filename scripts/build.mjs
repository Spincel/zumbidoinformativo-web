import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DATA_PATH = join(ROOT, "data", "posts.json");
const PUBLIC_DIR = join(ROOT, "public");
const DIST_DIR = join(ROOT, "dist");

const CATEGORIES = [
  { slug: "noticia", label: "Noticias" },
  { slug: "suceso", label: "Sucesos" },
  { slug: "leyenda", label: "Leyendas e Historias" },
  { slug: "deportes", label: "Deportes" },
  { slug: "nacional", label: "Nacional" },
  { slug: "cultura", label: "Cultura" },
];

const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.label]));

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

function renderStyles() {
  return `
    :root {
      --paper: #f7f4ec;
      --surface: #ffffff;
      --surface-soft: #efeae0;
      --ink: #18201a;
      --muted: #566058;
      --border: #dad2c3;
      --green: #1f4f32;
      --green-dark: #153823;
      --gold: #8c621d;
      --radius: 14px;
    }
    * { box-sizing: border-box; }
    html { font-size: 100%; }
    body {
      margin: 0;
      background: var(--paper);
      color: var(--ink);
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      line-height: 1.55;
      text-align: start;
    }
    img, video { max-width: 100%; display: block; }
    a { color: inherit; }
    .wrap {
      width: min(1140px, 100% - 2rem);
      margin-inline: auto;
    }

    /* Cabecera estilo periódico digital */
    .masthead {
      background: var(--surface);
      border-bottom: 3px solid var(--green);
    }
    .masthead-top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding-block: 1rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.9rem;
      text-decoration: none;
    }
    .brand img {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid var(--gold);
    }
    .brand-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: clamp(1.35rem, 1.1rem + 1.2vw, 2rem);
      font-weight: 700;
      line-height: 1.15;
      color: var(--green-dark);
    }
    .brand-sub {
      color: var(--muted);
      font-size: 0.9rem;
      margin-top: 0.15rem;
    }
    .fb-cta {
      display: inline-flex;
      align-items: center;
      min-block-size: 44px;
      padding: 0.5rem 1rem;
      border-radius: 999px;
      background: var(--green);
      color: #fff;
      font-weight: 600;
      font-size: 0.9rem;
      text-decoration: none;
    }
    .fb-cta:hover { background: var(--green-dark); }

    .nav-bar {
      border-top: 1px solid var(--border);
      background: var(--surface-soft);
    }
    .nav-list {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
      list-style: none;
      margin: 0;
      padding: 0.5rem 0;
    }
    .nav-list a {
      display: inline-flex;
      align-items: center;
      min-block-size: 40px;
      padding: 0.35rem 0.85rem;
      border-radius: 999px;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
      color: var(--ink);
    }
    .nav-list a[aria-current="page"],
    .nav-list a:hover {
      background: var(--green);
      color: #fff;
    }

    /* Buscador */
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.85rem;
      margin-block: 1.25rem;
    }
    search form {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      align-items: center;
    }
    input[type="search"] {
      font: inherit;
      font-size: max(1rem, 1em);
      min-block-size: 44px;
      padding: 0.45rem 0.85rem;
      border: 1px solid #8a928a;
      border-radius: 999px;
      background: var(--surface);
      min-width: min(290px, 78vw);
    }
    a:focus-visible, input:focus-visible, button:focus-visible {
      outline: 3px solid #0b57d0;
      outline-offset: 2px;
    }

    /* Portada y tarjetas */
    .hero-banner {
      margin-block-end: 1.5rem;
      border-radius: var(--radius);
      overflow: hidden;
      border: 1px solid var(--border);
      background: var(--surface);
    }
    .hero-banner img {
      width: 100%;
      max-height: 280px;
      object-fit: cover;
    }
    .news-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
      gap: 1.15rem;
      margin-block-end: 2rem;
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
      padding-block-end: 1rem;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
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
    .card:has(a.card-link:hover) {
      transform: translateY(-2px);
      box-shadow: 0 8px 22px rgba(24, 32, 26, 0.08);
    }
    .card a.card-link:focus-visible { outline: none; }
    .card:has(a.card-link:focus-visible) {
      outline: 3px solid #0b57d0;
      outline-offset: 2px;
    }
    .card > img, .card > video {
      width: 100%;
      aspect-ratio: 16 / 9;
      object-fit: cover;
      background: #141814;
    }
    .card > header, .card > p, .card > footer {
      padding-inline: 1rem;
    }
    .card > header { padding-block-start: 0.75rem; }
    .card > img + header, .card > video + header { padding-block-start: 0.25rem; }
    .card h2, .card h3 {
      margin: 0.35rem 0 0 0;
      font-family: Georgia, "Times New Roman", serif;
      font-size: clamp(1.1rem, 1rem + 0.4vw, 1.35rem);
      line-height: 1.25;
      text-wrap: balance;
    }
    .card p {
      margin: 0;
      color: var(--muted);
      font-size: 0.95rem;
      text-wrap: pretty;
    }
    .card > footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.82rem;
      color: var(--muted);
    }
    .featured-slot {
      margin-block-end: 1.5rem;
    }
    @container (min-width: 640px) {
      .card.featured:has(> img, > video) {
        grid-template-columns: 1.15fr 1fr;
        grid-template-rows: auto 1fr auto;
        padding-block-end: 0;
      }
      .card.featured:has(> img, > video) > img,
      .card.featured:has(> img, > video) > video {
        grid-column: 1;
        grid-row: 1 / -1;
        height: 100%;
        aspect-ratio: auto;
      }
      .card.featured:has(> img, > video) > header,
      .card.featured:has(> img, > video) > p,
      .card.featured:has(> img, > video) > footer {
        grid-column: 2;
        padding-inline: 1.35rem;
      }
      .card.featured:has(> img, > video) > header { padding-block-start: 1.2rem; }
      .card.featured:has(> img, > video) > footer { padding-block-end: 1.2rem; }
    }

    .cat-pill {
      display: inline-block;
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
      background: var(--surface-soft);
      color: var(--green-dark);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    /* Página individual de artículo */
    .article-shell {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: clamp(1.1rem, 1rem + 1.5vw, 2.25rem);
      margin-block: 1.5rem 2.25rem;
    }
    .article-header {
      max-width: 68ch;
      margin-inline: auto;
      margin-block-end: 1.25rem;
    }
    .article-header h1 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: clamp(1.6rem, 1.3rem + 1.5vw, 2.45rem);
      line-height: 1.2;
      margin: 0.6rem 0;
      text-wrap: balance;
    }
    .article-lead {
      font-size: 1.12rem;
      color: var(--muted);
      margin: 0.5rem 0 0 0;
      text-wrap: pretty;
    }
    .article-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      color: var(--muted);
      font-size: 0.88rem;
      margin-top: 0.75rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--border);
    }
    .article-media {
      max-width: 780px;
      margin-inline: auto;
      margin-block: 1.25rem 1.5rem;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid var(--border);
    }
    .article-media img, .article-media video {
      width: 100%;
      max-height: 540px;
      object-fit: contain;
      background: #111;
    }
    .article-body {
      max-width: 65ch;
      margin-inline: auto;
      font-size: 1.06rem;
      line-height: 1.7;
      text-wrap: pretty;
    }
    .article-body p { margin-block: 0 1.1rem; }
    .article-seal {
      max-width: 65ch;
      margin-inline: auto;
      margin-top: 1.5rem;
      padding: 0.9rem 1rem;
      border-left: 4px solid var(--gold);
      background: var(--paper);
      font-weight: 600;
      color: var(--green-dark);
    }
    .share-bar {
      max-width: 65ch;
      margin-inline: auto;
      margin-top: 1.25rem;
      display: flex;
      flex-wrap: wrap;
      gap: 0.65rem;
    }
    .share-btn {
      display: inline-flex;
      align-items: center;
      min-block-size: 44px;
      padding: 0.45rem 0.95rem;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-soft);
      text-decoration: none;
      font-weight: 600;
      font-size: 0.9rem;
    }
    .empty-box {
      background: var(--surface);
      border: 1px dashed var(--border);
      border-radius: var(--radius);
      padding: 2rem;
      text-align: center;
      color: var(--muted);
      margin-block: 1.5rem;
    }

    footer.site-footer {
      border-top: 1px solid var(--border);
      background: var(--surface);
      padding-block: 1.5rem;
      margin-top: 2rem;
      color: var(--muted);
      font-size: 0.9rem;
    }
    .footer-inner {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 1rem;
      align-items: center;
    }
  `;
}

function renderLayout({
  title,
  description,
  canonicalUrl,
  ogImage,
  currentCategory = null,
  site,
  contentHtml,
  extraScript = "",
}) {
  const navLinks = [
    `<a href="/"${currentCategory === null ? ' aria-current="page"' : ""}>Portada</a>`,
    ...CATEGORIES.map(
      (c) =>
        `<a href="/categoria/${c.slug}"${currentCategory === c.slug ? ' aria-current="page"' : ""}>${escapeHtml(c.label)}</a>`
    ),
  ].join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="${escapeHtml(site.name)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
  <meta property="og:image" content="${escapeHtml(ogImage)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.name)}" href="/rss.xml">
  <link rel="icon" href="/brand/logo.jpg" type="image/jpeg">
  <style>${renderStyles()}</style>
</head>
<body>
  <header class="masthead">
    <div class="wrap masthead-top">
      <a class="brand" href="/">
        <img src="/brand/logo.jpg" alt="Logo ${escapeHtml(site.name)}" width="64" height="64">
        <div>
          <div class="brand-title">${escapeHtml(site.name)}</div>
          <div class="brand-sub">${escapeHtml(site.tagline)}</div>
        </div>
      </a>
      <a class="fb-cta" href="${escapeHtml(site.facebookPageUrl)}" target="_blank" rel="noopener noreferrer">
        Seguir en Facebook
      </a>
    </div>
    <nav class="nav-bar" aria-label="Secciones">
      <div class="wrap">
        <ul class="nav-list">
          ${navLinks.replace(/<a /g, "<li><a ").replace(/<\/a>/g, "</a></li>")}
        </ul>
      </div>
    </nav>
  </header>

  <main class="wrap">
    ${contentHtml}
  </main>

  <footer class="site-footer">
    <div class="wrap footer-inner">
      <div>
        <strong>${escapeHtml(site.name)}</strong> · ${escapeHtml(site.tagline)}
      </div>
      <div>
        <a href="/rss.xml">RSS</a> · <a href="${escapeHtml(site.facebookPageUrl)}" target="_blank" rel="noopener noreferrer">Página de Facebook</a>
      </div>
    </div>
  </footer>
  ${extraScript}
</body>
</html>
`;
}

function renderMediaElement(post, eager = false) {
  const media = (post.media && post.media[0]) || null;
  if (!media) return "";
  if (media.type === "video") {
    return `<video controls preload="metadata" playsinline><source src="${escapeHtml(media.url)}" type="video/mp4"></video>`;
  }
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  return `<img src="${escapeHtml(media.url)}" alt="${escapeHtml(post.title)}" ${loading}>`;
}

function renderCard(post, featured = false) {
  const catLabel = CATEGORY_MAP[post.category] || "Noticias";
  const mediaHtml = renderMediaElement(post, featured);
  const dateText = formatDateEs(post.publishedAt);
  const searchData = escapeHtml(`${post.title} ${post.lead} ${catLabel}`.toLowerCase());

  return `
  <article class="card${featured ? " featured" : ""}" data-search="${searchData}">
    ${mediaHtml}
    <header>
      <span class="cat-pill">${escapeHtml(catLabel)}</span>
      <h2><a class="card-link" href="/nota/${escapeHtml(post.slug)}">${escapeHtml(post.title)}</a></h2>
    </header>
    <p>${escapeHtml(post.lead)}</p>
    <footer>
      <time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(dateText)}</time>
      <span>Leer nota →</span>
    </footer>
  </article>
  `;
}

function renderSearchScript() {
  return `
  <script>
    (() => {
      const input = document.getElementById('search-input');
      const cards = [...document.querySelectorAll('[data-search]')];
      const countEl = document.getElementById('search-count');
      if (!input || !cards.length) return;
      input.addEventListener('input', () => {
        const q = input.value.trim().toLowerCase();
        let visible = 0;
        for (const card of cards) {
          const match = !q || card.dataset.search.includes(q);
          card.hidden = !match;
          if (match) visible += 1;
        }
        if (countEl) {
          countEl.textContent = q ? visible + ' resultado(s)' : '';
        }
      });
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
  const toolbarHtml = `
    <div class="toolbar">
      <div><strong>Últimas publicaciones</strong> (${posts.length})</div>
      <search>
        <form onsubmit="return false;">
          <label for="search-input" class="sr-only" style="position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;">Buscar notas</label>
          <input type="search" id="search-input" name="q" placeholder="Buscar noticia, leyenda o suceso..." autocorrect="off">
          <span id="search-count" aria-live="polite" style="color:var(--muted);font-size:0.88rem;"></span>
        </form>
      </search>
    </div>
  `;

  let homeContent = `
    <section class="hero-banner" aria-label="Presentación">
      <img src="/brand/portada.jpg" alt="${escapeHtml(site.name)} - ${escapeHtml(site.tagline)}">
    </section>
    ${toolbarHtml}
  `;

  if (posts.length === 0) {
    homeContent += `
      <div class="empty-box">
        <h2>Próximamente las primeras noticias de Nayarit y México</h2>
        <p>Las publicaciones aprobadas en Telegram aparecerán aquí automáticamente.</p>
      </div>
    `;
  } else {
    const [leadPost, ...restPosts] = posts;
    homeContent += `<section class="featured-slot" aria-label="Nota destacada">${renderCard(leadPost, true)}</section>`;
    if (restPosts.length) {
      homeContent += `<section class="news-grid" aria-label="Más publicaciones">${restPosts.map((p) => renderCard(p, false)).join("")}</section>`;
    }
  }

  writePage(
    "index.html",
    renderLayout({
      title: `${site.name} · ${site.tagline}`,
      description: site.tagline,
      canonicalUrl: `${site.domain}/`,
      ogImage: `${site.domain}/brand/portada.jpg`,
      currentCategory: null,
      site,
      contentHtml: homeContent,
      extraScript: renderSearchScript(),
    })
  );

  // 2. Páginas por categoría
  for (const cat of CATEGORIES) {
    const catPosts = posts.filter((p) => p.category === cat.slug);
    const catBody = `
      <div class="toolbar">
        <h1 style="margin:0;font-family:Georgia,serif;">${escapeHtml(cat.label)}</h1>
        <span>${catPosts.length} publicación(es)</span>
      </div>
      ${
        catPosts.length
          ? `<section class="news-grid">${catPosts.map((p) => renderCard(p, false)).join("")}</section>`
          : `<div class="empty-box"><p>Todavía no hay publicaciones en ${escapeHtml(cat.label)}.</p></div>`
      }
    `;
    writePage(
      join("categoria", cat.slug, "index.html"),
      renderLayout({
        title: `${cat.label} · ${site.name}`,
        description: `Sección ${cat.label} en ${site.name}`,
        canonicalUrl: `${site.domain}/categoria/${cat.slug}`,
        ogImage: `${site.domain}/brand/portada.jpg`,
        currentCategory: cat.slug,
        site,
        contentHtml: catBody,
      })
    );
  }

  // 3. Páginas individuales de artículo
  for (const post of posts) {
    const catLabel = CATEGORY_MAP[post.category] || "Noticias";
    const postUrl = `${site.domain}/nota/${post.slug}`;
    const firstImg = (post.media || []).find((m) => m.type === "image");
    const ogImg = firstImg ? `${site.domain}${firstImg.url}` : `${site.domain}/brand/portada.jpg`;

    const mediaItemsHtml = (post.media || [])
      .map((m) =>
        m.type === "video"
          ? `<div class="article-media"><video controls preload="metadata" playsinline><source src="${escapeHtml(m.url)}" type="video/mp4"></video></div>`
          : `<div class="article-media"><img src="${escapeHtml(m.url)}" alt="${escapeHtml(post.title)}"></div>`
      )
      .join("");

    const paragraphsHtml = (post.paragraphs || [])
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");

    const related = posts.filter((other) => other.slug !== post.slug).slice(0, 3);
    const relatedHtml = related.length
      ? `<section aria-label="Más noticias"><h2>Sigue leyendo</h2><div class="news-grid">${related.map((r) => renderCard(r, false)).join("")}</div></section>`
      : "";

    const fbShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
    const waShare = `https://wa.me/?text=${encodeURIComponent(`${post.title} ${postUrl}`)}`;

    const articleContent = `
      <article class="article-shell">
        <header class="article-header">
          <a class="cat-pill" style="text-decoration:none;" href="/categoria/${escapeHtml(post.category)}">${escapeHtml(catLabel)}</a>
          <h1>${escapeHtml(post.title)}</h1>
          ${post.lead ? `<p class="article-lead">${escapeHtml(post.lead)}</p>` : ""}
          <div class="article-meta">
            <span>Redacción: <strong>${escapeHtml(site.name)}</strong></span>
            <time datetime="${escapeHtml(post.publishedAt)}">${escapeHtml(formatDateEs(post.publishedAt))}</time>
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
          <a class="share-btn" href="/">← Volver a la portada</a>
        </div>
      </article>
      ${relatedHtml}
    `;

    writePage(
      join("nota", post.slug, "index.html"),
      renderLayout({
        title: `${post.title} · ${site.name}`,
        description: post.lead || post.title,
        canonicalUrl: postUrl,
        ogImage: ogImg,
        currentCategory: post.category,
        site,
        contentHtml: articleContent,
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
