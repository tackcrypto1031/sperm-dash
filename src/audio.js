// 全部即時合成，沒有音檔。
const N = m => 440 * 2 ** ((m - 69) / 12);
export class Audio {
  constructor() { this.muted = localStorage.getItem('muted') === '1'; this.playing = false; this.rate = 1; }
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C();
      this.out = this.ctx.createGain(); this.out.gain.value = this.muted ? 0 : .8; const lim = this.ctx.createDynamicsCompressor(); this.out.connect(lim).connect(this.ctx.destination);
      this.music = this.ctx.createGain(); this.music.gain.value = .32; this.music.connect(this.out);
      const b = this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setMuted(m) { this.muted = m; localStorage.setItem('muted', m ? '1' : '0'); if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : .8, this.ctx.currentTime, .03); }
  tone(f0, f1, dur, { type = 'square', vol = .2, at = 0, dest } = {}) {
    if (!this.ctx) return; const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(dest || this.out); o.start(t); o.stop(t + dur + .02);
  }
  noise(dur, f0, f1, { vol = .3, q = 1, at = 0, type = 'bandpass', dest } = {}) {
    if (!this.ctx) return; const t = this.ctx.currentTime + at, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(dest || this.out); s.start(t); s.stop(t + dur + .02);
  }
  click() { this.tone(660, 990, .08, { vol: .12 }); }
  count(go) { go ? (this.tone(1047, 1047, .55, { vol: .2 }), this.tone(1568, 1568, .55, { vol: .1 })) : this.tone(523, 523, .18, { vol: .2 }); }
  crash() { this.noise(.28, 900, 120, { vol: .6, q: .7 }); this.tone(220, 48, .32, { type: 'sine', vol: .5 }); this.tone(330, 90, .4, { type: 'triangle', vol: .2, at: .08 }); }
  boost() { this.noise(.9, 400, 4200, { vol: .32, q: 1.4 }); this.tone(180, 880, .45, { type: 'sawtooth', vol: .12 }); }
  ready() { this.tone(784, 784, .09, { vol: .13 }); this.tone(1175, 1175, .16, { vol: .13, at: .09 }); }
  pass() { this.tone(700, 1050, .09, { type: 'triangle', vol: .14 }); }
  lost() { this.tone(520, 340, .12, { type: 'triangle', vol: .12 }); }
  pop(at = 0, vol = .25) { this.tone(260 + Math.random() * 260, 70, .13, { type: 'sine', vol, at }); this.noise(.07, 2200, 500, { vol: vol * .5, at }); }
  win() { [60, 64, 67, 72, 67, 72, 76, 79].forEach((m, i) => { this.tone(N(m + 12), N(m + 12), i === 7 ? .9 : .2, { vol: .16, at: i * .12 }); this.tone(N(m), N(m), .22, { type: 'triangle', vol: .16, at: i * .12 }); }); }
  lose() { [67, 66, 65, 64].forEach((m, i) => this.tone(N(m), N(m - (i === 3 ? 7 : 0)), i === 3 ? 1 : .26, { type: 'sawtooth', vol: .11, at: .3 + i * .28 })); }
  heart(at = 0) { this.tone(62, 38, .16, { type: 'sine', vol: .9, at }); this.tone(52, 32, .2, { type: 'sine', vol: .7, at: at + .22 }); }
  rise(d) { this.noise(d, 200, 5200, { vol: .02, q: .8 }); if (!this.ctx) return; const t = this.ctx.currentTime; [220, 277, 330, 440, 554].forEach(f => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.5, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.11, t + d * .92); g.gain.linearRampToValueAtTime(0, t + d + .5); o.connect(g).connect(this.out); o.start(t); o.stop(t + d + .55); }); }
  bump() { this.tone(190, 420, .1, { type: 'sine', vol: .45 }); this.tone(420, 110, .28, { type: 'sine', vol: .35, at: .1 }); }
  splash(big) { this.noise(big ? .4 : .2, big ? 1400 : 2200, 300, { vol: big ? .4 : .14, q: .6 }); this.tone(big ? 300 : 480, big ? 700 : 900, .12, { type: 'sine', vol: big ? .25 : .08, at: .06 }); }
  flush() { this.noise(2.7, 700, 260, { vol: .75, q: .5 }); this.noise(2.3, 2600, 500, { vol: .25, q: .8, at: .15 }); for (let i = 0; i < 9; i++) this.tone(130 + Math.random() * 90, 60, .13, { type: 'sine', vol: .28, at: 1.9 + i * .1 }); }
  hum() { this.tone(98, 98, .5, { type: 'sawtooth', vol: .05 }); this.tone(1900, 1900, .03, { vol: .06 }); this.tone(1900, 1900, .03, { vol: .06, at: .12 }); }
  startMusic() { if (!this.ctx) return; this.stopMusic(); this.playing = true; this.step = 0; this.next = this.ctx.currentTime + .05; this.rate = 1; this.timer = setInterval(() => this.schedule(), 40); }
  stopMusic() { this.playing = false; clearInterval(this.timer); }
  schedule() {
    const bass = [36, 0, 48, 36, 0, 36, 48, 0, 41, 0, 53, 41, 0, 41, 53, 0, 43, 0, 55, 43, 0, 43, 55, 0, 36, 0, 48, 36, 43, 0, 47, 0];
    const lead = [72, 0, 76, 79, 0, 76, 0, 74, 77, 0, 81, 0, 77, 0, 74, 0, 79, 0, 77, 76, 0, 74, 0, 71, 72, 0, 67, 0, 72, 74, 76, 0, 84, 0, 83, 79, 0, 76, 0, 79, 81, 0, 77, 0, 81, 84, 0, 0, 83, 0, 79, 74, 0, 79, 0, 83, 84, 0, 79, 76, 72, 0, 0, 0];
    while (this.playing && this.next < this.ctx.currentTime + .14) {
      const at = Math.max(0, this.next - this.ctx.currentTime), i = this.step, b = bass[i % 32], l = lead[i % 64], o = { dest: this.music };
      if (b) this.tone(N(b), N(b), .15, { type: 'triangle', vol: .6, at, ...o }); if (l) { this.tone(N(l), N(l), .14, { vol: .13, at, ...o }); this.tone(N(l) * 1.006, N(l), .14, { type: 'sawtooth', vol: .05, at, ...o }); }
      if (i % 8 === 0) this.tone(150, 42, .14, { type: 'sine', vol: .75, at, ...o }); if (i % 8 === 4) this.noise(.11, 1900, 900, { vol: .42, at, ...o }); if (i % 2 === 0) this.noise(.03, 8000, 7000, { vol: .15, at, ...o });
      this.step++; this.next += 60 / 152 / 4 / this.rate;
    }
  }
}
