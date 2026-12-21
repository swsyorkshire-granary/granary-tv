// Recordings (v2.1): demo recorder, Record / Series buttons in the Guide, recordings in the Library, player, TV remote.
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
// A BBC/ITV programme later tonight gets Record buttons
await page.waitForTimeout(800);
check(await page.evaluate(() => Rec.byStatus('scheduled').filter(e => e.title === 'Vera').length) >= 5, 'the demo Vera series recording picks up the coming showings from the guide');
check(await page.locator('.tile.recd', { hasText: 'Vera' }).count() >= 1, 'grid marks Vera showings that will record');
await page.locator('.tile', { hasText: 'Show 1-22' }).first().click();
const recBtn = page.locator('#panel .btn.rec', { hasText: /^● Record$/ });
check(await recBtn.count() === 1, 'Show 1-22 (BBC One) offers ● Record');
check(await page.locator('#panel .btn.rec', { hasText: 'Record series' }).count() === 1, 'and ●● Record series');
await recBtn.click(); await page.waitForTimeout(400);
check(/Will record/.test(await page.textContent('#panel')), 'after pressing Record the panel says Will record');
check(await page.locator('.tile.recd', { hasText: 'Show 1-22' }).count() === 1, 'the grid marks it as set to record');
check(/Will record Show 1-22/.test(await page.textContent('#toast')), 'toast confirms the recording');
await page.locator('#panel .btn.rec', { hasText: 'Will record' }).click(); await page.waitForTimeout(400);
check(await page.locator('.tile.recd', { hasText: 'Show 1-22' }).count() === 0, 'pressing Will record cancels it');
// Series recording on Coast (BBC Two, 21:00 every day in the mock guide)
await page.locator('.tile', { hasText: 'Coast' }).first().click();
await page.locator('#panel .btn.rec', { hasText: 'Record series' }).click(); await page.waitForTimeout(800);
const coast = await page.evaluate(() => Rec.byStatus('scheduled').filter(e => e.title === 'Coast').length);
check(coast >= 5, 'series recording schedules the coming Coast showings: ' + coast);
check(/Series recording ✓/.test(await page.textContent('#panel')), 'panel shows the series is recording');
const veraSched = await page.evaluate(() => Rec.byStatus('scheduled').length);
// Sky channels can't be recorded
check(await page.evaluate(() => !Rec.canRecord('Sky Atlantic') && Rec.canRecord('BBC One Yorkshire HD') && Rec.canRecord('ITV1 Calendar HD') && Rec.canRecord('Channel 4 North HD') && Rec.canRecord('5 HD')), 'only Freeview channels are recordable');
// Library → Recorded
await page.click('#tabLibrary'); await page.waitForTimeout(500);
check(await page.locator('#libChips .chip.on', { hasText: 'Recorded' }).count() === 1, 'Library opens on 📼 Recorded');
check(await page.locator('#libChips .chip', { hasText: 'Saved shows' }).count() === 1, 'saved shows still reachable from the chips');
const tiles = await page.locator('#libGrid .st').allTextContents();
check(tiles.length === 4 && /Vera/.test(tiles.join()) && /University Challenge/.test(tiles.join()), 'recordings grouped by series: ' + tiles.length);
if ((await page.getAttribute('#libGrid .st.sel', 'data-k')) !== 'g:vera') await page.locator('#libGrid .st', { hasText: 'Vera' }).click(); await page.waitForTimeout(200);
const dbg = await page.evaluate(() => ({ sel: NX.recSel, open: !!document.querySelector('#recPlayer.open'), title: document.querySelector('#recPlayer .pTitle') && document.querySelector('#recPlayer .pTitle').textContent }));
check(!dbg.open, 'selecting a recorded series doesn’t start playing ' + JSON.stringify(dbg));
check(await page.locator('#panel .ep').count() === 2, 'Vera panel lists its 2 recordings');
check(/SERIES RECORDING/.test(await page.textContent('#panel h1')), 'Vera shows it has a series recording');
// play an episode
await page.locator('#panel .epPlay').first().click(); await page.waitForTimeout(500);
check(await page.locator('#recPlayer.open').count() === 1, 'pressing an episode opens the player');
check(/Vera/.test(await page.textContent('#recPlayer .pTitle')) && /Series 14/.test(await page.textContent('#recPlayer .pSub')), 'player shows the title and episode');
check(await page.locator('#recPlayer .pb').count() >= 5, 'player has skip / pause / close buttons');
await page.locator('#recPlayer .pb.close').click(); await page.waitForTimeout(200);
check(await page.locator('#recPlayer.open').count() === 0, 'Close leaves the player');
// delete needs two presses
const before = await page.locator('#panel .ep').count();
await page.locator('#panel .epDel').first().click(); check(await page.locator('#panel .ep').count() === before, 'first press on 🗑 only asks');
await page.locator('#panel .epDel.armed').click(); await page.waitForTimeout(300);
check(await page.locator('#panel .ep').count() === before - 1, 'second press deletes the recording');
// other chips
await page.locator('#libChips .chip', { hasText: 'Will record' }).click(); await page.waitForTimeout(200);
check(await page.locator('#libGrid .st').count() === veraSched, 'Will record lists the scheduled recordings: ' + veraSched);
await page.locator('#libChips .chip', { hasText: 'Recording now' }).click(); await page.waitForTimeout(200);
check(await page.locator('#libGrid .st', { hasText: 'recording in progress' }).count() === 1 && /Watch from the start/.test(await page.textContent('#panel')), 'Recording now shows the programme being recorded, with Watch from the start');
await page.locator('#libChips .chip', { hasText: '●● Series' }).click(); await page.waitForTimeout(200);
check(await page.locator('#libGrid .st').count() === 2, 'Series lists Vera and Coast');
await page.locator('#libChips .chip', { hasText: 'Saved shows' }).click(); await page.waitForTimeout(400);
check(await page.locator('#libGrid .st', { hasText: 'Vera' }).count() === 1 && await page.locator('#libGrid .st.recTile').count() === 0, 'Saved shows still shows the old library');
// Settings toggle
await page.click('#nxSettings');
check(/Recordings: Demo/.test(await page.textContent('#recSetting')), 'Settings shows Recordings: Demo');
await page.click('#recSetting'); await page.waitForTimeout(300);
check(/Recordings: Off/.test(await page.textContent('#recSetting')) && await page.locator('#libChips .recChip').count() === 0, 'turning recordings off hides them');
await page.click('#recSetting'); await page.waitForTimeout(300);
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
await page.context().close();

// ── TV remote ──
page = await open('tv.html', { width: 1920, height: 1080 });
await page.evaluate(() => { const t = [...document.querySelectorAll('.tile')].find(x => /Show 1-22/.test(x.textContent)); t.focus(); });
await page.keyboard.press('Enter'); await page.waitForTimeout(150);
for (let i = 0; i < 6 && !/^● Record$/.test(await page.evaluate(() => document.activeElement.textContent)); i++) await page.keyboard.press('ArrowRight');
check(/^● Record$/.test(await page.evaluate(() => document.activeElement.textContent)), 'TV: arrows reach ● Record');
await page.keyboard.press('Enter'); await page.waitForTimeout(400);
check(await page.locator('.tile.recd', { hasText: 'Show 1-22' }).count() === 1, 'TV: OK sets the recording');
check(await page.evaluate(() => !!document.activeElement.closest('#panel')), 'TV: focus stays in the panel after recording');
await page.evaluate(() => NX.showTab('library')); await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('#libGrid .st').focus());
await page.keyboard.press('Enter'); await page.waitForTimeout(150);
check(await page.evaluate(() => document.activeElement.classList.contains('epPlay')), 'TV: OK on a recorded series moves to its episodes: ' + await page.evaluate(() => document.activeElement.className));
await page.keyboard.press('Enter'); await page.waitForTimeout(500);
const tvp = await page.evaluate(() => ({ open: !!document.querySelector('#recPlayer.open'), focus: document.activeElement.className + '|' + document.activeElement.textContent.slice(0, 30) }));
check(tvp.open && /pb/.test(tvp.focus), 'TV: OK on an episode plays it with focus on the controls ' + JSON.stringify(tvp));
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
check(await page.locator('#recPlayer.open').count() === 0, 'TV: Back closes the player');
check(page.errs.length === 0, 'no TV page errors ' + page.errs.join(' | '));
await page.context().close();

// ── Phone ──
page = await open('next.html', { width: 390, height: 844 });
await page.click('#tabLibrary'); await page.waitForTimeout(400);
await page.locator('#libGrid .st').first().tap(); await page.waitForTimeout(400);
check(await page.evaluate(() => document.getElementById('panel').classList.contains('open')) && await page.locator('#panel .ep').count() >= 1, 'phone: tapping a recording opens the sheet with episodes');
check(page.errs.length === 0, 'no phone page errors ' + page.errs.join(' | '));
await page.context().close();
await b.close(); server.close();
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
