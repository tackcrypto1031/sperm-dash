// 白光之後的結局：卵子（真的有卵巢）或馬桶（這是男的）
import * as THREE from 'three';
import { headMesh, MILK, START, rimShader, tailRing, writeTail, stiff } from './swimmers.js';
import { Effects } from './effects.js';
import { GLOW } from './world.js';
const N = 30, K = 20, RING = tailRing(K), v = () => new THREE.Vector3(), PTS = Array.from({ length: N }, v), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 自由游動的一群：不綁賽道，尾巴像繩子一樣被拖著走 */
class Shoal {
  constructor(parts, n) {
    this.n = n; this.group = new THREE.Group(); this.a = []; this.pos = new Float32Array(n * N * K * 3); this.nor = new Float32Array(n * N * K * 3); const col = this.col = new Float32Array(n * N * K * 3), idx = [];
    for (let i = 0; i < n; i++) { const m = headMesh(parts), h = new THREE.Group(); h.add(m); this.group.add(h); this.a.push({ h, m, p: v(), d: new THREE.Vector3(0, 0, -1), nodes: Array.from({ length: N }, v), ph: i * 1.9, alive: true, scale: 1, wig: 1 }); for (let j = 0; j < N - 1; j++) for (let k = 0; k < K; k++) { const a = (i * N + j) * K + k, b = (i * N + j) * K + (k + 1) % K; idx.push(a, b, a + K, b, b + K, a + K); } }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, side: THREE.DoubleSide }); mat.onBeforeCompile = rimShader; const t = new THREE.Mesh(g, mat); t.frustumCulled = false; this.group.add(t);
  }
  color(i, hex) { const c = new THREE.Color(hex); this.a[i].m.material.color.copy(c); const w = new THREE.Color('#fff'), t = new THREE.Color(); for (let k = 0; k < N * K; k++) t.copy(c).multiplyScalar(.76 + .24 * Math.min(1, Math.floor(k / K) / 9)).lerp(w, .22 * RING[k % K][3] * Math.min(1, Math.floor(k / K) / 8)).toArray(this.col, (i * N * K + k) * 3); this.g.attributes.color.needsUpdate = true; }
  place(i, p, d, s = 1) { const a = this.a[i]; a.p.copy(p); a.d.copy(d).normalize(); a.scale = s; a.alive = true; a.wig = 1; a.nodes.forEach((n, j) => n.copy(p).addScaledVector(a.d, -(START + j * .4) * s)); }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const a = this.a[i], s = a.alive ? a.scale : 0; a.h.visible = s > .001; a.ph += dt * 15 * a.wig; const sg = 9.6 / N * a.scale;
      UP.set(0, 1, 0); if (Math.abs(a.d.y) > .95) UP.set(0, 0, 1); RT.crossVectors(a.d, UP).normalize(); U2.crossVectors(RT, a.d); D2.copy(a.d).addScaledVector(RT, Math.sin(a.ph) * .10 * a.wig).normalize(); RT.crossVectors(D2, U2).normalize();
      M.makeBasis(RT, U2, T1.copy(D2).negate()); a.h.quaternion.setFromRotationMatrix(M); a.h.position.copy(a.p); a.h.scale.setScalar(Math.max(.001, s));
      a.nodes[0].copy(a.p).addScaledVector(D2, -START * a.scale); for (let j = 1; j < N; j++) { T1.subVectors(a.nodes[j], a.nodes[j - 1]); if (T1.lengthSq() < 1e-8) T1.copy(D2).negate(); a.nodes[j].copy(a.nodes[j - 1]).addScaledVector(T1.normalize(), sg); }
      for (let j = 0; j < N; j++) {
        const u = j / (N - 1), k = stiff(j * 1.3), c = PTS[j]; T1.subVectors(a.nodes[Math.max(0, j - 1)], a.nodes[Math.min(N - 1, j + 1)]).normalize(); T2.crossVectors(T1, UP).normalize();
        c.copy(a.nodes[j]).addScaledVector(T2, Math.sin(a.ph - u * 9) * .95 * u * (1 - k) * a.scale * a.wig); if (k > 0) c.lerp(T3.copy(a.p).addScaledVector(D2, -START * a.scale - j * sg), k);
      }
      writeTail(this.pos, this.nor, i * N * K, PTS, N, RING, D2, U2, s);
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
const UP = v(), RT = v(), U2 = v(), D2 = v(), T1 = v(), T2 = v(), T3 = v(), P = v(), Q = v(), M = new THREE.Matrix4();

export class Stage {
  constructor(assets, env, count, small) {
    const { parts } = assets; this.shoal = new Shoal(parts, count); this.n = count; this.fx = new Effects(small ? 260 : 420);
    // --- 卵子 ---
    const e = this.eggScene = new THREE.Scene(); e.background = new THREE.Color('#0d0406'); e.environment = env; e.environmentIntensity = .16;
    this.egg = new THREE.Group(); for (const [n, ps] of Object.entries(parts)) if (/^egg/.test(n)) this.egg.add(ps); this.egg.scale.setScalar(.9); e.add(this.egg);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: '#ff8a4a', transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false })); this.halo.scale.setScalar(74); this.halo.position.z = -14; e.add(this.halo);
    const k = new THREE.DirectionalLight('#ffe4c4', 2.1); k.position.set(-8, 14, 16); const b = new THREE.PointLight('#ff6a35', 1500, 0, 1.8); b.position.set(6, 5, -15); const c = new THREE.PointLight('#ffd0a8', 0, 60, 1.6); c.position.set(0, 0, 14); this.eggLamp = c; e.add(k, b, c, new THREE.HemisphereLight('#ffd9c9', '#2a0a10', .35));
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 8, 90), new THREE.MeshBasicMaterial({ color: '#fff3d6', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); e.add(this.ring);
    // --- 馬桶 ---
    const t = this.wcScene = new THREE.Scene(); t.background = new THREE.Color('#c9d6d8'); t.environment = env; t.environmentIntensity = .22; parts.toilet.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); t.add(parts.toilet);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#5f7779'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const s = 168 + ((i * 7 + j * 13) % 5) * 6; x.fillStyle = `rgb(${s - 8},${s + 6},${s + 6})`; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60); }
    const tile = new THREE.CanvasTexture(cv); tile.colorSpace = THREE.SRGBColorSpace; tile.wrapS = tile.wrapT = THREE.RepeatWrapping; tile.repeat.set(9, 9); tile.anisotropy = 8; const fm = new THREE.MeshStandardMaterial({ map: tile, roughness: .28 }), pl = new THREE.PlaneGeometry(60, 60), floor = new THREE.Mesh(pl, fm), wall = new THREE.Mesh(pl, fm); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; wall.position.set(0, 30, -6.4); wall.receiveShadow = true; t.add(floor, wall);
    const s = new THREE.SpotLight('#fff1dc', 330, 0, .62, .8, 1.7); s.position.set(-5, 17, 7); s.target.position.set(0, 2, 0); s.castShadow = !small; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -.0008; t.add(s, s.target, new THREE.HemisphereLight('#dcecf5', '#5d7376', .5));
    this.uW = { t: { value: 0 }, spin: { value: 0 } };
    this.water = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.ShaderMaterial({ transparent: true, uniforms: this.uW, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 p; uniform float t,spin; void main(){ float r=length(p), a=atan(p.y,p.x); float w=sin(a*3.+r*9.-t*5.*spin+log(r+.08)*6.*spin)*.5+.5; float rip=sin(r*34.-t*7.)*.5+.5; float k=mix(rip*.25, w, spin); vec3 c=mix(vec3(.30,.62,.70),vec3(.80,.95,.97),k*.75); c=mix(c,vec3(.05,.16,.20),spin*smoothstep(.34,.0,r)); gl_FragColor=vec4(c,.86);\n#include <colorspace_fragment>\n }' })); this.water.rotation.x = -Math.PI / 2; t.add(this.water);
  }
  start({ kind, win, color, winnerColor }) {
    this.kind = kind; this.win = win; this.color = color; this.T = 0; this.did = {}; this.scene = kind === 'egg' ? this.eggScene : this.wcScene; this.scene.add(this.shoal.group, this.fx.group); this.fx.life.fill(0); this.len = kind === 'egg' ? 6 : 6.6;
    for (let i = 0; i < this.n; i++) this.shoal.color(i, i ? MILK : color);
    if (kind === 'egg') {
      this.fx.mat.uniforms.h.value = innerHeight; this.eggLamp.intensity = 0; this.ring.visible = false;
      for (let i = 0; i < this.n; i++) { const a = i * 2.4, late = 26 + (i % 5) * 4; if (i === 0) { P.set(5, -5, 34); Q.set(0, .1, -1); } else { P.set(Math.cos(a) * (13 + i), Math.sin(a) * (9 + i * .5), late); Q.set(-P.x * .02, -P.y * .02, -1); } this.shoal.place(i, P, Q, i ? .62 : .8); }
      if (!win) { this.shoal.color(1, winnerColor); T1.set(-.45, .40, .80).normalize(); this.shoal.place(1, P.copy(T1).multiplyScalar(8.2), T1.clone().negate(), .8); this.stuck = T1.clone(); }
    } else for (let i = 0; i < this.n; i++) { const a = i * 2.4; P.set(Math.cos(a) * .55, 13 + i * 1.15 + (i ? 1.5 : 0), Math.sin(a) * .7); this.shoal.place(i, P, Q.set(0, -1, .001), i ? .115 : .15); }
  }
  once(k, at, f) { if (this.T >= at && !this.did[k]) { this.did[k] = 1; f(); } }
  pop(i, on) { const a = this.shoal.a[i]; if (!a.alive) return; a.alive = false; this.fx.burst(a.p, i ? [MILK, '#fff'] : [this.color, '#fff'], i ? 14 : 60, i ? 5 : 10, i ? .5 : .8, null, 1); on.pop(i === 0); }
  update(dt, cam, on) {
    this.T += dt; (this.kind === 'egg' ? this.doEgg : this.doWc).call(this, dt, cam, on); this.shoal.update(dt); this.fx.update(dt, false); return this.T >= this.len;
  }
  swim(i, tx, ty, tz, speed, dt, turn = 3) { const a = this.shoal.a[i]; T1.set(tx, ty, tz).sub(a.p).normalize(); a.d.lerp(T1, Math.min(1, dt * turn)).normalize(); a.p.addScaledVector(a.d, speed * dt); }
  doEgg(dt, cam, on) {
    const t = this.T, tall = cam.aspect < 1, me = this.shoal.a[0]; cam.fov = tall ? 58 : 42; cam.up.set(0, 1, 0); cam.position.set(Math.sin(t * .22) * 4, 2.5 - t * .25, (tall ? 50 : 36) - sm(0, 5, t) * 6); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    this.egg.rotation.set(Math.sin(t * .3) * .08, t * .07, 0); const pulse = 1 + Math.sin(t * 2.6) * .008; this.halo.material.opacity = .65 + Math.sin(t * 2.6) * .08; let boom = 0;
    if (this.win) {
      if (t < 2.75) this.swim(0, 0, 0, 8, 10.5, dt); else { me.scale = Math.max(0, me.scale - dt * .8); this.swim(0, 0, 0, 0, 5, dt); }
      this.once('in', 2.75, () => { this.fx.burst(me.p, ['#fff', '#ffd27a', this.color], 90, 13, .7, null, 1.5); on.win(); this.ring.visible = true; this.ringT = 0; });
      boom = this.did.in ? Math.exp(-(t - 2.75) * 1.1) : 0; this.eggLamp.intensity = boom * 900; if (this.did.in) this.halo.material.opacity = .7 + boom * .3;
      for (let i = 1; i < this.n; i++) { const a = this.shoal.a[i]; if (!a.alive) continue; const l = a.p.length(); if (l > 12.8) this.swim(i, 0, 0, 0, 7.5, dt, 1.5); else { a.wig = 1.5; a.p.setLength(12.4 + Math.sin(t * 16 + i) * .25); } if (t > 3.7 + i * .12) this.pop(i, on); }
    } else {
      const w = this.shoal.a[1]; w.p.copy(this.stuck).multiplyScalar(8.2 - sm(0, 4, t) * 1.6); w.d.copy(this.stuck).negate(); w.wig = 1.4;
      if (t < 2.5 && !this.did.hit) { this.swim(0, 0, 0, 0, 11, dt); if (me.p.length() < 12.2) this.once('hit', 0, () => { this.fx.burst(me.p, ['#fff', '#cfe6ff'], 26, 7, .4); on.bump(); this.ring.visible = true; this.ringT = 0; }); }
      else { me.p.addScaledVector(T2.copy(me.p).normalize(), dt * 9 * Math.exp(-Math.max(0, t - 2.4) * 2.2)); me.wig = .35; me.d.x += Math.sin(t * 24) * .05; }
      this.once('hit', 2.5, () => on.bump()); for (let i = 2; i < this.n; i++) { const a = this.shoal.a[i]; if (!a.alive) continue; if (a.p.length() > 13) this.swim(i, 0, 0, 0, 7, dt, 1.5); else a.p.setLength(12.6 + Math.sin(t * 16 + i) * .25); if (t > 3.5 + i * .1) this.pop(i, on); }
      this.once('msg', 2.55, () => on.text('晚了一步')); if (t > 4.3) this.once('die', 0, () => { this.pop(0, on); on.lose(); });
    }
    if (this.ring.visible) { this.ringT += dt; this.ring.scale.setScalar(6 + this.ringT * 22); this.ring.material.opacity = Math.max(0, .8 - this.ringT * .9); this.ring.lookAt(cam.position); } this.egg.scale.setScalar(.9 * pulse * (1 + boom * .05));
  }
  doWc(dt, cam, on) {
    const t = this.T, tall = cam.aspect < 1, fl = sm(3.5, 5.6, t), lv = 2.02 - fl * .85; cam.fov = tall ? 52 : 40; cam.up.set(0, 1, 0); const z = sm(0, 2.4, t); cam.position.set(1.6 - z * 1.0, 14 - z * 3.0, 12 - z * 4.6).multiplyScalar(tall ? 1.22 : 1); cam.lookAt(0, 3.3 - z * .5, -.6 - z * .5); cam.updateProjectionMatrix(); this.fx.mat.uniforms.h.value = innerHeight;
    this.uW.t.value = t; this.uW.spin.value = fl > 0 ? Math.min(1, fl * 2) : 0; const wr = 1.36 - fl * .52; this.water.position.y = lv; this.water.scale.set(wr, wr * 1.28, 1);
    this.shoal.a.forEach((a, i) => { if (!a.alive) return;
      if (a.p.y > lv + .08 && !a.wet) { a.vy = (a.vy ?? 0) + dt * 20; a.p.y -= (4 + a.vy) * dt; a.d.set(Math.sin(t * 5 + i) * .15, -1, .1).normalize(); return; }
      if (!a.wet) { a.wet = true; a.ang = i * 2.4; a.rad = .35 + (i % 4) * .2; P.copy(a.p).setY(lv + .1); this.fx.burst(P, ['#dff6fa', '#fff', '#9fd4de'], i ? 14 : 34, 2.6, .10, T3.set(0, 3.5, 0), .7); on.splash(i === 0); }
      a.rad *= 1 - dt * fl * 1.1; a.ang += dt * (.9 + fl * 9); const x = Math.cos(a.ang) * a.rad, zz = Math.sin(a.ang) * a.rad * 1.25; T1.set(x - a.p.x, 0, zz - a.p.z); a.p.set(x, lv + .05, zz); if (T1.lengthSq() > 1e-7) a.d.lerp(T1.normalize(), Math.min(1, dt * 12)).normalize(); a.wig = .8 + fl; if (t > 5.3) a.scale = Math.max(0, a.scale - dt * .22); });
    this.once('msg', 1.75, () => on.text('這是男的\n沒有卵巢')); this.once('flush', 3.5, () => on.flush()); if (t < dt * 2) this.shoal.a.forEach(a => { a.wet = false; a.vy = 0; });
  }
}
