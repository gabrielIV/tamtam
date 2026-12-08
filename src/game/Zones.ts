import * as THREE from 'three';

// Proximity zones: the only interaction primitive (design pillar: zero taps).
// While the player stands inside, onStay fires once per `interval` seconds.

export interface Zone {
  center: THREE.Vector3;
  radius: number;
  interval: number;
  onStay: () => void;
  /** Disabled zones neither fire nor show their ring (e.g. a locked station). */
  enabled?: boolean;
  /** Optional hook for visuals when the player enters/leaves. */
  onActive?: (active: boolean) => void;
  // internal
  timer?: number;
  inside?: boolean;
  ring?: THREE.Mesh;
}

export class Zones {
  private zones: Zone[] = [];

  constructor(private readonly scene: THREE.Scene) {}

  add(zone: Zone, ring = true): Zone {
    zone.timer = 0;
    zone.inside = false;
    zone.enabled ??= true;
    this.zones.push(zone);
    if (ring) this.addRing(zone);
    return zone;
  }

  update(dt: number, player: THREE.Vector3) {
    for (const z of this.zones) {
      if (z.ring) z.ring.visible = z.enabled!;
      if (!z.enabled) {
        if (z.inside) {
          z.inside = false;
          z.onActive?.(false);
        }
        continue;
      }
      const dx = player.x - z.center.x;
      const dz = player.z - z.center.z;
      const inside = dx * dx + dz * dz <= z.radius * z.radius;
      if (inside !== z.inside) {
        z.inside = inside;
        z.timer = z.interval * 0.5; // first tick arrives quickly on entry
        z.onActive?.(inside);
      }
      if (!inside) continue;
      z.timer! += dt;
      while (z.timer! >= z.interval) {
        z.timer! -= z.interval;
        z.onStay();
      }
    }
  }

  /** Flat white ring on the ground marking the zone, brightening while the player is inside. */
  private addRing(zone: Zone) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(zone.radius - 0.12, zone.radius, 48), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(zone.center.x, 0.12, zone.center.z); // above the kitchen floor (top at 0.1)
    ring.renderOrder = 1;
    this.scene.add(ring);
    zone.ring = ring;
    const prev = zone.onActive;
    zone.onActive = (active) => {
      mat.opacity = active ? 0.9 : 0.45;
      ring.scale.setScalar(active ? 1.06 : 1);
      prev?.(active);
    };
  }
}
