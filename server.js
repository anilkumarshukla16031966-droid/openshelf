/**
 * OpenShelf — server.js
 * Zero-dependency Node.js HTTP server.
 *
 *   - Serves a JSON API: /api/catalog, /api/book/:id, /api/stats
 *   - Renders server-side HTML: /, /browse, /book/:id
 *   - CSS and faveicon are embedded, so the site looks right even without public/
 *
 * The catalogue reader is deliberately tolerant: it accepts
 *   1. { "books": [ ... ] }                      (generic shape)
 *   2. [ { id, title, authors, genres, ... } ]   (Project Gutenberg shape)
 * and normalises both into one internal record.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const config = require("./config");

// --------------------------------------------------------------- inline CSS

const INLINE_CSS = String.raw`
:root {
  --bg: #f7f4ee;
  --bg-2: #fffdf9;
  --ink: #241f1a;
  --ink-2: #5c5348;
  --line: #e2d9cc;
  --accent: #8a3b12;
  --accent-2: #b4541f;
  --radius: 14px;
  --shadow: 0 1px 2px rgba(36, 31, 26, .06), 0 8px 24px -12px rgba(36, 31, 26, .25);
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0; background: var(--bg); color: var(--ink);
  font: 16px/1.6 ui-serif, Georgia, "Times New Roman", serif;
}
.wrap { width: min(1180px, calc(100% - 2.5rem)); margin-inline: auto; }
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.skip { position: absolute; left: -9999px; }
.skip:focus { left: 1rem; top: 1rem; background: #fff; padding: .5rem .75rem; z-index: 50; }

.site-header {
  background: var(--bg-2); border-bottom: 1px solid var(--line);
  position: sticky; top: 0; z-index: 20;
}
.header-inner { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .9rem 0; }
.brand { display: inline-flex; align-items: center; gap: .55rem; color: var(--ink); font-weight: 700; font-size: 1.12rem; letter-spacing: -.01em; }
.brand svg { color: var(--accent); }
.brand:hover { text-decoration: none; }
.nav { display: flex; gap: 1.25rem; font-size: .95rem; }
.nav a { color: var(--ink-2); }
.nav a.on, .nav a:hover { color: var(--accent); }

.hero {
  background: radial-gradient(120% 140% at 15% 0%, #fff7e9 0%, transparent 60%), linear-gradient(180deg, var(--bg-2), var(--bg));
  border-bottom: 1px solid var(--line); padding: 3.4rem 0 3rem;
}
.hero h1 { font-size: clamp(2rem, 5vw, 3.1rem); line-height: 1.1; letter-spacing: -.02em; margin: 0 0 .5rem; }
.lede { color: var(--ink-2); font-size: 1.1rem; margin: 0 0 1.75rem; max-width: 52ch; }

.search { display: grid; grid-template-columns: 1fr auto auto auto; gap: .6rem; background: #fff; border: 1px solid var(--line); border-radius: var(--radius); padding: .6rem; box-shadow: var(--shadow); }
.search input, .search select, .search button { font: inherit; border-radius: 9px; border: 1px solid var(--line); padding: .65rem .75rem; background: #fff; color: var(--ink); min-width: 0; }
.search input:focus, .search select:focus, .search button:focus { outline: 2px solid var(--accent-2); outline-offset: 1px; }
.search input { border-color: transparent; }
.search button { background: var(--accent); color: #fff; border-color: var(--accent); font-weight: 600; cursor: pointer; padding-inline: 1.25rem; }
.search button:hover { background: var(--accent-2); }

.section { padding: 2.6rem 0; }
.section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin: 0 0 1.25rem; }
.section-head h2 { font-size: 1.35rem; margin: 0; letter-spacing: -.01em; }
.more { font-size: .92rem; }
h1 { letter-spacing: -.02em; }
.resultline { color: var(--ink-2); font-size: .95rem; margin: 1rem 0 1.5rem; }

.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(178px, 1fr)); gap: 1.6rem 1.25rem; }

.card { min-width: 0; }
.card-link { display: block; color: inherit; }
.card-link:hover { text-decoration: none; }
.card-link:hover .cover { transform: translateY(-3px); box-shadow: 0 12px 28px -14px rgba(36,31,26,.5); }
.card-link:hover h3 { color: var(--accent); }

.cover {
  position: relative; aspect-ratio: 2 / 3; border-radius: 6px 12px 12px 6px;
  background: linear-gradient(135deg, hsl(calc(22 + var(--h, 0) * 26) 42% 42%), hsl(calc(8 + var(--h, 0) * 20) 38% 30%));
  box-shadow: var(--shadow), inset -10px 0 16px -10px rgba(0,0,0,.45);
  display: flex; align-items: center; justify-content: center; padding: 1.1rem;
  transition: transform .18s ease, box-shadow .18s ease; overflow: hidden;
}
.cover::before { content: ""; position: absolute; inset: 0 auto 0 0; width: 8px; background: linear-gradient(90deg, rgba(0,0,0,.35), transparent); }
.cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 3px 9px 9px 3px; }
.cover-title { color: #fff; text-align: center; font-weight: 700; font-size: .95rem; line-height: 1.3; text-shadow: 0 1px 2px rgba(0,0,0,.3); max-height: 100%; overflow: hidden; }

.card-body { padding: .7rem .1rem 0; }
.card-body h3 { font-size: .98rem; line-height: 1.3; margin: 0 0 .2rem; font-weight: 700; transition: color .15s ease; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.author { color: var(--ink-2); font-size: .87rem; margin: 0 0 .45rem; }
.author.lg { font-size: 1.1rem; }
.dlcount { font-family: ui-sans-serif, system-ui, sans-serif; font-size: .72rem; color: #8a8073; }

.tags { display: flex; flex-wrap: wrap; gap: .3rem; }
.tag { font-family: ui-sans-serif, system-ui, sans-serif; font-size: .7rem; letter-spacing: .02em; background: #efe7da; color: #6b5c49; padding: .15rem .45rem; border-radius: 999px; }

.pagination { display: flex; flex-wrap: wrap; gap: .35rem; margin: 2.5rem 0 0; }
.pg { font-family: ui-sans-serif, system-ui, sans-serif; min-width: 2.2rem; text-align: center; padding: .4rem .6rem; border: 1px solid var(--line); border-radius: 8px; background: #fff; font-size: .88rem; color: var(--ink-2); }
.pg:hover { border-color: var(--accent); text-decoration: none; }
.pg.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.dots { padding: .4rem; color: var(--ink-2); }

.crumbs { font-size: .85rem; color: var(--ink-2); margin: 0 0 1.5rem; }
.crumbs a { color: var(--ink-2); }
.book-grid { display: grid; grid-template-columns: 260px 1fr; gap: 2.5rem; align-items: start; }
.cover.big { aspect-ratio: 2 / 3; }
.cover.big .cover-title { font-size: 1.3rem; }

.meta { list-style: none; padding: 0; margin: 1.15rem 0; font-size: .93rem; }
.meta li { padding: .4rem 0; border-bottom: 1px solid var(--line); color: var(--ink); }
.meta li span { display: inline-block; min-width: 9rem; color: var(--ink-2); }
.summary { font-size: 1.02rem; color: #3b332b; max-width: 68ch; }
.actions { display: flex; gap: .7rem; flex-wrap: wrap; margin: 1.6rem 0 0; }
.btn { display: inline-block; font-family: ui-sans-serif, system-ui, sans-serif; font-size: .92rem; font-weight: 600; padding: .65rem 1.2rem; border-radius: 9px; border: 1px solid var(--line); background: #fff; color: var(--ink); }
.btn:hover { text-decoration: none; border-color: var(--accent); color: var(--accent); }
.btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.btn.primary:hover { background: var(--accent-2); color: #fff; }
.empty { color: var(--ink-2); padding: 2rem 0; }

.site-footer { border-top: 1px solid var(--line); background: var(--bg-2); padding: 2.2rem 0 2.6rem; font-size: .9rem; color: var(--ink-2); }
.site-footer p { margin: .2rem 0; }
.muted { color: #8a8073; }

@media (max-width: 780px) {
  .search { grid-template-columns: 1fr 1fr; }
  .search input { grid-column: 1 / -1; border: 1px solid var(--line); }
  .search button { grid-column: 1 / -1; }
  .book-grid { grid-template-columns: 1fr; gap: 1.75rem; }
  .cover.big { max-width: 210px; }
  .hero { padding: 2.4rem 0 2.2rem; }
}
@media (max-width: 420px) {
  .grid { grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 1.2rem .9rem; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
`;

const FAVICON = String.raw`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#f7f4ee"/>
  <path d="M6 7.5A2.5 2.5 0 0 1 8.5 5H15v22H8.5A2.5 2.5 0 0 1 6 24.5v-17Z" fill="#b4541f" opacity=".55"/>
  <path d="M17 5h6.5A2.5 2.5 0 0 1 26 7.5v17a2.5 2.5 0 0 1-2.5 2.5H17V5Z" fill="#8a3b12"/>
</svg>
`;

// ---------------------------------------------------------------- data layer

let CATALOG = { books: [], generated: null, source: null };

function catalogCandidates() {
  const configured = path.resolve(__dirname, config.catalogPath);
  return [
    configured,
    path.resolve(__dirname, "data", "catalog.json"),
    path.resolve(__dirname, "catalog.json")
  ].filter((v, i, a) => a.indexOf(v) === i);
}

// "Austen, Jane" -> "Jane Austen"; ["A","B"] -> "A and B"
function tidyAuthor(value) {
  let list = [];
  if (Array.isArray(value)) list = value.filter((v) => typeof v === "string" && v.trim());
  else if (typeof value === "string" && value.trim()) list = [value];
  list = list.map((name) => {
    const n = name.trim();
    if (n.includes(",")) {
      const [last, ...rest] = n.split(",");
      const first = rest.join(",").trim();
      if (first && !/\d/.test(first) && first.length < 40) return `${first} ${last.trim()}`.trim();
    }
    return n;
  });
  if (!list.length) return "Unknown author";
  return list.length > 2 ? list.slice(0, 2).join(" and ") + " and others" : list.join(" and ");
}

function yearFromSummary(summary) {
  const m = /\b(?:published|first published)\s+(?:in\s+)?(\d{4})\b/i.exec(summary || "");
  if (!m) return null;
  const y = parseInt(m[1], 10);
  return y >= 1000 && y <= 2026 ? y : null;
}

function shorten(text, max = 320) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return (cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")) : cut) + "…";
}

// Normalise one raw entry from either catalogue shape.
function normalise(raw, index) {
  if (!raw || typeof raw !== "object") return null;

  const title = shorten(raw.title || raw.name || "", 200).replace(/…$/, "").trim();
  if (!title) return null;

  const author = tidyAuthor(raw.authors || raw.author || raw.author_name);
  const summary = shorten(raw.summary || raw.description || raw.first_sentence || "", 340);

  let genres = raw.genres || raw.subjects || raw.subject || [];
  if (typeof genres === "string") genres = genres.split(/[,;]/);
  genres = (Array.isArray(genres) ? genres : [])
    .filter((g) => typeof g === "string")
    .map((g) => g.trim())
    .filter((g) => g.length > 2 && g.length < 40)
    .slice(0, 3);

  const id = raw.id != null ? String(raw.id) : `bk-${index + 1}`;
  const cover = typeof raw.cover === "string" && (/^https?:\/\//.test(raw.cover) || /^\/covers\/[A-Za-z0-9_-]+\.svg$/.test(raw.cover)) ? raw.cover : null;
  const read = raw.readOnline || raw.readUrl || raw.epub || null;
  const dl = raw.downloads;

  return {
    id,
    title,
    author,
    year: raw.year || yearFromSummary(raw.summary || raw.description),
    language: raw.language || "",
    publisher: raw.publisher || "",
    genres,
    summary,
    cover,
    readUrl: read,
    downloadUrl: raw.epub || raw.downloadUrl || read,
    downloads: Number.isFinite(dl) ? dl : 0,
    source: raw.source || ""
  };
}

function loadCatalog() {
  for (const file of catalogCandidates()) {
    let raw;
    try {
      raw = fs.readFileSync(file, "utf8");
    } catch (err) {
      continue;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.error(`[openshelf] ${path.basename(file)} is not valid JSON: ${err.message}`);
      continue;
    }

    let list = [];
    let meta = { generated: null, source: null };
    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (parsed && Array.isArray(parsed.books)) {
      list = parsed.books;
      meta.generated = parsed.generated || null;
      meta.source = parsed.source || null;
    } else if (parsed && Array.isArray(parsed.results)) {
      list = parsed.results;
    }

    const books = list.map(normalise).filter(Boolean);

    // Catalogue order doubles as "popularity" order for most sources.
    books.forEach((b, i) => {
      b.rank = i;
    });

    CATALOG = { books, generated: meta.generated, source: meta.source };
    console.log(
      `[openshelf] catalogue loaded from ${path.relative(__dirname, file) || file}: ${books.length} books`
    );
    if (meta.source) console.log(`[openshelf] source: ${meta.source}`);
    return;
  }

  console.error("[openshelf] no catalogue found — looked in: " + catalogCandidates().join(", "));
  CATALOG = { books: [], generated: null, source: null };
}

// ------------------------------------------------------------------- search

const norm = (s) => String(s || "").toLowerCase();

function searchBooks({ q, genre, sort }) {
  let out = CATALOG.books.slice();

  if (q) {
    const needle = norm(q);
    out = out.filter(
      (b) =>
        norm(b.title).includes(needle) ||
        norm(b.author).includes(needle) ||
        b.genres.some((g) => norm(g).includes(needle))
    );
  }

  if (genre) {
    out = out.filter((b) => b.genres.some((g) => norm(g) === norm(genre)));
  }

  switch (sort) {
    case "title":
      out.sort((a, b) => norm(a.title).localeCompare(norm(b.title)));
      break;
    case "author":
      out.sort((a, b) => norm(a.author).localeCompare(norm(b.author)));
      break;
    case "downloads":
      out.sort((a, b) => b.downloads - a.downloads || a.rank - b.rank);
      break;
    case "popular":
    default:
      // catalogue order = popularity order
      break;
  }

  return out;
}

function paginate(list, page, per) {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * per;
  return { items: list.slice(start, start + per), page: current, pages, total };
}

function catalogGenres(limit = 26) {
  const counts = {};
  for (const b of CATALOG.books) for (const g of b.genres) counts[g] = (counts[g] || 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, n]) => ({ name, n }));
}

// ------------------------------------------------------------------- helpers

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function send(res, status, body, type = "text/html; charset=utf-8", extra = {}) {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    ...extra
  });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj, null, 2), "application/json; charset=utf-8");
}

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

// ------------------------------------------------------------------ mark-up

function layout({ title, description, body, active = "" }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ${esc(config.siteName)}</title>
<meta name="description" content="${esc(description)}">
<link rel="stylesheet" href="/style.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/">
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3H11v18H5.5A2.5 2.5 0 0 1 3 18.5v-13Z" fill="currentColor" opacity=".55"/>
        <path d="M13 3h5.5A2.5 2.5 0 0 1 21 5.5v13a2.5 2.5 0 0 1-2.5 2.5H13V3Z" fill="currentColor"/>
      </svg>
      <span>${esc(config.siteName)}</span>
    </a>
    <nav class="nav">
      <a href="/" class="${active === "home" ? "on" : ""}">Home</a>
      <a href="/browse" class="${active === "browse" ? "on" : ""}">Browse</a>
      <a href="/api/catalog">API</a>
    </nav>
  </div>
</header>
<main id="main">${body}</main>
<footer class="site-footer">
  <div class="wrap">
    <p><strong>${esc(config.siteName)}</strong> — ${esc(config.tagline)} ${fmt(CATALOG.books.length)} titles.</p>
    <p class="muted">${esc(CATALOG.source || "")} Maintained by ${esc(config.maintainer)} · <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a></p>
  </div>
</footer>
</body>
</html>`;
}

function coverMarkup(b, big = false) {
  const h = (b.title.length + b.author.length) % 6;
  // Title sits underneath the image: if the cover fails to load (offline,
  // blocked, missing) the typographic cover still shows through.
  const img = b.cover
    ? `<img src="${esc(b.cover)}" alt="Cover of ${esc(b.title)}" loading="lazy" referrerpolicy="no-referrer"
           onerror="this.remove()">`
    : "";
  return `<div class="cover${big ? " big" : ""}" style="--h:${h}">
      <span class="cover-title">${esc(b.title)}</span>${img}
    </div>`;
}

function bookCard(b) {
  const tags = b.genres.slice(0, 2).map((g) => `<span class="tag">${esc(g)}</span>`).join("");
  const dl = b.downloads ? `<span class="dlcount">${fmt(b.downloads)} downloads</span>` : "";
  return `
  <article class="card">
    <a class="card-link" href="/book/${encodeURIComponent(b.id)}">
      ${coverMarkup(b)}
      <div class="card-body">
        <h3>${esc(b.title)}</h3>
        <p class="author">${esc(b.author)}</p>
        <div class="tags">${tags}</div>
        ${dl}
      </div>
    </a>
  </article>`;
}

function searchBar({ q = "", genre = "", sort = "popular" } = {}) {
  const genres = catalogGenres()
    .map((g) => `<option value="${esc(g.name)}"${g.name === genre ? " selected" : ""}>${esc(g.name)} (${g.n})</option>`)
    .join("");
  const sorts = config.sortOptions
    .map((s) => `<option value="${esc(s.id)}"${s.id === sort ? " selected" : ""}>${esc(s.label)}</option>`)
    .join("");
  return `
  <form class="search" action="/browse" method="get" role="search">
    <input type="search" name="q" value="${esc(q)}" placeholder="Search title, author or genre…" aria-label="Search books">
    <select name="genre" aria-label="Genre"><option value="">All genres</option>${genres}</select>
    <select name="sort" aria-label="Sort by">${sorts}</select>
    <button type="submit">Search</button>
  </form>`;
}

function pager({ page, pages }, base) {
  if (pages <= 1) return "";
  const parts = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) {
      parts.push(i === page ? `<span class="pg on">${i}</span>` : `<a class="pg" href="${base}${i}">${i}</a>`);
    } else if (parts[parts.length - 1] !== `<span class="dots">…</span>`) {
      parts.push(`<span class="dots">…</span>`);
    }
  }
  return `<nav class="pagination" aria-label="Pages">${parts.join("")}</nav>`;
}

// -------------------------------------------------------------------- pages

function homePage() {
  const total = CATALOG.books.length;
  const featured = searchBooks({ sort: "popular" }).slice(0, 12);

  const body = `
  <section class="hero">
    <div class="wrap">
      <h1>${esc(config.siteName)}</h1>
      <p class="lede">${esc(config.tagline)} ${fmt(total)} free, public-domain titles — searchable, with covers and instant reading links.</p>
      ${searchBar()}
    </div>
  </section>
  <section class="wrap section">
    <div class="section-head">
      <h2>Most downloaded</h2>
      <a href="/browse" class="more">Browse all ${fmt(total)} →</a>
    </div>
    <div class="grid">${featured.map(bookCard).join("") || '<p class="empty">No books yet.</p>'}</div>
  </section>`;

  return layout({ title: "Home", description: config.tagline, body, active: "home" });
}

function browsePage(query) {
  const q = (query.q || "").trim();
  const genre = (query.genre || "").trim();
  const sort = (query.sort || "popular").trim();
  const page = parseInt(query.page, 10) || 1;

  const results = searchBooks({ q, genre, sort });
  const paged = paginate(results, page, config.pageSize);

  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (genre) qs.set("genre", genre);
  if (sort) qs.set("sort", sort);
  const base = `/browse?${qs.toString()}${qs.toString() ? "&" : ""}page=`;

  const body = `
  <section class="wrap section">
    <h1>Browse</h1>
    ${searchBar({ q, genre, sort })}
    <p class="resultline"><strong>${fmt(paged.total)}</strong> book${paged.total === 1 ? "" : "s"}${q ? ` matching “${esc(q)}”` : ""}${genre ? ` in ${esc(genre)}` : ""}</p>
    <div class="grid">${paged.items.map(bookCard).join("") || '<p class="empty">Nothing found. Try a different word.</p>'}</div>
    ${pager(paged, base)}
  </section>`;

  return layout({
    title: q ? `Search: ${q}` : "Browse",
    description: "Search the OpenShelf catalogue.",
    body,
    active: "browse"
  });
}

function bookPage(id) {
  const b = CATALOG.books.find((x) => x.id === String(id));
  if (!b) return null;

  const related = CATALOG.books
    .filter((x) => x.id !== b.id && x.genres.some((g) => b.genres.includes(g)))
    .slice(0, 6);

  const meta = [
    b.year ? `<li><span>First published</span> ${esc(b.year)}</li>` : "",
    b.author ? `<li><span>Author</span> ${esc(b.author)}</li>` : "",
    b.genres.length ? `<li><span>Genres</span> ${esc(b.genres.join(", "))}</li>` : "",
    b.downloads ? `<li><span>Downloads</span> ${fmt(b.downloads)}</li>` : "",
    b.source ? `<li><span>Source</span> ${esc(b.source)}</li>` : ""
  ].join("");

  const actions = [
    b.readUrl ? `<a class="btn primary" href="${esc(b.readUrl)}" rel="noopener" target="_blank">Read online</a>` : "",
    b.downloadUrl ? `<a class="btn" href="${esc(b.downloadUrl)}" rel="noopener" target="_blank">Download EPUB</a>` : "",
    `<a class="btn" href="/api/book/${encodeURIComponent(b.id)}">JSON</a>`
  ].join("");

  const body = `
  <section class="wrap section book">
    <p class="crumbs"><a href="/">Home</a> / <a href="/browse">Browse</a> / ${esc(shorten(b.title, 60))}</p>
    <div class="book-grid">
      ${coverMarkup(b, true)}
      <div>
        <h1>${esc(b.title)}</h1>
        <p class="author lg">${esc(b.author)}</p>
        <ul class="meta">${meta}</ul>
        <p class="summary">${esc(b.summary || "No description available for this title.")}</p>
        <div class="actions">${actions}</div>
      </div>
    </div>
    ${related.length ? `<div class="section-head" style="margin-top:2.6rem"><h2>Related books</h2></div><div class="grid">${related.map(bookCard).join("")}</div>` : ""}
  </section>`;

  return layout({
    title: b.title,
    description: shorten(b.summary || `${b.title} by ${b.author}`, 160),
    body
  });
}

function notFoundPage() {
  return layout({
    title: "Not found",
    description: "Page not found",
    body: `<section class="wrap section"><h1>404</h1><p>That page isn't on the shelf.</p><p><a class="btn" href="/">Back home</a></p></section>`
  });
}

// -------------------------------------------------------------- static files

function serveStatic(reqPath, res) {
  const safe = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
  const file = path.join(__dirname, "public", safe);

  if (!file.startsWith(path.join(__dirname, "public"))) {
    return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
  }

  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, notFoundPage());
    const ext = path.extname(file).toLowerCase();
    send(res, 200, data, MIME[ext] || "application/octet-stream", {
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
  });
}

// ------------------------------------------------------------------- router

function handle(req, res) {
  const parsed = url.parse(req.url, true);
  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch (e) {
    return send(res, 400, "Bad request", "text/plain; charset=utf-8");
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
  }

  // API
  if (pathname === "/api/catalog") {
    return sendJson(res, 200, {
      total: CATALOG.books.length,
      source: CATALOG.source,
      generated: CATALOG.generated,
      books: CATALOG.books
    });
  }

  if (pathname === "/api/stats") {
    const genres = {};
    const authors = {};
    for (const b of CATALOG.books) {
      for (const g of b.genres) genres[g] = (genres[g] || 0) + 1;
      authors[b.author] = (authors[b.author] || 0) + 1;
    }
    return sendJson(res, 200, {
      total: CATALOG.books.length,
      source: CATALOG.source,
      withCovers: CATALOG.books.filter((b) => b.cover).length,
      withSummary: CATALOG.books.filter((b) => b.summary).length,
      topGenres: Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, count]) => ({ name, count })),
      topAuthors: Object.entries(authors).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([name, count]) => ({ name, count }))
    });
  }

  if (pathname.startsWith("/api/book/")) {
    const id = pathname.slice("/api/book/".length);
    const b = CATALOG.books.find((x) => x.id === id);
    return b ? sendJson(res, 200, b) : sendJson(res, 404, { error: "Book not found" });
  }

  if (pathname === "/healthz") {
    return sendJson(res, 200, { status: "ok", books: CATALOG.books.length });
  }

  // Inline assets
  if (pathname === "/style.css") {
    return send(res, 200, INLINE_CSS, "text/css; charset=utf-8", { "Cache-Control": "public, max-age=3600" });
  }
  if (pathname === "/favicon.svg") {
    return send(res, 200, FAVICON, "image/svg+xml", { "Cache-Control": "public, max-age=86400" });
  }

  // Pages
  if (pathname === "/" || pathname === "") return send(res, 200, homePage());
  if (pathname === "/browse") return send(res, 200, browsePage(parsed.query));

  if (pathname.startsWith("/book/")) {
    const html = bookPage(pathname.slice("/book/".length));
    return html ? send(res, 200, html) : send(res, 404, notFoundPage());
  }

  // Static
  return serveStatic(pathname, res);
}

// ---------------------------------------------------------------------- boot

loadCatalog();

const server = http.createServer((req, res) => {
  const started = Date.now();
  res.on("finish", () => {
    console.log(`${req.method} ${req.url} → ${res.statusCode} (${Date.now() - started}ms)`);
  });
  try {
    handle(req, res);
  } catch (err) {
    console.error("[openshelf] unhandled:", err);
    if (!res.headersSent) send(res, 500, "Internal server error", "text/plain; charset=utf-8");
  }
});

server.listen(config.port, config.host, () => {
  console.log(`[openshelf] ${config.siteName} listening on http://${config.host}:${config.port}`);
  console.log(`[openshelf] books in catalogue: ${CATALOG.books.length}`);
});

process.on("SIGTERM", () => {
  console.log("[openshelf] SIGTERM — shutting down");
  server.close(() => process.exit(0));
});
