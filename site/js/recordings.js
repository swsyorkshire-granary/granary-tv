// Granary TV – recording screens: Record buttons in the Guide, the recordings part of the Library, and the player.
// Uses window.Rec (recorder.js) for the data and NX.ui (next.js) for the shared look.
(function () {
  const RecUI = window.RecUI = {};
  const U = () => window.NX && NX.ui;
  const $id = id => document.getElementById(id);
  const fmtLen = ms => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + ' min'; };
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0'); };
  const cleanTitle = t => String(t || '').replace(/^\s*(new|live)\s*:\s*/i, '');
  const artFor = title => {
    try { const k = granaryNormaliseTitle(cleanTitle(title)), m = granaryMetadataByTitle[k]; return m && m.match_status === 'matched' && m.image_url ? m.image_url : ''; } catch (e) { return ''; }
  };

  // Redraw whatever is showing when recordings change, keeping the remote's place in the panel.
  Rec.onChange(() => {
    if (!window.NX || !NX.ui) return;
    const a = document.activeElement, card = $id('progCard'), inCard = a && card && card.contains(a);
    const box = inCard ? card : $id('panel'), inPanel = a && box && box.contains(a);
    const btns = inPanel ? [...box.querySelectorAll('button,a')] : [], idx = btns.indexOf(a);
    if (NX.tab === 'guide') { NX.ui.render(); if (NX.refreshCard) NX.refreshCard(); }
    else { NX.gridStale = true; NX.ui.renderLibrary(); if (inPanel && RecUI.isRecFilter(NX.libFilter)) RecUI.panel(); RecUI.refreshEpisodes(); }
    if (inPanel && idx >= 0) { const nb = [...box.querySelectorAll('button,a')]; const t = nb[Math.min(idx, nb.length - 1)]; if (t) t.focus({ preventScroll: true }); }
  });

  // ── Guide ───────────────────────────────────────────────────────────
  // Demo: once the guide has listings, put the coming showings of followed series on the list (TVHeadend does this itself).
  let fillT = null;
  RecUI.afterRender = () => { if (!Rec.demo || fillT) return; fillT = setTimeout(() => { Rec.fillSeries().finally(() => { setTimeout(() => { fillT = null; }, 30000); }); }, 300); };
  RecUI.mark = (ch, p) => {
    if (!Rec.enabled) return null; const e = Rec.find(ch.display, p.start, p.title); if (!e) return null;
    return e.status === 'scheduled' && (e.series || Rec.isSeries(e.title)) ? 'series' : e.status;
  };
  RecUI.guideButtons = function (p, ch, acts) {
    if (!Rec.enabled || !Rec.canRecord(ch.display)) return;
    const { h, toast, fmtWhen } = U(), now = new Date(), e = Rec.find(ch.display, p.start, p.title), ser = Rec.isSeries(p.title);
    if (p.end <= now && !e) return;
    let b;
    if (e && e.status === 'recording') { b = h('button', 'btn rec on', '▶ Watch from the start'); b.title = 'It’s recording now'; b.onclick = () => RecUI.play(e); }
    else if (e && e.status === 'completed') { b = h('button', 'btn rec on', '▶ Play recording'); b.onclick = () => RecUI.play(e); }
    else if (e) {
      b = h('button', 'btn rec on', '● Recording set – cancel'); b.title = 'Press to cancel this recording';
      b.onclick = async () => { b.disabled = true; await Rec.cancel(e.id); toast('Cancelled recording ' + cleanTitle(p.title), 'Undo', () => Rec.record(p, ch)); };
    } else {
      b = h('button', 'btn rec', '● Record');
      b.onclick = async () => { b.disabled = true; try { await Rec.record(p, ch); toast('● Will record ' + cleanTitle(p.title) + ' · ' + fmtWhen(p.start)); } catch (err) { toast('Could not set the recording: ' + err.message); b.disabled = false; } };
    }
    acts.append(b);
    if (p.end <= now) return;
    const s = h('button', 'btn rec' + (ser ? ' on' : ''), ser ? '●● Series Link on – cancel' : '●● Series Link');
    s.title = ser ? 'Every episode is being recorded. Press to stop.' : 'Record every episode, whenever it’s on';
    s.onclick = async () => {
      s.disabled = true;
      try {
        if (ser) {
          // cancel the rest of the series, but keep this showing if it was set to record
          const keep = e && (e.status === 'scheduled' || e.status === 'recording');
          await Rec.stopSeries(p.title, true, keep ? e.id : null);
          if (keep && e.status === 'scheduled') await Rec.record(p, ch);
          toast('Series Link cancelled: ' + cleanTitle(p.title) + (keep ? ' – this one will still record' : ''), 'Undo', () => Rec.recordSeries(p, ch));
        }
        else { const n = await Rec.recordSeries(p, ch); toast('●● Series Link set: ' + cleanTitle(p.title) + (n ? ' · ' + (n + 1) + ' showings will record' : '')); }
      } catch (err) { toast('Could not set the series recording: ' + err.message); s.disabled = false; }
    };
    acts.append(s);
  };

  // ── Library ─────────────────────────────────────────────────────────
  const FILTERS = ['rec', 'recnow', 'recsched', 'recseries', 'recdel'];
  RecUI.isRecFilter = f => FILTERS.includes(f);
  function groups() {
    const map = new Map();
    Rec.byStatus('completed').concat(Rec.byStatus('failed'), Rec.byStatus('recording')).forEach(e => { const k = Rec.seriesKey(e.title); if (!map.has(k)) map.set(k, []); map.get(k).push(e); });
    return [...map.entries()].map(([key, eps]) => {
      eps.sort((a, b) => b.start - a.start);
      return { key, title: cleanTitle(eps[0].title), eps, channel: eps[0].channel, newest: eps[0].start, unwatched: eps.filter(x => !x.watched && x.status !== 'recording').length, recording: eps.some(x => x.status === 'recording'), linked: Rec.isSeries(eps[0].title) };
    }).sort((a, b) => b.newest - a.newest);
  }
  RecUI.chips = function (chips) {
    if (!Rec.enabled) return;
    const { h } = U();
    if (NX.recFolder && NX.libFilter === 'rec') {           // inside a programme: Back + its name
      const g = groups().find(x => x.key === NX.recFolder);
      if (g) {
        const b = h('button', 'chip recBack', '‹ Back'); b.onclick = () => RecUI.back(); chips.append(b);
        return;
      }
    }
    const del = Rec.byStatus('deleted').length;
    [['rec', 'Recorded'], ['recsched', 'Scheduled'], ['recdel', 'Marked for deletion']].forEach(([k, l]) => {
      if (k === 'recdel' && !del && NX.libFilter !== k) return;
      const c = h('button', 'chip recChip' + (k === 'recdel' ? ' delChip' : '') + (NX.libFilter === k ? ' on' : ''), l); c.onclick = () => { NX.libFilter = k; NX.recSel = null; NX.recFolder = null; NX.ui.renderLibrary(); }; chips.append(c);
    });
  };
  function items(f) {
    if (f === 'rec') {
      const all = groups();
      if (NX.recFolder) {                                   // inside a programme: one tile per recording
        const g = all.find(x => x.key === NX.recFolder);
        if (g) return g.eps.map(ep => ({ key: 'p:' + ep.id, kind: 'ep', ep, g, title: ep.subtitle || ('Recorded ' + U().fmtWhen(new Date(ep.start))), channel: g.channel }));
        NX.recFolder = null;
      }
      return all.map(g => ({ key: 'g:' + g.key, kind: 'group', g, title: g.title, channel: g.channel }));
    }
    if (f === 'recnow') return Rec.byStatus('recording').sort((a, b) => a.start - b.start).map(e => ({ key: 'e:' + e.id, kind: 'entry', e, title: cleanTitle(e.title), channel: e.channel }));
    if (f === 'recsched') {
      const by = new Map();
      const weekEnd = Date.now() + 7 * 864e5;   // just the coming week
      Rec.byStatus('scheduled').filter(e => e.start < weekEnd).sort((a, b) => a.start - b.start).forEach(e => { const k = Rec.seriesKey(e.title); if (!by.has(k)) by.set(k, []); by.get(k).push(e); });
      return [...by.values()].map(list => ({ key: 'e:' + list[0].id, kind: 'entry', e: list[0], more: list.slice(1), title: cleanTitle(list[0].title), channel: list[0].channel }));
    }
    if (f === 'recdel') return Rec.byStatus('deleted').sort((a, b) => b.deletedAt - a.deletedAt).map(e => ({ key: 'd:' + e.id, kind: 'deleted', e, title: cleanTitle(e.title), channel: e.channel }));
    return Rec.seriesList().map(s => ({ key: 's:' + s.key, kind: 'series', s, title: s.title, channel: s.channel }));
  }
  RecUI.renderGrid = function (grid) {
    const { h, badgeFor, shade, fmtWhen } = U(), f = NX.libFilter, list = items(f);
    if (Rec.error) grid.append(h('div', 'libEmpty', '⚠ Can’t reach the recorder: ' + Rec.error));
    if (!list.length) {
      grid.append(h('div', 'libEmpty', { recdel: 'Nothing marked for deletion. Deleted recordings wait here for ' + Rec.keepDays + ' days so you can restore them.', rec: 'No recordings yet. In the Guide, choose a programme on BBC, ITV, Channel 4 or 5, then Record or Series Link.', recnow: 'Nothing is recording right now.', recsched: 'Nothing scheduled. In the Guide, choose a programme, then Record or Series Link.', recseries: 'No Series Links yet.' }[f]));
      if (NX.tab === 'library') $id('panel').innerHTML = '';
      return;
    }
    if (!list.some(x => x.key === NX.recSel)) NX.recSel = list[0].key;
    const wasTile = document.activeElement && document.activeElement.classList && (document.activeElement.classList.contains('st') || document.activeElement.classList.contains('tileDel'));
    list.forEach(it => {
      const t = h('button', 'st recTile' + (it.key === NX.recSel ? ' sel' : '')); t.dataset.k = it.key;
      const art = h('div', 'art'); art.append(h('span', '', String(it.channel || '').replace(/\s+HD$/i, '')));
      const img = artFor(it.kind === 'ep' ? it.g.title : it.title);
      if (img) { art.style.backgroundImage = 'url("' + img + '")'; art.classList.add('img'); }
      else { const bd = badgeFor(it.channel); art.classList.add('ph'); art.style.background = 'linear-gradient(135deg,' + bd.col + ',' + shade(bd.col) + ')'; art.append(h('i', 'phBadge', bd.label)); }
      const sm = h('small');
      if (it.kind === 'group') {
        const g = it.g; art.append(h('em', 'state ' + (g.recording ? 'live' : g.unwatched ? 'recnew' : 'ready'), g.recording ? '● RECORDING' : g.unwatched ? g.unwatched + ' NEW' : 'WATCHED'));
        sm.textContent = (g.eps.length === 1 ? '1 recording' : g.eps.length + ' recordings') + ' · latest ' + fmtWhen(new Date(g.newest));
        if (g.linked) sm.append(h('span', 'linkNote on', ' · Series linked'));
      } else if (it.kind === 'ep') {
        const ep = it.ep; art.append(h('em', 'state ' + (ep.status === 'recording' ? 'live' : ep.watched ? 'ready' : 'recnew'), ep.status === 'recording' ? '● RECORDING' : ep.watched ? 'WATCHED' : 'NEW'));
        sm.textContent = fmtWhen(new Date(ep.start)) + ' · ' + fmtLen(ep.stop - ep.start) + (ep.resumeAt && !ep.watched ? ' · stopped at ' + clock(ep.resumeAt) : '');
      } else if (it.kind === 'deleted') {
        const e = it.e, d = Rec.daysLeft(e); art.append(h('em', 'state soon', 'DELETED'));
        sm.textContent = (e.subtitle ? e.subtitle + ' · ' : '') + 'gone for good in ' + (d <= 1 ? 'a day' : d + ' days');
      } else if (it.kind === 'entry') {
        const e = it.e; art.append(h('em', 'state ' + (e.status === 'recording' ? 'live' : 'soon'), e.status === 'recording' ? '● RECORDING' : fmtWhen(new Date(e.start)).toUpperCase()));
        const linked = !!(e.series || Rec.isSeries(e.title));
        sm.textContent = e.status === 'recording' ? 'Recording until ' + NX.ui.fmtT(new Date(e.stop)) : e.channel + ' · ' + fmtLen(e.stop - e.start);
        if (linked) sm.append(h('span', 'linkNote on', ' · Series linked'));
        if (it.more && it.more.length) sm.append(h('span', 'linkNote', ' · ' + it.more.length + ' more after this'));
      } else {
        const up = Rec.byStatus('scheduled').filter(e => Rec.seriesKey(e.title) === it.s.key).length;
        art.append(h('em', 'state soon', '●● SERIES')); sm.textContent = up ? up + ' showing' + (up === 1 ? '' : 's') + ' set to record' : 'Waiting for the next showing';
      }
      t.append(art, h('b', '', it.title), sm);
      t.onclick = e => {
        // (a mouse click focuses the tile first, which already selected it – that still counts as the first press)
        // A programme with several recordings opens like a folder, straight away
        if (it.kind === 'group' && it.g.eps.length > 1 && (!NX.tv || e.detail === 0 || NX.recSel === it.key)) { RecUI.openFolder(it.g); return; }
        // First tap shows the recording in the panel; tapping it again plays (OK on the remote plays)
        const firstPress = NX.recSel !== it.key || (e.detail > 0 && Date.now() - (t._selAt || 0) < 500);
        if (firstPress && !(NX.tv && e.detail === 0)) { select(it.key, !(it.kind === 'ep' || it.kind === 'group')); t._selAt = 0; return; }
        if (it.kind === 'ep') { RecUI.play(it.ep); return; }
        if (it.kind === 'group') { RecUI.play(it.g.eps[0]); return; }
        if (NX.phone()) { select(it.key, false); $id('panel').classList.add('open'); return; }
        if (it.kind === 'entry' && it.e.status === 'recording' && !(NX.tv || e.detail === 0)) { RecUI.play(it.e); return; }
        const first = $id('panel').querySelector('.eps .epPlay') || $id('panel').querySelector('.acts button'); if (first) first.focus();
      };
      t.onfocus = () => { if (NX.recSel !== it.key) { select(it.key, false); t._selAt = Date.now(); } };
      const one = it.kind === 'ep' ? it.ep : it.kind === 'group' && it.g.eps.length === 1 ? it.g.eps[0] : null;
      if (one) {
        const w = h('div', 'stWrap'), del = h('button', 'tileDel', 'Delete');
        del.setAttribute('aria-label', 'Delete ' + it.title); del.title = 'Delete – you can restore it for ' + Rec.keepDays + ' days';
        del.onclick = async ev => { ev.stopPropagation(); del.disabled = true; const gt = it.kind === 'ep' ? it.g.title : it.title; await Rec.remove(one.id); U().toast('Marked for deletion: ' + gt + (one.subtitle ? ' – ' + one.subtitle : ''), 'Undo', () => Rec.restore(one.id)); };
        w.append(t, del); grid.append(w);
      } else if (it.kind === 'deleted') {
        const w = h('div', 'stWrap'), rb = h('button', 'tileDel tileRestore', '↩ Restore');
        rb.setAttribute('aria-label', 'Restore ' + it.title); rb.title = 'Put it back in Recordings';
        rb.onclick = async ev => { ev.stopPropagation(); rb.disabled = true; await Rec.restore(it.e.id); U().toast('Restored ' + it.title); };
        w.append(t, rb); grid.append(w);
      } else grid.append(t);
    });
    const shown = [...$id('panel').querySelectorAll('.recPanel')].some(x => x.dataset.k === NX.recSel);
    if (NX.tab === 'library') { if (!shown || !$id('panel').contains(document.activeElement)) RecUI.panel(); if (wasTile) { const el = grid.querySelector('.st.sel'); if (el) el.focus({ preventScroll: true }); } }
  };
  function select(k, activate) {
    NX.recSel = k; $id('libGrid').querySelectorAll('.st').forEach(e => e.classList.toggle('sel', e.dataset.k === k));
    RecUI.panel();
    if (activate && NX.phone()) $id('panel').classList.add('open');
  }
  RecUI.panel = function () {
    const { h, toast, fmtWhen, closeBtn } = U(), panel = $id('panel'), it = items(NX.libFilter).find(x => x.key === NX.recSel);
    if (!it) { panel.innerHTML = ''; return; }
    const text = h('div', 'infoText recPanel'), acts = h('div', 'acts'), title = h('h1', '', it.title); text.dataset.k = it.key;
    if (it.kind === 'ep' || (it.kind === 'group' && it.g.eps.length === 1)) {
      const ep = it.kind === 'ep' ? it.ep : it.g.eps[0], g = it.g;
      text.append(h('div', 'meta', fmtWhen(new Date(ep.start)) + ' · ' + ep.channel + ' · ' + fmtLen(ep.stop - ep.start) + (ep.status === 'recording' ? ' · recording now' : ep.watched ? ' · watched' : '')));
      const t1 = h('h1', '', g.title); if (g.linked) t1.append(h('span', 'tag rec', 'SERIES LINKED')); text.append(t1);
      text.append(h('p', 'desc', [ep.subtitle, ep.description].filter(Boolean).join(' – ')));
      acts.append(h('div', 'okHint', (NX.tv ? 'Press OK to play' : 'Tap it again to play') + (ep.resumeAt && !ep.watched ? ' – carries on from ' + clock(ep.resumeAt) : '')));
      if (NX.tv) {   // remote: Delete lives up here (a bin on the tile would sit in the way of Left/Right)
        const dl = h('button', 'btn', '🗑 Delete');
        dl.onclick = async () => { dl.disabled = true; await Rec.remove(ep.id); toast('Marked for deletion: ' + g.title + (ep.subtitle ? ' – ' + ep.subtitle : ''), 'Undo', () => Rec.restore(ep.id)); };
        acts.append(dl);
      }
    } else if (it.kind === 'group') {
      const g = it.g;
      text.append(h('div', 'meta', g.eps.length + (g.eps.length === 1 ? ' recording' : ' recordings') + ' · ' + g.channel + (g.unwatched ? ' · ' + g.unwatched + ' not watched' : '')));
      if (g.linked) title.append(h('span', 'tag rec', 'SERIES LINKED'));
      text.append(title);
      const latest = g.eps[0]; text.append(h('p', 'desc', latest.description || ''));
      acts.append(h('div', 'okHint', NX.tv ? 'Press OK to see its recordings' : ''));
    } else if (it.kind === 'deleted') {
      const e = it.e, d = Rec.daysLeft(e);
      text.append(h('div', 'meta', 'Marked for deletion · ' + e.channel + ' · ' + fmtWhen(new Date(e.start)) + ' · goes for good in ' + (d <= 1 ? 'a day' : d + ' days') + ' unless you restore it'));
      title.append(h('span', 'tag soon', 'DELETED')); text.append(title, h('p', 'desc', [e.subtitle, e.description].filter(Boolean).join(' – ')));
      if (NX.tv) { const r = h('button', 'btn p', '↩ Restore to Recordings'); r.onclick = async () => { await Rec.restore(e.id); toast('Restored ' + cleanTitle(e.title)); }; acts.append(r); }
      else acts.append(h('div', 'okHint', 'Tap Restore on the tile to put it back'));
    } else if (it.kind === 'entry') {
      const e = it.e;
      text.append(h('div', 'meta', e.channel + ' · ' + fmtWhen(new Date(e.start)) + '–' + NX.ui.fmtT(new Date(e.stop)) + (e.status === 'recording' ? ' · recording now' : '')));
      const linked = !!(e.series || Rec.isSeries(e.title));
      if (e.status === 'recording') title.append(h('span', 'tag rec', '● RECORDING'));
      else if (linked) title.append(h('span', 'tag rec', 'SERIES LINKED'));
      text.append(title, h('p', 'desc', [e.subtitle, e.description].filter(Boolean).join(' – ')));
      if (it.more && it.more.length) text.append(h('div', 'meta', 'Then: ' + it.more.slice(0, 4).map(x => fmtWhen(new Date(x.start))).join(' · ') + (it.more.length > 4 ? ' and ' + (it.more.length - 4) + ' more' : '')));
      if (e.status === 'recording') { const w = h('button', 'btn p', '▶ Watch from the start'); w.onclick = () => RecUI.play(e); acts.append(w); }
      const c = h('button', 'btn', e.status === 'recording' ? '■ Stop recording' : '✕ Don’t record'); let armed = false;
      c.onclick = async () => { if (!armed) { armed = true; c.textContent = 'Press again to confirm'; return; } await Rec.cancel(e.id); toast((e.status === 'recording' ? 'Stopped ' : 'Won’t record ') + cleanTitle(e.title)); };
      acts.append(c);
      if (Rec.isSeries(e.title)) { const s = h('button', 'btn', '●● Cancel Series Link'); s.onclick = async () => { await Rec.stopSeries(e.title, true); toast('Series Link cancelled: ' + cleanTitle(e.title)); }; acts.append(s); }
    } else {
      const up = Rec.byStatus('scheduled').filter(e => Rec.seriesKey(e.title) === it.s.key).sort((a, b) => a.start - b.start);
      text.append(h('div', 'meta', 'Series Link · every episode' + (up[0] ? ' · next ' + fmtWhen(new Date(up[0].start)) + ' on ' + up[0].channel : '')));
      title.append(h('span', 'tag rec', 'SERIES LINKED')); text.append(title);
      text.append(h('p', 'desc', up.length ? up.map(e => fmtWhen(new Date(e.start)) + ' · ' + e.channel).join('\n') : 'No showings in the guide yet. It will record them as soon as they appear.'));
      const s = h('button', 'btn', '●● Cancel Series Link'); let armed = false;
      s.onclick = async () => { if (!armed) { armed = true; s.textContent = 'Press again to cancel – recordings already made are kept'; return; } await Rec.stopSeries(it.s.title, true); toast('Series Link cancelled: ' + it.s.title); };
      acts.append(s);
    }
    panel.innerHTML = ''; panel.append(closeBtn(), text, acts);
  };

  // Folders: a programme with several recordings opens in place, one tile per recording
  RecUI.openFolder = function (g) {
    NX.recFolder = g.key; NX.recSel = 'p:' + g.eps[0].id; NX.recFolderFrom = 'g:' + g.key;
    NX.ui.renderLibrary();
    const f = $id('libGrid').querySelector('.st'); if (f && (NX.tv || document.documentElement.classList.contains('remoteNav'))) f.focus({ preventScroll: true });
  };
  RecUI.back = function () {
    if (!window.NX || NX.tab !== 'library' || !NX.recFolder) return false;
    NX.recFolder = null; NX.recSel = NX.recFolderFrom || null; NX.ui.renderLibrary();
    const t = $id('libGrid').querySelector('.st.sel'); if (t && (NX.tv || document.documentElement.classList.contains('remoteNav'))) t.focus({ preventScroll: true });
    return true;
  };
  // Episodes card (tap a recorded programme again, or OK on the remote)
  let epsShown = null;
  RecUI.episodes = function (g) {
    const { h, toast, fmtWhen } = U(), body = $id('progBody'); epsShown = g.key; body.innerHTML = '';
    const head = h('div', 'cardHead'), x = h('button', 'close', '✕ Close'); x.onclick = () => RecUI.closeEpisodes();
    head.append(h('div', 'meta', (g.eps.length === 1 ? '1 recording' : g.eps.length + ' recordings') + ' · ' + g.channel + (g.unwatched ? ' · ' + g.unwatched + ' not watched' : '')), x);
    const t = h('h1', '', g.title); if (g.linked) t.append(h('span', 'tag rec', 'SERIES LINKED'));
    const eps = h('div', 'eps cardEps');
    g.eps.forEach(ep => {
      const row = h('div', 'ep' + (ep.watched ? ' seen' : ''));
      const pb = h('button', 'epPlay');
      pb.append(h('b', '', (ep.status === 'recording' ? '● Recording now – ' : ep.watched ? '✓ ' : '▶ ') + (ep.subtitle || fmtWhen(new Date(ep.start)))),
        h('small', '', fmtWhen(new Date(ep.start)) + ' · ' + ep.channel + ' · ' + fmtLen(ep.stop - ep.start) + (ep.resumeAt && !ep.watched ? ' · stopped at ' + clock(ep.resumeAt) : '') + (ep.status === 'failed' ? ' · ⚠ recording had a problem' : '')));
      if (ep.description) pb.title = ep.description;
      pb.onclick = () => { RecUI.closeEpisodes(true); RecUI.play(ep); };
      const del = h('button', 'epDel', '🗑'); del.setAttribute('aria-label', 'Delete ' + (ep.subtitle || 'this recording'));
      del.title = 'Moves it to Deleted – you can restore it for ' + Rec.keepDays + ' days';
      del.onclick = async () => { del.disabled = true; await Rec.remove(ep.id); toast('Marked for deletion: ' + g.title + (ep.subtitle ? ' – ' + ep.subtitle : ''), 'Undo', () => Rec.restore(ep.id)); };
      row.append(pb, del); eps.append(row);
    });
    body.append(head, t, eps);
    $id('progCard').classList.add('open');
    setTimeout(() => { const f = eps.querySelector('.epPlay') || x; f.focus(); }, 30);
  };
  RecUI.closeEpisodes = function (quiet) {
    $id('progCard').classList.remove('open'); epsShown = null;
    if (!quiet) { const t = $id('libGrid').querySelector('.st.sel'); if (t) t.focus({ preventScroll: true }); }
  };
  // keep an open episodes card up to date (after a delete or restore)
  RecUI.refreshEpisodes = function () {
    if (!epsShown || !$id('progCard').classList.contains('open')) return;
    const g = groups().find(x => x.key === epsShown); if (g) RecUI.episodes(g); else RecUI.closeEpisodes();
  };

  // ── Player ──────────────────────────────────────────────────────────
  let P = null, cur = null, hls = null, hideT = null, saveT = null;
  function build() {
    const { h } = U();
    P = h('div', 'cloudPanel player'); P.id = 'recPlayer';
    P.innerHTML = '<video playsinline webkit-playsinline preload="auto"></video>' +
      '<div class="pTop"><b class="pTitle"></b><span class="pSub"></span></div>' +
      '<div class="pMsg"></div>' +
      '<div class="pBottom"><div class="pBar" tabindex="0" role="slider" aria-label="Position – Left and Right to move, hold to go faster"><i></i></div><div class="pTimes"><span class="pNow">0:00</span><span class="pLen"></span></div>' +
      '<div class="pBtns"><button class="pb" data-a="back">⟲ 30s</button><button class="pb pp" data-a="toggle">❚❚ Pause</button><button class="pb" data-a="fwd">30s ⟳</button>' +
      '<button class="pb" data-a="skip">⏭ Skip 2 min</button><button class="pb" data-a="restart" hidden>⏮ Start again</button><button class="pb close" data-a="close">✕ Close</button></div></div>';
    document.body.append(P);
    const v = P.querySelector('video');
    P.querySelectorAll('.pb').forEach(b => b.onclick = () => act(b.dataset.a));
    P.querySelector('.pBar').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); if (v.duration) v.currentTime = (e.clientX - r.left) / r.width * dur(); wake(); };
    v.addEventListener('timeupdate', tick); v.addEventListener('play', tick); v.addEventListener('pause', tick);
    v.addEventListener('ended', () => { if (cur && cur.status === 'completed') Rec.setWatched(cur.id, true); msg('Finished'); wake(true); });
    v.addEventListener('error', () => fail('this screen couldn’t play it (' + (v.error ? 'code ' + v.error.code : 'unknown') + ')'));
    v.onclick = () => act('toggle');
    P.addEventListener('pointermove', () => wake()); P.addEventListener('keydown', () => wake(), true);
    window.addEventListener('keydown', keys, true);   // window: ahead of the remote's arrow-key focus moving (tvnav)
  }
  const vid = () => P.querySelector('video');
  const dur = () => { const v = vid(); return isFinite(v.duration) && v.duration > 0 ? v.duration : (v.seekable && v.seekable.length ? v.seekable.end(v.seekable.length - 1) : 0); };
  function msg(t) { const m = P.querySelector('.pMsg'); m.textContent = t || ''; m.classList.toggle('show', !!t); if (t) setTimeout(() => { if (m.textContent === t) m.classList.remove('show'); }, 4000); }
  function fail(why) { msg('⚠ Can’t play: ' + why); wake(true); }
  function wake(stay) {
    P.classList.add('awake'); clearTimeout(hideT);
    // Stay up longer while you're moving along the buttons, so Close is easy to reach on a slow TV remote
    const onBtn = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('pb');
    if (!stay) hideT = setTimeout(() => { if (P && !vid().paused) P.classList.remove('awake'); }, onBtn ? 12000 : 4500);
  }
  function tick() {
    const v = vid(), d = dur();
    if (scrub) return;   // the bar shows where you're moving to
    P.querySelector('.pNow').textContent = clock(v.currentTime);
    P.querySelector('.pLen').textContent = d ? clock(d) + (cur && cur.status === 'recording' ? ' so far' : '') : '';
    P.querySelector('.pBar i').style.width = d ? Math.min(100, v.currentTime / d * 100) + '%' : '0';
    P.querySelector('.pp').textContent = v.paused ? '▶ Play' : '❚❚ Pause';
    if (cur && d && cur.status === 'completed' && v.currentTime / d > 0.92 && !cur.watched) { cur.watched = true; Rec.setWatched(cur.id, true); }
  }
  function act(a) {
    const v = vid(); wake();
    if (a === 'toggle') { if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }
    else if (a === 'back') v.currentTime = Math.max(0, v.currentTime - 30);
    else if (a === 'fwd') v.currentTime = Math.min(dur() - 1, v.currentTime + 30);
    else if (a === 'skip') { v.currentTime = Math.min(dur() - 1, v.currentTime + 120); msg('Skipped 2 minutes'); }
    else if (a === 'restart') { v.currentTime = 0; P.querySelector('[data-a=restart]').hidden = true; }
    else if (a === 'close') RecUI.close();
  }
  // Scrubbing: Left / Right on the bar (or the remote's ⏪ ⏩) move along; hold to go faster.
  // The picture jumps once you let go, so a slow TV isn't asked to seek dozens of times.
  let scrub = null, scrubT = null;
  function scrubBy(dir, held) {
    const v = vid(), d = dur(); if (!d) return;
    const now = Date.now();
    if (!scrub) scrub = { t: v.currentTime, was: !v.paused };
    let rate = 0;
    if (!held) { scrub.t += dir * 30; scrub.from = now; scrub.at = now; }            // a tap: 30 seconds
    else {                                                                            // held: speeds up the longer you hold
      const heldFor = now - (scrub.from || now), dt = Math.min(250, now - (scrub.at || now));
      rate = heldFor < 1000 ? 60 : heldFor < 2500 ? 120 : heldFor < 5000 ? 300 : 600;   // seconds of programme per second held
      scrub.t += dir * rate * dt / 1000; scrub.at = now;
    }
    scrub.t = Math.max(0, Math.min(d - 1, scrub.t));
    P.querySelector('.pBar i').style.width = scrub.t / d * 100 + '%';
    P.querySelector('.pNow').textContent = clock(scrub.t);
    msg((dir > 0 ? '⏩ ' : '⏪ ') + clock(scrub.t) + (rate ? '   ×' + rate : ''));
    P.classList.add('scrubbing'); wake(true);
    clearTimeout(scrubT); scrubT = setTimeout(scrubDone, held ? 700 : 500);
  }
  function scrubDone() {
    clearTimeout(scrubT); if (!scrub) return;
    const v = vid(), s0 = scrub; scrub = null; P.classList.remove('scrubbing');
    v.currentTime = s0.t; if (s0.was && v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    wake(); tick();
  }
  function keys(e) {
    if (!P || !P.classList.contains('open')) return;
    const k = e.key, c = e.keyCode;
    const ff = k === 'MediaFastForward' || c === 417 || c === 228, rw = k === 'MediaRewind' || c === 412 || c === 227;
    const onBar = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('pBar');
    if (ff || rw || (onBar && (k === 'ArrowRight' || k === 'ArrowLeft'))) {
      e.preventDefault(); e.stopPropagation();
      const held = e.repeat || (scrub && scrub.last && Date.now() - scrub.last < 350);
      scrubBy(ff || k === 'ArrowRight' ? 1 : -1, !!held); scrub.last = Date.now(); return;
    }
    if (onBar && (k === 'ArrowDown' || k === 'ArrowUp')) {   // off the bar: Down to the buttons (Pause first), Up straight to Close
      e.preventDefault(); e.stopPropagation(); wake();
      const t = P.querySelector(k === 'ArrowUp' ? '.pb.close' : '.pb.pp'); if (t) t.focus(); return;
    }
    if (onBar && k === 'Enter') { e.preventDefault(); e.stopPropagation(); if (scrub) scrubDone(); else act('toggle'); return; }
    const map = { MediaPlayPause: 'toggle', MediaPlay: 'toggle', MediaPause: 'toggle', MediaRewind: 'back', MediaFastForward: 'fwd', MediaTrackNext: 'skip', MediaStop: 'close' };
    const byCode = { 415: 'toggle', 19: 'toggle', 412: 'back', 417: 'fwd', 413: 'close', 179: 'toggle', 227: 'back', 228: 'fwd' };
    const a = map[k] || byCode[c] || (k === ' ' && document.activeElement === document.body ? 'toggle' : null);
    if (a) { e.preventDefault(); e.stopPropagation(); act(a); return; }
    if (!P.classList.contains('awake') && /^Arrow|Enter/.test(k)) {
      e.preventDefault(); e.stopPropagation(); wake();
      const bar = P.querySelector('.pBar');
      if (k === 'ArrowRight' || k === 'ArrowLeft') { bar.focus(); scrubBy(k === 'ArrowRight' ? 1 : -1, false); scrub.last = Date.now(); }
      else if (k === 'Enter') { const f = P.querySelector('.pp'); if (f) f.focus(); }
      else bar.focus();
    }
  }
  function loadHlsJs() {
    if (window.Hls) return Promise.resolve();
    return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js'; s.onload = ok; s.onerror = () => no(new Error('could not load the stream player')); document.head.append(s); });
  }
  RecUI.play = async function (e) {
    if (!P) build();
    cur = e; const v = vid();
    P.querySelector('.pTitle').textContent = cleanTitle(e.title);
    P.querySelector('.pSub').textContent = [e.subtitle, e.channel, U().fmtWhen(new Date(e.start))].filter(Boolean).join(' · ') + (e.status === 'recording' ? ' · still recording' : '') + (Rec.demo ? ' · demo picture' : '');
    P.querySelector('[data-a=restart]').hidden = true; msg('');
    P.classList.add('open'); wake();
    setTimeout(() => { const f = P.querySelector('.pp'); if (f) f.focus(); }, 30);
    if (hls) { hls.destroy(); hls = null; }
    const src = Rec.source(e);
    try {
      if (src.type === 'hls' && !v.canPlayType('application/vnd.apple.mpegurl')) {
        await loadHlsJs(); if (!window.Hls || !Hls.isSupported()) throw new Error('this browser can’t play streams');
        hls = new Hls(); hls.loadSource(src.url); hls.attachMedia(v);
        hls.on(Hls.Events.ERROR, (ev, d) => { if (d.fatal) fail(d.details); });
      } else v.src = src.url;
    } catch (err) { fail(err.message); return; }
    const resume = e.resumeAt && e.status === 'completed' ? e.resumeAt : 0;
    v.addEventListener('loadedmetadata', function once() {
      v.removeEventListener('loadedmetadata', once);
      if (resume > 20 && (!dur() || resume < dur() - 30)) { v.currentTime = resume; msg('Carrying on from ' + clock(resume)); P.querySelector('[data-a=restart]').hidden = false; }
    });
    const p = v.play(); if (p && p.catch) p.catch(() => { tick(); wake(true); });
    clearInterval(saveT); saveT = setInterval(() => { if (cur && !v.paused) Rec.savePos(cur.id, v.currentTime); }, 5000);
  };
  RecUI.close = function () {
    if (!P) return; const v = vid();
    if (cur) { const d = dur(); Rec.savePos(cur.id, d && v.currentTime > d - 30 ? 0 : v.currentTime); }
    clearInterval(saveT); v.pause();
    if (hls) { hls.destroy(); hls = null; }
    v.removeAttribute('src'); try { v.load(); } catch (e) {}
    P.classList.remove('open', 'awake'); cur = null;
    if (window.NX && NX.ui) { if (NX.tab === 'library') NX.ui.renderLibrary(); else NX.ui.render(); }
  };

  // ── Settings ────────────────────────────────────────────────────────
  RecUI.settings = function () {
    const list = document.querySelector('#settingsPanel .settingsList'); if (!list || $id('recSetting')) return;
    const b = document.createElement('button'); b.id = 'recSetting';
    const label = () => {
      b.textContent = 'Recordings: ' + ({ off: 'Off', demo: 'Demo (sample recordings)', server: 'Home recorder' + (Rec.serverUrl ? ' (' + Rec.serverUrl.replace(/^https?:\/\//, '').replace(/:\d+$/, '') + ')' : '') }[Rec.mode] || Rec.mode);
      row.style.display = Rec.mode === 'server' || !NX.tv ? '' : 'none';
    };
    b.onclick = () => {
      const next = { off: 'demo', demo: Rec.serverUrl ? 'server' : 'off', server: 'off' }[Rec.mode] || 'off';
      Rec.setMode(next); label();
      if (next === 'server') RecUI.testServer(true);
      if (NX.ui) NX.ui.toast({ demo: 'Recordings demo on – sample recordings to try things out', server: 'Using your home recorder', off: 'Recordings hidden' }[next]);
    };
    // Home recorder address (the Granary bridge on the laptop). Saved to your account so your other devices pick it up.
    const row = document.createElement('div'); row.id = 'recServerRow'; row.className = 'recServerRow';
    const inp = document.createElement('input'); inp.type = 'url'; inp.placeholder = 'https://yourname.duckdns.org:8443'; inp.value = Rec.serverUrl;
    inp.setAttribute('aria-label', 'Home recorder address');
    const save = document.createElement('button'); save.textContent = 'Connect';
    const st = document.createElement('span'); st.className = 'recServerStatus';
    save.onclick = async () => {
      let u = inp.value.trim().replace(/\/+$/, ''); if (!u) return;
      if (!/^https:\/\//.test(u)) u = 'https://' + u.replace(/^http:\/\//, '');
      if (!/:\d+$/.test(u)) u += ':8443';
      inp.value = u; st.textContent = 'Checking…';
      const ok = await RecUI.ping(u);
      if (!ok) { st.textContent = '✗ Can\'t reach the recorder at that address – is the laptop on?'; return; }
      Rec.setServer(u); Rec.setMode('server'); label(); st.textContent = ok.tvheadend ? '✓ Connected' : '✓ Bridge found, but TVHeadend isn\'t answering';
      RecUI.shareServer(u);
    };
    const lab = document.createElement('span'); lab.textContent = 'Home recorder address';
    row.append(lab, inp, save, st);
    label();
    const sky = $id('skyStatus'); list.insertBefore(b, sky || null); list.insertBefore(row, sky || null);
  };
  RecUI.ping = async function (u) {
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
      const r = await fetch(u.replace(/\/+$/, '') + '/granary/ping', { signal: c.signal, cache: 'no-store' }); clearTimeout(t);
      const j = await r.json(); return j && j.ok ? j : null;
    } catch (e) { return null; }
  };
  RecUI.testServer = async function (quiet) {
    const ok = Rec.serverUrl && await RecUI.ping(Rec.serverUrl);
    const st = document.querySelector('#recServerRow .recServerStatus');
    if (st) st.textContent = ok ? (ok.tvheadend ? '✓ Connected' : '✓ Bridge found, but TVHeadend isn\'t answering') : '✗ Can\'t reach the home recorder';
    if (!ok && !quiet && NX.ui) NX.ui.toast('Can\'t reach the home recorder – is the laptop on?');
    return ok;
  };
  // Keep the address on your account, so the LG, Fire Stick and iPads all find the recorder without typing it.
  RecUI.shareServer = async function (u) {
    try { if (typeof currentUser !== 'undefined' && currentUser && window.granaryClient) await granaryClient.auth.updateUser({ data: { granary_recorder_url: u } }); } catch (e) {}
  };
  RecUI.adoptServer = function () {
    try {
      const u = typeof currentUser !== 'undefined' && currentUser && currentUser.user_metadata && currentUser.user_metadata.granary_recorder_url;
      if (!u) return false;
      const ADOPT = 'granary-recorder-adopted';
      if (localStorage.getItem(ADOPT) === u) return true;     // already joined (and maybe switched off since – respect that)
      localStorage.setItem(ADOPT, u); Rec.setServer(u); Rec.setMode('server');
      const b = $id('recSetting'); if (b) { b.remove(); const r = $id('recServerRow'); if (r) r.remove(); RecUI.settings(); }
      if (window.NX && NX.ui) NX.ui.toast('Found your home recorder');
      return true;
    } catch (e) { return false; }
  };
  { let tries = 0; const t = setInterval(() => { if (RecUI.adoptServer() || ++tries > 60) clearInterval(t); }, 3000); }
  document.addEventListener('DOMContentLoaded', () => RecUI.settings());
  if (document.readyState !== 'loading') RecUI.settings();
})();
