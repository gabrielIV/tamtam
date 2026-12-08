import * as THREE from 'three';
import { PADS } from './config';
import type { Economy } from './Economy';
import { FloorPad } from './Signs';
import type { Tweens } from './Tweens';
import type { Zone, Zones } from './Zones';

const coinGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 14);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffcf33, roughness: 0.3, metalness: 0.3 });

/**
 * A floor pad that costs money. Standing on it (after a short arming delay) drains the wallet
 * into the pad; partial payments are kept. When fully paid, onPaid fires.
 * The pad can be re-priced (for repeatable upgrades) or removed.
 */
export class PricePad {
  private readonly pad: FloorPad;
  private readonly zone: Zone;
  private paid = 0;
  private armed = 0;
  private active = true;
  /** After a repeatable purchase, the player must step off before paying for the next level. */
  private needsReentry = false;
  cost: number;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly economy: Economy,
    zones: Zones,
    private readonly playerPos: THREE.Vector3,
    readonly center: THREE.Vector3,
    icon: string,
    cost: number,
    private readonly onPaid: () => void,
    opts: { color?: string; size?: number } = {},
  ) {
    this.cost = cost;
    this.pad = new FloorPad(icon, opts.color ?? '#ffb627', opts.size ?? 1.6);
    this.pad.mesh.position.set(center.x, 0.115, center.z);
    scene.add(this.pad.mesh);
    tweens.pop(this.pad.mesh, 0.4);
    this.zone = zones.add(
      {
        center,
        radius: (opts.size ?? 1.6) * 0.5,
        interval: PADS.tick,
        onStay: () => this.tick(),
        onActive: (inside) => {
          if (!inside) {
            this.armed = 0;
            this.needsReentry = false;
          }
        },
      },
      false,
    );
    this.render();
  }

  get remaining() {
    return this.cost - this.paid;
  }

  /** Re-price for the next level (keeps nothing paid). */
  reprice(cost: number) {
    this.cost = cost;
    this.paid = 0;
    this.armed = 0;
    this.active = true;
    this.needsReentry = true;
    this.render();
    this.tweens.pop(this.pad.mesh, 0.35);
  }

  remove() {
    this.active = false;
    this.zone.enabled = false;
    this.tweens.add(0.25, (k) => this.pad.mesh.scale.setScalar(Math.max(0.001, 1 - k)), () => this.pad.mesh.removeFromParent());
  }

  private tick() {
    if (!this.active || this.needsReentry) return;
    this.armed += PADS.tick;
    if (this.armed < PADS.armDelay) return;
    const step = Math.max(1, Math.ceil(this.cost / PADS.ticksToFill));
    const amount = Math.min(step, this.remaining, this.economy.cash);
    if (amount <= 0) return;
    this.economy.spend(amount);
    this.paid += amount;
    this.flyCoin();
    this.render();
    if (this.remaining <= 0) {
      this.active = false;
      this.onPaid();
    }
  }

  private flyCoin() {
    const coin = new THREE.Mesh(coinGeo, coinMat);
    coin.position.copy(this.playerPos).setY(1.6);
    this.scene.add(coin);
    const target = this.center.clone().setY(0.2);
    this.tweens.arc(coin, () => target, { duration: 0.22, height: 0.6, spin: true }, () => coin.removeFromParent());
  }

  private render() {
    this.pad.set(`💰${this.remaining}`, false);
  }
}
