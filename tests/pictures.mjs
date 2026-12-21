// Programme pictures on the Recordings page (TVmaze lookups, UK show preferred, "New:" dropped).
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../site');
const server = http.createServer((q, r) => { const f = path.join(root, new URL(q.url, 'http://x').pathname); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); fs.createReadStream(f).pipe(r); }).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const t0 = new Date(); t0.setHours(0, 0, 0, 0); const at = (d, h) => new Date(+t0 + d * 864e5 + h * 36e5).toISOString();
const stub = `(()=>{
const db=window.__db={library_items:[{id:'l2',title:'New: Location, Location, Location',channel:'Channel 4',status:'wanted',created_at:'${at(-1, 9)}',series_link:false,series_auto:true},{id:'v1',title:'Vera',channel:'ITV1',status:'wanted',created_at:'${at(-1, 9)}',start_at:'${at(-1, 20)}',end_at:'${at(-1, 22)}',series_link:true,series_auto:true}],programme_metadata:[{normalized_title:'vera',search_title:'Vera',match_status:'needs_review',updated_at:'${at(-3, 9)}'},{normalized_title:'newlocationlocationlocation',search_title:'New: Location, Location, Location',match_status:'needs_review',updated_at:'${at(-3, 9)}'}],programme_provider_links:[]};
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
  await page.addInitScript(() => { localStorage.setItem('granary-recorder', JSON.stringify('demo')); if (!localStorage.getItem('granary-rec-demo')) { const t = Date.now(); localStorage.setItem('granary-rec-demo', JSON.stringify({ series: [], entries: [ { id: 'a', title: 'Vera', subtitle: '', channel: 'ITV1', start: t - 3 * 864e5, stop: t - 3 * 864e5 + 72e5, state: 'completed' }, { id: 'b', title: 'New: Location, Location, Location', subtitle: '', channel: 'Channel 4', start: t - 2 * 864e5, stop: t - 2 * 864e5 + 36e5, state: 'completed' } ] })); } });
  await page.clock.install({ time: new Date(+t0 + 20 * 36e5 + 40 * 6e4) });
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await page.route('https://api.tvmaze.com/**', r => { const q = new URL(r.request().url()).searchParams.get('q'); page.tvq = (page.tvq || []).concat(q);
    const body = q === 'Vera' ? [{ show: { id: 1, name: 'Vera', network: { country: { code: 'US' } }, image: { medium: 'us.jpg' } } }, { show: { id: 2, name: 'Vera', network: { country: { code: 'GB' } }, image: { medium: 'gb.jpg' }, summary: '<p>DCI Vera</p>' } }]
      : q === 'Location, Location, Location' ? [{ show: { id: 3, name: 'Location, Location, Location', network: { country: { code: 'GB' } }, image: { medium: 'lll.jpg' } } }] : [];
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); });
  await page.route('**/functions/v1/find-links', r => r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"best":{}}' }));
  await page.route('https://www.ontvnow.co.uk/**', r => { const u = new URL(r.request().url()); if (u.pathname.endsWith('/channels')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: [{ id: 1, name: 'BBC One Yorkshire HD' }, { id: 2, name: 'BBC Two HD' }, { id: 3, name: 'ITV1 Calendar HD' }, { id: 12, name: 'Channel 4 North HD' }, { id: 13, name: '5 HD' }] }) });
    const id = Number(u.searchParams.get('channel_id')), out = [];
    for (let d = 0; d < 7; d++) for (let h = 6; h < 24; h++) out.push({ title: id === 3 && h === 20 ? 'Vera' : id === 2 && h === 21 ? 'Coast' : 'Show ' + id + '-' + h, start: at(d, h), end: at(d, h + 1), description: 'About show ' + h });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ data: out }) }); });
  await page.goto(base + '/' + url);
  await page.waitForFunction(() => /refreshed|saved/i.test(document.getElementById('status').textContent), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  return page;
}
let page = await open('next.html#library', { width: 1180, height: 820 });
await page.waitForTimeout(2500);
check((page.tvq || []).includes('Location, Location, Location'), 'looks up the name without "New:" ' + JSON.stringify(page.tvq));
const ups = await page.evaluate(() => window.__ops.filter(o => o.t === 'programme_metadata' && o.op === 'upsert').map(o => [o.row.normalized_title, o.row.match_status, o.row.image_url]));
check(ups.some(u => u[0] === 'vera' && u[1] === 'matched' && u[2] === 'gb.jpg'), 'Vera retried and matched to the UK show: ' + JSON.stringify(ups));
check(ups.some(u => u[0] === 'locationlocationlocation' && u[1] === 'matched'), 'Location, Location, Location matched');
check(await page.evaluate(() => /gb\.jpg/.test([...document.querySelectorAll('#libGrid .st')].find(t => /Vera/.test(t.textContent)).querySelector('.art').style.backgroundImage)), 'Recordings tile shows the Vera picture');
check(page.errs.length === 0, 'no page errors ' + page.errs.join(' | '));
await b.close(); server.close(); console.log(fail ? fail + ' FAILED' : 'ALL PASSED'); process.exit(fail ? 1 : 0);
