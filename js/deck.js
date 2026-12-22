/* Filmens virkemidler – deck.js (shell)
   Klassisk skript (ingen ES-modul). Eksporterer Film.deck. Eneste modul som initialiserer
   og styrer hovedscenen (Film.stage3d) og klippespilleren (Film.editing). Se PLAN.md §4.4, §4.9, §4.12. */
window.Film = window.Film || {};
(function () {
  'use strict';

  var F = window.Film;
  var doc = document;
  var body;

  var PART_NAMES = {
    apning: 'Åpning', utsnitt: 'Utsnitt', vinkel: 'Kameravinkler', bevegelse: 'Kamerabevegelse',
    komposisjon: 'Komposisjon', lys: 'Lys', klipping: 'Klipping', oppsummering: 'Oppsummering'
  };
  var TYPE_NAMES = { tittel: 'Tittel', tekst: 'Tekst', '3d': '3D', klipp: 'Klipp', pause: 'Pause', oppsummering: 'Oppsummering' };
  var LS_KEY = 'film-virkemidler-deck';
  var STAGE_FADE_MS = 450;
  var FALLBACK_TEXT = '3D-visningen ville ikke starte på denne maskinen. Teksten og oppslagsmodusen virker som vanlig.';

  var params = (function () {
    try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; }
  })();

  /* ---------------- Hjelpere ---------------- */
  function warn(msg, err) { try { console.warn('[Film] ' + msg, err || ''); } catch (e) { /* stille */ } }
  function $(id) { return doc.getElementById(id); }
  function call(obj, name) {
    if (!obj || typeof obj[name] !== 'function') return undefined;
    var args = Array.prototype.slice.call(arguments, 2);
    try { return obj[name].apply(obj, args); } catch (e) { warn(name + ' feilet', e); return undefined; }
  }
  function emit(type, detail) {
    try { doc.dispatchEvent(new CustomEvent(type, { detail: detail, bubbles: false })); } catch (e) { warn('kunne ikke sende ' + type, e); }
  }
  function loadStore() {
    try { var s = window.localStorage.getItem(LS_KEY); return s ? (JSON.parse(s) || {}) : {}; } catch (e) { return {}; }
  }
  function saveStore(patch) {
    try {
      var s = loadStore();
      for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) s[k] = patch[k];
      window.localStorage.setItem(LS_KEY, JSON.stringify(s));
    } catch (e) { /* lagring er valgfritt */ }
  }
  function textOf(el) { return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
  function isTypingTarget(t) {
    if (!t || !t.closest) return false;
    return !!t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) { sec = Math.max(0, Math.ceil(sec)); return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60); }
  function replaceUrl(search, hash) {
    try { history.replaceState(null, '', location.pathname + search + hash); } catch (e) {
      try { if (hash) location.hash = hash; } catch (e2) { /* ignorer */ }
    }
  }
  function currentSearchWith(key, value) {
    var p;
    try { p = new URLSearchParams(location.search); } catch (e) { return location.search; }
    if (value == null) p.delete(key); else p.set(key, value);
    var s = p.toString();
    return s ? '?' + s : '';
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 1800);
  }
  function announce(msg) { var a = $('announce'); if (a) { a.textContent = ''; setTimeout(function () { a.textContent = msg; }, 30); } }

  /* ---------------- Tilstand ---------------- */
  var slides = [];          // alle lysbilder (info-objekter) i DOM-rekkefølge
  var byId = {};
  var run = [];             // aktivt løp i presentasjonsmodus
  var state = {
    mode: 'presentasjon',
    level: 'full',
    index: 0,
    step: 0,
    current: null,          // info for aktivt lysbilde
    overlayOn: true
  };

  var stage = null, stageEl = null, stageActive = false, stageHasShot = false, stageShot = null, stageOffTimer = null;
  var ed = null, mounted = null; // { info, host }
  var speakerWin = null;

  function parseSlides() {
    var els = doc.querySelectorAll('#deck > section.slide');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var frags = Array.prototype.slice.call(el.querySelectorAll('.fragment[data-step]')).map(function (f) {
        return {
          el: f,
          step: parseInt(f.getAttribute('data-step'), 10) || 0,
          shot: f.getAttribute('data-shot') || null,
          variant: f.getAttribute('data-edit-variant') || null,
          labels: f.getAttribute('data-edit-labels') || null,
          label: f.getAttribute('data-label') || textOf(f)
        };
      });
      var steps = 0;
      frags.forEach(function (f) { if (f.step > steps) steps = f.step; });
      var h = el.querySelector('h1, h2');
      var info = {
        el: el, id: el.id, domIndex: i,
        type: el.getAttribute('data-type') || 'tekst',
        part: el.getAttribute('data-part') || 'apning',
        level: el.getAttribute('data-level') || 'kjerne',
        shot: el.getAttribute('data-shot') || null,
        shotLabel: el.getAttribute('data-shot-label') || null,
        edit: el.getAttribute('data-edit') || null,
        editLabels: el.getAttribute('data-edit-labels') || null,
        timer: el.getAttribute('data-timer') || null,
        frags: frags, steps: steps,
        title: textOf(h),
        timerUI: null
      };
      slides.push(info);
      byId[info.id] = info;
    }
    // Gamle id-er fra lysbilder som er slått sammen eller har fått nytt navn: gamle lenker skal fortsatt virke.
    Object.keys(OLD_IDS).forEach(function (old) { if (!byId[old] && byId[OLD_IDS[old]]) byId[old] = byId[OLD_IDS[old]]; });
  }
  var OLD_IDS = {
    'bev-tilt': 'bev-panorering',
    'komp-negativt-rom': 'komp-blikkrom',
    'pause-3-tre-ting': 'pause-3-hukommelsen'
  };

  function buildRun() {
    run = slides.filter(function (s) {
      if (s.level === 'referanse') return false;
      if (s.level === 'fordypning' && state.level === 'kjerne') return false;
      return true;
    });
  }
  function runIndexOf(info) { return run.indexOf(info); }

  function shotAt(info, step) {
    var best = null, bestStep = -1;
    info.frags.forEach(function (f) { if (f.shot && f.step <= step && f.step > bestStep) { best = f.shot; bestStep = f.step; } });
    return best || info.shot || null;
  }
  function fragAttrAt(info, step, key) {
    var best = null, bestStep = 0;
    info.frags.forEach(function (f) { if (f[key] && f.step <= step && f.step > bestStep) { best = f[key]; bestStep = f.step; } });
    return best;
  }
  function variantExactly(info, step) {
    for (var i = 0; i < info.frags.length; i++) if (info.frags[i].step === step && info.frags[i].variant) return info.frags[i].variant;
    return null;
  }

  /* ---------------- Scenen ---------------- */
  function initStage() {
    stageEl = $('stage');
    if (!stageEl) return;
    try {
      var api = F.stage3d;
      if (api && typeof api.isSupported === 'function' && typeof api.initStage === 'function' && api.isSupported()) {
        // ?kvalitet=lav: uten skygger, kantutjevning og (utenom dybdeskarphet-lysbildene) uskarphet.
        // Ellers 'auto': scenen måler bildetiden selv og bytter til lav kvalitet ved behov.
        var q = (params.get('kvalitet') || '').toLowerCase() === 'lav' ? 'low' : 'auto';
        stage = api.initStage(stageEl, { mode: 'continuous', ui: 'minimal', quality: q }) || null;
      }
    } catch (e) { warn('initStage feilet', e); stage = null; }
    if (!stage) {
      stageEl.classList.add('no-webgl');
      var fb = doc.createElement('div');
      fb.className = 'stage-fallback';
      fb.innerHTML = '<div><strong>Ingen 3D-visning</strong>' + FALLBACK_TEXT + '</div>';
      stageEl.appendChild(fb);
    } else {
      // scenen står stille til første lysbilde med shot
      call(stage, 'setActive', false); stageActive = false;
    }
  }

  function applyStageMode() {
    if (!stage) return;
    if (state.mode === 'referanse') { call(stage, 'setUI', 'full'); call(stage, 'setInteractive', true); }
    else { call(stage, 'setUI', 'minimal'); call(stage, 'setInteractive', false); }
    call(stage, 'resize');
  }

  function syncStage(shot, info) {
    var dim = !!(shot && info && info.type === 'pause' && shot === 'hvile' && state.mode === 'presentasjon');
    body.setAttribute('data-stage-dim', dim ? '1' : '0');
    if (shot) {
      body.setAttribute('data-stage', 'on');
      if (stage) {
        clearTimeout(stageOffTimer);
        if (!stageActive) { call(stage, 'setActive', true); stageActive = true; }
        if (!stageHasShot) {
          call(stage, 'goTo', shot, { immediate: true });
        } else if (shot !== stageShot) {
          call(stage, 'goTo', shot);
        }
      }
      stageHasShot = true;
      stageShot = shot;
      updateStageDesc(info);
    } else {
      body.setAttribute('data-stage', 'off');
      stageHasShot = false;
      stageShot = null;
      if (stage) {
        clearTimeout(stageOffTimer);
        stageOffTimer = setTimeout(function () {
          if (!stageHasShot && stageActive) { call(stage, 'setActive', false); stageActive = false; }
        }, STAGE_FADE_MS);
      }
    }
  }
  function forceStageGoTo(shot, info) {
    // brukes av knapper i oppslagsmodus: går alltid til shot, også om det er samme
    if (stageHasShot && shot === stageShot && stage) { call(stage, 'goTo', shot); return; }
    syncStage(shot, info);
  }
  function updateStageDesc(info) {
    var d = $('stage-desc'); if (!d || !info) return;
    var pts = Array.prototype.slice.call(info.el.querySelectorAll('.slide-body li, .slide-body .question, .slide-body .task'))
      .filter(function (e) { return !e.hidden; }).map(textOf).filter(Boolean);
    d.textContent = '3D-illustrasjon til «' + info.title + '»' + (pts.length ? ': ' + pts.join('. ') : '.');
  }

  /* ---------------- Klippespilleren ---------------- */
  function initEditing() {
    try {
      if (F.editing && typeof F.editing.initEditing === 'function') ed = F.editing.initEditing(null, F.stage3d) || null;
    } catch (e) { warn('initEditing feilet', e); ed = null; }
  }

  function hostOf(info) { return info.el.querySelector('[data-edit-host]'); }

  function clearFallback(host) {
    if (host && host.getAttribute('data-fallback') === '1') { host.innerHTML = ''; host.removeAttribute('data-fallback'); }
  }
  function renderEditFallback(host, info) {
    if (!host) return;
    host.innerHTML = '';
    host.setAttribute('data-fallback', '1');
    var box = doc.createElement('div');
    box.className = 'edit-fallback';
    var p = doc.createElement('p');
    p.textContent = 'Klippedemoen ville ikke starte her. Slik er den bygd opp:';
    box.appendChild(p);
    var desc = info.el.querySelector('.ref .demo-desc');
    if (desc) box.appendChild(desc.cloneNode(true));
    host.appendChild(box);
  }

  function mountEditing(info, variant) {
    var host = hostOf(info);
    if (!host) return;
    if (mounted && mounted.host === host) return;
    unmountEditing();
    clearFallback(host);
    host.classList.add('is-mounted');
    var ok = false;
    if (ed) {
      var opts = { autoplay: false };
      if (variant) opts.variant = variant;
      ok = call(ed, 'mount', info.edit, host, opts) === true;
    }
    if (!ok) { renderEditFallback(host, info); mounted = { info: info, host: host, fallback: true }; return; }
    mounted = { info: info, host: host, fallback: false };
    // hovedscenen skal stå stille mens en demo er montert
    if (stage && stageActive && !stageHasShot) { clearTimeout(stageOffTimer); call(stage, 'setActive', false); stageActive = false; }
    // én delt spiller: sett etiketter eksplisitt ved hver montering
    var labelsOn = info.editLabels !== 'off' ||
      (state.mode === 'referanse' && info.el.classList.contains('is-revealed'));
    call(ed, 'setLabels', labelsOn);
  }
  function unmountEditing() {
    if (!mounted) return;
    if (!mounted.fallback) call(ed, 'unmount');
    mounted.host.classList.remove('is-mounted');
    clearFallback(mounted.host);
    var launch = mounted.info.el.querySelector('.edit-launch .btn');
    if (launch) launch.textContent = 'Spill demoen';
    mounted = null;
  }

  function syncEditingForStep(info, step, slideChanged) {
    if (state.mode !== 'presentasjon') return;
    if (slideChanged) {
      if (mounted && mounted.info !== info) unmountEditing();
      if (info.edit) mountEditing(info, fragAttrAt(info, step, 'variant'));
    } else if (info.edit && mounted && mounted.info === info && !mounted.fallback) {
      var v = variantExactly(info, step);
      if (v) call(ed, 'setVariant', v);
    }
    if (info.edit && mounted && !mounted.fallback && info.editLabels === 'off') {
      var lblOn = fragAttrAt(info, step, 'labels') === 'on';
      call(ed, 'setLabels', lblOn);
      call(ed, 'setTopView', lblOn);   // fasit: vis også plantegningen (finn-feilen)
    }
  }

  /* ---------------- Tidtaker ---------------- */
  var timer = { info: null, phases: [], phase: 0, total: 0, remaining: 0, running: false, last: 0, iv: null, done: false };
  var soundOn = true;

  function buildTimerUI(info) {
    var host = info.el.querySelector('[data-timer-ui]');
    if (!host || !info.timer) return;
    var R = 46, C = 2 * Math.PI * R;
    host.innerHTML =
      '<div class="timer-ring"><svg viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle class="track" cx="50" cy="50" r="' + R + '" fill="none" stroke-width="6"></circle>' +
      '<circle class="prog" cx="50" cy="50" r="' + R + '" fill="none" stroke-width="6" stroke-linecap="round" ' +
      'stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="0"></circle></svg>' +
      '<div class="timer-time" role="timer" aria-live="off"><span class="t-val">00:00</span><span class="timer-phase"></span></div></div>' +
      '<div class="timer-buttons"><button type="button" class="btn t-toggle">Start</button>' +
      '<button type="button" class="btn t-reset">Nullstill</button></div>' +
      '<span class="timer-key">T: start/pause</span>';
    info.timerUI = {
      root: host, C: C,
      prog: host.querySelector('.prog'), val: host.querySelector('.t-val'),
      phase: host.querySelector('.timer-phase'), toggle: host.querySelector('.t-toggle')
    };
    host.querySelector('.t-toggle').addEventListener('click', function (e) { e.stopPropagation(); if (timer.info === info) toggleTimer(); });
    host.querySelector('.t-reset').addEventListener('click', function (e) { e.stopPropagation(); if (timer.info === info) resetTimer(); });
  }

  function syncTimer(info, step, slideChanged) {
    if (!info.timer) {
      if (timer.info) stopTimer();
      timer.info = null;
      return;
    }
    var phases = info.timer.split(',').map(function (x) { return Math.max(1, parseFloat(x) || 60); });
    var phase = Math.min(step, phases.length - 1);
    if (slideChanged || timer.info !== info || phase !== timer.phase) {
      stopTimer();
      timer.info = info; timer.phases = phases; timer.phase = phase;
      timer.total = phases[phase]; timer.remaining = timer.total; timer.done = false;
      renderTimer();
    }
    // marker aktiv fase i lista
    var lis = info.el.querySelectorAll('.phases li[data-phase]');
    for (var i = 0; i < lis.length; i++) lis[i].classList.toggle('is-current', parseInt(lis[i].getAttribute('data-phase'), 10) === phase);
  }
  function renderTimer() {
    var info = timer.info; if (!info || !info.timerUI) { postSpeaker(); return; }
    var ui = info.timerUI;
    var frac = timer.total ? timer.remaining / timer.total : 0;
    ui.prog.setAttribute('stroke-dashoffset', (ui.C * (1 - frac)).toFixed(2));
    ui.val.textContent = fmtTime(timer.remaining);
    ui.phase.textContent = timer.phases.length > 1 ? 'Fase ' + (timer.phase + 1) + ' av ' + timer.phases.length : '';
    ui.toggle.textContent = timer.running ? 'Pause' : (timer.remaining < timer.total && timer.remaining > 0 ? 'Fortsett' : 'Start');
    ui.root.classList.toggle('is-done', timer.done);
    postSpeaker();
  }
  function tick() {
    var now = Date.now();
    timer.remaining -= (now - timer.last) / 1000;
    timer.last = now;
    if (timer.remaining <= 0) {
      timer.remaining = 0; timer.running = false; timer.done = true;
      clearInterval(timer.iv); timer.iv = null;
      beep();
      announce('Tiden er ute.');
    }
    renderTimer();
  }
  function toggleTimer() {
    if (!timer.info) { toast('Dette lysbildet har ingen tidtaker'); return; }
    if (timer.running) {
      timer.running = false; clearInterval(timer.iv); timer.iv = null;
    } else {
      if (timer.remaining <= 0) { timer.remaining = timer.total; timer.done = false; }
      timer.running = true; timer.last = Date.now();
      ensureAudio();
      timer.iv = setInterval(tick, 250);
    }
    renderTimer();
  }
  function resetTimer() {
    if (!timer.info) return;
    stopTimer();
    timer.remaining = timer.total; timer.done = false;
    renderTimer();
  }
  function stopTimer() { timer.running = false; if (timer.iv) clearInterval(timer.iv); timer.iv = null; }

  var audioCtx = null;
  function ensureAudio() {
    if (!soundOn || audioCtx) return;
    try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); } catch (e) { audioCtx = null; }
  }
  function beep() {
    if (!soundOn || !audioCtx) return;
    try {
      var t0 = audioCtx.currentTime;
      [0, 0.28].forEach(function (off) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(0.12, t0 + off + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.22);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t0 + off); o.stop(t0 + off + 0.25);
      });
    } catch (e) { /* lyd er valgfritt */ }
  }

  /* ---------------- Visning i presentasjonsmodus ---------------- */
  function updateFragments(info, step) {
    var all = state.mode === 'referanse';
    var cur = -1;
    info.frags.forEach(function (f) { if (f.step <= step && f.step > cur) cur = f.step; });
    info.frags.forEach(function (f) {
      var vis = all || f.step <= step;
      f.el.classList.toggle('is-visible', vis);
      f.el.classList.toggle('is-current', !all && f.step === cur);
    });
  }

  function show(index, step, direction) {
    if (!run.length) return;
    index = Math.max(0, Math.min(run.length - 1, index));
    var info = run[index];
    step = Math.max(0, Math.min(info.steps, step));
    var prev = state.current;
    var slideChanged = prev !== info;

    if (slideChanged && prev) { prev.el.classList.remove('is-active'); prev.el.setAttribute('aria-hidden', 'true'); }
    info.el.classList.add('is-active');
    info.el.removeAttribute('aria-hidden');
    state.current = info; state.index = index; state.step = step;
    updateFragments(info, step);
    updateChrome();

    var shot = shotAt(info, step);
    if (slideChanged) {
      emit('slidechange', {
        id: info.id, type: info.type, shot: shot, edit: info.edit,
        index: index, total: run.length, direction: direction, slideEl: info.el, mode: state.mode
      });
      announce(info.title);
      replaceUrl(location.search, '#' + info.id);
      saveStore({ last: info.id });
      updateNotesDrawer();
    } else {
      emit('slidestep', {
        id: info.id, step: step, total: info.steps, shot: shot,
        variant: variantExactly(info, step), direction: direction >= 0 ? 1 : -1
      });
    }
    syncStage(shot, info);
    syncEditingForStep(info, step, slideChanged);
    syncTimer(info, step, slideChanged);
    if (slideChanged) updateOverviewCurrent();
    postSpeaker();
  }

  function next() {
    if (state.mode !== 'presentasjon') return;
    var info = state.current;
    if (info && state.step < info.steps) show(state.index, state.step + 1, 1);
    else if (state.index < run.length - 1) show(state.index + 1, 0, 1);
  }
  function prev() {
    if (state.mode !== 'presentasjon') return;
    var info = state.current;
    if (info && state.step > 0) show(state.index, state.step - 1, -1);
    else if (state.index > 0) { var p = run[state.index - 1]; show(state.index - 1, p.steps, -1); }
  }
  function first() { show(0, 0, 0); }
  function last() { show(run.length - 1, 0, 0); }

  function resolveInRun(info) {
    // finn lysbildet selv, eller nærmeste etterfølgende i løpet
    var i = runIndexOf(info);
    if (i >= 0) return i;
    for (var k = info.domIndex + 1; k < slides.length; k++) { var j = runIndexOf(slides[k]); if (j >= 0) return j; }
    for (var m = info.domIndex - 1; m >= 0; m--) { var n = runIndexOf(slides[m]); if (n >= 0) return n; }
    return 0;
  }

  function goToId(id) {
    var info = byId[id];
    if (!info) { warn('ukjent lysbilde: ' + id); return false; }
    if (state.mode === 'referanse') { scrollToSlide(info, true); return true; }
    if (info.level === 'referanse') { setMode('referanse', info); toast('Dette finnes bare i oppslagsmodus'); return true; }
    if (info.level === 'fordypning' && state.level === 'kjerne') { setLevel('full'); toast('Fordypning er slått på (D slår av)'); }
    var idx = resolveInRun(info);
    if (run[idx] === state.current) return true;
    show(idx, 0, 0);
    return true;
  }

  /* ---------------- Krom ---------------- */
  var progressSegs = [];
  function buildProgress() {
    var host = $('progress'); if (!host) return;
    host.innerHTML = ''; progressSegs = [];
    var parts = [];
    run.forEach(function (s, i) {
      var last = parts[parts.length - 1];
      if (!last || last.part !== s.part) { last = { part: s.part, start: i, count: 0 }; parts.push(last); }
      last.count++;
    });
    parts.forEach(function (p) {
      var b = doc.createElement('button');
      b.type = 'button'; b.className = 'progress-seg';
      b.style.flexGrow = String(p.count);
      b.setAttribute('aria-label', PART_NAMES[p.part] || p.part);
      b.innerHTML = '<span class="fill"></span><span class="tip">' + (PART_NAMES[p.part] || p.part) + '</span>';
      b.addEventListener('click', function (e) { e.stopPropagation(); show(p.start, 0, 0); });
      host.appendChild(b);
      progressSegs.push({ el: b, fill: b.querySelector('.fill'), start: p.start, count: p.count });
    });
  }
  function updateChrome() {
    var c = $('counter'); if (c) c.textContent = (state.index + 1) + ' / ' + run.length;
    progressSegs.forEach(function (seg) {
      var done = Math.max(0, Math.min(seg.count, state.index - seg.start + 1));
      seg.fill.style.width = (done / seg.count * 100) + '%';
      var cur = state.index >= seg.start && state.index < seg.start + seg.count;
      seg.el.classList.toggle('is-current', cur);
      if (cur) seg.el.setAttribute('aria-current', 'step'); else seg.el.removeAttribute('aria-current');
    });
  }

  /* ---------------- Notater ---------------- */
  var drawerOpen = false;
  function updateNotesDrawer() {
    if (!drawerOpen || !state.current) return;
    var n = state.current.el.querySelector('.notes');
    $('notes-title').textContent = state.current.title;
    $('notes-content').innerHTML = n ? n.innerHTML : '<p>Dette lysbildet har ingen notater.</p>';
  }
  function toggleNotes() {
    if (state.mode === 'referanse') {
      var on = body.getAttribute('data-notes') === 'on';
      body.setAttribute('data-notes', on ? 'off' : 'on');
      toast(on ? 'Talenotater skjult' : 'Talenotater vises');
      return;
    }
    drawerOpen = !drawerOpen;
    $('notes-drawer').hidden = !drawerOpen;
    updateNotesDrawer();
  }
  function openSpeakerWindow() {
    var url = location.pathname + '?notater=1';
    try {
      speakerWin = window.open(url, 'film-notater', 'width=960,height=720');
      if (!speakerWin) toast('Nettleseren stoppet notatvinduet. Trykk N for å se notatene her i stedet.');
      else setTimeout(postSpeaker, 600);
    } catch (e) { toast('Notatvinduet lot seg ikke åpne. Trykk N for å se notatene her i stedet.'); }
  }
  function postSpeaker() {
    if (!speakerWin || speakerWin.closed || !state.current) return;
    try {
      speakerWin.postMessage({
        source: 'film-deck', type: 'state', id: state.current.id, step: state.step, steps: state.current.steps,
        index: state.index, total: run.length,
        next: run[state.index + 1] ? run[state.index + 1].id : null,
        timer: timer.info ? { remaining: timer.remaining, running: timer.running } : null
      }, '*');
    } catch (e) { /* ignorer */ }
  }

  /* ---------------- Oversikt ---------------- */
  var ovCards = [];
  function buildOverview() {
    var grid = $('overview-grid'); if (!grid) return;
    grid.innerHTML = ''; ovCards = [];
    var sec = null, list = null, lastPart = null;
    slides.forEach(function (s) {
      if (s.level === 'referanse') return;
      if (s.part !== lastPart) {
        sec = doc.createElement('section'); sec.className = 'ov-part';
        sec.innerHTML = '<h3>' + (PART_NAMES[s.part] || s.part) + '</h3>';
        list = doc.createElement('div'); list.className = 'ov-grid';
        sec.appendChild(list); grid.appendChild(sec); lastPart = s.part;
      }
      var ri = runIndexOf(s);
      var b = doc.createElement('button');
      b.type = 'button';
      b.className = 'ov-card' + (s.type === 'pause' ? ' is-pause' : '') + (ri < 0 ? ' is-out' : '');
      var tags = '<span class="tag' + (s.type === 'pause' ? ' t-pause' : '') + '">' + (TYPE_NAMES[s.type] || s.type) + '</span>';
      if (s.level === 'fordypning') tags += '<span class="tag t-f">Fordypning</span>';
      b.innerHTML = '<span class="ov-num">' + (ri >= 0 ? (ri + 1) : '–') + '</span><span class="ov-title"></span><span class="ov-tags">' + tags + '</span>';
      b.querySelector('.ov-title').textContent = s.title;
      b.addEventListener('click', function () {
        closeOverlays();
        if (ri < 0 && s.level === 'fordypning') { setLevel('full'); }
        goToId(s.id);
      });
      list.appendChild(b);
      ovCards.push({ el: b, info: s });
    });
  }
  function updateOverviewCurrent() {
    ovCards.forEach(function (c) { c.el.classList.toggle('is-current', c.info === state.current); });
  }

  /* ---------------- Overlegg (oversikt/hjelp/svart) ---------------- */
  var lastFocus = null;
  function openOverlay(id) {
    closeOverlays();
    var o = $(id); if (!o) return;
    lastFocus = doc.activeElement;
    o.hidden = false;
    if (id === 'overview') {
      updateOverviewCurrent();
      var cur = o.querySelector('.ov-card.is-current') || o.querySelector('.ov-card');
      if (cur) { cur.focus(); try { cur.scrollIntoView({ block: 'center' }); } catch (e) { /* */ } }
    } else {
      var btn = o.querySelector('[data-close]'); if (btn) btn.focus();
      var hl = $('help-level'); if (hl) hl.textContent = state.level === 'kjerne' ? 'kjerneløp (fordypning av)' : 'fullt løp (med fordypning)';
    }
  }
  function closeOverlays() {
    var any = false;
    ['overview', 'help'].forEach(function (id) { var o = $(id); if (o && !o.hidden) { o.hidden = true; any = true; } });
    if (any && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { /* */ } }
    return any;
  }
  function overlayOpen() { return ['overview', 'help'].some(function (id) { var o = $(id); return o && !o.hidden; }); }
  function toggleBlack() { var b = $('blackout'); b.hidden = !b.hidden; }

  /* ---------------- Nivå (fordypning) ---------------- */
  function setLevel(level) {
    if (level !== 'kjerne') level = 'full';
    if (level === state.level) return;
    var cur = state.current;
    state.level = level;
    saveStore({ level: level });
    buildRun(); buildProgress(); buildOverview();
    if (state.mode === 'presentasjon' && cur) {
      var idx = resolveInRun(cur);
      if (run[idx] === cur) { state.index = idx; updateChrome(); updateOverviewCurrent(); postSpeaker(); }
      else show(idx, 0, 0);
    }
  }
  function toggleLevel() {
    if (state.mode === 'referanse') { toast('Oppslagsmodus viser alltid alle lysbildene'); return; }
    setLevel(state.level === 'kjerne' ? 'full' : 'kjerne');
    toast(state.level === 'kjerne' ? 'Fordypning er av, kjerneløp (' + run.length + ' lysbilder)' : 'Fordypning er på, fullt løp (' + run.length + ' lysbilder)');
  }

  /* ---------------- Fullskjerm ---------------- */
  function toggleFullscreen() {
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
      } else {
        var el = doc.documentElement;
        var p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
        if (p && p.catch) p.catch(function () { toast('Fullskjerm virker ikke her'); });
      }
    } catch (e) { toast('Fullskjerm virker ikke her'); }
  }

  /* ---------------- Stage-taster ---------------- */
  var VIEWS = ['split', 'camera', 'overview'];
  var VIEW_NAMES = { split: 'Delt visning', camera: 'Kamerabilde', overview: 'Oversikt' };
  function cycleView() {
    if (!stage) { toast('3D-visningen er ikke tilgjengelig'); return; }
    var cur = call(stage, 'getView') || 'split';
    var nxt = VIEWS[(VIEWS.indexOf(cur) + 1) % VIEWS.length];
    call(stage, 'setView', nxt);
    toast(VIEW_NAMES[nxt]);
  }
  function toggleGuides() {
    if (!stage) return;
    state.overlayOn = !state.overlayOn;
    call(stage, 'setOverlay', state.overlayOn ? null : { enabled: false });
    toast(state.overlayOn ? 'Hjelpelinjer på' : 'Hjelpelinjer av');
  }

  /* =========================================================
     OPPSLAGSMODUS
     ========================================================= */
  var refBuilt = false, io = null, visible = new Set(), refActive = null, refRaf = 0, refOverride = {};
  var tocLinks = {};

  function buildRefUI() {
    if (refBuilt) return; refBuilt = true;
    slides.forEach(function (s) {
      var head = s.el.querySelector('.slide-head');
      var h = head && head.querySelector('h1, h2');
      if (h && !head.querySelector('.anchor')) {
        if (s.level === 'fordypning') { var bd = doc.createElement('span'); bd.className = 'badge'; bd.textContent = 'Fordypning'; h.insertAdjacentElement('afterend', bd); }
        var a = doc.createElement('button');
        a.type = 'button'; a.className = 'anchor'; a.textContent = '#';
        a.setAttribute('aria-label', 'Kopier lenke til «' + s.title + '»');
        a.addEventListener('click', function () { copyLink(s); });
        (s.el.querySelector('.badge') || h).insertAdjacentElement('afterend', a);
      }
      // 3D-knapper
      var shotFrags = s.frags.filter(function (f) { return f.shot; });
      if (s.shot) {
        var tools = doc.createElement('div'); tools.className = 'ref-tools';
        var mk = function (label, shot, step) {
          var b = doc.createElement('button'); b.type = 'button'; b.className = 'btn btn-small';
          b.textContent = label; b.setAttribute('aria-pressed', 'false');
          b.addEventListener('click', function () {
            refOverride[s.id] = shot;
            Array.prototype.forEach.call(tools.querySelectorAll('.btn'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
            forceStageGoTo(shot, s);
            emit('slidestep', { id: s.id, step: step, total: s.steps, shot: shot, variant: null, direction: 1 });
          });
          tools.appendChild(b);
        };
        mk(s.shotLabel ? 'Vis i 3D: ' + s.shotLabel : 'Vis i 3D', s.shot, 0);
        shotFrags.forEach(function (f) { mk(f.label || ('Trinn ' + f.step), f.shot, f.step); });
        s.el.querySelector('.slide-body').insertAdjacentElement('afterend', tools);
      }
      // Pause: «Vis svar»
      if (s.type === 'pause' && s.el.querySelector('.answer')) {
        var t2 = s.el.querySelector('.ref-tools');
        if (!t2) { t2 = doc.createElement('div'); t2.className = 'ref-tools'; s.el.querySelector('.slide-body').insertAdjacentElement('afterend', t2); }
        var rv = doc.createElement('button'); rv.type = 'button'; rv.className = 'btn btn-small btn-primary';
        rv.textContent = 'Vis svar'; rv.setAttribute('aria-expanded', 'false');
        rv.addEventListener('click', function () {
          var on = s.el.classList.toggle('is-revealed');
          rv.textContent = on ? 'Skjul svar' : 'Vis svar';
          rv.setAttribute('aria-expanded', on ? 'true' : 'false');
          if (s.editLabels === 'off' && mounted && mounted.info === s && !mounted.fallback) { call(ed, 'setLabels', on); call(ed, 'setTopView', on); }
        });
        t2.appendChild(rv);
      }
      // Klipp: «Spill demoen»
      var host = hostOf(s);
      if (s.edit && host) {
        var wrap = doc.createElement('div'); wrap.className = 'edit-launch';
        var pb = doc.createElement('button'); pb.type = 'button'; pb.className = 'btn btn-small btn-primary'; pb.textContent = 'Spill demoen';
        pb.addEventListener('click', function () {
          if (mounted && mounted.info === s) { unmountEditing(); return; }
          mountEditing(s, null);
          if (mounted && mounted.info === s) pb.textContent = 'Lukk demoen';
        });
        wrap.appendChild(pb);
        host.insertAdjacentElement('beforebegin', wrap);
      }
    });
    buildToc();
    var search = $('ref-search');
    if (search) search.addEventListener('input', function () { filterRef(search.value); });
    $('btn-toc').addEventListener('click', function () { toggleToc(); });
    $('btn-to-deck').addEventListener('click', function () { setMode('presentasjon'); });
  }

  function buildToc() {
    var toc = $('toc'); if (!toc) return;
    toc.innerHTML = '';
    var lastPart = null, ul = null;
    slides.forEach(function (s) {
      if (s.part !== lastPart) {
        var h = doc.createElement('h3'); h.textContent = PART_NAMES[s.part] || s.part; toc.appendChild(h);
        ul = doc.createElement('ul'); toc.appendChild(ul); lastPart = s.part;
      }
      var li = doc.createElement('li');
      var a = doc.createElement('a'); a.href = '#' + s.id; a.textContent = s.title;
      if (s.type === 'pause') { var tg = doc.createElement('span'); tg.className = 'tag t-pause'; tg.textContent = 'Pause'; a.appendChild(tg); }
      if (s.level === 'fordypning') { var tf = doc.createElement('span'); tf.className = 'tag t-f'; tf.textContent = 'F'; tf.title = 'Fordypning'; a.appendChild(tf); }
      a.addEventListener('click', function (e) {
        e.preventDefault();
        toggleToc(false);
        scrollToSlide(s, true);
      });
      li.appendChild(a); ul.appendChild(li);
      tocLinks[s.id] = a;
    });
  }
  function toggleToc(force) {
    var toc = $('toc'), btn = $('btn-toc');
    var open = typeof force === 'boolean' ? force : toc.hidden;
    toc.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { var cur = toc.querySelector('a.is-current') || toc.querySelector('a'); if (cur) cur.focus(); }
  }
  function filterRef(q) {
    q = (q || '').trim().toLowerCase();
    var n = 0;
    slides.forEach(function (s) {
      var hit = !q || (s.title + ' ' + textOf(s.el.querySelector('.slide-body')) + ' ' + textOf(s.el.querySelector('.ref'))).toLowerCase().indexOf(q) >= 0;
      s.el.classList.toggle('is-filtered', !hit);
      if (tocLinks[s.id]) tocLinks[s.id].parentNode.hidden = !hit;
      if (hit) n++;
    });
    $('ref-count').textContent = q ? (n === 1 ? '1 treff' : n + ' treff') : '';
    scheduleRefUpdate();
  }
  function copyLink(s) {
    var url = location.href.split('#')[0].split('?')[0] + '?modus=referanse#' + s.id;
    var done = function () { toast('Lenken er kopiert'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { replaceUrl(location.search, '#' + s.id); toast('Lenken står nå i adressefeltet'); });
        return;
      }
    } catch (e) { /* fall gjennom */ }
    replaceUrl(location.search, '#' + s.id); toast('Lenken står nå i adressefeltet');
  }

  function scrollToSlide(info, smooth) {
    if (info.el.classList.contains('is-filtered')) { $('ref-search').value = ''; filterRef(''); }
    try { info.el.scrollIntoView({ block: 'start', behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' }); }
    catch (e) { info.el.scrollIntoView(); }
    replaceUrl(location.search, '#' + info.id);
  }
  function reducedMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  function startRefObserver() {
    if (io || !('IntersectionObserver' in window)) { scheduleRefUpdate(); return; }
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visible.add(en.target); else visible.delete(en.target);
        if (!en.isIntersecting && mounted && mounted.info.el === en.target) unmountEditing();
      });
      scheduleRefUpdate();
    }, { threshold: [0, 0.1, 0.5, 1] });
    slides.forEach(function (s) { io.observe(s.el); });
    window.addEventListener('scroll', scheduleRefUpdate, { passive: true });
    window.addEventListener('resize', scheduleRefUpdate);
  }
  function stopRefObserver() {
    if (io) { io.disconnect(); io = null; }
    visible.clear();
    window.removeEventListener('scroll', scheduleRefUpdate);
    window.removeEventListener('resize', scheduleRefUpdate);
    refActive = null;
  }
  function scheduleRefUpdate() {
    if (refRaf || state.mode !== 'referanse') return;
    refRaf = requestAnimationFrame(function () { refRaf = 0; refUpdate(); });
  }
  function readingCenter() {
    // midten av den delen av vinduet som ikke er dekket av topplinje/scene
    var top = 56;
    if (window.innerWidth < 1100 && stageEl) { var r = stageEl.getBoundingClientRect(); top = Math.max(top, r.bottom); }
    return { top: top, center: (top + window.innerHeight) / 2 };
  }
  function refUpdate() {
    if (state.mode !== 'referanse') return;
    var rc = readingCenter(), c = rc.center;
    var cands = visible.size ? Array.from(visible) : slides.map(function (s) { return s.el; });
    var best = null, bestD = Infinity, bestShot = null, bestShotD = Infinity;
    cands.forEach(function (el) {
      var info = byId[el.id]; if (!info || el.classList.contains('is-filtered')) return;
      var r = el.getBoundingClientRect();
      if (r.height === 0) return;
      var d = (c >= r.top && c <= r.bottom) ? 0 : Math.min(Math.abs(r.top - c), Math.abs(r.bottom - c));
      if (d < bestD) { bestD = d; best = info; }
      if (info.shot && d < bestShotD) { bestShotD = d; bestShot = info; }
    });
    if (best && best !== refActive) {
      var prevA = refActive;
      refActive = best;
      state.current = best;
      var dir = prevA ? (best.domIndex > prevA.domIndex ? 1 : -1) : 0;
      Object.keys(tocLinks).forEach(function (k) { tocLinks[k].classList.toggle('is-current', k === best.id); });
      emit('slidechange', {
        id: best.id, type: best.type, shot: best.shot ? (refOverride[best.id] || best.shot) : null, edit: best.edit,
        index: best.domIndex, total: slides.length, direction: dir, slideEl: best.el, mode: 'referanse'
      });
      saveStore({ last: best.id });
      if (drawerOpen) updateNotesDrawer();
    }
    var near = bestShot && bestShotD < window.innerHeight * 0.45 ? bestShot : null;
    if (near) syncStage(refOverride[near.id] || near.shot, near);
    else if (stageHasShot) syncStage(null, null);
  }

  /* ---------------- Modus ---------------- */
  function setMode(mode, focusInfo) {
    if (mode !== 'referanse') mode = 'presentasjon';
    if (mode === state.mode) return;
    closeOverlays();
    unmountEditing();
    if (timer.info) stopTimer();
    var from = focusInfo || state.current;
    state.mode = mode;
    body.setAttribute('data-mode', mode);
    replaceUrl(currentSearchWith('modus', mode === 'referanse' ? 'referanse' : null), from ? '#' + from.id : '');

    if (mode === 'referanse') {
      if (drawerOpen) { drawerOpen = false; $('notes-drawer').hidden = true; }
      buildRefUI();
      slides.forEach(function (s) { updateFragments(s, s.steps); s.el.removeAttribute('aria-hidden'); });
      applyStageMode();
      stageHasShot = stageHasShot && !!stage; // behold kontinuitet om scenen var på
      refActive = null;
      if (from) { try { from.el.scrollIntoView({ block: 'start' }); } catch (e) { /* */ } }
      startRefObserver();
      scheduleRefUpdate();
    } else {
      stopRefObserver();
      toggleToc(false);
      body.removeAttribute('data-notes');
      slides.forEach(function (s) { s.el.classList.remove('is-active', 'is-revealed'); });
      applyStageMode();
      try { window.scrollTo(0, 0); } catch (e) { /* */ }
      var target = from || run[0];
      state.current = null;
      show(resolveInRun(target), 0, 0);
      slides.forEach(function (s) { if (s !== state.current) { s.el.setAttribute('aria-hidden', 'true'); updateFragments(s, 0); } });
    }
    emit('modechange', { mode: mode });
  }

  /* ---------------- Tastatur, klikk, sveip ---------------- */
  function onKey(e) {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (isTypingTarget(e.target)) { if (e.key === 'Escape' && state.mode === 'referanse') e.target.blur(); return; }
    var k = e.key;
    var lower = k && k.length === 1 ? k.toLowerCase() : k;

    if (k === 'Escape') {
      var closed = closeOverlays();
      if (!$('blackout').hidden) { $('blackout').hidden = true; closed = true; }
      if (drawerOpen) { toggleNotes(); closed = true; }
      if (state.mode === 'referanse' && !$('toc').hidden) { toggleToc(false); closed = true; }
      if (closed) e.preventDefault();
      return;
    }
    if (k === '?' || lower === 'h') { e.preventDefault(); if (!$('help').hidden) closeOverlays(); else openOverlay('help'); return; }
    if (overlayOpen()) {
      if (lower === 'o' && !$('overview').hidden) { e.preventDefault(); closeOverlays(); }
      return; // la tab/enter/piler virke inne i overlegget
    }

    var inPres = state.mode === 'presentasjon';
    var onControl = e.target && e.target.closest && e.target.closest('button, a, summary, [role="button"]');

    switch (lower) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown':
        if (!inPres) return; e.preventDefault(); next(); return;
      case ' ':
        if (!inPres || onControl) return; e.preventDefault(); next(); return;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp':
        if (!inPres) return; e.preventDefault(); prev(); return;
      case 'Home': if (!inPres) return; e.preventDefault(); first(); return;
      case 'End': if (!inPres) return; e.preventDefault(); last(); return;
      case 'r': e.preventDefault(); setMode(inPres ? 'referanse' : 'presentasjon'); return;
      case 'n':
        e.preventDefault();
        if (e.shiftKey) openSpeakerWindow(); else toggleNotes();
        return;
      case 'o': if (!inPres) return; e.preventDefault(); openOverlay('overview'); return;
      case 'd': e.preventDefault(); toggleLevel(); return;
      case 'f': e.preventDefault(); toggleFullscreen(); return;
      case 'b': if (!inPres) return; e.preventDefault(); toggleBlack(); return;
      case 't':
        if (!inPres) return; e.preventDefault();
        if (e.shiftKey) resetTimer(); else toggleTimer();
        return;
      case 'v': e.preventDefault(); cycleView(); return;
      case 'g': e.preventDefault(); toggleGuides(); return;
      case 'm': e.preventDefault(); if (stage) call(stage, 'replayMove'); return;
      default: return; // P, Enter, 1–9 og L tilhører editing.js
    }
  }

  function onDeckClick(e) {
    if (state.mode !== 'presentasjon' || e.button !== 0) return;
    if (e.target.closest('a, button, input, select, textarea, summary, details, label, .edit-host, .timer, [data-edit-host]')) return;
    var sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return;
    next();
  }

  var touch = null;
  function onTouchStart(e) {
    if (state.mode !== 'presentasjon' || e.touches.length !== 1) { touch = null; return; }
    if (e.target.closest && e.target.closest('.edit-host, .overlay, .notes-drawer, #stage')) { touch = null; return; }
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  }
  function onTouchEnd(e) {
    if (!touch) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    var quick = Date.now() - touch.t < 800;
    touch = null;
    if (quick && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { if (dx < 0) next(); else prev(); }
  }

  function onHashChange() {
    var id = decodeURIComponent((location.hash || '').slice(1));
    if (!id || !byId[id]) return;
    if (state.mode === 'referanse') { scrollToSlide(byId[id], false); return; }
    if (state.current && state.current.id === id) return;
    goToId(id);
  }

  function onMessage(e) {
    var d = e.data;
    if (!d || d.source !== 'film-speaker') return;
    if (d.type === 'hello') { speakerWin = e.source || speakerWin; postSpeaker(); }
    else if (d.type === 'nav') { if (d.dir > 0) next(); else prev(); }
    else if (d.type === 'timer') { toggleTimer(); }
  }

  /* ---------------- Notatvindu (?notater=1) ---------------- */
  function initSpeaker() {
    body.setAttribute('data-mode', 'notater');
    var sp = $('speaker'); sp.hidden = false;
    var opener = window.opener;
    var clock = $('sp-clock');
    var tickClock = function () { var d = new Date(); clock.textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
    tickClock(); setInterval(tickClock, 10000);
    var send = function (msg) { msg.source = 'film-speaker'; try { if (opener && !opener.closed) opener.postMessage(msg, '*'); } catch (e) { /* */ } };
    window.addEventListener('message', function (e) {
      var d = e.data; if (!d || d.source !== 'film-deck' || d.type !== 'state') return;
      var info = byId[d.id]; if (!info) return;
      $('sp-title').textContent = info.title;
      $('sp-pos').textContent = (d.index + 1) + ' / ' + d.total;
      $('sp-step').textContent = d.steps ? 'Trinn ' + d.step + ' av ' + d.steps : '';
      var n = info.el.querySelector('.notes');
      $('sp-notes').innerHTML = n ? n.innerHTML : '<p>Dette lysbildet har ingen notater.</p>';
      var nx = d.next && byId[d.next];
      $('sp-next').textContent = nx ? nx.title : '(slutt)';
      $('sp-timer').textContent = d.timer ? 'Tidtaker ' + fmtTime(d.timer.remaining) + (d.timer.running ? '' : ' (pause)') : '';
      doc.title = 'Notater · ' + info.title;
    });
    $('sp-prev').addEventListener('click', function () { send({ type: 'nav', dir: -1 }); });
    $('sp-nextbtn').addEventListener('click', function () { send({ type: 'nav', dir: 1 }); });
    doc.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].indexOf(e.key) >= 0) { e.preventDefault(); send({ type: 'nav', dir: 1 }); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].indexOf(e.key) >= 0) { e.preventDefault(); send({ type: 'nav', dir: -1 }); }
      else if (e.key === 't' || e.key === 'T') { send({ type: 'timer' }); }
    });
    send({ type: 'hello' });
    if (!opener) $('sp-title').textContent = 'Gå til presentasjonen og trykk Shift+N for å åpne notatvinduet.';
  }

  /* ---------------- Oppstart ---------------- */
  function init() {
    body = doc.body;
    doc.documentElement.classList.add('js');
    parseSlides();
    if (!slides.length) { warn('fant ingen lysbilder'); return; }

    var stored = loadStore();
    var nivaParam = params.get('niva');
    state.level = nivaParam === 'kjerne' ? 'kjerne' : (nivaParam === 'full' ? 'full' : (stored.level === 'kjerne' ? 'kjerne' : 'full'));
    if (stored.sound === false) soundOn = false;

    if (params.get('notater') === '1') { initSpeaker(); exportApi(); return; }

    buildRun();
    slides.forEach(buildTimerUI);
    buildProgress();
    buildOverview();
    initStage();
    initEditing();

    // Lyttere
    doc.addEventListener('keydown', onKey);
    $('deck').addEventListener('click', onDeckClick);
    doc.addEventListener('touchstart', onTouchStart, { passive: true });
    doc.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('message', onMessage);
    $('btn-prev').addEventListener('click', function (e) { e.stopPropagation(); prev(); });
    $('btn-next').addEventListener('click', function (e) { e.stopPropagation(); next(); });
    Array.prototype.forEach.call(doc.querySelectorAll('.overlay [data-close]'), function (b) { b.addEventListener('click', closeOverlays); });
    Array.prototype.forEach.call(doc.querySelectorAll('.overlay'), function (o) {
      o.addEventListener('click', function (e) { if (e.target === o) closeOverlays(); });
    });
    $('blackout').addEventListener('click', toggleBlack);
    var snd = $('opt-sound');
    if (snd) { snd.checked = soundOn; snd.addEventListener('change', function () { soundOn = snd.checked; saveStore({ sound: soundOn }); if (soundOn) ensureAudio(); }); }
    Array.prototype.forEach.call(doc.querySelectorAll('[data-action="referanse"]'), function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); setMode('referanse', byId['tittel']); });
    });

    // Startlysbilde
    var hashId = decodeURIComponent((location.hash || '').slice(1));
    var startInfo = byId[hashId] || (stored.last && byId[stored.last]) || run[0];
    var wantRef = params.get('modus') === 'referanse';

    slides.forEach(function (s) { s.el.setAttribute('aria-hidden', 'true'); });
    if (wantRef) {
      // gå via presentasjonsoppsett så tilstanden er komplett, men uten å vise scenen
      state.current = startInfo;
      state.index = Math.max(0, resolveInRun(startInfo));
      body.setAttribute('data-mode', 'presentasjon');
      state.mode = 'presentasjon';
      setMode('referanse', startInfo);
      if (!byId[hashId]) { try { window.scrollTo(0, 0); } catch (e) { /* */ } }
    } else {
      applyStageMode();
      if (startInfo.level === 'referanse') startInfo = run[0];
      if (byId[hashId] === startInfo && startInfo.level === 'fordypning' && state.level === 'kjerne') { state.level = 'full'; buildRun(); buildProgress(); buildOverview(); }
      show(resolveInRun(startInfo), 0, 0);
    }
    if (params.get('notater') === 'skuff') toggleNotes();
    prepHeadings(); fitHeadings();
    window.addEventListener('resize', scheduleFit);
    doc.addEventListener('modechange', scheduleFit);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fitHeadings, function () { /* */ });
    exportApi();
  }

  /* Overskrifter i den smale venstrespalten (3D- og klippelysbilder): hold ord med bindestrek
     samlet og krymp skriften litt hvis et langt ord ellers ville stikke ut av spalten. */
  var fitTimer = null;
  function prepHeadings() {
    Array.prototype.forEach.call(doc.querySelectorAll('.slide[data-type="3d"] .slide-head h2, .slide[data-edit] .slide-head h2'), function (h) {
      if (h.getAttribute('data-fit')) return;
      h.setAttribute('data-fit', '1');
      Array.prototype.slice.call(h.childNodes).forEach(function (n) {
        if (n.nodeType !== 3 || n.nodeValue.indexOf('-') < 0) return;
        var frag = doc.createDocumentFragment();
        n.nodeValue.split(/(\S*-\S*)/).forEach(function (part, i) {
          if (!part) return;
          if (i % 2) { var sp = doc.createElement('span'); sp.style.whiteSpace = 'nowrap'; sp.textContent = part; frag.appendChild(sp); }
          else frag.appendChild(doc.createTextNode(part));
        });
        h.replaceChild(frag, n);
      });
    });
  }
  function fitHeadings() {
    Array.prototype.forEach.call(doc.querySelectorAll('h2[data-fit]'), function (h) {
      h.style.fontSize = '';
      if (state.mode !== 'presentasjon' || !h.clientWidth) return;
      var size = parseFloat(getComputedStyle(h).fontSize), min = size * 0.6, guard = 0;
      while (h.scrollWidth > h.clientWidth + 1 && size > min && guard++ < 20) {
        size *= 0.94; h.style.fontSize = size.toFixed(1) + 'px';
      }
    });
  }
  function scheduleFit() { clearTimeout(fitTimer); fitTimer = setTimeout(fitHeadings, 120); }

  function exportApi() {
    F.deck = {
      goTo: function (id) { return goToId(id); },
      next: next,
      prev: prev,
      getState: function () {
        var c = state.current;
        return {
          mode: state.mode, level: state.level,
          id: c ? c.id : null, index: state.mode === 'referanse' ? (c ? c.domIndex : 0) : state.index,
          total: state.mode === 'referanse' ? slides.length : run.length,
          step: state.step, steps: c ? c.steps : 0,
          shot: stageShot, edit: c ? c.edit : null
        };
      },
      setMode: function (m) { setMode(m); },
      stage: stage,
      editing: ed
    };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
