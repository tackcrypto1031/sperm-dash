// 比賽規則核心：不碰畫面、可用種子重現，測試與平衡都跑這一份。
// x 的單位是「車道」：-1 左、0 中、1 右。
import { OBSTACLES, TRACKS, TRACK_IDS, TOILET_ODDS, zoneIndex } from './tracks.js';

export const RULES = {
  racers: 12, length: 2400, baseSpeed: 30, xMax: 1.38, lateral: 2.7,
  chargeTime: 10, boostTime: 3, boostMul: 1.5,   // 累積 10 秒 → 加速 50% 持續 3 秒
  stunTime: 1, recoverTime: 2,                   // 撞到停 1 秒 → 2 秒加速回原速
  racerHalf: .1, obstacleDepth: 1.5, knockTime: 2.6,
};
export const STEP = 1 / 120;

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** 路線完全隨機；有子宮的一定有卵子，其他路線可能發現「這是男的」 */
export function draw(r = Math.random) { const id = TRACK_IDS[Math.floor(r() * TRACK_IDS.length)]; return { id, ending: !TRACKS[id].real && r() < TOILET_ODDS ? 'toilet' : 'egg' }; }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function pick(weights, r) {
  const e = Object.entries(weights); let n = r() * e.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of e) if ((n -= w) <= 0) return k;
  return e[0][0];
}

/** 每一排擋 1～2 條車道，永遠至少留一條路 */
export function makeRows(track, r) {
  const rows = []; let s = 110, prevFree = null, id = 0;
  while (s < RULES.length - 70) {
    const p = s / RULES.length, zone = track.zones[zoneIndex(track, p)];
    const two = r() < .28 + .42 * p;
    const lanes = [-1, 0, 1].sort(() => r() - .5).slice(0, two ? 2 : 1);
    const obs = lanes.map(lane => {
      const type = pick(zone.w, r), def = OBSTACLES[type];
      const sway = !two && def.sway ? def.sway : 0;
      return { id: id++, type, s: s + (two ? (r() - .5) * 3 : 0), lane, half: def.half, sway, rate: 1.1 + r() * .7, phase: r() * 6.283, down: 0, spin: r() * 6.283 };
    });
    const free = [-1, 0, 1].filter(l => !lanes.includes(l));
    // 需要橫越兩條車道時多留一點距離
    const hard = prevFree && Math.max(...prevFree.map(q => Math.min(...free.map(f => Math.abs(f - q))))) === 2;
    if (hard) { s += 12; obs.forEach(o => o.s += 12); }
    rows.push({ s, obs, free }); prevFree = free;
    s += track.gap[0] + (track.gap[1] - track.gap[0]) * p + r() * 10;
  }
  return rows;
}
export const obstacleX = (o, t) => o.lane + (o.sway ? Math.sin(t * o.rate + o.phase) * o.sway : 0);

export class Race {
  constructor(track, { seed = 1, playerAI = null } = {}) {
    this.track = track; this.r = rng(seed); this.time = 0; this.over = false; this.winner = null; this.events = [];
    this.rows = makeRows(track, this.r); this.obstacles = this.rows.flatMap(r => r.obs);
    const n = RULES.racers;
    this.racers = Array.from({ length: n }, (_, i) => {
      // 玩家 (id 0) 從最後一排中間起跑
      const slot = i === 0 ? n - 2 : (i - 1 < n - 2 ? i - 1 : n - 1);
      const row = Math.floor(slot / 3), x = slot % 3 - 1, k = n > 2 ? (i - 1) / (n - 2) : 0;
      const ai = i === 0 ? playerAI : { miss: .10 + .14 * k + this.r() * .04, delay: 1.5 + 4 * k, look: 42 - 13 * k, pace: .985 - .02 * k };
      return { id: i, ai, s: 14 - row * 4, x, vx: 0, v: 0, steer: 0, wantBoost: false, charge: 0, boost: 0, stun: 0, recover: 0, safe: 0,
        hits: 0, boosts: 0, hitTypes: [], row: 0, target: x, wait: 0, planned: false, rank: i + 1, done: 0 };
    });
    this.player = this.racers[0]; this.order = [...this.racers]; this.rankAll();
  }
  rankAll() { this.order.sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.s - a.s || a.id - b.id).forEach((q, i) => q.rank = i + 1); }
  emit(type, data) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  think(q, dt) {
    const a = q.ai, rows = this.rows;
    while (q.row < rows.length && rows[q.row].s < q.s - 2) { q.row++; q.planned = false; }
    const row = rows[q.row];
    if (row && !q.planned && row.s - q.s < a.look) {
      q.planned = true;
      // 領先玩家太多會鬆懈、落後太多會專心，讓比賽保持緊湊
      const gap = q.s - this.player.s, focus = q === this.player ? 1 : gap > 70 ? 1.9 : gap < -70 ? .5 : 1;
      if (this.r() >= a.miss * focus) {
        const eta = (row.s - q.s) / Math.max(q.v, 12);
        const at = row.obs.map(o => obstacleX(o, this.time + eta));
        let best = q.x, cost = 1e9;
        for (const l of [-1.15, -.9, 0, .9, 1.15]) {
          const near = Math.min(...at.map(x => Math.abs(x - l)));
          const c = Math.abs(l - q.x) + (near < .62 ? 20 - near * 10 : 0) + this.r() * .25;
          if (c < cost) { cost = c; best = l; }
        }
        q.target = clamp(best + (this.r() - .5) * .16, -1.25, 1.25);
      }
    }
    q.steer = clamp((q.target - q.x) * 5, -1, 1);
    if (q.charge >= RULES.chargeTime) { q.wait += dt; if (q.wait > a.delay && q.stun <= 0) { q.wantBoost = true; q.wait = 0; a.delay = (a.delay * .5) + this.r() * a.delay; } }
  }

  step(dt = STEP) {
    if (this.over) return;
    this.time += dt; const R = RULES;
    for (const o of this.obstacles) if (o.down > 0) {
      o.down -= dt;
      // 只在玩家看不到或還很遠時才復位，避免突然冒出來
      if (o.down <= 0 && o.s > this.player.s - 6 && o.s < this.player.s + 60) o.down = .25;
    }
    for (const q of this.racers) {
      if (q.done) continue;
      if (q.ai) this.think(q, dt);
      if (q.safe > 0) q.safe -= dt;
      if (q.stun > 0) {
        q.stun -= dt; q.v = 0; q.vx = 0; q.wantBoost &&= q.charge >= R.chargeTime;   // 暈眩時按加速先記著，恢復就觸發
        if (q.stun <= 0) q.recover = R.recoverTime;
        continue;
      }
      if (q.wantBoost && q.charge >= R.chargeTime) { q.charge = 0; q.boost = R.boostTime; q.boosts++; this.emit('boost', { id: q.id }); }
      q.wantBoost = false;
      let base = R.baseSpeed * (q.ai?.pace ?? 1);
      if (q.recover > 0) { q.recover = Math.max(0, q.recover - dt); base *= 1 - q.recover / R.recoverTime; }
      if (q.boost > 0) { q.boost -= dt; base *= R.boostMul; }
      else if (q.charge < R.chargeTime) { q.charge = Math.min(R.chargeTime, q.charge + dt); if (q.charge >= R.chargeTime) this.emit('ready', { id: q.id }); }
      q.v = base;
      q.vx += (q.steer * R.lateral - q.vx) * Math.min(1, dt * 15);
      q.x += q.vx * dt; if (Math.abs(q.x) > R.xMax) { q.x = clamp(q.x, -R.xMax, R.xMax); q.vx = 0; }
      q.s += q.v * dt;
      if (q.s >= R.length) { q.done = this.time; this.winner ??= q; this.emit('finish', { id: q.id }); if (q === this.player) this.over = true; continue; }
      if (q.safe <= 0) this.collide(q);
    }
    // 選手互相推擠（只左右輕推，不減速）
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j]; if (a.done || b.done || Math.abs(a.s - b.s) > 1.9) continue;
      const d = b.x - a.x; if (Math.abs(d) < .27) { const p = (.27 - Math.abs(d)) * 3 * dt * (d < 0 || (d === 0 && i % 2) ? -1 : 1); if (a.stun <= 0) a.x -= p; if (b.stun <= 0) b.x += p; }
    }
    this.rankAll();
  }
  collide(q) {
    const R = RULES;
    for (const o of this.obstacles) {
      if (o.down > 0 || Math.abs(o.s - q.s) > R.obstacleDepth) continue;
      if (Math.abs(obstacleX(o, this.time) - q.x) > o.half + R.racerHalf) continue;
      q.stun = R.stunTime; q.recover = 0; q.boost = 0; q.v = 0; q.vx = 0; q.safe = R.stunTime + .7; q.hits++; q.hitTypes.push(o.type);
      o.down = R.knockTime; this.emit('crash', { id: q.id, obstacle: o }); return;
    }
  }
}
