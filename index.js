/**
 * OpenShelf worker runtime.
 *
 * Serves the static files in ./public, but four data files are dynamic:
 *   settings.json · books.json · stats.json · earnings.json
 *
 * If a copy of one of those files has been published through the admin
 * dashboard it lives in KV and is served instead of the bundled version.
 * Publishing is a single POST to /api/publish/<file> with the publish key.
 */

const DATA_FILES = ["settings.json", "books.json", "stats.json", "earnings.json"];

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type,x-publish-key",
  "access-control-allow-methods": "GET,POST,OPTIONS",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function kvKey(file) {
  return "data:" + file;
}

/** timing-safe-ish string compare (constant work regardless of length) */
function safeEqual(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) {
    diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/+/, "");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: JSON_HEADERS });
    }

    /* ---------------- public-domain book HTML relay ----------------
       A same-origin route for the reader only. It fetches Gutenberg's
       illustrated HTML without KV; advertising/settings routes are untouched. */
    if (request.method === "GET" && path.startsWith("book-source/")) {
      const id = path.slice("book-source/".length);
      if (!/^\d{1,8}$/.test(id)) {
        return json({ ok: false, error: "invalid book id" }, 400);
      }
      const sources = [
        `https://www.gutenberg.org/cache/epub/${id}/pg${id}-images.html`,
        `https://www.gutenberg.org/cache/epub/${id}/pg${id}.html`,
        `https://www.gutenberg.org/files/${id}/${id}-h/${id}-h.htm`,
      ];
      for (const source of sources) {
        try {
          const upstream = await fetch(source, {
            headers: { "User-Agent": "OpenShelfReader/1.0 (public-domain HTML fetch)" },
            cf: { cacheTtl: 86400, cacheEverything: true },
          });
          if (!upstream.ok) continue;
          const html = await upstream.text();
          if (html.length < 500 || !/<html|<body/i.test(html)) continue;
          // Resolve relative illustration paths against the exact Gutenberg file.
          const resolvedHtml = html.replace(/\bsrc=(['\"])([^'\"]+)\1/gi, (match, quote, value) => {
            if (/^(?:https?:|data:|blob:)/i.test(value)) return match;
            try { return `src=${quote}${new URL(value, source).href}${quote}`; }
            catch (_) { return match; }
          });
          return new Response(resolvedHtml, {
            status: 200,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": "public, max-age=3600",
              "x-content-source": "project-gutenberg",
              "x-content-type-options": "nosniff",
            },
          });
        } catch (_) {
          // Try the next known Gutenberg HTML filename; no effect on site or ads.
        }
      }
      return json({ ok: false, error: "illustrated HTML is not available for this book" }, 404);
    }

    /* ---------------- original-story metadata and content ----------------
       Originals are published separately from books.json so the daily story
       feed does not inflate every public-domain catalogue response. */
    if (path === "originals.json" && request.method === "GET") {
      if (env.OSDATA) {
        const saved = await env.OSDATA.get("data:originals.json");
        if (saved) return new Response(saved, { headers: JSON_HEADERS });
      }
      return env.ASSETS.fetch(request);
    }
    if (request.method === "GET" && path.startsWith("original-content/")) {
      const id = path.slice("original-content/".length);
      if (!/^os-daily-\d{8}-\d{2}$/.test(id)) return json({ ok: false, error: "invalid story id" }, 400);
      const story = env.OSDATA ? await env.OSDATA.get("original:content:" + id) : null;
      if (!story) return json({ ok: false, error: "story not found" }, 404);
      return new Response(story, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
    }
    if (request.method === "GET" && path.startsWith("original-cover/")) {
      const id = path.slice("original-cover/".length).replace(/\.svg$/, "");
      if (!/^os-daily-\d{8}-\d{2}$/.test(id)) return json({ ok: false, error: "invalid story id" }, 400);
      const cover = env.OSDATA ? await env.OSDATA.get("original:cover:" + id) : null;
      if (!cover) return json({ ok: false, error: "cover not found" }, 404);
      return new Response(cover, { headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
    }

    if (request.method === "POST" && path === "api/publish/original-content") {
      if (!env.PUBLISH_KEY) return json({ ok: false, error: "publish key not configured on the server" }, 500);
      if (!safeEqual(request.headers.get("x-publish-key"), env.PUBLISH_KEY)) return json({ ok: false, error: "wrong publish key" }, 401);
      if (!env.OSDATA) return json({ ok: false, error: "KV binding is required for original stories" }, 503);
      let body;
      try { body = await request.json(); } catch (_) { return json({ ok: false, error: "body is not valid JSON" }, 400); }
      if (!body || !Array.isArray(body.books) || body.books.length < 1 || body.books.length > 4) return json({ ok: false, error: "send 1–4 books per batch" }, 400);
      const newMeta = [];
      for (const item of body.books) {
        const id = String(item && item.id || "");
        const title = String(item && item.title || "").trim();
        const author = String(item && item.author || "OpenShelf Story Studio").trim();
        const summary = String(item && item.summary || "").trim();
        const html = String(item && item.html || "");
        const cover = String(item && item.coverSvg || "");
        if (!/^os-daily-\d{8}-\d{2}$/.test(id) || !title || title.length > 180 || html.length < 500 || html.length > 100000 || cover.length < 300 || cover.length > 40000 || !/<svg[\s>]/i.test(cover)) return json({ ok: false, error: "invalid original book payload" }, 400);
        if (/<script\b|<iframe\b|<form\b|\son\w+\s*=|(?:src|href)\s*=\s*["']https?:/i.test(html) || /<script\b|on\w+\s*=|(?:href|src)\s*=\s*["']https?:/i.test(cover)) return json({ ok: false, error: "unsafe markup rejected" }, 400);
        await env.OSDATA.put("original:content:" + id, html);
        await env.OSDATA.put("original:cover:" + id, cover);
        newMeta.push({ i: id, t: title, a: author, s: summary.slice(0, 500), g: Array.isArray(item.genres) ? item.genres.slice(0, 4).map(x => String(x).slice(0, 44)) : ["Original Fiction"], d: 0, c: "/original-cover/" + id + ".svg", r: "/original-content/" + id, e: "", y: null });
      }
      let prior = [];
      const savedList = await env.OSDATA.get("data:originals.json");
      if (savedList) { try { const parsed = JSON.parse(savedList); prior = Array.isArray(parsed.b) ? parsed.b : []; } catch (_) {} }
      else {
        try { const asset = await env.ASSETS.fetch(new Request(new URL("/originals.json", url.origin).href, { method: "GET" })); const parsed = await asset.json(); prior = Array.isArray(parsed.b) ? parsed.b : []; } catch (_) {}
      }
      const map = new Map(prior.map(x => [String(x.i), x]));
      for (const item of newMeta) map.set(item.i, item);
      const all = Array.from(map.values());
      const gc = {};
      for (const item of all) for (const g of (item.g || [])) gc[g] = (gc[g] || 0) + 1;
      const payload = JSON.stringify({ total: all.length, b: all, g: Object.entries(gc).sort((a,b) => b[1]-a[1]).slice(0,40) });
      await env.OSDATA.put("data:originals.json", payload);
      return json({ ok: true, added: newMeta.length, total: all.length });
    }

    /* ---------------- health ---------------- */
    if (path === "api/health") {
      return json({
        ok: true,
        kv: !!env.OSDATA,
        keyConfigured: !!env.PUBLISH_KEY,
        files: DATA_FILES,
      });
    }

    /* ---------------- publish (write) ---------------- */
    if (path.startsWith("api/publish/")) {
      if (request.method !== "POST") {
        return json({ ok: false, error: "POST only" }, 405);
      }
      const file = path.slice("api/publish/".length);
      if (!DATA_FILES.includes(file)) {
        return json({ ok: false, error: "unknown file" }, 400);
      }
      if (!env.PUBLISH_KEY) {
        return json({ ok: false, error: "publish key not configured on the server" }, 500);
      }
      const key = request.headers.get("x-publish-key") || "";
      if (!safeEqual(key, env.PUBLISH_KEY)) {
        return json({ ok: false, error: "wrong publish key" }, 401);
      }

      let body;
      try {
        body = await request.json();
      } catch (e) {
        return json({ ok: false, error: "body is not valid JSON" }, 400);
      }
      if (!body || typeof body !== "object") {
        return json({ ok: false, error: "body must be an object" }, 400);
      }

      const text = JSON.stringify(body);
      if (text.length > 20 * 1024 * 1024) {
        return json({ ok: false, error: "too large" }, 413);
      }

      await env.OSDATA.put(kvKey(file), text);
      return json({ ok: true, file, bytes: text.length, savedAt: new Date().toISOString() });
    }

    /* ---------------- read published data files ---------------- */
    if (DATA_FILES.includes(path) && request.method === "GET") {
      if (env.OSDATA) {
        const saved = await env.OSDATA.get(kvKey(path));
        if (saved) {
          return new Response(saved, { headers: JSON_HEADERS });
        }
      }
      const asset = await env.ASSETS.fetch(request);
      return new Response(asset.body, {
        status: asset.status,
        headers: { ...JSON_HEADERS, "x-source": "bundled" },
      });
    }

    /* ---------------- everything else: static ---------------- */
    return env.ASSETS.fetch(request);
  },
};
