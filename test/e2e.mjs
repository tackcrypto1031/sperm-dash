// 真實輸入事件測試：鍵盤、多點觸控、暫停、顏色記憶、贏與輸的結局、幀率
import { chromium, webkit, devices } from 'playwright'; import assert from 'node:assert/strict';
const url = process.argv[2] ?? 'http://localhost:5199/', shot = process.argv[3], wk = process.argv[4] === 'webkit', GAME = 'https://tackcrypto1031.github.io/sperm-dash/'; let bad = 0;
const b = wk ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async (opt = {}, qs = '?seed=7', init) => { const c = await b.newContext(opt), p = await c.newPage(); if (init) await p.addInitScript(init); p.on('pageerror', e => { bad++; console.log('ERR', e.message); }); await p.goto(url + qs); await p.waitForFunction(() => window.__game?.state === 'menu'); return p; };
const st = p => p.evaluate(() => __game.state), ff = (p, s) => p.evaluate(s => { for (let i = 0; i < s * 60; i++) __game.tick(1 / 60); }, s);
const until = (p, js) => p.waitForFunction(js, null, { timeout: 6000 }); // 等條件成立，不用固定秒數（負載高時遊戲會放慢）
const T = async (n, f) => { try { await f(); console.log('✔', n); } catch (e) { bad++; console.log('✖', n, e.message.replace(/\s+/g, ' ').slice(0, 300), e.stack.match(/e2e\.mjs:\d+:\d+/)?.[0]); } };
const begin = async p => { await p.click('#start'); await ff(p, 3.6); assert.equal(await st(p), 'race'); };
const till = (p, s) => p.evaluate(s => { for (let i = 0; i < 20000 && __game.state !== s; i++) __game.tick(1 / 60); }, s), end = p => till(p, 'cave');
const card = async p => { await p.waitForSelector('#card.in'); return p.getAttribute('#card img', 'alt'); }, toEnd = async (opt, qs, init) => { const p = await open(opt, qs, init); await p.evaluate(() => { document.querySelector('#start').click(); for (let i = 0; i < 20000 && __game.state !== 'result'; i++) __game.tick(1 / 30); }); await card(p); return p; };
const phone = wk ? devices['iPhone 14'] : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
if (wk) { await T('WebKit（iPhone 14）：載入、整場比賽、山洞、卵子', async () => { const p = await open(phone, '?seed=7&auto=0.1&track=uterus&end=egg'); if (shot) await p.screenshot({ path: shot + '/wk1.png' }); await p.tap('#start'); await ff(p, 14); await p.waitForTimeout(300); assert.equal(await st(p), 'race'); assert.equal(await p.evaluate(() => document.body.dataset.input), 'touch'); if (shot) await p.screenshot({ path: shot + '/wk2.png' }); await end(p); await till(p, 'stage'); await ff(p, 1.7); await p.waitForTimeout(200); if (shot) await p.screenshot({ path: shot + '/wk3.png' }); await till(p, 'result'); assert.match(await card(p), /名，時間/); await p.waitForTimeout(900); if (shot) await p.screenshot({ path: shot + '/wk4.png' }); await p.tap('#copy'); await p.waitForSelector('#note.show'); }); await b.close(); process.exit(bad ? 1 : 0); }
await Promise.all([
  T('鍵盤：左右轉向、空白鍵加速、暫停', async () => {
    const p = await open({ viewport: { width: 1280, height: 720 } }); await begin(p);
    await p.keyboard.down('ArrowLeft'); await until(p, '__game.race.player.x < -.3'); await p.keyboard.down('d'); await until(p, '__game.race.player.x > .1'); await p.keyboard.up('d'); await p.keyboard.up('ArrowLeft');
    await p.evaluate(() => { __game.race.player.charge = 10; __game.race.player.stun = 0; }); await p.keyboard.press('Space'); await p.waitForFunction(() => __game.race.player.boosts === 1, null, { timeout: 4000 });
    await p.keyboard.press('Escape'); assert.equal(await st(p), 'paused'); const t = await p.evaluate(() => __game.race.time); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => __game.race.time), t); await p.click('#resume'); assert.equal(await st(p), 'race');
    await p.click('#pause'); await p.click('#quit'); assert.equal(await st(p), 'menu');
  }),
  T('觸控：按住左右、同時加速、放開置中', async () => {
    const p = await open(phone); await begin(p); const c = await p.context().newCDPSession(p), touch = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    await touch('touchStart', [{ x: 70, y: 765, id: 1 }]); await until(p, '__game.race.player.x < -.3');
    await p.evaluate(() => { __game.race.player.charge = 10; __game.race.player.stun = 0; }); await touch('touchStart', [{ x: 70, y: 765, id: 1 }, { x: 195, y: 760, id: 2 }]); await p.waitForFunction(() => __game.race.player.boosts === 1, null, { timeout: 4000 }); assert.equal(await p.evaluate(() => __game.race.player.steer), -1);
    await touch('touchEnd', []); await until(p, '__game.race.player.steer === 0');
    await touch('touchStart', [{ x: 330, y: 500, id: 1 }]); await until(p, '__game.race.player.steer === 1'); await touch('touchEnd', []);
  }),
  T('自訂顏色會記住，對手維持乳白', async () => {
    const p = await open({ viewport: { width: 1000, height: 700 } }); await p.fill('#swatches input', '#12ab34'); await p.reload(); await p.waitForFunction(() => window.__game?.state === 'menu');
    const cs = await p.evaluate(() => { const o = []; __game.scene.traverse(m => { if (m.isMesh && m.name.startsWith('sperm_head')) o.push(m.material.color.getHexString()); }); return o; }); assert.equal(cs[0], '12ab34'); assert.equal(new Set(cs.slice(1)).size, 1); assert.equal(cs[1], 'f3ead2'); assert.equal(cs.length, 12);
  }),
  T('第一名＋卵子：受精成功，其他 11 隻消滅', async () => { const p = await open({ viewport: { width: 1280, height: 720 } }, '?seed=5&auto=0&track=uterus&end=egg'); await begin(p); await end(p); await till(p, 'stage'); await ff(p, 2.9); await p.waitForTimeout(450); if (shot) await p.screenshot({ path: shot + '/win.png' }); await till(p, 'result'); assert.match(await card(p), /^受精成功，第 1 名/); assert.equal(await p.locator('#standings .dead').count(), 11); await p.click('#again'); assert.equal(await st(p), 'count'); await ff(p, 3.6); await end(p); assert.ok(await p.isVisible('#skip')); await p.click('#skip'); assert.equal(await st(p), 'result'); }),
  T('完全不按：墊底也會進山洞、看到卵子才消滅', async () => { const p = await open(phone, '?seed=7&track=intestine&end=egg'); await begin(p); await end(p); assert.equal(await p.evaluate(() => __game.race.player.rank), 12); await till(p, 'stage'); await ff(p, 2.6); await p.waitForTimeout(500); if (shot) await p.screenshot({ path: shot + '/late.png' }); await till(p, 'result'); assert.match(await card(p), /^當場消滅，第 12 名/); }),
  T('馬桶結局：第一名也被沖走', async () => { const p = await open({ viewport: { width: 1280, height: 720 } }, '?seed=5&auto=0&track=esophagus&end=toilet'); await begin(p); await end(p); if (shot) for (const [i, t] of [[1, 2.9], [2, 1.0], [3, .5]]) { await ff(p, t); await p.screenshot({ path: `${shot}/dot${i}.png` }); } await till(p, 'stage'); await ff(p, 1.8); await p.waitForTimeout(500); assert.match(await p.textContent('#big'), /這是男的\n沒有卵巢/); if (shot) await p.screenshot({ path: shot + '/wc.png' }); await till(p, 'result'); assert.match(await card(p), /^沖走了，第 1 名/); assert.equal(await p.locator('#standings .dead').count(), 12); }),
  T('分享：手機叫出系統分享，帶卡片圖與文字', async () => {
    const p = await toEnd(phone, '?seed=5&auto=0&track=uterus&end=egg', () => { navigator.canShare = d => !!d.files; navigator.share = async d => { window.__shared = { text: d.text, type: d.files[0].type, size: d.files[0].size }; }; });
    await p.tap('#share'); await until(p, 'window.__shared'); const d = await p.evaluate(() => __shared); assert.equal(d.type, 'image/jpeg'); assert.ok(d.size > 6e4 && d.size < 2e6, 'size ' + d.size); assert.match(d.text, /第 1 名，1:\d\d\.\d\d 受精成功/); assert.ok(d.text.includes(GAME));
    const [w, h] = await p.evaluate(() => { const i = document.querySelector('#card img'); return [i.naturalWidth, i.naturalHeight]; }); assert.deepEqual([w, h], [1080, 1350]);
  }),
  T('分享：電腦下載卡片並複製文字；複製連結；追蹤作者', async () => {
    const p = await toEnd({ viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] }, '?seed=5&auto=0&track=esophagus&end=toilet', () => { navigator.canShare = undefined; }), clip = () => p.evaluate(() => navigator.clipboard.readText());
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#share')]); assert.match(dl.suggestedFilename(), /\.jpg$/); await until(p, "document.querySelector('#note.show')"); const t = await clip(); assert.match(t, /第 1 名，然後被沖走了/); assert.ok(t.includes(GAME));
    await p.click('#copy'); await until(p, "document.querySelector('#note').textContent === '連結已複製'"); assert.equal(await clip(), GAME); assert.equal(await p.getAttribute('#follow', 'href'), 'https://www.threads.com/@tack.lin'); assert.equal(await p.getAttribute('#follow', 'target'), '_blank');
  }),
  T('分享：App 內建瀏覽器什麼都擋時，提示長按存圖', async () => {
    const p = await toEnd(phone, '?seed=7&track=intestine&end=egg', () => { navigator.canShare = undefined; navigator.share = undefined; Object.defineProperty(navigator, 'clipboard', { value: undefined }); document.execCommand = () => false; });
    await p.tap('#share'); await until(p, "document.querySelector('#note').textContent === '長按卡片可以存圖'"); assert.equal(await p.evaluate(() => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.querySelector('#card img').dispatchEvent(e); return e.defaultPrevented; }), false);
    await p.tap('#copy'); await until(p, "document.querySelector('#note').textContent.includes('sperm-dash')"); await p.tap('#again'); assert.equal(await st(p), 'count');
  }),
  T('比賽畫面不洩漏路線名稱；小地圖每場不同', async () => { const p = await open({ viewport: { width: 1000, height: 700 } }, '?track=intestine'); await begin(p); assert.doesNotMatch(await p.innerText('#hud'), /食道|子宮|腸|胃|陰道|口腔/); const d = () => p.getAttribute('#map .road', 'd'), a = await d(); await p.click('#pause'); await p.click('#restart'); assert.notEqual(await d(), a); }),
]);
await T('幀率（單獨量測）', async () => { for (const [n, o] of [['pc', { viewport: { width: 1920, height: 1080 } }], ['手機尺寸', phone]]) { const p = await open(o, '?seed=7&auto=0.1'); await begin(p); const r = await p.evaluate(() => new Promise(ok => { const d = []; let l = performance.now(); const f = t => { d.push(t - l); l = t; d.length < 240 ? requestAnimationFrame(f) : (d.sort((a, b) => a - b), ok({ mid: d[120].toFixed(1), p95: d[228].toFixed(1), calls: __game.renderer.info.render.calls, tris: __game.renderer.info.render.triangles })); }; requestAnimationFrame(f); })); console.log('  ', n, r); await p.close(); } });
await b.close(); process.exit(bad ? 1 : 0);
