import test from 'node:test'; import assert from 'node:assert/strict';
import { Race, RULES, STEP, makeRows, rng, draw } from '../src/sim.js';
import { TRACKS, TRACK_IDS, OBSTACLES, trackObstacles } from '../src/tracks.js';
const lone = () => { const r = new Race(TRACKS.uterus, { seed: 3 }); r.racers.length = 1; r.order = [...r.racers]; r.obstacles = []; r.rows = []; return r; };
const run = (r, sec) => { for (let i = 0; i < Math.round(sec / STEP); i++) r.step(); };
const near = (a, b, e = .02) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);

test('自動前進，不需要按鍵', () => { const r = lone(), s = r.player.s; run(r, 2); near(r.player.s - s, 60, .5); });
test('累積 10 秒才能加速，+50% 維持 3 秒', () => {
  const r = lone(), p = r.player; run(r, 9.9); p.wantBoost = true; run(r, .02); assert.equal(p.boosts, 0);
  run(r, .2); assert.equal(p.charge, 10); p.wantBoost = true; run(r, .05); near(p.v, RULES.baseSpeed * 1.5);
  run(r, 2.9); near(p.v, 45); run(r, .1); near(p.v, 30); assert.ok(p.charge < .2);
});
test('撞到停 1 秒，再用 2 秒回到原速', () => {
  const r = lone(), p = r.player; run(r, 1);
  r.obstacles = [{ id: 0, type: 'corn', s: p.s + 1, lane: p.x, half: .4, sway: 0, down: 0 }]; r.step(); r.step();
  assert.equal(p.hits, 1); const s = p.s; run(r, .98); assert.equal(p.v, 0); near(p.s, s);
  run(r, 1.02); near(p.v, 15, .6); run(r, 1.02); near(p.v, 30); assert.equal(p.hits, 1);
});
test('暈眩時按加速會記住，恢復後觸發', () => { const r = lone(), p = r.player; run(r, 11); p.stun = 1; p.wantBoost = true; run(r, .9); assert.equal(p.boosts, 0); run(r, .2); assert.equal(p.boosts, 1); });
test('左右操控方向正確且不會跑出賽道', () => { const r = lone(), p = r.player; p.steer = -1; run(r, 2); assert.equal(p.x, -RULES.xMax); p.steer = 1; run(r, 2); assert.equal(p.x, RULES.xMax); });
test('每排障礙永遠留一條路，且來得及換過去', () => {
  for (const id of TRACK_IDS) for (let seed = 1; seed < 60; seed++) {
    const rows = makeRows(TRACKS[id], rng(seed)); let prev = null;
    for (const row of rows) {
      assert.ok(row.free.length >= 1);
      if (prev) { const lanes = Math.max(...prev.free.map(f => Math.min(...row.free.map(g => Math.abs(f - g))))); assert.ok((row.s - prev.s - 6) / 45 > lanes / RULES.lateral * .85, `${id} ${seed}`); }
      prev = row;
    }
  }
});
test('每條路線有 3 種以上障礙物且都有說明', () => { for (const id of TRACK_IDS) { const o = trackObstacles(TRACKS[id]); assert.ok(o.length >= 3); o.forEach(k => assert.ok(OBSTACLES[k].fact)); } });
test('玩家一定會跑到終點，名次依抵達順序，只有一位贏家', () => { const r = new Race(TRACKS.esophagus, { seed: 5 }); while (!r.over && r.time < 300) r.step(); assert.ok(r.over && r.player.done); assert.equal(r.winner.rank, 1); assert.notEqual(r.winner, r.player); const d = r.order.filter(q => q.done).map(q => q.done); assert.deepEqual(d, [...d].sort((a, b) => a - b)); assert.equal(r.order[d.length - 1], r.player); });
test('三條路線機率相同，整體一半卵子一半馬桶，子宮永遠有卵子', () => { const r = rng(42), n = 30000, c = {}; let t = 0; for (let i = 0; i < n; i++) { const d = draw(r); c[d.id] = (c[d.id] ?? 0) + 1; if (d.ending === 'toilet') { t++; assert.notEqual(d.id, 'uterus'); } } near(t / n, .5, .015); TRACK_IDS.forEach(k => near(c[k] / n, 1 / 3, .015)); });
test('相同種子結果相同', () => { const f = () => { const r = new Race(TRACKS.intestine, { seed: 9 }); run(r, 30); return r.racers.map(q => q.s).join(); }; assert.equal(f(), f()); });
