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

## 2026-12-26: public CDN cache normalization and versioned assets

Baseline served the same static HTML under separate edge-cache keys for each
locale/game URL. Verified decoded GitHub Pages bodies at /, /index.html and the
FA/EN variants (all same SHA-256 prefix f8742281347a660f); games HTML at /games.html
and FA/bird and EN/ttt variants likewise identical (02d0dd2239cedb86). Browser
locale/game choice remains client-side, and original visitor URL never changes.

* Normalize only GET /, /index.html and /games.html with validated unique
  lang/game parameters. Canonicalize to /index.html or /games.html internally.
  Preserve the existing 60-second HTML freshness window.
* Cache content-addressed JS/CSS/fonts explicitly at the receiving Cloudflare
  data center for up to one year, without extending mutable-file freshness.
  On cache errors, use the existing GitHub Pages origin. This is a local
  edge cache, not a claim that Cache API entries replicate across the world.
* Exclude auth/cookie, conditional, range, reload, unknown or duplicate query,
  non-200, private/no-store/no-cache responses and unexpected Vary/MIME.
  No DNS, TLS, firewall, paid plan or other subdomain changes.

Regression scenario: 29 equivalent public navigation URLs in one 60-second
window previously needed 29 separate Worker-origin subrequests on an empty
edge cache; now 2 (93.1% reduction for that simulated request mix). Three
independent simulated edge locations: 87 vs 6 subrequests. This is a workload
test, not latency or real-world hit-rate data. Versioned asset second request
at a warm data center requires no Worker-origin subrequest.

Live baseline from one external test environment reached a Cloudflare EWR
edge, both pages HTTP 200 and cache MISS/HIT. Network/proxy TLS establishment
was the dominant part of measured elapsed time; the user’s ISP/VPN path is
not controlled by the site. HTTP/2, HTTP/3, TLS 1.3, IPv6 and Brotli already
enabled. No direct live test from Iranian ISP or a range of VPN exit locations
was available. Smart Tiered Cache is zone-wide and does not accelerate the
Workers Cache API; left untouched because the zone also hosts another
proxied subdomain. See https://developers.cloudflare.com/workers/runtime-apis/cache/
and https://developers.cloudflare.com/cache/how-to/tiered-cache/.

## 2026-12-26: resilient first display on lossy/high-latency VPN links

User reported blank or incomplete pages even after CDN caching was improved.
Reproduced an important failure mode in Chromium by allowing each HTML document
but aborting every separate stylesheet, script, font and image request. Old
hosted page had no dark CSS background, zero generated project cards and zero
game tiles. Updated page kept the dark design, rendered all 19 projects, created
16 game tiles, and supported menu navigation, Memory and Sky Flight flight start.
The test deliberately does not claim to reproduce the user's actual VPN route.

Hosted HTML now includes the complete minified CSS and essential JavaScript.
The bootstrap runs once at DOMContentLoaded, with source order preserved.
Fonts use existing swap/fallback; Three.js still loads on demand, including the
existing graceful canvas fallback when that optional resource fails. Old hashed
CSS/JS remain published; offline build/source remain unchanged. Early font
preloads from the old external-bundle design were removed so the streamed
HTML and app initialization do not have competing downloads.
The first page body is larger (portfolio gzip ~72 KB rather than ~11 KB) but
the combined initial transfer is slightly smaller, and two essential network
requests are eliminated. On revisits after HTML freshness expires, a full
uncached HTML response is larger; normal conditional revalidation still works.
This trade-off prioritizes successful first display on unreliable tunnels.

Local validation: 26 automated tests; original desktop/mobile browser checks,
3D renderer, bilingual display, full font metrics, responsive portraits and
the new deliberate network failure scenario. Locale-rotation tests now await
the actual language transition callback before checking the same expected label.

Final controlled cold-cache profile (400ms latency, 60,000 bytes/s download,
4x CPU throttling, 390x844 mobile DPR2, gzip, three alternating samples):

| Page | First paint | Full load | DOMContentLoaded | Initial bytes | Requests |
|---|---:|---:|---:|---:|---:|
| Portfolio | 2636 → 900ms | 5320 → 4626ms | 3300 → 3585ms | 236233 → 235383 | 12 → 10 |
| Games | 1560 → 604ms | 2723 → 2148ms | 1568 → 872ms | 89275 → 88805 | 7 → 5 |

The priority is first visible content and resilience to failed subrequests;
portfolio DOMContentLoaded was modestly later despite faster first paint and
full load. Internal candidate with old font preloads had substantially slower
initialization; the final no-preload variant improved all three medians in the
separate comparison. These lab results are not a guarantee on every VPN.
