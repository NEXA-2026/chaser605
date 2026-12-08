/* =====================================================================
   Chaser605: Storm Intercept  —  a tiny storm-chasing arcade game
   All art is drawn with canvas shapes (no external assets) and all sound
   is synthesised with WebAudio. Runs on phones (touch) and desktops.
   Test/preview URL options:  ?xmas=on | ?xmas=off
   ===================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- setup */
  var W = 360;                 // logical width (height varies with the screen shape)
  var H = 640;
  var TILE = 512;              // height of the pre-rendered scrolling ground tile
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('c'), ctx = canvas.getContext('2d', { alpha: false });
  var stage = $('stage'), safeProbe = $('safe');

  var qs = new URLSearchParams(location.search);
  var xf = (qs.get('xmas') || '').toLowerCase();
  var XMAS = xf === 'on' || xf === '1' ? true : xf === 'off' || xf === '0' ? false :
    (function () { var d = new Date(), m = d.getMonth() + 1; return m === 12 || (m === 1 && d.getDate() <= 6); })();
  var REDUCE = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var BEST_KEY = 'c605_storm_best', MUTE_KEY = 'c605_storm_mute';
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  var best = parseInt(lsGet(BEST_KEY), 10) || 0;
  var muted = lsGet(MUTE_KEY) === '1';

  /* ------------------------------------------- online leaderboard settings */
  // The server address lives in leaderboard-config.js (loaded by game.html and index.html),
  // so there is one place to change it. ?lb=<url> overrides it for local testing.
  var LEADERBOARD_API = String(window.CHASER605_LEADERBOARD_API || 'https://chaser605-leaderboard.chaser605.workers.dev').trim().replace(/\/+$/, '');
  if (qs.get('lb')) LEADERBOARD_API = String(qs.get('lb')).trim().replace(/\/+$/, '');
  // Casual anti-tamper checksum key. It ships in this public file, so it only deters casual edits.
  var LB_CHECKSUM_KEY = 'chaser605-storm-intercept-lb-v1';
  var NAME_KEY = 'c605_lb_name';

  var rnd = Math.random;
  function rr(a, b) { return a + (b - a) * rnd(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  var TAU = Math.PI * 2;
  var FONT_H = "'Rye', Georgia, serif", FONT_B = "'Oswald', system-ui, sans-serif";

  /* ------------------------------------------------------- canvas sizing */
  var dpr = 1, scale = 1, tile = null, safeT = 0, safeB = 0, cssW = 360, cssH = 640;
  var clouds = null;       // pre-rendered soft cloud-shadow sprite
  var vignette = null;

  function resize() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var w = Math.max(200, Math.min(vw, Math.floor(vh * 0.66))), h = vh;
    cssW = w; cssH = h;
    stage.style.width = w + 'px';
    stage.style.height = h + 'px';
    dpr = Math.min(window.devicePixelRatio || 1, 2);          // cap for 60 fps on phones
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = w / W;
    H = h / scale;
    var cs = getComputedStyle(safeProbe);
    // the stage only touches the screen edges on phones, where the insets apply
    safeT = parseFloat(cs.paddingTop) || 0;
    safeB = parseFloat(cs.paddingBottom) || 0;
    bakeGround();
    if (!clouds) bakeClouds();
    if (S.mode === 'pause') render();
  }

  function bakeClouds() {
    clouds = document.createElement('canvas');
    clouds.width = clouds.height = 128;
    var g = clouds.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(6,10,24,.55)');
    gr.addColorStop(1, 'rgba(6,10,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }

  /* Pre-render the whole scrolling background (fields, road, fences) once. */
  function bakeGround() {
    var tw = Math.ceil(W * scale * dpr), th = Math.ceil(TILE * scale * dpr);
    tile = document.createElement('canvas');
    tile.width = tw; tile.height = th;
    var g = tile.getContext('2d');
    g.scale(tw / W, th / TILE);
    var seed = 20260605;
    function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function rb(a, b) { return a + (b - a) * r(); }

    g.fillStyle = XMAS ? '#7d8a66' : '#566a2c';
    g.fillRect(0, 0, W, TILE);

    var fieldCols = XMAS ? ['#8d9a72', '#9aa27a', '#7a8760', '#a6a385'] : ['#6b7d33', '#8b8a3c', '#4a5e29', '#b09a45', '#6d5632', '#5f7436'];
    [[0, 118], [242, 360]].forEach(function (rg) {
      var y = 0;
      while (y < TILE) {
        var h = rb(70, 150);
        if (TILE - y < 100) h = TILE - y;
        g.fillStyle = fieldCols[Math.floor(r() * fieldCols.length)];
        g.fillRect(rg[0], y, rg[1] - rg[0], h);
        g.fillStyle = 'rgba(0,0,0,.13)';
        for (var x = rg[0] + 3; x < rg[1]; x += 7) g.fillRect(x, y, 1.4, h);   // crop rows
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.fillRect(rg[0], y, rg[1] - rg[0], 1.5);                              // field edge
        y += h;
      }
    });

    // grass specks + wildflowers
    for (var i = 0; i < 1100; i++) {
      var sx = rb(0, W), sy = rb(0, TILE);
      g.fillStyle = r() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.10)';
      g.fillRect(sx, sy, rb(1, 2.6), rb(1, 2.6));
    }
    if (!XMAS) {
      var fl = ['#ffd84a', '#f4f0e0', '#c79bd8'];
      for (i = 0; i < 70; i++) { g.fillStyle = fl[i % 3]; g.fillRect(rb(0, 112), rb(0, TILE), 2, 2); g.fillRect(rb(248, W), rb(0, TILE), 2, 2); }
    }

    // gravel shoulders + asphalt road
    g.fillStyle = '#7b6a4e'; g.fillRect(118, 0, 124, TILE);
    g.fillStyle = '#33353b'; g.fillRect(128, 0, 104, TILE);
    for (i = 0; i < 500; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.15)'; g.fillRect(rb(128, 232), rb(0, TILE), 1.6, 1.6); }
    g.fillStyle = '#e8e2cc'; g.fillRect(133, 0, 2, TILE); g.fillRect(225, 0, 2, TILE);
    g.fillStyle = '#ffd84a';
    for (var dy = 0; dy < TILE; dy += 64) g.fillRect(178.5, dy + 6, 3, 30);

    // barbed-wire fences
    [114, 246].forEach(function (fx) {
      g.fillStyle = 'rgba(230,220,190,.55)'; g.fillRect(fx + 1, 0, 1, TILE);
      for (var py = 0; py < TILE; py += 64) {
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(fx - 2, py + 2, 7, 7);
        g.fillStyle = '#6b4a2b'; g.fillRect(fx - 1.5, py, 4, 6);
      }
    });

    if (XMAS) {                                   // a light snow dusting
      for (i = 0; i < 70; i++) {
        var bx = r() < .5 ? rb(0, 112) : rb(248, W), by = rb(0, TILE), br = rb(4, 11);
        g.fillStyle = 'rgba(255,255,255,' + rb(.18, .34).toFixed(2) + ')';
        g.beginPath(); g.ellipse(bx, by, br * 1.3, br, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(bx, by + TILE, br * 1.3, br, 0, 0, TAU); g.fill();
        g.beginPath(); g.ellipse(bx, by - TILE, br * 1.3, br, 0, 0, TAU); g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,.85)';
      for (i = 0; i < 380; i++) g.fillRect(rb(0, W), rb(0, TILE), rb(1, 2.2), rb(1, 2.2));
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.fillRect(118, 0, 7, TILE); g.fillRect(235, 0, 7, TILE);
    }

    // vignette (storm-dark at the top)
    var vg = document.createElement('canvas');
    vg.width = 4; vg.height = 256;
    var vc = vg.getContext('2d'), gr = vc.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(8,12,28,.62)'); gr.addColorStop(.45, 'rgba(8,12,28,.22)'); gr.addColorStop(1, 'rgba(8,12,28,.12)');
    vc.fillStyle = gr; vc.fillRect(0, 0, 4, 256);
    vignette = vg;
  }

  /* ----------------------------------------------------------------- audio */
  var AC = null, master = null, noiseBuf = null, rumbleG = null, rumbleF = null;
  function audioInit() {
    if (AC) return;
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      AC = new Ctor();
      master = AC.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(AC.destination);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      var src = AC.createBufferSource();            // continuous low tornado rumble
      src.buffer = noiseBuf; src.loop = true;
      rumbleF = AC.createBiquadFilter(); rumbleF.type = 'lowpass'; rumbleF.frequency.value = 160;
      rumbleG = AC.createGain(); rumbleG.gain.value = 0;
      src.connect(rumbleF); rumbleF.connect(rumbleG); rumbleG.connect(master);
      src.start();
    } catch (e) { AC = null; }
  }
  function audioUnlock() {
    audioInit();
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) { /* ignore */ } }
  }
  function tone(f, dur, type, vol, slide, delay) {
    if (!AC || muted) return;
    var t0 = AC.currentTime + (delay || 0);
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noise(dur, vol, freq, type, delay, slide) {
    if (!AC || muted || !noiseBuf) return;
    var t0 = AC.currentTime + (delay || 0);
    var s = AC.createBufferSource(); s.buffer = noiseBuf;
    var f = AC.createBiquadFilter(); f.type = type || 'lowpass';
    f.frequency.setValueAtTime(freq || 1000, t0);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
    var g = AC.createGain();
    g.gain.setValueAtTime(vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.03);
  }
  var sfx = {
    shutter: function () { noise(0.05, 0.35, 3500, 'highpass'); noise(0.07, 0.3, 2200, 'highpass', 0.07); tone(1500, 0.05, 'square', 0.07, 900, 0.01); },
    good: function () { tone(660, 0.09, 'triangle', 0.22); tone(880, 0.09, 'triangle', 0.22, 0, 0.08); tone(1320, 0.16, 'triangle', 0.22, 0, 0.16); },
    pick: function () { tone(520, 0.08, 'square', 0.12); tone(780, 0.12, 'square', 0.12, 0, 0.07); },
    fix: function () { tone(300, 0.06, 'square', 0.14); tone(450, 0.06, 'square', 0.14, 0, 0.06); tone(900, 0.2, 'triangle', 0.2, 0, 0.12); },
    radar: function () { tone(900, 0.28, 'sine', 0.2, 1500); tone(900, 0.28, 'sine', 0.12, 1500, 0.22); },
    hit: function () { noise(0.35, 0.6, 900, 'lowpass', 0, 120); tone(160, 0.3, 'sawtooth', 0.28, 50); },
    hail: function () { noise(0.05, 0.28, 4200, 'bandpass'); tone(1800 + Math.random() * 600, 0.03, 'square', 0.04); },
    hailWave: function () { for (var i = 0; i < 6; i++) noise(0.04, 0.12, 5000, 'highpass', i * 0.07); },
    warn: function () { tone(1000, 0.07, 'square', 0.07); tone(1000, 0.07, 'square', 0.07, 0, 0.12); },
    thunder: function () { noise(1.1, 0.8, 600, 'lowpass', 0, 60); noise(0.08, 0.7, 6000, 'highpass'); },
    low: function () { tone(220, 0.12, 'square', 0.1); tone(180, 0.16, 'square', 0.1, 0, 0.13); },
    level: function () { tone(392, 0.1, 'triangle', 0.2); tone(523, 0.1, 'triangle', 0.2, 0, 0.1); tone(659, 0.18, 'triangle', 0.2, 0, 0.2); },
    start: function () { tone(330, 0.1, 'triangle', 0.22); tone(494, 0.1, 'triangle', 0.22, 0, 0.1); tone(659, 0.2, 'triangle', 0.22, 0, 0.2); },
    over: function () { tone(330, 0.25, 'sawtooth', 0.22, 160); tone(220, 0.35, 'sawtooth', 0.22, 70, 0.22); noise(0.6, 0.35, 500, 'lowpass', 0.1, 80); },
    tick: function () { tone(1200, 0.025, 'square', 0.05); }
  };
  function setMuted(m) {
    muted = m; lsSet(MUTE_KEY, m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : 0.5;
    $('ico-on').hidden = m; $('ico-off').hidden = !m;
    $('btn-mute').setAttribute('aria-pressed', m ? 'true' : 'false');
    $('btn-mute').setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound');
  }

  /* ----------------------------------------------------------------- state */
  var S = { mode: 'title' };      // title | play | pause | dead | over
  var truck, torn, hails, bolts, debris, picks, parts, texts, scenery, flakes;
  var t, diff, speed, scroll, score, hull, fuel, combo, comboT, photos, bestShot, radarT, causeKey;
  var tornT, nextX, hailT, boltT, pickT, sceneAcc, sinceFuel, shake, flashW, flashR, flashY, banner, deadT, lastEF, lowT, hintT, firstPhoto;
  var maxEF;
  var attract = { x: 180, y: 200, ph: 0 };

  var keys = {}, btn = { l: 0, r: 0, u: 0, d: 0 };
  var drag = null;

  function reset() {
    truck = { x: W / 2, y: H * 0.74, vx: 0, vy: 0, px: 0, py: 0, rot: 0, inv: 0, spin: 0, chg: 0 };
    torn = []; hails = []; bolts = []; debris = []; picks = []; parts = []; texts = []; scenery = [];
    t = 0; diff = 0; speed = 150; scroll = 0; score = 0; hull = 100; fuel = 100; combo = 1; comboT = 0;
    photos = 0; bestShot = 0; radarT = 0; causeKey = '';
    tornT = 1.6; nextX = rr(80, W - 80); hailT = 14; boltT = 36; pickT = 4.5; sceneAcc = 0; sinceFuel = 0;
    shake = 0; flashW = 0; flashR = 0; flashY = 0; banner = null; deadT = 0; lastEF = 0; lowT = 0; hintT = 0; firstPhoto = true;
    maxEF = 0;
    // pre-populate scenery so the first screen isn't empty
    for (var y = 20; y < H; y += rr(50, 120)) spawnScenery(y);
  }

  /* --------------------------------------------------------------- scenery */
  function spawnScenery(y) {
    var side = rnd() < .5, k = rnd(), kind;
    if (k < .42) kind = 'pine'; else if (k < .68) kind = 'bale'; else if (k < .76) kind = 'farm';
    else if (k < .88) kind = 'mill'; else kind = 'rock';
    var x = side ? rr(12, 96) : rr(264, 348);
    if (kind === 'farm') x = side ? rr(30, 60) : rr(270, 300);
    scenery.push({ kind: kind, x: x, y: y, s: rr(.85, 1.2), ph: rr(0, 6), v: Math.floor(rr(0, 3)) });
  }

  function drawScenery(o, time) {
    var x = o.x, y = o.y, s = o.s;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (o.kind === 'pine') {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(6, 5, 11, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4a3320'; ctx.fillRect(-2, -3, 4, 8);
      var cols = ['#1f4a2a', '#26603a', '#2f7144'];
      for (var i = 0; i < 3; i++) {
        var w = 15 - i * 3.5, yy = -4 - i * 9;
        ctx.fillStyle = cols[i];
        ctx.beginPath(); ctx.moveTo(-w, yy + 4); ctx.lineTo(0, yy - 11); ctx.lineTo(w, yy + 4); ctx.closePath(); ctx.fill();
        if (XMAS) { ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.moveTo(-w * .55, yy - 2); ctx.lineTo(0, yy - 11); ctx.lineTo(w * .55, yy - 2); ctx.closePath(); ctx.fill(); }
      }
    } else if (o.kind === 'bale') {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(3, 4, 10, 8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = XMAS ? '#d8c58a' : '#c9a959'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,20,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.moveTo(3, 0); ctx.arc(0, 0, 3, 0, TAU); ctx.stroke();
      if (XMAS) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(-2, -4, 5, 2.5, 0, 0, TAU); ctx.fill(); }
    } else if (o.kind === 'farm') {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-20, -12, 56, 40);
      ctx.fillStyle = '#7d1f18'; ctx.fillRect(-22, -16, 44, 32);                 // barn roof (top-down)
      ctx.fillStyle = '#a02a20'; ctx.fillRect(-22, -16, 44, 16);
      ctx.fillStyle = '#e9d3a3'; ctx.fillRect(-22, -1, 44, 2); ctx.fillRect(-22, -16, 44, 1.5); ctx.fillRect(-22, 14.5, 44, 1.5);
      ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
      for (var j = -18; j < 22; j += 6) { ctx.beginPath(); ctx.moveTo(j, -16); ctx.lineTo(j, 16); ctx.stroke(); }
      ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.arc(34, 2, 9, 0, TAU); ctx.fill();   // silo
      ctx.fillStyle = '#c7ccd1'; ctx.beginPath(); ctx.arc(32, 0, 5.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#6f757b'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(34, 2, 9, 0, TAU); ctx.stroke();
      if (XMAS) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-22, -16, 44, 5); ctx.beginPath(); ctx.arc(31, -2, 4, 0, TAU); ctx.fill(); }
    } else if (o.kind === 'mill') {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(5, 6, 9, 4, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d8d8d2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -30); ctx.stroke();
      ctx.save(); ctx.translate(0, -32); ctx.rotate(time * (1.4 + o.v * .4) + o.ph);
      ctx.fillStyle = '#e8e8e2';
      for (var b = 0; b < 4; b++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, -12); ctx.lineTo(0, -19); ctx.lineTo(-4, -12); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#7d1f18'; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(2, 3, 9, 5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#8a8478'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, .4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a69f91'; ctx.beginPath(); ctx.ellipse(-2, -2, 4, 2.5, .4, 0, TAU); ctx.fill();
      if (XMAS) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(-1, -3, 5, 2.5, .3, 0, TAU); ctx.fill(); }
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------ particles */
  function part(x, y, vx, vy, life, size, color, g) {
    if (parts.length > 220) return;
    parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, s: size, c: color, g: g || 0 });
  }
  function floatText(x, y, str, color, size) {
    texts.push({ x: x, y: y, s: str, c: color || '#fff', z: size || 16, life: 1.3, max: 1.3 });
  }
  function say(str, color) { banner = { s: str, c: color || '#ffd84a', life: 2.4, max: 2.4 }; }

  /* ----------------------------------------------------------------- spawns */
  function spawnTornado(x) {
    var wedge = diff > 0.5 && rnd() < 0.18;
    var r0 = lerp(15, 25, diff) + rr(-2, 4);
    if (wedge) r0 *= 1.45;
    torn.push({
      x: x, y: -14, r0: r0, k: 0, age: 0, life: rr(11, 16.5), roping: false,
      dvx: (rnd() < .5 ? -1 : 1) * rr(16, 40) * (0.8 + diff * 0.7),
      wf: rr(0.9, 2.1), wa: rr(10, 26), wob: rr(0, 6),
      seek: diff * 0.35 * rnd(), vy: 56 + rr(0, 14), seed: rr(0, 100),
      charge: 0, photos: 0, debT: rr(1.2, 2.2), wedge: wedge, inZone: false
    });
  }

  function spawnPickup() {
    var wf = 1 + (100 - fuel) / 22, wg = hull >= 100 ? 0.05 : 0.35 + (100 - hull) / 28, wr = radarT > 0 ? 0.1 : 0.75;
    var type;
    if (fuel < 38 && sinceFuel > 5) type = 'fuel';
    else {
      var tot = wf + wg + wr, q = rnd() * tot;
      type = q < wf ? 'fuel' : q < wf + wg ? 'glass' : 'radar';
    }
    if (type === 'fuel') sinceFuel = 0;
    picks.push({ type: type, x: rr(30, W - 30), y: -20, ph: rr(0, 6) });
  }

  function hailWave() {
    var n = 2 + Math.floor(diff * 7) + (rnd() < .4 ? 1 : 0);
    sfx.hailWave();
    if (t > 20) say('HAIL!', '#bfe6ff');
    for (var i = 0; i < n; i++) {
      var aimed = rnd() < 0.4 + diff * 0.2;
      var hx = aimed ? truck.x + truck.vx * 0.35 + rr(-12, 12) : rr(18, W - 18);
      var hy = aimed ? truck.y + rr(-30, 6) : rr(40, H * 0.85);
      hails.push({ x: clamp(hx, 12, W - 12), y: clamp(hy, 30, H - 30), t: -rr(0, 1.3), done: false, splash: 0 });
    }
  }

  function strike(near) {
    var bx = near ? truck.x + truck.vx * 0.4 + rr(-20, 20) : rr(30, W - 30);
    var by = near ? truck.y + rr(-50, 10) : rr(60, H * 0.8);
    bolts.push({ x: clamp(bx, 24, W - 24), y: clamp(by, 70, H - 40), t: -0.05, struck: false, pts: null, glow: 0 });
    sfx.warn();
  }

  function spawnDebris(tn) {
    var a;
    if (rnd() < 0.65) a = Math.atan2(truck.y - tn.y, truck.x - tn.x) + rr(-0.8, 0.8); else a = rr(0, TAU);
    var sp = rr(110, 190) * (0.85 + diff * 0.4);
    var kinds = ['plank', 'plank', 'bale', 'tire'];
    var kind = kinds[Math.floor(rnd() * kinds.length)];
    if (diff > 0.25 && rnd() < 0.09) kind = 'cow';
    if (XMAS && rnd() < 0.2) kind = 'present';
    debris.push({ x: tn.x, y: tn.y - tn.r * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, L: rr(1.6, 2.3), rot: rr(0, TAU), vr: rr(-6, 6), kind: kind, hit: false });
  }

  /* ---------------------------------------------------------------- damage */
  function damage(amount, src, invT) {
    if (truck.inv > 0 || S.mode !== 'play') return false;
    hull -= amount; truck.inv = invT || 1.1; combo = 1; comboT = 0; shake = 0.35; flashR = 0.35;
    sfx.hit();
    for (var i = 0; i < 12; i++) part(truck.x, truck.y, rr(-120, 120), rr(-120, 120), rr(.3, .7), rr(1.5, 3), i % 2 ? '#ffd84a' : '#ff7a3a');
    floatText(truck.x, truck.y - 24, '-' + amount, '#ff6b5e', 18);
    causeKey = src;
    if (hull <= 0) { hull = 0; die(); }
    return true;
  }

  var CAUSES = {
    vortex: 'Sucked into the vortex!', hail: 'Pummeled by hail!', lightning: 'Struck by lightning!',
    debris: 'Clobbered by flying debris!', fuel: "Should've grabbed that gas can…"
  };

  function die() {
    S.mode = 'dead'; deadT = 0; shake = 0.6; releaseInputs();
    for (var i = 0; i < 40; i++) part(truck.x, truck.y, rr(-200, 200), rr(-200, 200), rr(.5, 1.2), rr(2, 5), i % 3 === 0 ? '#ffd84a' : i % 3 === 1 ? '#ff7a3a' : '#555');
    sfx.over();
  }

  /* ---------------------------------------------------------------- update */
  function efLevel() { return Math.min(5, Math.floor(diff * 5.99)); }

  function update(dt) {
    var playing = S.mode === 'play';
    var dead = S.mode === 'dead';
    var wdt = dead ? dt * 0.35 : dt;           // slow-mo wipeout

    // flakes, flashes, shake always run
    updateFlakes(dt);
    flashW = Math.max(0, flashW - dt * 2.2); flashR = Math.max(0, flashR - dt * 2); flashY = Math.max(0, flashY - dt * 2.5);
    shake = Math.max(0, shake - dt);

    if (S.mode === 'title') { updateAttract(dt); return; }

    if (playing) {
      t += dt;
      diff = Math.min(1, t / 140);
      var late = clamp((t - 140) / 220, 0, 1);
      speed = 150 + 105 * diff + 45 * late;
      score += speed * dt * 0.022;
      var drain = 1.5 + 0.7 * diff + 0.3 * late;
      fuel -= drain * dt; sinceFuel += dt;
      if (fuel <= 0) { fuel = 0; causeKey = 'fuel'; die(); }
      if (fuel < 25 && fuel > 0) { lowT -= dt; if (lowT <= 0) { lowT = 1.6; sfx.low(); } }
      comboT -= dt; if (comboT <= 0 && combo > 1) { combo = 1; }
      radarT = Math.max(0, radarT - dt);
      hintT += dt;
      var ef = efLevel();
      if (ef !== lastEF) { lastEF = ef; say('EF' + ef + ' — storm intensifying!', '#ff8a5e'); sfx.level(); }
      if (ef > maxEF) maxEF = ef;
    }

    if (playing || dead) {
      scroll += speed * wdt;
      if (playing) spawnLogic(dt);
      updateTruck(playing ? dt : wdt, playing);
      updateTornadoes(wdt, playing);
      updateHazards(wdt, playing);
      updatePickups(wdt, playing);
    }
    updateScenery(wdt);
    updateParts(dt);

    if (dead) {
      deadT += dt;
      if (deadT > 0.9) endGame();
    }
    if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }

    // rumble volume follows the nearest vortex
    if (AC && rumbleG) {
      var v = 0.0;
      if (playing) for (var i = 0; i < torn.length; i++) {
        var d = Math.hypot(truck.x - torn[i].x, truck.y - torn[i].y);
        v = Math.max(v, clamp(1 - d / 240, 0, 1) * torn[i].k);
      }
      rumbleG.gain.setTargetAtTime(muted ? 0 : v * 0.55, AC.currentTime, 0.12);
      rumbleF.frequency.setTargetAtTime(110 + v * 260, AC.currentTime, 0.12);
    }
  }

  function updateFlakes(dt) {
    if (!XMAS) return;
    if (!flakes) {
      flakes = [];
      for (var i = 0; i < 70; i++) flakes.push({ x: rr(0, W), y: rr(0, 800), vy: rr(20, 50), ph: rr(0, 6), r: rr(.9, 2.1) });
    }
    for (var j = 0; j < flakes.length; j++) {
      var f = flakes[j];
      f.y += (f.vy + (S.mode === 'play' ? speed * 0.25 : 18)) * dt; f.ph += dt * 1.5;
      f.x += Math.sin(f.ph) * 12 * dt + 6 * dt;
      if (f.y > H + 4) { f.y = -4; f.x = rr(0, W); }
      if (f.x > W + 4) f.x = -4;
    }
  }

  function updateAttract(dt) {
    scroll += 105 * dt; attract.ph += dt;
    attract.x = W * 0.5 + Math.sin(attract.ph * 0.35) * 80;
    attract.y = H * 0.215 + Math.sin(attract.ph * 0.5) * 10;
    sceneAcc += 105 * dt;
    if (sceneAcc > 80) { sceneAcc = 0; spawnScenery(-50); }
    for (var i = scenery.length - 1; i >= 0; i--) { scenery[i].y += 105 * dt; if (scenery[i].y > H + 70) scenery.splice(i, 1); }
    truck.x = W / 2 + Math.sin(attract.ph * 0.7) * 40; truck.y = H * 0.78; truck.rot = Math.cos(attract.ph * 0.7) * 0.12;
    updateParts(dt);
    if (rnd() < dt * 18) part(truck.x + rr(-8, 8), truck.y + 20, rr(-15, 15), rr(20, 50), rr(.4, .8), rr(2, 4), 'rgba(190,170,130,.5)');
  }

  function spawnLogic(dt) {
    // tornadoes
    tornT -= dt;
    if (tornT <= 0) {
      var maxT = 1 + (diff > 0.35 ? 1 : 0) + (diff > 0.72 ? 1 : 0);
      var live = 0; for (var i = 0; i < torn.length; i++) if (!torn[i].roping) live++;
      if (live < maxT) {
        spawnTornado(nextX);
        nextX = rr(50, W - 50);
        // keep the next one away from the last so the player has to travel
        tornT = lerp(6.4, 3.0, diff) * rr(0.8, 1.2);
      } else tornT = 1;
    }
    // pickups
    pickT -= dt;
    if (pickT <= 0) { spawnPickup(); pickT = rr(4.8, 7.5) * lerp(1, 0.8, diff); }
    // hail
    if (diff >= 0.07) {
      hailT -= dt;
      if (hailT <= 0) { hailWave(); hailT = lerp(7.5, 3.6, diff) * rr(0.8, 1.2); }
    }
    // lightning
    if (diff >= 0.2) {
      boltT -= dt;
      if (boltT <= 0) {
        strike(rnd() < 0.55);
        if (diff > 0.65 && rnd() < 0.5) strike(false);
        boltT = lerp(8, 3.4, diff) * rr(0.8, 1.2);
      }
    }
    // scenery
    sceneAcc += speed * dt;
    if (sceneAcc > 90) { sceneAcc = rr(0, 40); spawnScenery(-50); }
  }

  function updateScenery(dt) {
    if (S.mode === 'title') return;
    for (var i = scenery.length - 1; i >= 0; i--) { scenery[i].y += speed * dt; if (scenery[i].y > H + 70) scenery.splice(i, 1); }
  }

  var MAXV = 235;
  function updateTruck(dt, playing) {
    var ix = (keys.right || btn.r ? 1 : 0) - (keys.left || btn.l ? 1 : 0);
    var iy = (keys.down || btn.d ? 1 : 0) - (keys.up || btn.u ? 1 : 0);
    var dvx, dvy;
    if (playing && drag) {
      dvx = clamp((drag.tx - truck.x) * 8, -MAXV * 1.3, MAXV * 1.3);
      dvy = clamp((drag.ty - truck.y) * 8, -MAXV * 1.3, MAXV * 1.3);
    } else if (playing) { dvx = ix * MAXV; dvy = iy * MAXV * 0.8; }
    else { dvx = 0; dvy = 40; }
    var k = Math.min(1, dt * 10);
    truck.vx += (dvx - truck.vx) * k;
    truck.vy += (dvy - truck.vy) * k;

    // vortex pull (accumulated in torn loop) damps here
    truck.px *= Math.max(0, 1 - 3.5 * dt); truck.py *= Math.max(0, 1 - 3.5 * dt);

    truck.x += (truck.vx + truck.px) * dt;
    truck.y += (truck.vy + truck.py) * dt;
    var minY = H * 0.36, maxY = H - 56 - safeB / scale - (document.body.classList.contains('touch') ? 48 : 0);
    if (truck.x < 18) { truck.x = 18; truck.vx = Math.max(0, truck.vx); truck.px = Math.max(0, truck.px); }
    if (truck.x > W - 18) { truck.x = W - 18; truck.vx = Math.min(0, truck.vx); truck.px = Math.min(0, truck.px); }
    if (truck.y < minY) { truck.y = minY; truck.vy = Math.max(0, truck.vy); truck.py = Math.max(0, truck.py); }
    if (truck.y > maxY) { truck.y = maxY; truck.vy = Math.min(0, truck.vy); truck.py = Math.min(0, truck.py); }

    var targetRot = clamp((truck.vx + truck.px) / MAXV, -1, 1) * 0.22;
    if (truck.spin > 0) { truck.spin = Math.max(0, truck.spin - dt); truck.rot += dt * 14; }
    else {
      truck.rot = ((truck.rot + Math.PI) % TAU + TAU) % TAU - Math.PI;
      truck.rot += (targetRot - truck.rot) * Math.min(1, dt * 10);
    }
    truck.inv = Math.max(0, truck.inv - dt);

    if (playing || S.mode === 'dead') {
      if (rnd() < dt * 38) part(truck.x + rr(-9, 9), truck.y + 20, rr(-14, 14), rr(30, 70), rr(.35, .7), rr(2, 4.2), XMAS ? 'rgba(235,240,245,.55)' : 'rgba(190,168,128,.55)');
      if (hull < 32 && rnd() < dt * 20) part(truck.x + rr(-5, 5), truck.y - 16, rr(-10, 10), rr(-70, -30), rr(.5, 1), rr(3, 6), 'rgba(60,60,60,.5)');
    }
  }

  function updateTornadoes(dt, playing) {
    var anyCharging = false;
    for (var i = torn.length - 1; i >= 0; i--) {
      var tn = torn[i];
      tn.age += dt; tn.wob += dt;
      if (!tn.roping && (tn.age > tn.life || (tn.photos >= 3 && tn.charge <= 0))) tn.roping = true;
      if (tn.roping) tn.k -= dt / 1.7; else tn.k = Math.min(1, tn.k + dt / 1.1);
      if (tn.k <= 0 && tn.roping) { torn.splice(i, 1); continue; }
      var vx = tn.dvx + Math.sin(tn.wob * tn.wf) * tn.wa;
      if (tn.seek) vx += clamp((truck.x - tn.x) * tn.seek, -38, 38);
      tn.x += vx * dt; tn.y += (tn.vy + (speed - 150) * 0.3) * dt;
      if (tn.x < 30) { tn.x = 30; tn.dvx = Math.abs(tn.dvx); } else if (tn.x > W - 30) { tn.x = W - 30; tn.dvx = -Math.abs(tn.dvx); }
      if (tn.y > H + 80) { torn.splice(i, 1); continue; }
      tn.r = tn.r0 * (0.35 + 0.65 * tn.k);

      // debris
      if (playing && tn.k > .8 && tn.y > 24 && !tn.roping) {
        tn.debT -= dt;
        if (tn.debT <= 0) { spawnDebris(tn); tn.debT = rr(1.3, 3.0) / (0.65 + diff * 0.9); }
      }
      if (rnd() < dt * 40 * tn.k) part(tn.x + rr(-tn.r, tn.r), tn.y + rr(-3, 4), rr(-40, 40), rr(-30, 10), rr(.4, .8), rr(2, 4), 'rgba(150,130,100,.55)');

      if (!playing) continue;
      var dx = truck.x - tn.x, dy = truck.y - tn.y, d = Math.hypot(dx, dy) || 0.001;
      var coreR = tn.r * 0.85 + 9, zoneR = tn.r + 85, pullR = tn.r + 64;
      // pull + swirl
      if (d < pullR && tn.k > .4) {
        var s = clamp(1 - (d - tn.r * 0.5) / (pullR - tn.r * 0.5), 0, 1);
        var a = 720 * Math.pow(s, 1.2) * (tn.wedge ? 1.3 : 1) * tn.k;
        truck.px += (-dx / d) * a * dt + (-dy / d) * a * 0.3 * dt;
        truck.py += (-dy / d) * a * dt + (dx / d) * a * 0.3 * dt;
        if (rnd() < dt * 30) part(truck.x + rr(-6, 6), truck.y + rr(-6, 6), (-dx / d) * 60, (-dy / d) * 60, .4, 1.5, '#fff');
      }
      // vortex hit
      if (d < coreR && tn.k > .45) {
        if (damage(35, 'vortex', 1.4)) {
          truck.spin = 0.7;
          truck.px = (dx / d) * 380; truck.py = (dy / d) * 380;
          tn.charge = 0;
        }
      }
      // photo zone
      tn.inZone = false;
      if (tn.photos < 3 && tn.k > 0.7 && tn.y > 36 && !tn.roping && d < zoneR) {
        tn.inZone = true; anyCharging = true;
        tn.charge += dt / 0.85;
        if (tn.charge >= 1) snap(tn, d, coreR, zoneR);
      } else tn.charge = Math.max(0, tn.charge - dt * 1.8);
    }
    truck.chg = 0;
    for (var j = 0; j < torn.length; j++) truck.chg = Math.max(truck.chg, torn[j].inZone ? torn[j].charge : 0);
    if (anyCharging && playing && truck.chg > 0.05 && Math.floor(truck.chg * 8) !== Math.floor((truck.chg - dt) * 8)) sfx.tick();
  }

  function snap(tn, d, coreR, zoneR) {
    var q = clamp((zoneR - d) / (zoneR - coreR), 0, 1);
    var rep = [1, 0.6, 0.3][tn.photos] || 0.3;
    combo = comboT > 0 ? Math.min(5, combo + 1) : 1;
    comboT = 7;
    var base = 50 * (1 + 4 * Math.pow(q, 1.5));
    var pts = Math.round(base * combo * rep * (1 + efLevel() * 0.1) / 5) * 5;
    score += pts; photos++; tn.photos++; tn.charge = 0;
    if (pts > bestShot) bestShot = pts;
    var rank = q > 0.9 ? 'INSANE!' : q > 0.66 ? 'CLOSE CALL!' : q > 0.33 ? 'Nice shot!' : 'Snapshot';
    floatText(tn.x, tn.y - 30, '+' + pts, '#ffd84a', 22);
    floatText(truck.x, truck.y - 34, rank + (combo > 1 ? '  ×' + combo : ''), q > 0.66 ? '#ff9a5e' : '#fff', 14);
    flashW = 0.55; shake = q > 0.66 ? 0.15 : 0;
    sfx.shutter(); if (q > 0.5) setTimeout(sfx.good, 120);
    for (var i = 0; i < 14; i++) part(truck.x, truck.y - 6, rr(-110, 110), rr(-130, 40), rr(.4, .8), rr(1.5, 3), '#fff');
    firstPhoto = false;
  }

  function updateHazards(dt, playing) {
    var i;
    // hail
    for (i = hails.length - 1; i >= 0; i--) {
      var h = hails[i];
      h.t += dt;
      if (h.t >= 0.95 && !h.done) {
        h.done = true; h.splash = 0.5;
        sfx.hail();
        for (var k = 0; k < 6; k++) part(h.x, h.y, rr(-70, 70), rr(-90, -10), rr(.25, .5), rr(1, 2), '#dff3ff', 260);
        if (playing && Math.hypot(truck.x - h.x, truck.y - h.y) < 19) damage(12, 'hail', 0.7);
      }
      if (h.done) { h.splash -= dt; if (h.splash <= 0) hails.splice(i, 1); }
    }
    // lightning
    for (i = bolts.length - 1; i >= 0; i--) {
      var b = bolts[i];
      b.t += dt;
      if (!b.struck && b.t >= 1.1) {
        b.struck = true; flashW = Math.max(flashW, 0.7); flashY = 0.4; shake = Math.max(shake, 0.2);
        sfx.thunder();
        var pts = [], px = b.x + rr(-25, 25), py = -10;
        pts.push([px, py]);
        while (py < b.y - 14) { py += rr(18, 34); px += (b.x - px) * 0.35 + rr(-14, 14); pts.push([px, py]); }
        pts.push([b.x, b.y]); b.pts = pts; b.glow = 0.3;
        for (var k2 = 0; k2 < 14; k2++) part(b.x, b.y, rr(-130, 130), rr(-130, 50), rr(.3, .7), rr(1.5, 3), k2 % 2 ? '#fff6b0' : '#9fd0ff', 200);
        if (playing && Math.hypot(truck.x - b.x, truck.y - b.y) < 36) damage(28, 'lightning', 1.2);
      }
      if (b.struck) { b.glow -= dt; if (b.glow < -0.9) bolts.splice(i, 1); }
    }
    // debris
    for (i = debris.length - 1; i >= 0; i--) {
      var o = debris[i];
      o.age += dt; o.x += o.vx * dt; o.y += (o.vy + speed * 0.45) * dt; o.rot += o.vr * dt;
      var z = 36 * Math.max(0, 1 - o.age / o.L);
      if (playing && !o.hit && z < 15 && o.age < o.L + 0.25 && Math.hypot(truck.x - o.x, truck.y - o.y) < (o.kind === 'cow' ? 18 : 14)) {
        o.hit = true;
        if (damage(o.kind === 'cow' ? 20 : 14, 'debris', 0.9)) { if (o.kind === 'cow') floatText(o.x, o.y - 20, 'MOOO!', '#fff', 16); }
      }
      if (o.age > o.L + 0.1 && !o.landed) {
        o.landed = true;
        for (var k3 = 0; k3 < 4; k3++) part(o.x, o.y, rr(-40, 40), rr(-40, 10), rr(.3, .5), rr(1.5, 3), 'rgba(170,150,110,.7)');
      }
      if (o.age > o.L + 0.4 || o.x < -40 || o.x > W + 40 || o.y > H + 40 || o.y < -60) debris.splice(i, 1);
    }
  }

  function updatePickups(dt, playing) {
    for (var i = picks.length - 1; i >= 0; i--) {
      var p = picks[i];
      p.y += speed * dt; p.ph += dt * 3;
      if (p.y > H + 30) { picks.splice(i, 1); continue; }
      if (playing && Math.hypot(truck.x - p.x, truck.y - p.y) < 26) {
        picks.splice(i, 1);
        score += 25;
        if (p.type === 'fuel') { fuel = Math.min(100, fuel + 38); floatText(p.x, p.y - 14, 'FUEL +38%', '#ffb04a', 15); sfx.pick(); }
        else if (p.type === 'glass') { hull = Math.min(100, hull + 40); floatText(p.x, p.y - 14, 'WINDSHIELD FIXED!', '#8fd4ff', 15); sfx.fix(); }
        else { radarT = 9; floatText(p.x, p.y - 14, 'RADAR BOOST!', '#7dff9a', 15); sfx.radar(); }
        for (var k = 0; k < 10; k++) part(p.x, p.y, rr(-90, 90), rr(-90, 90), rr(.3, .6), rr(1.5, 3), '#fff');
      }
    }
  }

  function updateParts(dt) {
    var i;
    for (i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
      if (p.g === 0 && S.mode === 'play') p.y += speed * dt * 0.6;
    }
    for (i = texts.length - 1; i >= 0; i--) {
      var tx = texts[i]; tx.life -= dt; tx.y -= 28 * dt;
      if (tx.life <= 0) texts.splice(i, 1);
    }
  }

  /* ---------------------------------------------------------------- render */
  function rr_(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function text(str, x, y, size, color, align, font, outline) {
    ctx.font = size + 'px ' + (font || FONT_B);
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = outline || 3.5; ctx.strokeStyle = 'rgba(10,8,6,.85)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }

  function drawTruck(x, y, rot, alpha) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1.25, 1.25); ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; rr_(-9, -14, 22, 40, 5); ctx.fill();               // shadow
    ctx.fillStyle = '#111';                                                              // wheels
    ctx.fillRect(-12, -14, 4, 9); ctx.fillRect(8, -14, 4, 9); ctx.fillRect(-12, 9, 4, 9); ctx.fillRect(8, 9, 4, 9);
    ctx.fillStyle = '#c0392b'; rr_(-10, -19, 20, 38, 4); ctx.fill();                      // body
    ctx.fillStyle = '#e9d3a3'; ctx.fillRect(-1.6, -19, 3.2, 12);                           // stripe
    ctx.fillStyle = '#7d1912'; rr_(-8, 3, 16, 14, 2); ctx.fill();                          // bed
    ctx.fillStyle = '#5a1209'; ctx.fillRect(-7, 4, 14, 12);
    ctx.fillStyle = '#d8d2c0'; ctx.fillRect(-5, 6, 10, 3);                                 // gear
    ctx.fillStyle = '#4b5a66'; ctx.fillRect(-5, 11, 3.5, 3.5);
    ctx.fillStyle = '#d94a3a'; rr_(-8.5, -8, 17, 12, 3); ctx.fill();                       // cab roof
    ctx.fillStyle = '#9fd0ff'; ctx.beginPath(); ctx.moveTo(-7.5, -9); ctx.lineTo(7.5, -9); ctx.lineTo(8.5, -4.5); ctx.lineTo(-8.5, -4.5); ctx.closePath(); ctx.fill();  // windshield
    ctx.fillStyle = '#ffffff55'; ctx.fillRect(-6, -8.4, 4, 1.2);
    if (hull < 72) {                                                                       // cracks
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8; ctx.beginPath();
      ctx.moveTo(-2, -9); ctx.lineTo(1, -6.5); ctx.lineTo(-1, -4.6);
      if (hull < 45) { ctx.moveTo(1, -6.5); ctx.lineTo(6, -8); ctx.moveTo(-7, -6.5); ctx.lineTo(-1, -6.5); }
      if (hull < 25) { ctx.moveTo(4, -9); ctx.lineTo(5, -4.6); ctx.moveTo(-5, -9); ctx.lineTo(-4, -4.6); }
      ctx.stroke();
    }
    ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.arc(0, -1, 3.1, 0, TAU); ctx.fill();   // radar dome
    ctx.fillStyle = '#8fa3b3'; ctx.beginPath(); ctx.arc(-.6, -1.6, 1.3, 0, TAU); ctx.fill();
    ctx.fillStyle = (Math.floor(t * 6) % 2) ? '#ffb000' : '#7a5200'; ctx.fillRect(-7, -1.5, 3, 2); ctx.fillRect(4, -1.5, 3, 2);   // amber lights
    ctx.fillStyle = '#fff3a0'; ctx.fillRect(-8, -19.5, 4, 2); ctx.fillRect(4, -19.5, 4, 2);                                     // headlights
    ctx.restore();
  }

  function drawHeadlights() {
    var gr = ctx.createLinearGradient(0, truck.y - 18, 0, truck.y - 120);
    gr.addColorStop(0, 'rgba(255,240,170,.20)'); gr.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = gr;
    ctx.save(); ctx.translate(truck.x, 0); ctx.rotate(truck.rot * 0.5);
    ctx.beginPath(); ctx.moveTo(-8, truck.y - 18); ctx.lineTo(-34, truck.y - 120); ctx.lineTo(34, truck.y - 120); ctx.lineTo(8, truck.y - 18); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawTornado(tn, time, alpha) {
    var r = tn.r || tn.r0, k = alpha == null ? tn.k : alpha;
    if (k <= 0.02) return;
    var hgt = 105 + r * 2.4, x = tn.x, y = tn.y, N = 15, seed = tn.seed || 0;
    ctx.save(); ctx.globalAlpha = clamp(k * 1.2, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + 2, r * 2.4, r * 0.9, 0, 0, TAU); ctx.fill();
    // dust skirt
    ctx.fillStyle = 'rgba(160,138,104,.55)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.9, r * 0.7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(190,168,130,.45)'; ctx.beginPath(); ctx.ellipse(x, y - 2, r * 1.35, r * 0.5, 0, 0, TAU); ctx.fill();
    // funnel, drawn from the top down so the base sits in front
    for (var i = N - 1; i >= 0; i--) {
      var f = i / (N - 1);
      var yy = y - f * hgt;
      var hw = r * 0.55 + Math.pow(f, 2.3) * (r * 1.9 + 26);
      var off = Math.sin(time * 3.2 + f * 5 + seed) * (3 + f * 11) + Math.sin(time * 1.3 + seed) * f * 10;
      var shade = Math.round(lerp(122, 52, Math.pow(f, 0.7)));
      var band = (Math.floor(i + time * 9) % 2) ? 14 : 0;
      ctx.fillStyle = 'rgb(' + (shade + band + 10) + ',' + (shade + band + 6) + ',' + (shade + band + 2) + ')';
      ctx.beginPath(); ctx.ellipse(x + off, yy, hw, hw * 0.3 + 2, 0, 0, TAU); ctx.fill();
    }
    // swirling streaks
    ctx.strokeStyle = 'rgba(230,225,215,.28)'; ctx.lineWidth = 1.4;
    for (var s = 0; s < 4; s++) {
      var f2 = ((time * 0.7 + s * 0.25 + seed) % 1), yy2 = y - f2 * hgt * 0.95;
      var hw2 = r * 0.55 + Math.pow(f2, 2.3) * (r * 1.9 + 26);
      var off2 = Math.sin(time * 3.2 + f2 * 5 + seed) * (3 + f2 * 11) + Math.sin(time * 1.3 + seed) * f2 * 10;
      ctx.beginPath(); ctx.ellipse(x + off2, yy2, hw2 * 0.95, hw2 * 0.28, 0, 0.1 * TAU, 0.45 * TAU); ctx.stroke();
    }
    // cloud base blob
    ctx.fillStyle = 'rgba(38,44,58,.95)';
    var cy = y - hgt;
    for (var c = 0; c < 5; c++) { ctx.beginPath(); ctx.ellipse(x + Math.sin(seed + c * 1.9) * r * 1.3, cy + Math.cos(c * 2.3) * 3, r * 1.6 + 16, r * 0.8 + 8, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(70,78,96,.7)';
    ctx.beginPath(); ctx.ellipse(x - r * .5, cy - 4, r * 1.5 + 14, r * .6 + 6, 0, 0, TAU); ctx.fill();
    // orbiting debris
    ctx.fillStyle = '#2c2218';
    for (var d = 0; d < 9; d++) {
      var ang = time * (3 + (d % 3)) + d * 2.1 + seed, fh = (d * 0.37 + 0.05) % 0.55;
      var rad = (r * 0.55 + Math.pow(fh, 2.3) * (r * 1.9 + 26)) * 1.15;
      ctx.fillRect(x + Math.cos(ang) * rad - 1.5, y - fh * hgt + Math.sin(ang) * rad * 0.3 - 1, 3, 2.2);
    }
    ctx.restore();
  }

  function drawPickup(p, time) {
    var bob = Math.sin(p.ph) * 2.5;
    ctx.save(); ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 12 - bob, 10, 4, 0, 0, TAU); ctx.fill();
    var gl = p.type === 'fuel' ? '255,176,74' : p.type === 'glass' ? '143,212,255' : '125,255,154';
    ctx.fillStyle = 'rgba(' + gl + ',' + (0.2 + 0.1 * Math.sin(p.ph * 1.5)).toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(0, 0, 19 + Math.sin(p.ph) * 1.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(' + gl + ',.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.stroke();
    if (p.type === 'fuel') {
      ctx.fillStyle = '#d93a2a'; rr_(-8, -8, 16, 18, 3); ctx.fill();
      ctx.fillStyle = '#ffd84a'; ctx.fillRect(-3, -12, 7, 5);
      ctx.fillStyle = '#fff'; ctx.font = '700 12px ' + FONT_B; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('F', 0, 2);
    } else if (p.type === 'glass') {
      ctx.fillStyle = '#9fd0ff'; ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(11, 7); ctx.lineTo(-11, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff99'; ctx.fillRect(-6, -4, 5, 2);
      ctx.strokeStyle = '#3a4a58'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(11, 7); ctx.lineTo(-11, 7); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-5, 9); ctx.lineTo(6, -9); ctx.stroke();       // wrench
      ctx.beginPath(); ctx.arc(7, -10, 2.4, 0, TAU); ctx.stroke();
    } else {
      ctx.fillStyle = '#0d3a1a'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.arc(0, 0, 6, 0, TAU); ctx.stroke();
      var sw = time * 3.5 + p.ph;
      ctx.fillStyle = 'rgba(125,255,154,.45)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 11, sw - .7, sw); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7dff9a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(sw) * 11, Math.sin(sw) * 11); ctx.stroke();
      ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(Math.cos(sw - 1.4) * 7, Math.sin(sw - 1.4) * 7, 1.6, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawDebris(o) {
    var z = 36 * Math.max(0, 1 - o.age / o.L);
    var danger = z < 15;
    ctx.fillStyle = 'rgba(0,0,0,' + (danger ? 0.42 : 0.2) + ')';
    ctx.beginPath(); ctx.ellipse(o.x, o.y, danger ? 10 : 6, danger ? 5 : 3, 0, 0, TAU); ctx.fill();
    if (danger && !o.hit) { ctx.strokeStyle = 'rgba(255,90,70,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(o.x, o.y, o.kind === 'cow' ? 17 : 13, 0, TAU); ctx.stroke(); }
    ctx.save(); ctx.translate(o.x, o.y - z); ctx.rotate(o.rot);
    var sc = 1 + z / 90; ctx.scale(sc, sc);
    switch (o.kind) {
      case 'plank': ctx.fillStyle = '#9b6b3a'; ctx.fillRect(-10, -2.5, 20, 5); ctx.fillStyle = '#6e4a26'; ctx.fillRect(-10, 0, 20, 1); ctx.fillStyle = '#ddd'; ctx.fillRect(4, -1, 1.5, 1.5); break;
      case 'bale': ctx.fillStyle = '#c9a959'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill(); ctx.strokeStyle = '#8a6c2c'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.stroke(); break;
      case 'tire': ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#666'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill(); break;
      case 'present':
        ctx.fillStyle = '#c62828'; ctx.fillRect(-7, -7, 14, 14); ctx.fillStyle = '#ffd84a'; ctx.fillRect(-1.5, -7, 3, 14); ctx.fillRect(-7, -1.5, 14, 3);
        ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(-2.5, -8, 2.4, 0, TAU); ctx.arc(2.5, -8, 2.4, 0, TAU); ctx.fill(); break;
      case 'cow':
        ctx.fillStyle = '#f4f1ea'; rr_(-11, -6, 20, 12, 4); ctx.fill();
        ctx.fillStyle = '#222'; ctx.beginPath(); ctx.ellipse(-4, -1, 3.5, 2.6, 0, 0, TAU); ctx.ellipse(3, 2, 3, 2.2, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.arc(11, 0, 4.6, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8a0a0'; ctx.fillRect(13, -2, 3, 4);
        ctx.fillStyle = '#222'; ctx.fillRect(9.5, -4.8, 2, 2); ctx.fillRect(9.5, 2.8, 2, 2);
        ctx.fillStyle = '#f4f1ea'; ctx.fillRect(-14, -0.7, 4, 1.4); break;
    }
    ctx.restore();
  }

  function drawHail(h) {
    if (h.t < 0) return;
    if (!h.done) {
      var p = h.t / 0.95, rad = lerp(18, 8, p);
      ctx.strokeStyle = 'rgba(223,243,255,' + (0.35 + 0.45 * p).toFixed(2) + ')'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(h.x, h.y, rad, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(223,243,255,' + (0.1 + 0.2 * p).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(h.x, h.y, rad, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(234,247,255,' + clamp(h.splash * 1.4, 0, .8).toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(h.x, h.y, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + clamp(h.splash * 1.4, 0, .9).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(h.x - 3, h.y + 2, 2, 0, TAU); ctx.arc(h.x + 3, h.y - 2, 2, 0, TAU); ctx.fill();
    }
  }

  function drawBoltWarn(b) {
    if (b.t < 0) return;
    if (!b.struck) {
      var p = clamp(b.t / 1.1, 0, 1), pulse = 0.5 + 0.5 * Math.sin(b.t * 22);
      ctx.strokeStyle = 'rgba(255,216,74,' + (0.45 + 0.4 * pulse).toFixed(2) + ')'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(b.x, b.y, lerp(40, 30, p), 0, TAU); ctx.stroke();
      ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(b.x, b.y, 22, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,216,74,' + (0.12 + 0.2 * p).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(b.x, b.y, 30, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,216,74,' + (0.6 + 0.4 * pulse).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(b.x + 3, b.y - 9); ctx.lineTo(b.x - 5, b.y + 1); ctx.lineTo(b.x - 0.5, b.y + 1); ctx.lineTo(b.x - 3, b.y + 9); ctx.lineTo(b.x + 5, b.y - 2); ctx.lineTo(b.x + 0.5, b.y - 2); ctx.closePath(); ctx.fill();
    } else {
      // scorch mark
      ctx.fillStyle = 'rgba(20,16,12,' + clamp(0.5 + b.glow, 0, 0.5).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(b.x, b.y, 18, 9, 0, 0, TAU); ctx.fill();
    }
  }
  function drawBoltStrike(b) {
    if (!b.struck || b.glow <= 0 || !b.pts) return;
    var a = clamp(b.glow / 0.3, 0, 1);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(140,190,255,' + (0.45 * a).toFixed(2) + ')'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(b.pts[0][0], b.pts[0][1]); for (var i = 1; i < b.pts.length; i++) ctx.lineTo(b.pts[i][0], b.pts[i][1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.pts[0][0], b.pts[0][1]); for (i = 1; i < b.pts.length; i++) ctx.lineTo(b.pts[i][0], b.pts[i][1]); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,230,' + (0.7 * a).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(b.x, b.y, 24 * a + 6, 0, TAU); ctx.fill();
  }

  function drawZones(time) {
    for (var i = 0; i < torn.length; i++) {
      var tn = torn[i];
      if (tn.photos >= 3 || tn.roping || tn.k < 0.5) continue;
      var zoneR = tn.r + 85, closeR = tn.r + 38;
      var act = tn.inZone;
      ctx.lineWidth = act ? 2.4 : 1.5;
      ctx.setLineDash([7, 7]); ctx.lineDashOffset = -time * 14;
      ctx.strokeStyle = act ? 'rgba(255,216,74,.9)' : 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.arc(tn.x, tn.y, zoneR, 0, TAU); ctx.stroke();
      ctx.strokeStyle = act ? 'rgba(255,140,80,.85)' : 'rgba(255,200,120,.28)';
      ctx.beginPath(); ctx.arc(tn.x, tn.y, closeR, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (act) { ctx.fillStyle = 'rgba(255,216,74,.07)'; ctx.beginPath(); ctx.arc(tn.x, tn.y, zoneR, 0, TAU); ctx.fill(); }
      if (tn.charge > 0.02) {
        ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(tn.x, tn.y, zoneR + 6, -Math.PI / 2, -Math.PI / 2 + TAU * tn.charge); ctx.stroke(); ctx.lineCap = 'butt';
      }
      // remaining photos pips
      for (var p = 0; p < 3 - tn.photos; p++) { ctx.fillStyle = '#fff'; ctx.fillRect(tn.x - 10 + p * 8, tn.y + zoneR + 12 > H - 4 ? tn.y - zoneR - 14 : tn.y + zoneR + 12, 5, 5); }
    }
  }

  function drawRadar(time) {
    if (radarT <= 0) return;
    var x = nextX, y = 38 + safeT / scale * 0.0, tl = Math.max(0, tornT);
    var a = radarT < 2 ? (Math.floor(time * 6) % 2 ? 0.4 : 1) : 1;
    ctx.save(); ctx.globalAlpha = a;
    var gr = ctx.createLinearGradient(0, 0, 0, 160);
    gr.addColorStop(0, 'rgba(125,255,154,.35)'); gr.addColorStop(1, 'rgba(125,255,154,0)');
    ctx.fillStyle = gr; ctx.fillRect(x - 16, 0, 32, 160);
    ctx.strokeStyle = 'rgba(125,255,154,.7)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.arc(x, 4, 24 + Math.sin(time * 6) * 3, 0, Math.PI); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#7dff9a'; ctx.beginPath(); ctx.moveTo(x - 9, 14); ctx.lineTo(x + 9, 14); ctx.lineTo(x, 28); ctx.closePath(); ctx.fill();
    ctx.restore();
    text('TORNADO IN ' + tl.toFixed(1) + 's', clamp(x, 70, W - 70), 52 + safeT / scale, 12, '#7dff9a', 'center', FONT_B, 3);
  }

  function drawHUD(time) {
    var top = safeT / scale + 8, x = 12;
    var sc = Math.floor(score);
    text(String(sc), x, top + 24, 26, '#ffd84a', 'left', FONT_H, 4);
    text('BEST ' + Math.max(best, sc), x, top + 40, 12, '#e9d3a3', 'left', FONT_B, 3);
    // hull + fuel bars
    function bar(label, v, y, col, low) {
      ctx.fillStyle = 'rgba(10,8,6,.7)'; rr_(x + 34, y, 84, 9, 4); ctx.fill();
      var w = Math.max(0, 80 * v / 100);
      ctx.fillStyle = low && Math.floor(time * 5) % 2 ? '#ff3b2f' : col;
      if (w > 1) { rr_(x + 36, y + 2, w, 5, 2.5); ctx.fill(); }
      text(label, x, y + 8.5, 11, '#e9d3a3', 'left', FONT_B, 3);
    }
    bar('HULL', hull, top + 48, hull > 45 ? '#6fd36a' : '#ff8a3a', hull < 30);
    bar('FUEL', fuel, top + 62, '#ffb04a', fuel < 25);
    // EF badge
    var ef = efLevel();
    ctx.fillStyle = ef >= 4 ? '#8e0f0f' : '#b3261e'; rr_(W / 2 - 26, top, 52, 22, 5); ctx.fill();
    ctx.strokeStyle = '#1a0f07'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '14px ' + FONT_H; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff'; ctx.fillText('EF' + ef, W / 2, top + 16.5);
    // combo
    if (combo > 1 && comboT > 0) {
      text('×' + combo + ' COMBO', W / 2, top + 42, 16, '#ff9a5e', 'center', FONT_H, 4);
      ctx.fillStyle = 'rgba(10,8,6,.7)'; ctx.fillRect(W / 2 - 30, top + 47, 60, 4);
      ctx.fillStyle = '#ff9a5e'; ctx.fillRect(W / 2 - 30, top + 47, 60 * clamp(comboT / 7, 0, 1), 4);
    }
    if (radarT > 0) text('RADAR ' + radarT.toFixed(0) + 's', W / 2, top + (combo > 1 && comboT > 0 ? 68 : 42), 12, '#7dff9a', 'center', FONT_B, 3);
    // photos
    text('PHOTOS ' + photos, W - 12 - 90, top + 18, 14, '#e9d3a3', 'right', FONT_B, 3);
  }

  function render() {
    var time = (performance.now() || 0) / 1000;
    var k = scale * dpr;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.globalAlpha = 1;
    // camera shake
    if (shake > 0 && !REDUCE) ctx.translate(rr(-1, 1) * shake * 9, rr(-1, 1) * shake * 9);

    // ground tile
    var off = scroll % TILE, i;
    for (var y = off - TILE; y < H + 2; y += TILE) ctx.drawImage(tile, 0, Math.round(y * k) / k, W, TILE + 0.7);
    // scenery
    for (i = 0; i < scenery.length; i++) drawScenery(scenery[i], time);

    // cloud shadows
    if (clouds) {
      for (i = 0; i < 4; i++) {
        var cy = ((scroll * 0.55 + i * 260) % (H + 400)) - 200, cx = (i * 97 + Math.sin(time * 0.1 + i) * 30) % W;
        ctx.globalAlpha = 0.55; ctx.drawImage(clouds, cx - 160, cy - 140, 320, 280);
      }
      ctx.globalAlpha = 1;
    }

    var mode = S.mode;
    if (mode === 'title') {
      drawTornado({ x: attract.x, y: attract.y, r: 22, r0: 22, k: 1, seed: 3 }, time, 1);
      for (i = 0; i < parts.length; i++) drawPart(parts[i]);
      drawTruck(truck.x, truck.y, truck.rot, 1);
      finishFrame(time, false);
      return;
    }

    // ground markers
    drawZones(time);
    for (i = 0; i < hails.length; i++) if (hails[i].done || hails[i].t > 0) drawHailGround(hails[i]);
    for (i = 0; i < bolts.length; i++) drawBoltWarn(bolts[i]);
    for (i = 0; i < picks.length; i++) drawPickup(picks[i], time);
    drawHeadlights();

    // far tornadoes (behind truck), truck, near tornadoes
    var behind = [], front = [];
    for (i = 0; i < torn.length; i++) (torn[i].y <= truck.y ? behind : front).push(torn[i]);
    for (i = 0; i < behind.length; i++) drawTornado(behind[i], time);
    for (i = 0; i < parts.length; i++) if (parts[i].g === 0) drawPart(parts[i]);
    if (mode !== 'dead' || deadT < 0.15) {
      var blink = truck.inv > 0 && Math.floor(time * 14) % 2 === 0;
      drawTruck(truck.x, truck.y, truck.rot, blink ? 0.4 : 1);
    }
    for (i = 0; i < front.length; i++) drawTornado(front[i], time);

    // airborne things
    for (i = 0; i < debris.length; i++) drawDebris(debris[i]);
    for (i = 0; i < hails.length; i++) if (!hails[i].done && hails[i].t > 0.5) drawHailBall(hails[i]);
    for (i = 0; i < bolts.length; i++) drawBoltStrike(bolts[i]);
    for (i = 0; i < parts.length; i++) if (parts[i].g !== 0) drawPart(parts[i]);

    // truck charge ring + camera icon
    if (truck.chg > 0.02 && mode === 'play') {
      ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(truck.x, truck.y, 27, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(truck.x, truck.y, 27, -Math.PI / 2, -Math.PI / 2 + TAU * truck.chg); ctx.stroke();
    }

    drawRadar(time);
    finishFrame(time, true);
  }

  function drawHailGround(h) { drawHail(h); }
  function drawHailBall(h) {
    var x = h.x, y = h.y;
      var fall = clamp((h.t - 0.5) / 0.45, 0, 1);
      if (fall > 0) {
        var hz = (1 - fall) * 150;
        ctx.fillStyle = '#eaf7ff'; ctx.beginPath(); ctx.arc(x, y - hz, 5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#9fc9e6'; ctx.beginPath(); ctx.arc(x + 1.2, y - hz + 1.2, 2.4, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(234,247,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y - hz - 6); ctx.lineTo(x, y - hz - 22); ctx.stroke();
      }
  }

  function drawPart(p) {
    var a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    ctx.globalAlpha = 1;
  }

  function finishFrame(time, hud) {
    var i;
    // storm vignette + dusk tint
    ctx.drawImage(vignette, 0, 0, W, H);
    ctx.fillStyle = 'rgba(14,22,50,.14)'; ctx.fillRect(0, 0, W, H);
    // lightning flash / photo flash / hit flash
    if (flashY > 0) { ctx.fillStyle = 'rgba(210,225,255,' + (flashY * 0.8).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    if (flashW > 0 && !REDUCE) { ctx.fillStyle = 'rgba(255,255,255,' + clamp(flashW, 0, 1).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    if (flashR > 0) { ctx.fillStyle = 'rgba(200,30,20,' + (flashR * 0.5).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    // low-fuel / low-hull edge warning
    if (hud && (hull < 30 || fuel < 20) && S.mode === 'play') {
      var pulse = 0.12 + 0.1 * Math.sin(time * 6), g2 = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
      g2.addColorStop(0, 'rgba(200,20,10,0)'); g2.addColorStop(1, 'rgba(200,20,10,' + (pulse * 2).toFixed(2) + ')');
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    }
    // snow
    if (XMAS && flakes) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (i = 0; i < flakes.length; i++) { var f = flakes[i]; ctx.fillRect(f.x, f.y, f.r, f.r); }
    }
    if (!hud) return;
    // floating texts
    for (i = 0; i < texts.length; i++) {
      var tx = texts[i];
      ctx.globalAlpha = clamp(tx.life / 0.5, 0, 1);
      text(tx.s, clamp(tx.x, 60, W - 60), tx.y, tx.z, tx.c, 'center', tx.z >= 20 ? FONT_H : FONT_B, 4);
    }
    ctx.globalAlpha = 1;
    drawHUD(time);
    if (banner) {
      var a = clamp(Math.min(banner.life, banner.max - banner.life + 0.0) / 0.5, 0, 1);
      ctx.globalAlpha = Math.min(1, banner.life / 0.5);
      text(banner.s, W / 2, H * 0.24, 22, banner.c, 'center', FONT_H, 5);
      ctx.globalAlpha = 1;
    }
    if (S.mode === 'play' && firstPhoto && t > 0.4 && t < 12) {
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 4);
      text('Drive near the tornado — hold inside the ring!', W / 2, H * 0.5 + 80, 15, '#fff', 'center', FONT_B, 4);
      ctx.globalAlpha = 1;
    }
  }

  /* ------------------------------------------------------------ game flow */
  var els = {
    title: $('screen-title'), pause: $('screen-pause'), over: $('screen-over'), lb: $('screen-lb'),
    bPause: $('btn-pause'), bMute: $('btn-mute')
  };
  function showScreen(name) {
    els.title.hidden = name !== 'title';
    els.pause.hidden = name !== 'pause';
    els.over.hidden = name !== 'over';
    if (els.lb) els.lb.hidden = name !== 'lb';
    document.body.classList.toggle('playing', name === 'none');
    els.bPause.hidden = name !== 'none';
  }

  function startGame() {
    audioUnlock();
    lbResetEntry();
    reset();
    S.mode = 'play';
    showScreen('none');
    sfx.start();
    say('GO CHASE!', '#ffd84a');
    last = performance.now();
  }

  function pauseGame() {
    if (S.mode !== 'play') return;
    S.mode = 'pause'; releaseInputs();
    showScreen('pause');
    if (rumbleG && AC) rumbleG.gain.setTargetAtTime(0, AC.currentTime, 0.05);
  }
  function resumeGame() {
    if (S.mode !== 'pause') return;
    audioUnlock();
    S.mode = 'play'; truck.inv = Math.max(truck.inv, 0.8);
    showScreen('none'); last = performance.now();
  }
  function toMenu() {
    S.mode = 'title'; releaseInputs();
    reset(); showScreen('title');
    $('best-title').textContent = best;
    if (rumbleG && AC) rumbleG.gain.setTargetAtTime(0, AC.currentTime, 0.05);
  }

  function endGame() {
    S.mode = 'over';
    var sc = Math.floor(score), isNew = sc > best && sc > 0;
    if (isNew) { best = sc; lsSet(BEST_KEY, String(best)); }
    $('over-title').textContent = causeKey === 'fuel' ? 'Out of Gas!' : causeKey === 'vortex' ? 'Sucked In!' : 'Wipeout!';
    $('over-cause').textContent = CAUSES[causeKey] || 'The storm won this round.';
    $('over-score').textContent = sc;
    $('over-new').hidden = !isNew;
    $('over-best').textContent = best;
    $('over-photos').textContent = photos;
    $('over-shot').textContent = bestShot;
    if ($('over-ef')) $('over-ef').textContent = maxEF;
    showScreen('over');
    lbOnGameOver();
    if (rumbleG && AC) rumbleG.gain.setTargetAtTime(0, AC.currentTime, 0.05);
  }

  /* ----------------------------------------------------------------- input */
  function releaseInputs() { for (var k in keys) keys[k] = false; btn.l = btn.r = btn.u = btn.d = 0; drag = null; syncPads(); }

  var KEYMAP = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typingInField(e)) return;                 // name entry: let the keyboard type
    var k = e.key, dir = KEYMAP[k];
    if (dir) { keys[dir] = true; e.preventDefault(); return; }
    if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      if (S.mode === 'title' || S.mode === 'over') startGame();
      else if (S.mode === 'play') pauseGame();
      else if (S.mode === 'pause') resumeGame();
    } else if (k === 'p' || k === 'P' || k === 'Escape') {
      if (S.mode === 'play') pauseGame(); else if (S.mode === 'pause') resumeGame();
    } else if (k === 'm' || k === 'M') { audioUnlock(); setMuted(!muted); }
  });
  window.addEventListener('keyup', function (e) { var dir = KEYMAP[e.key]; if (dir) { keys[dir] = false; e.preventDefault(); } });

  // drag-to-steer on the canvas
  function canvasPos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (S.mode !== 'play') return;
    if (e.pointerType === 'touch') document.body.classList.add('touch');
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var p = canvasPos(e);
    drag = { id: e.pointerId, sx: p.x, sy: p.y, ox: truck.x, oy: truck.y, tx: truck.x, ty: truck.y };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var p = canvasPos(e);
    drag.tx = clamp(drag.ox + (p.x - drag.sx) * 1.25, 18, W - 18);
    drag.ty = drag.oy + (p.y - drag.sy) * 1.25;
    e.preventDefault();
  });
  function endDrag(e) { if (drag && e.pointerId === drag.id) drag = null; }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('lostpointercapture', endDrag);

  // on-screen pads
  var padBtns = document.querySelectorAll('#touch button');
  function syncPads() { for (var i = 0; i < padBtns.length; i++) padBtns[i].classList.toggle('on', !!btn[padBtns[i].dataset.k]); }
  Array.prototype.forEach.call(padBtns, function (b) {
    var k = b.dataset.k;
    b.addEventListener('pointerdown', function (e) { btn[k] = 1; syncPads(); try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } e.preventDefault(); e.stopPropagation(); });
    var up = function (e) { btn[k] = 0; syncPads(); e.preventDefault(); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', function () { btn[k] = 0; syncPads(); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });

  // UI buttons
  $('btn-play').addEventListener('click', startGame);
  $('btn-again').addEventListener('click', startGame);
  $('btn-resume').addEventListener('click', resumeGame);
  $('btn-restart').addEventListener('click', startGame);
  $('btn-menu').addEventListener('click', toMenu);
  $('btn-menu2').addEventListener('click', toMenu);
  els.bPause.addEventListener('click', pauseGame);
  els.bMute.addEventListener('click', function () { audioUnlock(); setMuted(!muted); });

  // no scrolling / zooming / long-press menus while playing
  document.addEventListener('touchmove', function (e) {
    if (!e.target.closest || !e.target.closest('.panelcard')) e.preventDefault();
  }, { passive: false });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { document.addEventListener(n, function (e) { e.preventDefault(); }); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });
  window.addEventListener('touchstart', function () { document.body.classList.add('touch'); }, { once: true, passive: true });
  if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  // pause when the tab/app is hidden
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseGame(); else last = performance.now();
  });
  window.addEventListener('pagehide', pauseGame);
  window.addEventListener('blur', function () { if (!window.__c605Test) pauseGame(); });

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  /* ------------------------------------------------------------------ loop */
  var last = 0, manual = false, perfMs = 0, frames = 0;
  function tick(dt) {
    var t0 = performance.now();
    if (S.mode !== 'pause' && S.mode !== 'over') update(dt);
    if (S.mode !== 'pause') render();
    perfMs += (performance.now() - t0 - perfMs) * 0.05; frames++;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    if (manual) return;
    var el = now - last;
    if (el < 14.5) return;                 // cap at ~60 fps on 120 Hz screens
    last = now;
    tick(Math.min(el / 1000, 0.05));
  }

  /* --------------------------------------------------------------- startup */
  setMuted(muted);
  if (XMAS) $('xtag').hidden = false;
  $('best-title').textContent = best;
  reset();
  S.mode = 'title';
  showScreen('title');
  resize();
  last = performance.now();
  requestAnimationFrame(loop);
  if (document.fonts && document.fonts.load) { document.fonts.load("20px Rye"); document.fonts.load("14px Oswald"); }

  /* ------------------------------------------------------------ leaderboard */
  // Talks to the Cloudflare Worker in /workspace/chaser605-leaderboard-worker.
  // If LEADERBOARD_API is unset/placeholder or a request fails, the game keeps
  // working and the leaderboard UI says "Leaderboard offline".
  var LB_TIMEOUT = 8000;
  var lbRun = null;          // stats of the run that just ended
  var lbReturn = 'title';    // screen to go back to when closing the leaderboard
  var lbPeriod = 'all';
  var lbCache = { all: null, week: null };
  var lbHighlightId = null;

  function typingInField(e) {
    var el = e.target;
    return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable));
  }

  function lbConfigured() {
    return /^https?:\/\/[^/]+/i.test(LEADERBOARD_API) && !/YOUR-WORKER|example\.workers\.dev/i.test(LEADERBOARD_API);
  }

  function lbFetch(path, opts) {
    opts = opts || {};
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, LB_TIMEOUT);
    var init = { method: opts.method || 'GET', mode: 'cors', cache: 'no-store', credentials: 'omit' };
    if (ctrl) init.signal = ctrl.signal;
    if (opts.body) { init.headers = { 'Content-Type': 'application/json' }; init.body = JSON.stringify(opts.body); }
    return fetch(LEADERBOARD_API + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        clearTimeout(timer);
        return { status: r.status, data: data || {} };
      });
    }, function (err) { clearTimeout(timer); throw err; });
  }

  function lbNormalizeName(v) { return String(v || '').trim().replace(/\s+/g, ' ').toUpperCase(); }
  function lbValidName(n) { return /^[A-Z0-9 _]{3,12}$/.test(n); }

  function lbHex(buf) {
    var b = new Uint8Array(buf), out = '';
    for (var i = 0; i < b.length; i++) out += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return out;
  }
  function lbSign(p) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.reject(new Error('no webcrypto'));
    var msg = ['v1', p.name, p.score, p.duration_ms, p.photos, p.max_ef, p.ts].join('|');
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(LB_CHECKSUM_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return crypto.subtle.sign('HMAC', k, enc.encode(msg)); })
      .then(lbHex);
  }

  function lbEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lbDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try { return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' }); } catch (e) { return ''; }
  }

  function lbRowsHtml(scores, highlightId) {
    var h = '<ol class="lb-list">';
    for (var i = 0; i < scores.length; i++) {
      var r = scores[i], me = highlightId != null && r.id === highlightId;
      var medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(r.rank || i + 1);
      var sub = (r.photos || 0) + ' photo' + (r.photos === 1 ? '' : 's') + ' · EF' + (r.max_ef || 0) + (r.date ? ' · ' + lbDate(r.date) : '');
      h += '<li' + (me ? ' class="me"' : '') + '><span class="lb-rank">' + medal + '</span>' +
        '<span class="lb-name">' + lbEsc(r.name) + '<span class="lb-sub">' + lbEsc(sub) + '</span></span>' +
        '<span class="lb-score">' + Number(r.score).toLocaleString() + '</span></li>';
    }
    return h + '</ol>';
  }

  function lbLoad(period, fresh) {
    if (!lbConfigured()) return Promise.reject(new Error('offline'));
    if (!fresh && lbCache[period]) return Promise.resolve(lbCache[period]);
    var path = period === 'week' ? '/scores/week?limit=20' : '/scores?limit=20';
    return lbFetch(path).then(function (r) {
      if (r.status !== 200 || !r.data.ok || !Array.isArray(r.data.scores)) throw new Error('bad response');
      lbCache[period] = r.data;
      return r.data;
    });
  }

  function lbRenderBoard() {
    var body = $('lb-body');
    var tabs = document.querySelectorAll('.lb-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.period === lbPeriod;
      tabs[i].classList.toggle('on', on); tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (!lbConfigured()) { body.innerHTML = '<p class="lb-offline">📡 Leaderboard offline</p><p class="lb-empty">Online scores are coming soon. Your best score is still saved on this device.</p>'; return; }
    body.innerHTML = '<p class="lb-loading">Loading scores…</p>';
    var period = lbPeriod;
    lbLoad(period, true).then(function (d) {
      if (period !== lbPeriod || els.lb.hidden) return;
      if (!d.scores.length) { body.innerHTML = '<p class="lb-empty">' + (period === 'week' ? 'No scores this week yet — be the first!' : 'No scores yet — be the first!') + '</p>'; return; }
      body.innerHTML = lbRowsHtml(d.scores, lbHighlightId);
      var me = body.querySelector('li.me');
      if (me && me.scrollIntoView) me.scrollIntoView({ block: 'nearest' });
    }, function () {
      if (period !== lbPeriod || els.lb.hidden) return;
      body.innerHTML = '<p class="lb-offline">📡 Leaderboard offline</p><p class="lb-empty">Couldn\'t reach the score server. Try again later.</p>';
    });
  }

  function lbOpen(from) {
    lbReturn = from;
    releaseInputs();
    showScreen('lb');
    lbRenderBoard();
  }
  function lbClose() {
    showScreen(lbReturn === 'over' ? 'over' : 'title');
  }

  function lbMsg(text, kind) {
    var m = $('lb-entry-msg');
    m.textContent = text || '';
    m.className = 'lb-msg' + (kind ? ' ' + kind : '');
  }

  function lbShowEntry(top20) {
    var box = $('lb-entry');
    box.hidden = false;
    box.classList.toggle('top20', !!top20);
    $('lb-entry-h').textContent = top20 ? '🏆 Top-20 score! Add your name' : '🏆 Add your score to the leaderboard';
    $('lb-want').hidden = true;
    var inp = $('lb-name');
    if (!inp.value) inp.value = lbNormalizeName(lsGet(NAME_KEY) || '').slice(0, 12);
    $('lb-submit').disabled = false;
    lbMsg('3–12 letters or numbers', '');
  }

  function lbOnGameOver() {
    var sc = Math.floor(score);
    lbRun = {
      score: sc, duration_ms: Math.round(t * 1000), photos: photos, max_ef: maxEF,
      submitted: false, submitting: false
    };
    lbHighlightId = null;
    $('lb-entry').hidden = true;
    $('lb-want').hidden = true;
    lbMsg('', '');
    if (sc <= 0) return;
    if (!lbConfigured()) {
      // offline: no entry form, just a quiet note
      lbMsg('', '');
      $('lb-want').hidden = false;
      $('lb-want').textContent = '📡 Leaderboard offline';
      $('lb-want').disabled = true;
      return;
    }
    $('lb-want').disabled = false;
    $('lb-want').textContent = '🏆 Add my score to the leaderboard';
    lbLoad('all', true).then(function (d) {
      if (!lbRun || lbRun.submitted || S.mode !== 'over') return;
      var list = d.scores;
      var top20 = list.length < 20 || sc > list[list.length - 1].score;
      if (top20) lbShowEntry(true);
      else $('lb-want').hidden = false;
    }, function () {
      if (!lbRun || S.mode !== 'over') return;
      $('lb-want').hidden = false;
      $('lb-want').textContent = '📡 Leaderboard offline';
      $('lb-want').disabled = true;
    });
  }

  function lbSubmitError(code, data) {
    switch (code) {
      case 'bad_name': return 'Use 3–12 letters, numbers, spaces or _';
      case 'blocked_name': return 'Please choose a family-friendly name';
      case 'rate_limited': return 'Easy, chaser! Try again in ' + (data.retry_after || 20) + ' s';
      case 'stale': return 'That took too long — tap Submit again';
      case 'implausible_score': case 'implausible_photos': case 'implausible_ef': return 'The score server couldn\'t verify this run';
      case 'bad_signature': return 'The score server couldn\'t verify this run';
      default: return '📡 Leaderboard offline — couldn\'t submit';
    }
  }

  function lbSubmit(e) {
    if (e) e.preventDefault();
    if (!lbRun || lbRun.submitted || lbRun.submitting) return;
    var inp = $('lb-name');
    var name = lbNormalizeName(inp.value);
    inp.value = name;
    if (!lbValidName(name)) { lbMsg('Use 3–12 letters, numbers, spaces or _', 'err'); inp.focus(); return; }
    if (!lbConfigured()) { lbMsg('📡 Leaderboard offline', 'err'); return; }
    var payload = {
      name: name, score: lbRun.score, duration_ms: lbRun.duration_ms, photos: lbRun.photos, max_ef: lbRun.max_ef,
      ts: Math.floor(Date.now() / 1000)
    };
    lbRun.submitting = true;
    $('lb-submit').disabled = true;
    lbMsg('Sending…', '');
    lbSign(payload).then(function (sig) {
      payload.sig = sig;
      return lbFetch('/scores', { method: 'POST', body: payload });
    }).then(function (r) {
      lbRun.submitting = false;
      if (r.status === 201 && r.data.ok) {
        lbRun.submitted = true;
        lsSet(NAME_KEY, name);
        lbHighlightId = r.data.id;
        lbCache.all = null; lbCache.week = null;
        $('lb-form').hidden = true;
        inp.disabled = true;
        var rank = r.data.rank, wr = r.data.week_rank;
        lbMsg('✅ On the board! #' + rank + ' all-time' + (wr ? ' · #' + wr + ' this week' : ''), 'ok');
        $('lb-submit').textContent = 'Done';
        try { inp.blur(); } catch (err) { /* ignore */ }
        return;
      }
      $('lb-submit').disabled = false;
      lbMsg(lbSubmitError(r.data && r.data.error, r.data || {}), 'err');
    }, function () {
      lbRun.submitting = false;
      $('lb-submit').disabled = false;
      lbMsg('📡 Leaderboard offline — couldn\'t submit', 'err');
    });
  }

  // reset the entry form when a new run starts
  function lbResetEntry() {
    if (!$('lb-form')) return;
    var inp = $('lb-name');
    if (inp) { inp.disabled = false; }
    $('lb-form').hidden = false;
    if ($('lb-submit')) { $('lb-submit').textContent = 'Submit'; $('lb-submit').disabled = false; }
    if ($('lb-entry')) $('lb-entry').hidden = true;
    if ($('lb-want')) { $('lb-want').hidden = true; $('lb-want').disabled = false; }
    lbRun = null;
  }

  if ($('lb-form')) {
    $('lb-form').addEventListener('submit', lbSubmit);
    $('lb-name').addEventListener('input', function () {
      var v = this.value.toUpperCase().replace(/[^A-Z0-9 _]/g, '');
      if (v !== this.value) this.value = v;
    });
    // iPhone keyboard: keep the name box visible above the keyboard
    var kbFix = function () {
      var vv = window.visualViewport;
      var focused = document.activeElement === $('lb-name');
      var kbOpen = focused && vv && (window.innerHeight - vv.height > 120);
      document.body.classList.toggle('kb', !!kbOpen);
      if (focused) setTimeout(function () { try { $('lb-entry').scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ } }, 60);
    };
    $('lb-name').addEventListener('focus', kbFix);
    $('lb-name').addEventListener('blur', function () { setTimeout(kbFix, 80); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', kbFix);
    $('lb-want').addEventListener('click', function () { if (!this.disabled) lbShowEntry(false); });
    $('btn-lb-title').addEventListener('click', function () { lbOpen('title'); });
    $('btn-lb-over').addEventListener('click', function () { lbOpen('over'); });
    $('btn-lb-close').addEventListener('click', lbClose);
    Array.prototype.forEach.call(document.querySelectorAll('.lb-tab'), function (b) {
      b.addEventListener('click', function () { lbPeriod = b.dataset.period; lbRenderBoard(); });
    });
  }

  // deep link from the site's Game card: game.html#leaderboard opens the leaderboard
  if (/^#leaderboard$/i.test(location.hash) && $('screen-lb')) lbOpen('title');

  // small hook so automated tests (and curious devs) can inspect/step the game
  window.__c605 = {
    get state() {
      return {
        mode: S.mode, score: Math.floor(score), best: best, hull: hull, fuel: fuel, combo: combo, photos: photos, t: t, diff: diff, speed: speed,
        truck: { x: truck.x, y: truck.y }, W: W, H: H, scale: scale, xmas: XMAS, causeKey: causeKey,
        tornadoes: torn.map(function (o) { return { x: o.x, y: o.y, r: o.r, photos: o.photos, charge: o.charge, k: o.k }; }),
        hails: hails.map(function (o) { return { x: o.x, y: o.y, t: o.t, done: o.done }; }),
        bolts: bolts.map(function (o) { return { x: o.x, y: o.y, t: o.t, struck: o.struck }; }),
        debris: debris.map(function (o) { return { x: o.x, y: o.y, age: o.age, L: o.L }; }),
        picks: picks.map(function (o) { return { type: o.type, x: o.x, y: o.y }; }),
        radarT: radarT, nextX: nextX, tornT: tornT, perfMs: perfMs, frames: frames
      };
    },
    step: function (dt) { manual = true; tick(dt); },
    auto: function () { manual = false; last = performance.now(); },
    keys: keys, start: startGame, pause: pauseGame, resume: resumeGame,
    set: function (o) { if ('hull' in o) hull = o.hull; if ('fuel' in o) fuel = o.fuel; if ('t' in o) t = o.t; if ('radarT' in o) radarT = o.radarT; }
  };
})();
