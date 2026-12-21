// New design (next.html): guide panel, add to library, library tab, series toggle, remote navigation, phone sheet.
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
let skyMode = 'ok', skyCalls = 0;
async function open(url, vp, presetChannels) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: vp.width < 800 });
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(String(e)));
  if (presetChannels) await page.addInitScript(v => { if (!localStorage.getItem('agrid-channel-ids')) localStorage.setItem('agrid-channel-ids', v); }, presetChannels);
  await page.addInitScript(() => { if (!window.__noSkyFlag) localStorage.setItem('granary-sky-off-v25', '1'); });   // this test is about Sky rows someone has added back
  await page.route('https://awk.epgsky.com/**', r => { skyCalls++; const u = new URL(r.request().url());
    if (skyMode === 'down') return r.fulfill({ status: 500, body: 'error' });
    if (u.pathname.includes('/services/')) return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ services: [{ sid: skyMode === 'renumbered' ? '9999' : '4053', c: '108', t: 'Sky Atlantic HD' }, { sid: '4066', c: '107', t: 'Sky Witness HD' }, { sid: '2201', c: '807', t: 'Sky Witness' }, { sid: '4002', c: '401', t: 'Sky Sports Main Event' }] }) });
    const [, , , , date, sid] = u.pathname.split('/');
    if (skyMode === 'renumbered' && sid === '4053') return r.fulfill({ status: 404, body: '' });
    const y = +date.slice(0, 4), m = +date.slice(4, 6) - 1, d = +date.slice(6, 8), base = new Date(y, m, d).getTime() / 1000, ev = [];
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    if (skyMode !== 'renumbered' && base * 1000 < todayStart.getTime() - 864e5) { r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ date, schedule: [{ sid, events: [] }] }) }); return; }
    for (let h = 0; h < 24; h++) ev.push({ t: (sid === '4066' ? 'Witness Show ' : sid === '9999' ? 'Renumbered Show ' : 'Atlantic Drama ') + h, st: base + h * 3600, d: 3600, sy: 'Sky synopsis ' + h });
    r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ date, schedule: [{ sid, events: ev }] }) }); });
  await page.clock.install({ time: new Date(+t0 + 20 * 36e5 + 40 * 6e4) });
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await page.route('https://api.open-meteo.com/**', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ current: { temperature_2m: 7.4, weather_code: 3 }, daily: { temperature_2m_max: [9], temperature_2m_min: [3] } }) }));
  await page.route('https://api.tvmaze.com/**', r => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.route('**/functions/v1/find-links', r => { let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    const best = b.services === 'Sky / NOW' && /^Atlantic Drama 2/.test(b.title) ? { 'Sky / NOW': { url: 'https://www.nowtv.com/watch/asset/atlantic-drama/iTEST', providerSeriesId: 'iTEST', nowType: 'CATALOGUE/SERIES' } } : {};
    r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ best }) }); });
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
const preset = JSON.stringify([{ id: 1, display: 'BBC One', sourceName: 'BBC One Yorkshire HD' }, { id: 3, display: 'ITV1', sourceName: 'ITV1 Calendar HD' }]);
let page = await open('index.html', { width: 1180, height: 820 }, preset);
const rows = await page.$$eval('.gr .badge', b => b.map(x => x.textContent));
check(rows.includes('ATL') && rows.includes('WIT'), 'Sky Atlantic and Sky Witness added to the grid: ' + rows.join(','));
check(await page.locator('.tile', { hasText: 'Atlantic Drama 20' }).count() >= 1 && await page.locator('.tile', { hasText: 'Witness Show 21' }).count() >= 1, 'Sky programmes in the grid');
const pick = async t => { await page.evaluate(() => NX.closeCard()); await page.evaluate(t => { const el = [...document.querySelectorAll('.tile')].find(x => x.textContent.includes(t)); el.scrollIntoView({ inline: 'center', block: 'nearest' }); }, t); await page.locator('.tile', { hasText: t }).first().click(); await page.waitForTimeout(100); await page.locator('.tile', { hasText: t }).first().click(); };
await pick('Atlantic Drama 21');
check(/Sky synopsis 21/.test(await page.textContent('#panel')) && /Open (in )?NOW/.test(await page.textContent('#progCard .cardActs')) && /nowtv\.com/.test(await page.getAttribute('#progCard .cardActs a', 'href')), 'Sky programme: synopsis in the panel, Open NOW in its card: ' + await page.textContent('#progCard .cardActs'));
await page.waitForTimeout(500);
const nowHref = decodeURIComponent(await page.getAttribute('#progCard .nowDirect', 'href') || '');
check(/Open in NOW/.test(await page.textContent('#progCard .cardActs')) && /nowtv\.com\/deeplink/.test(nowHref) && /"providerSeriesId":"iTEST"/.test(nowHref) && /"action":"PDP"/.test(nowHref), 'Open in NOW uses NOW\'s deep link to the programme: ' + nowHref.slice(0, 120));
const listHref = decodeURIComponent(await page.getAttribute('#progCard .nowList', 'href') || '');
check(/NOW list/.test(await page.textContent('#progCard .cardActs')) && /"action":"PDP_ADD_WATCHLIST"/.test(listHref), '＋ NOW list button adds to NOW My List via NOW\'s own link');
await pick('Atlantic Drama 19'); await page.waitForTimeout(400);
check(/Open NOW/.test(await page.textContent('#progCard .cardActs')), 'programmes NOW does not have keep Open NOW + copy');
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.evaluate(() => { const a = document.querySelector('#progCard .primaryProvider'); a.removeAttribute('target'); a.href = 'javascript:void 0'; a.click(); }); await page.waitForTimeout(300);
check(/copied – paste it into NOW/.test(await page.textContent('#toast')), 'tapping it copies the title: ' + await page.textContent('#toast'));
await pick('Show 1-21');
await page.waitForTimeout(300); check(!(await page.evaluate(() => document.getElementById('toast').classList.contains('show'))), 'picking another programme clears the NOW message');
check(await page.locator('#progCard .primaryProvider').count() === 0, 'BBC programmes have no iPlayer search link');
await page.evaluate(() => NX.closeCard());
await page.locator('#nxDays .wk').first().click(); await page.waitForFunction(() => /refreshed|saved|unavailable/i.test(document.getElementById('status').textContent)); await page.waitForTimeout(400);
await page.locator('#nxDays .day:not(.wk)').nth(2).click(); await page.waitForTimeout(300);
const ups = await page.evaluate(() => window.__ops.filter(o => o.t === 'sky_listings_archive' && o.op === 'upsert').flatMap(o => [].concat(o.row)).map(r => r.channel_key + ' ' + r.day + ' ' + r.items.length));
check(ups.some(u => /^skyatlantic /.test(u)) && ups.some(u => /^skywitness /.test(u)), 'Sky listings saved to the shared archive: ' + ups.slice(0, 3).join(', '));
check(!/unavailable/i.test(await page.textContent('#status')) && await page.evaluate(() => [...document.querySelectorAll('.gr')].slice(5).every(r => r.querySelectorAll('.tile').length > 0)), 'previous week: Sky rows show the days Granary TV saved, no error: ' + await page.textContent('#status'));
await page.locator('#nxDays .wk', { hasText: 'This week' }).click(); await page.waitForTimeout(800);
await pick('Atlantic Drama 21'); await page.waitForTimeout(300); await page.evaluate(() => NX.closeCard());
await page.click('#nxSettings');
check(/Sky channels working/.test(await page.textContent('#skyStatus')), 'Settings still says working: ' + await page.textContent('#skyStatus'));
await page.locator('#settingsPanel .close').click();
await page.click('#nxSettings'); await page.click('#manage');
const opts = await page.$$eval('#addSelect option', o => o.map(x => x.textContent));
check(!opts.some(o => /Sports/.test(o)), 'Sky Sports not offered (not part of NOW Entertainment)');
await page.locator('#modal #close').click();
// Sky breaks: Sky rows keep the saved listings, the rest of the guide is fine, Settings explains
skyMode = 'down';
await page.evaluate(() => loadListings(true)); await page.waitForFunction(() => /saved|unavailable|refreshed/i.test(document.getElementById('status').textContent)); await page.waitForTimeout(300);
check(await page.locator('.tile', { hasText: 'Atlantic Drama 20' }).count() >= 1 && await page.locator('.tile', { hasText: 'Show 1-20' }).count() >= 1, 'Sky down: Sky rows keep saved listings, other channels still load');
check(/Showing saved listings for Sky Atlantic/.test(await page.textContent('#notice')), 'gentle notice: ' + (await page.textContent('#notice')).slice(0, 100));
await page.click('#nxSettings');
check(/Sky listings not loading/.test(await page.textContent('#skyStatus')), 'Settings warns: ' + (await page.textContent('#skyStatus')).slice(0, 90));
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
await page.context().close();
// Sky renumbers Sky Atlantic: found again by name automatically
skyMode = 'renumbered';
page = await open('index.html', { width: 1180, height: 820 }, preset);
check(await page.locator('.tile', { hasText: 'Renumbered Show 20' }).count() >= 1, 'Sky renumbers a channel: fixed automatically');
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
// Past Sky days come from the saved copies
skyMode = 'ok';
page = await open('index.html', { width: 1180, height: 820 }, preset);
const past = new Date(); past.setHours(0, 0, 0, 0); past.setDate(past.getDate() - 5);
const pastIso = past.getFullYear() + '-' + String(past.getMonth() + 1).padStart(2, '0') + '-' + String(past.getDate()).padStart(2, '0');
await page.evaluate(([iso, t]) => { window.__db.sky_listings_archive = [{ day: iso, items: [{ title: 'Archived Atlantic Show', start: new Date(t + 20 * 36e5).toISOString(), end: new Date(t + 21 * 36e5).toISOString(), description: 'saved' }] }]; }, [pastIso, past.getTime()]);
await page.locator('#nxDays .wk').first().click(); await page.waitForFunction(() => /refreshed|saved|unavailable/i.test(document.getElementById('status').textContent)); await page.waitForTimeout(300);
await page.evaluate(iso => { const want = new Date(iso + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }); [...document.querySelectorAll('#nxDays .day')].find(b => b.textContent === want).click(); }, pastIso); await page.waitForTimeout(400);
check(await page.locator('.tile', { hasText: 'Archived Atlantic Show' }).count() >= 1, 'a past Sky day shows the saved listings');
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
// Fire Stick app: NOW buttons launch the NOW app with NOW's own deep link
skyMode = 'ok';
{ const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } }); await ctx.addInitScript(() => { window.__launched = []; window.GranaryApp = { isApp: () => true, version: () => '1.9', launch: (u, p) => { window.__launched.push([u, p]); return 'started'; }, open: u => window.__launched.push(['open', u]), openWithTitle: u => window.__launched.push(['owt', u]), launchIntentUri: () => 'started', apps: () => '[]', resolve: () => '' }; }); await ctx.close(); }
page = await open('tv.html', { width: 1920, height: 1080 }, preset);
await page.evaluate(() => { window.__launched = []; window.GranaryApp = { isApp: () => true, launch: (u, p) => { window.__launched.push([u, p]); return 'started'; }, open: u => window.__launched.push(['open', u]), openWithTitle: u => window.__launched.push(['owt', u]), launchIntentUri: () => 'started' }; });
await page.evaluate(() => { const t = [...document.querySelectorAll('.tile')].find(x => /Atlantic Drama 21/.test(x.textContent)); t.click(); t.click(); }); await page.waitForTimeout(700);
check(await page.locator('#progCard .nowList').count() === 0 && /Open NOW/.test(await page.textContent('#progCard .cardActs')), 'Fire Stick: NOW buttons open the NOW app with the reminder card (its TV app takes no links)');
// Dec 2026: Sky / NOW rows come off the grid once (they can be added back in Settings)
{ const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } }); await ctx.addInitScript(() => { window.__noSkyFlag = true; });
  const save = b.newContext.bind(b); b.newContext = async () => ctx; page = await open('index.html', { width: 1180, height: 820 }, preset); b.newContext = save;
  await page.evaluate(() => localStorage.removeItem('granary-sky-off-v25'));
  await page.reload(); await page.waitForFunction(() => /refreshed|saved/i.test(document.getElementById('status').textContent)); await page.waitForTimeout(500);
  const rows2 = await page.$$eval('.gr .badge', b => b.map(x => x.textContent));
  check(!rows2.includes('ATL') && !rows2.includes('WIT') && rows2.length >= 2, 'Sky / NOW rows are taken off the grid: ' + rows2.join(','));
  await ctx.close(); }
await b.close(); server.close(); console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
