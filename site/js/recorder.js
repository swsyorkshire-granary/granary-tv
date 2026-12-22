// Granary TV – recordings.
// One small interface (window.Rec) that the Guide, Library and player use, whatever is doing the recording:
//   off    – recording features hidden (default)
//   demo   – everything works in this browser with sample recordings, so the screens can be tried before the
//            recorder box arrives. Nothing is really recorded.
//   server – the home recorder on the laptop (TVHeadend + HDHomeRun). Written to TVHeadend's documented API but
//            NOT TESTED until the box is installed.
// Turn on with ⚙ Settings → Recordings, or add ?rec=demo to the address.
(function () {
  const MODE_KEY = 'granary-recorder', URL_KEY = 'granary-recorder-url', DB_KEY = 'granary-rec-demo',
    POS_KEY = 'granary-rec-pos', SEEN_KEY = 'granary-rec-watched';
  const PAD_BEFORE = 2 * 60000, PAD_AFTER = 5 * 60000;   // start 2 min early, finish 5 min late
  const KEEP_DELETED = 7 * 864e5;                          // deleted recordings can be restored for 7 days
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const memo = {};   // read-only parsed copy per key, reused while the stored text is unchanged (the TV is slow at re-parsing)
  const peek = (k, d) => { try { const raw = localStorage.getItem(k); if (raw == null) return d; const m = memo[k]; if (m && m.raw === raw) return m.v; const v = JSON.parse(raw); memo[k] = { raw, v }; return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const nrm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const seriesKey = t => (typeof granarySeriesKey === 'function' ? granarySeriesKey(t) : nrm(t));

  const q = new URLSearchParams(location.search).get('rec');
  if (q === 'demo' || q === 'off' || q === 'server') store(MODE_KEY, q);

  // Channels the aerial (Freeview) carries. Sky channels can't be recorded – they're watched through NOW.
  const FREEVIEW = /^(bbc(one|two|three|four|news|parliament|scotland|alba)|cbbc|cbeebies|itv(1|2|3|4|be|quiz)?|stv|utv|channel4|e4|more4|film4|4seven|channel5|5(hd|star|usa|action|select|$)|dave|drama|yesterday|w$|quest|questred|really|pbsamerica|gbnews|skynews|aljazeera|talkingpictures|legend|that.?stv|blaze|challenge|pick|5$)/;
  const canRecord = name => { const n = nrm(String(name || '').replace(/\bhd\b/i, '')); return !!n && !/^sky(?!news)/.test(n) && FREEVIEW.test(n); };

  const listeners = new Set();
  const changed = () => listeners.forEach(f => { try { f(); } catch (e) { console.warn(e); } });

  // ── Status of a recording from its times ───────────────────────────
  function withStatus(e) {
    const now = Date.now();
    let status = e.state === 'failed' ? 'failed' : now < e.start - PAD_BEFORE ? 'scheduled' : now < e.stop + PAD_AFTER ? 'recording' : 'completed';
    if (e.state === 'completed') status = 'completed';
    if (e.deletedAt) status = 'deleted';
    return Object.assign({}, e, { status, watched: !!(peek(SEEN_KEY, {}) || {})[e.id], resumeAt: (peek(POS_KEY, {}) || {})[e.id] || 0 });
  }

  // ── Demo store ──────────────────────────────────────────────────────
  function demoSeed() {
    const d = (daysAgo, h, m) => { const x = new Date(); x.setHours(h, m || 0, 0, 0); x.setDate(x.getDate() - daysAgo); return +x; };
    const ep = (id, title, sub, ch, daysAgo, hr, mins, desc) => ({ id, title, subtitle: sub, channel: ch, start: d(daysAgo, hr), stop: d(daysAgo, hr) + mins * 60000, description: desc, state: 'completed', series: null });
    const now = Date.now(), slot = Math.floor(now / 1800000) * 1800000;
    return {
      entries: [
        ep('d1', 'Vera', 'Series 14 · Episode 1', 'ITV1', 9, 20, 120, 'DCI Vera Stanhope investigates when a body is found on a remote Northumberland beach.'),
        ep('d2', 'Vera', 'Series 14 · Episode 2', 'ITV1', 2, 20, 120, 'A young farmer is found dead and Vera uncovers a bitter family feud.'),
        ep('d3', 'University Challenge', 'Christmas 2026 · Heat 3', 'BBC Two', 5, 20, 30, 'Amol Rajan hosts as teams of famous alumni compete.'),
        ep('d4', 'University Challenge', 'Christmas 2026 · Heat 4', 'BBC Two', 1, 20, 30, 'More famous alumni teams battle it out.'),
        ep('d5', 'Gogglebox', 'Series 26 · Episode 12', 'Channel 4', 3, 21, 60, 'The nation’s favourite armchair critics share their views on the week’s TV.'),
        ep('d6', 'The Repair Shop', 'Christmas Special', 'BBC One', 4, 19, 60, 'Treasured family heirlooms are restored in time for Christmas.'),
        { id: 'd7', title: 'Demo: recording in progress', subtitle: 'Shows what a programme being recorded looks like', channel: 'BBC One', start: slot, stop: slot + 3600000, description: 'You can start watching a recording before it has finished.', state: '', series: null },
      ],
      series: [{ id: 's1', key: seriesKey('Vera'), title: 'Vera', channel: 'ITV1' }],
    };
  }
  function demoDb() { let db = load(DB_KEY, null); if (!db || !Array.isArray(db.entries)) { db = demoSeed(); store(DB_KEY, db); } return db; }
  const demo = {
    async list() { return demoDb().entries; },
    async series() { return demoDb().series; },
    async add(e) { const db = demoDb(); e.id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); db.entries.push(e); store(DB_KEY, db); return e; },
    async remove(id) { const db = demoDb(); db.entries = db.entries.filter(x => x.id !== id); store(DB_KEY, db); },
    async mark(id, deletedAt) { const db = demoDb(); const e = db.entries.find(x => x.id === id); if (e) { if (deletedAt) e.deletedAt = deletedAt; else delete e.deletedAt; } store(DB_KEY, db); },
    async addSeries(s) { const db = demoDb(); s.id = 's' + Date.now().toString(36); db.series.push(s); store(DB_KEY, db); return s; },
    async removeSeries(key) { const db = demoDb(); db.series = db.series.filter(x => x.key !== key); store(DB_KEY, db); },
    source(e) {
      // Sample pictures (a real one comes from the laptop): programmes of 45 min or more get the
      // 45-minute clip with advert breaks at 12:00 and 27:00, to try skipping and resuming; shorter ones the 2½-minute clip.
      const dir = e && e.stop - e.start >= 45 * 60000 ? 'demo/long/' : 'demo/';
      return pickPlayer() === 'ts' ? { type: 'ts', url: dir + 'rec.ts' } : { type: 'hls', url: dir + 'hls/index.m3u8' };
    },
  };

  // ── Home recorder (TVHeadend on the laptop) – UNTESTED until the box arrives ──
  const base = () => String(localStorage.getItem(URL_KEY) || '').replace(/\/+$/, '');
  async function tvh(path, params) {
    const body = params ? new URLSearchParams(Object.entries(params).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])) : null;
    const r = await fetch(base() + path, body ? { method: 'POST', body } : {});
    if (!r.ok) throw new Error('Recorder said ' + r.status);
    const t = await r.text(); try { return JSON.parse(t); } catch (e) { return t; }
  }
  let tvhChannels = null;
  async function tvhChannel(name) {
    if (!tvhChannels) tvhChannels = (await tvh('/api/channel/grid', { limit: 999 })).entries || [];
    const n = nrm(String(name).replace(/\bhd\b/i, ''));
    return tvhChannels.find(c => nrm(c.name) === nrm(name)) || tvhChannels.find(c => nrm(String(c.name).replace(/\bhd\b/i, '')) === n) || tvhChannels.find(c => nrm(c.name).startsWith(n));
  }
  const server = {
    async list() {
      const r = await tvh('/api/dvr/entry/grid', { limit: 999 });
      return (r.entries || []).filter(x => x.sched_status !== 'cancelled').map(x => ({
        id: x.uuid, title: x.disp_title, subtitle: x.disp_subtitle || '', description: x.disp_description || '', channel: x.channelname,
        start: x.start * 1000, stop: x.stop * 1000, state: x.sched_status === 'completed' && x.status !== 'Completed OK' && x.errorcode ? 'failed' : x.sched_status === 'completed' ? 'completed' : '',
        series: x.autorec || null, size: x.filesize || 0, deletedAt: (/^granary-deleted:(\d+)/.exec(x.comment || '') || [])[1] ? +(/^granary-deleted:(\d+)/.exec(x.comment)[1]) : 0 }));
    },
    async series() { const r = await tvh('/api/dvr/autorec/grid', { limit: 999 }); return (r.entries || []).map(x => ({ id: x.uuid, key: seriesKey(x.title), title: x.title, channel: x.channel || '' })); },
    async add(e) {
      const ch = await tvhChannel(e.channel); if (!ch) throw new Error('The recorder has no channel called ' + e.channel);
      await tvh('/api/dvr/entry/create', { conf: { channel: ch.uuid, start: Math.round(e.start / 1000), stop: Math.round(e.stop / 1000), title: { eng: e.title }, subtitle: { eng: e.subtitle || '' }, description: { eng: e.description || '' }, start_extra: PAD_BEFORE / 60000, stop_extra: PAD_AFTER / 60000, comment: 'Granary TV' } });
      return e;
    },
    async remove(id) { await tvh('/api/dvr/entry/remove', { uuid: id }); },
    async mark(id, deletedAt) { await tvh('/api/idnode/save', { node: { uuid: id, comment: deletedAt ? 'granary-deleted:' + deletedAt : 'Granary TV' } }); },
    async addSeries(s) { await tvh('/api/dvr/autorec/create', { conf: { title: s.title, fulltext: false, enabled: true, start_extra: PAD_BEFORE / 60000, stop_extra: PAD_AFTER / 60000, comment: 'Granary TV' } }); return s; },
    async removeSeries(key) { const all = await this.series(); for (const s of all.filter(x => x.key === key)) await tvh('/api/idnode/delete', { uuid: s.id }); },
    source(e) { return pickPlayer() === 'ts' ? { type: 'ts', url: base() + '/dvrfile/' + e.id } : { type: 'hls', url: base() + '/granary/hls/' + e.id + '/index.m3u8' }; },
  };

  // ── Which kind of video this screen plays best (from the Dec 2026 playback test) ──
  // LG browser: plays the raw recording file. iPad Safari: needs a stream (HLS). Others: HLS via hls.js.
  function pickPlayer() {
    const ua = navigator.userAgent || '';
    if (/web0s|webos|netcast/i.test(ua)) return 'ts';
    const v = document.createElement('video');
    if (v.canPlayType('application/vnd.apple.mpegurl')) return 'hls';
    if (v.canPlayType('video/mp2t')) return 'ts';
    return 'hls';
  }

  // ── Public interface ────────────────────────────────────────────────
  let cache = [], seriesCache = [], lastErr = '';
  const backend = () => Rec.mode === 'server' ? server : demo;
  const Rec = window.Rec = {
    get mode() { return load(MODE_KEY, 'off'); },
    get enabled() { return this.mode !== 'off'; },
    get demo() { return this.mode === 'demo'; },
    get error() { return lastErr; },
    setMode(m) { store(MODE_KEY, m); cache = []; seriesCache = []; this.sync(); },
    setServer(url) { try { localStorage.setItem(URL_KEY, url); } catch (e) {} },
    get serverUrl() { return base(); },
    canRecord,
    player: pickPlayer,
    onChange(f) { listeners.add(f); },
    all() { return cache.map(withStatus); },
    byStatus(s) { return this.all().filter(e => e.status === s); },
    seriesList() { return seriesCache.slice(); },
    isSeries(title) { const k = seriesKey(title); return seriesCache.some(s => s.key === k); },
    // The recording of this showing: same channel and start time (and, when given, the same programme name).
    find(channel, start, title) {
      const c = nrm(String(channel).replace(/\bhd\b/i, '')), t = +start, k = title ? seriesKey(title) : '';
      return this.all().find(e => Math.abs(e.start - t) < 60000 && nrm(String(e.channel).replace(/\bhd\b/i, '')) === c &&
        (!k || seriesKey(e.title) === k || seriesKey(e.title).includes(k) || k.includes(seriesKey(e.title))));
    },
    async sync() {
      if (!this.enabled) { cache = []; seriesCache = []; changed(); return; }
      try {
        [cache, seriesCache] = await Promise.all([backend().list(), backend().series()]); lastErr = '';
        const old = cache.filter(e => e.deletedAt && Date.now() - e.deletedAt > KEEP_DELETED);   // gone for good after 7 days
        if (old.length) { for (const e of old) await backend().remove(e.id); cache = await backend().list(); }
      }
      catch (e) { lastErr = e.message || String(e); }
      changed();
    },
    async record(p, ch) {
      if (this.find(ch.display, p.start)) return;
      await backend().add({ title: p.title, subtitle: p.subtitle || '', description: p.description || '', channel: ch.display, start: +p.start, stop: +p.end, state: '', series: null });
      await this.sync();
    },
    async recordSeries(p, ch) {
      if (!this.isSeries(p.title)) await backend().addSeries({ key: seriesKey(p.title), title: String(p.title).replace(/^\s*(new|live)\s*:\s*/i, ''), channel: ch.display });
      if (!this.find(ch.display, p.start)) await backend().add({ title: p.title, subtitle: p.subtitle || '', description: p.description || '', channel: ch.display, start: +p.start, stop: +p.end, state: '', series: seriesKey(p.title) });
      await this.sync(); return this.fillSeries();
    },
    // Demo: add the other showings in the guide, like TVHeadend does for a series recording.
    // Skips +1 / HD duplicates of the same showing. Repeats are recorded too (like TVHeadend's default).
    async fillSeries() {
      if (this.mode !== 'demo' || typeof dataByChannel === 'undefined' || typeof channels === 'undefined') return 0;
      const keys = new Set(seriesCache.map(s => s.key)); let added = 0; const now = Date.now();
      for (const ch of channels) {
        if (!canRecord(ch.display)) continue;
        for (const p of dataByChannel[ch.id] || []) {
          const k = seriesKey(p.title); if (!keys.has(k) || +p.end < now) continue;
          const all = this.all();
          if (all.some(e => seriesKey(e.title) === k && Math.abs(e.start - p.start) < 3600000)) continue;          // same showing elsewhere
          await demo.add({ title: p.title, subtitle: p.subtitle || '', description: p.description || '', channel: ch.display, start: +p.start, stop: +p.end, state: '', series: k });
          cache = await demo.list(); added++;
        }
      }
      if (added) changed();
      return added;
    },
    async cancel(id) { await backend().remove(id); await this.sync(); },
    async remove(id) { await backend().mark(id, Date.now()); await this.sync(); },          // to Deleted (restorable for 7 days)
    async restore(id) { await backend().mark(id, 0); await this.sync(); },
    async purge(id) { await backend().remove(id); const p = load(POS_KEY, {}); delete p[id]; store(POS_KEY, p); await this.sync(); },
    keepDays: KEEP_DELETED / 864e5,
    daysLeft(e) { return Math.max(0, Math.ceil((e.deletedAt + KEEP_DELETED - Date.now()) / 864e5)); },
    async stopSeries(title, alsoUpcoming, keepId) {
      const k = seriesKey(title); await backend().removeSeries(k);
      if (alsoUpcoming) for (const e of this.byStatus('scheduled').filter(e => seriesKey(e.title) === k && e.id !== keepId)) await backend().remove(e.id);
      if (keepId) { const kept = cache.find(e => e.id === keepId); if (kept && kept.series && backend() === demo) { await demo.remove(keepId); } }
      await this.sync();
    },
    source(e) { return backend().source(e); },
    savePos(id, secs) { const p = load(POS_KEY, {}); if (secs > 5) p[id] = Math.round(secs); else delete p[id]; store(POS_KEY, p); },
    setWatched(id, on) { const w = load(SEEN_KEY, {}); if (on) w[id] = 1; else delete w[id]; store(SEEN_KEY, w); changed(); },
    resetDemo() { localStorage.removeItem(DB_KEY); localStorage.removeItem(POS_KEY); localStorage.removeItem(SEEN_KEY); return this.sync(); },
    seriesKey,
  };
  // Keep "recording now" / "recorded" up to date as time passes.
  setInterval(() => { if (Rec.enabled) changed(); }, 60000);
  Rec.sync();
})();
