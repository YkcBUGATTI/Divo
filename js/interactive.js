/* ==========================================================================
   Bugatti Divo · Full-Bleed Stage Tabs, Aero Focus Pins, Sketches & Ledger
   ========================================================================== */
(function () {
  'use strict';

  /* 1. Multi-Layer 100vw Cinema Stages (#architecture & #aero) */
  var stages = Array.prototype.slice.call(document.querySelectorAll('.cinema-stage[data-stage]'));
  stages.forEach(function (stage) {
    var tabs = Array.prototype.slice.call(stage.querySelectorAll('.stage-tab[data-target]'));
    var layers = Array.prototype.slice.call(stage.querySelectorAll('.cinema-stage__layer[data-layer]'));
    var pins = Array.prototype.slice.call(stage.querySelectorAll('.aero-pin[data-target]'));
    var titleEl = stage.querySelector('[data-stage-title]');
    var copyEl = stage.querySelector('[data-stage-copy]');

    function activate(targetKey, srcBtn) {
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-target') === targetKey;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on && !srcBtn) srcBtn = t;
      });
      pins.forEach(function (p) {
        p.classList.toggle('is-active', p.getAttribute('data-target') === targetKey);
      });
      layers.forEach(function (l) {
        l.classList.toggle('is-active', l.getAttribute('data-layer') === targetKey);
      });
      if (srcBtn) {
        var nextTitle = srcBtn.getAttribute('data-title');
        var nextCopy = srcBtn.getAttribute('data-copy');
        if (titleEl && nextTitle) titleEl.textContent = nextTitle;
        if (copyEl && nextCopy) copyEl.textContent = nextCopy;
      }
    }

    tabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        activate(btn.getAttribute('data-target'), btn);
      });
    });

    pins.forEach(function (pin) {
      var key = pin.getAttribute('data-target');
      pin.addEventListener('click', function () { activate(key, null); });
      pin.addEventListener('mouseenter', function () { activate(key, null); });
    });
  });

  /* 2. Frameless Sketch Gallery (#sketchStage) */
  var sketchStage = document.getElementById('sketchStage');
  if (sketchStage) {
    var sketchTabs = Array.prototype.slice.call(sketchStage.querySelectorAll('.sketch-tab'));
    var sketchWrap = document.getElementById('sketchCanvasWrap');
    var sketchImg = document.getElementById('sketchImg');
    var sketchTitle = document.getElementById('sketchTitle');
    var sketchDesc = document.getElementById('sketchDesc');

    sketchTabs.forEach(function (btn) {
      btn.addEventListener('click', function () {
        sketchTabs.forEach(function (b) {
          b.classList.remove('is-active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');

        var src = btn.getAttribute('data-src');
        var alt = btn.getAttribute('data-alt') || '';
        var title = btn.getAttribute('data-title') || '';
        var desc = btn.getAttribute('data-desc') || '';
        var mode = btn.getAttribute('data-mode') || 'multiply';

        if (sketchImg && src) {
          sketchImg.src = src;
          sketchImg.alt = alt;
        }
        if (sketchWrap) {
          sketchWrap.classList.toggle('is-multiply', mode === 'multiply');
          sketchWrap.classList.toggle('is-framed', mode !== 'multiply');
          sketchWrap.setAttribute('data-lightbox-src', src || '');
          sketchWrap.setAttribute('data-lightbox-alt', alt);
          sketchWrap.setAttribute('data-lightbox-cap', title + ' — ' + desc);
        }
        if (sketchTitle) sketchTitle.textContent = title;
        if (sketchDesc) sketchDesc.textContent = desc;
      });
    });
  }

  /* 3. Lineage Hairline Columns Hover/Click Highlight */
  var lineageCols = Array.prototype.slice.call(document.querySelectorAll('.lineage-col'));
  lineageCols.forEach(function (col) {
    col.addEventListener('click', function () {
      lineageCols.forEach(function (c) { c.classList.remove('is-active'); });
      col.classList.add('is-active');
    });
  });

  /* 4. Specifications Drive Modes Row */
  var modeRowBtns = Array.prototype.slice.call(document.querySelectorAll('.mode-row-btn'));
  modeRowBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      modeRowBtns.forEach(function (b) { b.classList.remove('is-active'); });
      btn.classList.add('is-active');
    });
  });

  /* 5. Specifications Category Filter Ledger */
  var specTabs = Array.prototype.slice.call(document.querySelectorAll('.spec-tab[data-cat]'));
  var specItems = Array.prototype.slice.call(document.querySelectorAll('.ledger-item[data-cat]'));
  specTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var cat = btn.getAttribute('data-cat');
      specTabs.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      specItems.forEach(function (item) {
        var show = cat === 'all' || item.getAttribute('data-cat') === cat;
        if (show) item.removeAttribute('hidden');
        else item.setAttribute('hidden', '');
      });
    });
  });
})();
