# GMTec — Mehran Sabzali portfolio

Single-page bilingual (FA / EN) portfolio with an interactive WebGL particle core, built from the Claude Design handoff in `design/`.

## Layout

| Path | What it is |
|---|---|
| `site/` | The website. Plain HTML/CSS/JS, no build step — upload the folder as-is to any static host. |
| `site/games.html` | Game Zone: 2048, Memory, Tic-Tac-Toe, Sky Flight; responsive and bilingual, no sign-in or backend. |
| `site/js/projects-data.js` | All 9 curated projects (FA + EN). Edit project content here. |
| `site/js/main.js` | Project cards and details sheet, language switch, search palette (Ctrl/⌘ + K), architecture map, mobile menu. |
| `site/js/visuals.js` | Line-art SVG illustration for every project (one motif each) and coloured through CSS. |
| `site/js/core3d.js` | WebGL particle scenes for Security, Data and IoT. Scroll transitions into a galaxy, a wave grid and the GM emblem. Rendering yields to the filament scene when visible. |
| `site/js/hero.js` | Bilingual focus selection, animation pause/resume, name lens and pointer interactions. |
| `site/js/knot.js` | Canvas projection of a trefoil with moving filaments. Drag to rotate or tap to pulse. Also used when WebGL is unavailable. |
| `site/css/studio.css` | Responsive hero layout and interaction styles. |
| `site/vendor/three.min.js` | three.js r149, self-hosted. |
| `site/assets/` | Logo, portrait and self-hosted fonts (Vazirmatn for text, Readex Pro for headings, Syne for the name, IBM Plex Mono). |
| `dist/portfolio-fa-standalone.html` | Everything above inlined into one file — works offline or from any host. |
| `design/claude-design/` | The original Claude Design bundle (prototypes, screenshots, source export), kept for reference. |
| `design/chats/` | The design conversation where every decision was made. |

## Build the standalone file

```sh
npm run build   # dist/portfolio-fa-standalone.html
npm run serve   # optional: preview site/ at http://localhost:8080 (needs http-server)
```

To host the single-file version, rename `dist/portfolio-fa-standalone.html` to `index.html` and upload it.

## Build optimized hosted output

```sh
npm ci
npm test
npm run build:hosted  # _site/
```

The hosted HTML includes syntax-aware minified CSS and essential JavaScript,
so the UI does not depend on separately downloaded styles or game logic.
Content-hashed bundles remain published for earlier cached pages and the
already-minified full WebGL scene loads on demand. The readable
source, offline export, translations, artwork and game behavior are unchanged.
The 68px drawer avatar uses lossless, resolution-matched 1x/2x derivatives;
higher density screens and the full-size About portrait keep the original.
Regenerate the derivatives with `python scripts/build-avatar.py` (Pillow)
whenever the source portrait changes.

## Behaviour notes

- Header icons: round, Telegram-style buttons with an ink ripple and a small reaction per icon (the paper plane takes off, the search lens wiggles, the language coin flips).
- Menu: on phones the menu button sits at the start edge and the drawer slides in from it (right in Persian, left in English); swipe it back to close. It opens like Telegram's drawer: a profile cover (portrait, name, role, handle), icon rows with counters, the current section highlighted, search and an FA / EN switch, then contact buttons. The menu icon morphs into a back arrow, the row icons draw themselves in and the text rises in word by word.
- Language: `EN` / `FA` in the header switches text and page direction (RTL ↔ LTR). The choice is remembered; `?lang=en` forces English.
- Projects: a featured showcase (bento grid on desktop, swipe carousel on mobile) sits above an overview of every project as cards: illustration, title, short summary and a **Details** button (three columns on desktop, two on tablets, compact horizontal cards on phones). Full details open only on demand: on desktop a fixed-height centred panel with a reading-progress line, the title in its bar once you scroll, and two columns (context, challenges and a numbered approach beside a sticky column with role, outcome, stack and repository); on phones a bottom sheet (drag down to close). Previous / next pages through the current filter; each project has its own link (`#project-<id>`) and the browser Back button closes the sheet.
- Keyboard: Ctrl/⌘ + K opens search (↑ ↓ to move, Enter to open, Esc to close); in the project sheet ← → page through projects and Esc closes it.
- Motion respects `prefers-reduced-motion`; the 3D scene lowers its quality automatically on slow devices.

## GitHub Pages

`.github/workflows/pages.yml` publishes optimized `_site/` (plus the single-file build at `/standalone.html`) on every push to `main`.
One-time setup in the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Pages on a private repository needs a paid GitHub plan; on the free plan, make the repository public first.

## Public domain

The public site is https://gmtec.ir/. The Cloudflare Worker `gmtec-portfolio` serves the GitHub Pages project at https://mehransa96.github.io/MehranSa96Portfolio/ and redirects www to the apex over HTTPS. The proxy source is `deploy/portfolio.mjs`; it has no storage or AI bindings. Portfolio and games are served from the same static origin. Keep the GitHub Pages origin accessible at its project URL. Configuring that origin to redirect to the public domain would break this setup.

Game Zone is dependency-free at runtime. The final UI includes a compact responsive play area, focus mode, single-move undo in 2048, card flip/pair progress, three computer opponent levels, and a Flight HUD with pause/resume. It respects reduced-motion preferences and retains existing local score keys. Direct links support `games.html?game=bird&lang=fa` (or merge, memory, ttt).

### Curated project content
The featured and indexed lists share the same nine bilingual case studies. Badges distinguish released products, documented private prototypes, and working pilots; links point only to public repositories, release evidence, or the live Game Zone. The architecture diagrams use illustrative, non-proprietary examples. Separate project variants are consolidated; company/customer materials and non-verifiable usage claims are omitted.
