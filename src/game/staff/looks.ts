import * as THREE from 'three';
import type { RoleDef } from '../../data/staff';

const std = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const dark = std(0x2b2230, 0.3);

/** Build a worker body (origin at feet, facing +z) with a role-specific hat. Returns the body and a head anchor for carried items. */
export function buildWorker(role: RoleDef): { body: THREE.Group; carryAnchor: THREE.Group } {
  const body = new THREE.Group();
  const fur = std(role.look.body);
  const white = std(0xffffff, 0.8);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), fur);
  torso.position.y = 0.45;
  const apron = new THREE.Mesh(new THREE.SphereGeometry(0.43, 18, 12, -0.9, 1.8, 0.9, 1.4), white);
  apron.position.y = 0.45;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12), fur);
  head.position.y = 1.0;
  body.add(torso, apron, head);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), dark);
    eye.position.set(sx * 0.11, 1.03, 0.29);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), fur);
    ear.position.set(sx * 0.24, 1.25, 0);
    body.add(eye, ear);
  }

  const hatMat = std(role.look.hatColor, 0.5);
  let hatTop = 1.3;
  switch (role.look.hat) {
    case 'straw': {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 20), hatMat);
      brim.position.y = 1.24;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.2, 16), hatMat);
      crown.position.y = 1.35;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.06, 16), std(0xff5a5f));
      band.position.y = 1.28;
      body.add(brim, crown, band);
      hatTop = 1.45;
      break;
    }
    case 'cap': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
      dome.position.y = 1.18;
      const peak = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.25), hatMat);
      peak.position.set(0, 1.18, 0.33);
      body.add(dome, peak);
      hatTop = 1.48;
      break;
    }
    case 'bandana': {
      const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.335, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), hatMat);
      wrap.position.y = 1.02;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), hatMat);
      knot.position.set(0, 1.12, -0.33);
      body.add(wrap, knot);
      hatTop = 1.36;
      break;
    }
    case 'bowtie': {
      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 4), hatMat);
        wing.rotation.z = (sx * Math.PI) / 2;
        wing.position.set(sx * 0.08, 0.8, 0.36);
        body.add(wing);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), hatMat);
      knot.position.set(0, 0.8, 0.38);
      body.add(knot);
      hatTop = 1.3;
      break;
    }
    case 'toque': {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.25, 16), hatMat);
      band.position.y = 1.35;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), hatMat);
      puff.scale.y = 0.75;
      puff.position.y = 1.58;
      body.add(band, puff);
      hatTop = 1.8;
      break;
    }
  }
  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  const carryAnchor = new THREE.Group();
  carryAnchor.position.y = hatTop;
  body.add(carryAnchor);
  return { body, carryAnchor };
}
