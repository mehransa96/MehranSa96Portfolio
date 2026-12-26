# Hosted performance ledger

## 2026-12-26: syntax-aware minification and responsive avatar
Baseline: 87de50f7d593af008d83cf87386b469d6e9d89d9. Candidate retains original
source, all game features, full Three.js scene and full fonts. Hosted-only output
uses pinned esbuild to minify CSS and JS; packed WebGL scene kept byte-identical
because re-minifying increased gzip size. Drawer selects a lossless 68px/136px
derivative at 1x/2x; full 484px portrait at higher density and in About.

Comparison: bundled baseline vs candidate, same Chromium executable, 390x844
mobile viewport, DPR 2, 120ms latency, 60,000 bytes/s download, 4x CPU throttling,
gzip and cold cache, three alternating samples per version.

| Page | Initial encoded body bytes | Median first paint | Median DOMContentLoaded | Median load |
|---|---:|---:|---:|---:|
| Portfolio (FA) | 256,786 → 236,233 (-8.0%) | 2248 → 2108ms | 3621 → 3339ms | 5026 → 4934ms |
| Games (FA) | 91,282 → 89,275 (-2.2%) | 912 → 916ms | 927 → 939ms | 1897 → 1876ms |

Transfer savings are deterministic. Small timing differences are not a
guarantee of faster wall-clock loading on every connection. Game timing was
within noise; the accepted gain is lower transfer size. Portfolio DCL moved
consistently under this slower network profile.

Rejected experiment: preloading the game locale font at low fetch priority
after the game script moved median DCL from 626 to 428ms, but worsened first
paint from 596 to 676ms in a 200,000 bytes/s profile. Removed to preserve
visual responsiveness. Scene re-minification increased gzip size and was
not adopted.

Local validation: 24 automated tests; responsive game browser suite at 320,
360, 768 and 1440 CSS px; focus rotator, game logic and animations, full font
metrics/fallback, WebGL renderer, portfolio filters/detail and bilingual
interface; separate drawer and About portrait checks at DPR 1/2/3.
