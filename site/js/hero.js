// Interactive name, domain selector and motion controls.
(function () {
  'use strict';

  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (id) { return document.getElementById(id); };
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*/<>{}=+';
  var rand = function (n) { return Math.floor(Math.random() * n); };
  var lang = function () { return root.getAttribute('lang') === 'en' ? 'en' : 'fa'; };
  var core = function () { return window.__gmCore || null; };

  var DOMAINS = [
    { key: 'AI', fa: 'هوش مصنوعی و LLM', en: 'AI & LLM systems' },
    { key: 'SECURITY', fa: 'امنیت سایبری', en: 'Cyber security' },
    { key: 'DATA', fa: 'پایگاه داده و SQL Server', en: 'Databases & SQL Server' },
    { key: 'IOT', fa: 'IoT و فول‌استک', en: 'IoT & full-stack' }
  ];

  // ---------- Name: decode on load, ripple + re-scramble on hover ----------
  function initName() {
    var h = $('heroName');
    if (!h) return { play: function () {} };
    var text = h.textContent;
    h.textContent = '';
    var chars = text.split('').map(function (ch) {
      var s = document.createElement('span');
      s.className = ch === ' ' ? 'nm nm--sp' : 'nm';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = ch === ' ' ? ' ' : ch;
      s.dataset.ch = ch;
      h.appendChild(s);
      return s;
    });

    // Wireframe twin of the name, drawn over it: shown through a lens under the cursor
    // and as a scan band that crosses the name each time the sculpture rebuilds.
    var xray = document.createElement('span');
    xray.className = 'hero__name-x';
    xray.setAttribute('aria-hidden', 'true');
    var twins = chars.map(function (s) {
      var t = s.cloneNode(true);
      xray.appendChild(t);
      return t;
    });
    h.appendChild(xray);

    // Lock each letter's width so random glyphs never shift the line.
    var lock = function () {
      // Measure the real letters, even if a scramble is mid-flight.
      var shown = chars.map(function (s) { return s.textContent; });
      chars.forEach(function (s) { s.style.width = ''; s.textContent = s.dataset.ch === ' ' ? '\u00a0' : s.dataset.ch; });
      var ws = chars.map(function (s) { return s.getBoundingClientRect().width + 'px'; });
      chars.forEach(function (s, i) { s.style.width = ws[i]; twins[i].style.width = ws[i]; s.textContent = shown[i]; });
    };
    lock();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(lock);
    window.addEventListener('resize', function () { lock(); });

    function scramble(s, dur) {
      if (s.dataset.ch === ' ' || s._busy) return;
      s._busy = true;
      var end = performance.now() + dur;
      s.classList.add('is-scr');
      (function tick() {
        if (performance.now() >= end) { s.textContent = s.dataset.ch; s.classList.remove('is-scr'); s._busy = false; return; }
        s.textContent = GLYPHS[rand(GLYPHS.length)];
        setTimeout(tick, 45);
      })();
    }

    if (finePointer && !reduced) {
      // Read letter positions once per hover, then write at most once per frame (no layout thrash).
      var boxes = null, hr = null, px = 0, py = 0, queued = false;
      h.addEventListener('pointerenter', function () {
        boxes = chars.map(function (s) { var r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.width]; });
        hr = h.getBoundingClientRect();
        xray.classList.remove('is-sweep');
        xray.classList.add('is-lens');
      });
      h.addEventListener('pointermove', function (e) {
        px = e.clientX; py = e.clientY;
        if (queued) return;
        queued = true;
        requestAnimationFrame(function () {
          queued = false;
          if (!boxes) return;
          xray.style.setProperty('--lx', (px - hr.left).toFixed(1) + 'px');
          xray.style.setProperty('--ly', (py - hr.top).toFixed(1) + 'px');
          chars.forEach(function (s, i) {
            var d = Math.abs(px - boxes[i][0]) / (boxes[i][1] * 3.2), lift = Math.max(0, 1 - d);
            var y = (lift * lift * -0.12).toFixed(3) + 'em';
            s.style.setProperty('--lift', y); twins[i].style.setProperty('--lift', y);
            var wt = String(Math.round(lift * lift * 100));
            s.style.setProperty('--wt', wt); twins[i].style.setProperty('--wt', wt);
          });
        });
      });
      h.addEventListener('pointerleave', function () {
        boxes = null;
        xray.classList.remove('is-lens');
        chars.forEach(function (s, i) { s.style.setProperty('--lift', '0em'); s.style.setProperty('--glow', '0'); s.style.setProperty('--wt', '0'); twins[i].style.setProperty('--lift', '0em'); twins[i].style.setProperty('--wt', '0'); });
      });
    }

    function sweep() {
      if (reduced || root.classList.contains("paused") || xray.classList.contains('is-lens')) return;
      xray.classList.remove('is-sweep');
      void xray.offsetWidth;
      xray.classList.add('is-sweep');
    }
    xray.addEventListener('animationend', function () { xray.classList.remove('is-sweep'); });
    window.addEventListener('gm:focus', sweep);

    h.addEventListener("pointerenter", function () {
        if (reduced || root.classList.contains("paused")) return;
        chars.forEach(function (s, i) { setTimeout(function () { scramble(s, 380 + i * 55); }, 120 + i * 18); });
    });
  }

  // ---------- Rotating focus line, linked to the domain tokens and the core ----------
  function initRotator() {
    var box = $('heroRot');
    if (!box) return { start: function () {} };
    var idx = 0, timer = 0, HOLD_MS = 12000;
    var segs = document.querySelectorAll('[data-seg]');
    box.classList.add('is-js');

    function render(animate) {
      var d = DOMAINS[idx], l = lang();
      var old = box.querySelector('.rot__w.is-on[data-l="' + l + '"]');
      var w = document.createElement('span');
      w.className = 'rot__w';
      w.setAttribute('data-l', l);
      w.textContent = d[l];
      box.querySelectorAll('.rot__w:not([data-l="' + l + '"])').forEach(function (n) { n.remove(); });
      box.appendChild(w);
      // Animate the slot width to the new word.
      var nw = w.getBoundingClientRect().width;
      box.style.width = nw + 'px';
      requestAnimationFrame(function () { w.classList.add('is-on'); });
      if (old) {
        old.classList.remove('is-on');
        old.classList.add('is-out');
        setTimeout(function () { old.remove(); }, animate ? 600 : 0);
      }
      Array.prototype.forEach.call(segs, function (b) {
        var on = Number(b.getAttribute('data-seg')) === idx;
        b.classList.toggle('is-on', on);
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      // The particle sculpture rebuilds itself into the same domain.
      if (core() && core().shape) core().shape(idx, !animate || root.classList.contains('paused'));
      root.dataset.focus = idx;
      if (animate) window.dispatchEvent(new CustomEvent('gm:focus', { detail: idx }));
    }

    function next() { if (!document.hidden && window.scrollY < window.innerHeight * .5) { idx = (idx + 1) % DOMAINS.length; render(true); } }
    function start() {
      clearInterval(timer);
      if (reduced || root.classList.contains("paused")) return;
      timer = setInterval(next, HOLD_MS);
    }
    function pause() { clearInterval(timer); }

    Array.prototype.forEach.call(segs, function (b) {
      b.addEventListener('click', function () {
        var to = Number(b.getAttribute('data-seg'));
        if (to !== idx) { idx = to; render(true); }
        if (core() && !root.classList.contains('paused')) core().ping();
        start();
      });
    });

    window.addEventListener('gm:lang', function () { render(false); });
    var freeze = $('freeze');
    function updatePause(paused) {
      root.classList.toggle('paused', paused);
      freeze.setAttribute('aria-pressed', String(paused));
      freeze.setAttribute('aria-label', lang() === 'fa' ? (paused ? 'ادامه حرکت' : 'توقف حرکت') : (paused ? 'Play animation' : 'Pause animation'));
      freeze.firstChild.firstChild.setAttribute('d', paused ? 'M6 4L16 10L6 16Z' : 'M7 5v10M13 5v10');
      if (core()) core().setMotion(!paused);
      if (paused) pause(); else start();
    }
    freeze.onclick = function () { reduced = false; updatePause(!root.classList.contains('paused')); };
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', function (e) {
      reduced = e.matches;
      updatePause(reduced);
    });
    window.addEventListener('gm:lang', function () { updatePause(root.classList.contains('paused')); });
    updatePause(reduced);
    render(false);

  }


  // ---------- Cursor ring (desktop, native cursor kept) ----------
  function initCursor() {
    if (!finePointer || reduced) return;
    var ring = document.createElement('div');
    ring.className = 'cring';
    ring.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ring);
    var x = -100, y = -100, rx = -100, ry = -100, on = false, raf = 0;
    var HOT = 'a, button, [data-pj], .fcard, .xcard, .layer, input, [data-dom], .hero__anchor';
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX; y = e.clientY;
      if (!on) { on = true; rx = x; ry = y; ring.classList.add('is-on'); }
      var t = e.target && e.target.closest ? e.target.closest(HOT) : null;
      ring.classList.toggle('is-hot', !!t);
      ring.classList.toggle('is-core', !!(t && t.classList.contains('hero__anchor')));
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener('pointerleave', function () { on = false; ring.classList.remove('is-on'); });
    window.addEventListener('pointerdown', function () { ring.classList.add('is-down'); });
    window.addEventListener('pointerup', function () { ring.classList.remove('is-down'); });
    function loop() {
      rx += (x - rx) * 0.2; ry += (y - ry) * 0.2;
      ring.style.transform = 'translate3d(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px,0)';
      raf = (Math.abs(x - rx) + Math.abs(y - ry) > 0.2) ? requestAnimationFrame(loop) : 0;
    }
  }

  // ---------- Magnetic header buttons ----------
  function initMagnetic() {
    if (!finePointer || reduced) return;
    Array.prototype.forEach.call(document.querySelectorAll('.hbtn, .brand'), function (el) {
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / r.width, dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.style.transform = 'translate(' + (dx * 6).toFixed(1) + 'px,' + (dy * 5).toFixed(1) + 'px)';
      });
      el.addEventListener('pointerleave', function () { el.style.transform = ''; });
    });
  }

  function init() {
    initMagnetic();
    initName();
    initRotator();

    initCursor();

  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
