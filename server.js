/**
 * OpenShelf — server.js
 * Zero-dependency Node.js HTTP server.
 *
 * Responsibilities:
 *   - Serve static assets from ./public
 *   - Serve a JSON API: /api/catalog, /api/book/:id, /api/stats
 *   - Render server-side HTML for / (home), /book/:id, /browse
 *
 * Pages are rendered without a template engine: small html`` helpers below
 * keep the markup readable while staying dependency free.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const config = require("./config");

// ---------------------------------------------------------------- data layer

let CATALOG = { books: [], generated: null };

function loadCatalog() {
  const file = path.resolve(__dirname, config.catalogPath);
  try {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = JSON.parse(raw);
    CATALOG = {
      books: Array.isArray(parsed.books) ? parsed.books : [],
      generated: parsed.generated || null
    };
    console.log(`[openshelf] catalog loaded: ${CATALOG.books.length} books`);
  } catch (err) {
    console.error(`[openshelf] could not load catalog at ${file}:`, err.message);
    CATALOG = { books: [], generated: null };
  }
}

const norm = (s) => String(s || "").toLowerCase();

function searchBooks({ q, language, sort }) {
  let out = CATALOG.books.slice();

  if (q) {
    const needle = norm(q);
    out = out.filter(
      (b) =>
        norm(b.title).includes(needle) ||
        norm(b.author).includes(needle) ||
        (b.subjects || []).some((s) => norm(s).includes(needle))
    );
  }

  if (language) {
    out = out.filter((b) => norm(b.language) === norm(language));
  }

  switch (sort) {
    case "title":
      out.sort((a, b) => norm(a.title).localeCompare(norm(b.title)));
      break;
    case "author":
      out.sort((a, b) => norm(a.author).localeCompare(norm(b.author)));
      break;
    case "downloads":
      out.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
      break;
    case "recent":
      out.sort((a, b) => (b.added || 0) - (a.added || 0));
      break;
    default:
      break;
  }

  return out;
}

function paginate(list, page, per) {
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * per;
  return {
    items: list.slice(start, start + per),
    page: current,
    pages,
    total
  };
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
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

// ----------------------------------------------------------------- mark-up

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
    <p>${esc(config.siteName)} — ${esc(config.tagline)}.</p>
    <p class="muted">Maintained by ${esc(config.maintainer)} · <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a></p>
  </div>
</footer>
</body>
</html>`;
}

function bookCard(b) {
  const subjects = (b.subjects || []).slice(0, 2).map((s) => `<span class="tag">${esc(s)}</span>`).join("");
  return `
  <article class="card">
    <a class="card-link" href="/book/${encodeURIComponent(b.id)}">
      <div class="cover" style="--h:${(b.title || "").length % 6}">
        <span class="cover-title">${esc(b.title)}</span>
      </div>
      <div class="card-body">
        <h3>${esc(b.title)}</h3>
        <p class="author">${esc(b.author)}</p>
        <div class="tags">${subjects}</div>
      </div>
    </a>
  </article>`;
}

function searchBar({ q = "", language = "", sort = "title" } = {}) {
  const langs = config.languages
    .map((l) => `<option value="${esc(l)}"${l === language ? " selected" : ""}>${esc(l)}</option>`)
    .join("");
  const sorts = config.sortOptions
    .map((s) => `<option value="${esc(s.id)}"${s.id === sort ? " selected" : ""}>${esc(s.label)}</option>`)
    .join("");
  return `
  <form class="search" action="/browse" method="get" role="search">
    <input type="search" name="q" value="${esc(q)}" placeholder="Search title, author or subject…" aria-label="Search books">
    <select name="language" aria-label="Language"><option value="">All languages</option>${langs}</select>
    <select name="sort" aria-label="Sort by">${sorts}</select>
    <button type="submit">Search</button>
  </form>`;
}

function pager({ page, pages }, base) {
  if (pages <= 1) return "";
  const parts = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) {
      parts.push(
        i === page
          ? `<span class="pg on">${i}</span>`
          : `<a class="pg" href="${base}${i}">${i}</a>`
      );
    } else if (parts[parts.length - 1] !== `<span class="dots">…</span>`) {
      parts.push(`<span class="dots">…</span>`);
    }
  }
  return `<nav class="pagination" aria-label="Pages">${parts.join("")}</nav>`;
}

// ------------------------------------------------------------------- pages

function homePage() {
  const total = CATALOG.books.length;
  const featured = searchBooks({ sort: "recent" }).slice(0, 8);

  const body = `
  <section class="hero">
    <div class="wrap">
      <h1>${esc(config.siteName)}</h1>
      <p class="lede">${esc(config.tagline)} — ${total.toLocaleString("en-IN")} titles, searchable in one place.</p>
      ${searchBar()}
    </div>
  </section>
  <section class="wrap section">
    <div class="section-head">
      <h2>Recently added</h2>
      <a href="/browse" class="more">Browse all ${total.toLocaleString("en-IN")} →</a>
    </div>
    <div class="grid">${featured.map(bookCard).join("") || '<p class="empty">No books yet.</p>'}</div>
  </section>`;

  return layout({
    title: "Home",
    description: config.tagline,
    body,
    active: "home"
  });
}

function browsePage(query) {
  const q = (query.q || "").trim();
  const language = (query.language || "").trim();
  const sort = (query.sort || "title").trim();
  const page = parseInt(query.page, 10) || 1;

  const results = searchBooks({ q, language, sort });
  const paged = paginate(results, page, config.pageSize);

  const qs = new URLSearchParams();
  if (q) qs.set("q", q);
  if (language) qs.set("language", language);
  if (sort) qs.set("sort", sort);
  const base = `/browse?${qs.toString()}${qs.toString() ? "&" : ""}page=`;

  const body = `
  <section class="wrap section">
    <h1>Browse</h1>
    ${searchBar({ q, language, sort })}
    <p class="resultline"><strong>${paged.total.toLocaleString("en-IN")}</strong> book${paged.total === 1 ? "" : "s"}${q ? ` matching “${esc(q)}”` : ""}</p>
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
  const b = CATALOG.books.find((x) => String(x.id) === String(id));
  if (!b) return null;

  const related = CATALOG.books
    .filter((x) => x.id !== b.id && (x.subjects || []).some((s) => (b.subjects || []).includes(s)))
    .slice(0, 4);

  const meta = [
    b.year ? `<li><span>Published</span> ${esc(b.year)}</li>` : "",
    b.language ? `<li><span>Language</span> ${esc(b.language)}</li>` : "",
    b.publisher ? `<li><span>Publisher</span> ${esc(b.publisher)}</li>` : "",
    b.downloads ? `<li><span>Downloads</span> ${Number(b.downloads).toLocaleString("en-IN")}</li>` : ""
  ].join("");

  const links = [
    b.readUrl ? `<a class="btn primary" href="${esc(b.readUrl)}" rel="noopener">Read online</a>` : "",
    b.downloadUrl ? `<a class="btn" href="${esc(b.downloadUrl)}" rel="noopener">Download</a>` : ""
  ].join("");

  const body = `
  <section class="wrap section book">
    <p class="crumbs"><a href="/">Home</a> / <a href="/browse">Browse</a> / ${esc(b.title)}</p>
    <div class="book-grid">
      <div class="cover big"><span class="cover-title">${esc(b.title)}</span></div>
      <div>
        <h1>${esc(b.title)}</h1>
        <p class="author lg">${esc(b.author)}</p>
        <ul class="meta">${meta}</ul>
        <p class="summary">${esc(b.summary || b.description || "No description available.")}</p>
        <div class="tags">${(b.subjects || []).map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
        <div class="actions">${links}</div>
      </div>
    </div>
    ${related.length ? `<div class="section-head"><h2>Related</h2></div><div class="grid">${related.map(bookCard).join("")}</div>` : ""}
  </section>`;

  return layout({
    title: b.title,
    description: b.summary || `${b.title} by ${b.author}`,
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
    if (err) {
      send(res, 404, notFoundPage());
      return;
    }
    const ext = path.extname(file).toLowerCase();
    send(res, 200, data, MIME[ext] || "application/octet-stream", {
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
  });
}

// ------------------------------------------------------------------- router

function handle(req, res) {
  const parsed = url.parse(req.url, true);
  const pathname = decodeURIComponent(parsed.pathname);

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
  }

  // API
  if (pathname === "/api/catalog") {
    return sendJson(res, 200, {
      total: CATALOG.books.length,
      generated: CATALOG.generated,
      books: CATALOG.books
    });
  }

  if (pathname === "/api/stats") {
    const byLanguage = {};
    const bySubject = {};
    for (const b of CATALOG.books) {
      byLanguage[b.language || "Unknown"] = (byLanguage[b.language || "Unknown"] || 0) + 1;
      for (const s of b.subjects || []) bySubject[s] = (bySubject[s] || 0) + 1;
    }
    return sendJson(res, 200, {
      total: CATALOG.books.length,
      generated: CATALOG.generated,
      languages: byLanguage,
      topSubjects: Object.entries(bySubject)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([name, count]) => ({ name, count }))
    });
  }

  if (pathname.startsWith("/api/book/")) {
    const id = pathname.slice("/api/book/".length);
    const b = CATALOG.books.find((x) => String(x.id) === String(id));
    return b ? sendJson(res, 200, b) : sendJson(res, 404, { error: "Book not found" });
  }

  if (pathname === "/healthz") {
    return sendJson(res, 200, { status: "ok", books: CATALOG.books.length });
  }

  // Pages
  if (pathname === "/" || pathname === "") {
    return send(res, 200, homePage());
  }

  if (pathname === "/browse") {
    return send(res, 200, browsePage(parsed.query));
  }

  if (pathname.startsWith("/book/")) {
    const html = bookPage(pathname.slice("/book/".length));
    return html ? send(res, 200, html) : send(res, 404, notFoundPage());
  }

  // Static
  return serveStatic(pathname, res);
}

// --------------------------------------------------------------------- boot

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
