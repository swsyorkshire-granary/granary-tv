// Granary TV – new design. Reuses the listings code (guide.js) and the library code (library.js);
// this file replaces only how things are drawn: an info panel on top, a simple grid (7pm–midnight by default)
// and a Library tab. One page works on iPad, phone and TV.
(function () {
  const params = new URLSearchParams(location.search);
  const UA = navigator.userAgent || '';
  const NX = {
    tab: 'guide', loadedWeek: 0, sel: null, libSel: null, libFilter: window.Rec && Rec.enabled ? 'rec' : 'all', groups: [], libKeys: new Map(), tiles: new Map(), libLoaded: false,
    tv: !!window.GranaryApp || !!window.GRANARY_FORCE_TV || params.has('tv') || /AFT|Web0S|webOS|SMART-TV|SmartTV|Tizen|BRAVIA|NetCast|HbbTV/i.test(UA),
    phone: () => matchMedia('(max-width:700px)').matches,
  };
  window.NX = NX;
  // Sky / NOW channels come off the grid (Dec 2026) – once per device, before the guide reads its list.
  // They can be added back in ⚙ Settings → Add or remove channels.
  try {
    if (!localStorage.getItem('granary-sky-off-v25')) {
      const st = JSON.parse(localStorage.getItem('agrid-channel-ids') || 'null');
      if (Array.isArray(st)) {
        const kept = st.filter(c => !String(c.id).startsWith('sky:'));
        if (kept.length !== st.length) { localStorage.setItem('agrid-channel-ids', JSON.stringify(kept)); localStorage.setItem('granary-channels-at', String(Date.now())); NX.pushSkyOff = true; }
      }
      localStorage.setItem('granary-sky-off-v25', '1'); localStorage.setItem('granary-sky-added', '1');
    }
  } catch (e) {}
  if (NX.tv) document.documentElement.classList.add('tv');
  const inApp = () => !!(window.GranaryApp && window.GranaryApp.isApp);
  // Formatters made once: building one per call is very slow on the LG TV (seconds for the whole grid)
  const F_DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const F_WHEN = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const F_WD = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric' });
  const fmtT = d => { const x = d instanceof Date ? d : new Date(d); return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); };
  const fmtDay = d => F_DAY.format(d);
  const fmtWhen = d => F_WHEN.format(d);
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ── Hours shown ─────────────────────────────────────────────
  const WIN_KEY = 'granary-window-start';
  const winLen = () => NX.phone() ? 2.5 : 5;
  const defaultStart = () => { const v = Number(localStorage.getItem(WIN_KEY)); return Number.isFinite(v) && v > 0 && v <= 22 ? v : 19; };
  function setWindow(start) { const len = winLen(); startHour = Math.max(0, Math.min(24 - len, start)); endHour = Math.min(24, startHour + len); }
  setWindow(defaultStart());
  syncNow = function () {};            // the new design keeps the hours you chose instead of jumping to "now"

  // ── Channel badges ──────────────────────────────────────────
  const BADGES = [['bbcone', 'BBC1', '#1f2937'], ['bbctwo', 'BBC2', '#475569'], ['bbcthree', 'BBC3', '#334155'], ['bbcfour', 'BBC4', '#3f3f46'], ['bbcnews', 'NEWS', '#991b1b'],
    ['itv1', 'ITV1', '#0f766e'], ['itv2', 'ITV2', '#0d9488'], ['itv3', 'ITV3', '#115e59'], ['itv4', 'ITV4', '#134e4a'], ['channel4', 'C4', '#7c3aed'], ['e4', 'E4', '#6d28d9'],
    ['more4', 'M4', '#5b21b6'], ['film4', 'F4', '#4c1d95'], ['channel5', '5', '#be123c'], ['5star', '5★', '#9f1239'], ['skyatlantic', 'ATL', '#0c4a6e'], ['skywitness', 'WIT', '#9d174d'], ['skycomedy', 'COM', '#b45309'], ['skycrime', 'CRM', '#7f1d1d'], ['skyarts', 'ARTS', '#6b21a8'], ['skyhistory', 'HIST', '#78350f'], ['skynature', 'NAT', '#166534'], ['skyscifi', 'SCI', '#1e1b4b'], ['skymix', 'MIX', '#0369a1'], ['skyshowcase', 'SHOW', '#1d4ed8'], ['skymax', 'MAX', '#1e40af'], ['skydocumentaries', 'DOCS', '#115e59'], ['sky', 'SKY', '#1d4ed8'], ['dave', 'DAVE', '#a16207']];
  const PALETTE = ['#334155', '#0e7490', '#7c2d12', '#365314', '#701a75', '#1e3a8a', '#713f12'];
  function badgeFor(name) {
    const n = norm(name);
    for (const [k, label, col] of BADGES) if (n.startsWith(k)) return { label, col };
    const w = String(name || '').replace(/\bHD\b/i, '').trim().split(/\s+/);
    const label = (w[0] && w[0].length <= 4 ? w[0] : w.map(x => x[0]).join('').slice(0, 3) || '?').toUpperCase();
    let hsh = 0; for (const c of n) hsh = (hsh * 31 + c.charCodeAt(0)) | 0;
    return { label, col: PALETTE[Math.abs(hsh) % PALETTE.length] };
  }
  function badgeEl(name) { const b = badgeFor(name), e = h('span', 'badge', b.label); e.style.background = b.col; e.title = name; return e; }

  // ── Days ────────────────────────────────────────────────────
  function changeWeek(delta) {
    const tod = timeOfDay(); weekOffset = Math.min(0, weekOffset + delta); selected = weekOffset < 0 ? 6 : 0; NX.sel = null; NX.loadedWeek = weekOffset; NX.keepAt = selected * 24 + tod; NX.weekShown = null;
    renderDays(); loadListings();
  }
  renderDays = function () {
    const el = $('nxDays'); el.innerHTML = '';
    const back = h('button', 'day wk', '‹'); back.title = 'Previous week'; back.setAttribute('aria-label', 'Previous week'); back.onclick = () => changeWeek(-1); el.append(back);
    for (let i = 0; i < 7; i++) {
      const d = dateFor(i), b = h('button', 'day' + (i === selected ? ' on' : ''), weekOffset === 0 && i === 0 ? 'Today' : F_WD.format(d));
      b.onclick = () => { const tod = timeOfDay(); selected = i; renderDays(); if (oneDay()) { NX.keepAt = i * 24 + tod; NX.sel = null; render(); return; } scrollToHour(i * 24 + tod); NX.sel = null; NX.sel = defaultTile(); render(); };
      el.append(b);
    }
    if (weekOffset < 0) { const fwd = h('button', 'day wk', weekOffset === -1 ? 'This week ›' : 'Next week ›'); fwd.onclick = () => changeWeek(1); el.append(fwd); }
  };

  // ── Guide grid ──────────────────────────────────────────────
  const tileKey = (ch, p) => ch.id + '|' + p.start.getTime();
  const inLibrary = title => NX.libKeys.get(granarySeriesKey(title));
  const isLinked = () => false;      // the old saved-shows library is no longer shown (Dec 2026)
  // All the week's programmes for a channel, in order (the grid runs on across midnight).
  function dayProgrammes(ch) { return (dataByChannel[ch.id] || []).slice().sort((a, b) => a.start - b.start); }
  const weekStart = () => dateFor(0);
  function mins(p) { const w = +weekStart(); return [(p.start - w) / 60000, (p.end - w) / 60000]; }
  // The whole week in one strip you scroll across (like Sky Q). Width of an hour depends on the screen.
  const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 15;
  const hourW = () => (NX.phone() ? 9.5 : NX.tv ? 19 : 15) * remPx();
  const chW = () => (NX.phone() ? 2.9 : NX.tv ? 4.6 : 3.7) * remPx();
  const DAYS = 7;
  // On the TV the grid shows one day at a time (much quicker to draw); Right past midnight moves to the next day.
  const oneDay = () => !!NX.tv;
  const offH = () => oneDay() ? selected * 24 : 0;            // hour (from the week start) at the grid's left edge
  const spanH = () => oneDay() ? 24 : DAYS * 24;
  const leftHour = () => { const g = $('nxGrid'); return (g ? g.scrollLeft / hourW() : 0) + offH(); };
  const timeOfDay = () => leftHour() % 24;
  function keepHour() { NX.keepAt = leftHour(); }
  function scrollToHour(hr) { const g = $('nxGrid'); if (g) g.scrollLeft = Math.max(0, (hr - offH()) * hourW()); }
  function nowHour() { const d = new Date(); return (d - weekStart()) / 36e5; }
  function startHourFor() {
    if (NX.keepAt != null) return NX.keepAt;
    if (weekOffset === 0) return Math.max(0, Math.floor(nowHour()) - 0.1);   // start of this hour, so what's on now is fully in view
    return selected * 24 + defaultStart();
  }
  NX.goNow = () => { const was = weekOffset; weekOffset = 0; selected = 0; NX.sel = null; NX.keepAt = null; NX.weekShown = null; NX.loadedWeek = 0; renderDays(); if (was !== 0) loadListings(); render(); };
  // Scrolling across midnight moves the date row on too.
  function dayFromScroll() {
    const g = $('nxGrid'); if (!g || oneDay()) return;
    const d = Math.max(0, Math.min(DAYS - 1, Math.floor((leftHour() + Math.min(3, (g.clientWidth - chW()) / hourW() / 2)) / 24)));
    if (d !== selected) { selected = d; renderDays(); }
  }

  render = function () {
    const g = $('nxGrid'); if (!g) return;
    NX.drawnAt = Date.now(); NX.gridStale = false;
    const wasTile = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('tile');
    const sameWeek = NX.weekShown === weekOffset && (!oneDay() || NX.dayShown === selected), oldLeft = g.scrollLeft, oldTop = g.scrollTop;
    const hw = hourW(), now = new Date(), thisWeek = weekOffset === 0, off = offH() * 60, end = off + spanH() * 60, rm = remPx();
    g.innerHTML = ''; NX.tiles.clear();
    g.style.setProperty('--hw', hw + 'px'); g.style.setProperty('--chw', chW() + 'px'); g.style.setProperty('--dayw', spanH() * hw + 'px');
    const hrs = h('div', 'hrs'), corner = h('div', 'corner'), line = h('div', 'hline');
    for (let hr = offH(); hr < offH() + spanH(); hr++) {
      const s = h('span', hr % 24 ? '' : 'midnight', hr % 24 ? pad(hr % 24) + ':00' : F_WD.format(dateFor(hr / 24)));
      s.style.left = (hr - offH()) * hw + 'px'; line.append(s);
    }
    hrs.append(corner, line); g.append(hrs);
    let count = 0; const seenIds = new Set();
    channels.forEach(ch => {
      if (ch.id != null) { if (seenIds.has(ch.id)) return; seenIds.add(ch.id); }
      const row = h('div', 'gr'), cn = h('div', 'cn'), tl = h('div', 'tl');
      cn.append(badgeEl(ch.display)); row.append(cn, tl);
      dayProgrammes(ch).forEach(p => {
        const [a0, b0] = mins(p), a = Math.max(off, a0), b = Math.min(b0, end); if (b <= a) return;
        const t = h('button', 'tile'); const k = tileKey(ch, p);
        const tw = (b - a) / 60 * hw - 4; t.style.left = ((a - off) / 60 * hw) + 'px'; t.style.width = tw + 'px';
        if (tw < 2.6 * rm) t.classList.add('tiny'); if (tw < 5.5 * rm) t.classList.add('narrow');   // set here: measuring every tile afterwards was slow on the TV
        if (thisWeek && p.end <= now) t.classList.add('past');
        if (NX.sel === k) t.classList.add('sel');
        const rs = window.RecUI && RecUI.mark(ch, p); if (rs) t.classList.add('recd', 'rs-' + rs);
        t.dataset.k = k; const s = h('span', '', p.title);
        const sm = h('small', '', fmtT(p.start) + '–' + fmtT(p.end));
        if (rs) sm.append(h('span', 'rlab', { series: 'Series linked', scheduled: 'Recording set', recording: 'Recording now', completed: 'Recorded', failed: 'Recording failed' }[rs] || ''));
        t.append(s, sm);
        t.title = p.title + ' · ' + fmtT(p.start) + '–' + fmtT(p.end);
        t.onclick = e => {
          // a mouse click focuses the tile first – that still counts as the first press
          const firstPress = NX.sel !== k || (e.detail > 0 && Date.now() - (t._selAt || 0) < 500);
          if (firstPress && !(NX.tv && e.detail === 0)) { selectTile(k, false); t._selAt = 0; return; }
          selectTile(k, true);
        };
        t.onfocus = () => { if (NX.sel !== k) { selectTile(k, false); t._selAt = Date.now(); } };
        NX.tiles.set(k, { p, ch, el: t }); tl.append(t); count++;
      });
      if (!tl.querySelector('.tile') && String(ch.id).startsWith('sky:') && weekOffset < 0)
        tl.append(h('div', 'rowNote', 'No saved Sky listings for these days – Sky keeps no past days, so Granary TV saves them from 17 Nov'));
      if (thisWeek && nowHour() >= offH() && nowHour() < offH() + spanH()) { const nl = h('i', 'nowl'); nl.style.left = ((nowHour() - offH()) * hw) + 'px'; tl.append(nl); }
      g.append(row);
    });
    if (!channels.length || (!count && Object.keys(dataByChannel).length)) g.append(h('div', 'empty', 'No listings for this week yet.'));
    sizeRows(g);
    if (window.RecUI && count) RecUI.afterRender();
    if (sameWeek) { g.scrollLeft = oldLeft; g.scrollTop = oldTop; }
    else if (count) { scrollToHour(startHourFor()); NX.weekShown = weekOffset; NX.dayShown = selected; NX.keepAt = null; dayFromScroll(); }
    if (!NX.tiles.has(NX.sel)) NX.sel = defaultTile();
    const cur = NX.tiles.get(NX.sel);
    if (cur) { cur.el.classList.add('sel'); if (NX.tab === 'guide') showGuidePanel(cur); if (wasTile) cur.el.focus({ preventScroll: true }); }
    else if (NX.tab === 'guide' && count === 0) $('panel').innerHTML = '';
    sizeRows(g);   // again, now the panel above has its final height
  };
  // The grid fills the screen below the panel; rows grow when there are only a few channels.
  function sizeRows(g) {
    const rows = g.querySelectorAll('.gr').length; if (!rows) return;
    if (!g.offsetParent) { NX.gridStale = true; return; }   // hidden (on Recordings): can't measure – size it when the grid is shown again
    const rem = remPx();
    const base = (NX.tv ? 4.4 : NX.phone() ? 3.4 : 3.8) * rem;
    const top = g.getBoundingClientRect().top + window.scrollY, hrs = g.querySelector('.hrs').offsetHeight;
    const below = (NX.phone() ? 5.5 : 2.6) * rem;
    const avail = Math.max(base * 3, window.innerHeight - (NX.phone() ? 0 : top - window.scrollY) - hrs - below);
    let rowH = Math.max(base, Math.min(base * 1.6, avail / rows));
    // TV: always show whole rows (no half channel at the bottom) – squeeze or stretch the rows a little to fit
    if (NX.tv && rows * rowH > avail) { const n = Math.max(1, Math.round(avail / base)); rowH = Math.max(base * 0.82, avail / n); }
    g.style.setProperty('--rowh', rowH + 'px');
    g.style.maxHeight = (hrs + avail + 8) + 'px';
    g.classList.toggle('tall', rowH >= base * 1.15);
  }
  function defaultTile() {
    const now = new Date(), all = [...NX.tiles.entries()], at = leftHour() * 60;
    // looking at now: the programme on now; otherwise the first programme that starts on screen
    const live = weekOffset === 0 && Math.abs(at - (nowHour() - 0.5) * 60) < 120 && all.find(([, v]) => v.p.start <= now && v.p.end > now);
    if (live) return live[0];
    const there = all.find(([, v]) => { const [a] = mins(v.p); return a >= at - 5; });
    if (there) return there[0];
    const upcoming = all.filter(([, v]) => weekOffset !== 0 || v.p.end > now).sort((a, b) => a[1].p.start - b[1].p.start || channels.indexOf(a[1].ch) - channels.indexOf(b[1].ch));
    return (upcoming[0] || all[0] || [null])[0];
  }
  function selectTile(k, activate) {
    const prev = NX.tiles.get(NX.sel); if (prev) prev.el.classList.remove('sel');
    NX.sel = k; const cur = NX.tiles.get(k); if (!cur) return;
    cur.el.classList.add('sel'); showGuidePanel(cur);
    if (activate) openCard(cur);
  }

  // ── Panel ───────────────────────────────────────────────────
  function serviceLink(title, service) {
    const verified = getGranaryVerifiedLink(title, service);
    const known = (GRANARY_KNOWN_PROGRAMME_URLS[String(title).trim().toLowerCase()] || {})[service];
    if (verified) return { url: verified.candidate_url, label: (verified.verification_status === 'playback_confirmed' ? 'Play on ' : 'Open in ') + service, sure: true };
    if (known) return { url: known, label: 'Open in ' + service, sure: true };
    // No direct link: services with a real search page go there; the rest open the service and copy the title.
    const search = SEARCH_PAGES[service];
    if (search && !inApp()) return { url: search(title), label: 'Search ' + service, sure: false, searchPage: true };
    return { url: GRANARY_SERVICE_URLS[service] || granaryProviderSearchUrl(service, title), label: 'Open ' + shortService(service), sure: false, copy: !inApp() };
  }
  // NOW: find the programme on NOW (via the find-links helper), then use NOW's own deep links:
  //   nowtv://www.nowtv.com/deeplink?deeplinkData={"providerSeriesId":…,"type":…,"action":"PDP" | "PDP_ADD_WATCHLIST"}
  // NOW opens the programme (or adds it to My List) itself, using your own signed-in NOW app – no password here.
  const NOW_CACHE_KEY = 'granary-now-pages-v2', NOW_PKG = 'com.bskyb.nowtv.beta';
  function nowCache() { try { return JSON.parse(localStorage.getItem(NOW_CACHE_KEY) || '{}'); } catch (e) { return {}; } }
  const nowPending = new Map();
  const assetInfo = url => { const m = /nowtv\.com\/watch\/asset\/[^/]+\/([A-Za-z0-9]+)/.exec(url || ''); return m ? { url, pid: m[1], type: 'CATALOGUE/SERIES' } : null; };
  function nowInfo(title, knownUrl) {
    const fromUrl = assetInfo(knownUrl); if (fromUrl) return Promise.resolve(fromUrl);
    const k = granaryNormaliseTitle(title.replace(/^\s*(new|live)\s*:\s*/i, '')), c = nowCache()[k];
    if (c && (c.pid || !c.url) && Date.now() - c.at < (c.url ? 14 : 2) * 864e5) return Promise.resolve(c.url ? c : null);
    if (nowPending.has(k)) return nowPending.get(k);
    const p = fetch(GRANARY_FIND_LINKS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, services: 'Sky / NOW' }) })
      .then(r => r.ok ? r.json() : null).then(j => {
        const b = j && j.best && j.best['Sky / NOW'];
        const info = b ? { url: b.url, pid: b.providerSeriesId || (assetInfo(b.url) || {}).pid, type: b.nowType || 'CATALOGUE/SERIES' } : null;
        try { const m = nowCache(); m[k] = Object.assign({ at: Date.now() }, info || { url: null }); localStorage.setItem(NOW_CACHE_KEY, JSON.stringify(m)); } catch (e) {}
        return info;
      }).catch(() => null).finally(() => nowPending.delete(k));
    nowPending.set(k, p); return p;
  }
  const mobileOS = () => /iPad|iPhone|iPod|Android/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Tested on the iPad (17 Nov): type must be the short upper-case form ("SERIES", not "CATALOGUE/SERIES" or "series").
  function nowDeepLink(info, action, scheme) {
    const type = String(info.type || 'SERIES').split('/').pop().toUpperCase();
    const data = encodeURIComponent(JSON.stringify({ providerSeriesId: info.pid, type, action }));
    return (scheme ? 'nowtv://www.nowtv.com/deeplink?deeplinkData=' : 'https://www.nowtv.com/deeplink?deeplinkData=') + data;
  }
  function wireNow(a, info, action, title) {
    a.classList.remove('primaryProvider'); a.classList.add('nowDirect'); a.dataset.found = '1';
    a.href = nowDeepLink(info, action, false); a.removeAttribute('target');
    a.onclick = e => {
      if (action === 'PDP_ADD_WATCHLIST') toast('Opening NOW to add “' + title + '” to My List');
      if (!inApp()) return;                                   // browser: the link itself opens the NOW app (or nowtv.com)
      e.preventDefault();
      const r = window.GranaryApp.launch(nowDeepLink(info, action, true), NOW_PKG, '');
      if (r !== 'started') { try { window.GranaryApp.open(info.url); } catch (err) {} }
    };
  }
  function upgradeToNowPage(a, title, knownUrl) {
    // Fire Stick: NOW's TV app accepts no links (tested 17 Nov), so keep the normal "open NOW + reminder card" there.
    if (inApp()) return;
    nowInfo(title, knownUrl).then(info => {
      if (!info || !info.pid || !a.isConnected) return;
      wireNow(a, info, 'PDP', title);
      if (!/check anyway/.test(a.textContent)) a.textContent = 'Open in NOW';
      a.title = 'Opens “' + title + '” in NOW';
      if (a.nextElementSibling && a.nextElementSibling.classList.contains('nowList')) return;
      const add = h('a', a.className.replace(/\bp\b/, '').replace('nowDirect', '') + ' nowList', '＋ NOW list'); add.dataset.title = title;
      add.title = 'Opens NOW and adds “' + title + '” to your NOW My List';
      wireNow(add, info, 'PDP_ADD_WATCHLIST', title);
      a.after(add);
    });
  }
  const SEARCH_PAGES = { 'BBC iPlayer': t => 'https://www.bbc.co.uk/iplayer/search?q=' + encodeURIComponent(t) };
  const shortService = s => s === 'Sky / NOW' ? 'NOW' : s;
  function providerBtn(title, service, cls, onUse) {
    const s = serviceLink(title, service), a = h('a', cls + ' primaryProvider', s.label);
    a.href = s.url; a.dataset.title = title; a.rel = 'noopener noreferrer'; if (!window.GranaryApp) a.target = '_blank';
    a.title = s.sure ? 'Opens the programme page' : s.copy ? 'Opens ' + shortService(service) + ' and copies “' + title + '” so you can paste it into its search' : 'Searches ' + service + ' for “' + title + '”';
    if (service === 'Sky / NOW') upgradeToNowPage(a, title, s.sure ? s.url : null);
    if (s.copy) a.addEventListener('click', () => {
      if (a.dataset.found) return;
      try { navigator.clipboard.writeText(title).then(() => toast('“' + title + '” copied – paste it into ' + shortService(service) + '’s search', null, null, 'copy'), () => toast('Search ' + shortService(service) + ' for “' + title + '”', null, null, 'copy')); }
      catch (e) { toast('Search ' + shortService(service) + ' for “' + title + '”', null, null, 'copy'); }
    });
    if (onUse) a.addEventListener('click', onUse);
    return a;
  }
  function watchLiveBtn(ch) {
    const live = liveLinkFor(ch); if (!live) return null;
    const a = h('a', 'btn p watchLive', '▶ Watch live'); a.href = live.url; a.dataset.title = ch.display + ' live'; a.rel = 'noopener';
    if (!window.GranaryApp) a.target = '_blank';
    if (live.intent || live.pkg) a.onclick = e => { e.preventDefault(); const r = live.intent ? window.GranaryApp.launchIntentUri(live.url) : window.GranaryApp.launch(live.url, live.pkg, ''); if (r !== 'started') setMsg('Could not open the app: ' + r); };
    return a;
  }
  function setMsg(t) { const m = $('programmeMessage'); if (m) m.textContent = t; }
  function closeBtn() { const b = h('button', 'sheetClose', '✕'); b.setAttribute('aria-label', 'Close'); b.onclick = () => $('panel').classList.remove('open'); return b; }

  function whenText(p, ch) {
    const now = new Date(), onNow = p.start <= now && p.end > now;
    let when = ch.display + ' · ' + (sameDate(p.start, now) ? 'Today' : fmtDay(p.start)) + ' · ' + fmtT(p.start) + '–' + fmtT(p.end);
    if (onNow) when += ' · on now'; else if (p.start > now && p.start - now < 3 * 36e5) when += ' · starts in ' + Math.max(1, Math.round((p.start - now) / 60000)) + ' min';
    return when;
  }
  const sameDate = (a, b) => dateKey(a) === dateKey(b);
  function recTag(t, p, ch) {
    const rs = window.RecUI && RecUI.mark(ch, p);
    if (rs === 'series') t.append(h('span', 'tag rec', '●● SERIES LINK'));
    else if (rs === 'recording') t.append(h('span', 'tag rec', '● RECORDING'));
    else if (rs === 'scheduled') t.append(h('span', 'tag rec', '● WILL RECORD'));
    else if (rs === 'completed' || rs === 'failed') t.append(h('span', 'tag ok', '📼 RECORDED'));
  }
  function showGuidePanel({ p, ch }) {
    if (NX.toastKind === 'copy' && NX.shown !== NX.sel) hideToast();
    const panel = $('panel'), now = new Date(), onNow = p.start <= now && p.end > now;
    selectedProgramme = { p, ch }; NX.shown = NX.sel;
    const text = h('div', 'infoText');
    text.append(h('div', 'meta', whenText(p, ch)));
    const t = h('h1', '', p.title);
    text.append(t, h('p', 'desc', p.description || (p.genre ? p.genre : '')));
    if (onNow) { const bar = h('div', 'bar'), i = h('i'); i.style.width = Math.round((now - p.start) / (p.end - p.start) * 100) + '%'; bar.append(i); text.append(bar); }
    const hint = h('div', 'okHint', NX.tv ? 'Press OK for Record and Series Link' : 'Tap it again for Record and Series Link');
    panel.innerHTML = ''; panel.append(text, hint);
  }
  // Details card: Record / Series Link (and Watch live / NOW where that's the only way to see it)
  let cardShown = null;
  function openCard(cur) {
    const { p, ch } = cur, now = new Date(), onNow = p.start <= now && p.end > now; cardShown = cur;
    const body = $('progBody'); body.innerHTML = '';
    const head = h('div', 'cardHead'), x = h('button', 'close', '✕ Close'); x.onclick = closeCard; head.append(h('div', 'meta', whenText(p, ch)), x);
    const t = h('h1', '', p.title); recTag(t, p, ch);
    body.append(head, t);
    if (p.description || p.genre) body.append(h('p', 'desc', p.description || p.genre));
    const acts = h('div', 'cardActs');
    if (window.RecUI) RecUI.guideButtons(p, ch, acts);
    const recordable = window.Rec && Rec.enabled && Rec.canRecord(ch.display);
    if (onNow) { const w = watchLiveBtn(ch); if (w) { w.className = 'btn watchLive'; acts.append(w); } }
    const service = providerForChannel(ch.display);
    if (!recordable && service === 'Sky / NOW') acts.append(providerBtn(p.title, service, 'btn'));
    if (!recordable && !acts.children.length) acts.append(h('p', 'muted', window.Rec && Rec.enabled ? 'This channel can’t be recorded – only BBC, ITV, Channel 4, Channel 5 and other Freeview channels can.' : 'Recordings are switched off (⚙ Settings → Recordings).'));
    body.append(acts);
    $('progCard').classList.add('open');
    setTimeout(() => { const f = acts.querySelector('button,a') || x; f.focus(); }, 30);
  }
  function closeCard() { $('progCard').classList.remove('open'); cardShown = null; const c = NX.tiles.get(NX.sel); if (c && c.el.isConnected && NX.tab === 'guide') c.el.focus({ preventScroll: true }); }
  NX.openCard = openCard; NX.closeCard = closeCard;
  NX.refreshCard = () => { if (!cardShown || !$('progCard').classList.contains('open')) return; const c = NX.tiles.get(NX.sel) || cardShown; openCard(c); };

  function openMore(title, mainService, description, group) {
    $('moreTitle').textContent = title; const body = $('moreBody'); body.innerHTML = '';
    if (description) body.append(h('p', 'muted', description));
    const services = Array.isArray(currentUser?.user_metadata?.streaming_services) ? currentUser.user_metadata.streaming_services : GRANARY_SERVICES;
    services.filter(s => s !== mainService).forEach(s => body.append(providerBtn(title, s, 'providerLookup', group ? () => granaryMarkSeriesSeen(group.items) : null)));
    if (group) {
      const rm = h('button', 'danger', 'Remove from library'); let armed = false;
      rm.onclick = async () => {
        if (!armed) { armed = true; rm.textContent = 'Press again to remove ' + title; return; }
        await granaryClient.from('library_items').delete().in('id', group.items.map(i => i.id));
        $('morePanel').classList.remove('open'); NX.libSel = null; await openLibrary();
      };
      body.append(rm);
      const n = group.items.length; body.append(h('p', 'moreNote', 'Saved ' + (n === 1 ? 'once' : n + ' times') + ' · added ' + new Date(group.items[group.items.length - 1].created_at || Date.now()).toLocaleDateString('en-GB')));
    }
    body.append(h('p', 'moreNote', 'Search links don’t confirm the programme is available.'));
    $('morePanel').classList.add('open');
  }

  // ── Library ─────────────────────────────────────────────────
  let metaBusy = false; const metaTried = new Set();
  openLibrary = async function () {
    NX.groups = []; NX.libKeys = new Map(); NX.libLoaded = true; renderLibrary(); return;   // saved shows retired (Dec 2026); recordings replace them
    if (!currentUser) { NX.groups = []; NX.libKeys = new Map(); renderLibrary(); return; }
    const { data, error } = await granaryClient.from('library_items').select('*').order('created_at', { ascending: false });
    if (error) { $('libGrid').textContent = 'Could not load your library: ' + error.message; return; }
    await loadGranaryMetadata(); await loadGranaryVerifiedLinks();
    const map = new Map(); (data || []).forEach(r => { const k = granarySeriesKey(r.title); if (!map.has(k)) map.set(k, []); map.get(k).push(r); });
    const now = new Date();
    NX.libKeys = map;
    NX.groups = [...map.entries()].map(([key, items]) => {
      const i = items.find(x => x.next_airing_at) || items[0];
      const next = i.next_airing_at ? new Date(i.next_airing_at) : null, nextEnd = i.next_airing_end ? new Date(i.next_airing_end) : null;
      const lastAired = items.reduce((m, x) => x.last_aired_at && new Date(x.last_aired_at) > m ? new Date(x.last_aired_at) : m, new Date(0));
      const seen = items.reduce((m, x) => { const t = new Date(x.series_seen_at || x.created_at || 0); return t > m ? t : m; }, new Date(0));
      const title = items[0].title.replace(/^\s*(new|live)\s*:\s*/i, '');
      const aired = lastAired.getTime() > 0 || items.some(x => x.end_at && new Date(x.end_at) <= now);
      return { key, title, items, aired, next: next && (nextEnd || next) > now ? next : null, nextEnd, onNow: !!(next && next <= now && nextEnd && nextEnd > now),
        channel: i.next_airing_channel || items[0].channel || '', linked: items.some(x => x.series_link), isNew: lastAired > seen,
        meta: [granaryNormaliseTitle(title), granaryNormaliseTitle(items[0].title)].map(k => granaryMetadataByTitle[k]).find(r => r && r.match_status === 'matched') || granaryMetadataByTitle[granaryNormaliseTitle(title)] };
    });
    NX.libLoaded = true;
    renderLibrary(); if (NX.tab === 'guide') render();
    setTimeout(() => granaryAutoFillLibrary(data || []), 0);
    // Artwork/summary lookups: each title is tried once per visit, so a failed lookup can't repeat forever.
    const needs = g => !(g.meta && g.meta.match_status === 'matched') && granaryMetaNeedsLookup(granaryNormaliseTitle(g.title)) && !metaTried.has(g.key);
    const todo = NX.groups.filter(needs).slice(0, 4);
    if (granaryMetadataSetupReady && !metaBusy && todo.length) {
      todo.forEach(g => metaTried.add(g.key)); metaBusy = true;
      startGranaryMetadataLookups(todo.map(g => ({ title: g.title }))).finally(() => { metaBusy = false; if (NX.groups.some(needs)) setTimeout(openLibrary, 500); });
    }
  };
  // Tell you when the series check finds a new showing of something you follow.
  function seriesNews(before) {
    if (!before.size) return;
    const found = NX.groups.filter(g => g.linked && g.next && before.has(g.key) && before.get(g.key) !== +g.next && +g.next > Date.now());
    if (!found.length) return;
    const f = found[0], more = found.length > 1 ? ' and ' + (found.length - 1) + ' more' : '';
    toast('🔗 New showing: ' + f.title + ' – ' + fmtWhen(f.next) + more);
  }
  function sortedGroups() {
    const g = [...NX.groups];
    g.sort((a, b) => (b.onNow - a.onNow) || ((a.next ? 0 : 1) - (b.next ? 0 : 1)) || ((a.next || 0) - (b.next || 0)) || a.title.localeCompare(b.title));
    const f = { all: () => true, ready: x => x.aired || x.onNow, soon: x => !x.aired && !x.onNow, linked: x => x.linked, new: x => x.isNew }[NX.libFilter] || (() => true);
    return g.filter(f);
  }
  function shade(hex) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.round(v * 0.55)); return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; }
  const TINTS = ['#e7f4f1', '#f1ecfd', '#eef1f5', '#fdeef0', '#f2f5ea', '#fdf3e3', '#e8f0fb', '#f5ecf4'];
  function libChips(chips) {
    const counts = { all: NX.groups.length, ready: NX.groups.filter(x => x.aired || x.onNow).length, soon: NX.groups.filter(x => !x.aired && !x.onNow).length, linked: NX.groups.filter(x => x.linked).length, new: NX.groups.filter(x => x.isNew).length };
    [['all', window.Rec && Rec.enabled ? 'Saved shows' : 'All'], ['ready', '✓ Ready to watch'], ['soon', '⏰ Coming up'], ['linked', 'Series linked'], ['new', 'New episodes']].forEach(([k, l]) => {
      if ((k === 'new' || k === 'soon') && !counts[k] && NX.libFilter !== k) return;
      const c = h('button', 'chip' + (NX.libFilter === k ? ' on' : ''), l + ' ' + counts[k]); c.onclick = () => { NX.libFilter = k; renderLibrary(); }; chips.append(c);
    });
  }
  // Programme pictures for recordings (TVmaze, saved to your account as before)
  let artLoaded = false;
  async function recArt(titles) {
    if (!currentUser) return;
    if (!artLoaded) { artLoaded = true; await loadGranaryMetadata(); renderLibrary(); return; }
    const todo = [...new Set(titles)].filter(t => granaryMetaNeedsLookup(granaryNormaliseTitle(t)) && !metaTried.has(t)).slice(0, 4);
    if (!granaryMetadataSetupReady || metaBusy || !todo.length) return;
    todo.forEach(t => metaTried.add(t)); metaBusy = true;
    startGranaryMetadataLookups(todo.map(title => ({ title }))).finally(() => { metaBusy = false; if (NX.tab === 'library') renderLibrary(); });
  }
  function renderLibrary() {
    const chips = $('libChips'), grid = $('libGrid'); chips.innerHTML = ''; grid.innerHTML = '';
    if (window.RecUI && Rec.enabled) {
      if (!RecUI.isRecFilter(NX.libFilter)) NX.libFilter = 'rec';
      RecUI.chips(chips); RecUI.renderGrid(grid);
      if (NX.tab === 'library') setTimeout(() => recArt(Rec.all().filter(e => e.status !== 'scheduled').map(e => e.title.replace(/^\s*(new|live)\s*:\s*/i, ''))), 0);
      return;
    }
    const e = h('div', 'libEmpty'); e.append(h('div', '', 'The recorder isn’t set up yet. Until it is, you can try the recordings screens with sample recordings.'));
    const b = h('button', 'btn p', 'Try the demo'); b.onclick = () => { Rec.setMode('demo'); NX.libFilter = 'rec'; }; e.append(b); grid.append(e);
    if (NX.tab === 'library') $('panel').innerHTML = '';
  }
  function selectShow(k, activate) {
    NX.libSel = k; $('libGrid').querySelectorAll('.st').forEach(e => e.classList.toggle('sel', e.dataset.k === k));
    showLibraryPanel();
    if (activate && NX.phone()) $('panel').classList.add('open');
  }
  function openTileMenu(g, tile) {
    const menu = $('tileMenu'), card = menu.querySelector('.menuCard'), body = $('tileMenuBody');
    $('tileMenuTitle').textContent = g.title; body.innerHTML = '';
    const ready = g.aired || g.onNow, service = providerForChannel(g.items[0].channel || g.channel), seen = () => granaryMarkSeriesSeen(g.items);
    if (g.onNow) { const w = watchLiveBtn(channelObj(g.channel)); if (w) { w.className = 'mi watchLive'; w.addEventListener('click', seen); body.append(w); } }
    const pb = providerBtn(g.title, service, 'mi', seen); if (!ready) pb.textContent = 'Not on ' + service + ' yet – check anyway'; body.append(pb);
    const sb = h('button', 'mi', g.linked ? '🔗 Turn series link off' : '🔗 Turn series link on');
    sb.onclick = async () => { closeTileMenu(); await granarySetSeriesLink(g.items, !g.linked); };
    const rm = h('button', 'mi danger', '🗑 Remove from library'); rm.onclick = () => { closeTileMenu(); removeShow(g); };
    const cancel = h('button', 'mi close', 'Close'); cancel.onclick = closeTileMenu;
    body.append(sb, rm, cancel);
    // place the box over the tile (centred on phones / small screens)
    const r = tile.getBoundingClientRect(), w = Math.min(card.offsetWidth || 320, innerWidth - 24);
    card.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    card.style.top = Math.max(12, Math.min(innerHeight - 340, r.top + 24)) + 'px';
    NX.menuReturn = tile; menu.classList.add('open');
    setTimeout(() => { const f = body.querySelector('.mi'); if (f) f.focus(); }, 30);
  }
  function closeTileMenu() { $('tileMenu').classList.remove('open'); const t = NX.menuReturn; if (t && t.isConnected) t.focus({ preventScroll: true }); }
  NX.closeTileMenu = closeTileMenu;
  let undoTimer = null;
  async function removeShow(g) {
    $('panel').classList.remove('open');
    const rows = g.items.map(r => ({ ...r }));
    const { error } = await granaryClient.from('library_items').delete().in('id', rows.map(r => r.id));
    if (error) { toast('Could not remove: ' + error.message); return; }
    NX.libSel = null; await openLibrary();
    toast('Removed ' + g.title, 'Undo', async () => {
      const { error: e2 } = await granaryClient.from('library_items').insert(rows);
      if (e2) toast('Could not undo: ' + e2.message); else { NX.libSel = g.key; await openLibrary(); toast('Put back ' + g.title); }
    });
  }
  function toast(text, action, fn, kind) {
    const el = $('toast'); NX.toastKind = kind || ''; el.innerHTML = ''; el.append(h('span', '', text));
    if (action) { const b = h('button', '', action); b.onclick = () => { hideToast(); fn(); }; el.append(b); }
    el.classList.add('show'); clearTimeout(undoTimer); undoTimer = setTimeout(hideToast, action ? 8000 : 3000);
    if (action && (NX.tv || document.documentElement.classList.contains('remoteNav'))) el.querySelector('button').focus();
  }
  function hideToast() {
    const el = $('toast'), had = el.contains(document.activeElement); el.classList.remove('show');
    if (had) { const t = document.querySelector('#libGrid .st.sel') || document.querySelector('#libGrid .st'); if (t) t.focus(); }
  }
  function channelObj(name) {
    const n = norm(name); return channels.find(c => norm(c.display) === n || norm(c.sourceName) === n) || { display: name, sourceName: name };
  }
  function showLibraryPanel() {
    if (NX.toastKind === 'copy') hideToast();
    const panel = $('panel'), g = NX.groups.find(x => x.key === NX.libSel);
    if (!g) { panel.innerHTML = ''; return; }
    const text = h('div', 'infoText');
    let when = g.onNow ? (g.channel + ' · on now')
      : !g.aired ? (g.next ? 'Not shown yet – first showing ' + fmtWhen(g.next) + ' on ' + g.channel : 'Not shown yet')
      : g.next ? ('Ready to watch · next showing ' + fmtWhen(g.next) + ' · ' + g.channel) : ('Ready to watch · ' + (g.channel || '') + ' · no showings in the next 7 days');
    text.append(h('div', 'meta', when));
    const t = h('h1', '', g.title); if (!g.aired && !g.onNow) t.append(h('span', 'tag soon', 'COMING UP')); else if (!g.onNow) t.append(h('span', 'tag ok', 'READY TO WATCH')); if (g.linked) t.append(h('span', 'tag link', 'SERIES LINKED')); if (g.isNew && g.aired) t.append(h('span', 'tag', 'NEW EPISODE'));
    const desc = (g.meta && g.meta.match_status === 'matched' && g.meta.summary) || g.items.find(i => i.description)?.description || '';
    text.append(t, h('p', 'desc', desc));
    const msg = h('div', 'msg'); msg.id = 'programmeMessage'; text.append(msg);
    const acts = h('div', 'acts'), seen = () => granaryMarkSeriesSeen(g.items);
    if (g.onNow) { const w = watchLiveBtn(channelObj(g.channel)); if (w) { w.addEventListener('click', seen); acts.append(w); } }
    const service = providerForChannel(g.items[0].channel || g.channel);
    const ready = g.aired || g.onNow;
    const pb = providerBtn(g.title, service, 'btn' + (acts.children.length || !ready ? '' : ' p'), seen);
    if (!ready) { pb.textContent = 'Not on ' + service + ' yet – check anyway'; pb.title = 'It hasn\u2019t been shown yet, so it probably isn\u2019t on ' + service + ' until after ' + (g.next ? fmtWhen(g.next) : 'it airs'); }
    acts.append(pb);
    const sb = h('button', 'btn', g.linked ? '🔗 Series: On' : '🔗 Series: Off');
    sb.onclick = async () => { sb.disabled = true; await granarySetSeriesLink(g.items, !g.linked); };
    acts.append(sb);
    if (NX.phone()) { const rm = h('button', 'btn', '🗑 Remove'); rm.onclick = () => removeShow(g); acts.append(rm); }
    const more = h('button', 'btn', 'More'); more.setAttribute('aria-label', 'More options'); more.onclick = () => openMore(g.title, service, desc, g); acts.append(more);
    panel.innerHTML = ''; panel.append(closeBtn(), text, acts);
  }

  // ── Tabs ────────────────────────────────────────────────────
  // Icons for the big tile: a stack of recordings (with the red record dot) and a miniature guide grid.
  // Tile pictures: the retro TV for Recordings (from Dec 2026 design), a miniature of the real grid for Grid.
  const ICON_REC = '<svg class="tIcon tv" viewBox="0 0 100 92" aria-hidden="true"><g stroke="#6f7365" stroke-width="2.6" stroke-linecap="round"><line x1="50" y1="20" x2="36" y2="5"/><line x1="50" y1="20" x2="64" y2="5"/></g><circle cx="35" cy="4.5" r="3" fill="#6f7365"/><circle cx="65" cy="4.5" r="3" fill="#6f7365"/><rect x="44" y="16" width="12" height="6" rx="2" fill="#7c8a69"/><rect x="6" y="21" width="88" height="62" rx="9" fill="#a9c4ad" stroke="#7c8a69" stroke-width="3"/><rect x="13" y="28" width="58" height="48" rx="12" fill="#425c76"/><path d="M37 40 L37 64 L56 52 Z" fill="#fff"/><rect x="76" y="29" width="13" height="47" rx="4" fill="#97b3a0"/><circle cx="82.5" cy="37" r="3.6" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="82.5" cy="47" r="3.6" fill="none" stroke="#fff" stroke-width="1.8"/><g stroke="#fff" stroke-width="1.6" stroke-linecap="round"><line x1="79" y1="57" x2="86" y2="57"/><line x1="79" y1="61" x2="86" y2="61"/><line x1="79" y1="65" x2="86" y2="65"/><line x1="79" y1="69" x2="86" y2="69"/></g><rect x="16" y="83" width="9" height="6" rx="2" fill="#7c8a69"/><rect x="75" y="83" width="9" height="6" rx="2" fill="#7c8a69"/></svg>';
  const ICON_GRID = '<svg class="tIcon tv" viewBox="0 0 100 92" aria-hidden="true"><g stroke="#6f7365" stroke-width="2.6" stroke-linecap="round"><line x1="50" y1="20" x2="36" y2="5"/><line x1="50" y1="20" x2="64" y2="5"/></g><circle cx="35" cy="4.5" r="3" fill="#6f7365"/><circle cx="65" cy="4.5" r="3" fill="#6f7365"/><rect x="44" y="16" width="12" height="6" rx="2" fill="#7c8a69"/><rect x="6" y="21" width="88" height="62" rx="9" fill="#a9c4ad" stroke="#7c8a69" stroke-width="3"/><rect x="13" y="28" width="58" height="48" rx="12" fill="#425c76"/><rect x="18" y="35" width="5" height="7" rx="1.5" fill="#dbe7f3"/><rect x="25" y="35" width="14" height="7" rx="1.5" fill="#8fa6bd"/><rect x="41" y="35" width="22" height="7" rx="1.5" fill="#8fa6bd"/><rect x="18" y="47" width="5" height="7" rx="1.5" fill="#dbe7f3"/><rect x="25" y="47" width="24" height="7" rx="1.5" fill="#8fa6bd"/><rect x="51" y="47" width="12" height="7" rx="1.5" fill="#f87171"/><rect x="18" y="59" width="5" height="7" rx="1.5" fill="#dbe7f3"/><rect x="25" y="59" width="10" height="7" rx="1.5" fill="#8fa6bd"/><rect x="37" y="59" width="26" height="7" rx="1.5" fill="#8fa6bd"/><rect x="76" y="29" width="13" height="47" rx="4" fill="#97b3a0"/><circle cx="82.5" cy="37" r="3.6" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="82.5" cy="47" r="3.6" fill="none" stroke="#fff" stroke-width="1.8"/><g stroke="#fff" stroke-width="1.6" stroke-linecap="round"><line x1="79" y1="57" x2="86" y2="57"/><line x1="79" y1="61" x2="86" y2="61"/><line x1="79" y1="65" x2="86" y2="65"/><line x1="79" y1="69" x2="86" y2="69"/></g><rect x="16" y="83" width="9" height="6" rx="2" fill="#7c8a69"/><rect x="75" y="83" width="9" height="6" rx="2" fill="#7c8a69"/></svg>';
  NX.ICON_REC = ICON_REC;
  function showTab(tab) {
    NX.tab = tab; $('panel').classList.remove('open');
    $('progCard').classList.remove('open');
    $('guideView').hidden = tab !== 'guide'; $('libraryView').hidden = tab !== 'library';
    document.documentElement.classList.toggle('gv', tab === 'guide');   // guide: page fixed in place, only the grid scrolls
    if (tab === 'guide') { window.scrollTo(0, 0); document.body.classList.remove('scrolled'); }
    $('recBtn').innerHTML = tab === 'library' ? ICON_GRID + '<span>Grid</span>' : ICON_REC + '<span>Recordings</span>'; $('recBtn').setAttribute('aria-label', tab === 'library' ? 'Grid' : 'Recordings'); $('recBtn').title = tab === 'library' ? 'Grid' : 'Recordings'; $('recBtn').classList.toggle('toGuide', tab === 'library');
    // Coming back to the grid: keep the one already drawn (redrawing it all is slow on the TV) unless something changed
    const fresh = !NX.gridStale && NX.tiles && NX.tiles.size && Date.now() - (NX.drawnAt || 0) < 300000;
    if (tab === 'guide') { if (fresh) { const c0 = NX.tiles.get(NX.sel); if (c0) showGuidePanel(c0); sizeRows($('nxGrid')); } else render(); const c = NX.tiles.get(NX.sel); if (c && (NX.tv || document.documentElement.classList.contains('remoteNav'))) c.el.focus({ preventScroll: true }); }
    else { NX.libFilter = 'rec'; NX.recFolder = null; renderLibrary(); const f = $('libGrid').querySelector('.st.sel') || $('libGrid').querySelector('button'); if (f && (NX.tv || document.documentElement.classList.contains('remoteNav'))) f.focus({ preventScroll: true }); }
    try { history.replaceState(null, '', tab === 'library' ? '#library' : location.pathname + location.search); } catch (e) {}
  }
  NX.showTab = showTab;

  // ── Signed in / out ─────────────────────────────────────────
  const baseUpdate = updateCloudUI;
  let lastUser = undefined;
  updateCloudUI = function () {
    baseUpdate();
    $('signInBtn').textContent = currentUser ? 'Account and password' : 'Sign in';
    const pb = document.querySelector('.pairBox'); if (pb) pb.hidden = !!currentUser;
    if (currentUser && pairActive) cancelPair();
    const ptb = $('pairTvBtn'); if (ptb) ptb.style.display = currentUser ? '' : 'none';   // only a signed-in device can sign a TV in
    const id = currentUser ? currentUser.id : null;
    if (id === lastUser) return; lastUser = id;
    syncChannelsFromAccount();
    if (NX.pushSkyOff && currentUser) { NX.pushSkyOff = false; setTimeout(pushChannels, 2500); }   // tell your other devices too
    NX.libLoaded = false;
    openLibrary();
  };
  // ── Channel list follows your account (iPad, phone and TV share it) ──
  const CH_AT = 'granary-channels-at';
  let chPush = null, adopting = false;
  const baseSave = save;
  save = function () {
    baseSave();
    // The guide also re-saves the list every time it loads; only changes made in the Channels window count.
    if (adopting || !$('modal').classList.contains('open')) return;
    try { localStorage.setItem(CH_AT, String(Date.now())); } catch (e) {}
    clearTimeout(chPush); chPush = setTimeout(pushChannels, 1200);
  };
  async function pushChannels() {
    if (!currentUser) return;
    let src = channels; if (!src.length) try { src = JSON.parse(localStorage.getItem('agrid-channel-ids') || '[]') || []; } catch (e) { src = []; }
    if (!src.length) return;                                   // never save an empty list over the account's
    const list = src.map(c => ({ id: c.id, display: c.display, sourceName: c.sourceName }));
    try {
      const { data, error } = await granaryClient.auth.updateUser({ data: { granary_channels: list, granary_channels_at: Number(localStorage.getItem(CH_AT) || Date.now()) } });
      if (!error && data && data.user) currentUser = data.user;
    } catch (e) { console.warn('Granary TV: could not save channels to your account –', e.message || e); }
  }
  NX.version = '2.24.3';
  // TV: focusing a programme low down used to scroll the whole page up, sliding the dates under the panel.
  // On the grid only the grid itself scrolls, so put the page straight back.
  const pageBack = () => { if (NX.tv && NX.tab === 'guide') { if (window.scrollY) window.scrollTo(0, 0); if (document.body.scrollTop) document.body.scrollTop = 0; if (document.documentElement.scrollTop) document.documentElement.scrollTop = 0; const m = document.querySelector('main'); if (m && m.scrollTop) m.scrollTop = 0; } };
  addEventListener('scroll', pageBack, true);
  // Remote: Left / Right always go to the previous / next programme on the same channel – across midnight too.
  addEventListener('keydown', e => {
    if (NX.tab !== 'guide' || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    const a = document.activeElement; if (!a || !a.classList || !a.classList.contains('tile')) return;
    const cur = NX.tiles.get(a.dataset.k); if (!cur) return;
    const list = dayProgrammes(cur.ch), i = list.findIndex(p => p.start.getTime() === cur.p.start.getTime());
    const tgt = list[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (!tgt) return;
    let n = NX.tiles.get(tileKey(cur.ch, tgt));
    if (!n && oneDay()) {   // it's on the next / previous day: show that day and carry on along the channel
      const d = Math.floor(mins(tgt)[e.key === 'ArrowRight' ? 0 : 1] / 1440 - (e.key === 'ArrowRight' ? 0 : 1e-6));
      if (d < 0 || d >= DAYS) return;
      e.preventDefault(); e.stopPropagation();
      selected = d; NX.sel = tileKey(cur.ch, tgt); NX.keepAt = Math.max(d * 24, Math.min(d * 24 + 21, mins(tgt)[0] / 60 - (e.key === 'ArrowRight' ? 0.25 : 2)));
      renderDays(); render();
      n = NX.tiles.get(NX.sel); if (n) { n.el.focus({ preventScroll: true }); n.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (NX.tv) window.scrollTo(0, window.scrollY); }
      document.documentElement.classList.add('remoteNav'); return;
    }
    if (!n) return;
    e.preventDefault(); e.stopPropagation();
    n.el.focus({ preventScroll: true }); n.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (NX.tv) window.scrollTo(0, window.scrollY);
    document.documentElement.classList.add('remoteNav');
  }, true);
  NX.ui = { h, toast, badgeFor, shade, fmtWhen, fmtT, fmtDay, closeBtn, render: () => render(), renderLibrary: () => renderLibrary(),
    guidePanel: () => { const c = NX.tiles.get(NX.sel); if (c && NX.tab === 'guide') showGuidePanel(c); } };
  // ── Full screen in a TV's own browser (LG webOS etc.): hides the address bar ──
  const isWebOS = /web0s|webos|netcast/i.test(navigator.userAgent);
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  function goFull() {
    if (inApp() || lgApp() || fsEl()) return;
    const el = document.documentElement, fn = el.requestFullscreen || el.webkitRequestFullscreen;
    try { const p = fn && fn.call(el); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  let fullAuto = isWebOS; try { const v = localStorage.getItem('granary-fullscreen'); if (v) fullAuto = v === 'on'; } catch (e) {}
  // Browsers only allow full screen straight after a press, so do it on the first click / OK press (and again after Back leaves it)
  const fullOnPress = e => { if (fullAuto && (e.type === 'click' || e.key === 'Enter')) goFull(); };
  document.addEventListener('click', fullOnPress, true); document.addEventListener('keydown', fullOnPress, true);
  NX.goFull = goFull;
  // LG's browser bar sits over the top of the page: leave room for it unless we're full screen
  const lgApp = () => !!window.GRANARY_LG_APP || /[?&]app=lg\b/.test(location.search);
  const barRoom = () => document.documentElement.classList.toggle('nxBarRoom', isWebOS && !inApp() && !lgApp() && !fsEl());
  barRoom(); document.addEventListener('fullscreenchange', barRoom); document.addEventListener('webkitfullscreenchange', barRoom);

  // Show the colour-button key on TVs whose remotes have them (not the Fire Stick)
  document.documentElement.classList.toggle('nxColourKeys', !inApp() && /web0s|webos|netcast|tizen|smart-?tv|hbbtv/i.test(navigator.userAgent));
  // Remote colour buttons (LG / most TV remotes): Red = Settings, Green = Now, Yellow = Library, Blue = Guide
  const COLOUR = { 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', ColorF0Red: 'red', ColorF1Green: 'green', ColorF2Yellow: 'yellow', ColorF3Blue: 'blue' };
  function colourAction(c) {
    const openP = document.querySelector('.cloudPanel.open, .modal.open');
    if (c === 'red') { if (openP && openP.id === 'settingsPanel') openP.classList.remove('open'); else { if (openP) openP.classList.remove('open'); $('nxSettings').click(); } return; }
    if (openP) openP.classList.remove('open');
    if (c === 'green') { showTab('guide'); NX.goNow(); }
    if (c === 'yellow') showTab('library');
    if (c === 'blue') showTab('guide');
  }
  document.addEventListener('keydown', e => { const c = COLOUR[e.key] || COLOUR[e.keyCode]; if (!c) return; e.preventDefault(); goFull(); colourAction(c); }, true);
  document.querySelectorAll('#nxKeys span').forEach(s => s.addEventListener('click', e => { e.stopPropagation(); colourAction(s.dataset.c); }));

  // ── Auto-update: if a newer version is published, reload past the browser's cached copy ──
  async function checkForUpdate() {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const v = (await r.json()).v; if (!v || v === NX.version) return;
      const key = 'granary-updated-to'; if (sessionStorage.getItem(key) === v) return;  // only try once per version
      sessionStorage.setItem(key, v);
      const u = new URL(location.href); u.searchParams.set('v', v); location.replace(u.toString());
    } catch (e) {}
  }
  setTimeout(checkForUpdate, 1500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
  setInterval(checkForUpdate, 30 * 60000);
  function chStatus(t) {
    if (lgApp() && !NX.lunaNote) NX.lunaNote = ' · LG app' + (window.PalmServiceBridge ? '' : ' (no system access)'); NX.chStatus = t + ' · ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); const el = $('chSync'); if (el) el.textContent = 'Version ' + NX.version + (NX.lunaNote || '') + ' · Channels: ' + NX.chStatus; }
  async function syncChannelsFromAccount(force) {
    if (!currentUser) { chStatus('not signed in, so not synced'); return; }
    // the saved sign-in can hold old account details: ask for the latest before comparing
    try { const { data } = await granaryClient.auth.getUser(); if (data && data.user) currentUser = data.user; } catch (e) {}
    const md = currentUser.user_metadata || {}, remote = md.granary_channels, remoteAt = Number(md.granary_channels_at || 0);
    const localAt = force ? 0 : Number(localStorage.getItem(CH_AT) || 0);
    const keyOf = c => c.id != null ? 'id:' + c.id : 'n:' + norm(c.display);
    if (Array.isArray(remote) && remote.length && (remoteAt > localAt || force)) {
      // First sync on this device: combine both lists so nothing is lost; after that the latest change wins.
      let list = remote;
      // use this device's saved list even if the guide hasn't finished loading it yet
      let mine = channels.length ? channels : []; try { if (!mine.length) mine = JSON.parse(localStorage.getItem('agrid-channel-ids') || '[]') || []; } catch (e) {}
      if (!localAt && mine.length) { const seen = new Set(remote.map(keyOf)); list = remote.concat(mine.filter(c => !seen.has(keyOf(c)))); }
      const merged = list.length > remote.length;
      adopting = true;
      try { localStorage.setItem('agrid-channel-ids', JSON.stringify(list)); localStorage.setItem(CH_AT, String(merged ? Date.now() : remoteAt)); localStorage.setItem('granary-sky-added', '1'); } catch (e) {}
      if (directory.length) { channels = list.map(c => Object.assign({}, c)); if (typeof sortChannels === 'function') sortChannels(); loadListings(); }
      adopting = false;
      chStatus('loaded ' + list.length + ' from your account');
      if (merged && !force) pushChannels();
    } else if (!Array.isArray(remote) || !remote.length) {
      // Nothing on the account yet: save this device's list once. Otherwise only an actual add/remove saves.
      if (!localAt) try { localStorage.setItem(CH_AT, String(Date.now())); } catch (e) {}
      pushChannels(); chStatus('saved this device\'s list to your account');
    } else chStatus('up to date (' + channels.length + ')');
  }
  NX.syncChannelsFromAccount = syncChannelsFromAccount;

  // Series links: refresh the library after each background check.
  const baseSeries = granarySeriesBackground;
  granarySeriesBackground = async function () { if (weekOffset !== 0) return;   // only this week's listings say what's coming up
    const before = new Map(NX.groups.map(g => [g.key, g.next ? +g.next : 0]));
    await baseSeries();
    if (currentUser && NX.libLoaded) { await openLibrary(); seriesNews(before); return; } if (currentUser && NX.libLoaded) openLibrary(); };

  // ── Clock and weather dials ─────────────────────────────────
  function dial(el, frac, colour, text, title) {
    el.style.setProperty('--p', Math.max(0, Math.min(1, frac))); el.style.setProperty('--c', colour);
    el.firstElementChild.textContent = text; if (title) el.title = title;
  }
  function timeColour(h) { return h >= 5 && h < 9 ? '#f59e0b' : h >= 9 && h < 17 ? '#0ea5e9' : h >= 17 && h < 21 ? '#f97316' : '#6366f1'; }
  function tickClock() {
    const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60;
    dial($('nxClock'), m / 60, timeColour(d.getHours()), String(d.getHours()), fmtT(d) + ' – ' + d.getMinutes() + ' minutes past');
  }
  const TEMP_STOPS = [[-5, [109, 40, 217]], [0, [37, 99, 235]], [5, [14, 165, 233]], [10, [16, 185, 129]], [15, [234, 179, 8]], [20, [249, 115, 22]], [25, [220, 38, 38]]];
  function tempColour(t) {
    if (t <= TEMP_STOPS[0][0]) return 'rgb(' + TEMP_STOPS[0][1] + ')';
    for (let i = 1; i < TEMP_STOPS.length; i++) { const [b, cb] = TEMP_STOPS[i], [a, ca] = TEMP_STOPS[i - 1]; if (t <= b) { const k = (t - a) / (b - a); return 'rgb(' + ca.map((v, j) => Math.round(v + (cb[j] - v) * k)) + ')'; } }
    return 'rgb(' + TEMP_STOPS[TEMP_STOPS.length - 1][1] + ')';
  }
  const WX = { 0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm', 99: 'Thunderstorm' };
  async function loadWeather() {
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=53.96&longitude=-1.08&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Europe%2FLondon&forecast_days=1');
      if (!r.ok) throw Error(r.status);
      const j = await r.json(), t = j.current.temperature_2m, hi = j.daily.temperature_2m_max[0], lo = j.daily.temperature_2m_min[0];
      // the whole ring takes the temperature's colour: purple/blue when cold, green when mild, orange/red when warm
      dial($('nxTemp'), 1, tempColour(t), Math.round(t) + '°', 'York: ' + Math.round(t) + '°C, ' + (WX[j.current.weather_code] || '') + ' · today ' + Math.round(lo) + '° to ' + Math.round(hi) + '°');
      try { localStorage.setItem('granary-weather', JSON.stringify({ t, code: j.current.weather_code, hi, lo, at: Date.now() })); } catch (e) {}
    } catch (e) {
      try { const c = JSON.parse(localStorage.getItem('granary-weather') || 'null'); if (c) dial($('nxTemp'), 1, tempColour(c.t), Math.round(c.t) + '°', 'York (saved): ' + Math.round(c.t) + '°C'); } catch (e2) {}
    }
  }
  NX.tempColour = tempColour;
  function showSkyStatus() {
    const el = $('skyStatus'); if (!el) return;
    const s = window.granarySkyStatus && window.granarySkyStatus();
    const hasSky = channels.some(c => String(c.id).startsWith('sky:'));
    if (!hasSky) { el.textContent = 'Sky channels: none added (add them in Add or remove channels)'; return; }
    if (!s) { el.textContent = 'Sky channels: not checked yet'; return; }
    const when = new Date(s.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    el.textContent = s.ok ? '✓ Sky channels working · updated ' + when : '⚠ Sky listings not loading (' + s.msg + ') · last tried ' + when + '. Showing saved listings – ask Claude to “fix Sky listings”.';
    el.classList.toggle('warn', !s.ok);
  }

  // ── Sign a TV in from a phone/iPad (tv-pair helper) ──
  const PAIR_URL = GRANARY_SUPABASE_URL + '/functions/v1/tv-pair';
  const pairCall = async (body, token) => {
    const ctl = window.AbortController ? new AbortController() : null; const t = setTimeout(() => ctl && ctl.abort(), 15000);
    try { const r = await fetch(PAIR_URL, { method: 'POST', signal: ctl && ctl.signal, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body) }); return await r.json().catch(() => ({ error: 'No reply from Granary (' + r.status + ')' })); }
    catch (e) { return { error: e && e.name === 'AbortError' ? 'No reply after 15 seconds – check the connection and try again.' : 'Could not reach Granary: ' + (e && e.message || e) }; }
    finally { clearTimeout(t); }
  };
  let pairTimer = null, pairActive = '';
  function cancelPair() { clearTimeout(pairTimer); pairTimer = null; if (pairActive) { const c = pairActive; pairActive = ''; pairCall({ action: 'cancel', code: c }); } }
  NX.cancelPair = cancelPair;
  async function startPair() {
    cancelPair(); $('pairShow').hidden = false; $('pairStart').hidden = true; $('pairCode').textContent = '······'; $('pairMsg').textContent = 'Getting a code…';
    const r = await pairCall({ action: 'start' });
    if (!r.code) { $('pairStart').hidden = false; $('pairMsg').textContent = 'Could not get a code: ' + (r.error || 'try again'); return; }
    pairActive = r.code;
    $('pairCode').textContent = r.code.slice(0, 3) + '-' + r.code.slice(3);
    try { $('pairQr').innerHTML = window.GranaryQR ? GranaryQR(location.origin + location.pathname.replace(/[^/]*$/, '') + '?pair=' + r.code, 6) : ''; } catch (e) { $('pairQr').innerHTML = ''; } $('pairMsg').textContent = 'Waiting for your phone… (code lasts 10 minutes)';
    const until = Date.now() + 600000;
    const poll = async () => {
      if (pairActive !== r.code) return;                                           // replaced or cancelled
      if (!$('authPanel').classList.contains('open') || currentUser) { cancelPair(); return; }   // panel closed, or signed in another way
      if (Date.now() > until) { $('pairMsg').textContent = 'Code expired.'; $('pairStart').textContent = '📱 Show a new code'; $('pairStart').hidden = false; return; }
      const p = await pairCall({ action: 'poll', code: r.code });
      if (p.token_hash) { pairActive = '';
        $('pairMsg').textContent = 'Signing in…';
        const { error } = await granaryClient.auth.verifyOtp({ token_hash: p.token_hash, type: 'magiclink' });
        if (error) { $('pairMsg').textContent = 'Sign-in failed: ' + error.message; return; }
        $('pairMsg').textContent = '✓ Signed in'; setTimeout(() => $('authPanel').classList.remove('open'), 900);
        const { data } = await granaryClient.auth.getSession(); if (data && data.session) { currentUser = data.session.user; updateCloudUI(); }
        return;
      }
      if (p.expired) { pairActive = ''; $('pairMsg').textContent = 'Code expired.'; $('pairStart').textContent = '📱 Show a new code'; $('pairStart').hidden = false; return; }
      pairTimer = setTimeout(poll, 3000);
    };
    pairTimer = setTimeout(poll, 3000);
  }
  async function approvePair() {
    const msg = $('pairApproveMsg'), code = $('pairInput').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!currentUser) { msg.textContent = 'Sign in on this device first.'; return; }
    if (code.length !== 6) { msg.textContent = 'The code is 6 letters and numbers.'; return; }
    const btn = $('pairApprove'); if (btn.disabled) return; btn.disabled = true; $('pairInput').blur();
    msg.textContent = 'Signing the TV in…';
    try {
      let token = null; try { const { data } = await Promise.race([granaryClient.auth.getSession(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000))]); token = data && data.session && data.session.access_token; } catch (e) {}
      if (!token) { msg.textContent = 'This device’s sign-in has lapsed – sign in here again, then retry.'; return; }
      const r = await pairCall({ action: 'approve', code }, token);
      msg.textContent = r.ok ? '✓ Done – the TV will sign in within a few seconds.' : (r.error || 'That didn’t work – try a new code.');
      if (r.ok) $('pairInput').value = '';
    } finally { btn.disabled = false; }
  }
  // Phone/iPad: notice a TV waiting on the same home internet and just ask "Allow?"
  const pairSkip = new Set(); let nearbyUntil = 0, nearbyTimer = null;
  function showPairManual() { $('pairAsk').hidden = true; $('pairManual').hidden = false; }
  async function nearbyCheck() {
    nearbyTimer = null;
    if (NX.tv || !currentUser || document.hidden || Date.now() > nearbyUntil) return;
    if (!$('pairPanel').classList.contains('open')) {
      let token = null; try { const { data } = await granaryClient.auth.getSession(); token = data && data.session && data.session.access_token; } catch (e) {}
      if (token) {
        const r = await pairCall({ action: 'nearby' }, token);
        const code = (r.codes || []).find(c => !pairSkip.has(c));
        if (code) askAllow(code);
      }
    }
    nearbyTimer = setTimeout(nearbyCheck, 4000);
  }
  // Opened from the TV's QR code (…/?pair=CODE): ask to allow that TV (after signing in if needed)
  let qrCode = (new URLSearchParams(location.search).get('pair') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (qrCode) { try { const u = new URL(location.href); u.searchParams.delete('pair'); history.replaceState(null, '', u.toString()); } catch (e) {} }
  function askAllow(code) {
    $('pairAskCode').textContent = code.slice(0, 3) + '-' + code.slice(3); $('pairAsk').dataset.code = code;
    $('pairAsk').hidden = false; $('pairManual').hidden = true; $('pairApproveMsg').textContent = '';
    $('settingsPanel').classList.remove('open'); $('authPanel').classList.remove('open'); $('pairPanel').classList.add('open');
  }
  function qrCheck() {
    if (!qrCode || NX.tv) return;
    if (currentUser) { const c = qrCode; qrCode = ''; askAllow(c); return; }
    if (!$('authPanel').classList.contains('open')) { openAuth(); const m = $('authMessage'); if (m) m.textContent = 'Sign in on this phone first, then it will ask you to allow the TV.'; }
    setTimeout(qrCheck, 1500);
  }
  NX.qrCheck = qrCheck;
  function watchForTv() { nearbyUntil = Date.now() + 3 * 60000; if (!nearbyTimer) nearbyTimer = setTimeout(nearbyCheck, 1200); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) watchForTv(); });
  NX.watchForTv = watchForTv;

  const baseOpenAuth = openAuth;
  openAuth = function () { baseOpenAuth(); $('pairShow').hidden = true; $('pairStart').hidden = false; $('pairStart').textContent = '📱 Sign in with your phone or iPad'; if (NX.tv && !currentUser) startPair(); };

  // ── Wiring ──────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    $('recBtn').onclick = () => showTab(NX.tab === 'library' ? 'guide' : 'library');
    $('progCard').addEventListener('click', e => { if (e.target.id === 'progCard') { if (NX.tab === 'library' && window.RecUI) RecUI.closeEpisodes(); else closeCard(); } });
    if (NX.tv) $('classicLink').href = 'classic-tv.html';
    $('nxSettings').onclick = () => { showSkyStatus(); chStatus(NX.chStatus ? NX.chStatus.split(' · ')[0] : 'not checked yet'); $('settingsPanel').classList.add('open'); };
    document.querySelectorAll('.cloudPanel .close').forEach(b => { if (!b.onclick) b.onclick = () => b.closest('.cloudPanel').classList.remove('open'); });
    $('settingsPanel').addEventListener('click', e => { if (e.target.id === 'manage' || e.target.id === 'servicesBtn' || e.target.id === 'signInBtn') $('settingsPanel').classList.remove('open'); if (e.target.id === 'refresh') { $('settingsPanel').classList.remove('open'); } }, true);
    document.querySelectorAll('.cloudPanel').forEach(p => p.addEventListener('click', e => { if (e.target === p) { p.classList.remove('open'); if (p.id === 'tileMenu') closeTileMenu(); } }));
    $('nowBtn').onclick = () => NX.goNow();
    $('pairStart').onclick = startPair;
    if (!inApp() && !lgApp() && (NX.tv || isWebOS) && (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) {
      const fb = $('fullBtn'); fb.hidden = false;
      const label = () => { fb.textContent = fullAuto ? 'Full screen: on (browser bar hidden)' : 'Full screen: off'; };
      label();
      fb.onclick = () => { fullAuto = !fullAuto; try { localStorage.setItem('granary-fullscreen', fullAuto ? 'on' : 'off'); } catch (e) {}
        label(); if (fullAuto) goFull(); else if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); };
    }
    $('pairTvBtn').onclick = () => { if (!currentUser) { $('settingsPanel').classList.remove('open'); openAuth(); return; } $('settingsPanel').classList.remove('open'); showPairManual(); $('pairApproveMsg').textContent = ''; $('pairPanel').classList.add('open'); if (NX.tv) setTimeout(() => $('pairInput').focus(), 50); };
    $('pairApprove').onclick = approvePair;
    $('pairAllow').onclick = () => { $('pairInput').value = $('pairAsk').dataset.code; approvePair().then(() => { if (/Done/.test($('pairApproveMsg').textContent)) $('pairAsk').hidden = true; }); };
    $('pairNo').onclick = () => { pairSkip.add($('pairAsk').dataset.code); $('pairPanel').classList.remove('open'); showPairManual(); };
    setTimeout(watchForTv, 2500); setTimeout(qrCheck, 2000);
    $('pairInput').addEventListener('keydown', e => { if (e.key === 'Enter') approvePair(); });
    $('loadMyChannels').onclick = async () => { $('loadMyChannels').textContent = 'Loading…'; await syncChannelsFromAccount(true); $('loadMyChannels').textContent = 'Load channels from my account'; };
    const hs = $('nxHours'); for (let hr = 6; hr <= 21; hr++) hs.add(new Option(pad(hr) + ':00', hr)); hs.value = String(defaultStart());
    hs.onchange = () => { localStorage.setItem(WIN_KEY, hs.value); };   // used when opening a past week
    renderDays();
    tickClock(); setInterval(tickClock, 15000); loadWeather(); setInterval(loadWeather, 15 * 60 * 1000);
    if (location.hash === '#library') showTab('library');
    document.addEventListener('visibilitychange', () => { if (!document.hidden && NX.toastKind === 'copy') setTimeout(hideToast, 1500); });
    const setHdr = () => document.documentElement.style.setProperty('--hdr', document.querySelector('.top').offsetHeight + 'px');
    setHdr(); addEventListener('resize', setHdr);
    document.documentElement.classList.add('gv');
    if (NX.tab !== 'library') { $('recBtn').innerHTML = ICON_REC + '<span>Recordings</span>'; $('recBtn').setAttribute('aria-label', 'Recordings'); $('recBtn').title = 'Recordings'; }   // (opening straight onto Recordings already shows the Grid TV)
    addEventListener('scroll', () => { if (document.documentElement.classList.contains('gv') && !NX.phone()) return; const y = scrollY, on = document.body.classList.contains('scrolled'); if (!on && y > 60) document.body.classList.add('scrolled'); else if (on && y < 8) document.body.classList.remove('scrolled'); }, { passive: true });
    let lastPhone = NX.phone();
    addEventListener('resize', () => { const p = NX.phone(); if (p !== lastPhone) { lastPhone = p; keepHour(); NX.weekShown = null; render(); } else sizeRows($('nxGrid')); });
    $('nxGrid').addEventListener('scroll', () => { if (NX.weekShown === weekOffset) dayFromScroll(); }, { passive: true });
    // On a TV, start with the selected programme focused.
    if (NX.tv) { const t = setInterval(() => { const cur = NX.tiles.get(NX.sel); if (cur) { clearInterval(t); cur.el.focus(); document.documentElement.classList.add('remoteNav'); } }, 300); setTimeout(() => clearInterval(t), 20000); }
  });

})();
