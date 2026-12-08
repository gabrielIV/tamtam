import * as THREE from 'three';
import type { ItemKind } from '../data/items';

// Item meshes built from primitives. Geometry and materials are shared per kind,
// so many items cost little memory; switch to InstancedMesh if item counts grow past ~200.

const std = (color: number, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

const M = {
  orange: std(0xff8a1f, 0.35),
  leaf: std(0x3fa34d, 0.6),
  bottle: std(0xffffff, 0.25),
  cap: std(0x3d8bfd, 0.4),
  label: std(0x8fd3ff, 0.5),
  sack: std(0xf3e2bf, 0.85),
  tie: std(0xb5824f, 0.8),
  stamp: std(0xe6b450, 0.8),
  glass: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.45 }),
  juice: std(0xffa31a, 0.2),
  smoothie: std(0xff7eb3, 0.25),
  cream: std(0xfff4e8, 0.4),
  straw: std(0xff4d6d, 0.4),
  dough: std(0xf6dcb0, 0.75),
  bowl: new THREE.MeshStandardMaterial({ color: 0x6fb7e8, roughness: 0.4, side: THREE.DoubleSide }),
  bun: std(0xd98a3d, 0.35),
  glaze: std(0xfff1c9, 0.25),
  plate: std(0xf4efe6, 0.3),
  crumbs: std(0xd98a3d, 0.7),
};

const G = {
  orange: new THREE.SphereGeometry(0.22, 18, 14),
  leaf: new THREE.SphereGeometry(0.07, 8, 6).scale(1.6, 0.4, 0.9),
  bottle: new THREE.CylinderGeometry(0.15, 0.17, 0.34, 16),
  neck: new THREE.CylinderGeometry(0.07, 0.13, 0.1, 16),
  cap: new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12),
  label: new THREE.CylinderGeometry(0.172, 0.172, 0.12, 16, 1, true),
  sack: new THREE.SphereGeometry(0.26, 16, 12).scale(1.05, 0.72, 0.85),
  tie: new THREE.CylinderGeometry(0.08, 0.1, 0.08, 10),
  stamp: new THREE.CircleGeometry(0.08, 12),
  cup: new THREE.CylinderGeometry(0.17, 0.13, 0.4, 16, 1, true),
  cupBase: new THREE.CircleGeometry(0.13, 16),
  fill: new THREE.CylinderGeometry(0.155, 0.125, 0.32, 16),
  dome: new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  straw: new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6),
  bowl: new THREE.SphereGeometry(0.26, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  doughBall: new THREE.SphereGeometry(0.2, 16, 12).scale(1, 0.7, 1),
  bun: new THREE.SphereGeometry(0.24, 18, 12).scale(1, 0.62, 1),
  glaze: new THREE.SphereGeometry(0.245, 18, 8, 0, Math.PI * 2, 0, 0.9).scale(1, 0.62, 1),
  plate: new THREE.CylinderGeometry(0.24, 0.19, 0.06, 18),
  crumbs: new THREE.SphereGeometry(0.05, 6, 5),
};

function part(geo: THREE.BufferGeometry, mat: THREE.Material, y = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.castShadow = true;
  return m;
}

/** Returns a group whose origin is the item's bottom centre. */
export function createItemMesh(kind: ItemKind): THREE.Group {
  const g = new THREE.Group();
  switch (kind) {
    case 'fruit': {
      g.add(part(G.orange, M.orange, 0.21));
      const leaf = part(G.leaf, M.leaf, 0.43);
      leaf.rotation.z = 0.4;
      g.add(leaf);
      break;
    }
    case 'milk': {
      g.add(part(G.bottle, M.bottle, 0.17));
      g.add(part(G.neck, M.bottle, 0.39));
      g.add(part(G.cap, M.cap, 0.47));
      const label = part(G.label, M.label, 0.18);
      label.castShadow = false;
      g.add(label);
      break;
    }
    case 'flour': {
      g.add(part(G.sack, M.sack, 0.19));
      g.add(part(G.tie, M.tie, 0.38));
      const stamp = part(G.stamp, M.stamp, 0.2);
      stamp.position.z = 0.215;
      stamp.castShadow = false;
      g.add(stamp);
      break;
    }
    case 'juice':
    case 'smoothie': {
      const cup = part(G.cup, M.glass, 0.2);
      cup.castShadow = false;
      const base = part(G.cupBase, M.glass, 0.005);
      base.rotation.x = -Math.PI / 2;
      g.add(part(G.fill, kind === 'juice' ? M.juice : M.smoothie, 0.17), cup, base);
      if (kind === 'smoothie') g.add(part(G.dome, M.cream, 0.33));
      const straw = part(G.straw, M.straw, 0.45);
      straw.rotation.z = 0.25;
      straw.position.x = 0.05;
      g.add(straw);
      break;
    }
    case 'dough': {
      const bowl = part(G.bowl, M.bowl, 0.26);
      g.add(bowl, part(G.doughBall, M.dough, 0.2));
      break;
    }
    case 'bun': {
      g.add(part(G.bun, M.bun, 0.15), part(G.glaze, M.glaze, 0.155));
      break;
    }
    case 'plate': {
      g.add(part(G.plate, M.plate, 0.03));
      const c1 = part(G.crumbs, M.crumbs, 0.07);
      c1.position.x = 0.06;
      const c2 = part(G.crumbs, M.crumbs, 0.065);
      c2.position.set(-0.08, 0.065, 0.05);
      g.add(c1, c2);
      break;
    }
  }
  g.userData.kind = kind;
  return g;
}
