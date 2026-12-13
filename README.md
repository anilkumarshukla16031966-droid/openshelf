# 📚 OpenShelf

A fast, dependency-free catalogue of open-access books. Built with Node.js's built-in `http` module — **no Express, no build step, no database.**

> ⚠️ **Note:** is repo ka `data/catalog.json` ek **sample catalogue** (147 books) hai. Apna asli catalogue use karne ke liye `data/catalog.json` ko apni file se replace kar dena — format neeche diya hai.

---

## What's inside

| Path | Kya hai |
|---|---|
| `server.js` | Poora HTTP server — routing, API, server-side HTML rendering |
| `config.js` | Site name, port, page size, languages, sort options |
| `package.json` | Scripts + metadata (koi dependency nahi) |
| `render.yaml` | Render par one-click deploy blueprint |
| `Dockerfile` | Container deploy (Fly.io, Railway, Cloud Run, k8s…) |
| `Procfile` | Heroku / Render classic |
| `data/catalog.json` | Book catalogue (sample — replace karo) |
| `public/style.css` | Book-themed stylesheet, koi external font nahi |
| `public/favicon.svg` | Site icon |
| `scripts/validate-catalog.js` | `npm run validate` — catalog.json check karta hai |
| `scripts/stats.js` | `npm run stats` — languages / subjects ka summary |

---

## Local par chalana

```bash
node server.js
# ya
npm start
```

Phir kholo 👉 `http://localhost:3000`

Zaroorat: **Node.js 18 ya usse upar.**

---

## Routes

| Route | Kya deta hai |
|---|---|
| `/` | Home — hero, search, recently added |
| `/browse?q=&language=&sort=&page=` | Search + filters + pagination |
| `/book/:id` | Ek book ka detail page |
| `/api/catalog` | Poora catalogue JSON me |
| `/api/book/:id` | Ek book JSON me |
| `/api/stats` | Totals, languages, top subjects |
| `/healthz` | Health check (Render isi se check karta hai) |

---

## `catalog.json` ka format

```json
{
  "generated": "2026-12-13",
  "books": [
    {
      "id": "bk-0001",
      "title": "Pride and Prejudice",
      "author": "Jane Austen",
      "year": 1813,
      "language": "English",
      "publisher": "Project Gutenberg",
      "subjects": ["Fiction", "Romance"],
      "summary": "Ek chhoti si description…",
      "readUrl": "https://www.gutenberg.org/ebooks/1342",
      "downloadUrl": "https://www.gutenberg.org/ebooks/1342",
      "downloads": 51234,
      "added": 20240101
    }
  ]
}
```

**Zaroori fields:** `id` (unique), `title`, `author`.
Baaki optional hain — missing ho to page phir bhi chalega.

Apna data daalne ke baad check karo:

```bash
npm run validate
```

---

## Deploy — Render par (free, 8-10 click)

1. Code GitHub repo par push karo (root par `server.js`, `package.json`, `render.yaml`).
2. [render.com](https://render.com) → login with GitHub.
3. **New** → **Web Service** → apna repo select karo.
4. Settings apne aap bhar jayengi (`render.yaml` ki wajah se):
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
5. **Instance type:** Free select karo.
6. **Create Web Service** dabao.
7. 2-3 minute me URL mil jayega: `https://openshelf-xxxx.onrender.com`

> 💡 Free plan par 15 minute inactivity ke baad app so jaata hai — pehla request 30-50 second le sakta hai. Uske baad fast.

**Baaki platforms:** `Dockerfile` ready hai — Railway, Fly.io, Google Cloud Run, ya kisi bhi VPS (`docker build -t openshelf . && docker run -p 3000:3000 openshelf`).

---

## Environment variables

| Variable | Default | Kya karta hai |
|---|---|---|
| `PORT` | `3000` | Server port |
| `HOST` | `0.0.0.0` | Bind address |
| `SITE_NAME` | `OpenShelf` | Header/footer me naam |
| `TAGLINE` | … | Home page ki tagline |
| `PAGE_SIZE` | `24` | Browse page par kitni books |
| `CATALOG_PATH` | `./data/catalog.json` | Catalogue file ka path |

---

## License

MIT — jo karna hai karo. Books ke rights unke apne source ke hain (yahan sample links Project Gutenberg ke hain).
