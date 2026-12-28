import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Race, RULES, STEP, obstacleX, draw } from './sim.js';
import { TRACKS } from './tracks.js';
import { World, mkF, EXIT, LAMP, LEN, PACE } from './world.js';
import { Swimmers, MILK } from './swimmers.js';
import { Stage } from './stage.js';
import { Effects } from './effects.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { HUD, $ } from './hud.js';
import { CARD, showCard, setupShare } from './card.js';
import './style.css';

const COLORS = [['#1f7bff', '海水藍'], ['#00c2d1', '薄荷青'], ['#22c55e', '草地綠'], ['#ffd400', '檸檬黃'], ['#ff8a00', '橘子橙'], ['#ff1f3d', '番茄紅'], ['#9b4dff', '葡萄紫'], ['#23233b', '暗夜黑']];
const q = new URLSearchParams(location.search), sm = THREE.MathUtils.smoothstep; // 規則裡的 s × PACE = 畫面裡的距離（見 world.js）
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 無痕模式 */ } } };

const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: !coarse || devicePixelRatio < 2, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio, coarse ? 1.5 : 1.75); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = !coarse; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#100408', PACE > 1 ? 34 : 20, PACE > 1 ? 215 : 190); scene.background = new THREE.Color('#100408');
const camera = new THREE.PerspectiveCamera(66, 1, .3, 300); scene.add(camera);
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); }
// ---------- 燈光：微弱環境光 + 頭燈 + 隧道燈（只點亮最近的三盞） ----------
const hemi = new THREE.HemisphereLight('#ffd9cf', '#3a0d18', 1); scene.add(hemi);
const head = new THREE.SpotLight('#fff0d8', 1, 170, .50, .8, 1.15); head.castShadow = !coarse; head.shadow.mapSize.set(1024, 1024); head.shadow.camera.near = 2; head.shadow.camera.far = 90; head.shadow.bias = -.002; head.shadow.normalBias = .04; scene.add(head, head.target);
const fill = new THREE.PointLight('#ffe3d2', 1, 34, 1.4), back = new THREE.PointLight('#fff6ea', 0, 150, 1.1); scene.add(fill, back);
const sodium = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ff9a45', 0, 62, 1.25); scene.add(l); return l; });
let power = 1; // 0 = 全黑

let assets, world, swimmers, stage, fx, race, pickd, color = store.get('color', COLORS[0][0]); if (!/^#[0-9a-f]{6}$/i.test(color)) color = COLORS[0][0];
let state = 'loading', T = 0, clock = 0, acc = 0, countN = 0, shake = 0, menuS = 300, hitStop = 0, seen = 0, once = {};
const pool = {}, live = new Map();
const audio = new Audio(), hud = new HUD();
const input = new Input({ onBoost: () => { if (state === 'race') race.player.wantBoost = true; }, onPause: togglePause, onMute: toggleMute });

// ---------- 載入 ----------
const manager = new THREE.LoadingManager(); manager.onProgress = (_, a, b) => { $('#loading i').style.width = a / b * 100 + '%'; };
/** 黏液、氣泡：正面透、邊緣濃，像真的薄膜 */
const film = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float fr = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 1.7); diffuseColor.a = mix(0.26, 0.95, fr); outgoingLight *= 1.0 + fr * 0.8;\n#include <opaque_fragment>'); };
async function load() {
  const tl = new THREE.TextureLoader(manager);
  const [gltf, tc, tn] = await Promise.all([new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync('./assets/models.glb'), tl.loadAsync('./assets/tissue_c.webp'), tl.loadAsync('./assets/tissue_n.webp'), document.fonts.load('900 20px GoRound', '蟲').catch(() => { })]);
  tc.colorSpace = THREE.SRGBColorSpace; for (const t of [tc, tn]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = coarse ? 4 : 8; }
  const parts = {}, wet = new Map();
  for (const o of [...gltf.scene.children]) parts[o.name] = o;
  gltf.scene.traverse(o => { if (!o.isMesh) return; let m = o.material; o.receiveShadow = true; o.castShadow = m.name !== 'Clear';
    if (m.name === 'Clear') { m.depthWrite = false; m.transparent = true; m.roughness = .05; m.onBeforeCompile = film; }
    else if (!coarse && /^Baked_(ob_|sperm)/.test(m.name)) { if (!wet.has(m)) { const p = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(p, m); p.defines = { STANDARD: '', PHYSICAL: '' }; p.clearcoat = .55; p.clearcoatRoughness = .18; wet.set(m, p); } o.material = wet.get(m); } }); // 桌機多一層濕潤反光
  assets = { parts, tissueC: tc, tissueN: tn, rush: coarse }; // rush：手機畫面小，另外加速度感
  swimmers = new Swimmers(parts, RULES.racers); scene.add(swimmers.group); fx = new Effects(coarse ? 450 : 700, coarse); scene.add(fx.group); if (!calm) camera.add(fx.streaks); stage = new Stage(assets, scene.environment, RULES.racers, coarse);
  newWorld('uterus', 3); setupMenu(); resize(); renderer.compile(stage.eggScene, camera); renderer.compile(stage.wcScene, camera); go('menu'); renderer.setAnimationLoop(frame);
}
function newWorld(id, seed) { world?.dispose(); clearObstacles(); world = new World(TRACKS[id], assets, seed); scene.add(world.group); }
function setColor(c) { color = c; store.set('color', c); swimmers.setColor(0, c); document.documentElement.style.setProperty('--me', c); document.querySelectorAll('#swatches [role=radio]').forEach(b => b.setAttribute('aria-checked', b.dataset.c === c)); const own = $('#swatches label'), custom = !COLORS.some(([k]) => k === c); own.classList.toggle('on', custom); if (custom) own.style.setProperty('--c', c); }
function setupMenu() {
  $('#swatches').innerHTML = COLORS.map(([c, n]) => `<button role="radio" data-c="${c}" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join('') + `<label title="自訂顏色"><input type="color" value="${color}" aria-label="自訂顏色"><span>自訂</span></label>`;
  $('#swatches').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { audio.unlock(); audio.click(); setColor(b.dataset.c); } }); $('#swatches input').addEventListener('input', e => setColor(e.target.value));
  const on = (id, f) => $(id).addEventListener('click', () => { audio.unlock(); audio.click(); f(); }), home = () => { newWorld('uterus', 3); go('menu'); };
  on('#start', startRace); on('#again', startRace); on('#change', home); on('#resume', togglePause); on('#restart', startRace); on('#quit', home); on('#pause', togglePause); on('#skip', finish);
  $('.mute').addEventListener('click', () => { audio.unlock(); toggleMute(); }); paintMute(); setColor(color); setupShare();
}
function toggleMute() { audio.setMuted(!audio.muted); paintMute(); }
function paintMute() { $('.mute').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-5v16l-5-5H4z"/>${audio.muted ? '<path class="ln" d="m16 9 5 6m0-6-5 6"/>' : '<path class="ln" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>'}</svg>`; }
const white = o => { $('#white').style.opacity = o; };

function go(s) {
  state = s; T = 0; once = {}; document.body.dataset.screen = s; input.enabled = s === 'count' || s === 'race'; if (!input.enabled) input.clear(); $('#skip').className = seen > 0 && (s === 'cave' || s === 'stage') ? 'on' : '';
  if (s === 'menu') { audio.stopMusic(); race = null; white(0); menuS = 300; $('#big').className = ''; swimmers.pos.fill(0); swimmers.state.forEach((st, i) => { st.alive = i === 0; st.scale = 1; st.nodes.fill(0); swimmers.heads[i].visible = i === 0; }); swimmers.setGlow(0, 0); }
}
const at = (k, t, f) => { if (T >= t && !once[k]) { once[k] = 1; f(); } };
function togglePause() { if (state === 'race') { go('paused'); audio.stopMusic(); } else if (state === 'paused') { go('race'); audio.startMusic(); audio.rate = musicRate(); } }
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'race') togglePause(); });
const musicRate = () => race && race.player.s > RULES.length * .8 ? 1.16 : 1;

// ---------- 比賽 ----------
function startRace() {
  audio.stopMusic(); white(0); const seed = +(q.get('seed') ?? 0) || (Math.random() * 1e9 | 0); pickd = draw(); if (TRACKS[q.get('track')]) pickd.id = q.get('track'); if (/^(egg|toilet)$/.test(q.get('end') ?? '')) pickd.ending = q.get('end');
  newWorld(pickd.id, seed); race = new Race(TRACKS[pickd.id], { seed, playerAI: q.has('auto') ? { miss: +q.get('auto') || 0, delay: .3, look: 44 } : null });
  race.racers.forEach((r, i) => { swimmers.reset(i, r.x); swimmers.state[i].scale = 1; swimmers.setGlow(i, 0); }); hud.begin(world.outline(), color); hud.update(race, 1); acc = 0; countN = 4; cam.snap = true; fx.life.fill(0); go('count');
  $('#tip').textContent = document.body.dataset.input === 'touch' ? '按住左右兩側閃避，閃電亮了就按' : '← → 閃避，閃電亮了按空白鍵'; $('#tip').className = 'show';
}
function events() {
  for (const e of race.drain()) {
    const me = e.id === 0;
    if (e.type === 'crash') { const o = e.obstacle; world.place(o.s * PACE, obstacleX(o, race.time), 2, A); if (Math.abs(o.s - race.player.s) < 90) fx.burst(A, SPLAT[o.type] ?? ['#fff'], me ? 34 : 10, me ? 15 : 9, .6); if (me) { audio.crash(); hud.crash(o.type); shake = calm ? 0 : 1; hitStop = .05; navigator.vibrate?.([60, 40, 90]); } }
    else if (e.type === 'boost') { if (me) { audio.boost(); navigator.vibrate?.(30); } } else if (e.type === 'ready' && me) { audio.ready(); navigator.vibrate?.(15); }
    else if (e.type === 'finish' && me) { audio.stopMusic(); $('#toast').className = ''; go('cave'); }
  }
}
const SPLAT = { meat: ['#6e1f18', '#d9b79c'], bokchoy: ['#1f5a22', '#dfe9c8'], corn: ['#e59a12', '#f3e6bd'], boba: ['#2a100a', '#4d2414'], pill: ['#b3122a', '#f3ead6'], fishbone: ['#e8dcbf'], acid: ['#c8d62a', '#7f9c0a'], mucus: ['#e3ead6', '#b7cfae'], wbc: ['#cbbfd6', '#efe6ec'], iud: ['#b5602f', '#eef1f2'], cilia: ['#c0565a', '#f0cfae'], poop: ['#3a1f0c', '#1a0d05'], enoki: ['#f4ecd8', '#c9a468'], gas: ['#a9a14a', '#6f6a24'], probiotic: ['#4f9a8f', '#8a6bb0', '#c98a4b'] };

// ---------- 結尾：山洞 → 全黑 → 遠處光點 → 全白 → 卵子或馬桶 ----------
const BLACK = 1.5, DOT = 2.3, WHITE = 6.1;
function runCave(dt) {
  const p = race.player; p.boost = 0; p.stun = 0; p.v = 30; p.vx = 0; p.x *= 1 - Math.min(1, dt * 1.6); const u = Math.min(.965, T / WHITE); p.s = (LEN + EXIT * (u + (PACE - 1) * u * (1 - u) ** 2)) / PACE;
  power = 1 - sm(T, .15, BLACK); const o = sm(T, DOT, DOT + .9), g = sm(T, DOT, WHITE); world.setExit(o, .28 + 9 * g ** 2.4); back.position.copy(world.exit.position); back.intensity = 900 * g ** 1.6; white(sm(T, WHITE - 1.15, WHITE - .1));
  at('h1', .9, () => audio.heart()); at('h2', 1.9, () => audio.heart()); at('rise', DOT, () => audio.rise(WHITE - DOT)); at('h3', 2.9, () => audio.heart());
  if (T >= WHITE) { back.intensity = 0; go('stage'); swimmers.pos.fill(0); stage.start({ kind: pickd.ending, win: race.winner === p, color, winnerColor: MILK }); }
}
const cues = { pop: me => { audio.pop(0, me ? .6 : .2); if (me) navigator.vibrate?.(200); }, win: () => { audio.win(); hud.big('受精成功', 'gold', 1.6); }, bump: () => audio.bump(), lose: () => { hud.big('消滅', 'red', 1.5); audio.lose(); }, text: s => hud.big(s, 'two', 2.6), splash: b => audio.splash(b), flush: () => { audio.flush(); navigator.vibrate?.([80, 60, 200]); } };
function finish() { if (state !== 'cave' && state !== 'stage') return; const p = race.player; showCard(portrait(), { rank: p.rank, time: p.done, hits: p.hits, boosts: p.boosts, ending: pickd.ending }); back.intensity = 0; white(0); seen++; hud.results(race, TRACKS[pickd.id], pickd.ending); $('#big').className = ''; go('result'); }

/** 重播結局到最好看的一刻，拍一張直式照片當結算卡底圖，再把結局演完 */
const SNAP = { win: [2.35, .80, .09], late: [2.75, .82, .10], toilet: [2.9, .74, .11] };
function portrait(o) {
  const { w, h } = CARD, win = race.winner === race.player, c = document.createElement('canvas'), [at, zoom, dy] = o ?? SNAP[pickd.ending === 'toilet' ? 'toilet' : win ? 'win' : 'late']; c.width = w; c.height = h;
  stage.start({ kind: pickd.ending, win, color, winnerColor: MILK }); renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.setViewOffset(w, h, w * (1 - zoom) / 2, h * ((1 - zoom) / 2 + dy), w * zoom, h * zoom);
  while (stage.T < at) stage.update(1 / 30, camera, MUTE); stage.fx.mat.uniforms.h.value = h / zoom; renderer.render(stage.scene, camera); c.getContext('2d').drawImage(renderer.domElement, 0, 0);
  while (!stage.update(1 / 30, camera, MUTE)); camera.clearViewOffset(); resize(); renderer.render(stage.scene, camera); return c;
}

// ---------- 障礙物 ----------
function clearObstacles() { for (const [, m] of live) { m.removeFromParent(); (pool[m.userData.type] ??= []).push(m); } live.clear(); }
function makeObstacle(type) { const g = new THREE.Group(); for (const [n, p] of Object.entries(assets.parts)) if (n === 'ob_' + type || n.startsWith('ob_' + type + '__')) g.add(p.clone()); g.userData = { type, grow: 1 }; g.matrixAutoUpdate = false; return g; }
function drawObstacles(t, camS) {
  for (const o of race.obstacles) {
    const os = o.s * PACE, vis = os > camS - 4 && os < camS + (PACE > 1 ? 208 : 185); let m = live.get(o.id);
    if (!vis) { if (m) { m.removeFromParent(); pool[o.type].push(m); live.delete(o.id); } continue; }
    if (!m) { pool[o.type] ??= []; m = pool[o.type].pop() ?? makeObstacle(o.type); m.userData.grow = 1; scene.add(m); live.set(o.id, m); }
    const far = 1 + (PACE - 1) * .7 * sm(os - race.player.s * PACE, 12, 46); // 距離拉長後遠處會變小，補回來才一樣早看得清；靠近時回到真正大小
    const x = obstacleX(o, t); shadow(os, x, 3.1 * m.userData.grow * far, 2.3); world.place(os, x, -.12, A, F); world.normal(x, B, F);
    const down = o.down > 0, g = m.userData.grow += ((down ? 0 : 1) - m.userData.grow) * (down ? .5 : .16), roll = o.sway ? Math.cos(t * o.rate + o.phase) * -.16 : 0, bob = 1 + Math.sin(t * 2.2 + o.spin) * .02, z = Math.max(.001, g) * 1.12 * far;
    C.crossVectors(F.t, B); Q.makeBasis(C, B, D.copy(F.t).negate()); E.makeRotationZ(roll); E2.makeRotationY(Math.sin(o.spin) * .45 + (o.type === 'boba' ? -x * 1.6 : 0)); m.matrix.copy(Q).multiply(E).multiply(E2).scale(S.set(z * (2 - bob), z * bob, z)).setPosition(A); m.matrixWorldNeedsUpdate = true;
  }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Matrix4(), E = new THREE.Matrix4(), E2 = new THREE.Matrix4(), F = mkF();
// 接地陰影（一次畫完）
const shTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.7)'); g.addColorStop(.5, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shTex, color: '#0a0104', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 48); shadows.frustumCulled = false; shadows.renderOrder = 1; scene.add(shadows); let shN = 0;
const sF = mkF(), sP = new THREE.Vector3(), sU = new THREE.Vector3(), sR = new THREE.Vector3(), sB = new THREE.Vector3(), sM = new THREE.Matrix4();
function shadow(s, x, w, l) { if (w < .05 || shN >= 48 || s > LEN) return; world.place(s, x, .16, sP, sF); world.normal(x, sU, sF); sR.crossVectors(sF.t, sU); sB.copy(sF.t).negate(); sM.makeBasis(sR, sU, sB).scale(S.set(w, 1, l * w / 2.4)).setPosition(sP); shadows.setMatrixAt(shN++, sM); }
function flushShadows() { shadows.count = shN; shadows.instanceMatrix.needsUpdate = true; shN = 0; }

// ---------- 鏡頭 ----------
const cam = { x: 0, s: 0, back: 11, fov: 66, lean: 0, snap: true }, look = new THREE.Vector3(), eye = new THREE.Vector3(), upv = new THREE.Vector3();
function raceCamera(dt) {
  const p = race.player, ps = p.s * PACE, tall = innerWidth < innerHeight, k = cam.snap ? 1 : 1 - Math.exp(-dt * 7), k5 = cam.snap ? 1 : 1 - Math.exp(-dt * 5), bo = p.boost > 0 && !calm, intro = state === 'count' ? Math.max(0, 1 - T / 1.6) ** 2 : 0, cave = state === 'cave' ? sm(T, .2, 3) : 0;
  cam.x += (p.x - cam.x) * k; cam.back += ((tall ? 10.4 : 11) + (bo ? 2.2 : 0) + intro * 26 + cave * 5 - cam.back) * k5; cam.fov += ((tall ? 84 : 64) + (bo ? (tall ? 18 : 13) : 0) - cave * 10 - cam.fov) * k5;
  cam.s = cam.snap ? ps : cam.s + (ps - cam.s) * (1 - Math.exp(-dt * 16 * PACE)); cam.snap = false; const h = (tall ? 4.9 : 6) - cave * 2.2;
  world.place(cam.s - cam.back, cam.x * .62, h, eye, F); world.normal(cam.x * .35, upv, F); world.place(cam.s + 13, cam.x * .72, tall ? 2.4 : coarse ? .1 : 2.6, look); if (cave) look.lerp(world.exit.position, cave);
  if (shake > 0) { shake = Math.max(0, shake - dt * 1.9); const a = shake * shake * .75; eye.x += Math.sin(clock * 71) * a; eye.y += Math.sin(clock * 93) * a; }
  if (coarse && !calm && state === 'race') { // 手機：車身般的細微震動，轉彎時微微傾斜
    const go = Math.min(1.5, p.v / RULES.baseSpeed), a = (bo ? .055 : .02) * go; eye.addScaledVector(upv, Math.sin(clock * 47) * a + Math.sin(clock * 31.7) * a * .6).addScaledVector(F.r, Math.sin(clock * 39.1) * a * .6); cam.lean += (p.vx * .024 - cam.lean) * Math.min(1, dt * 6); upv.addScaledVector(F.r, cam.lean);
  }
  camera.up.lerp(upv, .2).normalize(); camera.position.copy(eye); camera.lookAt(look); if (Math.abs(camera.fov - cam.fov) > .01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  return cam.s - cam.back;
}
function menuCamera(dt) {
  menuS += dt * 15; if (menuS > LEN - 400) menuS = 300; const tall = innerWidth / innerHeight < 1;
  swimmers.pose(0, world, { s: menuS, x: Math.sin(clock * .7) * .28, vx: Math.cos(clock * .7) * .5, v: 24, stun: 0, boost: 0 }, dt, clock);
  world.frame(menuS + (tall ? 4.5 : 4), F); const an = .75 + Math.sin(clock * .25) * .1; eye.copy(F.p).addScaledVector(F.r, Math.sin(an) * 6.6).addScaledVector(F.u, -2.2); world.place(menuS - 4.2, 0, 1.4, look);
  camera.up.copy(F.u); camera.position.copy(eye); camera.lookAt(look); camera.fov = tall ? 72 : 52;
  const w = innerWidth, h = innerHeight; if (tall) camera.setViewOffset(w, h, 0, h * .27, w, h); else camera.setViewOffset(w, h, -w * .17, 0, w, h); return menuS - 30; // 主角移到面板以外的空位
}
/** 頭燈打向前方；隧道燈一盞盞掠過 */
function lights(camS, focus, menu) {
  hemi.intensity = .34 * power; scene.environmentIntensity = .10 * power + .02; fill.intensity = (menu ? 95 : 46) * power; head.intensity = (menu ? 60 : 210) * power;
  world.place(menu ? focus + 8 : focus - 7, menu ? 1 : cam.x * .5, menu ? 6 : 7.5, head.position); world.place(menu ? focus - 10 : focus + 30, menu ? 0 : cam.x * .4, .5, head.target.position); if (menu) fill.position.copy(camera.position); else world.place(focus - 3, cam.x, 6.5, fill.position);
  const L = world.lamps, first = Math.max(0, Math.ceil((focus - 26 - 24) / LAMP)); sodium.forEach((l, i) => { const n = first + i; if (n < L.length) { l.position.copy(world.lampPos[n]); l.intensity = 150 * power * (1 - sm(L[n], focus + 82, focus + 105)) * sm(L[n], focus - 26, focus - 12); } else l.intensity = 0; }); world.lampMat.opacity = power; world.glowMat.opacity = .55 * power; world.lampMat.color.set('#ffcf8a').multiplyScalar(2.2 * power);
}

// ---------- 主迴圈 ----------
const timer = new THREE.Timer(); timer.connect(document); let slow = 0, frames = 0;
function frame() {
  timer.update(); const raw = Math.max(timer.getDelta(), 0), dt = Math.min(raw, .05); clock += dt;
  if (state !== 'paused') tick(dt); render();
  frames++; if (raw > .024 && raw < .2) slow++; if (frames >= 90) { if (slow > 55 && ratio > .8 && !document.hidden) { ratio = Math.max(.8, ratio * .82); resize(); } frames = slow = 0; } // 自動降解析度，讓較慢的手機維持順暢
}
const onStage = () => state === 'stage' || state === 'result';
function render() { renderer.render(onStage() ? stage.scene : scene, camera); }
function tick(dt) {
  T += dt; let camS;
  if (hud.bigT > 0 && state !== 'race' && (hud.bigT -= dt) <= 0) $('#big').className = '';
  if (state !== 'menu' && camera.view?.enabled) camera.clearViewOffset();
  if (onStage()) { if (state === 'stage') white(1 - sm(T, .1, 1.3)); if (stage.update(dt, camera, state === 'stage' ? cues : MUTE) && state === 'stage') finish(); return; }
  if (state === 'menu') { power = 1; camS = menuCamera(dt); }
  else {
    if (state === 'count') { // 熄燈起跑：燈管閃兩下才亮
      power = T < .25 ? 0 : T < .33 ? .7 : T < .45 ? .1 : T < .52 ? .9 : T < .6 ? .3 : 1; at('hum', .25, () => audio.hum());
      const n = 3 - Math.floor((T - .9) / .8); if (T > .9 && n < countN) { countN = n; if (n > 0) { hud.big(String(n), 'num', .75); audio.count(false); } else { hud.big('游！', 'gold', .8); audio.count(true); go('race'); audio.startMusic(); } }
    }
    if (state === 'race') {
      power = 1; if (race.time > 3) $('#tip').className = '';
      if (hitStop > 0) hitStop -= dt; else { const p = race.player; if (!p.ai) p.steer = input.steer(); const before = p.rank; acc += dt; while (acc >= STEP && !race.over) { race.step(STEP); acc -= STEP; } events(); if (p.rank < before) audio.pass(); else if (p.rank > before && p.stun <= 0) audio.lost(); audio.rate = musicRate(); }
      hud.update(race, dt);
    }
    if (state === 'cave') { runCave(dt); if (state !== 'cave') return; }
    camS = raceCamera(dt); const since = state === 'cave' ? T : 0;
    race.racers.forEach((r, i) => {
      const v = { ...r, s: r.s * PACE }; if (state === 'count') { v.v = 8; v.vx = v.stun = v.boost = 0; } const st = swimmers.state[i];
      if (i) { const s = r.done ? LEN + (race.time + since - r.done) * 30 * PACE : v.s; if (r.done) { v.s = Math.min(s, LEN + 90); v.v = 30; } st.scale = sm(s, camS + 6, camS + 9) * (1 - sm(s, LEN + 40, LEN + 80)) * (state === 'cave' ? 1 - sm(T, .5, BLACK) : 1); }
      swimmers.pose(i, world, v, dt, clock); shadow(v.s, r.x, 1.5 * st.scale, 2); swimmers.setGlow(i, power * (r.boost > 0 ? .5 : i === 0 && r.charge >= RULES.chargeTime ? .2 + .2 * Math.sin(clock * 14) : i === 0 ? .07 : 0));
      if (r.boost > 0 && Math.abs(r.s - race.player.s) < 80 && state === 'race' && Math.random() < dt * 45) { world.place(v.s - 2 - Math.random() * 7, st.nodes[12], 1.2, A); D.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(5); CC.set(i ? MILK : color); fx.spawn(A, D, CC, .3, .45); }
    });
    drawObstacles(race.time, camS);
  }
  flushShadows(); swimmers.flush();
  if (Math.random() < dt * 22 * power) { world.place(camS + 45 + Math.random() * 60, (Math.random() - .5) * 7, Math.random() * 8, A); D.set(Math.random() - .5, Math.random() - .5, Math.random() - .5); CC.set('#8a6a58').multiplyScalar(.5 + Math.random() * .7); fx.spawn(A, D, CC, .08 + Math.random() * .13, 4); } // 光束裡的懸浮微粒
  fx.update(dt, race && race.player.boost > 0 && state === 'race' && !calm);
  if (coarse) { const run = state === 'race' || state === 'cave', v = run ? race.player.v : 0; world.setRush(power, v); fx.rushUpdate(dt, state === 'race' ? v : 0, v && race.player.boost > 0, innerWidth < innerHeight ? 1 : .6); world.frame(cam.s, F); fx.rushU.dir.value.copy(F.t).transformDirection(camera.matrixWorldInverse); }
  world.update(clock, camS, 215); world.fogAt(camS + 30, scene.fog.color); scene.fog.color.multiplyScalar(power); scene.background.copy(scene.fog.color); lights(camS, state === 'menu' ? menuS : cam.s, state === 'menu'); fx.mat.uniforms.h.value = innerHeight * ratio;
}
const CC = new THREE.Color(), MUTE = { pop() { }, win() { }, bump() { }, lose() { }, text() { }, splash() { }, flush() { } };
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
load().catch(e => { console.error(e); $('#loading p').textContent = '載入失敗，請重新整理'; });
window.__game = { get state() { return state; }, get race() { return race; }, get ratio() { return ratio; }, get pick() { return pickd; }, portrait, renderer, scene, camera, go, startRace, tick, render, RULES, PACE, get world() { return world; } };
