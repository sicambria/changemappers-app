# Vendor provenance

Same-origin vendored bundles loaded by the static tools under `public/tools/`. Record updated 2026-10-29.

| File | Version | SHA-256 | Source |
|---|---|---|---|
| `tailwind.min.js` | 3.4.17 | `176e894661aa9cdc9a5cba6c720044cbbf7b8bd80d1c9a142a7c24b1b6c50d15` | Tailwind CSS standalone browser (Play CDN) build |
| `chart.umd.min.js` | 4.5.1 | `48444a82d4edcb5bec0f1965faacdde18d9c17db3063d042abada2f705c9f54a` | Chart.js UMD build (version and license in file header) |

## Tailwind notes

- The bundle has no version header. The version `3.4.17` is determined from the file content: it embeds the module constant `"3.4.17"` that Tailwind's own `version` module exports. It was not taken from external metadata.
- The original download URL and date are NOT recorded anywhere in the repository history we could verify, so the exact source URL is unknown. Treat the source as "Tailwind Play CDN browser build, v3.4.17" and verify by re-downloading and comparing the hash if the exact origin matters.
- `docs/design/_codebase/public/tools/vendor/tailwind.min.js` is a byte-identical design-snapshot copy.
- To update: replace the file, recompute `sha256sum`, update this table, and update the `.secrets.baseline` entry.
