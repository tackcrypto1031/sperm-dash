// 精蟲：Blender 做的頭 + 即時計算的長尾。尾巴每一節都追著前一節走，轉彎時會自然甩出去。
import * as THREE from 'three';
import { mkF } from './world.js';
import { RULES } from './sim.js';
export const MILK = '#f3ead2', START = 2.10;   // START：尾巴起點到中心的距離；比身體末端（build_models.py 的 Y1=-2.20）早一點，套住身體的邊
const NODES = 40, SIDES = 24, TAIL = 9.8;

/** 蝌蚪尾：中間是肌肉，上下是薄薄的鰭膜。回傳 [左右半徑, 上下半徑]，u=0 尾根、1 尾尖 */
export function tailSize(u) {
  const a = .217 * Math.pow(1 - u, 1.05) + .016, f = Math.min(1, Math.max(0, u - .05) / .26), fin = .27 * f * f * (3 - 2 * f) * Math.pow(1 - u, .75); TS[0] = a; TS[1] = a + fin; return TS;
}
const TS = [0, 0];
/** 由中心線長出尾巴。第 0 節套住身體末端（位置、方向一致，略粗一點點），之後才跟著中心線彎。flare：尾根跟著身體壓扁變粗的比例 */
export function writeTail(pos, nor, base, pts, n, ring, fw, up, scale, flare = 0) {
  const K = ring.length;
  for (let j = 0; j < n; j++) {
    if (j === 0) tT.copy(fw); else tT.subVectors(pts[j - 1], pts[Math.min(n - 1, j + 1)]).normalize();
    tB.crossVectors(tT, up).normalize(); tN.crossVectors(tB, tT); const u = j / (n - 1), [ra, rb] = tailSize(u), fl = Math.min(1, u * 5), c = pts[j], sc = scale * (1 + flare * (1 - fl)); let o = (base + j * K) * 3;
    for (let k = 0; k < K; k++, o += 3) {
      const [c0, s0, cx] = ring[k], px = (c0 + (cx - c0) * fl) * ra * sc, py = s0 * rb * sc, nl = Math.hypot(c0 / ra, s0 / rb), ca = c0 / ra / nl, sa = s0 / rb / nl;
      nor[o] = tB.x * ca + tN.x * sa; nor[o + 1] = tB.y * ca + tN.y * sa; nor[o + 2] = tB.z * ca + tN.z * sa; pos[o] = c.x + tB.x * px + tN.x * py; pos[o + 1] = c.y + tB.y * px + tN.y * py; pos[o + 2] = c.z + tB.z * px + tN.z * py;
    }
  }
}
/** 尾根的硬度：1 = 跟身體一樣硬，0 = 完全自由 */
export const stiff = j => { const t = Math.min(1, j / 11); return 1 - t * t * (3 - 2 * t); };
const tT = new THREE.Vector3(), tB = new THREE.Vector3(), tN = new THREE.Vector3();
/** 斷面第 k 點：越靠近鰭緣越薄 */
export const tailRing = n => Array.from({ length: n }, (_, k) => { const a = k / n * 6.2832, c = Math.cos(a), s = Math.sin(a); return [c, s, Math.sign(c) * Math.abs(c) ** 1.9, Math.abs(s) ** 3]; });
/** 半透明感的頭：邊緣透出自己的顏色 */
export function headMesh(parts) {
  const src = parts.sperm_head, m = (src.isMesh ? src : src.children.find(c => c.isMesh)).clone(); m.material = m.material.clone(); m.material.color.set(MILK); m.castShadow = true;
  m.material.onBeforeCompile = rimShader; return m;
}
export const rimShader = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rimK = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2); outgoingLight += diffuse * rimK * 0.22;\n#include <opaque_fragment>'); };

export class Swimmers {
  constructor(parts, n) {
    this.n = n; this.group = new THREE.Group(); this.heads = []; this.f = mkF(); this.state = [];
    for (let i = 0; i < n; i++) {
      const m = headMesh(parts);
      const h = new THREE.Group(); h.add(m); h.matrixAutoUpdate = false; this.group.add(h); this.heads.push(h);
      this.state.push({ nodes: new Float32Array(NODES), hist: new Float32Array(NODES), phase: i * 1.7, roll: 0, alive: true });
    }
    const verts = n * NODES * SIDES; this.pos = new Float32Array(verts * 3); this.nor = new Float32Array(verts * 3); this.col = new Float32Array(verts * 3); const idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < NODES - 1; j++) for (let k = 0; k < SIDES; k++) {
      const a = (i * NODES + j) * SIDES + k, b = (i * NODES + j) * SIDES + (k + 1) % SIDES; idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setIndex(idx);
    this.tails = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, side: THREE.DoubleSide })); this.tails.frustumCulled = false; this.tails.castShadow = true; this.group.add(this.tails);
    for (let i = 0; i < n; i++) this.setColor(i, MILK);
  }
  setColor(i, hex) {
    const c = new THREE.Color(hex), w = new THREE.Color('#fff'), t = new THREE.Color(); this.heads[i].children[0].material.color.copy(c);
    for (let j = 0; j < NODES; j++) { for (let k = 0; k < SIDES; k++) t.copy(c).multiplyScalar(.76 + .24 * Math.min(1, j / 12)).lerp(w, .12 * j / NODES + .22 * RING[k][3] * Math.min(1, j / 10)).toArray(this.col, ((i * NODES + j) * SIDES + k) * 3); }
    this.geo.attributes.color.needsUpdate = true;
  }
  setGlow(i, k) { const m = this.heads[i].children[0].material; m.emissive.copy(m.color); m.emissiveIntensity = k; }
  reset(i, x) { this.state[i].nodes.fill(x); this.state[i].alive = true; this.heads[i].visible = true; }
  /** q: {s,x,vx,v,stun,boost}；h: 離地高度 */
  pose(i, world, q, dt, t, h = 1.15) {
    const st = this.state[i], f = this.f, head = this.heads[i];
    const speed = q.stun > 0 ? .35 : .45 + q.v / RULES.baseSpeed * .75;
    st.phase += dt * 15 * speed; const nodes = st.nodes, amp = q.boost > 0 ? .62 : .82;
    nodes[0] = q.x; const lag = 1 - Math.exp(-dt * (22 + q.v * .55));
    for (let j = 1; j < NODES; j++) nodes[j] += (nodes[j - 1] - nodes[j]) * lag;
    const wob = Math.sin(st.phase) * .10;
    world.place(q.s, q.x, h, V, f); world.normal(q.x, UPV, f);
    const yaw = -q.vx * .20 + wob; st.roll += (q.vx * .22 - st.roll) * Math.min(1, dt * 10);
    RT.crossVectors(f.t, UPV).normalize(); FW.copy(f.t).multiplyScalar(Math.cos(yaw)).addScaledVector(RT, -Math.sin(yaw)).normalize(); RT.crossVectors(FW, UPV).normalize(); UPV.crossVectors(RT, FW);
    // 撞擊時壓扁回彈
    const sq = q.stun > 0 ? Math.exp(-(1 - q.stun) * 5) * Math.cos((1 - q.stun) * 26) * .45 : 0, stretch = q.boost > 0 ? 1.16 : 1, S = st.scale ?? 1;
    M.makeBasis(TMP1.copy(RT).multiplyScalar((1 + sq) * S), TMP2.copy(UPV).multiplyScalar((1 + sq * .6) * S), TMP3.copy(FW).multiplyScalar(-(1 - sq) * stretch * S)).setPosition(V); head.matrix.copy(M); head.matrixWorldNeedsUpdate = true;
    // 尾巴：世界座標，貼著賽道彎
    const vis = st.alive ? S : 0; UP0.copy(UPV);
    for (let j = 0; j < NODES; j++) {
      const u = j / (NODES - 1), d = (START * (1 - sq) + u * TAIL) * stretch * S, k = stiff(j), w = Math.sin(st.phase - u * 9.5) * amp * (.10 + u * 1.05) * (1 - k), w2 = Math.cos(st.phase * .5 - u * 6) * .18 * u, c = PTS[j];
      world.place(q.s - d, nodes[j], h + w2, c, f); world.normal(nodes[j], NN, f); BB.crossVectors(f.t, NN); c.addScaledVector(BB, w * S); if (k > 0) c.lerp(TMP1.copy(V).addScaledVector(FW, -d), k);
    }
    writeTail(this.pos, this.nor, i * NODES * SIDES, PTS, NODES, RING, FW, UP0, vis, sq);
    if (!st.alive) head.visible = false;
    return V;
  }
  flush() { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true; }
}
const RING = tailRing(SIDES), v = () => new THREE.Vector3(), PTS = Array.from({ length: NODES }, v), UP0 = v();
const V = v(), UPV = v(), RT = v(), FW = v(), NN = v(), BB = v(), TMP1 = v(), TMP2 = v(), TMP3 = v(), M = new THREE.Matrix4();
