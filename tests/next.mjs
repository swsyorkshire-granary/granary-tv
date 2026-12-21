// Guide (v2.2, Sky Q style): one day you scroll across, dates above the times, info panel, details card, remote, phone.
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
check(await page.locator('.gr').count() === 5, 'five channel rows');
check(await page.locator('#nxGrid .hline span').count() === 7 * 24 && await page.locator('#nxGrid .hline span.midnight').count() === 7, 'the whole week is one strip, with the day names at midnight');
check(await page.locator('#earlier').count() === 0 && await page.locator('.jump').count() === 0, 'no Earlier / Later / Morning buttons');
const sl = await page.evaluate(() => { const g = document.getElementById('nxGrid'); return g.scrollLeft / parseFloat(getComputedStyle(g).getPropertyValue('--hw')); });
check(sl > 19.8 && sl <= 20, 'today opens at the start of this hour (now 20:40): ' + sl.toFixed(2));
check(await page.evaluate(() => { const d = document.getElementById('nxDays').getBoundingClientRect(), g = document.getElementById('nxGrid').getBoundingClientRect(); return d.bottom <= g.top + 2 && g.top - d.bottom < 30; }), 'dates sit just above the grid');
check(/on now/.test(await page.textContent('#panel .meta')), 'panel starts on a programme on now: ' + await page.textContent('#panel .meta'));
check(await page.locator('#panel a, #panel .acts').count() === 0, 'info panel has no buttons (no iPlayer / search links)');
const gridBox = () => page.evaluate(() => { const r = document.getElementById('nxGrid').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), scrollY]; });
const box0 = await gridBox();
await page.locator('.tile', { hasText: 'Show 3-21' }).first().click(); await page.mouse.wheel(0, 400); await page.waitForTimeout(200);
const box1 = await gridBox();
check(JSON.stringify(box0) === JSON.stringify(box1), 'the grid stays put while you move around (no bouncing): ' + JSON.stringify(box0) + ' → ' + JSON.stringify(box1));
await page.evaluate(() => { document.getElementById('nxGrid').scrollLeft = 0; });
await page.evaluate(() => document.getElementById('nxGrid').scrollBy({ left: 300 }));
await page.locator('.tile', { hasText: 'Coast' }).first().click();
check((await page.textContent('#panel h1')).startsWith('Coast') && await page.locator('#progCard.open').count() === 0, 'tapping a programme moves there and shows it in the panel – no card');
check(await page.evaluate(() => { const t = document.querySelector('.tile.sel'); const cs = getComputedStyle(t); return /Coast/.test(t.textContent) && !/37, 99, 235/.test(cs.backgroundColor) && /inset/.test(cs.boxShadow); }), 'the programme you are on is outlined, not filled blue');
await page.locator('.tile', { hasText: 'Coast' }).first().click(); await page.waitForTimeout(150);
check(await page.locator('#progCard.open').count() === 1 && (await page.textContent('#progCard h1')).startsWith('Coast'), 'tapping it again opens its details card');
check(await page.locator('#progCard .watchLive').count() === 0 && await page.locator('#progCard .primaryProvider').count() === 0, 'no Watch live or streaming links for a later BBC programme');
await page.locator('#progCard .close').click();
check(await page.locator('#progCard.open').count() === 0, 'Close shuts the card');
// another day keeps the time of day
await page.evaluate(() => { const g = document.getElementById('nxGrid'); g.scrollLeft = 18 * parseFloat(getComputedStyle(g).getPropertyValue('--hw')); });
await page.locator('#nxDays .day', { hasText: 'Wed' }).click(); await page.waitForTimeout(300);
const sl2 = await page.evaluate(() => { const g = document.getElementById('nxGrid'); return g.scrollLeft / parseFloat(getComputedStyle(g).getPropertyValue('--hw')); });
check(Math.abs(sl2 - (48 + 18)) < 0.1, 'tapping a date jumps along the strip, keeping the time of day: ' + sl2.toFixed(2));
await page.evaluate(() => { const g = document.getElementById('nxGrid'); g.scrollLeft = (24 + 23.5) * parseFloat(getComputedStyle(g).getPropertyValue('--hw')); }); await page.waitForTimeout(200);
check(/Wed/.test(await page.textContent('#nxDays .day.on')) || /Tue/.test(await page.textContent('#nxDays .day.on')), 'scrolling moves the highlighted date with it: ' + await page.textContent('#nxDays .day.on'));
await page.evaluate(() => { const g = document.getElementById('nxGrid'); g.scrollLeft = (24 + 20) * parseFloat(getComputedStyle(g).getPropertyValue('--hw')); }); await page.waitForTimeout(200);
const dA = await page.textContent('#nxDays .day.on');
await page.evaluate(() => { const g = document.getElementById('nxGrid'); g.scrollBy({ left: 4 * parseFloat(getComputedStyle(g).getPropertyValue('--hw')) }); }); await page.waitForTimeout(200);
check(dA !== await page.textContent('#nxDays .day.on'), 'you can scroll straight on past midnight into the next day: ' + dA + ' → ' + await page.textContent('#nxDays .day.on'));
await page.click('#nowBtn'); await page.waitForTimeout(300);
check(/Today/.test(await page.textContent('#nxDays .day.on')) && /on now/.test(await page.textContent('#panel .meta')), 'Now goes back to today, on now');
await page.locator('#nxDays .wk').first().click(); await page.waitForFunction(() => /refreshed|saved/i.test(document.getElementById('status').textContent));
check(/This week/.test(await page.textContent('#nxDays')) && await page.locator('.tile').count() > 10, 'previous week shows past listings');
await page.locator('#nxDays .wk', { hasText: 'This week' }).click(); await page.waitForTimeout(800);
check(/^7°$/.test(await page.textContent('#nxTemp span')), 'weather dial shows York temperature');
await page.click('#nxSettings'); check(await page.locator('#settingsPanel.open #manage').isVisible(), 'settings panel opens with channel options');
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
await page.context().close();
// ── TV remote ──
page = await open('tv.html', { width: 1920, height: 1080 });
await page.waitForTimeout(800);
check(/tile/.test(await page.evaluate(() => document.activeElement.className)), 'TV starts with a programme focused');
const t1 = await page.textContent('#panel h1');
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
check(t1 !== await page.textContent('#panel h1'), 'Right moves to the next programme and updates the panel');
for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight');
await page.waitForTimeout(200);
check(await page.evaluate(() => { const a = document.activeElement.getBoundingClientRect(), g = document.getElementById('nxGrid').getBoundingClientRect(); return a.left >= g.left && a.right <= g.right + 1; }), 'the grid scrolls to keep the focused programme on screen');
const day0 = await page.textContent('#nxDays .day.on');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(400);
check(/06:00/.test(await page.textContent('#panel .meta')) && /Tue|Wed/.test(await page.textContent('#panel .meta')), 'Right past midnight goes on to tomorrow’s first programme: ' + await page.textContent('#panel .meta'));
await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(400);
check(/23:00/.test(await page.textContent('#panel .meta')), 'Left goes back to the evening before: ' + await page.textContent('#panel .meta'));
await page.keyboard.press('Enter'); await page.waitForTimeout(150);
check(await page.locator('#progCard.open').count() === 1 && await page.evaluate(() => !!document.activeElement.closest('#progCard')), 'OK opens the details card with focus inside');
await page.keyboard.press('Escape'); await page.waitForTimeout(150);
check(!(await page.locator('#progCard.open').count()) && /tile/.test(await page.evaluate(() => document.activeElement.className)), 'Back closes the card and returns to the programme');
check(page.errs.length === 0, 'no TV page errors ' + page.errs.join(' | '));
await page.context().close();
// ── Phone ──
page = await open('next.html', { width: 390, height: 844 });
await page.locator('.tile').nth(6).tap(); await page.waitForTimeout(300); await page.locator('.tile').nth(6).tap(); await page.waitForTimeout(400);
check(await page.locator('#progCard.open').count() === 1, 'phone: tapping a programme twice opens the details card');
check(page.errs.length === 0, 'no phone page errors ' + page.errs.join(' | '));
await page.context().close();
await b.close(); server.close();
console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
