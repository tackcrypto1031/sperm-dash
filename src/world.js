// 賽道：中心線、管壁網格、皺褶、裝飾、終點腔室
import * as THREE from 'three';
import { RULES, rng } from './sim.js';
import { zoneIndex } from './tracks.js';

export const R = 9;               // 管道半徑
export const LANE = .62;          // 一條車道對應的管壁角度（弧度）
export const LAMP = 32, EXIT = 172, GUIDE = 7;   // 隧道燈間距；洞口到出口光點的距離
// 手機螢幕小、視野窄，同樣車速看起來比較慢。規則（秒數、名次、反應時間）完全不變，只把前後方向的距離放大，
// 讓地板和牆壁真的飛得更快。規則裡的距離 × PACE = 畫面裡的距離。
export const PACE = +new URLSearchParams(location.search).get('pace') || (matchMedia('(pointer:coarse)').matches ? 1.6 : 1), LEN = Math.round(RULES.length * PACE);
const DS = 2, BEFORE = 80, AFTER = 230;
const N = (LEN + BEFORE + AFTER) / DS + 2;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class World {
  constructor(track, assets, seed = 1) {
    this.track = track; this.rand = rng(seed ^ 0x5bd1e995); this.group = new THREE.Group(); this.disposables = []; this.uTime = { value: 0 }; this.uRush = { value: 0 }; this.rush = !!assets.rush;
    this.buildLine(); this.buildColors(); this.buildWall(assets); this.buildDecor(); this.buildLamps(); if (this.rush) this.buildGuides(); this.buildCave(assets);
  }
  buildLine() {
    // 彎道每場重新抽，地圖不會洩漏這是哪條路
    const rd = this.rand, j = v => v * (.8 + rd() * .45), sg = rd() < .5 ? -1 : 1, [ya, yw, yb, yv] = this.track.yaw.map(j), [, pa, pw, pb, pv] = this.track.pitch.map(j), p0 = this.track.pitch[0], h1 = rd() * 6.28, h2 = rd() * 6.28, h3 = rd() * 6.28, h4 = rd() * 6.28;
    this.P = new Float32Array(N * 3); this.Rt = new Float32Array(N * 3); this.Up = new Float32Array(N * 3); this.Tn = new Float32Array(N * 3);
    const p = new THREE.Vector3(), t = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < N; i++) {
      const s = i * DS - BEFORE, t0 = s / PACE, k = smooth(0, 160, s) * (1 - smooth(LEN - 130, LEN - 40, s));  // 起點終點拉直
      const yaw = k * sg * (ya * Math.sin(t0 / yw * 6.283 + h1) + yb * Math.sin(t0 / yv * 6.283 + h2));
      const pit = k * (p0 + pa * Math.sin(t0 / pw * 6.283 + h3) + pb * Math.sin(t0 / pv * 6.283 + h4));
      t.set(-Math.sin(yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(yaw) * Math.cos(pit));
      r.crossVectors(t, Y).normalize(); u.crossVectors(r, t);
      p.toArray(this.P, i * 3); r.toArray(this.Rt, i * 3); u.toArray(this.Up, i * 3); t.toArray(this.Tn, i * 3);
      p.addScaledVector(t, DS);
    }
  }
  /** 取得距離 s 處的中心點與座標軸 */
  frame(s, o) {
    const f = Math.min(N - 2, Math.max(0, (s + BEFORE) / DS)), i = Math.floor(f), k = f - i, a = i * 3, b = a + 3;
    const L = (A, v) => v.set(A[a] + (A[b] - A[a]) * k, A[a + 1] + (A[b + 1] - A[a + 1]) * k, A[a + 2] + (A[b + 2] - A[a + 2]) * k);
    L(this.P, o.p); L(this.Rt, o.r); L(this.Up, o.u); L(this.Tn, o.t); return o;
  }
  /** 賽道面上的位置：x=車道，h=離地高度；進洞後慢慢浮到中央，迎向出口 */
  place(s, x, h, out, f = F0) {
    this.frame(s, f); const th = x * LANE, e = smooth(LEN + 15, LEN + 120, s), r = (this.radius(s) - h) * (1 - e) + 3.1 * e;
    return out.copy(f.p).addScaledVector(f.r, Math.sin(th) * r).addScaledVector(f.u, -Math.cos(th) * r);
  }
  /** 內壁法線（指向管中心） */
  normal(x, out, f = F0) { const th = x * LANE; return out.copy(f.r).multiplyScalar(-Math.sin(th)).addScaledVector(f.u, Math.cos(th)); }

  fold(kind, s, a) {   // a：從地面正下方起算的角度
    switch (kind) {
      case 'long': return .85 * Math.pow(.5 + .5 * Math.cos(a * 9 + Math.sin(s * .05) * .9), 1.6);
      case 'rugae': return .75 * Math.pow(.5 + .5 * Math.sin(a * 6 + Math.sin(s * .11) * 1.4 + s * .13), 1.4) + .35 * Math.sin(s * .37 + Math.sin(a * 3) * 2);
      case 'ring': return 1.25 * Math.pow(Math.abs(Math.cos(s * .36 + Math.sin(a * 2 + s * .01) * .35)), 7);
      case 'haustra': return 2.1 * Math.pow(Math.abs(Math.cos(s * .105 + Math.sin(a * 2) * .3)), 9) + .7 * Math.pow(Math.max(0, Math.cos(a * 3)), 14) - .5;
      default: return .35 * Math.sin(a * 4 + s * .06) + .25 * Math.sin(s * .13 - a * 2);
    }
  }
  zoneMix(s) { // 目前分區與相鄰分區的混合比例
    const z = this.track.zones, p = Math.min(.9999, Math.max(0, s / LEN)), i = zoneIndex(this.track, p), w = 22 / LEN;
    if (i > 0 && p - z[i - 1].to < w) return [i - 1, i, .5 + .5 * (p - z[i - 1].to) / w];
    if (i < z.length - 1 && z[i].to - p < w) return [i, i + 1, .5 - .5 * (z[i].to - p) / w];
    return [i, i, 0];
  }
  buildColors() { this.wallC = this.track.zones.map(z => new THREE.Color(z.wall)); this.fogC = this.track.zones.map(z => new THREE.Color(z.fog)); }
  fogAt(s, out) { const [a, b, k] = this.zoneMix(s); return out.copy(this.fogC[a]).lerp(this.fogC[b], k).multiplyScalar(.13 * (1 - smooth(LEN - 110, LEN - 20, s))); }
  cave(s) { return smooth(LEN - 75, LEN - 14, s); }
  radius(s) { return R - 1.6 * smooth(LEN - 30, LEN, s) + .8 * smooth(LEN + 4, LEN + 40, s); }

  buildWall({ tissueC, tissueN }) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tissueC, normalMap: tissueN, normalScale: new THREE.Vector2(.36, .36), roughness: .34, metalness: 0, side: THREE.DoubleSide, dithering: true });
    mat.onBeforeCompile = (sh) => {      // 內壁蠕動
      sh.uniforms.uTime = this.uTime; sh.uniforms.uRush = this.uRush;
      sh.vertexShader = 'uniform float uTime; attribute vec3 aWall; varying vec2 vWall;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>\n transformed += normal * aWall.y * (0.5 + 0.5 * sin(aWall.x * 0.085 ${this.rush ? '+ uTime * 1.5' : '- uTime * 2.6'})) * 0.75;\n vWall = aWall.zx;`);
      // 車道虛線 + 邊緣透紅，讓內壁有肉感
      sh.fragmentShader = 'varying vec2 vWall;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float la = abs(min(vWall.x, 6.28319 - vWall.x) - ${(LANE / 2).toFixed(3)});
        float dash = (1.0 - smoothstep(0.012, 0.024, la)) * smoothstep(0.50, 0.54, fract(vWall.y / 11.0)) * step(0.0, vWall.y) * step(vWall.y, ${LEN - 70}.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.9), dash * ${this.rush ? '0.9' : '0.5'});
        ${this.rush ? `float ry = vWall.y / 5.5 + sin(vWall.x * 3.0) * 0.07, rib = smoothstep(0.45, 1.0, 0.5 + 0.5 * cos(ry * 6.28319)) * (1.0 - smoothstep(0.15, 0.5, fwidth(ry))) * step(vWall.y, ${LEN - 70}.0);
        diffuseColor.rgb *= 1.0 + (1.0 - dash) * (0.10 - 0.46 * rib);   // 手機：一圈圈肌肉紋，讓地板和牆壁往後飛得更明顯` : ''}`)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= vec3(1.0, 0.60, 0.50); material.specularColorBlended *= vec3(1.0, 0.60, 0.50);')
        .replace('#include <opaque_fragment>', `float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += diffuseColor.rgb * vec3(0.10, 0.02, 0.03) * rim;\n#include <opaque_fragment>`);
      // 手機的速度感：牆面沿前進方向做動態模糊（拉長貼圖取樣範圍，不多花取樣次數；障礙物不受影響）
      if (this.rush) sh.fragmentShader = `uniform float uRush;
        vec4 rushTex(sampler2D t, vec2 uv) { vec2 a = dFdx(uv), b = dFdy(uv); return textureGrad(t, uv, vec2(max(abs(a.x), abs(b.x)), 0.0), vec2(0.0, max(abs(a.y), abs(b.y)) + uRush)); }\n` + sh.fragmentShader
        .replace('#include <map_fragment>', 'diffuseColor *= rushTex(map, vMapUv);').replace('#include <normal_fragment_maps>', 'vec3 mapN = rushTex(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);');
    };
    this.disposables.push(mat); this.chunks = [];
    const SEG = 56, step = 1.6, per = 40, f = mkF(), c = new THREE.Color(), dark = new THREE.Color();
    const fold = (s, a) => {
      const [i, j, k] = this.zoneMix(s), z = this.track.zones;
      const v = this.fold(z[i].fold, s, a) * (1 - k) + (k ? this.fold(z[j].fold, s, a) * k : 0);
      const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));           // 離地面中線的角度
      const c = this.cave(s), rock = 1.5 * Math.abs(Math.sin(a * 5 + Math.sin(s * .23) * 2.1) * Math.sin(s * .31 + a * 2)) + .7 * Math.sin(s * .9 + a * 7) * Math.sin(a * 11 - s * .4);
      return (v * (1 - c) + rock * c) * (.10 + .90 * smooth(.85, 1.35, off));                       // 賽道面保持平整
    };
    for (let s0 = -BEFORE + 4; s0 < LEN + 200; s0 += step * per) {
      const rows = per + 1, n = rows * (SEG + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), aw = new Float32Array(n * 3), idx = [];
      const pt = (s, a, o) => { this.frame(s, f); const r = Math.max(.02, this.radius(s) - fold(s, a)); return o.copy(f.p).addScaledVector(f.r, Math.sin(a) * r).addScaledVector(f.u, -Math.cos(a) * r); };
      const p = new THREE.Vector3(), q1 = new THREE.Vector3(), q2 = new THREE.Vector3(), nn = new THREE.Vector3();
      let v = 0;
      for (let j = 0; j < rows; j++) for (let i = 0; i <= SEG; i++, v++) {
        const s = Math.min(LEN + 205, s0 + j * step), a = i / SEG * Math.PI * 2;
        pt(s, a, p); pt(s, a + .03, q1).sub(p); pt(s + .4, a, q2).sub(p); nn.crossVectors(q2, q1).normalize();
        p.toArray(pos, v * 3); nn.toArray(nor, v * 3);
        const [zi, zj, k] = this.zoneMix(s); c.copy(this.wallC[zi]).lerp(this.wallC[zj], k);
        const d = fold(s, a), lane = Math.atan2(Math.sin(a), Math.cos(a));
        dark.copy(this.fogC[zi]).lerp(this.fogC[zj], k); c.lerp(ROCK, this.cave(s) * .92); c.lerp(dark, .42 * (1 - smooth(-.2, .8, d)) * smooth(.9, 1.3, Math.abs(lane)));
        c.toArray(col, v * 3); uv[v * 2] = i / SEG * 5; uv[v * 2 + 1] = s / 12; aw[v * 3] = s; aw[v * 3 + 2] = a; aw[v * 3 + 1] = smooth(1.0, 1.7, Math.abs(lane)) * (1 - smooth(LEN - 90, LEN - 40, s));
        if (j < rows - 1 && i < SEG) { const b = v + SEG + 1; idx.push(v, v + 1, b, v + 1, b + 1, b); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aWall', new THREE.BufferAttribute(aw, 3)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.s = [s0, s0 + step * per]; this.group.add(m); this.chunks.push(m); this.disposables.push(g);
    }
  }
  buildDecor() { // 牙齒 / 纖毛 / 絨毛：只長在賽道面以外的管壁
    const r = rng(11), m4 = new THREE.Matrix4(), f = mkF(), p = new THREE.Vector3(), n = new THREE.Vector3(), sc = new THREE.Vector3(), qt = new THREE.Quaternion(), e = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    let prev = 0;
    for (const z of this.track.zones) {
      const a = prev * LEN, b = Math.min(z.to * LEN, LEN - 110); prev = z.to; if (!z.decor) continue;
      const tooth = z.decor === 'teeth', count = tooth ? Math.floor((b - a) / 5) * 2 : Math.floor((b - a) * (z.decor === 'villi' ? 4.2 : 2.6));
      const geo = tooth ? new THREE.CapsuleGeometry(1.0, 1.4, 5, 12) : z.decor === 'villi' ? new THREE.CapsuleGeometry(.30, 1.1, 5, 9, 3).translate(0, .55, 0) : new THREE.ConeGeometry(.13, 3.0, 6, 4).translate(0, 1.2, 0);
      const mat = new THREE.MeshStandardMaterial({ color: tooth ? '#fff6e2' : z.decor === 'villi' ? '#c8604e' : '#d99a80', roughness: .34 });
      if (!tooth) mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = this.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float w = position.y * position.y * 0.10; transformed.z += w * sin(uTime * 5.0 + instanceMatrix[3].z * 0.35 + instanceMatrix[3].x * 0.2); transformed.x += w * 0.6 * cos(uTime * 3.7 + instanceMatrix[3].z * 0.5);'); };
      // 分段成多個 InstancedMesh，讓看不到的段落可以隱藏
      const groups = Math.ceil((b - a) / 80);
      for (let g = 0; g < groups; g++) {
        const per = Math.floor(count / groups), im = new THREE.InstancedMesh(geo, mat, per), s0 = a + g * (b - a) / groups, len = (b - a) / groups;
        for (let i = 0; i < per; i++) {
          const side = i % 2 ? 1 : -1, s = tooth ? s0 + (Math.floor(i / 2) + .5) * len / (per / 2) : s0 + r() * len;
          const an = tooth ? side * 1.30 : side * (1.25 + r() * 1.85);
          this.frame(s, f); p.copy(f.p).addScaledVector(f.r, Math.sin(an) * (R - .1)).addScaledVector(f.u, -Math.cos(an) * (R - .1));
          n.copy(f.r).multiplyScalar(-Math.sin(an)).addScaledVector(f.u, Math.cos(an)); qt.setFromUnitVectors(UP, n); e.setFromAxisAngle(UP, r() * 6.28); qt.multiply(e);
          const k = tooth ? 1.15 + .3 * r() : .7 + r() * .8; sc.set(k, k, k); im.setMatrixAt(i, m4.compose(p, qt, sc));
          im.setColorAt(i, col.setHSL(0, 0, .82 + r() * .18));
        }
        im.computeBoundingSphere(); im.frustumCulled = true; im.userData.s = [s0, s0 + len]; this.group.add(im); this.chunks.push(im);
      }
      this.disposables.push(geo, mat);
    }
  }
  buildLamps() { // 天花板上的鈉燈色發光囊泡，像隧道裡的照明
    this.lamps = []; for (let s = 24; s < LEN - 90; s += LAMP) this.lamps.push(s);
    const f = mkF(), m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), geo = new THREE.CapsuleGeometry(.34, 2.3, 6, 14), n = this.lamps.length;
    this.lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcf8a').multiplyScalar(2.2), fog: true }); const im = new THREE.InstancedMesh(geo, this.lampMat, n), gp = new Float32Array(n * 3);
    this.lampPos = this.lamps.map((s, i) => { this.frame(s, f); p.copy(f.p).addScaledVector(f.u, R - 1.15); q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.t); im.setMatrixAt(i, m4.compose(p, q, ONE)); p.toArray(gp, i * 3); return p.clone().addScaledVector(f.u, -.9); });
    im.frustumCulled = false; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    this.glowMat = new THREE.PointsMaterial({ map: GLOW, color: '#ff9d3f', size: 15, fog: false, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false }); const glow = new THREE.Points(g, this.glowMat); glow.frustumCulled = false;
    this.group.add(im, glow); this.disposables.push(geo, this.lampMat, g, this.glowMat, im);
  }
  /** 手機用：兩側牆腳的導引燈，一顆顆往後飛，是最直接的速度線索。都在障礙物範圍外 */
  buildGuides() {
    const f = mkF(), m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = []; for (let s = 6; s < LEN - 90; s += GUIDE) S.push(s);
    const geo = new THREE.CapsuleGeometry(.10, 1.5, 2, 6), n = S.length * 2, gp = new Float32Array(n * 3), im = new THREE.InstancedMesh(geo, this.guideMat = new THREE.MeshBasicMaterial({ color: '#ffb45e' }), n);
    S.forEach((s, i) => { this.frame(s, f); q.setFromUnitVectors(Y, f.t); for (const k of [0, 1]) { const an = k ? 1.08 : -1.08, j = i * 2 + k; p.copy(f.p).addScaledVector(f.r, Math.sin(an) * (R - .75)).addScaledVector(f.u, -Math.cos(an) * (R - .75)); im.setMatrixAt(j, m4.compose(p, q, ONE)); p.toArray(gp, j * 3); } });
    im.frustumCulled = false; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gp, 3)); this.guideGlow = new THREE.PointsMaterial({ map: GLOW, color: '#ff9a3c', size: 3.4, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.Points(g, this.guideGlow); glow.frustumCulled = false; this.group.add(im, glow); this.disposables.push(geo, this.guideMat, g, this.guideGlow, im);
  }
  /** 燈光亮度與車速，每格更新 */
  setRush(power, v) { this.uRush.value = v * .0016; if (this.guideMat) { this.guideMat.color.set('#ffb45e').multiplyScalar(1.7 * power); this.guideGlow.opacity = .5 * power; } }
  buildCave({ parts }) { // 山洞：洞口一圈岩石 + 洞內鐘乳石 + 遠處出口的光
    const r = rng(5), src = parts.rock.children.find(c => c.isMesh) ?? parts.rock, f = mkF(), m4 = (src.updateMatrix(), new THREE.Matrix4()), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), MOUTH = 58, IN = 150, im = new THREE.InstancedMesh(src.geometry, src.material, MOUTH + IN);
    for (let i = 0; i < MOUTH + IN; i++) {
      const mouth = i < MOUTH, an = mouth ? (.92 + (i % 29) / 28 * 2.22) * (i < 29 ? 1 : -1) : (r() < .5 ? 1 : -1) * (1.05 + r() * 2.1), s = mouth ? LEN - 7 + r() * 8 : LEN - 50 + r() * 190, k = mouth ? 1.9 + r() * 1.5 : .8 + r() * 1.6;
      this.frame(s, f); const rad = this.radius(s) - (mouth ? .4 : -.2); p.copy(f.p).addScaledVector(f.r, Math.sin(an) * rad).addScaledVector(f.u, -Math.cos(an) * rad); n.copy(f.r).multiplyScalar(-Math.sin(an)).addScaledVector(f.u, Math.cos(an));
      q.setFromUnitVectors(UP, n).multiply(q2.setFromAxisAngle(UP, r() * 6.28)); sc.set(k, k * (mouth ? 1 + r() * .5 : 1 + r() * 1.5), k); im.setMatrixAt(i, m4.compose(p, q, sc).multiply(src.matrix));   // 壓縮過的幾何要乘回原本的縮放
    }
    im.computeBoundingSphere(); im.userData.s = [LEN - 60, LEN + 150]; im.castShadow = false; im.receiveShadow = true; this.group.add(im); this.chunks.push(im);
    this.exitMat = new THREE.MeshBasicMaterial({ color: '#fff', fog: false, transparent: true, opacity: 0 }); this.exitGlow = new THREE.SpriteMaterial({ map: GLOW, color: '#fff4e2', fog: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const g = new THREE.CircleGeometry(1, 48); this.exit = new THREE.Group(); const d = new THREE.Mesh(g, this.exitMat), h = new THREE.Sprite(this.exitGlow); h.scale.setScalar(7); this.exit.add(d, h); this.frame(LEN + EXIT, f); this.exit.position.copy(f.p); this.exit.lookAt(f.p.clone().sub(f.t)); this.exit.visible = false; this.group.add(this.exit); this.disposables.push(g, this.exitMat, this.exitGlow, im);
  }
  setExit(o, scale) { this.exit.visible = o > 0; this.exitMat.opacity = o; this.exitGlow.opacity = o * .9; this.exit.scale.setScalar(scale); }
  /** 俯視的彎道線，給小地圖用；左右誇張一點才看得出彎 */
  outline(n = 120) {
    const o = [], yaw = s => { const k = Math.round((s + BEFORE) / DS) * 3; return Math.atan2(-this.Tn[k], -this.Tn[k + 2]); }; let x = 0, z = 0;
    for (let i = 0; i <= n; i++) { o.push([x, z]); const s = i / n * LEN; let y = 0; for (let j = -4; j <= 4; j++) y += yaw(Math.min(LEN, Math.max(0, s + j * 14 * PACE))) / 9; y = Math.max(-1.45, Math.min(1.45, y * 1.75)); x -= Math.sin(y); z -= Math.cos(y); }
    return o;
  }
  update(t, camS, view) {
    this.uTime.value = t;
    for (const c of this.chunks) c.visible = c.userData.s[1] > camS - 12 && c.userData.s[0] < camS + view;
  }
  dispose() { this.disposables.forEach(d => d.dispose()); this.chunks.forEach(c => c.isInstancedMesh && c.dispose()); this.group.removeFromParent(); }
}
export const mkF = () => ({ p: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3(), t: new THREE.Vector3() });
const F0 = mkF(), ONE = new THREE.Vector3(1, 1, 1), ROCK = new THREE.Color('#4a3836');
export const GLOW = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
