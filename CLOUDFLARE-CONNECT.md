# Cloudflare-only daily publishing setup for OpenShelf

This package is for the existing `openshelf.openbookhub.dev` Worker and the GitHub repository `anilkumarshukla16031966-droid/openshelf`. It does not use Render.

## Install the repository files first
Merge the contents of this ZIP into the GitHub repository root, preserving paths (`cf/worker/...`, `scripts/...`, `.github/workflows/...`). Do not upload this ZIP into Cloudflare's static-assets uploader.

The Worker project uses the same Worker name `openshelf`. Its `wrangler.toml` serves the included static site assets and runs the existing reader source relay. No KV namespace, secret, or API token is used for the daily stories: the GitHub Action writes the story HTML, SVG covers, and `originals.json` feed into `cf/worker/public/` and commits them.

## Then connect Cloudflare Builds
1. In Cloudflare, open Workers & Pages → `openshelf` → Settings → Builds → Git repository.
2. Connect the same GitHub repository and branch `main`.
3. Set the project/root directory to `cf/worker`.
4. If asked for commands, set build command `npm install` and deploy command `npm run deploy`.
5. Wait for the initial deployment and verify the `openshelf` Worker is active. Do not use the static-assets uploader, and do not promote or roll back older versions.

After this initial connection, each successful GitHub daily run commits changes under `cf/worker/public/`; Cloudflare Builds sees those changes and redeploys the same Worker. Existing `settings.json` is included unchanged; the daily sync modifies only `originals.json`, new story HTML, new covers, and sitemap entries.

## Package safety checks
- Site asset paths are flat inside `cf/worker/public/`.
- The daily action creates three original English illustrated short reads per date.
- This is a vector SVG cover illustration, not a photograph.
- No Render service is created or edited. No Cloudflare account settings, routes, custom domains, or secrets are changed by the package itself.
- No deployment has been made by preparing this ZIP.
