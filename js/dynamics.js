/* ==========================================================================
   Bugatti Divo · Borderless Lateral Dynamics Physics Engine & Dual Renderers
   Strict Physics Invariants:
     - Lift mode caps speed <= 50 km/h
     - Speed == 0 km/h forces Downforce = 0 kg and Lateral G = 0.00 G
     - Handling @ 380 km/h reaches exact 456 kg (+90 kg over Chiron) & 1.60 G
     - Airbrake engages only >= 60 km/h (wing 49 deg, longitudinal braking G)
     - IntersectionObserver suspends rAF outside viewport
   ========================================================================== */
(function () {
  'use strict';

  var sec = document.getElementById('dynamics');
  if (!sec) return;

  var aeroCanvas = document.getElementById('aeroCanvas');
  var gCanvas = document.getElementById('gMeterCanvas');
  var slider = document.getElementById('speedSlider');
  var sliderValEl = document.getElementById('speedValText');
  var statusEl = document.getElementById('labStageStatus');
  var badgeText = document.getElementById('labBadgeText');

  var dfEl = document.getElementById('telDownforce');
  var latEl = document.getElementById('telLatG');
  var deltaEl = document.getElementById('telDelta');
  var wingEl = document.getElementById('telWing');

  var modeBtns = Array.prototype.slice.call(sec.querySelectorAll('[data-mode]'));
  var compareBtn = document.getElementById('compareChironBtn');
  var airbrakeBtn = document.getElementById('airbrakeBtn');

  var prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var LBL = {
    brake: sec.getAttribute('data-lbl-brake') || 'AIRBRAKE · 49°',
    standby: sec.getAttribute('data-lbl-standby') || 'STANDBY (<60)',
    frontAxle: sec.getAttribute('data-lbl-front') || 'F 44%',
    rearAxle: sec.getAttribute('data-lbl-rear') || 'R 56%',
    latAxis: sec.getAttribute('data-lbl-lat') || 'LAT G',
    brkAxis: sec.getAttribute('data-lbl-brk') || 'BRK G',
    nardoGain: sec.getAttribute('data-lbl-nardo') || '-8.0<em>s</em>'
  };

  var MODES = {
    lift: { label: 'LIFT', maxV: 50, aero: 0.35, gMax: 0.35, wing: 0 },
    eb: { label: 'EB', maxV: 380, aero: 0.78, gMax: 1.32, wing: 6 },
    autobahn: { label: 'AUTOBAHN', maxV: 380, aero: 0.86, gMax: 1.42, wing: 3 },
    handling: { label: 'HANDLING', maxV: 380, aero: 1.00, gMax: 1.60, wing: 14 }
  };

  var state = {
    mode: 'handling',
    targetV: 260,
    curV: 260,
    curDf: 213,
    curLatG: 1.38,
    curLongG: 0,
    compareChiron: false,
    airbrake: false,
    visible: false,
    rafId: null
  };

  var streamlines = [];
  for (var i = 0; i < 14; i++) {
    streamlines.push({
      x: Math.random(),
      yNorm: (i + 0.5) / 14,
      speed: 0.75 + (i % 5) * 0.14,
      len: 0.08 + (i % 3) * 0.04
    });
  }

  function syncSliderVisual(val) {
    if (!slider) return;
    slider.value = String(val);
    var pct = (val / 380) * 100;
    slider.style.setProperty('--pct', pct.toFixed(1) + '%');
    if (sliderValEl) sliderValEl.textContent = String(Math.round(val));
  }

  function computeTargets() {
    var m = MODES[state.mode];
    var v = Math.min(state.targetV, m.maxV);
    var ratio = v / 380;
    var divoDf = v <= 0.5 ? 0 : 456 * m.aero * ratio * ratio;
    var chironDf = v <= 0.5 ? 0 : 366 * m.aero * ratio * ratio;

    var brakeActive = state.airbrake && v >= 60;
    var wingDeg = brakeActive ? 49 : (v < 15 ? 0 : m.wing);

    var latG = 0;
    var longG = 0;
    if (v > 0.5) {
      var speedGrip = Math.min(1, 0.35 + 0.65 * Math.pow(ratio, 0.58));
      latG = m.gMax * speedGrip;
      if (brakeActive) {
        latG *= 0.36;
        longG = -(0.85 + 0.60 * ratio);
      }
    }

    var chironLatG = v <= 0.5 ? 0 : Math.min(1.45, latG * (1.45 / 1.60));

    return {
      v: v,
      divoDf: divoDf,
      chironDf: chironDf,
      deltaDf: divoDf - chironDf,
      wingDeg: wingDeg,
      brakeActive: brakeActive,
      latG: latG,
      longG: longG,
      chironLatG: chironLatG
    };
  }

  function updateDomReadouts(t) {
    var m = MODES[state.mode];
    if (dfEl) dfEl.innerHTML = Math.round(state.curDf) + '<em>kg</em>';
    if (latEl) latEl.innerHTML = Math.abs(state.curLatG).toFixed(2) + '<em>G</em>';
    if (deltaEl) {
      if (state.compareChiron) {
        var deltaSign = Math.round(t.deltaDf) > 0 ? '+' : '';
        deltaEl.innerHTML = deltaSign + Math.round(t.deltaDf) + '<em>kg</em>';
      } else {
        deltaEl.innerHTML = (t.v >= 60 ? LBL.nardoGain : '0.0<em>s</em>');
      }
    }
    if (wingEl) {
      if (state.airbrake && t.v < 60) {
        wingEl.textContent = LBL.standby;
        wingEl.classList.remove('is-crimson');
      } else if (t.brakeActive) {
        wingEl.innerHTML = '49<em>°</em>';
        wingEl.classList.add('is-crimson');
      } else {
        wingEl.innerHTML = t.wingDeg + '<em>°</em>';
        wingEl.classList.remove('is-crimson');
      }
    }

    if (statusEl) statusEl.classList.toggle('is-brake', t.brakeActive);
    if (badgeText) {
      badgeText.textContent = t.brakeActive
        ? m.label + ' · ' + LBL.brake
        : m.label + ' · ' + Math.round(state.curV) + ' KM/H';
    }
  }

  function resizeCanvas(canvas) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(rect.width * dpr);
    var h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { ctx: canvas.getContext('2d'), w: rect.width, h: rect.height, dpr: dpr };
  }

  function drawAeroOverlay(t, dt) {
    var box = resizeCanvas(aeroCanvas);
    if (!box) return;
    var ctx = box.ctx;
    var w = box.w;
    var h = box.h;
    ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var speedNorm = Math.max(0, Math.min(1, state.curV / 380));
    var dfNorm = Math.max(0, Math.min(1, state.curDf / 456));
    var accent = t.brakeActive ? 'rgba(217, 38, 56,' : 'rgba(56, 184, 208,';

    var flowRate = (0.12 + speedNorm * 0.92) * dt;
    streamlines.forEach(function (line) {
      if (!prefersReduced) {
        line.x += flowRate * line.speed;
        if (line.x > 1.12) line.x = -0.12;
      }
      var yBase = line.yNorm * h;
      var distCenter = line.yNorm - 0.5;
      var pinch = Math.exp(-Math.pow(line.x - 0.36, 2) / 0.08) * distCenter * 20 * (0.3 + dfNorm * 0.7);
      var x1 = line.x * w;
      var x2 = x1 - line.len * w * (0.4 + speedNorm * 0.8);
      var y1 = yBase - pinch;
      var y2 = yBase - pinch * 0.65;

      var grad = ctx.createLinearGradient(x2, y2, x1, y1);
      var alpha = (0.12 + speedNorm * 0.52) * (1 - Math.abs(distCenter) * 0.6);
      grad.addColorStop(0, accent + ' 0)');
      grad.addColorStop(0.55, accent + ' ' + (alpha * 0.65).toFixed(2) + ')');
      grad.addColorStop(1, accent + ' ' + alpha.toFixed(2) + ')');

      ctx.beginPath();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.1 + dfNorm * 0.8;
      ctx.moveTo(x2, y2);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    });

    /* Subtle frameless axle load hairlines (no box border) */
    var barW = 68;
    var barX = w - barW - 10;
    var barY = h - 28;
    ctx.font = '10px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fillText(LBL.frontAxle, barX, barY);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(barX, barY + 4, barW, 2);
    ctx.fillStyle = t.brakeActive ? '#D92638' : '#38B8D0';
    ctx.fillRect(barX, barY + 4, barW * (0.44 * dfNorm), 2);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fillText(LBL.rearAxle, barX, barY + 17);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(barX, barY + 21, barW, 2);
    ctx.fillStyle = t.brakeActive ? '#D92638' : '#38B8D0';
    ctx.fillRect(barX, barY + 21, barW * (0.56 * dfNorm), 2);
  }

  function drawGMeter(t) {
    var box = resizeCanvas(gCanvas);
    if (!box) return;
    var ctx = box.ctx;
    var w = box.w;
    var h = box.h;
    ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    var cx = w * 0.5;
    var cy = h * 0.5;
    var maxG = 1.8;
    var maxR = Math.min(cx, cy) - 14;

    [0.5, 1.0, 1.5].forEach(function (g) {
      var r = (g / maxG) * maxR;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    /* Divo 1.60 G Limit Ring */
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, (1.6 / maxG) * maxR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 184, 208, 0.58)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    /* Chiron 1.45 G Comparison Ring */
    if (state.compareChiron) {
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, (1.45 / maxG) * maxR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.moveTo(cx - maxR, cy);
    ctx.lineTo(cx + maxR, cy);
    ctx.moveTo(cx, cy - maxR);
    ctx.lineTo(cx, cy + maxR);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '9.5px ui-monospace, Consolas, monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.textAlign = 'right';
    ctx.fillText(LBL.latAxis, cx + maxR, cy - 5);
    ctx.textAlign = 'center';
    ctx.fillText(LBL.brkAxis, cx, cy + maxR + 11);

    if (state.compareChiron && t.chironLatG > 0.02) {
      var chX = cx + (t.chironLatG / maxG) * maxR;
      ctx.beginPath();
      ctx.arc(chX, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
    }

    var vx = cx + (state.curLatG / maxG) * maxR;
    var vy = cy - (state.curLongG / maxG) * maxR;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(vx, vy);
    ctx.strokeStyle = t.brakeActive ? '#D92638' : '#38B8D0';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(vx, vy, 5, 0, Math.PI * 2);
    ctx.fillStyle = t.brakeActive ? '#D92638' : '#38B8D0';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  var lastTime = performance.now();
  function tick(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    var t = computeTargets();
    var ease = prefersReduced ? 1 : Math.min(1, dt * 8.5);
    state.curV += (t.v - state.curV) * ease;
    state.curDf += (t.divoDf - state.curDf) * ease;
    state.curLatG += (t.latG - state.curLatG) * ease;
    state.curLongG += (t.longG - state.curLongG) * ease;

    updateDomReadouts(t);
    drawAeroOverlay(t, dt);
    drawGMeter(t);

    if (!prefersReduced && state.visible) {
      state.rafId = requestAnimationFrame(tick);
    } else {
      state.rafId = null;
    }
  }

  function startLoop() {
    if (prefersReduced) {
      tick(performance.now());
      return;
    }
    if (!state.rafId && state.visible) {
      lastTime = performance.now();
      state.rafId = requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
  }

  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var nextMode = btn.getAttribute('data-mode');
      if (!MODES[nextMode]) return;
      state.mode = nextMode;
      modeBtns.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      if (state.targetV > MODES[nextMode].maxV) {
        state.targetV = MODES[nextMode].maxV;
      }
      syncSliderVisual(state.targetV);
      if (prefersReduced) tick(performance.now());
    });
  });

  if (slider) {
    slider.addEventListener('input', function () {
      var raw = parseFloat(slider.value);
      var maxV = MODES[state.mode].maxV;
      var clamped = Math.min(raw, maxV);
      state.targetV = clamped;
      syncSliderVisual(clamped);
      if (prefersReduced) tick(performance.now());
    });
  }

  if (compareBtn) {
    compareBtn.addEventListener('click', function () {
      state.compareChiron = !state.compareChiron;
      compareBtn.classList.toggle('is-active', state.compareChiron);
      compareBtn.setAttribute('aria-pressed', state.compareChiron ? 'true' : 'false');
      if (prefersReduced) tick(performance.now());
    });
  }

  if (airbrakeBtn) {
    airbrakeBtn.addEventListener('click', function () {
      state.airbrake = !state.airbrake;
      airbrakeBtn.classList.toggle('is-active', state.airbrake);
      airbrakeBtn.setAttribute('aria-pressed', state.airbrake ? 'true' : 'false');
      if (prefersReduced) tick(performance.now());
    });
  }

  syncSliderVisual(state.targetV);

  if ('IntersectionObserver' in window) {
    var labIo = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        state.visible = entry.isIntersecting;
        if (state.visible) startLoop();
        else stopLoop();
      });
    }, { threshold: 0.05 });
    labIo.observe(sec);
  } else {
    state.visible = true;
    startLoop();
  }

  window.addEventListener('resize', function () {
    if (state.visible) tick(performance.now());
  });
})();
