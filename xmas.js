/* =====================================================================
   Chaser 605 — Holiday add-on (Santa Tracker + snowy Christmas theme)
   Self-contained: remove this file, xmas.css and their two tags in
   index.html (plus the 3-line location event in main.js) to revert.
   Turns on automatically Dec 1 – Jan 6 (visitor's local date).
   Preview overrides:  ?xmas=on  force on,  ?xmas=off  force off,
                       ?xmasdate=2026-12-24T21:00  pretend it's that local time.
   ===================================================================== */
(function () {
  'use strict';

  var qs = new URLSearchParams(location.search);
  var FORCE = (qs.get('xmas') || '').toLowerCase();
  var FAKE_NOW = qs.get('xmasdate');

  function now() {
    if (FAKE_NOW) {
      var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(FAKE_NOW); // bare date = local noon
      var d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(FAKE_NOW);
      if (!isNaN(d)) return d;
    }
    return new Date();
  }
  function inSeason(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return m === 12 || (m === 1 && day <= 6);
  }
  var enabled = FORCE === 'on' || FORCE === '1' ? true : FORCE === 'off' || FORCE === '0' ? false : inSeason(now());
  if (!enabled) return;

  var esc = function (s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.documentElement.classList.add('xmas');
  document.body.classList.add('xmas');

  /* ---------------- Santa Tracker markup (inserted above the hero) ---------------- */
  var tracker = document.createElement('section');
  tracker.id = 'santa';
  tracker.className = 'santa-tracker';
  tracker.setAttribute('aria-labelledby', 'santa-title');
  tracker.innerHTML =
    '<div class="santa-card">' +
      '<p class="santa-kicker">🎄 Holiday special · for fun, not official tracking 🎄</p>' +
      '<h2 id="santa-title" class="rye santa-title">Santa Tracker</h2>' +
      '<p class="santa-sub">Counting down to the big sleigh launch · <span id="santa-tz"></span></p>' +
      '<div id="santa-phase" class="santa-phase" aria-live="polite"></div>' +
      '<div class="santa-clocks">' +
        '<div class="santa-clock" id="clock-takeoff">' +
          '<h3>🛷 Santa\'s takeoff</h3>' +
          '<p class="santa-when" id="when-takeoff"></p>' +
          '<div class="cd" role="timer" aria-label="Countdown to Santa\'s takeoff"></div>' +
        '</div>' +
        '<div class="santa-clock" id="clock-xmas">' +
          '<h3>🎁 Christmas Day</h3>' +
          '<p class="santa-when" id="when-xmas"></p>' +
          '<div class="cd" role="timer" aria-label="Countdown to Christmas Day"></div>' +
        '</div>' +
      '</div>' +
      '<div class="sleigh" id="sleigh">' +
        '<h3 class="sleigh-h">🤠 Sleigh weather &amp; Santa intercept forecast</h3>' +
        '<p class="sleigh-place">📍 <span id="sleigh-place">Finding your spot…</span></p>' +
        '<div class="sleigh-grid">' +
          '<div class="sleigh-box" id="sleigh-now"><p class="muted">Checking the sleigh-lane weather…</p></div>' +
          '<div class="sleigh-box" id="sleigh-eve"><p class="muted">Checking the Christmas Eve outlook…</p></div>' +
        '</div>' +
        '<p class="fine sleigh-fine" id="sleigh-src"></p>' +
      '</div>' +
      '<div class="santa-links">' +
        '<a class="btn santa-btn santa-btn-norad" href="https://www.noradsanta.org/" target="_blank" rel="noopener">🎅 NORAD Tracks Santa <span aria-hidden="true">↗</span></a>' +
        '<a class="btn santa-btn santa-btn-google" href="https://santatracker.google.com/" target="_blank" rel="noopener">🎄 Google Santa Tracker <span aria-hidden="true">↗</span></a>' +
      '</div>' +
      '<p class="fine santa-fine">Our countdown is just a holiday clock — it doesn\'t follow Santa. The live sleigh tracking comes from the official <a href="https://www.noradsanta.org/" target="_blank" rel="noopener">NORAD Tracks Santa</a> and <a href="https://santatracker.google.com/" target="_blank" rel="noopener">Google Santa Tracker</a> sites on Christmas Eve (they open in a new tab). Sleigh-weather notes use real local forecasts, purely for fun.</p>' +
    '</div>';
  var main = document.getElementById('top');
  if (main && main.parentNode) main.parentNode.insertBefore(tracker, main);
  else document.body.insertBefore(tracker, document.body.firstChild);

  // Nav link
  var navLinks = document.querySelector('.nav nav');
  if (navLinks) {
    var a = document.createElement('a');
    a.href = '#santa'; a.className = 'xmas-navlink'; a.textContent = '🎅 Santa';
    navLinks.insertBefore(a, navLinks.firstChild);
  }

  /* ---------------- Countdown ---------------- */
  // Season year: in January we're still in the season that began the previous December.
  var t0 = now();
  var seasonYear = t0.getMonth() === 0 ? t0.getFullYear() - 1 : t0.getFullYear();
  // NORAD's own countdown targets 9:00 AM on Dec 24 in the visitor's local time; we match it.
  var TAKEOFF = new Date(seasonYear, 11, 24, 9, 0, 0);
  var XMAS = new Date(seasonYear, 11, 25, 0, 0, 0);
  var XMAS_END = new Date(seasonYear, 11, 26, 0, 0, 0);

  var tzName = '';
  try {
    tzName = (new Intl.DateTimeFormat([], { timeZoneName: 'short' }).formatToParts(t0).filter(function (p) { return p.type === 'timeZoneName'; })[0] || {}).value || '';
  } catch (e) { tzName = ''; }
  document.getElementById('santa-tz').textContent = 'your local time' + (tzName ? ' (' + tzName + ')' : '');
  document.getElementById('when-takeoff').textContent = 'Dec 24 · 9:00 AM' + (tzName ? ' ' + tzName : '');
  document.getElementById('when-xmas').textContent = 'Dec 25 · midnight' + (tzName ? ' ' + tzName : '');

  function parts(ms) {
    ms = Math.max(0, ms);
    var s = Math.floor(ms / 1000);
    return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function cdHTML(ms) {
    var p = parts(ms);
    return [['Days', p.d], ['Hrs', p.h], ['Min', p.m], ['Sec', p.s]].map(function (x) {
      return '<span class="cd-unit"><b>' + pad(x[1]) + '</b><small>' + x[0] + '</small></span>';
    }).join('');
  }

  var phaseEl = document.getElementById('santa-phase');
  var cdTakeoff = document.querySelector('#clock-takeoff .cd');
  var cdXmas = document.querySelector('#clock-xmas .cd');
  var clocks = document.querySelector('.santa-clocks');
  var lastPhase = null;

  function tick() {
    var n = now(), phase;
    if (n < TAKEOFF) phase = 'before';
    else if (n < XMAS_END) phase = 'enroute';
    else phase = 'after';

    if (phase !== lastPhase) {
      lastPhase = phase;
      tracker.setAttribute('data-phase', phase);
      var sub = document.querySelector('.santa-sub');
      if (sub) sub.firstChild.nodeValue = phase === 'before' ? 'Counting down to the big sleigh launch · ' : phase === 'enroute' ? 'Christmas Eve & Christmas Day · ' : 'Holiday season · ';
      if (phase === 'before') {
        phaseEl.innerHTML = '';
        clocks.hidden = false;
      } else if (phase === 'enroute') {
        clocks.hidden = true;
        phaseEl.innerHTML = '<p class="santa-big rye">🎅 Santa is en route! 🛷</p>' +
          '<p class="santa-phase-text">The sleigh is making its rounds. Follow Santa live on the official trackers below' +
          (n < XMAS ? ' — and hang on, Christmas is <strong id="xmas-left"></strong> away!' : ' — Merry Christmas! 🎄') + '</p>';
      } else {
        clocks.hidden = true;
        phaseEl.innerHTML = '<p class="santa-big rye">🎄 Santa made it home to the North Pole! 🎅</p>' +
          '<p class="santa-phase-text">Thanks for chasing along. See y\'all next Christmas Eve!</p>';
      }
    }
    if (phase === 'before') {
      cdTakeoff.innerHTML = cdHTML(TAKEOFF - n);
      cdXmas.innerHTML = cdHTML(XMAS - n);
    } else if (phase === 'enroute' && n < XMAS) {
      var xl = document.getElementById('xmas-left');
      if (xl) { var p = parts(XMAS - n); xl.textContent = (p.d ? p.d + 'd ' : '') + p.h + 'h ' + pad(p.m) + 'm'; }
    }
  }
  tick();
  setInterval(tick, 1000);

  /* ---------------- Sleigh weather (Open-Meteo, fallback NWS) ---------------- */
  var SF = { lat: 43.5446, lon: -96.7311, place: 'Sioux Falls, SD' };
  var loc = null, locTimer = null, wxToken = 0;
  var placeEl = document.getElementById('sleigh-place');

  function fetchT(url, ms, headers) {
    var ctrl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: headers || undefined }).then(function (r) {
      clearTimeout(t);
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }, function (e) { clearTimeout(t); throw e; });
  }
  var cToF = function (c) { return c == null ? null : Math.round(c * 9 / 5 + 32); };
  var kmhToMph = function (k) { return k == null ? null : Math.round(k * 0.621371); };
  var mToMi = function (m) { return m == null ? null : m / 1609.344; };
  function dirName(d) { if (d == null) return ''; return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16]; }
  var WMO = { 0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Icy fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Rain showers', 81: 'Rain showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };
  function wmoIcon(c) {
    if (c == null) return '🌡️';
    if (c === 0 || c === 1) return '☀️'; if (c === 2) return '⛅'; if (c === 3) return '☁️';
    if (c === 45 || c === 48) return '🌫️';
    if (c >= 71 && c <= 77 || c === 85 || c === 86) return '🌨️';
    if (c >= 95) return '⛈️';
    if (c >= 51) return '🌧️';
    return '🌡️';
  }
  function textIcon(t) {
    t = (t || '').toLowerCase();
    if (/thunder/.test(t)) return '⛈️'; if (/snow|flurr|blizzard/.test(t)) return '🌨️'; if (/fog|mist/.test(t)) return '🌫️';
    if (/rain|drizzle|shower/.test(t)) return '🌧️'; if (/partly|mostly sunny|mostly clear/.test(t)) return '⛅';
    if (/cloud|overcast/.test(t)) return '☁️'; if (/clear|sunny|fair/.test(t)) return '☀️'; return '🌡️';
  }
  // Classify flying conditions for the sleigh from {desc, wind, gust, visMi, tempF}
  function sleighRating(w) {
    var d = (w.desc || '').toLowerCase();
    var gust = w.gust != null ? w.gust : w.wind;
    if (/thunder/.test(d) || /freezing rain|ice pellets|sleet|blizzard/.test(d) || (gust != null && gust >= 40))
      return { cls: 'hold', badge: '🔴 SLEIGH GROUNDED', note: 'Rough skies. Even Santa would circle and wait for this to blow through — check the radar before heading out.' };
    if (/fog|mist/.test(d) || (w.visMi != null && w.visMi < 2))
      return { cls: 'bumpy', badge: '🟡 RUDOLPH ON POINT', note: 'Low visibility in the sleigh lane. Good thing Rudolph\'s nose is basically a headlight.' };
    if ((gust != null && gust >= 25) || /heavy snow/.test(d))
      return { cls: 'bumpy', badge: '🟡 BUMPY SLEIGH RIDE', note: 'Gusty or heavy weather up there. Hang on to the reins (and your hot cocoa).' };
    if (/snow|flurr/.test(d))
      return { cls: 'go', badge: '🟢 GO — WHITE CHRISTMAS STYLE', note: 'Snow in the air and steady winds: picture-perfect sleigh weather. Watch for slippery rooftops!' };
    return { cls: 'go', badge: '🟢 SLEIGH LANES CLEAR', note: 'Good flying weather for reindeer. Clear enough to spot a sleigh if you look up at the right moment.' };
  }
  function fmtWind(w) {
    if (w.wind == null && w.gust == null) return '';
    var s = '💨 ' + (w.dir ? w.dir + ' ' : '') + (w.wind != null ? w.wind + ' mph' : 'wind --');
    if (w.gust != null && (w.wind == null || w.gust > w.wind)) s += ' (gusts ' + w.gust + ')';
    return s;
  }
  function condLine(w) {
    var bits = [];
    if (w.tempF != null) bits.push('🌡️ ' + w.tempF + '°F' + (w.feelsF != null && Math.abs(w.feelsF - w.tempF) >= 3 ? ' (feels ' + w.feelsF + '°)' : ''));
    var wind = fmtWind(w); if (wind) bits.push(wind);
    if (w.visMi != null) bits.push('👁️ Vis ' + (w.visMi >= 10 ? '10+' : w.visMi.toFixed(1)) + ' mi');
    return bits.join(' · ');
  }

  function omNow(lat, lon) {
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility' +
      '&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=auto';
    return fetchT(url, 9000).then(function (j) {
      var c = j.current; if (!c) throw new Error('no current');
      return {
        src: 'Open-Meteo', icon: wmoIcon(c.weather_code), desc: WMO[c.weather_code] || '',
        tempF: c.temperature_2m == null ? null : Math.round(c.temperature_2m),
        feelsF: c.apparent_temperature == null ? null : Math.round(c.apparent_temperature),
        wind: c.wind_speed_10m == null ? null : Math.round(c.wind_speed_10m),
        gust: c.wind_gusts_10m == null ? null : Math.round(c.wind_gusts_10m),
        dir: dirName(c.wind_direction_10m), visMi: mToMi(c.visibility)
      };
    });
  }

  // Christmas Eve night window: Dec 24 6 PM – Dec 25 6 AM, local to the place.
  var EVE_START = seasonYear + '-12-24T18:00', EVE_END = seasonYear + '-12-25T06:00';
  function omEve(lat, lon) {
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&hourly=temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,visibility,precipitation_probability' +
      '&start_hour=' + EVE_START + '&end_hour=' + EVE_END +
      '&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=auto';
    return fetchT(url, 9000).then(function (j) {
      var h = j.hourly; if (!h || !h.time || !h.time.length) throw new Error('no hours');
      var idx = [];
      h.time.forEach(function (t, i) { if (t >= EVE_START && t <= EVE_END && h.temperature_2m[i] != null) idx.push(i); });
      if (idx.length < 6) throw new Error('eve not in range');
      var temps = idx.map(function (i) { return h.temperature_2m[i]; });
      var gusts = idx.map(function (i) { return h.wind_gusts_10m[i]; }).filter(function (v) { return v != null; });
      var winds = idx.map(function (i) { return h.wind_speed_10m[i]; }).filter(function (v) { return v != null; });
      var vis = idx.map(function (i) { return h.visibility[i]; }).filter(function (v) { return v != null; });
      var pop = idx.map(function (i) { return h.precipitation_probability[i]; }).filter(function (v) { return v != null; });
      // Most "interesting" sky: pick the worst code seen in the window for the description.
      var codes = idx.map(function (i) { return h.weather_code[i]; }).filter(function (v) { return v != null; });
      var worst = codes.length ? Math.max.apply(null, codes) : null;
      var common = codes.length ? mode(codes) : null;
      return {
        src: 'Open-Meteo', icon: wmoIcon(worst != null && worst >= 51 ? worst : common),
        desc: describeCodes(common, worst),
        loF: Math.round(Math.min.apply(null, temps)), hiF: Math.round(Math.max.apply(null, temps)),
        wind: winds.length ? Math.round(avg(winds)) : null, gust: gusts.length ? Math.round(Math.max.apply(null, gusts)) : null,
        visMi: vis.length ? mToMi(Math.min.apply(null, vis)) : null,
        pop: pop.length ? Math.max.apply(null, pop) : null
      };
    });
  }
  function avg(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
  function mode(a) { var c = {}, best = a[0]; a.forEach(function (v) { c[v] = (c[v] || 0) + 1; if (c[v] > (c[best] || 0)) best = v; }); return best; }
  function describeCodes(common, worst) {
    var base = WMO[common] || '';
    if (worst != null && worst !== common && worst >= 51) return base + ', with ' + (WMO[worst] || '').toLowerCase() + ' at times';
    return base;
  }

  // NWS fallback (US only)
  function nwsPoint(lat, lon) {
    return fetchT('https://api.weather.gov/points/' + (+lat).toFixed(4) + ',' + (+lon).toFixed(4), 9000, { Accept: 'application/geo+json' }).then(function (p) { return p.properties; });
  }
  function nwsNow(lat, lon) {
    return nwsPoint(lat, lon).then(function (p) {
      return fetchT(p.observationStations, 9000, { Accept: 'application/geo+json' }).then(function (st) {
        var ids = st.features.slice(0, 3).map(function (s) { return s.properties.stationIdentifier; });
        var tryNext = function (i) {
          if (i >= ids.length) throw new Error('no obs');
          return fetchT('https://api.weather.gov/stations/' + ids[i] + '/observations/latest', 9000, { Accept: 'application/geo+json' }).then(function (o) {
            if (!o.properties || o.properties.temperature.value == null) return tryNext(i + 1);
            return o.properties;
          }, function () { return tryNext(i + 1); });
        };
        return tryNext(0);
      });
    }).then(function (o) {
      var feels = o.windChill && o.windChill.value != null ? o.windChill.value : null;
      return {
        src: 'National Weather Service', icon: textIcon(o.textDescription), desc: o.textDescription || '',
        tempF: cToF(o.temperature.value), feelsF: cToF(feels),
        wind: kmhToMph(o.windSpeed.value), gust: kmhToMph(o.windGust && o.windGust.value),
        dir: o.windSpeed.value ? dirName(o.windDirection.value) : '', visMi: mToMi(o.visibility && o.visibility.value)
      };
    });
  }
  function nwsEve(lat, lon) {
    return nwsPoint(lat, lon).then(function (p) {
      return fetchT(p.forecastHourly, 9000, { Accept: 'application/geo+json' });
    }).then(function (f) {
      var per = (f.properties.periods || []).filter(function (x) {
        var t = x.startTime.slice(0, 16); // local time at the place, e.g. 2026-12-24T18:00
        return t >= EVE_START && t <= EVE_END;
      });
      if (per.length < 6) throw new Error('eve not in NWS hourly range');
      var temps = per.map(function (x) { return x.temperature; });
      var winds = per.map(function (x) { var m = String(x.windSpeed || '').match(/(\d+)(?:\s*to\s*(\d+))?/); return m ? +(m[2] || m[1]) : null; }).filter(function (v) { return v != null; });
      var texts = per.map(function (x) { return x.shortForecast || ''; });
      var snowy = texts.filter(function (t) { return /snow|flurr/i.test(t); })[0];
      var stormy = texts.filter(function (t) { return /thunder|freezing|sleet|ice/i.test(t); })[0];
      var desc = stormy || snowy || mode(texts);
      var pop = per.map(function (x) { return x.probabilityOfPrecipitation && x.probabilityOfPrecipitation.value; }).filter(function (v) { return v != null; });
      return {
        src: 'National Weather Service', icon: textIcon(desc), desc: desc,
        loF: Math.min.apply(null, temps), hiF: Math.max.apply(null, temps),
        wind: winds.length ? Math.round(avg(winds)) : null, gust: null, visMi: null,
        pop: pop.length ? Math.max.apply(null, pop) : null
      };
    });
  }

  function renderNow(w) {
    var r = sleighRating(w);
    document.getElementById('sleigh-now').innerHTML =
      '<h4>🛷 Sleigh weather right now</h4>' +
      '<p class="sleigh-badge ' + r.cls + '">' + r.badge + '</p>' +
      '<p class="sleigh-cond">' + w.icon + ' ' + esc(w.desc || 'Conditions') + '</p>' +
      '<p class="sleigh-meta">' + esc(condLine(w)) + '</p>' +
      '<p class="sleigh-note">' + esc(r.note) + '</p>';
  }
  function renderEve(e) {
    var el = document.getElementById('sleigh-eve');
    if (!e) {
      el.innerHTML = '<h4>🎅 Santa intercept forecast · Christmas Eve night</h4>' +
        '<p class="sleigh-badge pending">🔭 OUTLOOK NOT OUT YET</p>' +
        '<p class="sleigh-note">Christmas Eve night (Dec 24, 6 PM – Dec 25, 6 AM) is still beyond the forecast range, so we\'re not guessing. Check back the week of Christmas for the intercept forecast.</p>';
      return;
    }
    var r = sleighRating({ desc: e.desc, wind: e.wind, gust: e.gust, visMi: e.visMi });
    var temp = e.loF === e.hiF ? e.loF + '°F' : e.loF + '–' + e.hiF + '°F';
    var meta = ['🌡️ ' + temp];
    if (e.wind != null) meta.push('💨 Wind ' + (e.gust != null ? 'gusts to ' + e.gust : 'up to ' + e.wind) + ' mph');
    if (e.pop != null) meta.push('☔ Precip chance ' + Math.round(e.pop) + '%');
    if (e.visMi != null) meta.push('👁️ Vis ' + (e.visMi >= 10 ? '10+' : e.visMi.toFixed(1)) + ' mi');
    el.innerHTML = '<h4>🎅 Santa intercept forecast · Christmas Eve night</h4>' +
      '<p class="sleigh-badge ' + r.cls + '">' + r.badge + '</p>' +
      '<p class="sleigh-cond">' + e.icon + ' ' + esc(e.desc || 'Forecast') + '</p>' +
      '<p class="sleigh-meta">' + esc(meta.join(' · ')) + '</p>' +
      '<p class="sleigh-note">' + esc(interceptNote(r.cls)) + '</p>';
  }
  function interceptNote(cls) {
    if (cls === 'hold') return 'Stormy Christmas Eve in the forecast. Set up the intercept from the window — hot cocoa recommended.';
    if (cls === 'bumpy') return 'Could be a bumpy night for the sleigh. Bundle up if you\'re staking out the sky.';
    return 'Looks like good sleigh-spotting weather. Stake out the sky on Christmas Eve night!';
  }

  function loadSleigh() {
    if (!loc) return;
    var token = ++wxToken, lat = loc.lat, lon = loc.lon;
    var srcs = {};
    omNow(lat, lon).catch(function () { return nwsNow(lat, lon); }).then(function (w) {
      if (token !== wxToken) return;
      srcs.now = w.src; renderNow(w); setSrc();
    }).catch(function () {
      if (token !== wxToken) return;
      document.getElementById('sleigh-now').innerHTML = '<h4>🛷 Sleigh weather right now</h4><p class="sleigh-note">The sleigh-weather report blew away. Check the Weather Report below.</p>';
    });
    omEve(lat, lon).catch(function () { return nwsEve(lat, lon); }).then(function (e) {
      if (token !== wxToken) return;
      srcs.eve = e.src; renderEve(e); setSrc();
    }).catch(function () {
      if (token !== wxToken) return;
      renderEve(null);
    });
    function setSrc() {
      var s = [];
      if (srcs.now) s.push('right now: ' + srcs.now);
      if (srcs.eve) s.push('Christmas Eve: ' + srcs.eve);
      var links = { 'Open-Meteo': '<a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>', 'National Weather Service': '<a href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>' };
      document.getElementById('sleigh-src').innerHTML = s.length ? 'Weather data — ' + s.map(function (x) { var i = x.indexOf(': '); return esc(x.slice(0, i + 2)) + (links[x.slice(i + 2)] || esc(x.slice(i + 2))); }).join(' · ') + '. Forecasts are estimates, for fun only.' : '';
    }
  }

  function setLoc(lat, lon, how, place) {
    clearTimeout(locTimer);
    var changed = !loc || Math.abs(loc.lat - lat) > 0.01 || Math.abs(loc.lon - lon) > 0.01;
    loc = { lat: lat, lon: lon, how: how };
    setPlaceLabel(place || (how === 'default' ? SF.place : 'your area'), how);
    if (changed) loadSleigh();
  }
  function setPlaceLabel(place, how) {
    var tag = how === 'ip' ? ' (approx.)' : how === 'default' ? ' (default)' : '';
    placeEl.textContent = place + tag;
  }
  // Location comes from the site's existing flow (device GPS -> IP lookup -> Sioux Falls) in main.js.
  document.addEventListener('chaser605:location', function (e) {
    var d = e.detail || {}; if (d.lat == null || d.lon == null) return;
    setLoc(+d.lat, +d.lon, d.how, d.place);
  });
  document.addEventListener('chaser605:place', function (e) {
    var d = e.detail || {}; if (d.place && loc) setPlaceLabel(d.place, d.how);
  });
  locTimer = setTimeout(function () { if (!loc) setLoc(SF.lat, SF.lon, 'default', SF.place); }, 12000);

  /* ---------------- Falling snow (one lightweight canvas) ---------------- */
  if (!reduceMotion) startSnow();
  function startSnow() {
    var cv = document.createElement('canvas');
    cv.className = 'xmas-snowfall';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    var W = 0, H = 0, dpr = 1, flakes = [], raf = null, last = 0;

    // Pre-rendered soft flake sprite (cheaper than shadows per flake).
    var sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
    var sctx = sprite.getContext('2d');
    var g = sctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = g; sctx.fillRect(0, 0, 32, 32);

    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var target = Math.round(Math.min(110, Math.max(35, W * H / 16000)));
      while (flakes.length < target) flakes.push(flake(true));
      if (flakes.length > target) flakes.length = target;
    }
    function flake(initial) {
      var r = 1.2 + Math.random() * 3.2;
      return { x: Math.random() * W, y: initial ? Math.random() * H : -10, r: r, vy: 18 + r * 12 + Math.random() * 12, sway: 8 + Math.random() * 22, ph: Math.random() * Math.PI * 2, sp: 0.4 + Math.random() * 0.8, a: 0.45 + Math.random() * 0.5 };
    }
    function frame(ts) {
      raf = null;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt; f.ph += f.sp * dt;
        var x = f.x + Math.sin(f.ph) * f.sway;
        if (f.y - f.r > H) { flakes[i] = flake(false); continue; }
        var s = f.r * 3.2;
        ctx.globalAlpha = f.a;
        ctx.drawImage(sprite, x - s / 2, f.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    function play() { if (raf == null && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }
    function pause() { if (raf != null) { cancelAnimationFrame(raf); raf = null; } }
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 150); });
    document.addEventListener('visibilitychange', function () { document.hidden ? pause() : play(); });
    resize(); play();
  }
})();
