import * as THREE from 'three';
import { PALETTE, PLAYER, WORLD } from './config';
import type { World } from './World';

// The chef: a round, bouncy creature built from primitives (placeholder until real models).
export class Player {
  readonly root = new THREE.Group();
  readonly position = this.root.position;

  private readonly body = new THREE.Group();
  readonly velocity = new THREE.Vector3();
  /** Walking-speed upgrade multiplier. */
  speedMul = 1;
  private heading = Math.PI; // facing toward the camera at start
  private walkPhase = 0;

  constructor(scene: THREE.Scene) {
    const fur = new THREE.MeshStandardMaterial({ color: PALETTE.player, roughness: 0.7 });
    const white = new THREE.MeshStandardMaterial({ color: PALETTE.playerApron, roughness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2230, roughness: 0.4 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), fur);
    torso.scale.set(1, 1.05, 0.95);
    torso.position.y = 0.6;
    const apron = new THREE.Mesh(new THREE.SphereGeometry(0.56, 24, 16, -0.9, 1.8, 0.9, 1.4), white);
    apron.position.y = 0.6;
    apron.scale.copy(torso.scale);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), fur);
    head.position.y = 1.35;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.35, 16), white);
    hat.position.y = 1.85;
    const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), white);
    hatTop.position.y = 2.05;
    hatTop.scale.y = 0.7;
    const eyeGeo = new THREE.SphereGeometry(0.07, 12, 8);
    const eyeL = new THREE.Mesh(eyeGeo, dark);
    const eyeR = new THREE.Mesh(eyeGeo, dark);
    eyeL.position.set(-0.15, 1.4, 0.4);
    eyeR.position.set(0.15, 1.4, 0.4);
    const earGeo = new THREE.SphereGeometry(0.14, 12, 8);
    const earL = new THREE.Mesh(earGeo, fur);
    const earR = new THREE.Mesh(earGeo, fur);
    earL.position.set(-0.32, 1.7, 0);
    earR.position.set(0.32, 1.7, 0);

    for (const m of [torso, apron, head, hat, hatTop, earL, earR]) m.castShadow = true;
    this.body.add(torso, apron, head, hat, hatTop, eyeL, eyeR, earL, earR);
    this.root.add(this.body);
    this.root.position.set(WORLD.kitchen.x - 3, 0, 0);
    scene.add(this.root);
  }

  update(dt: number, moveWorld: THREE.Vector3, world: World) {
    const target = moveWorld.clone().multiplyScalar(PLAYER.speed * this.speedMul);
    this.velocity.lerp(target, 1 - Math.exp(-14 * dt));

    const next = this.position.clone().addScaledVector(this.velocity, dt);
    this.resolveCollisions(next, world);
    const B = WORLD.bounds;
    next.x = THREE.MathUtils.clamp(next.x, B.minX, B.maxX);
    next.z = THREE.MathUtils.clamp(next.z, B.minZ, B.maxZ);
    this.position.copy(next);

    const speed = this.velocity.length();
    if (speed > 0.2) {
      const want = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = want - this.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.heading += diff * Math.min(1, PLAYER.turnSpeed * dt);
      this.root.rotation.y = this.heading;
    }

    // Bouncy waddle while walking, gentle breathing while idle.
    const moving = Math.min(speed / (PLAYER.speed * this.speedMul), 1);
    this.walkPhase += dt * (4 + 10 * moving);
    const bob = Math.abs(Math.sin(this.walkPhase)) * 0.18 * moving;
    this.body.position.y = bob;
    this.body.rotation.z = Math.sin(this.walkPhase) * 0.12 * moving;
    const squash = 1 + Math.sin(this.walkPhase * 2) * (0.04 * moving + 0.015);
    this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
  }

  /** Push the circle out of any wall box it overlaps. */
  private resolveCollisions(p: THREE.Vector3, world: World) {
    const r = PLAYER.radius;
    for (const c of world.colliders) {
      const cx = THREE.MathUtils.clamp(p.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(p.z, c.minZ, c.maxZ);
      const dx = p.x - cx;
      const dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        p.x = cx + (dx / d) * r;
        p.z = cz + (dz / d) * r;
      }
    }
  }
}
