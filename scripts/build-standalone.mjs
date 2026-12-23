// Builds a single-file page: <siteDir>/index.html with every stylesheet, script, font and image
// inlined, so it runs from one file (upload to any host or open locally).
// CLI: `node scripts/build-standalone.mjs` builds site/ -> dist/portfolio-fa-standalone.html.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

const dataUri = (file) => {
  const mime = MIME[extname(file)];
  if (!mime) throw new Error(`No MIME type for ${file}`);
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`;
};

const isLocal = (ref) => !/^(?:[a-z]+:)?\/\//i.test(ref) && !ref.startsWith('data:') && !ref.startsWith('#') && !ref.startsWith('%23');

const inlineCss = (cssFile) => {
  const css = readFileSync(cssFile, 'utf8');
  return css.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, ref) =>
    isLocal(ref) ? `url('${dataUri(resolve(dirname(cssFile), ref))}')` : m);
};

const safeScript = (js) => js.replace(/<\/script/gi, '<\\/script');

export function buildStandalone(siteDir, outFile) {
  let html = readFileSync(join(siteDir, 'index.html'), 'utf8');

  // Hosted-only navigation must not point at files absent in the single-file export.
  html = html.replace(/^[ \t]*<a\b[^>]*\bdata-hosted-only(?=\s|=|>)[^>]*>[\s\S]*?<\/a>[ \t]*\r?\n/gm, '');
  html = html.replace(/^[ \t]*<script\b[^>]*\bdata-hosted-only(?=\s|=|>)[^>]*>[\s\S]*?<\/script>[ \t]*\r?\n/gm, '');

  // Offline builds embed both dependencies. The hosted page loads them on demand.
  html = html.replace('<!-- webgl-bundle -->', '<script src="vendor/three.min.js"></script><script src="js/core3d.js"></script>');

  // Font preloads are pointless once fonts are embedded.
  html = html.replace(/\s*<link rel="preload"[^>]*as="font"[^>]*>/g, '');

  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
    isLocal(href) ? `<style>\n${inlineCss(join(siteDir, href))}</style>` : m);

  html = html.replace(/<script src="([^"]+)"(?: defer)?><\/script>/g, (m, src) =>
    isLocal(src) ? `<script>\n${safeScript(readFileSync(join(siteDir, src.split('?')[0]), 'utf8'))}\n</script>` : m);

  html = html.replace(/(<(?:img|link)\b[^>]*?\b(?:src|href)=")([^"]+\.(?:png|webp|svg))"/g, (m, pre, ref) =>
    isLocal(ref) ? `${pre}${dataUri(join(siteDir, ref))}"` : m);

  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  const leftovers = [...markup.matchAll(/\b(?:src|href)="(?!https?:|mailto:|tel:|data:|#)([^"]+)"/g)].map((x) => x[1]);
  if (leftovers.length) throw new Error(`Unresolved local references: ${leftovers.join(', ')}`);

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, html);
  console.log(`Wrote ${outFile} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildStandalone(join(ROOT, 'site'), join(ROOT, 'dist', 'portfolio-fa-standalone.html'));
}
