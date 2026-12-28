// 自動截圖：node test/shots.mjs <輸出資料夾> [網址]。各裝置平行跑；用 tick() 快轉。
import { chromium } from 'playwright';
const out = process.argv[2], url = process.argv[3] ?? 'http://localhost:5199/', only = process.argv[4]; let bad = 0;
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const pc = { viewport: { width: 1280, height: 720 } }, tall = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, wide = { ...tall, viewport: { width: 844, height: 390 } };
const RUN = { pcA: [pc, 'track=esophagus&end=toilet&auto=0.1'], pcB: [pc, 'track=intestine&end=egg&auto=0'], pcC: [pc, 'track=uterus&end=egg&auto=0.35'], tall: [tall, 'track=uterus&end=toilet&auto=0.1'], wide: [wide, 'track=intestine&end=egg&auto=0.1'] };
await Promise.all(Object.entries(RUN).filter(([n]) => !only || only.split(',').includes(n)).map(async ([n, [o, qs]]) => {
  const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', e => { bad++; console.log(n, 'ERR', e.message, e.stack?.split('\n')[1]); }); p.on('console', m => { if (['error', 'warning'].includes(m.type())) { console.log(n, m.type(), m.text().slice(0, 400)); if (m.type() === 'error') bad++; } });
  let i = 0; const shot = async s => { await p.waitForTimeout(60); await p.screenshot({ path: `${out}/${n}_${String(++i).padStart(2, '0')}${s}.png` }); }, ff = s => p.evaluate(s => { for (let i = 0; i < s * 30; i++) __game.tick(1 / 30); }, s), till = s => p.evaluate(s => { for (let i = 0; i < 6000 && __game.state !== s; i++) __game.tick(1 / 30); }, s);
  await p.goto(url + '?seed=7&' + qs); await p.waitForFunction(() => window.__game?.state === 'menu', null, { timeout: 20000 }); await p.waitForTimeout(300); await shot('menu');
  await p.click('#start'); await ff(1.1); await shot('count'); await ff(10); await shot('race'); await ff(17); await shot('race'); await ff(22); await shot('race');
  await p.evaluate(() => { for (let i = 0; i < 6000 && __game.race.player.s < 2352; i++) __game.tick(1 / 30); }); await shot('mouth'); await till('cave'); await ff(.4); await shot('in'); await ff(2.6); await shot('dot'); await ff(1.7); await shot('grow');
  await till('stage'); await ff(1.4); await shot('st'); await ff(1.4); await shot('st'); await ff(1.7); await shot('st'); await till('result'); await p.waitForTimeout(1000); await shot('result'); await c.close();
}));
await b.close(); process.exit(bad ? 1 : 0);
