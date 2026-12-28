// 結算卡片：把結局場景的 3D 畫面加上成績，畫成一張 1080×1350 的圖，給玩家分享
import { RULES } from './sim.js';
import { $ } from './hud.js';
export const GAME_URL = 'https://tackcrypto1031.github.io/sperm-dash/', CARD = { w: 1080, h: 1350 };
const INK = '#141a44', SUN = '#ffd60a', FONT = "GoRound, 'PingFang TC', 'Noto Sans TC', sans-serif";
export const clockText = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

/** 三種卡：受精成功／當場消滅／沖走了 */
export function verdict(rank, ending) {
  if (ending === 'toilet') return { kind: 'toilet', word: '沖走了', line: rank === 1 ? '跑贏了也沒用，這是男的。' : '這是男的，沒有卵巢。', colors: ['#eafcff', '#7fdcf0', '#2fa9cc'] };
  return rank === 1 ? { kind: 'win', word: '受精成功', line: `其他 ${RULES.racers - 1} 隻當場消滅。`, colors: ['#fff3a0', SUN, '#ffae00'] } : { kind: 'dead', word: '當場消滅', line: '只有第一名活下來。', colors: ['#ff9aa6', '#ff2744', '#c4001f'] };
}
export function shareText({ rank, time, ending }) {
  const v = verdict(rank, ending), t = clockText(time);
  return (v.kind === 'win' ? `我在《蟲蟲探險》跑第 1 名，${t} 受精成功。` : v.kind === 'toilet' ? `我在《蟲蟲探險》跑第 ${rank} 名，然後被沖走了。` : `我在《蟲蟲探險》跑第 ${rank} 名，當場消滅。`) + `\n換你來跑：${GAME_URL}`;
}
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

export async function drawCard(photo, d) {
  const { w: W, h: H } = CARD, c = document.createElement('canvas'), x = c.getContext('2d'), v = verdict(d.rank, d.ending); c.width = W; c.height = H;
  const [bolt] = await Promise.all([load('./assets/ui/bolt.webp').catch(() => null), document.fonts.load(`900 40px ${FONT}`, '第名').catch(() => { })]);
  const lin = (y0, y1, ...cs) => { const g = x.createLinearGradient(0, y0, 0, y1); cs.forEach((k, i) => Array.isArray(k) ? g.addColorStop(k[0], k[1]) : g.addColorStop(i / (cs.length - 1), k)); return g; };
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
  /** 粗斜體描邊字，跟遊戲裡同一種 */
  const text = (s, X, Y, size, { fill = '#fff', stroke = INK, sw = .17, align = 'left', skew = -.14, weight = 900, max = 1e4 } = {}) => {
    x.save(); x.font = `${weight} ${size}px ${FONT}`; const m = x.measureText(s).width, k = Math.min(1, max / m); x.translate(X, Y); x.transform(1, 0, skew, 1, 0, 0); x.scale(k, k); x.textAlign = align; x.lineJoin = 'round';
    if (sw) { x.strokeStyle = stroke; x.lineWidth = size * sw; x.strokeText(s, 0, size * .05); x.strokeText(s, 0, 0); } x.fillStyle = typeof fill === 'function' ? fill(size) : fill; x.fillText(s, 0, 0); x.restore(); return m * k;
  };
  const metal = cs => size => lin(-size * .82, size * .08, ...cs);
  const lacquer = (X, Y, w, h, r, b = 6) => { x.save(); x.shadowColor = 'rgba(5,2,14,.5)'; x.shadowBlur = 26; x.shadowOffsetY = 10; x.fillStyle = INK; rr(X - 4, Y - 4, w + 8, h + 8, r); x.fill(); x.restore(); x.fillStyle = lin(Y, Y + h, '#fff', '#c9d0ea', '#8f9ac6', '#f3f5ff'); rr(X, Y, w, h, r); x.fill(); x.fillStyle = lin(Y, Y + h, '#33429b', '#1a2258', INK, '#202a69'); rr(X + b, Y + b, w - b * 2, h - b * 2, r.map?.(q => Math.max(2, q - b)) ?? r - b); x.fill(); };

  // 底：珍珠邊框 + 3D 畫面
  lacquer(0, 0, W, H, 0, 0); x.fillStyle = lin(0, H, '#2c3a8c', INK, '#1b2356'); x.fillRect(0, 0, W, H);
  const F = 30, R = [70, 26, 70, 26]; x.fillStyle = lin(F, H - F, '#fff', '#c9d0ea', '#8f9ac6', '#f3f5ff'); rr(F - 7, F - 7, W - 2 * F + 14, H - 2 * F + 14, R.map(r => r + 7)); x.fill();
  x.save(); rr(F, F, W - 2 * F, H - 2 * F, R); x.clip(); x.drawImage(photo, 0, 0, W, H);
  x.fillStyle = lin(0, 330, 'rgba(8,8,36,.72)', 'rgba(8,8,36,0)'); x.fillRect(0, 0, W, 330); x.fillStyle = lin(690, H, 'rgba(8,8,36,0)', 'rgba(8,8,36,.78)', 'rgba(8,8,36,.95)'); x.fillRect(0, 690, W, H - 690); x.restore();

  // 片名
  x.save(); x.translate(84, 150); x.rotate(-.05); text('蟲蟲', 0, 0, 92); text('探險', 196, 0, 92, { fill: SUN }); x.restore();
  text(`${RULES.racers} 隻只活一隻`, W - 84, 132, 38, { align: 'right', sw: .2, weight: 800 });

  // 名次 + 判決
  const gold = d.rank === 1, rank = String(d.rank), rw = text(rank, 84, 1010, rank.length > 1 ? 250 : 330, { sw: .13, fill: metal(gold ? ['#fff3a0', SUN, '#ffae00'] : d.rank === 3 ? ['#ffe0bd', '#ffa552', '#e06a12'] : ['#fff', '#fff', '#b9c4ea']) });
  text('名', 84 + rw + 28, 1010, rank.length > 1 ? 78 : 96); const vx = 84 + rw + (rank.length > 1 ? 122 : 150);
  text(v.word, W - 80, 948, 148, { align: 'right', sw: .16, fill: metal(v.colors), stroke: v.kind === 'dead' ? '#fff' : INK, max: W - 80 - vx }); text(v.line, W - 84, 1014, 38, { align: 'right', sw: .22, weight: 800, skew: 0, max: W - 84 - vx });

  // 成績
  lacquer(72, 1062, W - 144, 146, [44, 18, 44, 18]); const cells = [['時間', clockText(d.time)], ['撞到', `${d.hits} 次`], ['加速', `${d.boosts} 次`]], xs = [.22, .55, .82];
  cells.forEach(([a, b], i) => { const X = 72 + (W - 144) * xs[i]; text(a, X, 1112, 30, { align: 'center', sw: 0, skew: 0, weight: 700, fill: '#c9d0ea' }); text(b, X, 1176, i ? 56 : 64, { align: 'center', sw: 0, skew: -.1, fill: i ? '#fff' : SUN }); });
  x.fillStyle = 'rgba(255,255,255,.2)'; for (const k of [.4, .69]) x.fillRect(72 + (W - 144) * k, 1090, 3, 90);

  // 網址
  const u = GAME_URL.replace(/^https:\/\/|\/$/g, ''); x.font = `800 36px ${FONT}`; const uw = x.measureText(u).width, bx = (W - uw - 44) / 2; if (bolt) x.drawImage(bolt, bx, 1232, 28, 47); text(u, bx + 44, 1268, 36, { sw: 0, skew: 0, weight: 800 });
  return c;
}

// ---------- 分享 ----------
let cur = null, noteT = 0;
function note(s) { const n = $('#note'); n.textContent = s; n.className = 'show'; clearTimeout(noteT); noteT = setTimeout(() => { n.className = ''; }, 3200); }
async function copy(s) {
  try { await navigator.clipboard.writeText(s); return true; } catch { /* 社群 App 的內建瀏覽器常擋，改用舊方法 */ }
  const t = document.createElement('textarea'); t.value = s; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;-webkit-user-select:text;user-select:text'; document.body.append(t); t.focus({ preventScroll: true }); t.setSelectionRange(0, s.length); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 下面會提示 */ } t.remove(); return ok;
}
async function share() {
  if (!cur) return; const { file, url, text } = cur;
  if (file && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const ok = await copy(text), touch = matchMedia('(pointer:coarse)').matches;
  if (!touch && url) { const a = document.createElement('a'); a.href = url; a.download = 'chongchong-result.jpg'; a.click(); note(ok ? '卡片已下載，文字已複製，貼到社群就行' : '卡片已下載'); }
  else note(ok ? '文字已複製，長按卡片可以存圖' : '長按卡片可以存圖');
}
export function setupShare() {
  $('#share').addEventListener('click', share);
  $('#copy').addEventListener('click', async () => note(await copy(GAME_URL) ? '連結已複製' : `請手動複製：${GAME_URL}`));
}
/** 進結算頁時呼叫：先放底圖，畫好就換上 */
export async function showCard(photo, d) {
  const v = verdict(d.rank, d.ending), img = $('#card img'), me = cur = { text: shareText(d) }; img.alt = `${v.word}，第 ${d.rank} 名，時間 ${clockText(d.time)}，撞到 ${d.hits} 次，加速 ${d.boosts} 次`; $('#card').dataset.kind = v.kind; $('#card').classList.remove('in'); img.removeAttribute('src');
  const c = await drawCard(photo, d), blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)); if (cur !== me) return;
  me.url = c.toDataURL('image/jpeg', .92); if (blob) me.file = new File([blob], 'chongchong-result.jpg', { type: 'image/jpeg' }); img.src = me.url; $('#card').classList.add('in');
}
