// Aspectul modificat al mașinii: jante vopsite, geamuri fumurii, eleron, gardă mai joasă. Lucrează pe orice mașină făcută de createCar.
import * as THREE from 'three';
import { effects, LOOKS } from './tuning.js';

/** Eleronul GT: lamă din carbon cu profil de aripă, două picioare din aluminiu și plăcuțe la capete. */
function gtWing(car) {
  const rear = car.spec.hull[2], half = Math.min(0.76, car.spec.hull[0] - 0.06), g = new THREE.Group(), carbon = new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 }), alu = new THREE.MeshStandardMaterial({ color: 0x9da1a6, roughness: 0.35, metalness: 0.9 });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; o.layers.mask = car.body.children[0].layers.mask; g.add(o); return o; };
  // capota din spate, căutată de sus în jos, ca picioarele să stea pe tablă la orice mașină
  car.root.updateMatrixWorld(true); const ray = new THREE.Raycaster(), solid = []; car.body.traverse((o) => { if (o.isMesh && o.material === car.M.paint) solid.push(o); });
  const lid = (x, z) => { const a = car.body.localToWorld(new THREE.Vector3(x, 2.5, z)), b = car.body.localToWorld(new THREE.Vector3(x, 0, z)); ray.set(a, b.sub(a).normalize()); const h = ray.intersectObjects(solid, false)[0]; return h ? car.body.worldToLocal(h.point.clone()).y : null; };
  const z = rear + 0.36, x = half * 0.62, base = lid(x, z) ?? 0.95, top = base + 0.27, wz = z - 0.1;
  const foil = new THREE.Shape(); foil.moveTo(0.13, 0); foil.quadraticCurveTo(0.11, 0.028, 0.02, 0.016); foil.quadraticCurveTo(-0.07, 0.012, -0.15, 0.05); foil.lineTo(-0.15, 0.044); foil.quadraticCurveTo(-0.06, -0.012, 0.04, -0.014); foil.quadraticCurveTo(0.12, -0.014, 0.13, 0);
  const blade = new THREE.ExtrudeGeometry(foil, { depth: half * 2, bevelEnabled: false, curveSegments: 10 }); blade.rotateY(-Math.PI / 2); blade.translate(half, 0, 0); add(blade, carbon, 0, top, wz);
  for (const s of [1, -1]) {
    add(new THREE.BoxGeometry(0.008, 0.13, 0.31), carbon, s * half, top + 0.005, wz - 0.01);
    const leg = new THREE.Shape(); leg.moveTo(0.075, base - 0.015); leg.lineTo(-0.045, base - 0.015); leg.lineTo(-0.125, top - 0.006); leg.lineTo(-0.045, top - 0.006); leg.closePath();
    const l = new THREE.ExtrudeGeometry(leg, { depth: 0.009, bevelEnabled: false }); l.rotateY(-Math.PI / 2); add(l, alu, s * x + 0.0045, 0, z);
    add(new THREE.BoxGeometry(0.05, 0.008, 0.14), alu, s * x, base + 0.002, z + 0.015);
  }
  return g;
}

/** Arată piesele cumpărate. Se poate chema oricând, și pentru probă, înainte de cumpărare. */
export function dress(car, tune, night = false) {
  const look = tune?.look || {}, item = (k) => LOOKS[k].items[look[k]] || LOOKS[k].items.serie, { rim, glass } = car.M, S = car.stock ||= { rim: rim.color.clone(), metal: rim.metalness, glass: glass.color.clone() };
  const r = item('jante'); if (r.color) rim.color.setRGB(...r.color).multiplyScalar(rim.map ? 2.4 : 1); else rim.color.copy(S.rim); rim.metalness = r.metal ?? S.metal;
  const w = item('geamuri'); car.tint = w.opacity || 0.3; glass.color.copy(S.glass).multiplyScalar(w.opacity ? 0.25 : 1); glass.opacity = car.tint;
  if (look.eleron === 'gt' && !LOOKS.eleron.not.includes(car.id)) { if (!car.wing) { car.wing = gtWing(car); if (night) car.wing.traverse((o) => { o.castShadow = false; }); car.body.add(car.wing); } car.wing.visible = true; } else if (car.wing) car.wing.visible = false;
  car.low = effects(tune).low;
}
