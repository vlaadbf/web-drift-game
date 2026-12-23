import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { CARS, createCar, loadCar } from './car.js';
import { CarPhysics } from './physics.js';
import { environment, loadAssets, probe, SUN } from './world.js';
import { MAPS } from './maps.js';
import { createCity, loadCity, loadCounty } from './city.js';
import { createTravel } from './travel.js';
import { loadStreetCars } from './cars.js';
import { loadCrowd } from './life.js';
import { createTraffic } from './traffic.js';
import { Hands, Human, lerpPose, loadHuman, placePose } from './human.js';
import { Skids, Smoke, Snowfall } from './fx.js';
import { CameraPass, ScreenPass } from './film.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Mate, pack } from './duo.js';
import { newSecret, Room } from './net.js';
import { lerp, smooth } from './geo.js';
import { createDrag, rivalPower } from './drag.js';
import { raceDecor } from './strip.js';
import { PLACES, Story, TITLE } from './story.js';
import { dress } from './looks.js';
import { createShop } from './shop.js';
import { cash, driftPay, racePay, Workshop } from './tuning.js';

const $ = (s) => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = THREE.MathUtils.clamp, UP = V(0, 1, 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/* ---------- setări ---------- */
const coarse = matchMedia('(pointer: coarse)').matches;
const store = (() => { try { return JSON.parse(localStorage.getItem('drift-e30') || '{}'); } catch { return {}; } })();
const opt = { car: '', paints: { ...(store.paint && { m3: store.paint }), ...(store.paintR34 && { r34: store.paintR34 }) }, sound: 'on', scene: 'noapte', map: '', bestConstanta: 0, times: {}, won: [], race: '', ...store };
const shop = new Workshop(opt, () => save()); // banii și piesele
const story = new Story(opt, CARS, MAPS), FREE = 'constanta'; // povestea și plimbarea liberă
const save = () => { try { localStorage.setItem('drift-e30', JSON.stringify(opt)); } catch { /* mod privat */ } };
// O singură treaptă de grafică, cea mare. Pe telefon scad doar valorile pe care ecranul mic nu le arată; rezoluția se reglează singură.
const Q = { lamps: 3, dpr: 1.75, out: 2, air: 9, ao: 11, aniso: 12, leaves: 120, trees: 270, farTrees: 7000, grass: 11000, shadow: 2048, area: 34, smoke: 320, skids: 4000, mirror: 2, post: true, msaa: 4, taps: 10, snow: 3200, crowd: 260, cars: 6 };
if (coarse) Object.assign(Q, { dpr: 1.5, air: 7, aniso: 8, leaves: 100, grass: 8000, msaa: 2, taps: 8, area: 28, smoke: 240, crowd: 200, cars: 4, lod: true });
// Jocul în doi: linkul primit de la prieten aduce secretul camerei, harta și vremea lui
const keep = (k, v) => { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* mod privat */ } }, kept = (k) => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } };
let duo = kept('drift-duo'); // { secret, id, host, rev }: rev crește când unul schimbă harta, iar celălalt îl urmează
{ const q = new URLSearchParams(location.hash.slice(1)), secret = q.get('doi');
  if (/^[0-9a-f]{20}$/.test(secret || '')) { if (duo?.secret !== secret) { duo = { secret, id: newSecret(), host: secret === opt.room, rev: -1 }; if (MAPS[q.get('harta')]) opt.map = q.get('harta'); if (/^(zi|noapte)$/.test(q.get('vreme'))) opt.scene = q.get('vreme'); keep('drift-duo', duo); } history.replaceState(null, '', location.pathname + location.search); } }
document.body.classList.toggle('night', opt.scene === 'noapte');
const builtScene = opt.scene, NIGHT = opt.scene === 'noapte'; if (!MAPS[opt.map]) opt.map = story.map(story.race);
// la o cursă: adversarul e cel din poveste; pe harta venită de la un prieten, cel mai apropiat de acolo
if (MAPS[opt.map].strip && story.map(story.race) !== opt.map) opt.race = (story.races.filter((r) => story.map(r) === opt.map && story.open(r)).pop() || story.race).car;
const RACE = MAPS[opt.map].strip ? story.race : null;
const paintOf = (id) => CARS[id].paints[opt.paints[id]] ? opt.paints[id] : Object.keys(CARS[id].paints)[0]; let CAR = CARS[opt.car]; // dimensiunile mașinii conduse
const builtMap = opt.map, MAP = MAPS[builtMap], SPAWN = MAP.spawn;

const progress = async (t, p) => { $('#load').textContent = t; $('#bar i').style.width = p + '%'; await new Promise((r) => setTimeout(r, 30)); };
$('#menu').classList.add('loading');
/** Cât se încarcă o cursă: locul și ce zice adversarul. */
function chapter() { const r = story.race; $('#intro').replaceChildren(Object.assign(document.createElement('b'), { textContent: story.place(r).full || story.place(r).name }), Object.assign(document.createElement('span'), { textContent: `${r.who}: „${r.says}”` })); $('#intro').hidden = false; }
try { if (RACE && sessionStorage.getItem('drift-start')) chapter(); } catch { /* mod privat */ }

/* ---------- pornire ---------- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: !Q.post, powerPreference: 'high-performance' }); } catch { $('#load').textContent = 'Browserul nu poate porni grafica 3D (WebGL 2). Încearcă altul sau actualizează-l.'; throw new Error('WebGL indisponibil'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, MAP.county ? NIGHT ? 5000 : 9500 : NIGHT ? 330 : 1800); scene.fog = new THREE.FogExp2(0xb6bdc2, NIGHT ? 0.0105 : 0.0019); if (NIGHT) scene.fog.color.setRGB(0.0135, 0.0137, 0.0155);

if (!NIGHT) scene.fog.density = 0.0034;
await progress('Se construiește mașina…', 12);
await progress('Se așterne asfaltul…', 38);
const carFiles = {}, files = (id) => carFiles[id] ||= loadCar(Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy()), id).catch((e) => { delete carFiles[id]; throw e; }); // fiecare model se descarcă o singură dată
let photos, body3d, car, plan, foe, types, faces; try { const an = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy()); const got = await Promise.all([loadAssets(an, NIGHT), loadHuman(an), files(opt.car), MAP.county ? loadCounty() : loadCity(MAP.data), RACE && files(RACE.car), loadStreetCars(), loadCrowd(NIGHT)]); [photos, body3d] = got; types = got[5]; faces = got[6]; plan = got[3]; foe = got[4] && createCar(got[4]); car = createCar(got[2]); scene.add(car.root); } catch { $('#load').textContent = 'Nu s-au putut încărca texturile. Verifică internetul și reîncarcă pagina.'; throw new Error('Texturi lipsă'); }
scene.environment = environment(renderer, photos, NIGHT, 512); scene.environmentIntensity = 1;
await progress(MAP.county ? 'Se încarcă județul…' : 'Se ridică orașul…', 55);
const world = createCity(renderer, Q, photos, NIGHT, MAP, plan); scene.add(world.group); try { await world.arrive(SPAWN.car[0], SPAWN.car[1]); } catch (e) { console.error(e.stack); $('#load').textContent = 'Harta nu s-a putut descărca. Verifică internetul și reîncarcă pagina.'; throw new Error('Harta lipsește'); } if (MAP.strip) raceDecor({ world, scene, map: MAP, night: NIGHT }); const land = world.height;
await progress('Se echipează pilotul…', 74);
const human = new Human(body3d), smoke = new Smoke(Q.smoke, SUN), skids = new Skids(Q.skids, land), sound = new Sound(); scene.add(smoke.mesh, skids.mesh);
await progress('Vin spectatorii…', 82); const life = createTraffic({ scene, world, faces, types, night: NIGHT, Q });

const sun = new THREE.DirectionalLight(0xfff0da, 4); sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow);
{ const c = sun.shadow.camera; c.left = c.bottom = -Q.area; c.right = c.top = Q.area; c.near = 10; c.far = 190; } sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.025; scene.add(sun, sun.target);
let snowfall = null; const pool = [], fogDark = scene.fog.color.clone(), fogLit = new THREE.Color(0.022, 0.0235, 0.026);
if (NIGHT) {
  sun.color.setHex(0x8fa6d0); sun.intensity = 0.15; sun.castShadow = false; sun.layers.enable(1); car.setNight(Q.shadow > 1100 ? 1024 : 512); smoke.m.uniforms.tint.value.setRGB(0.075, 0.07, 0.075);
  for (let i = 0; i < Q.lamps; i++) { const l = new THREE.PointLight(0xe8efff, 0, 45, 2); pool.push(l); scene.add(l); }
  snowfall = new Snowfall(Q.snow); scene.add(snowfall.mesh);
}

let composer = null, blur = null;
if (Q.post) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.msaa, depthTexture: new THREE.DepthTexture(4, 4) }); composer = new EffectComposer(renderer, rt);
blur = new CameraPass(camera, { taps: Q.taps, air: NIGHT ? Q.air : 0, ao: Q.ao, night: NIGHT, count: Q.lamps }); composer.addPass(new RenderPass(scene, camera)); composer.addPass(blur);
  const bloom = NIGHT ? new UnrealBloomPass(new THREE.Vector2(64, 64), 0.2, 0.7, 0.8) : new UnrealBloomPass(new THREE.Vector2(64, 64), 0.16, 0.55, 1.25), full = bloom.setSize; bloom.setSize = (w, h) => full.call(bloom, w >> 1, h >> 1); composer.addPass(bloom); // halourile sunt oricum moi: ajunge un sfert de rezoluție
  composer.addPass(new ScreenPass(renderer.toneMappingExposure, NIGHT ? 1 : 0.35, 0.45));
}
let scale = 1;
function resize() {
  // cu efecte, imaginea finală rămâne la rezoluția ecranului și doar scena 3D se randează mai mic
  const w = innerWidth, h = innerHeight, inner = Math.min(devicePixelRatio, Q.dpr) * scale; renderer.setPixelRatio(composer ? Math.min(devicePixelRatio, Q.out) : inner); renderer.setSize(w, h, false);
  if (composer) { composer.setPixelRatio(inner); composer.setSize(w, h); } camera.aspect = w / h;
}
addEventListener('resize', resize); resize();

/* ---------- starea jocului ---------- */
/** Al doilea jucător pornește lângă primul: cel mai apropiat loc liber, cu mașina în aceeași direcție. */
function beside() {
  if (MAP.strip) return SPAWN; // la drag, fiecare se vede pe culoarul lui
  const [x, z, h] = SPAWN.car, s = Math.sin(h), k = Math.cos(h);
  for (const [l, f] of [[-4.2, 0], [4.8, 0], [0, 6.5], [0, -6.5], [-4.2, 6.5], [4.8, -6.5]]) {
    const dx = l * k + f * s, dz = f * k - l * s, free = [[1, 2.3], [-1, 2.3], [1, -2.3], [-1, -2.3], [0, 0], [2, -0.5]].every(([a, b]) => world.wallD(x + dx + a * k + b * s, z + dz - a * s + b * k) < -0.2);
    if (free) return { car: [x + dx, z + dz, h], player: [x + dx + 1.9 * k - 1.6 * s, z + dz - 1.9 * s - 1.6 * k, h - 0.9] };
  } return SPAWN;
}
const phys = new CarPhysics((x, z) => world.surfaceAt(x, z), opt.car); phys.fit(shop.spec(opt.car)); const START = duo && !duo.host ? beside() : SPAWN; phys.reset(...START.car); if (NIGHT) { phys.grip = MAP.strip ? 0.82 : 0.6; /* pista de drag e curățată de zăpadă */ phys.rough = 3.2; phys.ambient = -4; phys.cold = true; }
smoke.floor = land;
const me = { x: START.player[0], z: START.player[1], yaw: START.player[2], v: 0, pose: null };
const G = { mode: 'menu', t: 0, seq: 0, seqDir: 0, from: null, cam: NIGHT && !MAP.strip ? 'cockpit' : 'chase', camYaw: 0, camPitch: 0.12, lookYaw: 0, lookPitch: 0, lookIdle: 9, lights: NIGHT, wheelAng: 0, shiftAnim: 0, handAnim: 0, driving: false, door: 0, ignT: 0 };
const score = { cur: 0, mult: 1, time: 0, idle: 9, total: 0, dir: 0, show: 0 };
const CAMS = ['chase', 'cockpit', 'hood', 'far'], CAM_NAMES = { chase: 'Cameră din spate', cockpit: 'Din interior', hood: 'De pe capotă', far: 'Orbită, din afară' };

let msgT = 0; const say = (t, d = 2.2) => { $('#msg').textContent = t; $('#msg').classList.add('on'); msgT = d; };
scene.add(human.root);

const input = new Input($('#gl'), (a) => action(a));

function action(a) {
  if (a === 'menu') { if (G.playing) openMenu(); else if (G.started) play(); return; }
  if (!G.playing) return; sound.unlock();
  const inCar = G.mode === 'drive';
  if (drag) { if (a === 'shift') { if (inCar) drag.shift(); return; } if (a === 'reset') return $('#result').hidden ? drag.restart() : drag.again(); if (a === 'use' || a === 'engine') return; }
  if (a === 'use') { if (G.mode === 'foot' && nearDoor()) enter(); else if (inCar) { if (phys.speed > 6) say('Încetinește ca să poți coborî'); else G.stopping = true; } }
  if (!inCar) return;
  if (a === 'camera') { G.cam = CAMS[(CAMS.indexOf(G.cam) + 1) % CAMS.length]; G.lookYaw = G.lookPitch = 0; blendCam(0.35); say(CAM_NAMES[G.cam], 1.1); }
  if (a === 'engine') toggleEngine();
  if (a === 'lights') { G.lights = !G.lights; sound.key(); }
  if (a === 'reset') resetCar();
}

function toggleEngine() {
  if (phys.engine === 'run') { phys.stopEngine(); sound.key(); return; }
  if (phys.engine !== 'off' || G.ignT > 0) return;
  phys.ignition = true; G.ignT = 0.45; sound.key(); // contact întâi: se aprind martorii, apoi electromotorul
}

function resetCar() {
  // cel mai apropiat punct de pe stradă, cu fața în sensul de mers
  const n = world.nearest(phys.x, phys.z, 2, 3) || world.nearest(phys.x, phys.z, 0, 8); if (!n) return; const o = n.r.one ? 0 : n.r.w * 0.45, k = n.r.one || Math.sin(phys.h) * n.tx + Math.cos(phys.h) * n.tz >= 0 ? 1 : -1; const b = { x: n.x - n.tz * k * o, z: n.z + n.tx * k * o, tx: n.tx * k, tz: n.tz * k }; world.track(b.x, b.z, !!n.r.y);
  const on = phys.engine; phys.reset(b.x, b.z, Math.atan2(b.tx, b.tz)); if (on === 'run') { phys.engine = 'run'; phys.ignition = true; phys.we = 90; phys.gear = phys.auto ? 2 : 1; }
  skids.last.fill(null); score.cur = 0; blendCam(0.01); chase.yaw = phys.h; chase.init = false;
}

/* ---------- urcat și coborât ---------- */
const toLocal = (x, z) => { const dx = x - phys.x, dz = z - phys.z, s = Math.sin(phys.h), c = Math.cos(phys.h); return [dx * c - dz * s, dx * s + dz * c]; };
const toWorld = (l, f) => { const s = Math.sin(phys.h), c = Math.cos(phys.h); return [phys.x + l * c + f * s, phys.z - l * s + f * c]; };
const nearDoor = () => { const [l, f] = toLocal(me.x, me.z); return l > 0.3 && Math.hypot(l - 1.25 - CAR.out, f + 0.4) < 1.9; };

let LOW = 0; const Y0 = () => LOW - CAR.drop, doorPt = (x, y, z, a) => { const dx = x - CAR.hinge.x, dz = z - CAR.hinge.z, s = Math.sin(a), c = Math.cos(a); return V(CAR.hinge.x + dx * c + dz * s, y, CAR.hinge.z - dx * s + dz * c); };
const DOOR_MAX = -1.12;
/** Poza la momentul t (secunde) din secvența de urcare, în spațiul mașinii. */
function enterPose(t, start) {
  const S = CAR.seat, H = CAR.hinge, at = (x, z, yaw) => placePose(Human.stand(G.t), V(x + CAR.out, Y0(), z), yaw);
  const A = start, B = at(1.32, S.z - 0.36, -1.35), C = at(1.12, S.z, -0.55), D = { ...Human.drive({ car: CAR, wheel: G.wheelAng }) };
  const door = t < 1 ? smooth(0.45, 1.05, t) : 1 - smooth(2.65, 3.1, t); G.door = door * DOOR_MAX;
  const handle = doorPt(CAR.handle.x, CAR.handle.y, CAR.handle.z, G.door), M = { ...C, hip: V(H.x - 0.045, S.y + 0.19, S.z), lean: 0.62, look: 0.35, yaw: -0.25, handL: doorPt(H.x - 0.025, 0.93, H.z - 0.7, G.door), handR: V(S.x + 0.06, 0.92, S.z + 0.48), footL: V(H.x + 0.215, 0.09, S.z + 0.38), footR: V(S.x, 0.34, S.z + 0.69), toeR: 0, elbow: 0.3, grip: 1 };
  const step = (P, Qq, k, lift = 0.1) => { const p = lerpPose(P, Qq, k); p.footL.y += Math.sin(PI * clamp(k * 2, 0, 1)) * lift; p.footR.y += Math.sin(PI * clamp(k * 2 - 1, 0, 1)) * lift; return p; };
  let p;
  if (t < 0.45) { p = step(A, B, smooth(0, 0.45, t)); p.handL.lerp(handle, smooth(0.1, 0.42, t)); }
  else if (t < 1.05) { p = B; p.handL.copy(handle); p.lean = 0.1; }
  else if (t < 1.5) { p = step(B, C, smooth(1.05, 1.5, t)); p.handL.copy(handle.clone().lerp(M.handL, smooth(1.05, 1.4, t))); }
  else if (t < 2.1) p = lerpPose({ ...C, handL: M.handL.clone() }, M, smooth(1.5, 2.1, t));
  else if (t < 2.6) { p = lerpPose(M, { ...D, handL: M.handL }, smooth(2.1, 2.6, t)); p.footL.y += Math.sin(PI * smooth(2.1, 2.6, t)) * 0.16; }
  else if (t < 3.1) { p = D; p.handL = doorPt(H.x - 0.075, 0.72, H.z - 0.75, G.door); p.handL.x = Math.min(p.handL.x, H.x + 0.095); }
  else p = lerpPose({ ...D, handL: V(H.x - 0.075, 0.72, H.z - 0.75) }, D, smooth(3.1, 3.4, t));
  return p;
}
const SEQ = 3.4;
function enter() {
  LOW = car.low || 0;
  car.body.add(human.root); human.root.position.set(0, 0, 0); human.root.rotation.set(0, 0, 0);
  const [l, f] = toLocal(me.x, me.z); G.from = placePose(Human.stand(G.t), V(l, Y0() + onCar(me.x, me.z), f), angDiff(me.yaw, phys.h));
  if (G.from.yaw > PI / 2 + 0.3) G.from.yaw -= 2 * PI;
  G.mode = 'enter'; G.seq = 0; G.seqDir = 1; $('#use').hidden = true; msgT = 0.01; blendCam(0.7);
}
function leave() {
  LOW = car.low || 0;
  if (phys.engine === 'run') { phys.stopEngine(); sound.key(); } phys.ignition = false; bank(); phys.gear = 1;
  G.from = placePose(Human.stand(G.t), V(1.75 + CAR.out, Y0() + onCar(...toWorld(1.75 + CAR.out, -0.95)), -0.95), -1.35); G.mode = 'enter'; G.seq = SEQ; G.seqDir = -1.15; G.driving = false; document.body.classList.remove('driving'); human.firstPerson(false); blendCam(0.7);
}
function sequence(dt) {
  const a = G.seq; G.seq += dt * G.seqDir; const b = G.seq, cross = (t) => (a < t) !== (b < t);
  if (cross(0.45)) G.seqDir > 0 ? sound.doorOpen() : sound.doorClose(); if (cross(3.05)) G.seqDir > 0 ? sound.doorClose() : sound.doorOpen(); if (cross(1.3)) sound.step(false); if (cross(2.15)) { phys.rollV -= 0.16 * Math.sign(G.seqDir); phys.heaveV -= 0.1 * Math.sign(G.seqDir); } if (cross(3.05)) phys.rollV += 0.05; // arcurile se lasă sub greutatea șoferului
  human.apply(enterPose(clamp(G.seq, 0, SEQ), G.from));
  if (G.seq >= SEQ) { G.mode = 'drive'; G.driving = true; G.door = 0; document.body.classList.add('driving'); blendCam(0.8); G.lookYaw = G.lookPitch = 0; if (phys.engine === 'off') say(input.touch ? 'Apasă START ca să pornești motorul' : 'Apasă G ca să pornești motorul', 4); }
  if (G.seq <= 0) { G.mode = 'foot'; G.door = 0; scene.add(human.root); const [x, z] = toWorld(1.75 + CAR.out, -0.95); me.x = x; me.z = z; me.yaw = phys.h - 1.35; G.camYaw = me.yaw; human.move = 0; }
}

/* ---------- pe jos ---------- */
function walk(dt, c) {
  const l = Math.min(1, Math.hypot(c.mx, c.my)), tv = l * (c.run ? 4.6 : 1.75); me.v = damp(me.v, tv, tv > me.v ? 4.5 : 7, dt); const y0 = me.yaw;
  if (c.turn) G.camYaw -= c.mx * 1.9 * dt; // cu săgețile, camera se rotește odată cu mersul
  if (l > 0.08) { const a = G.camYaw + Math.atan2(-c.mx, c.my); me.yaw += angDiff(a, me.yaw) * (1 - Math.exp(-dt * 8)); }
  let x = me.x + Math.sin(me.yaw) * me.v * dt, z = me.z + Math.cos(me.yaw) * me.v * dt;
  const d = world.wallD(x, z) + 0.35; if (d > 0) { const [gx, gz] = world.grad(x, z); x -= gx * d; z -= gz * d; }
  const [lx, lz] = toLocal(x, z), hx = 1.12 + CAR.out, hz = 2.42; if (Math.abs(lx) < hx && Math.abs(lz) < hz) { const px = hx - Math.abs(lx), pz = hz - Math.abs(lz); [x, z] = px < pz ? toWorld(Math.sign(lx || 1) * hx, lz) : toWorld(lx, Math.sign(lz) * hz); } if (mate) [x, z] = mate.keepOut(x, z);
  const moved = Math.hypot(x - me.x, z - me.z) / Math.max(dt, 1e-4); me.x = x; me.z = z;
  const ph = human.phase; human.walk(dt, Math.min(me.v, moved + 0.2), G.t, angDiff(me.yaw, y0) / Math.max(dt, 1e-4), NIGHT); if (me.v > 0.4 && Math.floor(ph / PI) !== Math.floor(human.phase / PI)) sound.step(me.v > 3, NIGHT);
  human.root.position.set(x, land(x, z), z); human.root.rotation.y = me.yaw;
  const nd = nearDoor(), u = $('#use'); const ut = input.touch ? 'Urcă în mașină' : 'Urcă în mașină (F)'; u.hidden = !nd; if (u.textContent !== ut) u.textContent = ut;
}

/* ---------- vibrații: telefoane Android și gamepad (Safari pe iPhone nu le permite) ---------- */
let hapT = 0;
function haptic(ms, k) {
  if (G.manual) return; const a = navigator.userActivation; if (navigator.vibrate && (!a || a.hasBeenActive)) navigator.vibrate(Math.min(200, Math.round(ms)));
  for (const g of navigator.getGamepads?.() || []) g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: Math.min(250, ms * 2), strongMagnitude: k, weakMagnitude: k * 0.6 })?.catch?.(() => {});
}
function roadFeel(dt, fx) {
  if (NIGHT) { const p = G.wipe || 0; G.wipe = phys.ignition ? (p + dt) % 5.2 : p > 1.3 ? p : p + dt; car.setWipers(G.wipe); if (fx.inside && phys.ignition) { if (G.wipe < p) sound.wiper(false); if (p < 0.65 && G.wipe >= 0.65) sound.wiper(true); } }
  if (fx.inside && Math.abs(phys.heaveV) + Math.abs(phys.rollV) * 0.6 > 0.09 && Math.random() < dt * 5) sound.creak(0.05 + Math.random() * 0.08);
  if ((hapT -= dt) > 0 || G.mode !== 'drive') return; const k = Math.max(fx.kerb, fx.slip * 0.5, phys.speed > 3 ? fx.dirt * 0.6 : 0); if (k > 0.2) { haptic(8 + k * 14, k * 0.6); hapT = 0.11; }
}

/* ---------- terenul sub mașină ---------- */
const tilt = { y: 0, f: 0, l: 0, e: [0, 0, 0, 0] };
/** Planul celor patru roți: înălțime, pantă în față și spre stânga, abaterea fiecărei roți. Împinge mașina la vale. */
function terrain() {
  const PTW = contact(), h = PTW.map(([l, f]) => land(...toWorld(l, f))), L = CAR.zF - CAR.zR, mid = (CAR.zF + CAR.zR) / 2;
  tilt.f = (h[0] + h[1] - h[2] - h[3]) / 2 / L; tilt.l = ((h[0] - h[1]) / CAR.trackF + (h[2] - h[3]) / CAR.trackR) / 2; tilt.y = (h[0] + h[1] + h[2] + h[3]) / 4 - tilt.f * mid;
  PTW.forEach(([l, f], i) => { tilt.e[i] = clamp(h[i] - tilt.y - tilt.f * f - tilt.l * l, -0.05, 0.05); });
  phys.gx = -9.81 * tilt.f / Math.hypot(1, tilt.f); phys.gy = -9.81 * tilt.l / Math.hypot(1, tilt.l);
}
const contact = () => [[CAR.trackF / 2, CAR.zF], [-CAR.trackF / 2, CAR.zF], [CAR.trackR / 2, CAR.zR], [-CAR.trackR / 2, CAR.zR]];
/* ---------- cursa de drag ---------- */
/** Adversarul din poveste, cu mașina lui. Puterea lui se potrivește cu mașina la care ar trebui să fi ajuns jucătorul. */
function opponent() {
  foe.setPaint(CARS[RACE.car].paints[RACE.paint] ? RACE.paint : Object.keys(CARS[RACE.car].paints)[0]); const { grip, rough, ambient, cold } = phys;
  return { name: RACE.who, car: foe, driver: { react: RACE.react, power: rivalPower({ strip: MAP.strip, ride: RACE.ride, car: RACE.car, react: RACE.react, margin: RACE.margin, env: { grip, rough, ambient, cold } }) } };
}
/** Banii de la cursă, ca rând în panoul cu rezultatul. La revanșe și cu un prieten se câștigă jumătate. */
function wages(won, again) { const n = shop.earn(racePay({ won, foul: drag.race.foul, level: RACE.i, again })); return n ? [['Câștig', cash(n)]] : []; }
/** După cursă: dacă a câștigat o mașină, i-o dă și pregătește cursa următoare. */
function prize(won) {
  const rows = wages(won, story.owns(RACE.car)); if (!won) return { rows }; const fresh = story.win(RACE), next = story.races[RACE.i + 1]; save(); if (!fresh) return next ? { rows, again: 'URMĂTOAREA CURSĂ', go: () => race(next) } : { rows };
  return { rows, title: `Ai câștigat ${CARS[RACE.car].name}!`, note: `${RACE.who}: „${RACE.lost}”`, img: photo(RACE.car), again: next ? 'URMĂTOAREA CURSĂ' : 'ÎN MENIU', go: next ? () => { opt.car = RACE.car; race(next); } : () => { opt.car = RACE.car; openMenu(); pickCar(RACE.car); } };
}
const photo = (id) => `assets/ui/cars/${id}.webp`;
const drag = MAP.strip ? createDrag({ scene, phys, strip: MAP.strip, rival: opponent(), night: NIGHT, smoke, sound, opt, save, say, haptic, bestKey: () => [builtMap, builtScene, opt.car].join(':'), onResult: prize, onDuel: (won) => wages(won, true), onReset() { skids.last.fill(null); G.shake = 0; G.stopping = false; chase.yaw = phys.h; chase.init = false; blendCam(0.01); } }) : null;


/** La drag nu te mai urci: pilotul e deja la volan, pe linia de start. */
function seat() { car.body.add(human.root); human.root.position.set(0, 0, 0); human.root.rotation.set(0, 0, 0); human.apply(Human.drive({ car: CAR, wheel: 0 })); G.driving = true; document.body.classList.add('drag', 'driving'); }

const carY = (l, f) => tilt.y + tilt.f * f + tilt.l * l, onCar = (x, z) => { const [l, f] = toLocal(x, z); return land(x, z) - carY(l, f); };

/* ---------- mașina ---------- */
const corners = ([w, f, r]) => [[w, f], [-w, f], [w, r], [-w, r], [0, f + 0.06], [0, r - 0.06], [w + 0.03, 0], [-w - 0.03, 0]];
function drive(dt, c) {
  if (G.ignT > 0) { G.ignT -= dt; if (G.ignT <= 0) { phys.startEngine(); sound.starter(0.95); } }
  const was = phys.engine, g0 = phys.gear, pop0 = phys.pop; terrain(); phys.step(dt, c);
  if (was === 'crank' && phys.engine === 'run') { msgT = Math.min(msgT, 0.01); sound.fire(); haptic(70, 0.6); if (phys.auto) phys.gear = 1; for (let i = 0; i < 9; i++) exhaust(0.2, 0.9); }
  if (phys.gear !== g0 && phys.auto) { if (phys.gear > 1) { sound.shift(); haptic(14, 0.4); } }
  if (phys.pop > 0 && pop0 <= 0) { sound.pop(); flame.t = 0.09; }
  phys.impact = 0;
  for (const [l, f] of corners(CAR.hull)) { const [x, z] = toWorld(l, f), d = world.wallD(x, z); if (d > 0) { const [gx, gz] = world.grad(x, z); phys.hit(x, z, -gx, -gz, Math.min(d, 0.5)); } }
  street();
  if (mate) mate.collide(phys);
  if (phys.impact > 1.1) { sound.crash(phys.impact); G.shake = Math.min(1, phys.impact / 9); haptic(40 + phys.impact * 18, 1); if (score.cur > 0) { score.cur = 0; score.mult = 1; score.time = 0; flash('Lovit!', true); } }
}

/** În oraș: colțurile mașinilor întâlnite și stâlpii pot intra între punctele de mai sus, așa că îi verificăm și invers. */
function street() {
  const A = world.around(phys.x, phys.z), s = Math.sin(phys.h), k = Math.cos(phys.h), wx = s * phys.vx + k * phys.vy, wz = k * phys.vx - s * phys.vy, X = CAR.hull[0] + 0.06, F0 = CAR.hull[2] - 0.04, F1 = CAR.hull[1] + 0.04;
  const inside = (x, z, r, o) => { const [l, f] = toLocal(x, z), cl = clamp(l, -X, X), cf = clamp(f, F0, F1), d = Math.hypot(l - cl, f - cf); if (d > r) return; let nl, nf, pen; if (d > 1e-4) { nl = (cl - l) / d; nf = (cf - f) / d; pen = r - d; } else { const a = X - Math.abs(l), b = Math.min(F1 - f, f - F0); if (a < b) { nl = -Math.sign(l || 1); nf = 0; pen = a + r; } else { nl = 0; nf = f - F0 < F1 - f ? 1 : -1; pen = b + r; } } push(x, z, nl * k + nf * s, nf * k - nl * s, Math.min(pen, 0.5), o); };
  const push = (x, z, nx, nz, pen, o) => { const c = o?.car, v0 = c ? [Math.sin(c.a) * c.v + c.vx, Math.cos(c.a) * c.v + c.vz] : null; if (c) { // lovitura cu o mașină în mișcare: se împarte între cele două
      const rel = (wx - v0[0]) * nx + (wz - v0[1]) * nz; if (rel < -0.4) { const j = -rel * 0.62; c.vx = v0[0] - nx * j; c.vz = v0[1] - nz * j; c.bump(0, 0); const vx = wx + nx * j, vz = wz + nz * j; phys.vx = s * vx + k * vz; phys.vy = k * vx - s * vz; phys.r += (Math.random() - 0.5) * 0.4; phys.impact = Math.max(phys.impact, -rel * 0.8); } phys.x += nx * pen; phys.z += nz * pen; } else phys.hit(x, z, nx, nz, pen); };
  for (const o of A.boxes) { if (Math.hypot(o.x - phys.x, o.z - phys.z) > 5.4) continue; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0]]) { const l = o.hx * a, f = o.hz * b; inside(o.x + l * o.c + f * o.s, o.z - l * o.s + f * o.c, 0.05, o); } if (o.car) for (const [l, f] of corners(CAR.hull)) { const [x, z] = toWorld(l, f), d = world.boxD(o, x, z); if (d > 0) { const dx = x - o.x, dz = z - o.z, a = dx * o.c - dz * o.s, b = dx * o.s + dz * o.c, side = o.hx - Math.abs(a) < o.hz - Math.abs(b), nl = side ? Math.sign(a) : 0, nf = side ? 0 : Math.sign(b); push(x, z, nl * o.c + nf * o.s, nf * o.c - nl * o.s, Math.min(d, 0.5), o); } } }
  for (const o of A.rounds) if ((o.x - phys.x) ** 2 + (o.z - phys.z) ** 2 < 9) inside(o.x, o.z, o.r, null);
}

function exhaust(a, sp = 1) { const E = CAR.exhaust, [x, z] = toWorld(E.x, E.z), s = Math.sin(phys.h), k = Math.cos(phys.h); smoke.emit(x, E.y + carY(E.x, E.z), z, -s * 1.2 * sp + (Math.random() - 0.5) * 0.4, 0.15, -k * 1.2 * sp + (Math.random() - 0.5) * 0.4, { size: 0.08, grow: 0.5, life: 0.9, alpha: a, shade: 0.4 }); }

/* flacăra din eșapament la limitator */
const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy*vec2(.62,.42); gl_Position=projectionMatrix*v; }', fragmentShader: 'uniform float k; varying vec2 u; void main(){ float r=length(u*vec2(1.,1.25)); float a=exp(-r*r*9.)*smoothstep(1.,.7,r); gl_FragColor=vec4((mix(vec3(1.,.32,.05),vec3(.75,.85,1.),exp(-r*r*40.))*a*6.*k),1.); }' }));
flame.t = 0; flame.visible = false; flame.position.set(CAR.exhaust.x, CAR.exhaust.y, CAR.exhaust.z - 0.06); car.root.add(flame);

const emitAcc = [0, 0, 0, 0]; let idleSm = 0;
function effects(dt) {
  const s = Math.sin(phys.h), k = Math.cos(phys.h), wx = s * phys.vx + k * phys.vy, wz = k * phys.vx - s * phys.vy; let sq = 0, dirt = 0, kerb = 0;
  phys.wheels.forEach((w, i) => {
    const f = i < 2, [x, z] = toWorld((i % 2 ? -1 : 1) * (f ? CAR.trackF : CAR.trackR) / 2, f ? CAR.zF : CAR.zR), on = w.slip > 1.05 && w.vs > 1.6;
    const inten = on ? clamp((w.vs - 1.4) / 9, 0, 1) * clamp(w.load / 3200, 0.3, 1.4) : 0; if (w.surf === 2 && phys.speed > 1) dirt += 0.25; if (w.surf === 1) kerb += 0.25;
    skids.add(i, x, z, wx, wz, w.surf === 2 ? (phys.speed > 3 ? 0.35 : 0) : inten > 0.03 ? clamp(0.18 + inten * 0.75, 0, 0.85) * (NIGHT ? 0.4 : 1) : 0, w.surf === 2 && !NIGHT);
    if (w.surf < 2) { sq = Math.max(sq, inten * (f ? 0.75 : 1)); emitAcc[i] += dt * inten * (f ? 14 : 44) * Q.smoke / 320 * (NIGHT ? 1 : clamp((w.temp - 25) / 55, 0.35, 1.35)); } else emitAcc[i] += dt * clamp(phys.speed / 14 + inten, 0, 1.4) * 14 * Q.smoke / 320;
    while (emitAcc[i] > 1) { emitAcc[i]--; const spin = clamp(w.vs * 0.12, 0, 2.2), d = w.surf === 2 && !NIGHT, j = () => (Math.random() - 0.5) * 0.9; smoke.emit(x + j() * 0.25, 0.14 + land(x, z), z + j() * 0.25, wx * 0.28 - s * spin + j(), 0.45 + Math.random() * 0.7, wz * 0.28 - k * spin + j(), NIGHT ? { size: 0.1 + Math.random() * 0.12, grow: 0.75, life: 0.55 + Math.random() * 0.7, alpha: 0.13 + inten * 0.2, fall: 3.2 } : d ? { size: 0.25, grow: 1.1, life: 1.1, alpha: 0.32, dirt: 1 } : { size: 0.28, grow: 1.35 + inten * 1.1, life: 1.5 + Math.random() * 1.3 + inten, alpha: 0.2 + inten * 0.3 }); }
  });
  if (phys.engine === 'run') { idleSm += dt * (5 + phys.load * 7); while (idleSm > 1) { idleSm--; if (phys.speed < 9) exhaust(0.09 + phys.load * 0.06); } }
  G.slip = damp(G.slip || 0, sq, 14, dt); return { snow: NIGHT, slip: G.slip < 0.02 ? 0 : G.slip, dirt, kerb, dist: camera.position.distanceTo(car.root.position), inside: G.driving && G.cam === 'cockpit' };
}

const hands = new Hands();
function syncCar(dt, c) {
  terrain(); car.root.position.set(phys.x, tilt.y, phys.z); car.root.rotation.set(-Math.atan(tilt.f), phys.h, Math.atan(tilt.l), 'YXZ');
  const vib = phys.engine === 'run' ? Math.sin(G.t * phys.rpm * 0.02) * 0.0005 + Math.sin(G.t * 23) * 0.0011 * clamp(1.6 - phys.rpm / 1200, 0, 1) : 0;
  car.body.position.y = CAR.drop + phys.heave - (car.low || 0); car.body.rotation.set(phys.pitch, 0, phys.roll + vib);
  car.wheels.forEach((w, i) => {
    w.hub.position.y = w.base.y + phys.wheels[i].bump + tilt.e[i]; w.hub.rotation.y = w.front ? phys.steer : 0; w.ang = (w.ang || 0) + (w.front ? phys.wf[i] : phys.wr) * dt; w.spin.rotation.x = w.ang * w.dir; w.hub.rotation.z = (w.dir > 0 ? 1 : -1) * (w.front ? 0.045 : 0.025);
  });
  { const t = damp(G.wheelAng, -phys.steer * 7.5, 13, dt); G.wheelAng += clamp(t - G.wheelAng, -17 * dt, 17 * dt); } car.steerSpin.rotation.z = G.wheelAng;
  G.shiftAnim = Math.max(0, G.shiftAnim - dt * 2.6); G.handAnim = damp(G.handAnim, c.hand > 0.2 || phys.hand > 0.3 ? 1 : 0, 14, dt);
  car.hbrake.rotation.x = CAR.brake.lie - phys.hand * CAR.brake.pull; const gp = [[0.05, -0.18], [0, 0], [0.05, 0.16], [0.05, -0.16], [0, 0.16], [0, -0.16], [-0.05, 0.16]][phys.gear]; car.lever.rotation.z = damp(car.lever.rotation.z, -gp[0] * 3, 14, dt); car.lever.rotation.x = damp(car.lever.rotation.x, gp[1], 14, dt);
  flame.t -= dt; flame.visible = flame.t > 0; if (flame.visible) flame.material.uniforms.k.value = 0.6 + Math.random() * 0.8;
  car.doorL.rotation.y = G.door; car.setGauges(Math.abs(phys.vx) * 3.6, phys.engine === 'off' ? 0 : phys.rpm, phys.ignition, phys.engine === 'run', phys.boost, phys.throttle);
  car.setLights(G.lights && (!NIGHT || phys.ignition || G.mode !== 'drive'), phys.ignition && phys.brake > 0.1 && phys.gear !== 0, phys.ignition, G.mode === 'drive' && G.cam === 'cockpit');
  if (G.mode === 'drive') human.apply(Human.drive({ car: CAR, wheel: G.wheelAng, hands: hands.update(dt, G.wheelAng, G.handAnim > 0.05), throttle: phys.throttle, brake: phys.brake, clutch: phys.shiftT > 0 ? 1 : 0, shift: G.shiftAnim > 0 ? Math.sin(PI * G.shiftAnim) : 0, hand: G.handAnim, side: clamp(-phys.ay * 0.012, -0.1, 0.1) }));
}

/* ---------- punctaj ---------- */
let flashT = 0; const flash = (t, bad, sub) => { $('#combo').innerHTML = ''; $('#combo').textContent = t; if (sub) $('#combo').append(Object.assign(document.createElement('small'), { textContent: sub })); $('#combo').classList.toggle('bad', !!bad); flashT = 1.3; };
function bank() { if (score.cur >= 50) { const p = Math.round(score.cur * score.mult), won = cash(shop.earn(driftPay(p))); score.total += p; if (p > opt[MAP.best]) { opt[MAP.best] = p; save(); flash(`Record: ${p.toLocaleString('ro-RO')}`, false, won); } else flash(`+${p.toLocaleString('ro-RO')}`, false, won); } score.cur = 0; score.mult = 1; score.time = 0; }
function scoring(dt) {
  const a = Math.abs(phys.beta), ok = phys.vx > 4.5 && a > 0.2 && a < 1.75 && phys.wheels.filter((w) => w.surf < 2).length > 2;
  if (ok) { score.idle = 0; score.time += dt; score.cur += dt * phys.speed * a * 34; score.mult = Math.min(5, 1 + Math.floor(score.time / 2.5) * 0.5); const d = Math.sign(phys.beta); if (score.dir && d !== score.dir) { score.cur += 150; } score.dir = d; } else { score.idle += dt; if (score.idle > 1.25 && score.cur) { bank(); score.dir = 0; } }
  flashT -= dt; const el = $('#combo'); if (score.cur > 20 && flashT < 0) { el.classList.remove('bad'); el.innerHTML = `${Math.round(score.cur).toLocaleString('ro-RO')}<small>×${score.mult.toLocaleString('ro-RO')} · ${Math.round(a * 57.3)}°</small>`; } else if (flashT < 0) el.textContent = '';
}

/* ---------- camere ---------- */
const chase = { yaw: SPAWN.car[2], init: false, d: 5.6 }, blend = { t: 1, d: 1, p: V(), q: new THREE.Quaternion(), f: 55 }, tmpQ = new THREE.Quaternion(), RX = new THREE.Quaternion();
function blendCam(d) { blend.t = 0; blend.d = d; blend.p.copy(camera.position); blend.q.copy(camera.quaternion); blend.f = camera.fov; }
const lookAt = (p, t) => { if (G.mode !== 'menu') p.lerpVectors(t, p, chase.near = Math.min(world.sight(t, p), (chase.near ?? 1) + 0.03)); camera.position.copy(p); camera.lookAt(t); };
function cameras(dt) {
  const l = input.takeLook(); let fov = 55, near = 0.12; if (l.x || l.y) G.lookIdle = 0; else G.lookIdle += dt;
  const sp = phys.speed, port = camera.aspect < 1;
  if (G.mode === 'menu' && tuner.open) { // mașina din spate și dintr-o parte, împinsă spre locul rămas liber lângă listă
    const a = phys.h + PI + (drag ? -0.42 + Math.sin(G.t * 0.3) * 0.12 : 0.66 + Math.sin(G.t * 0.3) * 0.45), /* la curse, deasupra drumului */ r = port ? 11 : 6.6, c = V(phys.x, tilt.y + 0.5, phys.z); lookAt(c.clone().add(V(Math.sin(a) * r, 2.1, Math.cos(a) * r)), /* peste capetele trecătorilor */ port ? c.add(V(0, -1.8, 0)) : c); if (!port) camera.translateX(1.6 * Math.min(1.25, camera.aspect / 1.8)); fov = 42; }
  else if (G.mode === 'menu') { const a = drag ? phys.h + (NIGHT ? PI - 0.38 : 0.38) + Math.sin(G.t * 0.17) * 0.16 : /* la curse, camera rămâne deasupra drumului */ NIGHT ? phys.h + PI + 0.62 + Math.sin(G.t * 0.17) * 0.5 : phys.h + 0.75 + G.t * 0.09, /* noaptea, din spate: farurile bat înainte și stopurile luminează zăpada */ r = port ? 8.5 : 6.1; const c = V(phys.x, tilt.y, phys.z); lookAt(c.clone().add(V(Math.sin(a) * r, 1.25 + Math.sin(G.t * 0.13) * 0.35, Math.cos(a) * r)), c.add(V(0, port ? -0.6 : 0.12, 0))); fov = 42; }
  else if (G.mode === 'foot') { G.camYaw -= l.x; G.camPitch = clamp(G.camPitch + l.y, -0.12, 1.1); const d = 3.3, h = V(me.x, 1.5 + land(me.x, me.z), me.z), o = V(-Math.sin(G.camYaw) * Math.cos(G.camPitch), Math.sin(G.camPitch), -Math.cos(G.camYaw) * Math.cos(G.camPitch)); const side = V(-Math.cos(G.camYaw), 0, Math.sin(G.camYaw)).multiplyScalar(0.38); const p = h.clone().add(side).addScaledVector(o, d); p.y = Math.max(0.25 + land(p.x, p.z), p.y); lookAt(p, h.add(side)); fov = 55; }
  else if (G.mode === 'enter') { const [x, z] = toWorld(4.1, -2.5), [tx, tz] = toWorld(0.7, -0.15); lookAt(V(x, 1.75 + Math.max(tilt.y, land(x, z)), z), V(tx, 0.85 + tilt.y, tz)); fov = 42; }
  else {
    if (G.lookIdle > 1.6 && G.cam !== 'far') { G.lookYaw = damp(G.lookYaw, 0, 3, dt); G.lookPitch = damp(G.lookPitch, 0, 3, dt); } G.lookYaw -= l.x; G.lookPitch = clamp(G.lookPitch + l.y, -0.5, 1.1);
    const shake = (G.shake = Math.max(0, (G.shake || 0) - dt * 2.4)) * 0.05;
    if (G.cam === 'cockpit' || G.cam === 'hood') {
      // capul are masă: rămâne în urmă la accelerații, revine cu o mică depășire, se înclină în viraj
      const hd = G.head ||= { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }, pull = (k, t, w, z) => { hd['v' + k] += ((t - hd[k]) * w - hd['v' + k] * z) * Math.min(dt, 0.033); hd[k] = clamp(hd[k] + hd['v' + k] * Math.min(dt, 0.033), -0.09, 0.09); };
      pull('x', clamp(-phys.ay * 0.0085, -0.075, 0.075), 70, 9); pull('z', clamp(-phys.ax * 0.0085, -0.06, 0.075), 70, 9); pull('y', clamp(-phys.heaveV * 0.06, -0.025, 0.025), 190, 13);
      car.root.updateMatrixWorld(true); const ck = G.cam === 'cockpit', e = ck ? CAR.eye.clone().add(V(hd.x, hd.y, hd.z)) : CAR.hood.clone(); camera.position.copy(car.body.localToWorld(e)); car.body.getWorldQuaternion(tmpQ);
      // telefon ținut în mână: plutire lentă plus vibrația drumului
      if (ck) { const t = G.t, k = 0.0011 + sp * 0.00005; camera.position.x += Math.sin(t * 1.13) * 0.003 + Math.sin(t * 2.7) * 0.0016; camera.position.y += Math.sin(t * 1.61) * 0.003 + Math.sin(t * 31) * k * Math.min(1, sp / 6) + phys.heave * 0.4; G.sway = Math.sin(t * 0.83) * 0.006 + Math.sin(t * 2.1) * 0.003; } else G.sway = 0;
      G.headYaw = damp(G.headYaw || 0, clamp(phys.beta * 0.5 + phys.r * 0.09, -0.62, 0.62), 4, dt); camera.quaternion.copy(tmpQ).multiply(RX.setFromEuler(new THREE.Euler(-(ck ? (NIGHT ? 0.1 : 0.075) : 0.05) - G.lookPitch * 0.8 + hd.z * 0.35 + hd.y * 0.6, PI + clamp(G.lookYaw, -2.4, 2.4) + G.headYaw + G.sway, G.sway * 0.7 - hd.x * 0.75, 'YXZ'))); fov = ck ? (port ? 82 : NIGHT ? 58 : 64) : 62; near = 0.035;
    } else {
      const far = G.cam === 'far', dir = sp > 3 ? phys.h + phys.beta * 0.5 : phys.h; if (!chase.init) { chase.yaw = phys.h; chase.init = true; } chase.yaw += angDiff(dir, chase.yaw) * (1 - Math.exp(-dt * (far ? 1.2 : 4.6))); chase.d = damp(chase.d, 5.3 + clamp(phys.ax * 0.05, -0.4, 0.4) + sp * 0.022, 4, dt);
      const y = chase.yaw + G.lookYaw, d = (far ? 11 : chase.d + (drag ? 1.5 : 0)) * (port ? 1.35 : 1), pt = (far ? 0.26 : 0.165) + G.lookPitch - (chase.grade = damp(chase.grade || 0, clamp((land(phys.x + Math.sin(y) * 5, phys.z + Math.cos(y) * 5) - land(phys.x - Math.sin(y) * 5, phys.z - Math.cos(y) * 5)) / 10, -0.2, 0.2), 3, dt)) * 0.7, c = V(phys.x, 0.85 + tilt.y, phys.z - (drag && !far ? 1.25 : 0)), p = c.clone().add(V(-Math.sin(y) * Math.cos(pt) * d, Math.sin(pt) * d + 0.35, -Math.cos(y) * Math.cos(pt) * d)); p.y = Math.max(0.35 + land(p.x, p.z), p.y); lookAt(p, c.add(V(Math.sin(phys.h) * 0.5, 0.1, Math.cos(phys.h) * 0.5))); camera.rotateZ(chase.roll = damp(chase.roll || 0, clamp(phys.ay * 0.0045, -0.045, 0.045), 3, dt)); fov = (far ? 45 : 52) + Math.min(13, sp * 0.33); near = 0.2;
    }
    if (shake) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; }
  }
  if (blend.t < 1) { blend.t = Math.min(1, blend.t + dt / blend.d); const k = blend.t * blend.t * (3 - 2 * blend.t); camera.position.lerpVectors(blend.p, camera.position.clone(), k); camera.quaternion.slerpQuaternions(blend.q, camera.quaternion.clone(), k); fov = lerp(blend.f, fov, k); near = 0.05; }
  if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== near || camera.userData.a !== camera.aspect) { camera.fov = fov; camera.near = near; camera.userData.a = camera.aspect; camera.updateProjectionMatrix(); }
  const fp = G.mode === 'drive' && G.cam === 'cockpit' && blend.t > 0.72; human.firstPerson(fp); document.body.classList.toggle('cockpit', fp);
  car.M.glass.opacity = fp ? 0.05 : car.tint || 0.3; car.drops.visible = NIGHT && fp; if (NIGHT) { car.M.paint.color.setHex((CAR.paints[paintOf(opt.car)] || Object.values(CAR.paints)[0]).color).multiplyScalar(fp ? 0.07 : 1); car.M.paint.clearcoat = fp ? 0.15 : 1; }
}

/* ---------- oglinda retrovizoare ---------- */
const mir = Q.mirror ? { rt: new THREE.WebGLRenderTarget(384, 96, { samples: 2 }), cam: new THREE.PerspectiveCamera(17, 4.2, 0.3, NIGHT ? 160 : 500), n: 0, mat: null } : null;
if (mir) { mir.cam.layers.set(1); scene.traverse((o) => { if (o.isLight) o.layers.enable(1); }); for (const m of [skids.mesh, smoke.mesh]) m.layers.enable(1); mir.rt.texture.wrapS = THREE.RepeatWrapping; mir.rt.texture.repeat.x = -1; mir.mat = new THREE.MeshBasicMaterial({ map: mir.rt.texture }); }
function mirror() {
  if (!mir) return; const on = G.mode === 'drive' && G.cam === 'cockpit'; car.mirrorFace.material = on ? mir.mat : car.M.mirror; if (!on || mir.n++ % Q.mirror) return;
  mir.cam.position.copy(car.body.localToWorld(V(0, 1.18, -1.15))); car.body.getWorldQuaternion(mir.cam.quaternion); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(mir.rt); renderer.render(scene, mir.cam); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = sh;
}

/* ---------- afișaj ---------- */
const map = $('#map'), mg = map.getContext('2d');
/* minihartă de oraș: se rotește cu mașina, iar dedesubt apare numele străzii */
const lines = new WeakMap(), seaPath = (t) => t.seaPath ||= (() => { const p = new Path2D(); for (const R of t.sea) for (const r of R) { r.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); } return p; })();
const roadPath = (c) => { let o = lines.get(c); if (!o || o.n !== c.roads.length) { o = [new Path2D(), new Path2D(), new Path2D()]; o.n = c.roads.length; for (const r of c.roads) { const p = o[r.k > 2 ? 2 : r.k > 1 ? 1 : 0]; r.P.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); } lines.set(c, o); } return o; };
/** Prin județ: numele zonei în care tocmai ai intrat și ceața, mai subțire la câmp decât printre blocuri. */
function roam(c, dt) {
  if (!NIGHT) scene.fog.density = damp(scene.fog.density, 0.0034 - 0.0028 * world.wild(c.x, c.z), 0.5, dt); if ((roam.t = (roam.t || 0) - dt) > 0) return; roam.t = 0.7;
  const z = world.zone(c.x, c.z), n = z ? z[0] : ''; if (n === roam.place) { roam.next = null; return; } if (roam.next !== n) { roam.next = n; return; } // de două ori la rând, ca la margine să nu clipească
  roam.place = n; if (!n || G.mode === 'menu') return; const e = $('#zone'); e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = n; e.lastChild.textContent = z[1]; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
}
if (MAP.county) createTravel({ places: world.places, map: $('#map'), open: () => { input.enabled = false; G.swap = true; }, close: () => { input.enabled = true; G.swap = false; }, at: () => G.mode === 'foot' ? me : phys, async go(x, z) {
  await world.arrive(x, z); phys.x = x; phys.z = z; if (G.mode !== 'foot') { resetCar(); } else { const n = world.nearest(x, z, 2, 6); phys.reset(n.x, n.z, Math.atan2(n.tx, n.tz)); me.x = n.x + n.tz * 1.9; me.z = n.z - n.tx * 1.9; } roam.place = null; advance(1 / 60);
} });
function cityMap() {
  const c = G.mode === 'foot' ? me : phys, h = G.mode === 'foot' ? me.yaw : phys.h, z = damp(cityMap.z || 0.95, 0.95 - Math.min(0.4, phys.speed * 0.012), 2, 0.05), s = Math.sin(h) * z, k = Math.cos(h) * z; cityMap.z = z;
  mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, 240, 200); mg.save(); mg.beginPath(); mg.roundRect ? mg.roundRect(2, 2, 236, 196, 26) : mg.rect(2, 2, 236, 196); mg.clip(); mg.fillStyle = 'rgba(16,19,23,.72)'; mg.fillRect(0, 0, 240, 200);
  mg.transform(-k, -s, s, -k, 120 + k * c.x - s * c.z, 128 + s * c.x + k * c.z); mg.fillStyle = '#23506b'; for (const t of world.tiles.values()) if (t.state === 3) mg.fill(seaPath(t), 'evenodd'); mg.lineCap = mg.lineJoin = 'round';
  const L = []; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const q = world.chunkAt(c.x + i * 128, c.z + j * 128); if (q) L.push(roadPath(q)); }
  [['#5b626a', 4], ['#a4a9ae', 7], ['#f3f1ec', 11]].forEach(([col, w], i) => { mg.strokeStyle = col; mg.lineWidth = w; for (const p of L) mg.stroke(p[i]); });
  for (const t of life.cars) if (t.live) { mg.fillStyle = '#ffc24a'; mg.beginPath(); mg.arc(t.x, t.z, 4.5, 0, 7); mg.fill(); } if (G.mode === 'foot') { mg.fillStyle = '#e0301e'; mg.beginPath(); mg.arc(phys.x, phys.z, 7, 0, 7); mg.fill(); }
  if (mate?.visible) { mg.fillStyle = '#38e06c'; mg.beginPath(); mg.arc(mate.s.x, mate.s.z, 7, 0, 7); mg.fill(); }
  mg.setTransform(1, 0, 0, 1, 120, 128); mg.fillStyle = G.mode === 'foot' ? '#2f8cff' : '#e0301e'; mg.strokeStyle = '#fff'; mg.lineWidth = 3; mg.beginPath(); mg.moveTo(0, -13); mg.lineTo(9, 10); mg.lineTo(0, 5); mg.lineTo(-9, 10); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  if (hudN % 30 === 1) { const n = world.nearest(c.x, c.z, 0), t = [n && n.d < n.r.w + 6 && n.r.name, roam.place].filter(Boolean).join(' · '); if (t && t !== $('#street').textContent) $('#street').textContent = t; }
}
let hudN = 0;
function hud() {
  if (hudN++ % 3) return; if (drag) drag.hud(mg); $('#kmh').textContent = Math.round(phys.speed * 3.6); $('#gear').textContent = phys.gear === 0 ? 'R' : phys.gear === 1 ? 'N' : phys.gear - 1; const r = phys.engine === 'off' ? 0 : clamp(phys.rpm / (phys.spec.redline * 1.0746), 0, 1); $('#revs').style.strokeDasharray = `${r * 100} 200`; $('#dash').classList.toggle('hot', r > 0.86);
  if (drag) return;
  $('#total').textContent = cash(shop.money) + (opt[MAP.best] ? ` · Record ${opt[MAP.best].toLocaleString('ro-RO')}` : '');
  cityMap();
  const e = $('#engine'); e.classList.toggle('on', phys.engine === 'run'); e.classList.toggle('crank', phys.engine === 'crank' || G.ignT > 0);
  if (G.mode === 'drive') $('#use').hidden = true;
  const far = G.mode === 'foot' && !nearDoor() && Math.hypot(me.x - phys.x, me.z - phys.z) < 6; $('#prompt').textContent = far && msgT <= 0 ? 'Mergi la ușa șoferului (stânga)' : '';
}

/* ---------- jocul în doi ---------- */
let mate = null, room = null, sentAt = 0, moving = false; const tagAt = V();
function joinRoom() {
  if (!duo || room || !window.crypto?.subtle) return; mate ||= new Mate(body3d, { files, scene, land, smoke, skids, night: NIGHT, side: MAP.strip ? MAP.strip.lanes[1] - MAP.strip.lanes[0] : 0, enterPose: (t, from, spec, low = 0) => { const d = G.door, mine = CAR, l = LOW; CAR = spec; LOW = low; const pose = enterPose(clamp(t, 0, SEQ), from), door = G.door; CAR = mine; LOW = l; G.door = d; return { pose, door }; } });
  room = new Room(duo.secret, duo.id, () => ({ rev: duo.rev, host: duo.host, map: moving ? opt.map : builtMap, scene: moving ? opt.scene : builtScene, car: opt.car, paint: paintOf(opt.car), tune: shop.of(opt.car) }), (what, m) => {
    if (what === 'state') { mate.push(m.s); friend = m.d || null; } else if (what === 'hello') { mate.dress(m.car, m.paint, m.tune); follow(m); }
    else if (what === 'up') say('Prietenul tău a intrat', 3); else if (what === 'down') { mate.hide(); friend = null; skids.last.fill(null, 4); say('Prietenul tău a ieșit', 3); } else if (what === 'full') say('În joc sunt deja doi', 5);
    if (drag && (what === 'up' || what === 'down')) versus();
    duoUi();
  }, window.DRIFT_BROKERS);
}
/** La drag, prietenul ia locul adversarului; unul singur dă startul. */
let friend = null; const versus = () => drag?.versus(room?.alive ? { first: room.id < room.peer, peer: () => friend, x: () => mate.s?.x ?? null } : null, G.started);
/** Harta e a celui care a schimbat-o ultimul; la început, a celui care a trimis linkul. */
function follow(m) {
  const newer = m.rev > duo.rev || m.rev === duo.rev && m.host && !duo.host; if (!newer || !MAPS[m.map] || !/^(zi|noapte)$/.test(m.scene)) return; duo.rev = m.rev; keep('drift-duo', duo);
  if (m.map === builtMap && m.scene === builtScene) return; opt.map = m.map; opt.scene = m.scene; save(); if (G.playing) startAfterReload(); reload();
}
function together(dt) {
  const now = performance.now(); if (room.alive && now - sentAt > (room.direct ? 30 : 95)) { sentAt = now; const mode = G.mode === 'menu' ? prev : G.mode; room.send('state', { s: pack(phys, me, { mode, seq: G.seq, lights: G.lights, still: G.mode === 'menu' }), d: drag ? drag.report(G.mode === 'drive') : undefined }); }
  if (room.alive) mate.update(dt, camera, { sound, muted: opt.sound === 'off', inside: G.driving && G.cam === 'cockpit' });
  // unde e prietenul: numele deasupra lui, lipit de marginea ecranului când nu se vede
  const el = $('#mate'), on = G.mode !== 'menu' && mate.visible, foot = on && mate.mode === 0, a = on && (foot ? [mate.s.px, mate.s.pz] : [mate.s.x, mate.s.z]), d = on ? Math.hypot(camera.position.x - a[0], camera.position.z - a[1]) : 0; el.hidden = !on || d < 14; if (el.hidden) return;
  camera.updateMatrixWorld(); tagAt.set(a[0], land(...a) + 2.1, a[1]).applyMatrix4(camera.matrixWorldInverse); const back = tagAt.z > -0.1, vx = tagAt.x; if (back) tagAt.z = -0.1; tagAt.applyMatrix4(camera.projectionMatrix);
  const x = back ? Math.sign(vx || 1) : clamp(tagAt.x, -1, 1), y = back ? 0 : clamp(tagAt.y, -0.3, 0.55); el.style.transform = `translate(${(x * 0.42 + 0.5) * innerWidth}px, ${(0.5 - y / 2) * innerHeight}px) translate(-50%, -100%)`; const t = `Prieten · ${Math.round(d)} m`; if (el.textContent !== t) el.textContent = t;
}

/* ---------- bucla ---------- */
function advance(dt) {
  if (MAP.city) { const c = G.mode === 'foot' ? me : phys; world.track(c.x, c.z); if (MAP.county && !world.ready(c.x, c.z)) { world.stream(c.x, c.z, 12); say('Se încarcă drumul…', 0.6); input.read(dt, 0); return; } } // internet lent: jocul așteaptă harta
  G.t += dt; G.dt = dt; const c = input.read(dt, phys.speed);
  if (G.mode === 'foot') walk(dt, c); else if (G.mode === 'enter') sequence(dt);
  const idle = { steer: 0, throttle: 0, brake: 0, hand: G.mode === 'drive' ? 0 : 1, clutch: 0 }, stop = G.stopping && G.mode === 'drive', cc = stop ? { ...idle, brake: phys.gear && phys.vx > 0 ? 1 : 0, hand: 1 } : G.mode === 'drive' ? drag ? drag.control(dt, c) : c : idle;
  // „Coboară” la viteză mică: mașina frânează singură, apoi șoferul coboară; accelerația anulează
  if (G.stopping) { if (!stop || c.throttle > 0.1) G.stopping = false; else if (phys.speed < 0.4) { G.stopping = false; leave(); } }
  // cine ține volanul și accelerația la maximum fără să alunece află, o singură dată, cum se intră în drift
  if (G.mode === 'drive' && phys.drift) G.hint = -1; else if (G.mode === 'drive' && phys.assist && G.hint !== -1 && phys.speed > 8 && Math.abs(c.steer) > 0.9 && c.throttle > 0.9 && (G.hint = (G.hint || 0) + dt) > 1.2) { G.hint = -1; say(input.touch ? 'Pentru drift, atinge scurt frâna de mână în viraj' : 'Pentru drift, apasă scurt Space în viraj', 4); }
  if (G.mode !== 'menu') { drive(dt, cc); if (drag) drag.after(dt); const fx = effects(dt); roadFeel(dt, fx); if (G.mode === 'drive' && !drag) scoring(dt); syncCar(dt, cc); cameras(dt); sound.update(phys, fx); } else { syncCar(0, idle); cameras(dt); }
  { const c = G.mode === 'foot' ? me : phys; world.stream(c.x, c.z); if (MAP.county) roam(c, dt); }
  if (room) together(dt);
  world.follow(); life.update(dt, { frozen: !!MAP.strip, foot: G.mode === 'foot' ? me : null, score: score.cur * score.mult, x: phys.x, z: phys.z, h: phys.h, on: car.lights }); world.sky.position.copy(camera.position); smoke.update(dt, camera.position); if (msgT > 0 && (msgT -= dt) <= 0) $('#msg').classList.remove('on'); if (G.mode !== 'menu') hud();
  if (NIGHT) { nightLights(dt); if (G.mode === 'foot' && (G.breath = (G.breath || 2) - dt) < 0) { G.breath = me.v > 3 ? 1.3 : 3; const s = Math.sin(me.yaw), k = Math.cos(me.yaw); for (let i = 0; i < 6; i++) smoke.emit(me.x + s * 0.2, 1.6 + land(me.x, me.z), me.z + k * 0.2, s * (0.5 + Math.random() * 0.4), 0.05, k * (0.5 + Math.random() * 0.4), { size: 0.03, grow: 0.28, life: 1.1, alpha: 0.12 }); } }
  // umbra urmărește personajul / mașina, aliniată la pixelii hărții de umbre ca să nu tremure
  const fx = G.mode === 'foot' ? me : phys, tx = Q.area * 2 / Q.shadow, sx = V().crossVectors(UP, SUN).normalize(), sy = V().crossVectors(SUN, sx), ahead = G.mode === 'foot' ? G.camYaw : chase.yaw, p = V(fx.x + Math.sin(ahead) * Q.area * 0.45, land(fx.x, fx.z), fx.z + Math.cos(ahead) * Q.area * 0.45), a = p.dot(sx), b = p.dot(sy);
  p.addScaledVector(sx, Math.round(a / tx) * tx - a).addScaledVector(sy, Math.round(b / tx) * tx - b); sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN, 100);
}
const fwd = V(), camDir = V(); let outside = 1;
function nightLights(dt) {
  // afară ochiul se obișnuiește cu întunericul: zăpada luminează omul și mașina; în habitaclu rămâne aproape negru
  outside = damp(outside, G.mode === 'drive' ? (G.cam === 'cockpit' ? 0 : 0.45) : 1, 2.5, dt); sun.intensity = 0.15 + outside * 0.75; scene.environmentIntensity = 1 + outside * 2.2;
  car.root.updateMatrixWorld(true); fwd.set(0, -0.03, 1).transformDirection(car.body.matrixWorld); camera.getWorldDirection(camDir); const on = car.head.intensity > 0, s = Math.sin(phys.h), k = Math.cos(phys.h);
  const u = world.sky.material.uniforms, near = camera.position.distanceTo(car.root.position) < 14 ? 1 : 0.4; u.dir.value.copy(fwd); u.fog.value.copy(fogDark); u.glow.value.copy(fogLit).multiplyScalar(on ? near : 0); scene.fog.color.copy(fogDark).lerp(fogLit, on ? near * Math.max(0, camDir.dot(fwd)) ** 4 : 0);
  const face = on ? Math.max(0, -camDir.dot(fwd)) ** 3 : 0; for (const f of car.flares) { f.visible = face > 0.01; f.material.opacity = face * 1.6; }
  const cast = G.mode !== 'drive'; if (human.cast !== cast) { human.cast = cast; for (const m of ['skin', 'jacket', 'shoes', 'hair']) human.mesh[m].castShadow = cast; }
  snowfall.update(dt, camera, car.body, fwd, G.mode === 'drive' ? s * phys.vx + k * phys.vy : 0, G.mode === 'drive' ? k * phys.vx - s * phys.vy : 0, on);
  const c = G.mode === 'foot' ? me : phys, L = world.lamps.map((l) => [(l.x - c.x) ** 2 + (l.z - c.z) ** 2, l]).sort((a, b) => a[0] - b[0]);
  // lampa cea mai depărtată dintre cele aprinse scade treptat la zero, ca schimbarea să nu se vadă
  const far = Math.sqrt(L[pool.length][0]); pool.forEach((p, i) => { p.position.copy(L[i][1]); p.position.y -= 0.4; p.intensity = (L[i][1].k || (L[i][1].low ? 170 : 420)) * smooth(0, 10, far - Math.sqrt(L[i][0])); });
  world.lamps.points.material.uniforms.h.value = composer ? composer.readBuffer.height : renderer.domElement.height;
  { const h = V(0, 0.68, 2); car.body.localToWorld(h); world.headAt.value.set(h.x, h.z); }
  if (blur) { const a = blur.a.uniforms; a.L.value.set(0, 0.68, 2); car.body.localToWorld(a.L.value); a.D.value.copy(fwd); a.up.value.set(0, 1, 0).transformDirection(car.body.matrixWorld); a.on.value = on ? 1 : 0; pool.forEach((p, i) => a.lamps.value[i].set(p.position.x, p.position.y, p.position.z, p.intensity * 0.00006)); }
}
function draw() { mirror(); if (blur) blur.tick(G.dt, G.mode === 'drive' ? (G.cam === 'cockpit' ? 2.6 : G.cam === 'hood' ? 2 : camera.position.distanceTo(car.root.position) + 1.6) : G.mode === 'foot' ? 5 : 99); if (composer) composer.render(); else renderer.render(scene, camera); }

// Rezoluția scade singură dacă telefonul nu ține pasul. Fiecare pas e verificat: dacă nu ajută (de exemplu în modul de
// economisire, unde iPhone-ul limitează totul la 30 de cadre), revine și nu mai încearcă.
let last = 0, slow = 1 / 60, n = 0, cap = 1, trial = null, locked = false;
function adapt(real) {
  slow += (real - slow) * 0.04; if (++n < 100) return; n = 0;
  if (trial) { const t = trial; trial = null; if (slow > t.slow * 0.93) { scale = t.scale; if (blur) blur.air = t.air; locked = true; resize(); return; } cap = Math.max(scale, t.scale - 0.06); }
  if (locked) return;
  if (slow > 1 / 48) { const t = { slow, scale, air: blur?.air }; if (scale > 0.62) scale = Math.max(0.6, scale - (slow > 1 / 32 ? 0.2 : 0.12)); else if (blur?.air) blur.air = false; else return; trial = t; resize(); }
  else if (slow < 1 / 57 && scale < cap && (adapt.ok = (adapt.ok || 0) + 1) > 8) { adapt.ok = 0; scale = Math.min(cap, scale + 0.06); resize(); }
}
function frame(t) {
  requestAnimationFrame(frame); if (G.manual || G.swap || document.hidden) { last = t; return; } const real = (t - last) / 1000, dt = Math.min(0.05, real); last = t; if (dt <= 0) return; advance(dt); draw();
  if (G.playing && real < 0.25) adapt(real);
}

/* ---------- meniu ---------- */
const rebuilt = () => opt.scene === builtScene && opt.map === builtMap && (!RACE || story.race === RACE);
function applyOptions() {
  if (car.id === opt.car) dress(car, shop.of(car.id), NIGHT); $('#money').textContent = cash(shop.money); car.setPaint(paintOf(opt.car)); paintList(); sound.setMuted(opt.sound === 'off'); if (mate?.visible) mate.sound.setMuted(opt.sound === 'off');
  document.querySelectorAll('[data-opt]').forEach((s) => [...s.children].forEach((b) => { const on = b.value === opt[s.dataset.opt]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); })); document.querySelectorAll('#paints button').forEach((b) => b.classList.toggle('on', b.value === paintOf(opt.car)));
  storyUi(); $('#play').textContent = G.started && rebuilt() ? 'CONTINUĂ' : 'JOACĂ';
}
function paintList() {
  const box = $('#paints'); if (box.dataset.car === opt.car) return; box.dataset.car = opt.car; box.replaceChildren();
  for (const [id, p] of Object.entries(CARS[opt.car].paints)) { const b = document.createElement('button'); b.value = id; b.title = p.name; b.setAttribute('aria-label', p.name); b.style.background = '#' + new THREE.Color(p.color).getHexString(); b.onclick = () => { opt.paints[opt.car] = id; save(); applyOptions(); }; box.append(b); }
}
/** Schimbă mașina pe loc: modelul nou se descarcă, apoi îl înlocuiește pe cel vechi, cu tot cu șofer dacă e la volan. */
const garage = { [car.id]: car };
async function pickCar(id) {
  if (G.swap || car.id === id) return; const was = car.id; opt.car = id; applyOptions(); $('#play').disabled = true;
  try {
    if (!garage[id]) {
      const kit = await files(id), c = createCar(kit); if (NIGHT) c.setNight(Q.shadow > 1100 ? 1024 : 512);
      c.root.traverse((o) => { if (o.isLight) o.layers.enable(1); }); garage[id] = c;
    }
    const old = car, inside = human.root.parent === old.body; G.swap = true; car = garage[id]; CAR = car.spec; scene.remove(old.root); scene.add(car.root); car.root.add(flame); flame.position.set(CAR.exhaust.x, CAR.exhaust.y, CAR.exhaust.z - 0.06);
    if (inside) car.body.add(human.root); if (phys.engine !== 'off') G.ignT = 0; phys.setCar(id, shop.spec(id)); if (drag) drag.restart(); save(); applyOptions(); syncCar(0.016, { hand: 1 });
    try { if (composer) renderer.setRenderTarget(composer.readBuffer); await renderer.compileAsync(scene, camera); } catch { /* se compilează la primul cadru */ } renderer.setRenderTarget(null);
  } catch { opt.car = was; applyOptions(); } finally { G.swap = false; $('#play').disabled = false; }
}
document.querySelectorAll('[data-opt] button').forEach((b) => b.addEventListener('click', () => { opt[b.parentElement.dataset.opt] = b.value; save(); applyOptions(); }));
/* setările și garajul acoperă tot ecranul; butonul rotund le închide pe amândouă */
const tuner = createShop($('#shop'), { shop, car: () => CAR, onChange: (tune) => dress(car, tune, NIGHT), onBuy() { phys.fit(shop.spec(car.id)); sound.key(); $('#money').textContent = cash(shop.money); } });
const panel = (id) => { for (const k of ['settings', 'garage']) $('#' + k).hidden = k !== id; if (id === 'shop') { if (G.swap) return; tuner.show(); } else tuner.hide(); $('#menu').classList.toggle('shopping', id === 'shop'); $('#gearbtn').setAttribute('aria-expanded', !!id); };
$('#gearbtn').addEventListener('click', () => panel($('#gearbtn').getAttribute('aria-expanded') === 'true' ? '' : 'settings')); $('#gl').addEventListener('pointerdown', () => panel('')); $('#carbtn').addEventListener('click', () => { garageList(); panel('garage'); }); $('#tunebtn').addEventListener('click', () => panel('shop'));

/* povestea: drumul cu opriri, cursa la care ai ajuns și plimbarea liberă */
const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const race = (r) => { opt.race = r.car; opt.map = story.map(r); save(); play(); };
$('#route').replaceChildren(...PLACES.map((p) => { const b = node('button', '', p.name); b.value = p.id; b.onclick = () => { // încă o apăsare pe același loc trece la următoarea cursă de acolo
  const all = story.at(p.id).filter((r) => story.open(r)), r = all[(all.indexOf(story.race) + 1) % all.length]; if (!r) return; opt.race = r.car; opt.map = story.map(r); save(); applyOptions(); }; return b; }));
$('#tale').onclick = () => { opt.map = story.map(story.race); save(); applyOptions(); }; $('#free').onclick = () => { opt.map = FREE; save(); applyOptions(); };
function storyUi() {
  const r = story.race, p = story.place(r), free = !MAPS[opt.map].strip, src = `assets/ui/${story.map(r)}.webp`; if ($('#tale img').getAttribute('src') !== src) $('#tale img').src = src;
  $('#tale b').firstChild.data = p.name; $('#tale small').textContent = `${story.owns(r.car) ? 'Revanșă cu' : 'Contra'} ${r.who}, ${CARS[r.car].name}`; for (const [id, on] of [['#tale', !free], ['#free', free]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); }
  for (const b of $('#route').children) { const q = PLACES.find((x) => x.id === b.value), st = story.state(q); b.className = st + (q === p && !free ? ' on' : ''); b.disabled = st === 'soon' || st === 'locked'; b.setAttribute('aria-label', `${q.name}, ${{ soon: 'în curând', locked: 'blocat', now: 'aici ai ajuns', done: 'terminat' }[st]}`); }
  const have = story.cars.filter((id) => story.owns(id)).length; $('#carbtn img').src = photo(opt.car); $('#carbtn b').textContent = CARS[opt.car].name; $('#carbtn small').textContent = `Garaj · ${have} din ${story.cars.length}`;
}
/** Lista cu mașini, în ordinea poveștii: cele câștigate se aleg, celelalte arată unde se câștigă. */
function garageList() {
  $('#garage').replaceChildren(...story.cars.map((id) => {
    const C = CARS[id], mine = story.owns(id), r = story.by(id), b = node('button', mine ? '' : 'locked'), img = node('img'), i = C.info; img.src = photo(id); img.alt = ''; img.width = 320; img.height = 180; b.disabled = !mine; b.classList.toggle('on', id === opt.car); b.setAttribute('aria-pressed', id === opt.car);
    b.append(img, node('b', '', C.name), node('small', '', mine ? i ? `${i.year} · ${i.hp} CP · tracțiune ${i.drive}` : 'În garaj' : `Se câștigă la ${story.place(r).name}, de la ${r.who}`)); b.onclick = () => { panel(''); pickCar(id); }; return b;
  }));
}

let prev = 'foot';
function openMenu() { G.playing = false; input.enabled = false; input.keys.clear(); prev = G.mode; G.mode = 'menu'; blendCam(0.01); $('#menu').hidden = false; $('#hud').hidden = true; document.body.classList.remove('playing'); if (sound.ctx) sound.ctx.suspend(); applyOptions(); }
const wide = () => { if (input.touch && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); };
const startAfterReload = () => { try { sessionStorage.setItem('drift-start', '1'); } catch { /* mod privat */ } };
function reload() { $('#hud').hidden = true; $('#menu').hidden = false; $('#menu').classList.add('loading'); $('#home').hidden = $('#settings').hidden = $('#garage').hidden = $('#money').hidden = $('#gearbtn').hidden = true; if (MAPS[opt.map].strip) chapter(); setTimeout(() => location.reload(), room ? 200 : 0); } // răgaz ca prietenul să afle noua hartă și să încarce odată cu mine
function play(auto) {
  // altă hartă sau altă vreme: lumea se reconstruiește, apoi jocul pornește singur
  if (!rebuilt()) { if (duo) { duo.rev = Math.max(0, duo.rev) + 1; keep('drift-duo', duo); moving = true; room?.greet(); } startAfterReload(); reload(); return; }
  if (auto === true) addEventListener('pointerup', () => { sound.unlock(); wide(); }, { once: true }); else { sound.unlock(); wide(); }
  panel(''); $('#menu').hidden = true; $('#hud').hidden = false; document.body.classList.add('playing'); G.playing = true; G.manual = false; input.enabled = true;
  if (!G.started && drag) { G.started = true; G.mode = 'drive'; drag.restart(); blendCam(1.2); } else if (!G.started) { G.started = true; G.mode = 'foot'; G.camYaw = me.yaw; blendCam(1.2); say(input.touch ? 'Mergi la mașină cu săgețile' : 'Mergi la mașină cu W A S D', 4.5); } else { G.mode = prev; blendCam(0.5); } applyOptions();
}
$('#play').addEventListener('click', () => play());
/* invitația: un singur buton, care deschide direct lista de aplicații a telefonului */
let copied = 0;
function duoUi() {
  $('#duo').textContent = !duo ? 'Joacă în doi' : room?.alive ? 'Prieten conectat' : 'Trimite linkul'; $('#duo').classList.toggle('on', !!room?.alive); $('#duo').disabled = !!room?.alive; $('#duoend').hidden = !duo;
  $('#duonote').hidden = !duo; $('#duonote').textContent = !duo ? '' : room?.alive ? 'Apăsați JOACĂ amândoi' : room?.full ? 'În joc sunt deja doi' : copied ? 'Link copiat. Trimite-l prietenului' : 'Îl aștept pe prietenul tău…';
}
async function invite() {
  if (!window.crypto?.subtle) { $('#duonote').hidden = false; $('#duonote').textContent = 'Merge doar pe adresa https a jocului'; return; }
  if (!duo) { opt.room ||= newSecret(); save(); duo = { secret: opt.room, id: newSecret(), host: true, rev: 0 }; keep('drift-duo', duo); }
  const url = `${location.origin}${location.pathname}#${new URLSearchParams({ doi: duo.secret, harta: opt.map, vreme: opt.scene })}`; duoUi();
  try { if (input.touch && navigator.share) await navigator.share({ title: TITLE, text: `Hai la o cursă în ${TITLE}`, url }); else { await navigator.clipboard.writeText(url); copied = 1; } } catch (e) { if (e.name !== 'AbortError') prompt('Trimite linkul acesta prietenului:', url); }
  joinRoom(); duoUi();
}
$('#duo').onclick = invite;
$('#duoend').onclick = () => { room?.close(); room = null; mate?.hide(); $('#mate').hidden = true; skids.last.fill(null, 4); friend = null; duo = null; copied = 0; versus(); keep('drift-duo', null); duoUi(); };
addEventListener('pagehide', () => room?.send('bye'));
document.addEventListener('visibilitychange', () => { if (!sound.ctx) return; if (document.hidden) sound.ctx.suspend(); else if (G.playing) sound.ctx.resume(); });
for (const e of ['touchend', 'pointerup', 'keydown']) addEventListener(e, () => { if (G.playing && sound.ctx && sound.ctx.state !== 'running') sound.ctx.resume(); });

/* ---------- instalare pe telefon ---------- */
const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone; let bip = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); bip = e; $('#install').hidden = false; }); $('#install').onclick = async () => { if (!bip) return; bip.prompt(); await bip.userChoice; bip = null; $('#install').hidden = true; };
if (!installed && /iPhone|iPad|iPod/.test(navigator.userAgent) || !installed && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) $('#ios').hidden = false;
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});

if (duo) { joinRoom(); await mate.dress(opt.car); scene.add(mate.car.root); mate.car.root.position.y = -50; } duoUi();
await progress('Se încălzesc cauciucurile…', 90);
human.root.position.set(me.x, land(me.x, me.z), me.z); human.root.rotation.y = me.yaw; human.apply(Human.stand(0)); if (drag) { seat(); drag.refresh(); } syncCar(0.016, { hand: 1 }); cameras(0.016);
try { if (composer) renderer.setRenderTarget(composer.readBuffer); await renderer.compileAsync(scene, camera); renderer.setRenderTarget(null); } catch { /* se compilează la primul cadru */ }
if (mate && !mate.visible) mate.car?.root.removeFromParent();
if (!NIGHT) { if (drag) drag.car2.root.visible = false; car.root.visible = human.root.visible = false; scene.environment = probe(renderer, scene, world.sky, 512, MAP.probe[0], land(...MAP.probe), MAP.probe[1]); car.root.visible = human.root.visible = true; if (drag) drag.refresh(); }
for (let i = 0; i < 40; i++) advance(1 / 40); // lumina, aburul și camera ajung la locul lor înainte să se vadă ceva
$('#loading').hidden = true; $('#home').hidden = $('#money').hidden = $('#gearbtn').hidden = false; $('#menu').classList.remove('loading'); applyOptions();
try { if (sessionStorage.getItem('drift-start')) { sessionStorage.removeItem('drift-start'); play(true); } } catch { /* mod privat */ }
window.game = { life, get mate() { return mate; }, get room() { return room; }, hands, G, phys, me, input, score, get car() { return car; }, pickCar, human, world, camera, renderer, advance, draw, action, chase, shop };
requestAnimationFrame((t) => { last = t; frame(t); });
window.game.drag = drag;
