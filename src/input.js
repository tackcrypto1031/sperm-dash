// PC：← → / A D 轉向，空白鍵 / ↑ / W 加速。手機：按住畫面左右半邊轉向，加速有獨立按鈕。
export class Input {
  constructor({ onBoost, onPause, onMute }) {
    this.keys = new Set(); this.touches = new Map(); this.enabled = false;
    const L = ['ArrowLeft', 'KeyA'], RR = ['ArrowRight', 'KeyD'], B = ['Space', 'ArrowUp', 'KeyW'];
    this.L = L; this.RR = RR;
    addEventListener('keydown', e => {
      document.body.dataset.input = 'keys';
      if (this.enabled && (L.includes(e.code) || RR.includes(e.code) || B.includes(e.code))) e.preventDefault();
      if (e.repeat) return; this.keys.delete(e.code); this.keys.add(e.code);
      if (this.enabled && B.includes(e.code)) onBoost();
      if (e.code === 'Escape' || e.code === 'KeyP') onPause();
      if (e.code === 'KeyM') onMute();
    });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.clear());
    const touchMode = e => { if (e.pointerType !== 'mouse') document.body.dataset.input = 'touch'; };
    addEventListener('pointerdown', touchMode, true);
    const hud = document.querySelector('#hud'), pads = document.querySelector('#pads'), boost = document.querySelector('#boost');
    const side = e => { this.touches.delete(e.pointerId); this.touches.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1); this.paint(); };
    hud.addEventListener('pointerdown', e => { if (!this.enabled || e.target.closest('button')) return; e.preventDefault(); hud.setPointerCapture(e.pointerId); side(e); });
    hud.addEventListener('pointermove', e => { const s = e.clientX < innerWidth / 2 ? -1 : 1; if (this.touches.has(e.pointerId) && this.touches.get(e.pointerId) !== s) side(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) hud.addEventListener(n, e => { this.touches.delete(e.pointerId); this.paint(); });
    boost.addEventListener('pointerdown', e => { e.preventDefault(); if (this.enabled) onBoost(); });
    document.addEventListener('contextmenu', e => { if (!e.target.closest?.('#card')) e.preventDefault(); }); // 卡片要能長按存圖
    document.addEventListener('gesturestart', e => e.preventDefault());
    this.pads = pads;
    if (matchMedia('(pointer:coarse)').matches) document.body.dataset.input = 'touch';
  }
  paint() { const s = this.steer(); this.pads.dataset.on = s < 0 ? 'l' : s > 0 ? 'r' : ''; }
  clear() { this.keys.clear(); this.touches.clear(); this.paint(); }
  /** 同時按左右時，以最後按下的為準 */
  steer() {
    const t = [...this.touches.values()].pop(); if (t) return t;
    for (const k of [...this.keys].reverse()) { if (this.L.includes(k)) return -1; if (this.RR.includes(k)) return 1; } return 0;
  }
}
