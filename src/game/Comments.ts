import * as THREE from 'three';
import { COMMENTS, type CommentKey } from '../data/comments';

interface Speaker {
  root: THREE.Object3D;
}

interface Bubble {
  el: HTMLDivElement;
  who: Speaker;
  age: number;
  life: number;
}

/**
 * Speech bubbles above customers. Rate-limited so the screen never fills with text:
 * at most one new line every `gap` seconds overall (angry lines may interrupt praise),
 * and each speaker says at most two things.
 */
export class Comments {
  private bubbles: Bubble[] = [];
  private cooldown = 0;
  private readonly said = new WeakMap<Speaker, number>();
  private readonly p = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  private readonly gap = 2.2;

  constructor(private readonly layer: HTMLElement) {}

  /** Say a random line for this cause. Returns false if rate-limited. */
  say(who: Speaker, key: CommentKey, urgent = false): boolean {
    if (this.cooldown > 0 && !urgent) return false;
    const n = this.said.get(who) ?? 0;
    if (n >= 2) return false;
    this.said.set(who, n + 1);
    const lines = COMMENTS[key];
    const el = document.createElement('div');
    el.className = `speech speech-${key}`;
    el.textContent = lines[Math.floor(Math.random() * lines.length)];
    this.layer.appendChild(el);
    this.bubbles.push({ el, who, age: 0, life: 3.2 });
    this.cooldown = this.gap;
    return true;
  }

  update(dt: number, camera: THREE.Camera) {
    this.camera = camera;
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.age += dt;
      if (b.age >= b.life || !b.who.root.parent) {
        b.el.remove();
        this.bubbles.splice(i, 1);
        continue;
      }
      this.place(b);
    }
  }

  private place(b: Bubble) {
    if (!this.camera) return;
    this.p.copy(b.who.root.position).setY(3.4).project(this.camera);
    // Keep the whole bubble on screen (max-width 190px).
    const x = Math.min(Math.max((this.p.x * 0.5 + 0.5) * window.innerWidth, 100), window.innerWidth - 100);
    const y = (-this.p.y * 0.5 + 0.5) * window.innerHeight;
    const k = b.age / b.life;
    const pop = b.age < 0.15 ? 0.6 + (b.age / 0.15) * 0.4 : 1;
    b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${pop})`;
    b.el.style.opacity = String(k > 0.85 ? (1 - k) / 0.15 : 1);
  }
}
