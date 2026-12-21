// Recordings (v2.1): demo recorder, Record / Series Link in the details card, Recordings page, player, TV remote.
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../site');
const server = http.createServer((q, r) => { const f = path.join(root, new URL(q.url, 'http://x').pathname); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(f).pipe(r); }).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const t0 = new Date(); t0.setHours(0, 0, 0, 0); const at = (d, h) => new Date(+t0 + d * 864e5 + h * 36e5).toISOString();
const stub = `(()=>{
const db=window.__db={library_items:[{id:'v1',title:'Vera',channel:'ITV1',status:'wanted',created_at:'${at(-1, 9)}',start_at:'${at(-1, 20)}',end_at:'${at(-1, 22)}',series_link:true,series_auto:true}],programme_metadata:[],programme_provider_links:[]};
window.__ops=[];
function q(t){const st={op:'select',ids:null};const p={select(){return p},eq(){return p},order(){return p},limit(){return p},ilike(){return p},maybeSingle(){st.one=1;return p},single(){st.one=1;return p},
 in(col,ids){st.ids=ids;return p},insert(r){st.op='insert';st.row=r;return p},upsert(r){st.op='upsert';st.row=r;return p},update(r){st.op='update';st.row=r;return p},delete(){st.op='delete';return p},
 then(a,b){const L=db[t]=db[t]||[];let d=L;if(st.op!=='select')window.__ops.push({t,op:st.op,row:st.row,ids:st.ids});
  if(st.op==='insert'){[].concat(st.row).forEach(r=>L.push(Object.assign({id:'n'+L.length,created_at:new Date().toISOString()},r)));d=st.row}
  if(st.op==='update'){L.forEach(r=>{if(!st.ids||st.ids.includes(r.id))Object.assign(r,st.row)});d=st.row}
  if(st.op==='delete'){db[t]=L.filter(r=>!(st.ids||[]).includes(r.id));d=null}
  if(st.op==='upsert'){d=st.row}
  if(st.one&&Array.isArray(d))d=d[0]||null;return Promise.resolve({data:d,error:null}).then(a,b)}};return p}
const u={id:'u1',email:'t@example.com',user_metadata:{}};window.supabase={createClient(){return{from:q,auth:{getSession:()=>Promise.resolve({data:{session:{user:u}}}),getUser:()=>Promise.resolve({data:{user:u}}),onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}}},signOut:()=>Promise.resolve({}),updateUser:()=>Promise.resolve({data:{user:u}})}}}};})();`;
let fail = 0; const check = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
async function open(url, vp) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width < 800 });
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e)));
  await page.addInitScript(() => { if (!sessionStorage.getItem('t')) { localStorage.clear(); localStorage.setItem('granary-recorder', JSON.stringify('demo')); sessionStorage.setItem('t', '1'); } });
  await page.clock.install({ time: new Date(+t0 + 20 * 36e5 + 40 * 6e4) });
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await page.route('https://api.open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ current: { temperature_2m: 7.4, weather_code: 3 }, daily: { temperature_2m_max: [9], temperature_2m_min: [3] } }) }));
  await page.route('https://api.tvmaze.com/**', r => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.route('**/functions/v1/find-links', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"best":{}}' }));
  await page.route('https://www.ontvnow.co.uk/**', r => { const u = new URL(r.request().url()); if (u.pathname.endsWith('/channels')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: [{ id: 1, name: 'BBC One Yorkshire HD' }, { id: 2, name: 'BBC Two HD' }, { id: 3, name: 'ITV1 Calendar HD' }, { id: 12, name: 'Channel 4 North HD' }, { id: 13, name: '5 HD' }] }) });
    const id = Number(u.searchParams.get('channel_id')), out = [];
    for (let d = -7; d < 7; d++) for (let h = 6; h < 24; h++) out.push({ title: id === 3 && h === 20 ? 'Vera' : id === 2 && h === 21 ? 'Coast' : 'Show ' + id + '-' + h, start: at(d, h), end: at(d, h + 1), description: 'About show ' + h });
    const f0 = new Date(u.searchParams.get('from')), f1 = new Date(u.searchParams.get('to'));
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: out.filter(x => new Date(x.start) >= f0 && new Date(x.start) <= f1) }) }); });
  await page.goto(base + '/' + url);
  await page.waitForFunction(() => /refreshed|saved/i.test(document.getElementById('status').textContent), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  return page;
}

// ── iPad ──
let page = await open('index.html', { width: 1180, height: 820 });
check(await page.evaluate(() => Rec.mode) === 'demo', 'demo recorder is on');
await page.waitForTimeout(800);
check(await page.evaluate(() => Rec.byStatus('scheduled').filter(e => e.title === 'Vera').length) >= 5, 'the demo Vera Series Link picks up the coming showings from the guide');
check(await page.locator('.tile.recd', { hasText: 'Vera' }).count() >= 1, 'grid marks Vera showings that will record');
const tap = async t => { await page.evaluate(t => { const el = [...document.querySelectorAll('.tile')].find(x => x.textContent.includes(t)); el.scrollIntoView({ inline: 'center', block: 'nearest' }); }, t); await page.locator('.tile', { hasText: t }).first().click(); await page.waitForTimeout(150); await page.locator('.tile', { hasText: t }).first().click(); await page.waitForTimeout(200); };
await tap('Show 1-22');
const recBtn = page.locator('#progCard .btn.rec', { hasText: /^● Record$/ });
check(await recBtn.count() === 1, 'Show 1-22 (BBC One) details card offers ● Record');
check(await page.locator('#progCard .btn.rec', { hasText: /^●● Series Link$/ }).count() === 1, 'and ●● Series Link');
await recBtn.click(); await page.waitForTimeout(400);
check(/Recording set/.test(await page.textContent('#progCard')), 'after Record the card says the recording is set');
check(await page.locator('.tile.recd', { hasText: 'Show 1-22' }).count() === 1 && /Recording set/.test(await page.locator('.tile', { hasText: 'Show 1-22' }).first().textContent()), 'the grid says “Recording set” on it');
check(/Will record Show 1-22/.test(await page.textContent('#toast')), 'toast confirms the recording');
await page.locator('#progCard .btn.rec', { hasText: 'Recording set' }).click(); await page.waitForTimeout(400);
check(await page.locator('.tile.recd', { hasText: 'Show 1-22' }).count() === 0, 'pressing it again cancels the recording');
await page.locator('#progCard .close').click();
await tap('Coast');
await page.locator('#progCard .btn.rec', { hasText: 'Series Link' }).click(); await page.waitForTimeout(800);
const coast = await page.evaluate(() => Rec.byStatus('scheduled').filter(e => e.title === 'Coast').length);
check(coast >= 5, 'Series Link schedules the coming Coast showings: ' + coast);
check(/Series Link on/.test(await page.textContent('#progCard')), 'card shows the Series Link is on');
check(/Series linked/.test(await page.locator('.tile', { hasText: 'Coast' }).first().textContent()), 'grid says “Series linked” on a series-linked programme');
await page.locator('#progCard .btn.rec', { hasText: 'Series Link on' }).click(); await page.waitForTimeout(800);
const coastAfter = await page.evaluate(() => Rec.byStatus('scheduled').filter(e => e.title === 'Coast'));
check(coastAfter.length === 1 && !(await page.evaluate(() => Rec.isSeries('Coast'))) && /this one will still record/.test(await page.textContent('#toast')), 'cancelling the Series Link keeps this showing recording: ' + coastAfter.length);
const ct = (await page.locator('.tile', { hasText: 'Coast' }).first().textContent()).trim();
check(/Recording set/.test(ct) && !/Series linked/.test(ct), 'grid now says Recording set on it: ' + ct);
await page.locator('#progCard .btn.rec', { hasText: /^●● Series Link$/ }).click(); await page.waitForTimeout(800);
await page.locator('#progCard .close').click();
check(await page.evaluate(() => !Rec.canRecord('Sky Atlantic') && Rec.canRecord('BBC One Yorkshire HD') && Rec.canRecord('ITV1 Calendar HD') && Rec.canRecord('Channel 4 North HD') && Rec.canRecord('5 HD')), 'only Freeview channels are recordable');
const sched = await page.evaluate(() => Rec.byStatus('scheduled').length);
// Recordings page
await page.click('#recBtn'); await page.waitForTimeout(500);
check(await page.locator('#libChips .chip.on', { hasText: /^Recorded$/ }).count() === 1 && await page.locator('#libChips .chip', { hasText: /^Scheduled$/ }).count() === 1 && await page.locator('#libChips .chip').count() === 2, 'Recordings opens on Recorded, with just Recorded / Scheduled (no counts)');
const tiles = await page.locator('#libGrid .st').allTextContents();
check(tiles.length === 5 && /Vera/.test(tiles.join()) && /University Challenge/.test(tiles.join()), 'recordings grouped by programme: ' + tiles.length);
check(/Series linked/.test(await page.locator('#libGrid .st', { hasText: 'Vera' }).textContent()) && !/Series linked/.test(await page.locator('#libGrid .st', { hasText: 'Gogglebox' }).textContent()) && await page.locator('#libGrid .sdot').count() === 0, '“Series linked” written on Vera only (no red dots)');
// Vera has 3 recordings: tapping it opens them in place as tiles (a folder)
await page.locator('#libGrid .st', { hasText: 'Vera' }).click(); await page.waitForTimeout(250);
check(await page.locator('#recPlayer.open').count() === 0 && await page.locator('#progCard.open').count() === 0, 'tapping Vera doesn’t play or pop up a list');
check(await page.locator('#libGrid .st').count() === 3 && await page.locator('#libChips .recBack').count() === 1 && !/recordings/.test(await page.textContent('#libChips')), 'it opens in place: one tile per recording, with ‹ Back');
check(/RECORDING/.test(await page.locator('#libGrid .st').first().textContent()) && /Series 14 · Episode 2/.test(await page.locator('#libGrid .st').nth(1).textContent()), 'tiles show tonight’s (recording now) and each episode');
const ep2 = page.locator('#libGrid .st', { hasText: 'Episode 2' });
check(await page.locator('#panel .acts button').count() === 0, 'no Play / Delete buttons up in the panel');
await ep2.click(); await page.waitForTimeout(300);
check(await page.locator('#recPlayer.open').count() === 0 && /Series 14 · Episode 2/.test(await page.textContent('#panel')) && /Tap it again to play/.test(await page.textContent('#panel')), 'tapping a recording first shows it in the panel (doesn’t play)');
await ep2.click(); await page.waitForTimeout(500);
check(await page.locator('#recPlayer.open').count() === 1 && /Series 14/.test(await page.textContent('#recPlayer .pSub')), 'tapping it again plays it');
await page.locator('#recPlayer .pb.close').click(); await page.waitForTimeout(200);
check(await page.locator('#recPlayer.open').count() === 0 && await page.locator('#libGrid .st').count() === 3, 'Close goes back to the folder');
const del1 = page.locator('.stWrap', { hasText: 'Episode 1' }).locator('.tileDel');
check(await page.locator('#libGrid .tileDel').count() === 3, 'each recording tile has its own Delete');
await del1.click(); await page.waitForTimeout(300);
check(await page.locator('#libGrid .st').count() === 2 && /Marked for deletion/.test(await page.textContent('#toast')) && await page.locator('#recPlayer.open').count() === 0, 'Delete on the tile moves that recording to Deleted (with Undo), without playing it');
await page.locator('#toast button', { hasText: 'Undo' }).click(); await page.waitForTimeout(300);
check(await page.locator('#libGrid .st').count() === 3, 'Undo puts it straight back');
await page.locator('.stWrap', { hasText: 'Episode 1' }).locator('.tileDel').click(); await page.waitForTimeout(300);
await page.locator('#libChips .recBack').click(); await page.waitForTimeout(200);
check(await page.locator('#libGrid .st').count() === 5 && await page.locator('#libChips .chip', { hasText: 'Recorded' }).count() === 1, '‹ Back returns to all recordings');
await page.locator('#libChips .chip', { hasText: 'Marked for deletion' }).click(); await page.waitForTimeout(200);
check(!/Delete now/.test(await page.locator('#panel').textContent()), 'no Delete now – deleted shows go for good on their own after 7 days');
check(await page.locator('#libGrid .st').count() === 1 && /7 days/.test(await page.textContent('#libGrid .st')), 'Deleted shows it, with 7 days to go');
check(await page.locator('#panel .btn', { hasText: 'Restore' }).count() === 0, 'Restore is on the tile, not at the top');
await page.locator('#libGrid .tileRestore').click(); await page.waitForTimeout(300);
check(await page.evaluate(() => Rec.byStatus('deleted').length) === 0, 'Restore brings it back to Recordings');
await page.locator('#libChips .chip', { hasText: 'Recorded' }).click(); await page.waitForTimeout(200);
// Gogglebox has one recording: tap shows it, Delete from the panel
check(await page.locator('.stWrap', { hasText: 'Gogglebox' }).locator('.tileDel').count() === 1 && await page.locator('.stWrap', { hasText: 'Vera' }).count() === 0, 'a programme with one recording has Delete on its tile (a folder like Vera doesn’t)');
await page.locator('.stWrap', { hasText: 'Gogglebox' }).locator('.tileDel').click(); await page.waitForTimeout(300);
const goneId = await page.evaluate(() => Rec.byStatus('deleted')[0].id);
await page.evaluate(() => { const db = JSON.parse(localStorage.getItem('granary-rec-demo')); db.entries.forEach(e => { if (e.deletedAt) e.deletedAt -= 8 * 864e5; }); localStorage.setItem('granary-rec-demo', JSON.stringify(db)); return Rec.sync(); }); await page.waitForTimeout(200);
check(await page.evaluate(id => !Rec.all().some(e => e.id === id), goneId), 'after 7 days a deleted recording is removed for good');
await page.locator('#libChips .chip', { hasText: 'Scheduled' }).click(); await page.waitForTimeout(200);
const progs = await page.evaluate(() => new Set(Rec.byStatus('scheduled').filter(e => e.start < Date.now() + 7 * 864e5).map(e => Rec.seriesKey(e.title))).size);
check(await page.locator('#libGrid .st').count() === progs && progs < sched, 'Scheduled shows each programme once (its next showing): ' + progs + ' tiles for ' + sched + ' showings');
check(/more after this/.test(await page.locator('#libGrid .st', { hasText: 'Vera' }).first().textContent()), 'a series link says how many more are coming');
const vt = await page.locator('#libGrid .st', { hasText: 'Vera' }).first().textContent();
check(/Series linked/.test(vt) && !/●●/.test(vt), 'a series-linked scheduled tile says Series linked: ' + vt);
check((await page.getAttribute('#recBtn', 'aria-label')) === 'Grid', 'on Recordings the big tile is the Grid (TV with a grid in it)');
const tvSize = () => page.evaluate(() => { const r = document.querySelector('#recBtn svg').getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); });
const gridTv = await tvSize();
await page.click('#recBtn'); await page.waitForTimeout(300);
check(gridTv === await tvSize(), 'the Recordings and Grid TVs are exactly the same size: ' + gridTv + ' / ' + await tvSize());
check(!(await page.isHidden('#guideView')), 'the big tile (now ‹ Grid) goes back to the grid');
await page.click('#nxSettings');
check(/Recordings: Demo/.test(await page.textContent('#recSetting')), 'Settings shows Recordings: Demo');
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
await page.context().close();

// ── TV remote ──
page = await open('tv.html', { width: 1920, height: 1080 });
await page.evaluate(() => { const t = [...document.querySelectorAll('.tile')].find(x => /Show 1-22/.test(x.textContent)); t.focus(); });
await page.keyboard.press('Enter'); await page.waitForTimeout(200);
check(/^● Record$/.test(await page.evaluate(() => document.activeElement.textContent)), 'TV: OK opens the card on ● Record');
await page.keyboard.press('Enter'); await page.waitForTimeout(400);
check(await page.locator('.tile.recd', { hasText: 'Show 1-22' }).count() === 1, 'TV: OK sets the recording');
check(await page.evaluate(() => !!document.activeElement.closest('#progCard')), 'TV: focus stays in the card');
await page.keyboard.press('Escape'); await page.waitForTimeout(150);
await page.keyboard.press('ColorF2Yellow').catch(() => {}); await page.evaluate(() => NX.showTab('library')); await page.waitForTimeout(400);
await page.evaluate(() => [...document.querySelectorAll('#libGrid .st')].find(t => /Vera/.test(t.textContent)).focus()); await page.waitForTimeout(100);
await page.keyboard.press('Enter'); await page.waitForTimeout(200);
check(await page.locator('#libChips .recBack').count() === 1 && await page.evaluate(() => document.activeElement.classList.contains('st') && /RECORDING|Episode/.test(document.activeElement.textContent)), 'TV: OK on a programme opens its recordings, focus on the first');
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
check(await page.locator('#libGrid .tileDel:visible').count() === 0 && /Delete/.test(await page.textContent('#panel .acts')), 'TV: no bins on the tiles; Delete is in the panel above');
await page.keyboard.press('Enter'); await page.waitForTimeout(500);
const tvp = await page.evaluate(() => ({ open: !!document.querySelector('#recPlayer.open'), focus: document.activeElement.className }));
check(tvp.open && /pb/.test(tvp.focus), 'TV: OK on an episode plays it with focus on the controls ' + JSON.stringify(tvp));
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
check(await page.locator('#recPlayer.open').count() === 0, 'TV: Back closes the player');
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
check(await page.locator('#libChips .recBack').count() === 0 && await page.evaluate(() => /Vera/.test(document.activeElement.textContent)), 'TV: Back again leaves the folder, back on Vera');
check(page.errs.length === 0, 'no TV page errors ' + page.errs.join(' | '));
await page.context().close();

// ── Phone ──
page = await open('next.html', { width: 390, height: 844 });
await page.click('#recBtn'); await page.waitForTimeout(400);
await page.locator('#libGrid .st', { hasText: 'Vera' }).tap(); await page.waitForTimeout(400);
check(await page.locator('#libGrid .st').count() === 3, 'phone: tapping a programme opens its recordings');
check(page.errs.length === 0, 'no phone page errors ' + page.errs.join(' | '));
await page.context().close();
await b.close(); server.close();
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
