(function () {
  'use strict';
  var NA = window.NoelApp;
  function $(id) { return document.getElementById(id); }

  var canvas = $('scene');
  var params = new URLSearchParams(location.search);
  var themes = NA.THEMES;
  var current = themes.filter(function (t) { return t.id === params.get('theme'); })[0] || themes[0];

  var r = NA.createRenderer(canvas, current);
  if (!r) { $('fallback').hidden = false; return; }

  var audio = NA.createAudio ? NA.createAudio(params.get('bgm')) : null;
  var root = document.documentElement;
  var btnMorph = $('btn-morph');
  var btnSound = $('btn-sound');
  var earthTag = $('earth-tag');
  var swatchBox = $('swatches');
  var swatchBtns = [];

  // ---------- 地球星环动漫明信片（六张交替环绕：人像与约会美食穿插）----------
  var MEMORIES = [
    { src: './assets/anime-1.jpg', cap: 'Noël · I' },
    { src: './assets/anime-2.jpg', cap: 'Noël · II' },
    { src: './assets/anime-3.jpg', cap: 'Noël · III' },
    { src: './assets/anime-4.jpg', cap: 'Noël · IV' },
    { src: './assets/anime-5.jpg', cap: 'Noël · V' },
    { src: './assets/anime-6.jpg', cap: 'Noël · VI' }
  ];
  var cardEls = Array.from(document.querySelectorAll('.memory-card'));
  var modal = $('memory-modal');
  var modalImg = $('modal-img');
  var modalCap = $('modal-cap');
  var activeCard = -1;
  var hoveredCard = false;

  function syncPause() { r.setCardsPaused(hoveredCard || activeCard >= 0); }

  function openCard(i) {
    activeCard = ((i % MEMORIES.length) + MEMORIES.length) % MEMORIES.length;
    if (modalImg) modalImg.src = MEMORIES[activeCard].src;
    if (modalCap) modalCap.textContent = MEMORIES[activeCard].cap;
    if (modal) modal.hidden = false;
    syncPause();
    r.notifyInteract();
  }
  function closeCard() {
    activeCard = -1;
    if (modal) modal.hidden = true;
    syncPause();
  }

  cardEls.forEach(function (el, i) {
    el.addEventListener('pointerenter', function () { hoveredCard = true; syncPause(); });
    el.addEventListener('pointerleave', function () { hoveredCard = false; syncPause(); });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      openCard(i);
    });
  });

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeCard();
    });
  }
  if ($('modal-close')) $('modal-close').addEventListener('click', closeCard);
  if ($('modal-prev')) $('modal-prev').addEventListener('click', function () { openCard(activeCard - 1); });
  if ($('modal-switch')) $('modal-switch').addEventListener('click', function () { openCard(activeCard + 1); });

  r.setOverlayUpdater(function (cards) {
    var modalOpen = activeCard >= 0;
    for (var i = 0; i < cardEls.length; i++) {
      var el = cardEls[i], c = cards[i];
      if (!c || !c.visible || modalOpen) {
        el.style.opacity = '0';
        el.classList.remove('is-live');
        el.setAttribute('aria-hidden', 'true');
        el.tabIndex = -1;
        continue;
      }
      el.classList.add('is-live');
      el.removeAttribute('aria-hidden');
      el.tabIndex = 0;
      el.style.opacity = c.alpha.toFixed(3);
      el.style.zIndex = String(Math.max(1, Math.round(100 - c.depth * 4)));
      el.style.transform =
        'translate3d(' + c.x.toFixed(1) + 'px,' + c.y.toFixed(1) + 'px,0) ' +
        'translate(-50%,-50%) scale(' + c.scale.toFixed(3) + ') rotate(' + c.tiltDeg.toFixed(2) + 'deg)';
    }
  });

  // ---------- 音量（默认关闭） ----------
  function syncSound() {
    if (!btnSound || !audio) return;
    btnSound.setAttribute('aria-pressed', String(audio.isPlaying()));
  }
  function toggleSound() {
    if (!audio) return;
    audio.toggle();
    syncSound();
    r.notifyInteract();
  }
  if (btnSound) {
    btnSound.addEventListener('click', function () { toggleSound(); btnSound.blur(); });
  }
  syncSound();

  // ---------- 主题 ----------
  function setTheme(t, fromUser) {
    current = t;
    r.setTheme(t);
    root.style.setProperty('--accent', t.accent);
    root.style.setProperty('--accent-rgb', t.accentRgb);
    $('theme-name').textContent = t.en;
    swatchBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.theme === t.id)); });
    if (fromUser) {
      r.notifyInteract();
      try {
        var u = new URL(location.href);
        u.searchParams.set('theme', t.id);
        history.replaceState(null, '', u);
      } catch (e) { /* file:// 等场景忽略 */ }
    }
  }

  themes.forEach(function (t, i) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw';
    b.dataset.theme = t.id;
    b.style.setProperty('--c1', t.swatch[0]);
    b.style.setProperty('--c2', t.swatch[1]);
    b.title = t.en + ' (' + (i + 1) + ')';
    b.setAttribute('aria-label', t.en);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () { setTheme(t, true); b.blur(); });
    swatchBox.appendChild(b);
    swatchBtns.push(b);
  });
  setTheme(current, false);

  // ---------- 聚散与模式 ----------
  function clearEarthHover() {
    r.setEarthHover(false);
    canvas.classList.remove('hover-earth');
    if (earthTag) earthTag.classList.remove('show');
  }
  function toggle() {
    closeCard();
    clearEarthHover();
    r.toggleMorph();
  }
  var initMode = params.get('mode');
  if (initMode === 'earth' || initMode === 'love') { r.setMode('earth', params.get('instant') === '1'); }
  else if (params.get('morph') === '1' || initMode === 'solar') { r.setMode('solar', true); }
  btnMorph.addEventListener('click', function () { toggle(); btnMorph.blur(); });

  // ---------- 重置 / Hide ----------
  function reset() { r.resetCamera(); }
  function zen(on) { document.body.classList.toggle('is-zen', on); r.notifyInteract(); }
  $('btn-reset').addEventListener('click', function () { reset(); this.blur(); });
  $('btn-zen').addEventListener('click', function () { zen(true); this.blur(); });
  $('btn-unzen').addEventListener('click', function () { zen(false); this.blur(); });
  if (params.get('zen') === '1') zen(true);

  // ---------- 指针：拖拽旋转 / 双指缩放 / 点击地球彩蛋 / 点击聚散 ----------
  var pointers = new Map();
  var down = null;
  var pinchDist = 0;
  function pdist() {
    var p = Array.from(pointers.values());
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  canvas.addEventListener('pointerdown', function (e) {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      down = { t: performance.now(), travel: 0, pinch: false };
      r.setDragging(true);
      canvas.classList.add('dragging');
      clearEarthHover();
    } else if (pointers.size === 2) {
      if (down) down.pinch = true;
      pinchDist = pdist();
    }
    r.notifyInteract();
  });

  canvas.addEventListener('pointermove', function (e) {
    var prev = pointers.get(e.pointerId);
    if (!prev) {
      if (r.getMode() === 'solar' && r.hitTestEarth(e.clientX, e.clientY)) {
        var ep = r.getEarthScreenPos();
        r.setEarthHover(true);
        canvas.classList.add('hover-earth');
        if (earthTag && ep.visible) {
          earthTag.style.left = ep.x + 'px';
          earthTag.style.top = (ep.y - Math.max(18, ep.r + 10)) + 'px';
          earthTag.classList.add('show');
        }
      } else {
        clearEarthHover();
      }
      return;
    }
    var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    prev.x = e.clientX; prev.y = e.clientY;
    if (pointers.size === 1) {
      if (down) down.travel += Math.hypot(dx, dy);
      r.orbitBy(-dx * 0.0065, dy * 0.004);
    } else if (pointers.size === 2) {
      var d = pdist();
      if (pinchDist > 0 && d > 0) r.zoomBy(Math.log(pinchDist / d));
      pinchDist = d;
    }
  });

  canvas.addEventListener('pointerleave', clearEarthHover);

  function release(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      canvas.classList.remove('dragging');
      r.setDragging(false);
      if (down && e.type === 'pointerup' && !down.pinch && down.travel < 6 && performance.now() - down.t < 350) {
        if (r.getMode() === 'solar' && r.hitTestEarth(e.clientX, e.clientY)) {
          clearEarthHover();
          r.enterEarth();
        } else {
          toggle();
        }
      }
      down = null;
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener('wheel', function (e) {
    e.preventDefault();
    var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    r.zoomBy(dy * 0.0012);
  }, { passive: false });

  // ---------- 键盘 ----------
  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (activeCard >= 0) {
      if (e.key === 'Escape') { closeCard(); return; }
      if (e.key === 'ArrowRight') { openCard(activeCard + 1); return; }
      if (e.key === 'ArrowLeft') { openCard(activeCard - 1); return; }
    }
    var tag = e.target && e.target.tagName;
    if ((e.key === ' ' || e.key === 'Enter') && (tag === 'BUTTON' || tag === 'A')) return;
    var k = e.key.toLowerCase();
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (k === 'r') reset();
    else if (k === 'h') zen(!document.body.classList.contains('is-zen'));
    else if (k === 'm') toggleSound();
    else if (k >= '1' && k <= String(themes.length)) { setTheme(themes[+k - 1], true); }
    else return;
    r.notifyInteract();
  });

  NA.renderer = r;
  NA.audio = audio;
})();
