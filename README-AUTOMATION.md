# Daily books automation for anilkumarshukla16031966-droid/openshelf

This package is specifically for the **Node.js/Render GitHub repository**, not the separate Cloudflare Worker project.

## What it does
- GitHub Actions runs daily at 08:30 IST (and has a manual Run workflow button).
- Adds three new original English illustrated short reads to the root `catalog.json`.
- Creates three original SVG covers and three-chapter HTML story pages in `public/covers/` and `public/stories/`.
- Commits the changed catalogue, story pages, and covers. If the Render service is connected to this repository with auto-deploy enabled, the old Render website redeploys from that commit.
- Removes numeric Gutenberg IDs not in `scripts/safe_gutenberg_ids.json`; this allowlist is the locally verified copyright-safe 1,153-ID catalogue, preventing the 115 previously removed IDs from being re-added.
- Does not call an external text/image API. Covers are vector illustrations, not photographs.

## Install once
1. Open this repository's **Code → Add file → Upload files** page.
2. Extract this ZIP on your device. Upload/merge the files while preserving their paths; do not upload the ZIP as a single file.
3. Commit the additions/updates to `main`. The workflow will appear under **Actions → Daily original OpenShelf books**.
4. Run the workflow once manually to test. Later runs are scheduled automatically.

No GitHub secret is required. Render deployment is conditional on that Render service being linked to this exact GitHub repository and auto-deploy being enabled.

## Expected paths
- `.github/workflows/daily-original-stories.yml`
- `scripts/generate_daily_originals.py`
- `scripts/safe_gutenberg_ids.json`
- `server.js`
- `catalog.json`
- `public/covers/` and `public/stories/` are created by the first workflow run.

The generator is idempotent for the same date: retrying a failed run replaces that day's three entries rather than duplicating them.
