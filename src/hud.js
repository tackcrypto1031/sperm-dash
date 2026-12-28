import { OBSTACLES, END_FACTS, RIVALS } from './tracks.js';
import { RULES } from './sim.js';
import { MILK } from './swimmers.js';
export const $ = s => document.querySelector(s);
/** 加速鍵：玻璃球裡的液面就是集氣量。外環與閃電是圖，液體是即時的 */
const ORB = '<i class="halo"></i><i class="glass"><i class="liq"><i></i><i></i></i><i class="bub"></i></i><img class="ring" src="./assets/ui/ring.webp" alt=""><img class="bolt" src="./assets/ui/bolt.webp" alt="">';
const icon = k => `<img src="./assets/icons/${k}.webp" alt="" width="96" height="96">`;

/** 小地圖只畫彎道，終點是問號：不透露這是哪條路 */
function bends(pts) {
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), kz = 160 / (z1 - z0), kx = Math.min(88 / Math.max(1, x1 - x0), kz * 1.6);
  return pts.map(([x, z]) => [60 + (x - (x0 + x1) / 2) * kx, 22 + (z - z0) * kz]);
}

export class HUD {
  constructor() {
    document.querySelectorAll('.orb').forEach(o => o.innerHTML = ORB); this.fills = document.querySelectorAll('.liq');
    this.board = $('#board'); this.board.innerHTML = Array.from({ length: RULES.racers }, () => '<li><i></i><em></em><span></span></li>').join(''); this.rows = [...this.board.children];
    this.toastT = 0; this.bigT = 0;
  }
  name(id) { return id === 0 ? '你' : RIVALS[id - 1]; }
  begin(outline, color) {
    this.color = color; this.rank = 0; this.acc = 1;
    const svg = $('#map svg'), P = this.pts = bends(outline), d = 'M' + P.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L'), end = P.at(-1);
    svg.innerHTML = `<path class="edge" d="${d}"/><path class="road" d="${d}"/><path class="gone" d="${d}"/><g transform="translate(${end})"><circle class="goal" r="11"/><text class="q" y="6">?</text></g><g class="dots"></g>`; const g = svg.querySelector('.dots');
    g.innerHTML = Array.from({ length: RULES.racers - 1 }, () => `<circle r="3.4" fill="${MILK}"/>`).join('') + `<g class="me"><circle r="8"/><circle r="5.2" fill="${color}"/></g>`; this.dots = [...g.children];
    this.gone = svg.querySelector('.gone'); let L = 0; this.len = P.map((p, i) => i ? L += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0); this.gone.style.strokeDasharray = `0 ${L + 9}`;
    $('#toast').className = ''; $('#big').className = ''; document.documentElement.style.setProperty('--me', color);
  }
  update(race, dt) {
    const p = race.player, ch = p.boost > 0 ? p.boost / RULES.boostTime : p.charge / RULES.chargeTime, st = p.boost > 0 ? 'on' : p.charge >= RULES.chargeTime ? 'ready' : '';
    for (const f of this.fills) f.style.transform = `translateY(${(100 - ch * 100).toFixed(1)}%)`;
    if ($('#hud').dataset.boost !== st) $('#hud').dataset.boost = st;
    race.racers.forEach((q, i) => { const f = Math.max(0, Math.min(.9999, q.s / RULES.length)) * (this.pts.length - 1), n = Math.floor(f), a = this.pts[n], b = this.pts[n + 1], x = a[0] + (b[0] - a[0]) * (f - n), y = a[1] + (b[1] - a[1]) * (f - n); if (i === 0) this.gone.style.strokeDasharray = `${(this.len[n] + (this.len[n + 1] - this.len[n]) * (f - n)).toFixed(1)} 999`; this.dots[i === 0 ? this.dots.length - 1 : i - 1].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); });
    if (p.rank !== this.rank) { const up = p.rank < this.rank, el = $('#rank'); el.firstChild.textContent = el.firstChild.dataset.t = p.rank; el.dataset.n = Math.min(4, p.rank); el.classList.remove('up', 'down'); void el.offsetWidth; if (this.rank) el.classList.add(up ? 'up' : 'down'); this.rank = p.rank; }
    if ((this.acc += dt) > .15) { this.acc = 0;
      race.order.forEach((q, i) => { const li = this.rows[i]; if (li._id !== q.id) { li._id = q.id; li.className = q.id ? '' : 'me'; li.children[0].textContent = i + 1; li.children[1].style.background = q.id ? MILK : this.color; li.children[2].textContent = this.name(q.id); } });
      $('#left').textContent = `剩 ${Math.max(0, Math.ceil((1 - p.s / RULES.length) * 100))}%`;
    }
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) $('#toast').className = '';
    if (this.bigT > 0 && (this.bigT -= dt) <= 0) $('#big').className = '';
  }
  crash(type) { const o = OBSTACLES[type], t = $('#toast'); t.innerHTML = `${icon(type)}<b>撞到${o.name}</b>`; t.className = 'show'; this.toastT = 2; }
  big(text, cls = '', dur = .9) { const b = $('#big'); b.textContent = text; b.className = ''; void b.offsetWidth; b.className = 'show ' + cls; this.bigT = dur; }
  results(race, track, ending) {
    const p = race.player, win = race.winner === p, wc = ending === 'toilet', f = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, gap = p.done - race.winner.done;
    $('#result').dataset.win = win && !wc; $('#rTitle').textContent = win && !wc ? '受精成功' : `第 ${p.rank} 名`;
    $('#rSub').textContent = wc ? (win ? '跑贏了也沒用，這是男的，沒有卵巢。' : '反正這是男的，沒有卵巢。全員沖走。') : win ? `你活下來了。其他 ${RULES.racers - 1} 隻當場消滅。` : p.rank === 2 ? '只差一個名次，一樣是消滅。' : '第一名以外，全部當場消滅。';
    $('#standings').innerHTML = race.order.map((q, i) => `<li class="${q.id ? '' : 'me'}${i || wc ? ' dead' : ' won'}" style="--i:${i}"><b>${i + 1}</b><i style="background:${q.id ? MILK : this.color}"></i><span>${this.name(q.id)}</span><em>${wc ? '沖走' : i ? '消滅' : '受精'}</em></li>`).join('');
    $('#rStats').innerHTML = [['這次跑的是', track.name], ['撞到', p.hits + ' 次'], ['加速', p.boosts + ' 次'], win ? ['時間', f(p.done)] : ['落後第一名', gap.toFixed(1) + ' 秒']].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
    const hit = [...new Set(p.hitTypes)].slice(0, 2), pool = END_FACTS[wc ? 'toilet' : win ? 'egg' : Math.random() < .5 ? 'late' : 'egg'], fact = pool[Math.floor(Math.random() * pool.length)];
    $('#rFacts').innerHTML = hit.map(k => `<article>${icon(k)}<div><h3>${OBSTACLES[k].name}</h3><p>${OBSTACLES[k].fact}</p></div></article>`).join('') + `<article>${icon(wc ? 'toilet' : 'egg')}<div><h3>${wc ? '為什麼是馬桶' : '關於終點'}</h3><p>${fact}</p></div></article>` + (track.real || wc ? '' : `<p class="note">${track.name}路線純屬惡搞，現實中通不到卵巢。</p>`);
  }
}
