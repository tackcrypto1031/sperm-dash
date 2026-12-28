// 粒子：漂浮物、撞擊碎屑、消滅爆裂、加速線
import * as THREE from 'three';
const dot = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, '#fff'); g.addColorStop(.55, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
export class Effects {
  constructor(max = 700) {
    this.group = new THREE.Group(); this.max = max; this.i = 0; const tex = dot();
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.dur = new Float32Array(max).fill(1); this.size = new Float32Array(max); this.c = new Float32Array(max * 3); this.sz = new Float32Array(max);
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.sz, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: tex }, h: { value: 800 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; varying float vA; uniform float h; void main(){ vC=color; vec4 m=modelViewMatrix*vec4(position,1.); vA=smoothstep(4.,10.,-m.z); gl_PointSize=min(size*h/max(1.,-m.z),h*.07); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ float a=texture2D(map,gl_PointCoord).a*vA; if(a<.05) discard; gl_FragColor=vec4(vC,a); \n#include <colorspace_fragment>\n }' });
    const pts = new THREE.Points(g, this.mat); pts.frustumCulled = false; this.group.add(pts);
    // 加速線：掛在鏡頭前
    const L = 46, lp = new Float32Array(L * 6); this.lines = []; for (let i = 0; i < L; i++) this.lines.push({ a: Math.random() * 6.28, r: 3.4 + Math.random() * 3.4, z: Math.random() });
    this.lg = new THREE.BufferGeometry(); this.lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    this.streaks = new THREE.LineSegments(this.lg, new THREE.LineBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthTest: false, fog: false })); this.streaks.frustumCulled = false; this.streaks.renderOrder = 9;
  }
  spawn(pos, vel, color, size, dur) { const i = this.i = (this.i + 1) % this.max; pos.toArray(this.p, i * 3); vel.toArray(this.v, i * 3); color.toArray(this.c, i * 3); this.size[i] = size; this.life[i] = this.dur[i] = dur; }
  burst(pos, colors, n, speed = 9, size = .5, drift = null, dur = .9) {
    for (let k = 0; k < n; k++) { D.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize().multiplyScalar(speed * (.35 + Math.random())); if (drift) D.add(drift); CC.set(colors[k % colors.length]); this.spawn(pos, D, CC, size * (.4 + Math.random()), dur * (.6 + Math.random() * .7)); }
  }
  update(dt, boost) {
    for (let i = 0; i < this.max; i++) { if (this.life[i] <= 0) { this.sz[i] = 0; continue; } this.life[i] -= dt; const j = i * 3, k = Math.exp(-dt * 2.2); for (let a = 0; a < 3; a++) { this.p[j + a] += this.v[j + a] * dt; this.v[j + a] *= k; } this.sz[i] = this.size[i] * Math.min(1, this.life[i] / this.dur[i] * 2); }
    for (const n of ['position', 'color', 'size']) this.g.attributes[n].needsUpdate = true;
    const m = this.streaks.material; m.opacity += ((boost ? .55 : 0) - m.opacity) * Math.min(1, dt * 7); this.streaks.visible = m.opacity > .02;
    if (this.streaks.visible) { const p = this.lg.attributes.position; this.lines.forEach((l, i) => { l.z = (l.z + dt * 1.9) % 1; const z = -34 + l.z * 33, x = Math.cos(l.a) * l.r, y = Math.sin(l.a) * l.r; p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, x, y, z - 5); }); p.needsUpdate = true; }
  }
}
const D = new THREE.Vector3(), CC = new THREE.Color();
