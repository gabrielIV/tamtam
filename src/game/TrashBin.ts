import * as THREE from 'three';
import { BIN } from './config';
import { FloorPad } from './Signs';
import type { Stack } from './Stack';
import type { Tweens } from './Tweens';
import type { World } from './World';
import type { Zones } from './Zones';

const std = (color: number, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, roughness });

/** Trash bin by the kitchen door: standing on its pad throws away the top item of the stack. */
export class TrashBin {
  private readonly lid: THREE.Mesh;
  private lidKick = 0;
  private readonly mouth: THREE.Vector3;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly stack: Stack,
    zones: Zones,
    world: World,
  ) {
    const bin = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.38, 0.95, 16), std(0x7a8b99));
    body.position.y = 0.475;
    this.lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16), std(0x5c6b78));
    this.lid.position.y = 1.0;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), std(0x5c6b78));
    knob.position.y = 0.08;
    this.lid.add(knob);
    bin.add(body, this.lid);
    bin.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    bin.position.set(BIN.x, 0, BIN.z);
    scene.add(bin);
    world.colliders.push({ minX: BIN.x - 0.45, maxX: BIN.x + 0.45, minZ: BIN.z - 0.45, maxZ: BIN.z + 0.45 });
    this.mouth = new THREE.Vector3(BIN.x, 1.0, BIN.z);

    const pad = new FloorPad('🗑️', '#ff7b54', 1.45);
    pad.set('BIN', false);
    pad.mesh.position.set(BIN.padX, 0.11, BIN.z);
    scene.add(pad.mesh);
    zones.add({ center: new THREE.Vector3(BIN.padX, 0, BIN.z), radius: 0.8, interval: 0.15, onStay: () => this.trashOne() }, false);
  }

  update(dt: number) {
    this.lidKick = Math.max(0, this.lidKick - dt * 4);
    this.lid.position.y = 1.0 + Math.sin(this.lidKick * Math.PI) * 0.35;
    this.lid.rotation.z = Math.sin(this.lidKick * Math.PI) * 0.5;
  }

  private trashOne() {
    const top = this.stack.takeTop(this.scene);
    if (!top) return;
    this.lidKick = 1;
    this.tweens.arc(top.obj, () => this.mouth, { duration: 0.3, height: 1.2, spin: true }, () => {
      this.tweens.add(0.12, (k) => top.obj.scale.setScalar(1 - k), () => top.obj.removeFromParent());
    });
  }
}
