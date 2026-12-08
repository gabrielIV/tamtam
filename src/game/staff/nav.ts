import * as THREE from 'three';
import { WORLD } from '../config';

// Navigation for staff. Today: straight lines, plus two doorway waypoints when a route crosses
// the kitchen's left wall. Replace with a grid/navmesh later without touching jobs or workers.

export function planPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const wallX = WORLD.kitchen.x - WORLD.kitchen.w / 2;
  const inside = (p: THREE.Vector3) => p.x > wallX;
  const path: THREE.Vector3[] = [];
  if (inside(from) !== inside(to)) {
    const outer = new THREE.Vector3(wallX - 1.2, 0, 0);
    const inner = new THREE.Vector3(wallX + 1.2, 0, 0);
    path.push(...(inside(from) ? [inner, outer] : [outer, inner]));
  }
  path.push(to.clone().setY(0));
  return path;
}
