import * as THREE from 'three';
import { SHOP } from './config';
import type { Tweens } from './Tweens';
import type { Zones } from './Zones';

const bundleMat = new THREE.MeshStandardMaterial({ color: 0x5cc96b, roughness: 0.6 });
const bandMat = new THREE.MeshStandardMaterial({ color: 0xfff1a8, roughness: 0.5 });
const bundleGeo = new THREE.BoxGeometry(0.5, 0.12, 0.3);
const bandGeo = new THREE.BoxGeometry(0.1, 0.125, 0.305);

function cashBundle(): THREE.Group {
  const g = new THREE.Group();
  const b = new THREE.Mesh(bundleGeo, bundleMat);
  const band = new THREE.Mesh(bandGeo, bandMat);
  b.castShadow = band.castShadow = true;
  g.add(b, band);
  return g;
}

/**
 * Wallet + physical cash. Customers pay into a pile of bundles beside the counter;
 * the player walks over it to bank them. Spending (pads, step 4) goes through spend().
 */
export class Economy {
  cash = 0;
  private pile: { obj: THREE.Object3D; value: number }[] = [];
  private readonly pileCenter = new THREE.Vector3(SHOP.cashPile.x, 0, SHOP.cashPile.z);
  private readonly hudValue: HTMLElement;
  private readonly hudBox: HTMLElement;
  private readonly listeners: Array<(cash: number) => void> = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    zones: Zones,
    private readonly playerPos: THREE.Vector3,
  ) {
    this.hudValue = document.getElementById('cash-value')!;
    this.hudBox = document.getElementById('cash')!;

    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.2), new THREE.MeshStandardMaterial({ color: 0x3e8e4d, roughness: 0.8 }));
    tray.position.set(this.pileCenter.x, 0.1, this.pileCenter.z);
    tray.receiveShadow = true;
    scene.add(tray);

    zones.add({
      center: this.pileCenter,
      radius: SHOP.cashPile.radius,
      interval: 0.05,
      onStay: () => this.collectOne(),
    });
    this.render();
  }

  onChange(fn: (cash: number) => void) {
    this.listeners.push(fn);
  }

  /** Customer payment: split into bundles that fly from `from` into the pile. */
  pay(amount: number, from: THREE.Vector3) {
    let left = Math.round(amount);
    let i = 0;
    while (left > 0) {
      const value = Math.min(SHOP.bundleValue, left);
      left -= value;
      const obj = cashBundle();
      obj.position.copy(from).setY(from.y + 1.2);
      this.scene.add(obj);
      const slot = this.pile.length;
      const entry = { obj, value };
      this.pile.push(entry);
      const target = this.slotPosition(slot);
      const delay = i * 0.06;
      i++;
      this.tweens.add(delay + 0.001, () => {}, () => {
        this.tweens.arc(obj, () => target, { duration: 0.35, height: 1.4 });
      });
    }
  }

  /** Total value sitting in the cash pile (not yet banked). */
  get pileTotal(): number {
    return this.pile.reduce((a, b) => a + b.value, 0);
  }

  /** Restore from a save: wallet value and the unbanked pile (bundles placed directly, no flight). */
  restore(cash: number, pileTotal: number) {
    this.cash = Math.max(0, Math.round(cash));
    let left = Math.round(pileTotal);
    while (left > 0) {
      const value = Math.min(SHOP.bundleValue, left);
      left -= value;
      const obj = cashBundle();
      obj.position.copy(this.slotPosition(this.pile.length));
      this.scene.add(obj);
      this.pile.push({ obj, value });
    }
    this.render();
  }

  /** Bank cash directly (e.g. collected from a dining table). */
  add(amount: number) {
    this.cash += Math.round(amount);
    this.render(true);
  }

  canAfford(amount: number) {
    return this.cash >= amount;
  }

  /** Deduct cash; returns false (and changes nothing) if short. */
  spend(amount: number): boolean {
    if (this.cash < amount) return false;
    this.cash -= amount;
    this.render();
    return true;
  }

  private collectOne() {
    const entry = this.pile.pop();
    if (!entry) return;
    const { obj, value } = entry;
    const head = new THREE.Vector3();
    this.tweens.arc(obj, () => head.copy(this.playerPos).setY(1.6), { duration: 0.22, height: 1 }, () => {
      obj.removeFromParent();
      this.cash += value;
      this.render(true);
    });
  }

  private slotPosition(i: number): THREE.Vector3 {
    const perLayer = 6;
    const layer = Math.floor(i / perLayer);
    const k = i % perLayer;
    const col = k % 2;
    const row = Math.floor(k / 2);
    return new THREE.Vector3(
      this.pileCenter.x + (col - 0.5) * 0.56,
      0.2 + layer * 0.13,
      this.pileCenter.z + (row - 1) * 0.34,
    );
  }

  private render(bump = false) {
    this.hudValue.textContent = this.cash.toLocaleString();
    if (bump) {
      this.hudBox.classList.remove('bump');
      void this.hudBox.offsetWidth; // restart the CSS animation
      this.hudBox.classList.add('bump');
    }
    for (const fn of this.listeners) fn(this.cash);
  }
}
